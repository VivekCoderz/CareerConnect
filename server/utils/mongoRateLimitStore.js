// A store for express-rate-limit that keeps the counters in MongoDB (collection ratelimits),
// so a limit survives an API restart or deploy (and would hold across several web instances).
//
// One document per limiter + key: { _id: "<prefix><key>", hits, resetTime }. Each request is
// one atomic findOneAndUpdate, so two processes can't both read 4 and write 5. A fixed window:
// the first hit after resetTime starts a new window. A TTL index deletes expired documents.
//
// The store must never slow an API request down. It uses the native driver (no Mongoose
// buffering), skips the database while it isn't connected, and gives up after
// OPERATION_TIMEOUT_MS. In those cases the request is let through without counting (fail open)
// and a warning is logged at most once a minute.

const mongoose = require("mongoose");

const COLLECTION = "ratelimits";
const OPERATION_TIMEOUT_MS = 500; // whole call, client side (RATE_LIMIT_STORE_TIMEOUT_MS overrides)
const operationTimeoutMs = () => Number(process.env.RATE_LIMIT_STORE_TIMEOUT_MS) || OPERATION_TIMEOUT_MS;
const SERVER_TIMEOUT_MS = 300; // maxTimeMS: the server stops working on it after this
const RETRY_INTERVAL_MS = 60 * 1000;
const CONNECTED = 1;

const isConnected = () => mongoose.connection.readyState === CONNECTED && Boolean(mongoose.connection.db);
const collection = () => mongoose.connection.db.collection(COLLECTION);

class StoreUnavailableError extends Error {}

let lastWarningAt = 0;
const warnOnce = (message) => {
  const now = Date.now();
  if (now - lastWarningAt < RETRY_INTERVAL_MS) return;
  lastWarningAt = now;
  console.warn(`[rateLimit] ${message}; requests are let through without a limit.`);
};

const withTimeout = (promise) => {
  const ms = operationTimeoutMs();
  let timer;
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new StoreUnavailableError(`no answer within ${ms} ms`)), ms);
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
};

/**
 * Runs one database operation, or throws StoreUnavailableError at once if the database isn't
 * connected (instead of waiting in Mongoose's buffer for up to 10-30 s).
 */
const run = (operation) => {
  if (!isConnected()) return Promise.reject(new StoreUnavailableError("database not connected"));
  ensureTtlIndex();
  return withTimeout(operation(collection()));
};

// The TTL index is created once per process after the database is connected. If that fails,
// the next increment tries again, at most once a minute, so ratelimits can't grow unchecked.
let indexState = "missing"; // missing | creating | ready
let lastIndexAttemptAt = 0;
const ensureTtlIndex = () => {
  if (indexState !== "missing" || !isConnected()) return;
  if (Date.now() - lastIndexAttemptAt < RETRY_INTERVAL_MS) return;
  indexState = "creating";
  lastIndexAttemptAt = Date.now();
  collection()
    .createIndex({ resetTime: 1 }, { expireAfterSeconds: 0, name: "expire_window" })
    .then(() => {
      indexState = "ready";
    })
    .catch((err) => {
      indexState = "missing";
      console.warn("[rateLimit] could not create the TTL index, will retry:", err.message);
    });
};
mongoose.connection.on("connected", ensureTtlIndex);

class MongoRateLimitStore {
  /**
   * @param {string} prefix - unique per limiter, so two limiters keyed by IP don't share a count
   */
  constructor(prefix) {
    if (!prefix) throw new Error("MongoRateLimitStore needs a prefix per limiter");
    this.prefix = `${prefix}:`;
    // Counts are shared between processes, so express-rate-limit's double-count check must
    // not treat two of them as the same counter.
    this.localKeys = false;
    this.windowMs = 60 * 1000;
  }

  init(options) {
    this.windowMs = options.windowMs;
    ensureTtlIndex();
  }

  async get(key) {
    try {
      const doc = await run((c) => c.findOne({ _id: this.prefix + key }, { maxTimeMS: SERVER_TIMEOUT_MS }));
      if (!doc || doc.resetTime <= new Date()) return undefined;
      return { totalHits: doc.hits, resetTime: doc.resetTime };
    } catch (err) {
      if (!(err instanceof StoreUnavailableError)) throw err;
      warnOnce(err.message);
      return undefined;
    }
  }

  async increment(key) {
    const now = new Date();
    // Both fields read the stored values, so they agree on whether the window has ended.
    const windowEnded = { $or: [{ $not: ["$resetTime"] }, { $lte: ["$resetTime", now] }] };
    try {
      const doc = await run((c) =>
        c.findOneAndUpdate(
          { _id: this.prefix + key },
          [
            {
              $set: {
                hits: { $cond: [windowEnded, 1, { $add: ["$hits", 1] }] },
                resetTime: { $cond: [windowEnded, new Date(now.getTime() + this.windowMs), "$resetTime"] },
              },
            },
          ],
          { upsert: true, returnDocument: "after", maxTimeMS: SERVER_TIMEOUT_MS }
        )
      );
      return { totalHits: doc.hits, resetTime: doc.resetTime };
    } catch (err) {
      // Other errors go to express-rate-limit, which lets the request through (passOnStoreError).
      if (!(err instanceof StoreUnavailableError)) throw err;
      warnOnce(err.message);
      // Not counted: report a fresh window so the request passes.
      return { totalHits: 0, resetTime: new Date(now.getTime() + this.windowMs) };
    }
  }

  async decrement(key) {
    await this.#bestEffort((c) =>
      c.updateOne({ _id: this.prefix + key, hits: { $gt: 0 } }, { $inc: { hits: -1 } }, { maxTimeMS: SERVER_TIMEOUT_MS })
    );
  }

  async resetKey(key) {
    await this.#bestEffort((c) => c.deleteOne({ _id: this.prefix + key }, { maxTimeMS: SERVER_TIMEOUT_MS }));
  }

  async resetAll() {
    const pattern = `^${this.prefix.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`;
    await this.#bestEffort((c) => c.deleteMany({ _id: { $regex: pattern } }, { maxTimeMS: SERVER_TIMEOUT_MS }));
  }

  async #bestEffort(operation) {
    try {
      await run(operation);
    } catch (err) {
      if (!(err instanceof StoreUnavailableError)) throw err;
      warnOnce(err.message);
    }
  }
}

// For tests: forget the index state and the warning throttle.
const resetStoreStateForTests = () => {
  indexState = "missing";
  lastIndexAttemptAt = 0;
  lastWarningAt = 0;
};

module.exports = { MongoRateLimitStore, COLLECTION, OPERATION_TIMEOUT_MS, resetStoreStateForTests };

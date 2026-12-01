// PM2 process list for the AWS Lightsail server (docs/aws-hosting.md).
// One server runs production (main) and staging (hardening), each from its own checkout
// under /srv/e2job. A worker is started only where server/worker.js exists (it arrives
// with the background worker, PR #261).
// PORT set here wins over server/.env, because dotenv never overrides a variable that is
// already set.
const fs = require("fs");
const path = require("path");

const ROOT = "/srv/e2job";
const ENVIRONMENTS = [
  { name: "production", port: 5000 },
  { name: "staging", port: 5100 },
];

const apps = [];
for (const { name, port } of ENVIRONMENTS) {
  const cwd = path.join(ROOT, name, "server");
  if (!fs.existsSync(path.join(cwd, "server.js"))) continue;
  // kill_timeout gives open requests and running jobs time to finish on a restart.
  const common = { cwd, time: true, kill_timeout: 15000, max_memory_restart: "450M" };
  apps.push({ ...common, name: `${name}-api`, script: "server.js", env: { PORT: port } });
  if (fs.existsSync(path.join(cwd, "worker.js"))) {
    apps.push({ ...common, name: `${name}-worker`, script: "worker.js" });
  }
}

module.exports = { apps };

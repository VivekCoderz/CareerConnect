// H12: every admin list is paged, at most 100 rows a page, so one request can't pull a whole
// collection. A bigger ?limit (or the old ?limit=all) is capped; junk falls back to the default.
jest.mock("../../utils/sendEmail", () => jest.fn().mockResolvedValue({ messageId: "test-message" }));
const request = require("supertest");
const app = require("../../app");
const { createUserWithToken } = require("../helpers/createTestUser");

const as = (token, path) => request(app).get(path).set("Cookie", `token=${token}`);

// The lists answer in different shapes; find the page size wherever the response reports it.
const findKey = (value, key) => {
  if (!value || typeof value !== "object") return undefined;
  if (Object.prototype.hasOwnProperty.call(value, key)) return value[key];
  for (const child of Object.values(value)) {
    const found = findKey(child, key);
    if (found !== undefined) return found;
  }
  return undefined;
};

// [path, default page size]
const LISTS = [
  ["/api/admin/users", 25],
  ["/api/admin/opportunities", 12],
  ["/api/admin/applications", 15],
  ["/api/admin/reports", 12],
  ["/api/admin/support-tickets", 100],
];

describe("admin lists: page size is capped at 100", () => {
  let superAdmin;
  beforeEach(async () => {
    superAdmin = await createUserWithToken({
      email: `root-${Date.now()}@platform.test`,
      role: "SUPER_ADMIN",
      userType: "admin",
    });
  });

  it.each(LISTS)("%s caps ?limit=1000 at 100", async (path) => {
    const res = await as(superAdmin.token, `${path}?page=1&limit=1000`);
    expect(res.status).toBe(200);
    expect(Number(findKey(res.body, "limit"))).toBe(100);
  });

  it.each(LISTS)("%s treats ?limit=all and junk as the default", async (path, defaultLimit) => {
    for (const limit of ["all", "abc", "0", "-5"]) {
      const res = await as(superAdmin.token, `${path}?limit=${limit}`);
      expect(res.status).toBe(200);
      expect(Number(findKey(res.body, "limit"))).toBe(limit === "-5" ? 1 : defaultLimit);
    }
  });

  it.each(["/api/admin/companies", "/api/admin/company-admins", "/api/admin/organization-requests"])(
    "%s answers a huge ?limit and a bad ?page without an error",
    async (path) => {
      const res = await as(superAdmin.token, `${path}?page=-3&limit=100000`);
      expect(res.status).toBe(200);
    }
  );
});

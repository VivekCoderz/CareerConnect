// The dashboard's "Your Skills (N)" and the Experience card's skill count are the same number:
// every skill the fresher saved, counted once, even though only 10 chips are sent.
jest.mock("../../services/jobScraperService", () => ({
  ...jest.requireActual("../../services/jobScraperService"),
  getAggregatedOpportunities: jest.fn().mockResolvedValue({ data: [] }),
}));

const request = require("supertest");
const app = require("../../app");
const FresherProfile = require("../../models/FresherProfile");
const { createUserWithToken } = require("../helpers/createTestUser");

const auth = (identity) => ({ Authorization: `Bearer ${identity.token}` });
const named = (...names) => names.map((name) => ({ name }));

describe("fresher dashboard skill counts", () => {
  it("counts every skill once and uses the same total in both places", async () => {
    const fresher = await createUserWithToken({ email: "skills-count@example.com", userType: "fresher" });
    await FresherProfile.create({
      userId: fresher.user._id,
      skills: {
        programmingLanguages: named("JavaScript", "Python", "Java"),
        frameworks: named("React.js", "Express", "Node.js"),
        databases: named("MongoDB", "MySQL"),
        // "ReactJS" is React again, written differently.
        tools: named("Git", "Docker", "ReactJS"),
        softSkills: named("Communication"),
      },
      // Already listed above.
      primarySkills: ["JavaScript"],
    });

    const { data } = (await request(app).get("/api/fresher/dashboard").set(auth(fresher)).expect(200)).body;

    expect(data.skillDevelopment.totalSkills).toBe(11);
    expect(data.experienceSummary.skillsCount).toBe(11);
    expect(data.skillDevelopment.userSkills).toHaveLength(10);
    expect(new Set(data.skillDevelopment.userSkills).size).toBe(10);
  });
});

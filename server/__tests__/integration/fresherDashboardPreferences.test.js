// "Jobs for you" on the fresher dashboard: preferences decide what is shown (not just the
// score), and internships from the Internship collection are included.
const request = require("supertest");
const app = require("../../app");
const Internship = require("../../models/Internship");
const FresherProfile = require("../../models/FresherProfile");
const Application = require("../../models/Application");
const { createUserWithToken } = require("../helpers/createTestUser");
const { createTestJob } = require("../helpers/createTestJob");

const auth = (identity) => ({ Authorization: `Bearer ${identity.token}` });
const recommended = (fresher, query = "") => request(app).get(`/api/jobs/recommended${query}`).set(auth(fresher));
const summary = (fresher) => request(app).get("/api/dashboard/summary").set(auth(fresher));
const savePreferences = (fresher, preferences) =>
  request(app).put("/api/fresher/profile").set(auth(fresher)).send({ preferences });

const WEB_DEV = { targetRole: "Web Developer", techStack: ["MERN"], jobType: "Full-time", location: "Panipat, Haryana" };
const PANIPAT = { location: "Panipat, Haryana", city: "Panipat", workMode: "On-site" };

const createInternship = (employerId, overrides = {}) =>
  Internship.create({
    employerId,
    companyName: "Zaalima",
    title: "Software Development Intern",
    description: "Build web features with our team.",
    location: "Gurugram, Haryana",
    city: "Gurugram",
    state: "Haryana",
    workMode: "On-site",
    requiredSkills: ["HTML", "CSS", "JavaScript", "React"],
    status: "Published",
    ...overrides,
  });

describe("fresher dashboard: preferences and internships", () => {
  let employer;
  let fresher;
  beforeEach(async () => {
    employer = await createUserWithToken({ role: "employer", userType: "employer" });
    fresher = await createUserWithToken({ userType: "fresher", fullName: "Asha Verma" });
    await savePreferences(fresher, WEB_DEV).expect(200);
    // The tester's stack: HTML, CSS, JavaScript, React.
    await FresherProfile.updateOne(
      { userId: fresher.user._id },
      { $set: { skills: { technical: [{ name: "HTML" }, { name: "CSS" }, { name: "JavaScript" }, { name: "React" }] } } }
    );
  });

  test("only listings of the chosen job type and place are shown and counted", async () => {
    const local = await createTestJob(employer.user._id, { title: "React Developer", ...PANIPAT });
    // Same state counts as the fresher's area; remote work can be done from anywhere.
    const sameState = await createTestJob(employer.user._id, {
      title: "Frontend Developer", location: "Gurugram, Haryana", city: "Gurugram", workMode: "On-site",
    });
    const remote = await createTestJob(employer.user._id, { title: "React Developer", workMode: "Remote", location: "Worldwide" });
    // The tester's examples: a remote contract job and an on-site job in France.
    await createTestJob(employer.user._id, {
      title: "React Developer", employmentType: "Contract", workMode: "Remote", location: "Worldwide",
    });
    await createTestJob(employer.user._id, { title: "React Developer", location: "Paris, France", city: "Paris", workMode: "On-site" });
    await createTestJob(employer.user._id, { title: "React Developer Intern", employmentType: "Internship", ...PANIPAT });

    const { jobs, total, relaxed } = (await recommended(fresher).expect(200)).body.data;
    expect(relaxed).toBe(false);
    expect(total).toBe(3);
    expect(jobs.map((j) => j.id).sort()).toEqual([local, sameState, remote].map((j) => String(j._id)).sort());

    const { data } = (await summary(fresher).expect(200)).body;
    expect(data.matchedJobs).toBe(3);
  });

  test("the Internship chip shows internships from the Internship collection, linked as internships", async () => {
    const internship = await createInternship(employer.user._id);
    const elsewhere = await createInternship(employer.user._id, { location: "Pune, Maharashtra", city: "Pune", state: "Maharashtra" });
    await Application.create({
      candidateId: fresher.user._id,
      opportunityType: "Internship",
      internshipId: internship._id,
      employerId: employer.user._id,
    });

    // The chip picks the type, so the Full-time preference doesn't hide internships;
    // the place still applies (Pune isn't in Haryana).
    const { jobs } = (await recommended(fresher, "?type=internship").expect(200)).body.data;
    expect(jobs.map((j) => j.id)).toEqual([String(internship._id)]);
    expect(jobs[0]).toMatchObject({ opportunityType: "Internship", jobType: "Internship", company: "Zaalima", hasApplied: true });
    expect(jobs.map((j) => j.id)).not.toContain(String(elsewhere._id));
  });

  test("when nothing fits, the closest matches are shown and flagged as relaxed", async () => {
    const paris = await createTestJob(employer.user._id, {
      title: "React Developer", location: "Paris, France", city: "Paris", workMode: "On-site",
    });

    const { jobs, relaxed } = (await recommended(fresher).expect(200)).body.data;
    expect(relaxed).toBe(true);
    expect(jobs.map((j) => j.id)).toEqual([String(paris._id)]);

    // The banner counts only listings that fit.
    const { data } = (await summary(fresher).expect(200)).body;
    expect(data.matchedJobs).toBe(0);
  });
});

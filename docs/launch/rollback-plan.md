# Deploy and Rollback Plan (D01)

**Owner:** Vivek (only Vivek merges to `main` and deploys) · **Backup:** Imran · **Checked:** 3 Oct 2026 · **Updated:** 5 Oct 2026 (domain e2job.com); 1 Dec 2026 (API moved from Render to AWS Lightsail, see [aws-hosting.md](../aws-hosting.md))

## 1. Current setup

| | AWS Lightsail (API) | Vercel (frontend) |
|---|---|---|
| Service | Instance `e2job-api` (2 GB, Mumbai, static IP `65.2.230.125`), PM2 process `production-api` (plus `production-worker` once #261 merges) behind Caddy | careerconnect project (Hobby) |
| Domain | **api.e2job.com** (old: api.codeformode.in; Render's careerconnect-l1fm.onrender.com until 1 Dec 2026, now retired) | **www.e2job.com** (primary), e2job.com → www; old codeformode.in redirects (301) after launch domain works; careerconnect-v1.vercel.app kept for now |
| Branch | `main` (staging: `hardening` → api-staging.e2job.com, same server) | `main` |
| Root / commands | `/srv/e2job/production/server` · `deploy/aws/deploy.sh production` runs `npm ci --omit=dev`, reloads PM2, then waits for `/health` | default |
| Auto-deploy | GitHub Actions **Deploy to AWS** on every push to `main`. It does **not** wait for CI. Manual: Actions → Deploy to AWS → Run workflow | **Every push to `main`, does not wait for CI** |
| Deploy time | ~1 min (the job fails if `/health` doesn't answer within 60 s) | ~1 min |
| Rollback | Revert the merge on `main` (auto-deploys), or the manual steps in section 5 | Deployments → ... → **Instant Rollback** (Hobby: previous production deploy) or **Promote** |

## 2. Last known good

### On AWS (since 1 Dec 2026)

A rollback target must be **`bb7af28` or later** (the merge that added `deploy/aws/`, #300). See section 5, step 2.

| | Commit | Deploy |
|---|---|---|
| First green AWS deploy | `2b5299e` (#302, docs and quieter deploy health check) | Deploy to AWS run, 1 Dec 2026, 6:22 PM IST |
| Last known good (API) | `3807442` (#299, fresher dashboard matches; also #297, #298) | Deploy to AWS run, 1 Dec 2026, 9:20 PM IST; CI on `main` green |

Before each production merge, replace the "Last known good" row with the commit then live (`git -C /srv/e2job/production rev-parse --short HEAD` on the server, or the last green "Deploy to AWS" run).

### Before the 6 Oct deploy (historical, on Render)

| | Commit | Deploy |
|---|---|---|
| Render | `a398c4c` Hotfix: never link an employer to a company by matching name or email (PR #172, includes npm audit fixes) | Live since 4 Oct 2026, 1:28 PM (manual deploy) |
| Vercel | `a398c4c` (auto-deployed from `main`) | Check the deployment ID on the Deployments page (filter Production) and write it here. Previous: `Him96G8Bm` = `3f7ebf4` |

Update this table right before the 6 Oct merge.

## 3. Known risk: frontend goes live first

Vercel deploys as soon as `main` changes. Since 1 Dec 2026 the AWS deploy also starts on the push and takes about a minute, so the window is short, but neither waits for CI: merge only PRs whose CI is green. (On Render the API deployed only after CI and a manual deploy, so the window was several minutes.) During that window the new frontend talks to the old API.
Mitigation on deploy day:
- Deploy at low traffic (late evening).
- Turn on **maintenance mode** (Admin → Settings, S04) just before the merge and off after the smoke test. Writes return 503; reads keep working.

## 4. Deploy day (Q04, 6 Oct)

Before:
1. CI green on `launch/job-portal`. Tripti's Q01 checklist done.
2. A fresh MongoDB backup exists (I02) and its time is noted.
3. Note the current API commit (on the server: `git -C /srv/e2job/production rev-parse --short HEAD`) and the Vercel deploy in section 2.
4. API env check, in `/srv/e2job/production/server/.env` on the AWS server (values never shared in chat or the repo; after editing it, `pm2 restart production-api --update-env`):
   - Already set: `TZ=Asia/Kolkata`; `CLIENT_URL` = `https://www.e2job.com,https://e2job.com,https://www.codeformode.in,https://careerconnect-v1.vercel.app` (www.e2job.com must be first; email links use the first entry).
   - Vercel: `VITE_API_URL=https://api.e2job.com`.
   - New, set if ready: `FALLBACK_EMAIL_PROVIDER`, `FALLBACK_EMAIL_API_KEY`, `FALLBACK_EMAIL_FROM` = `noreply@e2job.com`, address only, no name (all three or none; the server logs a warning at startup if half set), optional `BREVO_DAILY_LIMIT` (default 300), `NOTIFICATION_EMAIL_DAILY_BUDGET` (default 150), `BREVO_RATE_LIMIT_RETRY_MS` (default 1500).
   - From I08: Sentry and analytics variables (ask Imran for the exact names).

Deploy:
5. Maintenance mode ON.
6. PR `launch/job-portal` → `main`, CI green, merge.
7. Watch GitHub → Actions → **Deploy to AWS** until it is green; its log ends with `production is up at <commit>`, which must match the latest commit on `main` (and the Vercel production deploy must show the same commit). If it didn't start, run it by hand (Run workflow → production). Check the API logs on the server (`pm2 logs production-api --lines 100`) for errors and the startup warnings.

Smoke test (on **www.e2job.com**, the final domain):
8. With maintenance ON (reads only): `https://api.e2job.com/health` OK · job list and a job detail page · email login (exempt) · admin login.
9. Maintenance mode **OFF**. Maintenance mode blocks Google login and apply (they are writes), so test these after turning it off: Google login · signup page (Google + email OTP) · apply as candidate · employer dashboard and create a job (location required) · shortlist one applicant.

After (dry run first, share lists with Ram, then `--apply`):
10. `node scripts/approve-existing-employers.js --before=<deploy date>` (also backfills listing approval dates).
11. `node scripts/clean-fake-student-profiles.js`.
12. `node scripts/clean-fake-fresher-professional-profiles.js` (also clears old "Industry" / "Working Professional" values).
13. `node scripts/migrate-allowcontact-false.js --before=<deploy date>` (recruiter contact becomes opt-in for profiles created before the deploy: dry run, share the count with Ram, then `--apply`).
14. Admin → Settings: set the site name to "E2Job" if it still says CareerConnect.

## 5. Rollback

Roll back if login, signup, job list or apply is broken and can't be fixed in ~15 min. There is no second backend to fail over to (Render is retired), so a rollback means running the last good code on the same AWS server.

1. **API, preferred:** on GitHub, open the merged PR → **Revert** → merge the revert PR. Pushing to `main` runs **Deploy to AWS**, which deploys the reverted code. Wait for the run to show `production is up at <commit>`.
2. **API, faster by hand** (if the revert can't wait for a PR): SSH to the server (`ssh -i <Lightsail key> ubuntu@65.2.230.125`), then
   ```bash
   cd /srv/e2job/production
   git reset --hard <last good commit>      # from section 2
   cd server && npm ci --omit=dev && pm2 reload production-api --update-env
   curl -s localhost:5000/health            # must show "OK"
   ```
   **The last good commit must be `bb7af28` or later** (after the AWS merge on 1 Dec, #300). An older commit has no `deploy/aws/` folder, so after the reset every later production *and* staging deploy fails (both run `/srv/e2job/production/deploy/aws/deploy.sh`), and the next push does not fix it by itself. If that happens, run `git -C /srv/e2job/production fetch origin main && git -C /srv/e2job/production reset --hard origin/main` on the server first.
   This lasts only until the next push to `main`, which deploys `main` again. So revert on `main` (step 1) before anyone merges anything else.
3. **Vercel:** Deployments → filter Environment: Production → last good deploy → ... → **Instant Rollback** (or **Promote**).
4. Roll back **both**, so frontend and API match.
5. Check `https://api.e2job.com/health`, login and job list again. Tell the team.
6. Fix forward on a branch, then deploy again.

If the server itself is broken (not the code): Lightsail console → `e2job-api` → **Reboot**; PM2 and Caddy start again on their own. Automatic snapshots are off (to keep the bill at $12), so a broken server is rebuilt from `docs/aws-hosting.md` (about an hour); the `.env` files must then be restored from the team password manager.

Data notes:
- New fields and indexes are additive; old code ignores them.
- The post-deploy scripts' `--apply` changes data and is not undone by a rollback. Run `--apply` only once the deploy is confirmed stable.

## 6. Rollback rehearsal (before 6 Oct)

*(Historical, done on Render. To rehearse on AWS: run step 2 of section 5 with the previous commit at a quiet time, check `/health` and login, then run Deploy to AWS by hand to return to `main`.)*

At a quiet time:
1. Vercel: Instant Rollback to the previous production deploy (`Him96G8Bm` = `3f7ebf4`), check the site loads, then **Promote** the `a398c4c` deploy back.
2. Render: Rollback to the 4 Oct 12:58 PM deploy (`3f7ebf4`), check `/health` and login (if login fails, redeploy the latest right away), then roll forward to `a398c4c` (Manual Deploy → Deploy latest commit).
3. Note the time each step took.
4. Planned: 4 Oct after 11 PM (Ram to confirm).

## 7. Open decisions for Ram

- Done 4 Oct: Render build command is `npm ci`; `TZ=Asia/Kolkata` set; `CLIENT_URL` starts with www.codeformode.in.
- Fallback email provider account (Mailjet or Resend) for C01: Imran creates it and sends the key to Vivek privately.
- Render auto-deploy did not fire after CI on 4 Oct: re-check the Auto-Deploy setting before 6 Oct; on deploy day use the 5-minute rule in step 7. (No longer applies: the API deploys to AWS from GitHub Actions since 1 Dec 2026.)
- Branch rule: any fix that goes straight to `main` must go to `launch/job-portal` first, or `main` must be merged back into `launch/job-portal` right after (Ram merged main into launch on 5 Oct after the a398c4c hotfix, so launch → main is clean).
- Vercel Hobby is non-commercial only; move to Cloudflare Pages before charging money.
- UptimeRobot (I01): Imran adds `https://api.e2job.com/health` and `https://api-staging.e2job.com/health`, and deletes the onrender.com monitor.
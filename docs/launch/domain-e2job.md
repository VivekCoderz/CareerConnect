# Domain switch: codeformode.in to e2job.com

**Decided:** 4 Oct 2026 · **Must be done by:** Mon 5 Oct night, so the 6 Oct deploy and smoke test use the final domain. · **Updated:** 1 Dec 2026, API moved from Render to AWS Lightsail ([aws-hosting.md](../aws-hosting.md)).

| | Address |
|---|---|
| Website | **https://www.e2job.com** (e2job.com redirects to www) |
| API | **https://api.e2job.com** (AWS Lightsail, static IP `65.2.230.125`; HTTPS by Caddy on the server) |
| Staging API | **https://api-staging.e2job.com** (same AWS server) |
| Support inboxes | support@, report@, employers@, grievance@, partnerships@ **e2job.com** |
| Sending address (Brevo and backup OTP provider) | noreply@e2job.com (no hyphen; replies go to support@e2job.com) |
| Old domain | www.codeformode.in and codeformode.in redirect (301) to www.e2job.com, path kept, until at least 31 Dec |

## Order of work

Do the steps in this order. Each step lists its owner. Tick each one in the team group when done.

### 1. DNS (Ram + Imran, 5 Oct morning)
1. **Imran:** Cloudflare → Add site → `e2job.com` (Free plan). Note the two Cloudflare nameservers it gives.
2. **Ram (GoDaddy, only Ram has access):** e2job.com → DNS → turn DNSSEC off if on → Nameservers → "I'll use my own" → enter the two Cloudflare nameservers → Save.
3. **Imran:** wait until Cloudflare shows the site as Active (usually under an hour). Then add:

   | Type | Name | Target | Proxy |
   |---|---|---|---|
   | CNAME | www | value Vercel shows when the domain is added (step 2.1) | Proxied |
   | A / CNAME | @ (e2job.com) | value Vercel shows for the apex | Proxied |
   | A | api | 65.2.230.125 (AWS Lightsail static IP; was a CNAME to Render until 1 Dec 2026) | **DNS only** (grey cloud; Caddy on the server gets the Let's Encrypt certificate) |
   | A | api-staging | 65.2.230.125 | **DNS only** (grey cloud) |

   SSL/TLS mode: **Full (strict)**.

### 2. Hosting (Vivek, 5 Oct, after step 1)
1. **Vercel:** Project → Domains → add `www.e2job.com` (primary) and `e2job.com` (redirect to www). Keep `www.codeformode.in` and `careerconnect-v1.vercel.app` for now.
2. **API domain:** since 1 Dec 2026 nothing to add on a host: `/etc/caddy/Caddyfile` on the AWS server already serves `api.e2job.com` and `api-staging.e2job.com`, and Caddy renews the certificates itself. (Until then this was a Render custom domain.)
3. **API env** (`/srv/e2job/production/server/.env` on the AWS server; was Render env): `CLIENT_URL=https://www.e2job.com,https://e2job.com,https://www.codeformode.in,https://careerconnect-v1.vercel.app` (www.e2job.com **first**: email links use the first entry).
4. **Vercel env:** `VITE_API_URL=https://api.e2job.com` (production). Redeploy. Check login, Google login, apply and the employer dashboard on www.e2job.com. If the API itself is down there is no second backend to switch `VITE_API_URL` to (Render is retired); follow section 5 of `docs/launch/rollback-plan.md` instead.
5. Update the domain row in `docs/launch/rollback-plan.md` and run the D01 smoke test on www.e2job.com.

### 3. Sign-in, monitoring and email (Imran, 5 Oct, after step 1)
1. **Firebase** → Authentication → Settings → Authorized domains: add `e2job.com`, `www.e2job.com`. Without this, Google sign-in fails on the new domain.
2. **reCAPTCHA** admin: add both domains.
3. **Google Cloud** → Credentials → Firebase browser API key → HTTP referrers: add `https://e2job.com/*` and `https://www.e2job.com/*` (if referrer restriction is on).
4. **Mailboxes: Zoho Mail Forever Free** (decided 4 Oct, replaces Cloudflare Email Routing; the two can't share the MX records). 5 users: ram@, vivek@, imran@, sneha@, tripti@e2job.com. support@, report@, employers@, partnerships@ and grievance@ are group addresses or aliases, not extra users. DNS records (MX, SPF, DKIM, DMARC) as Zoho's admin console shows them, all **DNS only**. Do **not** enable Cloudflare Email Routing. Send a test mail to each address.
5. **Backup OTP provider (Mailjet or Resend):** verify `e2job.com` (add their DKIM record; add their include to the **same single** SPF record as Zoho and Brevo, never a second SPF record), sender `noreply@e2job.com`, send the API key to Vivek privately. Vivek sets `FALLBACK_EMAIL_FROM=noreply@e2job.com`.
6. **Brevo** (optional, recommended): Senders & Domains → authenticate `e2job.com` (DKIM/SPF records in Cloudflare). OTP emails are then less likely to land in spam.
7. **UptimeRobot:** monitor `https://api.e2job.com/health` and `https://api-staging.e2job.com/health`. Delete the old onrender.com monitor (Render is retired since 1 Dec 2026).
8. **Umami:** add `www.e2job.com`; set `VITE_UMAMI_DOMAINS=www.e2job.com,e2job.com` on Vercel. **Sentry:** add the new domain to allowed domains if set.
9. **Old domain:** Cloudflare → codeformode.in → Rules → Redirect Rules → all requests to `https://www.e2job.com` + same path, 301. Do this **only after** www.e2job.com works end to end.

### 4. Code (Ram, done 4 Oct on launch/job-portal)
- Contact, Privacy and Terms pages: the 5 inboxes are now @e2job.com (`client/src/config/legal.js`).
- Notification email fallback link: https://www.e2job.com.
- Launch posts, support playbook, rollback plan and monitoring docs updated.

### 5. SEO (Sneha, in G02)
- Canonical URLs, Open Graph `og:url`, sitemap entries and `robots.txt` use **https://www.e2job.com**.
- `client/vercel.json` rewrite: `/sitemap.xml` to `https://api.e2job.com/sitemap.xml`.

### 6. Test (Tripti, after steps 1 to 3)
On www.e2job.com: open the home page, a job page and /privacy; Google sign-in; email sign-up (one OTP only); apply as a candidate; employer dashboard; admin login. Check that a notification email link opens www.e2job.com, that codeformode.in redirects (after step 3.9), and that each support inbox receives mail.

### 7. Outside the code (Ram)
- Launch posts, WhatsApp/Telegram channel descriptions, LinkedIn page website field: www.e2job.com.
- Brand name: **E2Job** (decided 5 Oct). Renamed in the app, emails and legal pages on launch/job-portal; the stored listing source value stays "CareerConnect" internally. A designed logo is still to come (text wordmark for now).

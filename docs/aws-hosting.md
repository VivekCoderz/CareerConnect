# API hosting on AWS Lightsail

Live since 1 Dec 2026: instance `e2job-api`, static IP `65.2.230.125`, Mumbai (ap-south-1a), 2 GB plan at a fixed $12 a month (plus 18% GST). Automatic snapshots are off to keep the bill at $12, and a $12 monthly budget alert emails Ram Mohan sir and Vivek. The bill is paid by card AutoPay.

The API moved from Render to this server (agreed by Ram Mohan sir on 1 Dec 2026). Production and staging run on the same server, each from its own checkout. The website stays where it was (production www.e2job.com on Vercel, staging on Cloudflare) and the database on MongoDB Atlas.

| | Production | Staging |
|---|---|---|
| Domain | `api.e2job.com` | `api-staging.e2job.com` |
| Branch | `main` | `hardening` |
| Folder | `/srv/e2job/production` | `/srv/e2job/staging` |
| Port (local only) | 5000 | 5100 |
| PM2 processes | `production-api`, `production-worker` | `staging-api`, `staging-worker` |

The worker processes start only once `server/worker.js` exists on that branch (PR #261).

## Files

- [`deploy/aws/setup.sh`](../deploy/aws/setup.sh): one-time server setup (swap, Node.js 24, PM2, Caddy, GitHub deploy key).
- [`deploy/aws/deploy.sh`](../deploy/aws/deploy.sh): pulls a branch, installs, restarts with PM2, then waits for `/health`.
- [`deploy/aws/ecosystem.config.js`](../deploy/aws/ecosystem.config.js): the PM2 process list.
- [`deploy/aws/Caddyfile`](../deploy/aws/Caddyfile): HTTPS and the reverse proxy for both domains, WebSockets included.
- [`.github/workflows/deploy-aws.yml`](../.github/workflows/deploy-aws.yml): deploys on every push to `main` or `hardening`, once `AWS_DEPLOY_ENABLED` is on.

## First-time setup

### 1. Create the server (Lightsail console)

1. *Create instance*. Region **Mumbai (ap-south-1)**. Platform **Linux/Unix**, blueprint **OS Only → Ubuntu 24.04 LTS**.
2. Plan: **2 GB RAM, 2 vCPUs, 60 GB SSD, with public IPv4** (about $12 a month). Name it `e2job-api`.
3. *Networking*: create a **static IP** and attach it to the instance (free while attached). In the IPv4 firewall, allow SSH (22), HTTP (80) and HTTPS (443).
4. Download the instance's SSH key (*Account → SSH keys*). Keep it in the password manager, never in chat.

### 2. Set up the server

```bash
scp -i LightsailKey.pem deploy/aws/setup.sh deploy/aws/deploy.sh ubuntu@<static-ip>:~
ssh -i LightsailKey.pem ubuntu@<static-ip> 'bash setup.sh'
```

Add the key it prints to GitHub under *repository Settings → Deploy keys*, read-only.

### 3. Environment variables

On the server, create `/srv/e2job/production/server/.env` and `/srv/e2job/staging/server/.env`. Copy every variable from the matching Render service (*Environment*), then:

- add `TRUST_PROXY_HOPS=1` (Caddy is one proxy in front of the API);
- add `RENDER=true`: neither Render service sets `NODE_ENV`, and several production checks (secure cookies, captcha, Cloudinary course uploads) test `RENDER === "true"`, so this keeps them on;
- leave out `PORT` (PM2 sets it).

The folders don't exist yet, so first run `bash ~/deploy.sh production` and `bash ~/deploy.sh staging`: each clones its branch and stops at the missing `.env`. Add the two `.env` files, then go on to step 5. Keep them readable only by the `ubuntu` user (`chmod 600`).

### 4. MongoDB Atlas

If an Atlas project has an IP access list, add the server's static IP under *Network Access*. The staging cluster is in AWS Mumbai (`aps1`), so the server and the database are in the same region. Check that the production cluster is too.

### 5. Start the API

```bash
bash /srv/e2job/production/deploy/aws/deploy.sh production
bash /srv/e2job/production/deploy/aws/deploy.sh staging
pm2 status
sudo cp /srv/e2job/production/deploy/aws/Caddyfile /etc/caddy/Caddyfile && sudo systemctl reload caddy
```

Each `deploy.sh` run ends with "… is up" once `/health` answers on its local port.

### 6. Switch DNS (Cloudflare)

Replace the `api` and `api-staging` CNAME records (they point at onrender.com) with **A records** to the static IP, proxy status **DNS only** (grey cloud). Within a few minutes Caddy gets the HTTPS certificates (`sudo journalctl -u caddy -f`), and then `https://api.e2job.com/health` answers from AWS.

### 7. Automatic deploys

Create a separate key for GitHub Actions, so the Lightsail key never leaves the password manager:

```bash
ssh-keygen -t ed25519 -N "" -f gha_deploy -C "github-actions-deploy"
ssh -i LightsailKey.pem ubuntu@<static-ip> 'cat >> ~/.ssh/authorized_keys' < gha_deploy.pub
ssh-keyscan <static-ip>   # output goes in AWS_KNOWN_HOSTS
```

In GitHub, under *Settings → Secrets and variables → Actions*:

- **secrets:** `AWS_HOST` (the static IP), `AWS_SSH_KEY` (contents of `gha_deploy`), `AWS_KNOWN_HOSTS` (the `ssh-keyscan` output);
- **variable:** `AWS_DEPLOY_ENABLED` = `true`.

Pushes to `main` then deploy production and pushes to `hardening` deploy staging. The workflow file has to be on `hardening` too, so sync `main` into `hardening` after this merges. To deploy by hand, use *Actions → Deploy to AWS → Run workflow*.

### 8. Retire Render

The Render workspace was already suspended for an unpaid invoice when the API moved (1 Dec 2026), so Render is not a fallback. Delete the Render services once the invoice question is settled. For rolling back a bad deploy on AWS, see section 5 of [launch/rollback-plan.md](launch/rollback-plan.md).

## Day to day

```bash
pm2 status                       # what's running
pm2 logs production-api          # live logs (production-worker, staging-api, staging-worker)
pm2 restart staging-api          # restart after editing a .env
sudo systemctl status caddy      # HTTPS
```

Ubuntu installs security updates by itself (`unattended-upgrades`). Reboot from the Lightsail console when it asks; PM2 and Caddy start again on their own.

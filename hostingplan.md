# CareerConnect Hosting Plans

## Production Hosting & Services

| Service | Plan | Details |
|---|---|---|
| AWS Lightsail | $12/month (2 GB, Mumbai) | Backend hosting for production and staging, always on |
| Cloudflare Pages | Free | Website (www.e2job.com, staging.e2job.com) |
| MongoDB Atlas | Free | Production database |
| Cloudinary | Free | Media and file storage |
| Brevo | Free | Email service with 300 emails/day limit |

## AWS Backend Deployment (since 1 Dec 2026)

- **Server:** Lightsail instance `e2job-api`, static IP `65.2.230.125`, Mumbai (ap-south-1)
- **Production:** `api.e2job.com`, branch `main`
- **Staging:** `api-staging.e2job.com`, branch `hardening`
- **Auto Deploy:** GitHub Actions (`.github/workflows/deploy-aws.yml`) on every push
- **Billing:** fixed $12/month plus GST, card AutoPay, $12 budget alert
- **Details:** [docs/aws-hosting.md](docs/aws-hosting.md)

Render (free plan) hosted the API until 1 Dec 2026, when the workspace was suspended for an unpaid invoice.

## MongoDB Atlas

- **Plan:** Free
- **Usage:** Production database for CareerConnect

## Cloudinary

- **Plan:** Free
- **Usage:** Media and file storage

## Brevo

- **Plan:** Free
- **Email Limit:** 300 emails/day

> Note: Service plans and limits may change according to the respective
> provider's current policies.
# Environment Checklist

Commit `.env.example` with **blank values only**. Server secrets never go into `NEXT_PUBLIC_*`.

| Group | Variables | Notes |
|---|---|---|
| Shared | `APP_ORIGIN`, `INTERNAL_API_URL`, `PORT`, `NODE_ENV`, `LOG_LEVEL`, `TRUST_PROXY_HOPS` | One public HTTPS origin for web and API |
| Database | `DATABASE_URL`, `TEST_DATABASE_URL` | Must be different databases. Rollback is allowed only on the test DB. |
| Identity | `SESSION_SECRET`, `OTP_HMAC_SECRET`, PIN settings | Server only |
| Mail | `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `MAIL_FROM` | Local mail catcher in dev. Never log codes. |
| Storage | `S3_REGION`, `S3_BUCKET`, `S3_ENDPOINT`*, `S3_PUBLIC_UPLOAD_ENDPOINT`*, `S3_FORCE_PATH_STYLE`* | *Local only. The browser must reach the signed host with its exact scheme and port. Separate staging and prod buckets; instance roles on AWS. |
| Payments | `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`, `PAYMENT_MODE`, `CHECKOUT_ENABLED=false` | Webhook secret is separate from the key secret |
| Worker | `IMAGE_CONCURRENCY=1`, lease or heartbeat, 5 attempts, exponential delay, 5-min photo URL and upload policy TTL, expiry and purge settings | |

## Local run (once scripts exist)
```powershell
npm ci
npm run infra:up      # Postgres 17 (127.0.0.1:55432) + SeaweedFS S3 (127.0.0.1:8333); mail catcher arrives in P07
npm run infra:check   # object round-trip, anonymous access denied, persistence markers
npm run db:migrate
npm run dev           # web :3000, api :3900
# check http://localhost:3000 and http://localhost:3900/api/v1/health/ready
npm run test:integration
npm run test:e2e
```
`npm run infra:down` never deletes volumes.

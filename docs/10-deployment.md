# Deployment on Hostinger Business

The current step-by-step guide (build and start commands, variables, first run, cron) is `DEPLOY.md`. This file keeps the background and the VPS fallback.

1. Create the subdomain `cms.excelsiorcarslondon.co.uk` in hPanel and enable SSL.
2. Create the MySQL database and user in hPanel. Put the connection string in `DATABASE_URL`.
3. Create the Node.js app for the subdomain (connect the GitHub repo if hPanel offers it, otherwise upload the build). Node LTS. Build `npm run build` (runs `prisma generate`, `prisma migrate deploy`, `next build`), start `npm start`.
4. Add all environment variables from 03-architecture.md in the app settings.
5. Add an hourly cron job in hPanel:
   `curl -fsS -X POST -H "x-job-secret: <JOB_SECRET>" https://cms.excelsiorcarslondon.co.uk/api/jobs/sync`
   and a nightly one for `/api/jobs/retention` and a daily one for `/api/jobs/reconcile`.
6. Find the server's outbound IP with a one-off cron or SSH: `curl https://api.ipify.org`. Send it to HolidayTaxis if they whitelist.
7. If HolidayTaxis requires a fixed IP and the shared IP is not accepted, move to a Hostinger VPS (same code; steps: set up VPS, get the new IP whitelisted first, move the database with mysqldump, copy env vars, set cron, switch DNS).

## Hostinger deployment checklist (task 07, 8 Dec 2026)

**Build and start** (Node.js app in hPanel, Node 22 LTS or newer)
- Build command: `npm run build` (since 11 Dec 2026 it runs `prisma generate`, `prisma migrate deploy` and `next build`)
- Start command: `npm start` (`scripts/start.mjs` runs `next start -p $PORT`)
- `npm ci` must install dev dependencies (prisma CLI, tsx): do not set `NODE_ENV=production` for the install step, or use `npm ci --include=dev`.

**Environment variables** (hPanel app settings; names as in 03-architecture.md and `.env.example`)
- Required: `APP_URL`, `AUTH_SECRET` (32+ chars), `JOB_SECRET` (long random), `DATABASE_URL`, `HTX_BASE_URL`, `HTX_API_KEY`, `HTX_VERSION=2026-A`, `HTX_USE_MOCK=false`, `HTX_CONTRACT_START`, `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `ALERT_EMAIL_FROM`, `ALERT_EMAIL_TO`.
- Optional: `SYNC_OVERLAP_HOURS` (2), `DATA_RETENTION_MONTHS` (12), `TZ_DISPLAY`, `SENTRY_DSN` (empty = off; it is read at build time for the browser too, so rebuild after changing it).
- Auth.js: `AUTH_URL` (public URL), `AUTH_TRUST_HOST=true`.
- Once only: `ADMIN_EMAIL`, `ADMIN_NAME` for `npm run db:seed-admin`. Leave `ADMIN_PASSWORD` unset: the script asks for it with hidden input.

**First run**
1. `npm run db:seed-admin` over SSH, sign in, turn on 2FA in Settings and store the recovery codes.
2. Settings > Integration: note the outbound IP and send it to HolidayTaxis if they whitelist.
3. Initial load over SSH, not over HTTP: `npm run job:initial-load` (prints the result; exit code 0 = success).
4. Then `npm run job -- reconcile` once, and compare counts with the HolidayTaxis supplier view.
5. Settings > Alerts: "Send a test email".

**Demo data for a client walkthrough** (DEPLOY.md section 7): `npm run db:seed-demo -- --confirm-demo` while `HTX_API_KEY` is empty or `pending`; an amber "Demo data" chip shows in the top bar. Before go-live run `npm run db:wipe-demo` (type DELETE) and check the chip is gone.

**Cron jobs** (hPanel > Cron jobs; replace `<JOB_SECRET>`; times are server time)
```
# hourly sync, minute 5
5 * * * *  curl -fsS -m 600 -X POST -H "x-job-secret: <JOB_SECRET>" https://cms.excelsiorcarslondon.co.uk/api/jobs/sync
# daily reconciliation, 05:15
15 5 * * * curl -fsS -m 600 -X POST -H "x-job-secret: <JOB_SECRET>" https://cms.excelsiorcarslondon.co.uk/api/jobs/reconcile
# nightly retention, 03:30
30 3 * * * curl -fsS -m 600 -X POST -H "x-job-secret: <JOB_SECRET>" https://cms.excelsiorcarslondon.co.uk/api/jobs/retention
```
The secret then lives in the crontab, which only the hPanel account can see. Alternative without the secret in the crontab: `cd <app dir> && npm run job -- sync` (the cron shell must have the env vars). Check the first runs on the Sync log.

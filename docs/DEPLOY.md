# Deploying to Hostinger (Node.js Web App, GitHub)

Step-by-step for the Hostinger Business plan. Background, the fixed-IP question and the VPS fallback are in `10-deployment.md`.

## 1. Before the first deploy

1. hPanel: create the subdomain `bms.excelsiorcarslondon.co.uk` and turn on SSL.
2. hPanel > Databases: create a MySQL database and user. Note the connection string:
   `mysql://USER:PASSWORD@HOST:3306/DATABASE` (URL-encode special characters in the password).
3. Generate two long random secrets, one for `AUTH_SECRET` and one for `JOB_SECRET`:
   `node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"`

## 2. Create the Node.js app

hPanel > Websites > Add website > Node.js app > Import from GitHub, then pick the `excelsior-cms` repository, branch `main`.

| Setting | Value |
| --- | --- |
| Framework | Next.js |
| Node version | 22 |
| Package manager | npm |
| Build command | `npm run build` |
| Start command | `npm start` |
| Root directory | repository root |

What the scripts do:
- `npm run build` runs `prisma generate`, then `prisma migrate deploy` (applies new migrations to the production database), then `next build`. So `DATABASE_URL` must be set **before** the first build, and every deploy migrates the database before the new code goes live. A failed migration fails the build, and the running version stays up.
- `npm start` runs `next start` on the port Hostinger passes in `PORT` (3000 if unset).
- The install step must include dev dependencies (`prisma`, `tsx`). Do not set `NODE_ENV=production` for the install, or use `npm ci --include=dev`.

Every push to `main` redeploys (if auto-deploy is on in the app settings).

## 3. Environment variables

Add these in the app's environment variables screen. `.env.example` lists the same names with empty values. Never commit real values.

| Variable | Required | Value |
| --- | --- | --- |
| `DATABASE_URL` | yes | MySQL connection string from step 1 |
| `AUTH_SECRET` | yes | random, 32+ characters. Changing it signs everyone out and makes stored 2FA secrets unreadable (recovery codes still work) |
| `AUTH_URL` | yes | `https://bms.excelsiorcarslondon.co.uk` |
| `AUTH_TRUST_HOST` | yes | `true` (behind Hostinger's proxy) |
| `APP_URL` | yes | `https://bms.excelsiorcarslondon.co.uk` (links in emails) |
| `JOB_SECRET` | yes | random, long. Without it the `/api/jobs/*` routes answer 503 |
| `HTX_BASE_URL` | yes | HolidayTaxis Supplier Connect base URL |
| `HTX_API_KEY` | yes | HolidayTaxis API key |
| `HTX_VERSION` | yes | `2026-A` (sent as the `VERSION` header) |
| `HTX_USE_MOCK` | yes | `false` |
| `HTX_CONTRACT_START` | yes | `YYYY-MM-DD`, start of the initial load |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS` | yes | Hostinger mailbox SMTP (port 465) |
| `ALERT_EMAIL_FROM` | yes | sender, e.g. `noreply@excelsiorcarslondon.co.uk` |
| `ALERT_EMAIL_TO` | yes | where alerts go (Settings can override it) |
| `ADMIN_EMAIL` | first run | email of the admin account for `db:seed-admin` |
| `ADMIN_NAME` | no | display name, default "Admin" |
| `ADMIN_PASSWORD` | **leave unset** | `db:seed-admin` asks for it with hidden input instead |
| `SYNC_OVERLAP_HOURS` | no | default `2` |
| `DATA_RETENTION_MONTHS` | no | default `12` |
| `TZ_DISPLAY` | no | `Europe/London` |
| `SENTRY_DSN` | no | empty = off. Also used by the browser at build time, so redeploy after changing it |

Do not set `NODE_ENV` yourself. Next.js sets it to `production` for `next build` and `next start`.

## 4. First run (over SSH)

hPanel > Advanced > SSH access. `cd` into the app directory. If the shell does not have the app's variables, set the ones a command needs for that session only, without putting them in history: `read -rs DATABASE_URL && export DATABASE_URL` (paste, Enter). Same for any other secret.

1. **Admin account**: `ADMIN_EMAIL=you@example.com npm run db:seed-admin`
   It asks for the password twice with nothing shown on screen (12+ characters). Re-running resets the password and ends existing sessions.
2. Sign in at `https://bms.excelsiorcarslondon.co.uk`, turn on 2FA in Settings and store the recovery codes offline.
3. Settings > Integration: note the outbound IP and send it to HolidayTaxis if they whitelist.
4. **Initial load**: `npm run job:initial-load` (prints the result; exit code 0 = success). Use the shell, not the HTTP route: it can run longer than the proxy allows.
5. `npm run job -- reconcile` once, then compare counts with the HolidayTaxis supplier view.
6. Settings > Alerts: "Send a test email".
7. Add the cron jobs below, and check the first runs on the Sync log.

Never run `npm run db:seed` in production: it refuses to run when `NODE_ENV=production`. For a client walkthrough on the server use `npm run db:seed-demo` instead (section 7).

## 5. Cron jobs

hPanel > Advanced > Cron jobs. Replace `<JOB_SECRET>` with the real secret. Times are server time. Every route takes `POST` with the secret in the `x-job-secret` header (never in the URL). Alerts are checked after every call, so there is no separate alerts route.

| Route | Schedule | Cron | Purpose |
| --- | --- | --- | --- |
| `/api/jobs/sync` | hourly, minute 5 | `5 * * * *` | last-action sync of new and changed bookings |
| `/api/jobs/reconcile` | daily, 05:15 | `15 5 * * *` | arrivals, departures and tailormade for the next 72 h, to catch anything missed |
| `/api/jobs/retention` | nightly, 03:30 | `30 3 * * *` | removes personal data older than `DATA_RETENTION_MONTHS` |
| `/api/jobs/initial-load` | **no cron** | one-off | full load from `HTX_CONTRACT_START`; run `npm run job:initial-load` over SSH instead (step 4) |

```
5 * * * *  curl -fsS -m 600 -X POST -H "x-job-secret: <JOB_SECRET>" https://bms.excelsiorcarslondon.co.uk/api/jobs/sync
15 5 * * * curl -fsS -m 600 -X POST -H "x-job-secret: <JOB_SECRET>" https://bms.excelsiorcarslondon.co.uk/api/jobs/reconcile
30 3 * * * curl -fsS -m 600 -X POST -H "x-job-secret: <JOB_SECRET>" https://bms.excelsiorcarslondon.co.uk/api/jobs/retention
```

If the initial load ever has to go over HTTP (no SSH), run it once by hand, not from cron:
`curl -fsS -m 3600 -X POST -H "x-job-secret: <JOB_SECRET>" https://bms.excelsiorcarslondon.co.uk/api/jobs/initial-load`

Responses: 200 done, 401 wrong or missing secret, 409 another run holds the lock (harmless, the next run catches up), 502 run failed (an alert email follows), 503 `JOB_SECRET` not set.

The secret then sits in the crontab, which only the hPanel account can see. To keep it out of the crontab, run the job through the CLI instead (the cron shell must have the app's variables): `cd <app dir> && npm run job -- sync` (also `reconcile`, `retention`).

## 6. After each deploy

- Check the build log: `prisma migrate deploy` should say which migrations it applied, or "No pending migrations".
- Open the site, sign in, and check the sync chip in the top bar turns green after the next hourly run.

## 7. Demo data for a client walkthrough

Before go-live the server can show demo bookings so the client can try every screen. Only while `HTX_API_KEY` is empty or `pending`: demo bookings must never sit next to a live HolidayTaxis connection.

1. Load: `npm run db:seed-demo -- --confirm-demo` over SSH. Same data as `db:seed` locally: 4 demo drivers, 4 demo vehicles and 12 bookings with refs `DEMO-100001` to `DEMO-100012`, dated from today. It never creates or changes users (create the admin with `db:seed-admin`). Re-running replaces the demo bookings.
   - Without `--confirm-demo` it refuses in production.
   - It refuses (any environment, flag or not) when `HTX_API_KEY` is anything other than empty or `pending`.
2. While any `DEMO-` booking exists, the top bar shows an amber **Demo data** chip.
3. Remove: `npm run db:wipe-demo`. It lists what it will delete (the `DEMO-` bookings with their journeys, versions, history events, notes and assignments; the demo drivers `demo-driver-1` to `-4` and vehicles `LD24 XKE`, `LB73 PRV`, `LN22 HTX`, `LG71 EXC` with every assignment to them; API call log rows for `DEMO-` refs), asks you to type `DELETE`, then prints what it removed. Anything else cancels. Users, settings and sync runs are not touched. Safe to run again: with nothing left it says so.

## 8. Go-live checklist

- [ ] Production `HTX_API_KEY`, `HTX_BASE_URL` and `HTX_USE_MOCK=false` set (after the demo data is gone).
- [ ] **Run `npm run db:wipe-demo` and check the "Demo data" chip is gone** (reload any page).
- [ ] Admin created with `db:seed-admin`, 2FA on, recovery codes stored; `ADMIN_PASSWORD` not set.
- [ ] Initial load and one reconcile done (section 4); counts match the HolidayTaxis supplier view.
- [ ] Cron jobs added (section 5) and the first runs checked on the Sync log.
- [ ] Settings > Alerts: test email received. Full list: `docs/FINAL-REPORT.md` section 6.

## 9. Troubleshooting

**Build fails with "Node.js worker processes could not connect to Turbopack ... connect ECONNREFUSED 127.0.0.1"** (while running the `@tailwindcss/turbopack` loader on `src/app/globals.css`). Hostinger's build sandbox blocks loopback TCP, and by default Turbopack runs JS loaders in child processes that talk to it over `127.0.0.1`. `next.config.ts` sets `experimental.turbopackPluginRuntimeStrategy: "workerThreads"`, so the loaders run in worker threads in the same process and no socket is opened.
- Next.js ignores this setting and goes back to child processes on Node.js 24.13.1 and newer (a Node teardown bug). Choose Node.js 22 in hPanel; if the error comes back on a newer Node, that is the cause.
- Fallback if it still fails: build with webpack instead, by changing the build script to `prisma generate && prisma migrate deploy && next build --webpack`.

**After signing in, the dashboard flashes and then "This page couldn't load"; the server log shows "failed to get redirect response TypeError: fetch failed".** When a Server Action calls `redirect()`, Next.js fetches the redirect target from its own host over HTTP, and Hostinger's sandbox blocks loopback connections (the same cause as the Turbopack `ECONNREFUSED` build error). Sign-in, the 2FA step, log out, change password and "Sign out on every device" no longer redirect from the server: the action calls Auth.js `signIn`/`signOut` with `redirect: false`, returns, and the browser does a full page load (`window.location.assign`) to the callbackUrl, `/` or `/login`. Do not add `redirect()` (or `signIn`/`signOut` without `redirect: false`) to a Server Action. Redirects in pages and in `src/proxy.ts` are fine: they make no server-side request.
- Session ended during use (8 hours idle, password changed, "Sign out on every device", account disabled): every Server Action checks the session first with `getActionUser()` and, if it has ended, clears the session cookie and returns an "unauthorised" result instead of redirecting. The page then loads `/login` (`withSession()` in `src/lib/auth/with-session.ts`); nothing is sent to HolidayTaxis. `requireUser()`, which does redirect, is for pages only. A new Server Action must follow the same pattern and be added to the list in `src/app/(app)/actions-session.test.ts`.

**Pages fail with error 1267 "Illegal mix of collations (utf8mb4_unicode_ci,IMPLICIT) and (...)" on `prisma.booking.findFirst`** (production MariaDB 12; local MySQL 8 never shows it). Every text column is `utf8mb4_unicode_ci`. Left alone, the database driver sends `SET NAMES utf8mb4`, and MariaDB 11.5+ maps that to `utf8mb4_uca1400_ai_ci` through `character_set_collations`, so query parameters and literals carry a different collation from the columns. Prisma's `startsWith` and `contains` filters compile to `LIKE CONCAT(?, '%')`, which then fails. The top bar's "Demo data" check (`hasDemoData`) runs one on every page; the bookings, drivers and vehicles searches use the same shape. `src/lib/db.ts` now pins the connection to `utf8mb4_unicode_ci` (`collation` and an `initSql` of `SET NAMES utf8mb4 COLLATE utf8mb4_unicode_ci`, added to `DATABASE_URL` for the driver), on MariaDB and MySQL alike.
- Do not set `charset`, `collation` or `initSql` in `DATABASE_URL` in hPanel: `db.ts` replaces them.
- Check from the server: `SELECT @@collation_connection` through the app's connection should return `utf8mb4_unicode_ci`. The database and table defaults (`utf8mb4_unicode_ci`) need no change.
- The 10 JSON columns (`LONGTEXT ... utf8mb4_bin` on MariaDB) are not involved: no query filters on them or compares them with text; they are only read.
- `db.ts` also turns off Prisma's relation joins. The adapter already does that on MariaDB, but turns them on for MySQL 8.0.13+, where `include`s become one `JSON_OBJECT` query; off everywhere, local MySQL runs the same SQL as production.

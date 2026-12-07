# Security and data protection

The portal holds personal data of HolidayTaxis customers (names, phone numbers, flights, hotels) and of our drivers. UK GDPR applies. A leak would also put the HolidayTaxis contract at risk. Treat every item below as a v1 requirement, not a later improvement.

### Secrets
- API keys, DB URL, SMTP password, sync secret and auth secret live only in environment variables (hPanel). Never in code, never in the repo, never in a chat or AI prompt.
- `.env*` in `.gitignore` from the first commit. Commit only `.env.example` with empty values.
- Turn on GitHub secret scanning and push protection. Repo is private.
- Separate keys for staging and production. Never use production keys on a laptop.
- If a key leaks: ask HolidayTaxis to revoke and reissue it the same day, rotate every other secret, check `api_calls` for unknown activity.
- Claude Code: add a deny rule so the agent cannot read env files, e.g. in `.claude/settings.json`:
  `{"permissions": {"deny": ["Read(./.env)", "Read(./.env.*)"]}}`. Do the same in Antigravity if it supports it, or keep `.env` outside the project folder during development.

### Login and access
- One admin account. Password hashed with argon2id (or bcrypt cost 12+). Minimum 12 characters.
- TOTP two-factor authentication for the admin (authenticator app). Recovery codes shown once.
- Login rate limit and lockout after repeated failures. Email alert to the admin on every new login.
- Session cookie: HttpOnly, Secure, SameSite=Lax. Idle timeout 8 hours.
- Middleware protects every page and API route. Deny by default; only `/login` and `/api/jobs/*` are public.
- `/api/jobs/*` require a long random secret in a header, compared in constant time. No secret in query strings (they end up in logs).
- 2FA on the GitHub account, the Hostinger account and the mailbox that sends alerts.

### Application
- HTTPS only (Hostinger SSL) with HSTS.
- Security headers: Content-Security-Policy, X-Frame-Options DENY, X-Content-Type-Options nosniff, Referrer-Policy strict-origin-when-cross-origin, Permissions-Policy.
- All database access through Prisma (parameterised). No raw SQL built from strings.
- Validate every form and API input with Zod. Treat data from HolidayTaxis as untrusted too: render it as text, never as HTML (no `dangerouslySetInnerHTML`).
- Server Actions or same-origin checks on all state-changing requests (CSRF).
- `noindex, nofollow` on every page and a `robots.txt` that disallows all. The portal is not linked from the WordPress site.
- `npm audit` before each release; Dependabot for weekly dependency updates; commit the lockfile.

### Implementation notes (task 03, 6 Dec 2026)
- **Passwords:** argon2id via `@node-rs/argon2` (19 MiB memory, 2 iterations, OWASP minimum), 12 to 256 characters. Unknown emails still run a hash check so response time does not reveal which emails exist. `npm run db:seed-admin` creates or resets the admin from `ADMIN_EMAIL` / `ADMIN_PASSWORD` (and optional `ADMIN_NAME`); remove `ADMIN_PASSWORD` from the environment after use. Resetting increments `session_version`, which signs out every existing session.
- **Lockout:** `login_attempts` stores sha256 keys of the email and the IP (never the raw values) with a success flag. Login is refused for 15 minutes after 5 failures for one email (counted since its last success) or 20 failures from one IP. Rows older than 24 h are purged. All failures show the same "Email or password is incorrect" message; a lockout shows "Too many sign-in attempts".
- **2FA:** TOTP (SHA-1, 6 digits, 30 s, ±1 step), enforced at login once `totp_enabled_at` is set. Codes cannot be replayed: the last used step is stored and only a later step is accepted. The TOTP secret is encrypted at rest with AES-256-GCM using a key derived from `AUTH_SECRET`. **Rotating `AUTH_SECRET` makes the stored TOTP secret unreadable:** sign in with a recovery code, then set 2FA up again. Ten recovery codes are stored as sha256 hashes and each works once. The setup screen comes with Settings (task 07); `enableTwoFactor` / `disableTwoFactor` in `src/lib/auth/two-factor.ts` are ready for it.
- **Sessions:** Auth.js JWT in an HttpOnly, SameSite=Lax cookie (Secure on https), 8 h rolling (refreshed every 5 min of activity, so 8 h idle timeout). Every page and server action re-checks the user in the database (`active`, `session_version`), so deactivating the user or resetting the password ends sessions immediately.
- **Proxy:** `src/proxy.ts` (Next 16's name for middleware) denies by default. Public: `/login`, `/api/auth/*` (Auth.js endpoints) and `/api/jobs/*` (secret header). Unauthenticated pages redirect to `/login?callbackUrl=…` (relative paths only, no open redirect); APIs get 401 JSON.
- **Login alert:** every successful login emails `ALERT_EMAIL_TO` with time (UK), IP, browser and whether 2FA was used. Skipped quietly when SMTP is not configured (a warning is logged in production).
- **CSP:** set statically in `next.config.ts`. `script-src` needs `'unsafe-inline'` because Next's partial prerendering serves a static shell with inline bootstrap scripts, and a nonce would force every page to render dynamically. Everything else is locked to `'self'`; `frame-ancestors 'none'`, `object-src 'none'`, `form-action 'self'`. HSTS 2 years with includeSubDomains. `upgrade-insecure-requests` is left out because HSTS and the host's https redirect already cover it.

### Implementation notes (task 07, 8 Dec 2026)
- **Settings:** changing the sign-in email needs the current password; changing the password needs the current one, then bumps `session_version` (every session ends, this one too). Turning 2FA off needs the password and a code (app or recovery). 2FA setup: the server creates the secret and hands it to the browser sealed (AES-GCM, 15-minute limit, bound to the user's email), so the browser cannot choose a secret; nothing is saved until a correct code is entered. "Sign out on every device" bumps `session_version`. Each of these emails the alert address.
- **Sentry:** `src/instrumentation.ts` (server, `onRequestError`) and `src/instrumentation-client.ts` (browser) load `@sentry/nextjs` only when `SENTRY_DSN` is set; empty = nothing loaded. `next.config.ts` passes the DSN to the browser at build time and adds its origin to CSP `connect-src`. Options: `sendDefaultPii: false`, `tracesSampleRate: 0`, no replay. `lib/sentry-scrub.ts` (`beforeSend` / `beforeBreadcrumb`) removes user, extra data, cookies, bodies, headers (except user agent), query strings and stack-frame variables, drops click/input breadcrumbs, and replaces emails and phone numbers in messages with `[email]` / `[phone]`. Not wired: the Sentry build plugin (source maps upload); add `withSentryConfig` later if readable stack traces are needed.
- **Retention:** built as specified, see 05-sync-and-jobs.md. Drivers who leave are still deactivated or deleted by hand.
- **Alerts:** sync failure, stale sync, repeated 401s, pending within 24 h, plus every sign-in and security change; see 05-sync-and-jobs.md.

### Data minimisation and retention
- Store only what the operation needs. Payment data never reaches us; do not add fields for it.
- Logs (`api_calls`, Sentry, console) never contain the API key, passenger names, phone numbers or addresses. Log booking refs only. Scrub PII in Sentry (`sendDefaultPii: false` plus a beforeSend filter).
- `raw_json` and `booking_versions` contain personal data and follow the same retention rule as bookings.
- Retention: a nightly job anonymises passenger name, phone and address fields on bookings whose travel date is older than a set period (default 12 months, client to confirm with their accountant/legal adviser), and deletes old `booking_versions`.
- Driver data: only what HolidayTaxis needs plus what dispatch needs. Delete or anonymise drivers who leave.

### Database and backups
- MySQL user for the app has rights on its own database only. Remote MySQL access stays off.
- Daily backup kept off the server (Hostinger backups plus a weekly encrypted export to separate storage). Test a restore once before go-live.
- Development uses mock or staging data only. Never copy the production database to a laptop.

### Audit and monitoring
- `booking_events` records every admin action (accept, reconfirm, query, allocate) with time and user.
- Alerts to info@excelsiorcarslondon.co.uk: sync failure, no successful sync in 3 hours, repeated 401s from HolidayTaxis (possible key or IP problem), new admin login.

### If something goes wrong
1. Contain: disable the admin account or take the portal offline, rotate all secrets.
2. Find out what was exposed using `api_calls`, `booking_events` and hosting logs.
3. UK GDPR: a personal data breach that risks people's rights must be reported to the ICO within 72 hours of becoming aware of it. The client decides this with their adviser.
4. Tell HolidayTaxis as the supplier agreement requires.
5. Write down what happened and what changed.

### Pre-go-live security checklist
Status after task 07 (8 Dec 2026). Items marked "not done" need the live environment or the client.

- [ ] No secrets in the repo history (`gitleaks detect`). **Partly done:** gitleaks is not installed on the dev machine. A pattern scan of the full history (API keys `htscon_…`, private keys, AWS/GitHub/Sentry tokens, `mysql://user:pass@`, `SECRET=`/`PASSWORD=` values) found nothing, and only `.env.example` was ever committed. Run `gitleaks detect` (or GitHub secret scanning) before go-live.
- [ ] Admin 2FA on; GitHub, Hostinger and mailbox 2FA on. **Not done:** the 2FA setup screen exists and was tested; turning it on for the real admin and the three accounts is the client's step.
- [x] All routes require login except `/login` and secret-protected jobs. **Done:** pages redirect to `/login`, APIs return 401; job routes return 401 without the header, with a wrong one and with the secret in the query string (checked on a production build).
- [ ] Security headers present (check with securityheaders.com). **Partly done:** CSP, HSTS, X-Frame-Options, nosniff, Referrer-Policy, Permissions-Policy and X-Robots-Tag confirmed on the production build; the securityheaders.com scan needs the live domain.
- [ ] Logs and Sentry show refs only, no personal data. **Partly done:** server logs, `api_calls`, `sync_runs`, alert emails and job output carry refs, counts and categories only; the Sentry scrubber is unit-tested. Check the first real Sentry events once a DSN is set.
- [ ] Backup restore tested. **Not done:** needs Hostinger backups.
- [ ] Retention job runs on staging data. **Partly done:** run on the local database with a throwaway booking dated 2024 (anonymised, versions and notes removed, reconfirm body cleared, second run did nothing) and a kept booking (old versions pruned to the latest two). Run once on staging.
- [x] `robots.txt` and `noindex` in place. **Done.**

### Dependency audit (task 07 and follow-up, 8 Dec 2026)
- **nodemailer: upgraded 8.0.11 → 10.6.4** (fixes the high findings where the `raw` message option and `resolveContent()` bypass `disableFileAccess`; they were not reachable here, since the portal only sends plain-text alerts it builds itself). Details:
  - `next-auth` / `@auth/core` list nodemailer as an *optional* peer `^7 || ^8`, used only by their email-login providers, which the portal does not use (credentials only). `package.json` has `"overrides": { "nodemailer": "$nodemailer" }` so the whole tree uses our version and `npm ci` stays valid (checked with a clean `npm ci`).
  - The override made npm nest `@auth/core` under `next-auth`, which broke our JWT type augmentation (`declare module "@auth/core/jwt"`). `@auth/core` is now a direct dependency pinned to exactly the version `next-auth` pins (`0.41.3`), so there is one shared copy again. **When upgrading `next-auth`, update the `@auth/core` pin to the version it requires**, and drop the override once Auth.js allows nodemailer 10.
  - nodemailer 10 ships its own types; `@types/nodemailer` was removed.
  - `src/lib/mail.test.ts` builds the alert and login emails with nodemailer's stream transport (headers, plain text only, UTF-8 encoding, recipient fallback, never throws).
- **effect ≤3.22.0** via `@prisma/config` / `prisma` (3 high entries, one root cause; the only production findings left): ReDoS in `Schema.TemplateLiteral`. Used only by the Prisma CLI config at build/migrate time, never with outside input. The suggested "fix" is a downgrade to Prisma 6.12; wait for a Prisma 7 release that bumps `effect`. **Accepted for go-live.**
- Dev-only findings (eslint plugins, Prism mock) do not ship. Full `npm audit` after the upgrade: 12 (1 low, 2 moderate, 9 high), down from 15. Re-run `npm audit` before each release.

# Final report: Excelsior Cars London booking portal (v1)

8 December 2026. Sources: `docs/CHANGELOG.md`, `docs/PROGRESS.md` and the git history (tasks 01 to 07). Details of each item are in those files and in the numbered docs.

## 1. What was built

A private web portal at `bms.excelsiorcarslondon.co.uk` that pulls HolidayTaxis bookings into our own database and lets one admin accept them, plan the work and send driver details back. Next.js 16 (App Router, TypeScript strict), Prisma 7 on MySQL, shadcn/ui, Auth.js, hosted on Hostinger.

| Area | What it does |
|---|---|
| HolidayTaxis connector | Typed client generated from the 2026-A spec; required headers set centrally; ~4 requests/s; GETs retried on 429/5xx, writes never retried; every call logged without key or content. Mapper normalises `""` to null, `booking_N`/`note_N` to arrays, money to minor units, keeps travel times as UK local strings, splits Return transfers into two journeys. |
| Sync | Hourly last-action sync with a 2-hour overlap, paging, hash-based change detection and a version per change; initial load in monthly windows; daily reconciliation of the next 72 hours by travel date. One DB lock so runs never overlap; every run recorded. |
| Jobs | `/api/jobs/sync`, `initial-load`, `reconcile`, `retention` behind a secret header (constant-time); the same jobs from the shell with `npm run job -- …`. |
| Alerts | Emails for sync failure, no successful sync in 3 hours, repeated 401s, pending bookings travelling within 24 hours, every sign-in and every security change. |
| Retention | Nightly: passenger data anonymised after 12 months (configurable), old versions and logs pruned. |
| Login and security | One admin, argon2id, lockout, TOTP 2FA with recovery codes, 8-hour idle sessions checked against the DB, deny-by-default routing, CSP/HSTS and other headers, noindex, Sentry (optional) with personal-data scrubbing. |
| Dashboard | What needs action now: pending counts with a 24-hour flag, today's and tomorrow's jobs, open queries, sync health. |
| Pending | New / Amended / Cancelled with "What changed" for amendments; manual accept (single or bulk on desktop) sending exactly one status update; driver removed on HolidayTaxis after an accepted cancellation. |
| Bookings | Search and filters in the URL, table on desktop and cards on mobile; booking detail with journeys, passengers, extras, price, notes, history; reconfirm pickup and raise queries, each showing the exact request first. |
| Dispatch | Drivers and vehicles; assign driver per journey with a preview of every HolidayTaxis call (DELETE of the old identifier before PUT of the new); day sheet with print layout. |
| Sync log and Settings | Runs, run detail and API call log; profile, password, 2FA setup, theme, alert address, integration facts (environment, API version, last sync, outbound IP). |

Every screen is mobile first (checked at 360 px and 1440 px), has light and dark themes, and has loading, empty and error states.

## 2. How it was tested

- **Unit tests:** 152 (Vitest), covering the mapper (with the spec's own JSON examples as fixtures), search parsing and paging, sync windows (BST and GMT), amendment diff, request bodies and headers for every write, error categories, no retry on writes, status transitions, driver identifiers and the DELETE-before-PUT plan, assign concurrency and failure paths (in-memory DB), phone normalisation, auth (passwords, TOTP replay, recovery codes, secret box, throttle keys), alert rules, Sentry scrubbing, retention cut-offs, and the alert and login emails built through nodemailer.
- **Against the Prism mock:** every task ran its flows end to end on a production build with `HTX_USE_MOCK=true`: sync and idempotent second run, initial load, reconciliation, accept (single, bulk, stale list refused, mock stopped), reconfirm and queries, assign/change/remove driver including 202 and 400 answers via `Prefer: code=`, retention on throwaway old bookings. `api_calls` was checked to contain exactly the expected calls.
- **HTTP checks:** route protection (redirects, 401 JSON), job routes (401 without, with a wrong or query-string secret; 409 during another run), security headers.
- **Browser:** Edge headless at 360 px and 1440 px in light and dark for every screen, no horizontal scroll and no app console errors; login, 2FA at login and in Settings with real TOTP codes, recovery codes, lockout, print layout.
- **Every task** ended with lint, type-check and production build passing.

## 3. Bugs found and fixed

| When | Bug | Fix |
|---|---|---|
| Task 03 | Skip link showed as a black box when an extension overrode `clip-path` | Off-screen position, slides in on focus |
| Task 03 | Hydration errors in dev | Caused by a browser extension; `suppressHydrationWarning` on `<body>` only |
| Task 03 | Logo returned 404 (`logo.png.png`) | Renamed and resized |
| Task 05 | Production build failed on `/bookings/[ref]` (`usePathname` outside Suspense, Next 16.3 rule) | Moved into a Suspense wrapper |
| Task 06 review | Two saves at once could reuse a vehicle identifier | Per-booking claim around assign |
| Task 06 review | Unclear message when one DELETE of a multi-vehicle change failed | Names the vehicles left without a driver |
| Task 06 review | Failed resend labelled "202" | One send-status helper |
| Task 06 review | A PUT with no answer counted as not sent, so a change could skip the DELETE | Counted as possibly received |
| Task 06 review | A job with 1 of 3 vehicles staffed counted as assigned | Needs a driver until every vehicle has one |
| Task 06 review | Driver search missed national phone formats | Searches the normalised digits |
| Task 06 review | Accessibility gaps (error link, picker names, hidden reason) | Fixed |
| Task 07 | Production build failed: client form schema pulled in argon2 | Password length rules in a client-safe module |
| Task 07 | Warnings shown in red like errors on mobile run cards | Only errors are red |
| Task 07 follow-up | nodemailer override made npm nest `@auth/core`, so the session/JWT type augmentation stopped applying (type-check failed) | `@auth/core` pinned as a direct dependency |

## 4. Decisions

- **Manual acceptance only.** Nothing is accepted automatically; each accept sends one status update and is never retried.
- **Modular monolith.** Partner code lives in `src/connectors/holidaytaxis/`; `modules/`, `connectors/` and `components/` never import from `app/`, so other partners, a worker process or a monorepo can come later.
- **Times as received.** Travel times stay UK local strings (sorted with the same wall-clock value); system dates are UTC and shown in Europe/London.
- **Search overlap of 2 hours** until HolidayTaxis confirms whether search dates are UTC or local. Only a fully successful run moves the window.
- **API key never follows `more` links:** only the page number is used.
- **Static CSP with `'unsafe-inline'` scripts** because nonces would make every page dynamic.
- **Driver allocations are never deleted**, only ended, so history keeps every identifier sent; "Save without sending" is blocked when HolidayTaxis already holds that driver.
- **Alerts at most every 6 hours** per problem (immediately for a new pending ref), reset when it clears.
- **Retention keeps accounting data** (ref, dates, status, route, price) and removes personal data.
- **Initial load from the shell** on Hostinger (`npm run job:initial-load`), because a long HTTP request can hit the proxy timeout.
- **nodemailer upgraded to 10** with an npm override (Auth.js still lists `^7 || ^8` as an optional peer for email login, which we do not use) and `@auth/core` pinned as a direct dependency so its types stay shared. **The Prisma CLI `effect` finding is accepted**: build/migrate time only, and the suggested fix is a downgrade. See 06-security.md.

## 5. Still to test on HolidayTaxis staging

None of these could be tested against the mock, which answers every ref with the same example booking.

1. Credentials and headers: wrong key, missing VERSION, `Accept: */*` give 401/`unsupported`; repeated 401s send one alert email.
2. IP restriction: does HolidayTaxis whitelist? Register the outbound IP shown in Settings.
3. **Search timezone:** are `dateFrom`/`dateTo` UTC or local for last-action search? Set `SYNC_OVERLAP_HOURS` accordingly.
4. Initial load from the contract start: counts match the supplier view, every booking type mapped; then reconciliation; is tailormade enabled for us?
5. Hourly sync twice in a row changes nothing.
6. PCON→ACON, PAMM→AAMM, PCAN→ACAN return 200; an invalid transition shows `invalidstatus`.
7. Reconfirm with the documented `pickupdate` format (the stock mock rejects it) and a new pickup address.
8. Each query type once; no-show before pickup is refused.
9. Driver events (email spm@holidaytaxis.com first): PUT, PUT again, DELETE, DELETE all; how return transfers identify each leg (open question 3).
10. Reserved refs TEST-111111 to TEST-999999, and where the 202/400 codes sit in the response body.
11. Burst of GETs stays under 400/min and 429 backs off.
12. Alert emails: sync failure (stop access), stale sync, pending within 24 h, sign-in, test email from Settings.
13. Retention once on staging data.

## 6. Go-live checklist

**Before**
- [ ] Production API key from HolidayTaxis; outbound IP whitelisted if required (or move to a VPS, 10-deployment.md step 7).
- [ ] Staging checks in section 5 done.
- [x] nodemailer upgraded to 10.6.4 (done 8 Dec 2026). Re-run `npm audit` before deploying; only the accepted Prisma CLI `effect` finding should remain in production dependencies.
- [ ] `gitleaks detect` (or GitHub secret scanning and push protection) clean.
- [ ] 2FA on for GitHub, Hostinger and the alert mailbox.
- [ ] Hostinger backups on and one restore tested.

**Deploy** (10-deployment.md, "Hostinger deployment checklist")
- [ ] Subdomain with SSL; MySQL database and user (own database only, remote access off).
- [ ] Node app: build `npm ci && npx prisma migrate deploy && npm run build`, start `npm start`.
- [ ] All environment variables set; `HTX_USE_MOCK=false`; production `HTX_BASE_URL`.
- [ ] `npm run db:seed-admin`, then remove `ADMIN_PASSWORD`. Never run `db:seed` on production (for a client walkthrough use `db:seed-demo`, DEPLOY.md section 7).
- [ ] If demo data was loaded for a walkthrough: run `npm run db:wipe-demo` and check the "Demo data" chip is gone from the top bar. Do this before setting the production `HTX_API_KEY`.
- [ ] Sign in, turn on 2FA, store the recovery codes.
- [ ] Settings: "Send a test email"; check environment shows Production.
- [ ] `npm run job:initial-load` over SSH, then `npm run job -- reconcile`; compare counts.
- [ ] Cron: hourly sync, daily reconcile, nightly retention.

**After**
- [ ] Watch the first three hourly runs on the Sync log.
- [ ] Check securityheaders.com on the live domain.
- [ ] Check the first Sentry events (if enabled) contain no personal data.

## 7. Known notes for the future

- Alerts only run when a job or "Sync now" runs; if all cron jobs stop, nothing is emailed. Add an external uptime check.
- The assign preview uses driver/vehicle details loaded with the page; the server reloads them before sending.
- A driver or vehicle deleted at the same moment it is assigned can leave an allocation without one (very unlikely).
- Seeded allocations show as needing a resend (seed updates drivers afterwards); demo data only.
- The day sheet uses the native date field; Drivers/Vehicles filters sit inline on mobile; printed rows can wrap.
- Sentry has no source-map upload (`withSentryConfig` not wired).
- Password change, profile email change and "Sign out on every device" were reviewed but not clicked through in a browser; try them once on staging.
- No email has been sent from any environment yet (no SMTP locally).
- When upgrading `next-auth`, update the pinned `@auth/core` to the version it requires, and remove the nodemailer override once Auth.js accepts nodemailer 10.
- `AUTH_SECRET` rotation makes the stored TOTP secret unreadable: sign in with a recovery code and set 2FA up again.
- Phase 2 (11-plan-and-open-questions.md): VPS, driver app, live tracking, other partners, through the `PartnerConnector` interface.

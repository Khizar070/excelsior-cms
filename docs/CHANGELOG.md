# Changelog

Every change, fix and decision, newest first. One entry per task or fix, with the date, what was added or changed, bugs found and fixed, and decisions with the reason. Details and test evidence are in `PROGRESS.md`; this file is the short record.

## 2026-12-31: Assign driver: no 10-vehicle limit, unsuitable last vehicle not pre-filled

**Bugs fixed**
- A booking with 13 vehicle units showed only 10 rows in the Assign driver window. The limit was in two places, both removed: `requiredVehicles` (rows, and the "needs a driver" count on the day sheet) and the validation of the save action, which would have refused more than 10 rows.
- Choosing a driver pre-filled their last vehicle even when it did not suit the booking (a car on a minibus booking). It is now left empty, with a warning that gives the plate and the reason, when it has too few seats for the passengers per vehicle or is another type (`src/modules/dispatch/vehicle-fit.ts`). This also applies to the day sheet's inline picker.

**Changed**
- The vehicle picker marks "too few" seats on multi-vehicle bookings too, using passengers per vehicle.
- The claim that stops two saves on one booking lasts 20 seconds per row when that is more than 2 minutes: changing 13 vehicles is 26 calls in a row.

**Not changed**
- The PUT and DELETE requests, their order and the identifiers.

**Checked**
- New tests: 13 rows, `arr-1` to `arr-13` and `dep-1` to `dep-13`, sending 13 vehicles and then changing them all (13 DELETEs, then 13 PUTs), and the vehicle fit rules. Type-check and lint pass; tests: 214 passed.
- The window with a 13-unit minibus booking and made-up data in headless Chrome, at 360 and 1440 px in both themes. Not yet checked on staging.

**Decisions**
- Fleet vehicles have no type field, so the type is read from description, make and model, otherwise from the seats, rather than adding a column that staff would have to fill in for every vehicle. 5 to 7 seats without a named type counts as either car or minibus.

## 2026-12-31: Removing a driver: DELETE now sends Content-Type (HTTP 415 on staging)

**Bugs fixed**
- Staging refused `DELETE /bookings/{ref}/vehicles/arr-1` with HTTP 415 `UnsupportedMediaType`. The request already matched the spec: `API_KEY`, `VERSION`, `Accept: application/json`, no body, no `Content-Type` (checked on the wire against a local server). The PUTs that staging accepted do send `Content-Type`, so the client now sends `Content-Type: application/json` on DELETE too, still with no body. This also covers `DELETE /bookings/{ref}/vehicles`, used after an accepted cancellation. PUT and status requests are unchanged. The request rule in `CLAUDE.md` now mentions DELETE.

**Not changed**
- Retry and order already worked: a failed removal keeps the driver assigned and can be sent again from the booking page, and a new driver is sent only after the removal succeeds. Now covered by tests for a 415 followed by a retry.

**Checked**
- New tests: the exact DELETE headers and empty body, and the retry after a 415 for a removal and for a driver change. Type-check and lint pass; tests: 206 passed.
- Not yet confirmed on staging: the cause is inferred from the 415. Retry the removal there after deploying.

**Decisions**
- Send a header the spec does not list for DELETE, because staging rejects the request as documented. No body, because the spec defines none. Worth reporting to HolidayTaxis.

## 2026-12-11: Login: password show/hide toggle, theme switch no longer overlaps the logo on phones

**Added**
- `PasswordInput` (`src/components/password-input.tsx`): password field with an eye / eye-off button inside it on the right. `aria-label` "Show password" / "Hide password", `aria-pressed`, `type="button"`, keyboard reachable; a mouse or touch press keeps focus in the field, and the caret and selection are restored after the type switches (`flushSync`, then `setSelectionRange`). 44 x 44 px, 36 px from `lg` to match the settings inputs. Used on the login password, every Settings password field (`Field` uses it for `type="password"`: current, new, repeat, and the current password for an email change) and the "Turn off two-factor" password. `autocomplete` values unchanged. The 2FA step at sign-in has no password field, so no toggle there.

**Bugs fixed**
- Phones: the login page's theme switch (absolutely positioned at the top right) overlapped the purple logo card. It now sits in a top bar in the page flow (56 px plus the safe-area inset), above the card.

**Checked**
- Headless Chrome over CDP against `next dev`, at 320, 360, 390 and 768 px in light and dark: theme switch 44 x 44, no overlap with the logo card (14 px clear on phones), no horizontal scroll, eye button 44 x 44 inside the 44 px field; screenshots reviewed. Toggle behaviour at 360 px: a click switches to text with "Hide password" / `aria-pressed="true"`, focus and caret (position 3) stay in the field; Tab reaches the button, Space and Enter toggle it; the form was never submitted; `autocomplete="current-password"` kept throughout.
- Settings fields not viewed in a browser (the page needs the database, which was not running locally); same component, `lg` sizes as above. Type-check and lint pass; tests: 203 passed.

## 2026-12-11: MariaDB "Illegal mix of collations" (error 1267): connection collation pinned

**Bugs fixed**
- Production (MariaDB 12.3.4) failed `prisma.booking.findFirst` with error 1267 "Illegal mix of collations (utf8mb4_unicode_ci,IMPLICIT) and (...)". Cause: the mariadb driver sends `SET NAMES utf8mb4` when no collation is configured, and MariaDB 11.5+ maps it to `utf8mb4_uca1400_ai_ci` (`character_set_collations`). Parameters and literals then differ from the `utf8mb4_unicode_ci` columns. The failing query is the top bar's `hasDemoData()` (every page): Prisma compiles `partnerRef: { startsWith }` to `partner_ref LIKE CONCAT(?, '%')` (SQL checked with the Prisma 7.10 query compiler in MariaDB mode). The `contains` searches on bookings, drivers and vehicles, and the demo seed and wipe scripts, have the same shape.
- `src/lib/db.ts` adds `collation=UTF8MB4_UNICODE_CI` and `initSql=SET NAMES utf8mb4 COLLATE utf8mb4_unicode_ci` to the URL given to `@prisma/adapter-mariadb` (`withConnectionCollation`). `charset` is dropped (the driver ignores `collation` when both are set), and `prepareCacheLength=0` is set when missing (the adapter's own default; letting the adapter add it would re-encode the init query's spaces as "+", which the driver does not decode). `initSql` runs after the driver's charset step on every new and reset connection. Checked by parsing the final URL with the real mariadb driver code: collation `UTF8MB4_UNICODE_CI` (id 224), init query intact.

**Changed**
- Prisma relation joins are off on every database (`createAdapter` reports `supportsRelationJoins: false`). The adapter already turns them off on MariaDB but on for MySQL 8.0.13+, where an `include` becomes one `JSON_OBJECT`/`JSON_ARRAYAGG` query. Local MySQL now runs the same SQL as production.

**Not changed**
- No JSON path filter exists anywhere (no `path:`, `string_contains`, `array_contains` or raw SQL in the app), and nothing compares a JSON column with text: the 10 JSON columns are only selected. So no new columns or migration. `raw_json` and the other HolidayTaxis payloads, the connector and the request bodies are unchanged (`git diff` empty for `src/connectors` and `prisma`).

**Checked**
- New `src/lib/db.test.ts` (6 tests: options kept, owned options replaced, the adapter's rewrite keeps the init query, relation joins off). Type-check and lint pass; tests: 203 passed, including the 74 HolidayTaxis connector tests. Not run against MariaDB itself (none available locally); to confirm on the server, `SELECT @@collation_connection` should return `utf8mb4_unicode_ci` and the dashboard should load.

**Decisions**
- Pin the connection collation rather than rewrite `startsWith`/`contains` queries in application code: every text comparison with a parameter depends on it, and pinning fixes all of them in one place.
- `utf8mb4_unicode_ci`, not `utf8mb4_uca1400_ai_ci`: it matches the columns, and MySQL 8 (local) does not have uca1400.

## 2026-12-11: Portal URL is bms.excelsiorcarslondon.co.uk

**Changed**
- The live portal is at `https://bms.excelsiorcarslondon.co.uk`, not `cms.`. Every mention in the docs now says `bms.`: README, scope and decisions, architecture (`APP_URL` example), deployment (subdomain and cron commands), DEPLOY.md (subdomain, `AUTH_URL` and `APP_URL` values, sign-in URL, cron and initial-load commands) and FINAL-REPORT.md. No code or CLAUDE.md change was needed: neither mentions the hostname.
- On Hostinger, `AUTH_URL` and `APP_URL` must be `https://bms.excelsiorcarslondon.co.uk`, and the hPanel cron jobs must call the `bms.` URLs.

**Not changed**
- `.env.example` was not checked here (agents may not read `.env*` files); any example URL in its comments must be updated by hand.

## 2026-12-11: Server Actions return "unauthorised" instead of redirecting when the session has ended

**Bugs fixed**
- On Hostinger, using any Server Action after the session had ended (8 hours idle, password changed, "Sign out on every device", account disabled) showed "This page couldn't load": `requireUser()` called `redirect("/login")` inside the action, and Next.js fetches a redirect target from its own host, which the sandbox blocks. All 21 Server Actions (accept, reconfirm, query, local note, assign driver, driver and vehicle save/toggle/delete, Sync now, and the 9 settings actions) now start with `getActionUser()` and return `UNAUTHORISED` (`{ ok: false, unauthorised: true, message }`) when it is null. Each client caller wraps its action with `withSession()`, which does a full page load to `/login`. The returned promise never settles, so a bulk accept stops at the first unauthorised result and sends nothing more.
- A revoked session still carries a valid JWT, so the proxy would have sent `/login` straight back to `/`. `getActionUser()` therefore also clears the session cookie (`signOut({ redirect: false })`) when it returns null.

**Not changed**
- The HolidayTaxis connector (`src/connectors/`), request bodies and call order: `git diff` shows no lines changed there. The session check is still the first awaited call in every action, before any HolidayTaxis call; only the failure path changed (return instead of redirect). Connector result types are untouched: the actions return `Result | Unauthorised`.
- `requireUser()` still redirects, and is now used by pages only (a page redirect makes no server-side request).

**Checked**
- New tests: `src/app/(app)/actions-session.test.ts` (each of the 21 actions with no session returns `UNAUTHORISED` and calls no connector, database or mail function; with a session, accept, reconfirm, query and assign check the session before the connector and pass the same arguments as before), `src/lib/auth/with-session.test.ts`, `src/lib/auth/session.test.ts` (no session, revoked, disabled: null, cookie cleared, no redirect).
- Type-check and lint pass. Tests: 197 passed, including the 74 HolidayTaxis connector tests.

**Decisions**
- A client wrapper rather than an unauthorised branch in each caller: one place to get right, and the success types callers already use stay the same (the wrapper removes `Unauthorised` from the type).
- Full page load to `/login` (not `router.push`), as for sign-out: the session is gone and nothing in the client router cache may be reused.

## 2026-12-11: Sign-in and sign-out without Server Action redirects (Hostinger)

**Bugs fixed**
- Production on Hostinger: after a successful sign-in the dashboard showed for a moment, then "This page couldn't load"; the server logged "failed to get redirect response TypeError: fetch failed". `loginAction` let Auth.js `signIn` call `redirect()` inside a Server Action, and Next.js then fetches the redirect target from its own host over HTTP, which Hostinger's sandbox blocks (loopback, as with the Turbopack build error). `loginAction` (used for both the password and the 2FA step) now calls `signIn(..., { redirect: false })` and returns `redirectTo`; the login form then does a full page load (`window.location.assign`) to the callbackUrl or `/`. The error messages and the rate limiting in `authorizeCredentials` are unchanged: `CredentialsSignin` is still thrown before any redirect.
- The same problem existed for log out (`signOutAction`), change password (`changePasswordAction`) and "Sign out on every device" (`signOutEverywhereAction`). They now call `signOut({ redirect: false })`, and the client loads `/login` with a full page load.

**Checked**
- Type-check and lint pass; tests: 165 passed. No other Server Action calls `redirect()`, `signIn` or `signOut`.

**Decisions**
- Full page load rather than `router.push`: the session cookie has just changed, so the client router cache and the streamed shell must not be reused. Each `window.location.assign("/login")` has a commented lint suppression saying why.
- Not changed, listed in DEPLOY.md section 9: `requireUser()` still redirects to `/login` from inside every Server Action when the session has expired or been revoked, so on Hostinger an action after the session ends shows the error page (a reload goes to `/login`). Fixing it means each action returning an "unauthorised" result and each caller handling it; left for a separate change.

## 2026-12-11: Hostinger build: Turbopack loaders in worker threads

**Bugs fixed**
- The Hostinger build failed with "Node.js worker processes could not connect to Turbopack ... connect ECONNREFUSED 127.0.0.1" on the `@tailwindcss/turbopack` loader for `globals.css`: the build sandbox blocks loopback TCP, which Turbopack's default child-process loader pool needs. `next.config.ts` now sets `experimental.turbopackPluginRuntimeStrategy: "workerThreads"` (checked against the Next.js 16.5 types: `'workerThreads' | 'childProcesses' | 'forceWorkerThreads'`). Rest of the config unchanged.

**Checked**
- `npm run build` passes locally with Turbopack (Node 22.20), and the built CSS contains the Tailwind utilities. Tests: 165 passed.

**Decisions**
- Kept Turbopack rather than switching to `next build --webpack`; webpack stays the documented fallback (DEPLOY.md section 9).
- Not `forceWorkerThreads`: Next.js falls back to child processes on Node 24.13.1+ because of a Node teardown bug that can abort the process; forcing it would risk that. Hostinger should run Node 22.

## 2026-12-11: Demo data for a client walkthrough, and its removal

**Added**
- `npm run db:seed-demo` (`prisma/seed-demo.ts`): loads the same demo drivers, vehicles and `DEMO-` bookings as `db:seed`, dated from today, on any server. Never creates or changes users. With `NODE_ENV=production` it needs `-- --confirm-demo`; in every environment it refuses when `HTX_API_KEY` is anything other than empty or `pending`.
- `npm run db:wipe-demo` (`prisma/wipe-demo.ts`): lists and then deletes every `DEMO-` booking (journeys, versions, history events, notes and assignments cascade), the demo drivers and vehicles with every assignment to them, and API call log rows for `DEMO-` refs, in one transaction. Asks "Type DELETE to continue"; anything else cancels. Prints what it removed and whether any `DEMO-` booking is left.
- Amber "Demo data" chip in the top bar (phones next to the title, desktop before the sync chip) while any `DEMO-` booking exists (`DemoDataChip`, `src/modules/demo/queries.ts`). New theme tokens `demo` / `demo-foreground` (the status amber).
- Go-live checklist items "run `db:wipe-demo` and check the chip is gone" in `DEPLOY.md` (new sections 7 and 8) and `FINAL-REPORT.md` section 6.

**Changed**
- The demo data moved from `prisma/seed.ts` to `prisma/demo-data.ts` (`seedDemo()`), shared by `db:seed` and `db:seed-demo`. `db:seed` still refuses `NODE_ENV=production`.
- Demo identity (ref prefix, driver id prefix, vehicle plates) and the load/wipe rules live in `src/modules/demo/guard.ts`, with tests.

**Checked**
- Local MySQL: seed-demo refuses without the flag in production and with a real-looking key; with the flag and `HTX_API_KEY=pending` it loaded 12 bookings; a wipe answered "no" removed nothing; "DELETE" removed 12 bookings, 13 journeys, 13 versions, 13 events, 8 notes, 6 assignments, 4 drivers, 4 vehicles, 35 API call rows; a second wipe said nothing was left. Chip seen at 360 and 1440 px in both themes, gone after the wipe, no horizontal scroll. Local demo data restored with `db:seed` afterwards.

**Decisions**
- The real-key check applies in every environment, not only production: demo bookings next to a live connection could send an accept or driver to HolidayTaxis for a `DEMO-` ref. Locally, `db:seed` stays available without that check.
- Demo drivers are matched by their fixed `demo-driver-` ids and vehicles by their fictional plates, so real fleet rows are never touched. Assignments of a demo driver or vehicle on a non-demo booking are listed separately before the prompt and removed too.
- Sync runs are left alone: the seed never creates any, and a run can mix real and demo refs.
- The chip is a plain amber label (no link or action): removal stays a deliberate shell step with a typed confirmation.

## 2026-12-11: Hostinger deployment prep

**Changed**
- `npm run build` runs `prisma generate`, `prisma migrate deploy`, then `next build`, so a Hostinger GitHub deploy migrates the database before the new version starts.
- `npm start` runs `scripts/start.mjs`, which starts `next start -p $PORT` (3000 if unset) and works the same in any shell.
- `npm run db:seed-admin`: when `ADMIN_PASSWORD` is not set it asks for the password twice in the terminal with hidden input (`src/lib/cli/hidden-prompt.ts`, tested), so it never goes into a file, hPanel or shell history. It refuses when there is no terminal.
- `docs/DEPLOY.md`: Hostinger Node.js app steps, every environment variable, first run over SSH, and the cron command and schedule for each `/api/jobs/*` route.

**Decisions**
- Migrations run in the build, not the start command: a failed migration fails the deploy while the running version stays up.
- `initial-load` gets no cron entry: it is a one-off, and runs over SSH with `npm run job:initial-load` because it can outlast the proxy timeout.
- The demo seed already refused `NODE_ENV=production` (since task 02); kept as is.
- `.env.example` is behind a Claude Code read/edit deny rule, so its new keys (`AUTH_URL`, `AUTH_TRUST_HOST`) were handed over for a manual edit instead of being written here.

## 2026-12-09: UI review fixes (desktop, phone, tablet, print)

**Bugs fixed**
- Pending and the dashboard counted bookings whose pickup had already passed as "Within 24 h". `travelsWithin` now only covers pickups still ahead; new `pickupPassed` marks the rest with a red "Pickup passed" badge. They sort first, and stay out of the 24-hour count, the red tiles and the dashboard banner.
- Date fields showed the browser's US format (12/08/2026 for 8 December). The Bookings filters and the Day sheet use the shadcn Calendar in a Popover (`DateField` / `DatePopover`): "8 Dec 2026", en-GB, weeks from Monday.
- Booking detail repeated extras (a return transfer listed the same child seat twice, and the warning repeated the whole list). Extras are grouped per journey ("Arrival: 1 child seat, 1 infant seat · Departure: 1 child seat") and the warning is a count ("3 child seats needed").
- Passenger phones are formatted like driver phones ("+44 7700 900204"). The phone row no longer sits lower than its label (the tap target grows into the row gap on touch screens). Passenger counts use plurals and hide zero groups ("3 adults", "1 infant").

**Changed**
- Dashboard: only a tile with something within 24 h gets the red border; phones show "2 urgent" under the number. Today's jobs: compact route with gateway codes ("LHR → …", full names in the tooltip), the flight on a small second line, and the arrival/departure icon.
- Sidebar: larger logo with a "Booking portal" label.
- Booking detail: the right column (Notes, History, Dates) is sticky on desktop. Definition lists stack the label above the value below `sm`.
- Day sheet: amber left marker on jobs that still need a driver; Morning / Afternoon / Evening headings on every screen size. Phones get a one-line date strip ("‹ Tue 8 Dec ›", tap for the calendar), chips for Jobs and Need a driver (the chip toggles the unassigned filter) and a collapsed "By vehicle type", so the first job is visible at 390 x 844.
- Phones: no pending badge next to the page title (the bottom tabs show it). The sync dot is a button that opens a sheet with the status, last sync, last run, "Sync now" and the Sync log link.
- Cards and tables show "7 pax" (breakdown in the tooltip and on the detail page). Search placeholder is "Search bookings". Vehicle names keep "1–3" on one line (`formatVehicleName`). Pending cards have equal-width Accept / Open booking buttons. The drivers list defaults to "All drivers".
- Tablets (768–1023 px): a fixed collapsed icon sidebar replaces the bottom tabs (booking detail keeps them, untouched), with the full top bar. Pending, Bookings and Day sheet cards show in two columns until `lg`.
- Demo seed: DEMO-100012, a pending arrival whose pickup was two hours before seeding, to show "Pickup passed".
- New dependencies: `react-day-picker` 10 and `date-fns` 4 (from `shadcn add calendar`). `npm audit --omit=dev` still lists only the accepted Prisma `effect` chain.

**Removed**
- Day sheet Print button, the print-only sheet, `@media print` styles, `data-print` attributes, and the lead name / phone fields that only the print sheet used.

**Decisions**
- Booking detail's action bar, its bottom tabs and the journey card's "Assign driver" button are unchanged, as asked. To keep that, the bottom tabs stay visible up to `lg` on booking detail only (the page sets `data-bottom-nav`; CSS on the sidebar wrapper picks it up).
- The tablet icon rail is CSS-only (`sidebar-icon` custom variant): a JavaScript viewport check would show the full sidebar for a moment after load.
- "Pickup passed" uses the first pickup, like the existing 24-hour rule.
- Morning / Afternoon / Evening replace the per-hour headings on phones too, so the day sheet groups the same way everywhere.
- Bookings and Pending show two-column cards on tablets rather than tables: at 768 px the tables cut routes down to a word or two.
- Checked in headless Chrome at 360, 390, 768 and 1440 px in light and dark, on Dashboard, Pending, Day sheet, Bookings, Booking detail and Drivers. There was no horizontal scroll and no console errors, and 86 targeted checks passed. Signed-in pages were reached through a temporary local header-token bypass (no real sign-in, so no login alert email was sent); it was removed before committing. Type-check, lint and 154 tests pass.

## 2026-12-09: Light / Dark only, animated theme switch

**Changed**
- Theme choice is Light or Dark; the System option is gone everywhere. next-themes: `enableSystem={false}`, `defaultTheme="light"`, `themes={["light", "dark"]}`; the choice is still saved in `localStorage`.
- Top bar toggle (desktop, mobile and login page) is now a single icon button with no dropdown: moon in Light, sun in Dark, `aria-label` "Switch to dark theme" / "Switch to light theme".
- Settings > Appearance offers two options, Light and Dark.
- New theme spreads as a circle from the click point: `useThemeSwitch()` (`src/components/use-theme-switch.ts`) sets `--x` / `--y` and wraps `setTheme` in `document.startViewTransition` with `flushSync`; `globals.css` holds the `::view-transition-*` rules (0.4 s ease-in-out clip-path circle). Keyboard switches grow from the control's centre.
- Instant switch, no animation, without View Transitions support or with `prefers-reduced-motion`.
- Sonner toasts follow the resolved theme (they defaulted to `system`).

**Bug avoided**
- With `enableSystem` off, next-themes would apply a saved `system` value as a literal class on `<html>`. An inline script in `<head>` rewrites any saved value other than `light` / `dark` to `light` before next-themes runs.

**Decisions**
- Two themes only: a single tap to switch is quicker for staff than a three-way menu, and the dark theme is a deliberate brand choice rather than an OS preference.
- Checked in headless Chrome at 1440 px and 360 px through the real `TopBar` and `AppearanceForm` (temporary local page, not committed) and on `/login`: "system" falls back to light, the class changes inside the transition, the origin matches the click, dark survives a reload with no light frame, reduced motion and missing `startViewTransition` switch instantly, no console errors, no horizontal scroll.
- Not changed: the `themeColor` viewport metadata still follows the OS colour scheme for the mobile browser bar.

## 2026-12-08: nodemailer 10 upgrade

**Changed**
- nodemailer 8.0.11 → 10.6.4 (fixes the high audit findings on the `raw` option and `resolveContent()`). `@types/nodemailer` removed (v10 has its own types); `mail.ts` imports `Transporter` from nodemailer.
- `package.json` `overrides: { nodemailer: "$nodemailer" }`, and `@auth/core` added as a direct dependency pinned to `0.41.3` (the exact version `next-auth` pins).
- Login alert text moved to `lib/auth/login-alert.ts`; `mail.ts` exposes `buildAlertMessage` and a test-only transport hook. New `src/lib/mail.test.ts` (5 tests) builds the alert and login emails through nodemailer's stream transport. 152 tests in total; lint, type-check, build and a clean `npm ci` pass.

**Bug fixed**
- After adding the override, npm nested `@auth/core` under `next-auth`, so `declare module "@auth/core/jwt"` no longer augmented the real module and the type-check failed in `auth.config.ts`. Pinning `@auth/core` at the top level fixed it.

**Decisions**
- Override rather than `--legacy-peer-deps`: Auth.js declares nodemailer only as an optional peer for its email-login providers, which the portal does not use, and an override keeps `npm ci` on Hostinger strict and reproducible.
- Pin `@auth/core` instead of changing the augmentation target: augmenting `next-auth/jwt` does not merge with the interface it re-exports.
- The Prisma CLI `effect` finding stays accepted and documented (build/migrate time only; the suggested fix is a downgrade). `npm audit --omit=dev` now lists only that chain.

## 2026-12-08: Task 07, sync log, settings, jobs and go-live readiness

**Added**
- Sync log `/sync` with run detail and API calls tab; Settings `/settings` (profile, password, 2FA setup, session, theme, alerts, integration info).
- `/api/jobs/reconcile` (next 72 hours by travel date) and `/api/jobs/retention` (anonymise after `DATA_RETENTION_MONTHS`, prune versions and logs).
- Email alerts: sync failed, no successful sync in 3 hours, repeated 401s, pending bookings within 24 hours.
- `npm run job -- …` and `npm run job:initial-load`, the command-line runner promised in task 02 for Hostinger.
- Sentry (off unless `SENTRY_DSN`) with PII scrubbing.
- Migration `task07_jobs`; dependency `qrcode`.
- Docs: Hostinger deployment checklist, pre-go-live checklist status, dependency audit, `docs/FINAL-REPORT.md`, this changelog and the CLAUDE.md rule to keep it.

**Bugs fixed**
- Production build broke because a client form schema imported the argon2 password module; length rules moved to `password-rules.ts`.
- Warnings on mobile sync-run cards were red like errors.

**Decisions**
- Reconciliation also searches tailormade (the spec has the endpoint and tailormade bookings would otherwise only come via last action); a 4xx there is a warning in case it is not enabled for us.
- Reconciliation runs never move `last_successful_sync_at` and do not count as "synced": they search by travel date, not last action.
- Alerts are re-sent at most every 6 hours while a problem lasts, immediately for a new pending ref, and reset when it clears, so an hourly failure does not send 24 emails a day.
- Retention keeps refs, dates, status, route and prices for accounting and clears names, phones, addresses, raw payloads, notes and request bodies; `raw_hash` is kept so an unchanged re-download is not stored again.
- The 2FA secret is created on the server and handed to the browser sealed, so the browser can never choose it.
- No new env variable for the browser Sentry DSN: it is derived from `SENTRY_DSN` at build time (a DSN is not secret).
- npm audit findings (nodemailer, effect) are not reachable in our usage and need major upgrades; left for a planned update and recorded in 06-security.md.

## 2026-12-08: Task 06 review fixes

An independent code review of task 06 found 37 of 41 checks done, 3 partly done, none missing, plus some risks.

**Changed**
- Day sheet shows the vehicle type from `md` and every optional extra on screen (child, infant and booster seats highlighted), not only in print.
- `__tests__/allocate.test.ts`: tests for `assignJourney` with an in-memory DB, lock and HolidayTaxis stub (127 unit tests in total).

**Bugs fixed**
- Two saves of the Assign window at the same moment could plan the same vehicle identifier. `assignJourney` now plans and sends under a per-booking claim (`assign:<bookingId>`, 2 minutes); a second save is refused.
- A multi-vehicle change where one DELETE failed after another succeeded gave no clear message. It now names the vehicles left without a driver.
- A failed resend was labelled "202". Send-state labels now come from one helper (`modules/dispatch/status.ts`): "last send failed (HTTP 400), send again".
- A PUT that got no answer was treated as not sent, so a later change could skip the DELETE. It now counts as possibly received (`sent_at` set, not confirmed).
- A job with 1 of 3 vehicles staffed counted as assigned. A job now needs a driver until every vehicle has one ("Unassigned only", "Need a driver", "1 of 3 drivers", "NEEDS N MORE" in print).
- Driver search did not match `07700 900104` or `0033…` against stored E.164 numbers (`phoneSearchDigits`).
- Accessibility: licence error linked to its field, day-sheet picker has a full accessible name, the reason "Save without sending" is off is shown and linked.

**Decisions**
- The Assign window, which lists every call and body before sending, is the confirmation for driver events; no extra AlertDialog (recorded in 07-design-system.md).
- Kept as known notes: the preview uses driver/vehicle details loaded with the page (the server reloads before sending); native date field on the day sheet; inline filters on Drivers/Vehicles mobile; a driver deleted at the same moment it is assigned can leave an allocation without a driver (very unlikely).

## 2026-12-06: Task 06, drivers, vehicles, assign driver and day sheet

**Added**
- Drivers and Vehicles screens: search, Active/Inactive/All filter, add/edit dialog (drawer below `lg`), phone normalised to E.164 with +44 default, upper-case unique plates. Used records can only be deactivated; unused ones can be deleted.
- Assign driver window per journey: searchable pickers, one row per vehicle when `unitcount` > 1, inline add, seat warning, preview of every HolidayTaxis call, "Save and send" / "Save without sending".
- Driver events: identifiers `arr-N` / `dep-N` / `tai-N`; a change sends DELETE of the old identifier before PUT of a new one; a failed DELETE stops the change; 200/202/400 each explained.
- Day sheet `/day`: date navigation, summary, unassigned filter, inline driver picker, black-and-white A4 print layout.

**Decisions**
- Allocation rows are never deleted when a driver changes; the old row gets `deallocated_at` so history keeps every identifier sent.
- "Save without sending" is disabled when the change touches a driver HolidayTaxis already has, so HolidayTaxis is never left with stale data.
- The Prism mock answers 200 to every ref, so reserved TEST refs were tested with `Prefer: code=` and unit tests; they must be run on staging.

## 2026-12-06: Task 05, bookings list and booking detail

**Added**
- Bookings `/bookings`: search, filters in the URL (toolbar from `lg`, bottom sheet below), table from `md`, cards below, 50 per page.
- Booking detail `/bookings/[ref]`: journeys, passengers, vehicle and extras, price, notes (refreshed from HolidayTaxis on open, plus local notes), history, dates.
- Accept, Reconfirm pickup and Raise query, each confirming the exact PUT body; one request; result in `booking_events`.
- `bookings.first_pickup_at` (migration `booking_first_pickup`, backfilled) to sort by pickup without a join.

**Bugs fixed**
- Production build failed on the dynamic `/bookings/[ref]` route because the shell called `usePathname()` outside Suspense (Next 16.3 rule). Moved into `components/shell/with-pathname.tsx`.

**Decisions**
- The stock mock rejects the documented `pickupdate` format, so the reconfirm success path was tested with a scratch copy of the spec (02-holidaytaxis-api.md 2.9a).
- The booking HolidayTaxis returns after an update is stored only when its ref matches.

## 2026-12-06: Task 04, dashboard and pending queue

**Added**
- Dashboard per the approved prototype: 24-hour alert, Needs action tiles, Today's jobs, Tomorrow, Open queries, Sync health; refreshes every 60 s.
- Pending `/pending` with New / Amended / Cancelled tabs, 24-hour flag and "What changed" for amendments.
- Accept: confirmation showing the exact transition, one PUT with only `status`, never retried, never automatic. Bulk accept on desktop, one booking at a time with progress and stop.
- After an accepted cancellation, `DELETE /bookings/{ref}/vehicles` if a driver had been sent.
- `ack_status` gained `sending` (migration `ack_sending`).

**Decisions**
- A double click, second tab or bulk run cannot send the same status twice: accepting first claims the booking (`sending`, 2-minute expiry), only while it is still the pending status the user confirmed.
- If removing the driver fails after ACAN, the cancellation stays accepted and staff are told the driver is still assigned.

## 2026-12-06: Task 03 follow-up, shell check and logo

**Bugs fixed**
- "Skip to content" showed as a black box when a browser extension overrode `clip-path`. It now sits off-screen and slides in on focus.
- Hydration errors in dev came from a browser extension adding attributes to `<body>`; `suppressHydrationWarning` on `<body>` only.
- The logo was committed as `public/logo.png.png` and returned 404. Renamed and resized.

## 2026-12-06: Task 03, auth, app shell and security

**Added**
- Auth.js credentials login for one admin: argon2id, 12-character minimum, generic errors, lockout (5 per email, 20 per IP in 15 min), 8-hour rolling session re-checked against the DB.
- TOTP 2FA at login with hashed single-use recovery codes; TOTP secret encrypted at rest (AES-256-GCM).
- `src/proxy.ts` deny-by-default; security headers (CSP, HSTS, frame, nosniff, referrer, permissions, robots); `robots.txt` disallow all.
- Login alert email; app shell (sidebar, mobile top bar and bottom tabs, sync chip, Sync now, theme toggle, account menu).
- `npm run db:seed-admin`.

**Decisions**
- CSP is static with `'unsafe-inline'` for scripts: nonces would force every page to render dynamically and break the Cache Components static shell.
- No `upgrade-insecure-requests`: HSTS and the host's redirect cover it, and it breaks local http testing of a production build.
- Rotating `AUTH_SECRET` makes the stored TOTP secret unreadable; recovery codes are the way back in.

## 2026-12-06: Task 02, HolidayTaxis connector, sync and demo data

**Added**
- Typed client (`client.ts`): headers set centrally, ~4 req/s, GET-only retries on 429/5xx, every attempt logged to `api_calls` without key or bodies.
- Mapper with Zod: `""` to null, `booking_N` / `note_N` to arrays, money in minor units, travel times kept local, Return transfer as two journeys.
- Hourly last-action sync and initial load in monthly windows, DB lock row, `sync_runs` record, hash-based `booking_versions`.
- `POST /api/jobs/sync` and `/api/jobs/initial-load` behind `x-job-secret` (constant time).
- `npm run db:seed` demo data.

**Decisions**
- Search dates are sent with literal colons, as HolidayTaxis documents; the default serializer would send `%3A`.
- `more` is used only for its page number; the next request goes to our own base URL so the API key is never sent to a host named in a response.
- Only a fully successful run moves `last_successful_sync_at`; a partial run's window is repeated (upserts are idempotent).
- Search window overlaps the last success by 2 hours to cover the open UTC-vs-local question.
- Noted: the initial load runs inside the HTTP request and may hit a proxy timeout on Hostinger; run it from a shell instead (done in task 07: `npm run job:initial-load`).

## 2026-12-06: Task 01, project setup

**Added**
- Next.js 16 (App Router, TypeScript strict), Tailwind 4, shadcn/ui with the brand theme and Light/Dark/System toggle, Space Grotesk and Space Mono.
- Prisma 7 schema and first migration (MySQL via `@prisma/adapter-mariadb`), types generated from the HolidayTaxis 2026-A spec, Prism mock (`npm run mock`).
- Project docs, OpenAPI spec, and a Claude Code deny rule for `.env` files.

**Decisions**
- Modular monolith: `modules/` and `connectors/` never import from `app/`, so the connector is one adapter among future partners (01-scope-and-decisions.md).
- Hostinger Business web hosting first; move to a VPS if HolidayTaxis requires a fixed IP.
- Every booking is accepted manually; nothing is auto-accepted.
- The spec's example dates have no timezone and fail strict date-time validation, so dates are parsed as naive strings.

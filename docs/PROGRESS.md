# Progress

Task prompts live in `docs/prompts/`. Newest first.

## Task 07: Sync log, settings, jobs and go-live readiness (8 Dec 2026), done

**Built**
- Sync log `/sync`: runs (kind, started, duration, window, pages, seen, changed, result; failed runs tinted), run detail `/sync/[id]` (errors with ref links, warnings, refs changed), "Run sync now", API calls tab with "Show errors only". Cards below `md`, tables from `md`, skeleton, empty and not-found states.
- Settings `/settings`: profile, change password (ends every session), 2FA setup (QR, key as text, verify, 10 recovery codes shown once, new codes, turn off), session info and "Sign out on every device", theme, alert address with a test email, read-only integration facts including the server's outbound IP.
- Jobs: `POST /api/jobs/reconcile` (arrivals, departures and tailormade, 2 h back to 72 h ahead, UK local) and `POST /api/jobs/retention` (anonymise passenger data after `DATA_RETENTION_MONTHS`, delete their versions, prune old versions to the latest two, purge api_calls > 90 days and old sync_runs). Alerts after every job and "Sync now": sync failed, no success in 3 h, 2+ HTTP 401 in 3 h, pending within 24 h; repeated at most every 6 h, at once for a new pending ref.
- `npm run job -- <sync|initial-load|reconcile|retention|alerts>` and `npm run job:initial-load` (`scripts/run-job.ts`): the task 02 note about the initial load timing out behind the Hostinger proxy is solved by running it over SSH.
- Sentry server and browser, loaded only when `SENTRY_DSN` is set, with PII scrubbing (`lib/sentry-scrub.ts`).
- Migration `task07_jobs`: `sync_runs.kind`, `sync_runs.changed_refs_json`, `bookings.anonymised_at`.
- Deployment checklist for Hostinger in 10-deployment.md; pre-go-live checklist status and dependency audit in 06-security.md.

**Bug found and fixed during the task**
- The production build failed: the Settings form schema imported the password module, which pulled the argon2 native binding into the browser bundle. Length rules moved to `lib/auth/password-rules.ts`.
- Mobile sync-run cards showed warnings in red like errors; only errors are red now.

**Verified**
- 147 unit tests (20 new: alert rules, Sentry scrubbing, retention cut-offs and months, reconciliation window in BST and GMT). Lint, type-check and production build pass.
- Against the Prism mock from the CLI: sync, initial load (Oct 2026 to now), reconcile (3 searches), retention, bad job name (usage, exit 2). Retention on the local DB with a throwaway booking dated 2024 (passenger fields, raw JSON, notes, versions, reconfirm body cleared; route, city and status kept; second run changed nothing) and a kept booking with 4 old versions (2 deleted, latest 2 kept). Both test bookings deleted.
- Production build (`next start`, port 3123, mock): job routes 401 without secret, with a wrong one and with the secret in the query string; sync, reconcile and retention 200 with alerts in the response; a second job during a run got 409; `/sync` without a session redirects to login; security headers present.
- Browser (Edge headless over DevTools protocol, throwaway admin): `/sync`, API calls, run detail and Settings at 360 and 1440 px in light and dark, no horizontal scroll and no console errors; errors-only filter; unknown run id shows the not-found page; 2FA set up end to end with a real TOTP code (10 recovery codes, panel shows "On"); Turn off drawer at 360 px dark. Throwaway admin deleted; mock, server and browser stopped.

**Not done / notes**
- No alert or login email was actually sent: SMTP is not configured locally. Use "Send a test email" once SMTP is set.
- Password change, profile email change and "Sign out on every device" were type-checked and reviewed but not clicked through in the browser (they end the session the test was using).
- gitleaks is not installed; a pattern scan of the git history was clean. Run gitleaks before go-live.
- `npm audit`: 6 high findings (nodemailer, effect via Prisma CLI), not reachable in our usage. Follow-up the same day: nodemailer upgraded to 10.6.4 (override plus `@auth/core` pin, email build tests, 152 tests); only the accepted Prisma CLI `effect` finding remains in production dependencies. Details in 06-security.md and CHANGELOG.md.
- Alerts only fire when a job or "Sync now" runs; if every cron job stops, nothing is emailed (chip still turns red).
- The local `alert_state` setting holds the dev alert state; harmless.

## Task 06 review follow-up (8 Dec 2026), done

An independent review (code only, no prior context) found task 06 substantially complete: 37 of 41 checks done, 3 partly done, none missing, plus some risks. Fixed:

**Partly done items**
- #25 Day sheet: the vehicle type now shows from `md` (under the passenger count from `md` to `xl`, its own column from `xl`). Every optional extra shows on screen (child, infant and booster seats highlighted with the child-seat icon), not only in print.
- #31 Confirmation: recorded in 07-design-system.md that the Assign driver window, which lists every call and body before sending, is the confirmation for driver events (no extra AlertDialog).
- #39 Tests: `__tests__/allocate.test.ts` covers `assignJourney` with an in-memory DB, lock and HolidayTaxis stub: a failed DELETE sends no PUT; an unknown identifier counts as removed; 202 sets `sent_at` with a warning; a failed PUT keeps the allocation unsent; no answer counts as possibly received; cancelled booking, inactive driver and a held claim are refused; partial multi-vehicle DELETE failure; save without sending makes no call.

**Risks fixed**
- O1 Two saves at once: `assignJourney` now plans and sends under a per-booking claim (lock row `assign:<bookingId>`, 2 minutes, `lib/job-lock.ts`). A second save meanwhile is refused with a message.
- O2 When an earlier DELETE of a multi-vehicle change succeeded and a later one failed, the message now names the vehicles that have no driver.
- O3 Send-status labels come from one helper (`modules/dispatch/status.ts`) used by the window, day sheet and booking page; a failed resend now reads "last send failed (HTTP 400), send again" instead of "202".
- O4 A job needs a driver until every vehicle has one: "Unassigned only", the "Need a driver" count, "1 of 3 drivers" on screen and "NEEDS N MORE" in print. Unsent or unconfirmed allocations show their state on mobile cards too.
- O5 A PUT with no answer is treated as possibly received (`sent_at` set, not confirmed), so it is sent again and any change DELETEs it first.
- O6 Driver list search finds `07700 900104` and `0033…` against stored E.164 numbers (`phoneSearchDigits`).
- O8 Accessibility: the licence error is linked to its field; the day-sheet inline picker is named "Driver for 09:50 arrival DEMO-100004: Priya Shah"; the reason "Save without sending" is off is shown as text and linked to the button.

**Verified**
- 127 unit tests (13 new). Lint, type-check and production build pass.
- Browser (Edge headless, production build, mock): day sheet at 360, 768, 1024 and 1440 px in light and dark, no page or table horizontal scroll; extras on screen; picker names; the "Save without sending is off" note after sending a driver and changing it; driver search by national number. Throwaway admin deleted and demo data re-seeded afterwards.

**Known notes (not fixed)**
- O7 The assign preview uses the driver and vehicle details loaded with the page; the server reloads them before sending, so an edit made in between is sent in its newer form.
- O9 Design-system deviations kept: the day sheet uses the native date field instead of the shadcn calendar; the Drivers and Vehicles filters sit inline on mobile rather than in a Filters sheet; a printed row can wrap to two or three lines (passenger phone, several drivers).
- O10 Deleting an unused driver or vehicle at the same moment it is being assigned could leave an allocation with no driver (`onDelete: SetNull`). Very unlikely; the check and delete are not atomic.

## Task 06: Drivers, vehicles, assign driver and day sheet (6 Dec 2026), done

**Built**
- Drivers `/drivers` and Vehicles `/vehicles`: search and Active / Inactive / All filter in the URL, cards below `md`, table from `md`, add and edit in a Dialog (Drawer below `lg`) with react-hook-form + Zod (`modules/dispatch/schemas.ts`). Phone is normalised to E.164 with +44 by default ("07700 900123", "+44 (0)7700…", "0033…" all work) and the form shows what will be sent. The preferred contact method is always one of the contact methods. Plates are upper-cased and unique. Records with any allocation can only be deactivated; unused ones can be deleted after a confirmation.
- Assign driver window (`components/dispatch/assign-dialog.tsx`), per journey: searchable driver and vehicle pickers (shadcn Command + Popover), one row per vehicle when `unitcount` > 1, "Add new driver" / "Add new vehicle" inline, seat-count warning, preview of every call in order with the exact fields and body, "Save and send to HolidayTaxis" / "Save without sending" / "Cancel". Opened from the booking header (journey menu for return transfers), each journey card, "Remove driver" in More, and the day sheet.
- Sending (`connectors/holidaytaxis/assign-plan.ts`, `allocate.ts`, `driver-events.ts`): identifiers `arr-N` / `dep-N` / `tai-N`; a change sends DELETE of the old identifier first, then PUT of a new one with the full record; a failed DELETE stops the change; 200 / 202 / 400 each get a plain message (202 as a warning toast). Rules in 02-holidaytaxis-api.md 2.10a, storage in 04-data-model.md.
- Day sheet `/day`: Previous / Today / Tomorrow / Next and a date field, summary (jobs, no driver, by vehicle type), "Unassigned only", cards grouped by hour below `md`, table with an inline driver picker from `md`, and a black-and-white A4 print layout (one line per job with flight, passenger and driver phone, extras in bold). App chrome is hidden when printing.
- Booking detail: journeys show each allocation's identifier and whether it was sent; history shows driver, plate and identifier for allocation events.

**Verified**
- 114 unit tests (new: phone normalisation, driver and vehicle forms, PUT body, identifiers, the assign plan incl. DELETE-before-PUT and the "must be sent" rule, PUT/DELETE requests and headers, no retry on writes, 202/400 messages for each reserved-ref code).
- Scratch script against the Prism mock and the local DB with a booking stored as TEST-111111 (return transfer): assign and send, change (DELETE arr-1 then PUT arr-2), change without sending refused, save without sending, send the draft, nothing to send when unchanged, remove, 202 (via Prism `Prefer: code=202`), DELETE answering 400 stops the change, stale window refused. `api_calls` showed exactly the expected calls; each wrote one booking event. Test booking deleted afterwards.
- Browser (Edge headless, production build, mock mode): assign, change, add driver inline, remove driver on DEMO-100008; day-sheet inline picker then "Save without sending"; drivers form validation, add and delete; print layout. Drivers, Vehicles, Day sheet and Booking detail at 360 px and 1440 px in light and dark: no horizontal scroll, no app console errors.
- Lint, type-check and production build pass.

**Notes**
- The Prism mock answers 200 to every ref, so the TEST-111111 to TEST-999999 outcomes were checked with `Prefer: code=` and unit tests; run the reserved refs on staging (09-testing.md). Where HolidayTaxis puts those codes in a 400/202 body is not documented; the portal searches error keys, messages and warnings.
- Email spm@holidaytaxis.com before sending driver events on staging or production (2.10).
- Seeded allocations sent "a day ago" show as needing a resend, because seeding updates the drivers afterwards.
- Demo data re-seeded after testing; the throwaway admin was deleted.

## Task 05: Bookings list and Booking detail (6 Dec 2026), done

**Built**
- Bookings `/bookings`: search (ref, booking reference, order ref, passenger name, flight number) and filters (pickup date range, status incl. "Pending (any)", type, gateway, driver assigned, open query). Toolbar from `lg` (applies on change), bottom Sheet below `lg` ("Show results"). TanStack Table v9 from `md` with sort by pickup (soonest/latest), cards below `md`, 50 per page with numbered pagination. Filters live in the URL, so back/forward and shared links work. Loading skeleton, empty states for "no bookings yet" and "nothing matches".
- Booking detail `/bookings/[ref]`: header with mono ref and copy button, booking reference, order ref, status, type, open query and "last accept failed" badges. Cards for each journey (arrival / departure / tailormade, reconfirmed pickup highlighted, driver and vehicle per journey), passengers (tap to call), vehicle and extras (child seats highlighted), price, notes (HolidayTaxis and local, add local note), history (sync, accept, reconfirm, query, note, allocation events with time, user and result) and dates in UK time. Two columns from `lg`. Not-found page for unknown refs.
- Actions (desktop header; sticky bar above the bottom tabs on mobile), each in a confirmation that shows the exact request: Accept (reuses the Pending dialog, only when pending), Reconfirm pickup (date, time and full address sent together), Raise query (one type per request, notes required where the API requires them, no-show blocked before pickup time). Results go to `booking_events`; a failure is explained in the dialog.
- Notes are refreshed from HolidayTaxis when a booking opens (see 02-holidaytaxis-api.md 2.9a).
- New column `bookings.first_pickup_at` (migration `booking_first_pickup`, backfilled).
- Shell fix: `usePathname()` in the sidebar, bottom tabs and top bar now sits inside Suspense (`components/shell/with-pathname.tsx`). Next 16.3 requires this for dynamic routes like `/bookings/[ref]`; without it the production build fails.

**Verified**
- 75 unit tests (new: reconfirm and query bodies, required notes, no-show blocking, update and notes calls).
- Against the Prism mock (production build, HTX_USE_MOCK=true): search, every filter (toolbar and mobile Sheet) and sort; reconfirm pickup, a wrong-resort query (blocked without a note, sent with one), local note, accept from the detail page, unknown ref. Each action made exactly one PUT with the previewed body and wrote an event with the user and result. With the mock stopped: the notes warning showed and the query failed with "Could not reach HolidayTaxis".
- The stock mock rejects the documented `pickupdate` format (see 2.9a), so the reconfirm success path was tested with a scratch copy of the spec without `format: date-time`.
- List, filters, detail and reconfirm dialog/drawer at 360 px and 1440 px in light and dark: no horizontal scroll, no console errors.
- Lint, type-check and production build pass.

**Notes**
- "Assign driver" and "Remove driver" (detail header and journeys) come with task 06.
- After an update, HolidayTaxis returns the full booking; it is stored when the ref matches. The mock returns another booking, so in mock mode the page updates at the next sync.
- Demo data re-seeded after testing.

## Task 04: Dashboard and Pending queue (6 Dec 2026), done

**Built**
- Dashboard `/`, following the approved prototype (artifact "Excelsior CMS Dashboard Prototype"): 24-hour alert, Needs action tiles (New / Amended / Cancelled, red outline when one travels within 24 h, link to that Pending tab), Today's jobs (table from `md`, cards below), Tomorrow (counts and first three pickups), Open queries (latest HolidayTaxis note), Sync health (last run, last success, changed, API version and environment). Skeleton loading, empty texts, shared error state; refreshes every 60 s while the tab is visible.
- Pending `/pending`: tabs New / Amended / Cancelled with counts (red count when something travels within 24 h), `?tab=` deep links, sorted by first pickup, "Within 24 h" flag. Cards below `md`, table from `md`.
- Amended rows show "What changed" since the last accepted stored version (`connectors/holidaytaxis/changes.ts` labels the diff from `modules/bookings/diff.ts`: times, prices, merged address lines and extras).
- Accept: confirmation (AlertDialog from `lg`, Drawer below) showing the exact transition (PCON → ACON, PAMM → AAMM, PCAN → ACAN). One `PUT /bookings/{ref}` with only `status`, never retried, never automatic. Result in `booking_events`, toast on success, the reason inside the dialog on failure. Double sends are blocked by the `sending` claim (see 04-data-model.md).
- Cancellation with a driver: warning on the row and in the dialog; after ACAN succeeds, `DELETE /bookings/{ref}/vehicles` (only if the allocation was ever sent to HolidayTaxis), then local allocations are ended. If the removal fails, the cancellation stays accepted and staff are told the driver is still assigned.
- Bulk select (from `lg`): "Accept selected" confirms the list, then sends one booking at a time with a progress bar, per-booking result and "Stop after this one".
- Seed: the pending cancellation now has a driver that was sent to HolidayTaxis, plus a new booking three days out (not flagged).

**Verified**
- 68 unit tests (new: status PUT body/headers, error categories, no retry on writes, de-allocation call, "What changed" labels, 24-hour flag, formatting).
- Against the Prism mock with a production build (HTX_USE_MOCK=true): mobile accept of the cancellation (ACAN then DELETE vehicles, allocation ended); desktop accept of the amendment (AAMM); a second page with a stale list was refused ("changed since the list loaded") and sent nothing; bulk accept of the new bookings (one PUT each, "All 2 accepted"); with the mock stopped, Accept showed "Could not reach HolidayTaxis", recorded a `network` event and left the booking pending as `failed`. `api_calls` showed exactly one PUT per accepted booking and one DELETE.
- Dashboard and all three Pending tabs at 360 px and 1440 px in light and dark: no horizontal scroll, no console errors apart from prefetches of `/bookings/<ref>` (404 until task 05 builds the booking page).
- Lint, type-check and production build pass.

**Notes**
- Links to `/bookings/<ref>` and "Assign driver" go to pages built in tasks 05 and 06.
- The accept response (a full booking) is not stored; the next sync picks up the new status and stores the version as usual.
- Test data: demo bookings were re-seeded after testing; the mock booking `TEST-26767397` was put back to PCON.

## Task 03 follow-up: shell check in dev (6 Dec 2026)

Reported on `localhost:3000` at 1366 px, dark: sidebar missing, "Toggle Sidebar" screen-reader text visible over the title, "Skip to content" showing as a black box, 3 issues in the dev overlay.

**Findings**
- The 3 dev-overlay issues were hydration mismatches caused by a browser extension (it adds `bis_skin_checked`, `bis_register` and `__processed_…` attributes before React loads; the stack trace points into `chrome-extension://…`), not by app code.
- The dev server's CSS contains `sr-only`, `lg:block`, `lg:hidden` and the sidebar utilities. In a clean browser (Edge headless, no extensions) the shell renders correctly; the reported layout could not be reproduced. The most likely cause is the same extension. If it happens again, test in a private window with extensions off.
- The skip link combined `sr-only` with padding, so only `clip-path` kept its 32×16 px box hidden. Any extension or style that overrides `clip-path` shows exactly the reported black box.

**Fixed**
- Skip link now sits off-screen (translated up) and slides in on focus, with no dependence on `clip-path`.
- `<body suppressHydrationWarning>` so extension-added attributes on `<body>` no longer raise hydration errors (it only affects attributes of that one element).

**Verified** on the dev server after login, at 360, 1024 and 1366 px in light and dark: sidebar shown at 1024 and 1366 (256 px) and hidden at 360 with bottom tabs shown; no `sr-only` element takes up space; no horizontal scroll; no console errors besides the missing `/logo.png`. After a page load, Tab focuses "Skip to content", which appears top-left and jumps to `#main`. Lint, type-check and 57 tests pass.

**Logo:** the logo had been added as `public/logo.png.png` (double extension), so it returned 404 and the text wordmark showed. Renamed to `public/logo.png`; it now fills its purple block (larger on the login page). Checked on login, sidebar and mobile menu in both themes.

## Task 03: auth, app shell and security (6 Dec 2026), done

**Built**
- Auth.js credentials login for one admin: argon2id, minimum 12 characters, generic errors, lockout (5 failures per email or 20 per IP in 15 min), 8 h rolling JWT session re-checked against the DB on every page. `npm run db:seed-admin` creates or resets the admin from `ADMIN_EMAIL` / `ADMIN_PASSWORD`.
- TOTP 2FA at login once enabled (input-otp, 6 digits, auto-submit, replay protection) with hashed single-use recovery codes. The TOTP secret is encrypted at rest. Setup UI is for Settings (task 07); the server functions exist.
- `src/proxy.ts`: every page and API route needs a session except `/login`, `/api/auth/*` and `/api/jobs/*`.
- Security headers (CSP, HSTS, X-Frame-Options DENY, nosniff, Referrer-Policy, Permissions-Policy, X-Robots-Tag), `robots.txt` disallow all, `noindex` meta, `X-Powered-By` off.
- Login alert email on every successful login (skipped quietly without SMTP).
- App shell: collapsible sidebar (lg+) with logo block and pending badge (PCON + PAMM + PCAN from the DB) and a red dot on Sync log after a failed run; mobile top bar with Sheet menu, page title, pending badge, sync dot and theme toggle; bottom tabs (Dashboard, Pending, Day sheet, Bookings); desktop top bar with sync status chip (green / amber after 90 min / red after 3 h or failure, UK time in tooltip), Sync now, theme toggle, account menu. Loading skeleton, error state with retry, and empty-state placeholders for every nav route.
- Login page per 08-screens.md, mobile first, with theme toggle.

**Verified**
- 57 unit tests pass (new: password, secret box, TOTP incl. replay, recovery codes, throttle keys, nav).
- Against a production build on port 3123 with a throwaway admin (deleted afterwards): redirects to `/login?callbackUrl=…`, API 401 JSON, `/api/jobs/*` reachable without a session, all headers present, robots.txt. Browser (Edge headless): wrong password → generic message; correct password → 2FA step; wrong code rejected; correct TOTP and recovery codes sign in; a reused recovery code is rejected; log out (desktop menu and mobile sheet) clears the session; 6th attempt for one email is locked out. Login and shell checked at 360 px and 1440 px in light and dark: no horizontal scroll.
- Type-check, lint and production build pass.

**Not done / notes**
- No login alert email was actually sent (SMTP not configured locally). Check once SMTP is set.
- Sync now was clicked without the mock running and showed its error toast; run it against the mock when convenient.
- Settings screens (2FA setup, password change) come in task 07.

## Task 02: HolidayTaxis connector, sync and demo data (6 Dec 2026), done

**Built**
- `src/connectors/holidaytaxis/client.ts`: typed client (headers set centrally, ~4 req/s, GET-only retries on 429/5xx with `Retry-After`). Every HTTP attempt is logged to `api_calls` (method, path, status, duration, error category; no key, no bodies). Search dates are sent with literal colons as HolidayTaxis documents.
- `mapper.ts`: Zod validation after `""` → null; `booking_N`/`note_N` → arrays; money in minor units; local travel times kept as strings; UTC system dates; Return transfer → two journeys. Validation errors carry paths and codes only (no personal data).
- `sync.ts`: hourly last-action sync (`runSync`) and initial load (`runInitialLoad`, monthly windows from `HTX_CONTRACT_START`). Details in `05-sync-and-jobs.md`.
- `src/modules/bookings/`: `repo.ts` (upsert by partner + ref, versions, journeys, api notes, `synced` events), `diff.ts` (field-level diff for the Amended view), `types.ts`.
- `src/modules/audit/`: `api-calls.ts`, `sync-runs.ts`. `src/lib/`: `job-lock.ts` (DB lock row), `job-auth.ts` (constant-time `x-job-secret`), `settings.ts`, `time.ts`.
- Routes `POST /api/jobs/sync` and `POST /api/jobs/initial-load` (401 bad secret, 409 already running, 502 failed run, 503 if `JOB_SECRET` unset).
- `prisma/seed.ts` + `npm run db:seed`: partner, 4 drivers, 4 vehicles, 10 demo bookings for today and tomorrow (London date) covering every status and booking type, child seats, one open query, an amendment with a previous version, and two accepted jobs without a driver. Re-runnable: demo bookings (`DEMO-` refs only) are recreated each time.

**Verified**
- 42 unit tests (mapper with the spec's JSON examples, search parsing, windows, diff, time, job auth, client headers/logging).
- Sync against the Prism mock: run 1 `success`, 2 pages, 6 seen, 1 changed, no errors; run 2 `success`, 0 changed (idempotent), window started at last success minus 2 h. Lock released after each run.
- Type-check, lint and production build pass.

**Not done / notes**
- The job routes were not called over HTTP in this task (auth is unit-tested; the sync was run by calling `runSync` directly). Do one curl check when the app is next run with `JOB_SECRET` set.
- The arrivals/departures/tailormade cross-check after the initial load (05-sync-and-jobs.md step 1) and daily reconciliation are not built yet.
- Alerts (failed run, stale sync) are not built yet; `sync_runs` has what they need.
- The initial load runs inside the HTTP request. Fine for the mock; on Hostinger a long first load may hit a proxy timeout. Run it from a shell or move it to a worker if that happens.

## Task 01: project setup (6 Dec 2026), done
Next.js 16 + Tailwind 4 + shadcn/ui with the brand theme and toggle, Prisma 7 schema and first migration, generated HolidayTaxis types, Prism mock script.

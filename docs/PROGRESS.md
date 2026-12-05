# Progress

Task prompts live in `docs/prompts/`. Newest first.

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

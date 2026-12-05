# Task 02: HolidayTaxis connector, sync and demo data

Read CLAUDE.md, docs/PROGRESS.md, docs/02-holidaytaxis-api.md, docs/05-sync-and-jobs.md and docs/09-testing.md first.

Build:
1. `src/connectors/holidaytaxis/client.ts`: typed client on the generated schema. Base URL from HTX_BASE_URL (or the Prism mock when HTX_USE_MOCK=true), headers API_KEY, VERSION, Accept, Content-Type on PUT/POST. Rate limit about 4 req/s, retry with backoff only for GET on 429/5xx. Log every call to `api_calls` (method, path, status, duration, error category) with no API key and no personal data.
2. `mapper.ts`: HolidayTaxis payload to our bookings + journeys. Convert `booking_N` / `note_N` objects to arrays, `""` to null, money as integers with decimal places, travel times kept as UK-local strings, system dates as UTC. A Return transfer is one booking with two journeys. Unit tests using the JSON examples in the spec as fixtures (arrival, departure, return, tailormade, empty strings, null orderref, negative credits).
3. `sync.ts`: last-action sync with overlap (SYNC_OVERLAP_HOURS), follows `more` pages, GETs each booking, compares a hash of the raw JSON, writes `booking_versions` when changed, upserts by partner + ref, records a `sync_runs` row with counts, errors and warnings. A DB lock row prevents overlapping runs. Initial load mode from HTX_CONTRACT_START in monthly windows.
4. `src/modules/bookings/diff.ts`: field-level diff between two booking versions (for the Amended view).
5. Routes `POST /api/jobs/sync` and `POST /api/jobs/initial-load`, protected by the `x-job-secret` header compared in constant time.
6. Prisma seed: one partner (holidaytaxis), 4 demo drivers with +44 E.164 phones and contact methods, 4 demo vehicles (London-style plates), and enough demo bookings for today and tomorrow covering every status (PCON, PAMM, PCAN, ACON, AAMM, ACAN), every booking type, a child seat extra, one open query and two jobs without a driver. Add an npm script `db:seed`.

Run the tests, run a sync against the mock, and show me the sync_runs row it created.
Before finishing: lint, type-check, update docs/PROGRESS.md, commit and push.

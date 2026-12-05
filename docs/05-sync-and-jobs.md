# Sync design

1. **Initial load**: last-action search from the contract start date in monthly windows, follow `more`, GET each booking at ~4 req/s, upsert. Then arrivals/departures/tailormade from today as a cross-check.
2. **Hourly**: lock, search last-action from `last_successful_sync_at - 2h`, follow `more`, GET each booking whose `lastactiondate` is newer than ours, compare `raw_hash`, write a `booking_versions` row when changed, upsert booking and journeys, release lock, record the run.
3. **Daily reconciliation**: arrivals and departures for the next 72 hours, to catch anything missed.
4. Pending statuses (PCON/PAMM/PCAN) go to the operator queue. Acknowledgement is a deliberate operator action, not automatic.
5. Cancellation (PCAN) of a booking with an allocation: warn the operator, deallocate on HolidayTaxis after ACAN.
6. Alert by email if a run fails, or if no successful run in 3 hours, or if a pending booking travels within 24 hours.

## Implementation (task 02, 6 Dec 2026)

Code: `src/connectors/holidaytaxis/sync.ts`, routes `src/app/api/jobs/{sync,initial-load}/route.ts`.

- **Trigger**: `POST /api/jobs/sync` (hourly) and `POST /api/jobs/initial-load` with header `x-job-secret: <JOB_SECRET>`, compared in constant time. Never in the query string. Responses: 200 run result, 401 wrong/missing secret, 409 another run holds the lock, 502 run failed, 503 `JOB_SECRET` not set.
- **Lock**: `settings` row `sync_lock` (token + expiry, 15 min). The running job refreshes it every minute; a crashed run's lock expires and the next run takes over (compare-and-swap). Sync and initial load share the lock.
- **Window**: hourly from `last_successful_sync_at - SYNC_OVERLAP_HOURS` (default 2) to now; the first run ever looks back 24 h. Initial load: calendar months from `HTX_CONTRACT_START`, each ending one second before the next. Dates are sent as `YYYY-MM-DDTHH:MM:SS` in UTC with literal colons; the overlap covers the open UTC-vs-local question.
- **Paging**: `more` is read from inside `bookings` (JSON) or the top level (XML example). Only its page number is used; the request goes to our configured base URL, so the API key is never sent to a host named in a response. Paging stops when `more` is missing or does not advance (the Prism mock always says page 2), with a 400-page safety cap.
- **Per booking**: skip when the summary's `lastactiondate` is not newer than ours. Otherwise GET the booking, validate and map it, compare the sha256 of the raw payload (keys sorted). If it changed or is new: GET notes, then in one transaction upsert the booking, write a `booking_versions` row, replace journeys and api notes, and log a `synced` event. A new pending status resets `ack_status` to `none`. Nothing is acknowledged automatically.
- **Ref mismatch**: if the booking returned is not the ref requested, it is an error and not saved, except in mock mode (`HTX_USE_MOCK=true`), where Prism returns the same example for every ref; there it is a warning and saved under the returned ref.
- **Run result**: `sync_runs` row with pages, bookings seen/changed, errors (`ref`, stage, category, short message; no personal data) and warnings (HolidayTaxis warnings plus ours). Status `failed` when the run aborts (search error, 401), `partial` when some bookings failed, otherwise `success`. Only `success` moves `last_successful_sync_at`, so a partial run's window is repeated next time (upserts are idempotent).
- **Not built yet**: arrivals/departures/tailormade cross-check after the initial load, daily reconciliation, alerts.

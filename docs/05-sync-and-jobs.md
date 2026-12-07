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
- **Not built yet (task 02)**: reconciliation and alerts. Both were built in task 07, below. A separate arrivals/departures cross-check straight after the initial load was not built; run `npm run job -- reconcile` once after the initial load instead (it covers the next 72 hours).

## Jobs, reconciliation, retention and alerts (task 07, 8 Dec 2026)

| Job | Route | CLI | When | Lock |
|---|---|---|---|---|
| Last-action sync | `POST /api/jobs/sync` | `npm run job -- sync` | hourly | `sync_lock` |
| Initial load | `POST /api/jobs/initial-load` | `npm run job:initial-load` | once at go-live | `sync_lock` |
| Reconciliation | `POST /api/jobs/reconcile` | `npm run job -- reconcile` | daily | `sync_lock` |
| Retention | `POST /api/jobs/retention` | `npm run job -- retention` | nightly | `retention_lock` |
| Alerts only | (after every job) | `npm run job -- alerts` | optional | none |

- **Routes** share `src/app/api/jobs/respond.ts`: 503 without `JOB_SECRET`, 401 bad or missing `x-job-secret` (a secret in the query string is refused), 409 lock held, 502 run failed, 500 unexpected error, else 200 with the result plus `alerts: {sent, active}`.
- **CLI** (`scripts/run-job.ts`): the same functions, lock and `sync_runs` record, run from a shell with `tsx`. Reads env vars from the process (hPanel) or `.env`. Exit codes: 0 success or partial, 1 failed, 2 bad usage, 3 lock held. Prints counts, refs and error categories only. Use it on Hostinger for the initial load, which can outlast the web proxy timeout (task 02 note).
- **Run kind**: `sync_runs.kind` = `sync` / `initial_load` / `reconcile`, and `changed_refs_json` keeps up to 500 refs saved as new or changed (shown in the run detail).
- **Reconciliation** (`runReconcile` in `sync.ts`): arrivals, departures and tailormade searches for 2 hours ago to 72 hours ahead in **UK local time** (the spec says travel-date searches use the transfer's local time). Each summary is handled exactly like the hourly sync (skip when not newer, GET, hash compare, save). Tailormade answering a 4xx other than 401/429 is a warning, not a failure, in case tailormade is not enabled for us. Reconciliation never moves `last_successful_sync_at` and does not count as "synced" for the top bar chip or the stale-sync alert.
- **Retention** (`modules/bookings/retention.ts`), `DATA_RETENTION_MONTHS` (default 12, whole months, invalid values fall back to 12):
  - A booking is anonymised when every journey's pickup is older than the period (UK wall clock), or it has no pickup and was created before the period. Cleared: lead title, first, last, full name and phone; `raw_json` (replaced by `{anonymised, ref, at}`; `raw_hash` kept, so an unchanged re-download is not stored again); journey accommodation names, address lines, telephones, postcodes, new pickup address and additional info; all notes; request bodies of `reconfirm` and `query` events. All `booking_versions` of that booking are deleted. `bookings.anonymised_at` is set. Kept: ref, dates, status, type, gateways, city, vehicle, prices (accounting).
  - Other bookings: versions captured before the period are deleted except the latest two (the Amended diff needs them).
  - `api_calls` older than 90 days and `sync_runs` older than the period are deleted.
  - Batches of 200, at most 50 batches per run (`more: true` means the next night continues).
- **Alerts** (`modules/alerts/`), checked after every job route call (also when locked or failed), after every CLI job and after "Sync now". Emails go to the address saved in Settings, else `ALERT_EMAIL_TO`, else info@excelsiorcarslondon.co.uk.

| Alert | Active when |
|---|---|
| Sync failed | the latest finished run of any kind has status `failed` |
| No successful sync in 3 hours | runs exist and the last successful sync or initial load finished over 3 h ago (or never) |
| Repeated 401s | 2 or more HTTP 401 answers in `api_calls` in the last 3 hours |
| Pending within 24 hours | a PCON/PAMM/PCAN booking's first pickup is within 24 h of UK now (same rule as the dashboard flag, so overdue ones count too) |

  An alert is sent when it becomes active, again at once when a new pending ref joins it, and otherwise at most every 6 hours while it stays active. It resets when the condition ends. State is the `alert_state` setting. When SMTP is not configured nothing is recorded as sent, so the alert goes out once email works. Emails contain refs, statuses, pickup times and error categories, never passenger names, phones or addresses.
  - Limit: alerts run only when something calls a job. If every cron job stops, nothing is emailed (the top bar chip still turns red). An external uptime check on `/login` is a cheap extra.


# Testing plan

### Before staging access (mock)
- Run the mock with `npm run mock` (port 4010) and set `HTX_USE_MOCK=true`. `npm run db:seed` loads demo data (`npm run db:seed-demo` loads the same data on a server for a walkthrough, `npm run db:wipe-demo` removes it; guard rules tested in `src/modules/demo/guard.test.ts`). Mapper tests read their fixtures straight from the spec examples (`src/connectors/holidaytaxis/__tests__/fixtures.ts`).
- Unit tests for the mapper using the JSON examples in the spec as fixtures: Arrival, Departure, Return transfer (one ref, two journeys), Tailormade, empty-string dates, null orderref, negative credits, missing optionalextras.
- Unit tests for: `booking_N` object to array, `more` paging, overlap window, amendment diff, status transition rules, E.164 validation, vehicleIdentifier format.
- Run a full sync against the mock end to end and click through every screen.

### On staging
| Check | Expected |
|---|---|
| Wrong key / missing VERSION / Accept `*/*` | 401 / error handled, alert sent, no crash |
| Initial load from contract start | Counts match, every booking type mapped |
| Hourly sync twice in a row | Second run changes nothing (idempotent) |
| Search timezone | Confirm whether dateFrom is UTC or local, set overlap accordingly |
| PCON to ACON, PAMM to AAMM, PCAN to ACAN | 200, status updated, event logged |
| Invalid transition (e.g. ACON to PCON) | invalidstatus shown to admin |
| Reconfirm pickup and new address | Success, booking shows newpickupaddress |
| Raise each query type once | Note appears, hasopenquery "Y" |
| No-show before pickup time | Error shown, not retried |
| Driver PUT, PUT again, DELETE, DELETE all | 200, record replaced, history kept |
| Reserved refs TEST-111111 to TEST-999999 | Each documented response handled |
| Burst of GETs | Stays under 400/min, 429 backs off |
| Sync failure (stop mock/staging) | Alert email to info@ |

### Production go-live
- Switch env vars, run the initial load, compare with the HolidayTaxis supplier view if available, watch the first three hourly runs, run the security checklist in 06-security.md.

### Jobs without the web server (task 07)
- With the mock running: `HTX_USE_MOCK=true npm run job -- sync` (or `reconcile`, `retention`, `alerts`, `initial-load` with `HTX_CONTRACT_START` set). Each prints the result and the alerts that are active. Lock conflicts exit with code 3.
- Staging additions: run `reconcile` and check tailormade is either searched or reported as a warning; stop staging access (wrong key) twice within 3 hours and confirm the "repeated 401" and "sync failed" emails arrive once, not every hour; leave a PCON booking travelling tomorrow unaccepted and confirm the 24-hour email lists its ref only.

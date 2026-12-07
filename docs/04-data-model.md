# Data model (first cut)

- **partners**: id, code, name, enabled.
- **bookings**: id, partner_id, partner_ref (unique per partner), booking_reference, order_ref, status, booking_type, vehicle_name, unit_type, unit_count, adults, children, infants, language, lead_title, lead_first, lead_last, lead_name, lead_phone, currency, decimal_places, cost_transfer, cost_extras, cost_credits, date_booked_utc, date_modified_utc, date_cancelled_utc, last_action_utc, has_open_query, ack_status (none / sent / failed), raw_json, raw_hash, synced_at.
- **journeys**: id, booking_id, kind (arrival / departure / tailormade), pickup_local (string) and pickup_at (datetime, local), flight_time_local, pickup gateway type/name/code, pickup accommodation fields, dropoff gateway/accommodation fields, flight/ship/train/bus numbers, origin and destination gateways, new pickup address fields, optional_extras_json.
- **booking_versions**: booking_id, raw_json, captured_at. Used to show amendment diffs.
- **booking_events**: booking_id, type (synced, status_ack, reconfirm, query, allocation, deallocation, note), payload, result, user_id, created_at.
- **notes**: booking_id, note_date_utc, author, text, source (api / local).
- **drivers**: id, name, phone_e164, preferred_contact, contact_methods, license_number, active.
- **vehicles**: id, make, model, colour, registration, description, seats, active.
- **allocations**: id, booking_id, journey_id, vehicle_identifier, driver_id, vehicle_id, sent_at, http_status, response_json, deallocated_at.
- **sync_runs**: id, started_at, finished_at, window_from, window_to, pages, bookings_seen, bookings_changed, errors_json, warnings_json, status.
- **api_calls**: id, method, path, http_status, duration_ms, error_category, created_at (no API key, no personal data in logs).
- **users**: id, name, email, password_hash, role.
- **settings**: key, value (last_successful_sync_at, environment, etc).

## Implementation notes (first migration, 6 Dec 2026)

Schema: `prisma/schema.prisma`, migration `prisma/migrations/*_init`.

- Prisma models are singular PascalCase with camelCase fields; tables and columns are mapped to the snake_case names above.
- Primary keys are `cuid()` strings so ids can be exposed later under `/api/v1/` without being guessable.
- Enums: booking status (PCON..ACAN), booking type (`Return transfer` stored as is), unit type, ack status, journey kind, event type, note source, contact method, sync run status, user role.
- Journeys: one row per leg, unique on (booking, kind), so a Return transfer has an arrival and a departure row. Pickup and dropoff each have gateway, accommodation (name, address1-3, telephone), tailormade address (line1, line2, city, postcode) and flight/ship/cruise line/train/bus columns, because the spec allows these on both sides. `origin_gateway_*` = `flightorigingateway`, `destination_gateway_*` = `flightdestinationgateway`. `new_pickup_*` = `newpickupaddress` (location, address1-3). Tailormade `countrycode` and `additionalinfo` live on the journey.
- Time mapping: arrival pickup = `arrivaldate` (also the flight time), departure pickup = `pickupdate` and flight = `departuredate`, tailormade pickup = `transferdate`. `pickup_at` stores the local wall-clock time in a DATETIME for sorting; it is not UTC.
- Money columns are integers in minor units; `cost_extras` = `costs.optionalextras`.
- Deleting a booking cascades to journeys, versions, events, notes and allocations (for retention purges). Deleting a driver or vehicle sets allocations' link to null; prefer deactivating (`active = false`).
- `drivers.contact_methods` is JSON (MySQL has no scalar lists). `vehicles.registration` is unique.
- Added `created_at`/`updated_at` on bookings, drivers, vehicles and users, and `raw_hash` on booking_versions.
- `booking_versions` holds every distinct payload (first sighting and each change); the two latest give the amendment diff.
- The sync lock will use a `settings` row (see 05-sync-and-jobs.md).

## Auth tables (migration `20261205211613_auth`, 6 Dec 2026)

- **users** gained: `active`, `session_version` (incremented to sign out all sessions), `totp_secret_enc` (AES-GCM, see 06-security.md), `totp_enabled_at`, `totp_last_step` (replay protection), `last_login_at`.
- **recovery_codes**: id, user_id (cascade delete), code_hash (sha256), used_at, created_at. Unique on (user_id, code_hash).
- **login_attempts**: id, key_hash (sha256 of `email:…` or `ip:…`), success, created_at. Indexed on (key_hash, created_at). Purged after 24 h.

## Acknowledgement state (migration `ack_sending`, 6 Dec 2026)

- **bookings.ack_status** gained `sending`. Accepting a booking first claims it (`none`/`failed` to `sending`, only while the status is still the pending one the user confirmed), so a double click, a second tab or a bulk run cannot send the same status twice. A claim older than 2 minutes counts as abandoned. Success sets the new status (ACON/AAMM/ACAN) and `sent`; failure sets `failed` and the booking stays in Pending for a retry.
- Each attempt writes a `status_ack` booking event: payload `{from, to}`, result `{ok, httpStatus, category, errors, warnings}`, and the user. Removing a driver after an accepted cancellation writes a `deallocation` event and sets `allocations.deallocated_at`.

## First pickup (migration `booking_first_pickup`, 6 Dec 2026)

- **bookings.first_pickup_at** (indexed): the earliest journey pickup, same local wall-clock convention as `journeys.pickup_at`. Set by `saveBooking` on every stored change and backfilled from journeys by the migration. Used to sort the Bookings list and Pending by pickup without a join.
- Detail-page actions write `reconfirm` and `query` events (payload = the exact request body; result as for `status_ack` plus `stored`, true when the booking returned by HolidayTaxis was saved) and `note` events for local notes (payload holds only the length).

## Allocations in use (task 06, no migration)

- **allocations.vehicle_identifier**: `arr-N` / `dep-N` / `tai-N`, see 02-holidaytaxis-api.md 2.10a. Rows are never deleted when a driver changes: the old row gets `deallocated_at` and a new row is created, so the history keeps every identifier sent.
- **sent_at** is set when HolidayTaxis answered 200 or 202, or did not answer at all (it may hold that identifier, so a change needs a DELETE first). **http_status** and **response_json** (ok, category, errors, warnings) hold the last answer, also for failures. A draft ("Save without sending") has neither.
- "Confirmed" (nothing to resend) = `sent_at` set, `http_status` 200, and neither the driver nor the vehicle `updated_at` is later than `sent_at`.
- Every call writes an `allocation` or `deallocation` booking event: payload {journey, vehicleIdentifier, driverId, driverName, vehicleId, registration, sentToPartner}, result as for `status_ack`. No passenger data.
- Drivers and vehicles with any allocation (active or ended) can only be deactivated; unused ones can be deleted. Inactive ones cannot be picked for new assignments.

## Jobs and retention (migration `task07_jobs`, 8 Dec 2026)

- **sync_runs.kind** (`sync` / `initial_load` / `reconcile`, default `sync`) and **sync_runs.changed_refs_json** (up to 500 refs saved as new or changed in the run).
- **bookings.anonymised_at**: set by the retention job when passenger data was removed (see 05-sync-and-jobs.md).
- New `settings` keys: `retention_lock`, `alert_email_to` (Settings, overrides `ALERT_EMAIL_TO`), `alert_state` (JSON: when each alert was last sent and for which refs).

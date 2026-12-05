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

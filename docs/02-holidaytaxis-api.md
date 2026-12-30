# HolidayTaxis Supplier Connect API reference

Sources: developer.holidaytaxis.com (overview rev 3.0 Oct 2026, change log, flow diagrams, OpenAPI 3.1 master and generated 2026-A YAML, all JSON examples). The spec itself is in `docs/openapi/holidaytaxis-2026-A.yaml`; use it for types and exact field names.

### 2.1 Environments and connection

| Item | Value |
|---|---|
| Production | `https://suppliers.holidaytaxis.com` |
| Staging | `https://suppliers.htxstaging.com` (data differs from production) |
| TLS | 1.2 or 1.3 |
| Auth header | `API_KEY: htscon_...` (issued by HolidayTaxis, fixed lifetime, reissued periodically) |
| Version header | `VERSION: 2026-A`, mandatory on every request |
| Accept header | `application/json` on every request (anything else, e.g. `*/*`, returns an `unsupported` error) |
| Content-Type | `application/json` on PUT and POST, and on DELETE although the spec does not list it there (staging answered 415 `UnsupportedMediaType` without it). DELETE has no body |
| Rate limit | 400 GET requests per minute per supplier, HTTP 429 above that |
| IP restriction | Likely. The 401 message says "invalid API Key or you are out of IP range". Confirm with HolidayTaxis and register a fixed outbound IP |

Versions: 2026-A (current, released 12 May 2026). 2025-01 still works until 31 May 2029. Everything older was switched off on 1 Oct 2026.

### 2.2 Dates and times

- Format `YYYY-MM-DDTHH:MM:SS`, no timezone. Some fields are documented as `YYYY-MM-DDTHH:MM` but examples always include seconds. Parse both.
- Travel times (arrivaldate, departuredate, pickupdate, transferdate) are local time at the transfer location. Store them as naive local strings plus a parsed local datetime column. Never convert them to UTC.
- datebooked, datelastmodified, datecancelled, lastactiondate and notedate are UTC.
- Driver events `timestamp` is the exception: full ISO 8601 with offset, UTC, e.g. `2026-08-17T13:05:42+00:00`.
- Open question: the spec says search `dateFrom`/`dateTo` are "in the local timezone of the transfer", but lastactiondate is UTC. Test on staging. Until confirmed, search last-action from (last successful run minus 2 hours) to cover a UK BST/GMT mismatch either way. Upserts are idempotent, so overlap is harmless.

### 2.3 Booking reference format

Path param regex `^[a-zA-Z0-9]{2,5}-[0-9]{6,}$`, e.g. `HTX-12345678`, `TEST-26767397`.

### 2.4 Endpoints

| Method | Path | operationId | Notes |
|---|---|---|---|
| GET | `/bookings/search/since/{dateFrom}[/until/{dateTo}][/page/{n}]` | SearchByLastAction | Main sync. Summaries only |
| GET | `/bookings/search/arrivals/since/...` | SearchByArrivalDate | By arrival at airport/port/station/bus |
| GET | `/bookings/search/departures/since/...` | SearchByDepartureDate | By departure date |
| GET | `/bookings/search/tailormade/since/...` | SearchTailormadeByPickupDate | 2026-A only |
| GET | `/bookings/{ref}` | RetrieveIndividualBooking | Full booking |
| GET | `/bookings/notes/{ref}` | RetrieveBookingNotes | Notes |
| PUT | `/bookings/{ref}` | UpdateIndividualBooking | Status, pickup details, query. Returns full booking |
| POST | `/bookings` | UpdateMultipleBookings | Batch of the above. Partial success |
| POST | `/bookings/reconfirm` | ReconfirmMultipleBookings | Pickup hour/min and address. Partial success |
| PUT | `/bookings/{ref}/vehicles/{vehicleId}` | SetDriverAndVehicle | Driver events |
| DELETE | `/bookings/{ref}/vehicles/{vehicleId}` | DeallocateVehicleAndDriver | Driver events |
| DELETE | `/bookings/{ref}/vehicles` | DeallocateAllVehiclesAndDrivers | Driver events |
| POST | `/bookings/{ref}/vehicles/{vehicleId}/location` | SetVehicleLocation | Live status/location. Not in v1 |
| GET | `/products/resorts/areas?startAt=` | get-products-resorts-areas | Resort polygons (WKT), 500 per page. Not needed in v1 |

### 2.5 Search responses

- 200 with bookings, 204 with an empty body when nothing matches.
- `bookings` is an object keyed `booking_0`, `booking_1`, ... Convert to an array in the client.
- Max 50 per page. If there are more, `more` holds the full URL of the next page. No `more` means last page.
- Summary fields: ref, status, bookingtype, lastactiondate, arrivaldate, departuredate, transferdate (last-action search, tailormade only), passengername, passengertitle, passengerfirstname, passengerlastname, passengertelno, vehicle, link, orderref.
- Missing dates come back as empty string `""`, not null. orderref can be `""` or null. Normalise empty strings to null on ingest.
- Full details need one GET per booking. Budget the 400/min limit (throttle to ~4 req/s).

### 2.6 Full booking (2026-A)

```
booking
  general
    ref                  string, this booking
    bookingreference     string, what the customer sees, shared across legs (e.g. "J4U78T", "TM-191413")
    orderref             string|null, agent's reference
    status               PCON|ACON|PAMM|AAMM|PCAN|ACAN
    bookingtype          "Arrival" | "Departure" | "Return transfer" | "Tailormade"
    leadpassenger        {name, title, firstname, lastname, telephone}   telephone format varies
    vehicle              {name, unittype "vehicle"|"passenger", unitcount}
    passengers           {adults, children, infants}
    language             2 letters
    datebooked           UTC
    datelastmodified     UTC|null
    datecancelled        UTC|null
  costs                  {currencycode, decimalplaces, transfer, optionalextras, credits}  integers in minor units; credits can be negative
  arrival?               {pickup{arrivaldate, gateway{type,name,code}, flightnumber, accommodation, newpickupaddress, shipname, cruiseline, trainnumber, busnumber, flightorigingateway}, dropoff{gateway, flightnumber, accommodation, ..., flightdestinationgateway}, optionalextras}
  departure?             {pickup{pickupdate, gateway, accommodation, newpickupaddress, ...}, dropoff{departuredate, gateway, flightnumber, ..., flightdestinationgateway}, optionalextras}
  tailormade?            {countrycode, additionalinfo, pickup{transferdate, gateway|null, address{line1,line2,city,postcode}}, dropoff{gateway|null, address{...}}}
  notes                  URL of the notes endpoint
  hasopenquery           "Y" or ""
```

Facts from the examples worth designing around:
- A **Return transfer is one booking ref containing both `arrival` and `departure` blocks**. Model it as one booking with two journeys.
- Gateway `type` values: Airport, Port, Train Station, Bus Station, Resort. Airport `code` is IATA; resort `code` is a numeric string ID.
- accommodation is null when the point is a gateway; gateway is null on tailormade when the point is an address.
- optionalextras is an array of `{extra, quantity}` or null, e.g. "Child Seat (9 - 18kg, ...)". Show these prominently to dispatch.
- Departure pickup can be the evening before a flight that leaves after midnight. Sort and group by pickup datetime, not flight date.
- The `notes` URL in examples points at internal HolidayTaxis hosts. Build the notes URL ourselves from the ref.

### 2.7 Status workflow (supplier must acknowledge)

| Pending | Supplier sets | Meaning |
|---|---|---|
| PCON | ACON | New booking accepted |
| PAMM | AAMM | Amendment accepted |
| PCAN | ACAN | Cancellation accepted |

Any other transition returns `invalidstatus`. The API does not say what changed in an amendment. We must keep the previous version of the booking and diff it ourselves.

Status changes also appear as notes, e.g. user "Supplier: Supplier Connect API", note "Confirmed Booking".

### 2.8 Pickup rules

- Shuttle/shared: confirm pickup date, time (local) and meeting point, ideally 48 to 24 hours before departure. Do not change afterwards unless the booking is amended.
- Private: review the pickup time. If it is wrong, raise a query instead of silently changing it.
- PUT/POST update: when changing pickup accommodation or address, send newpickupaccom, newpickupaddress1, newpickupaddress2, newpickupaddress3 and departure.pickupdate together. Omitted address fields become null.
- Reconfirm: newpickuphour and newpickupmin (strings, both required per booking) plus optional accommodation/address.

### 2.9 Booking queries

Only when HolidayTaxis must act. Never for information or automated status messages. One query type per request.

| Flag (set to 1) | notecontent |
|---|---|
| flightnoquery | optional |
| wrongresort | required |
| ratediscrepancy (2026-A) | required |
| mandatorychildseat | optional |
| missingaccommodation | optional |
| missingcruiseshipname | optional |
| shuttletoprivateaddress | optional |
| noshowarrival | optional, rejected before the arrival pickup time |
| noshowdeparture | optional, rejected before the departure pickup time |

notecontent without a flag opens a general query. Single update sends `notes` as an array; batch update sends `notes.note` as an object (the two request schemas differ, follow each exactly).

### 2.9a How the portal sends these (task 05)

- Reconfirm pickup and queries both use `PUT /bookings/{ref}` (`booking-request-update-individual`), one booking per request, never retried. Bodies are built in `src/connectors/holidaytaxis/requests.ts`; the confirmation dialog previews the same body.
- Reconfirm always sends `newpickupaccom`, `newpickupaddress1`-`3` and `departure.pickupdate` together. `pickupdate` is local UK time as `YYYY-MM-DDTHH:MM:SS` with no offset (the spec examples and its `dateformat` error use this). The spec marks the field `format: date-time`, which Prism validates strictly (RFC 3339 needs an offset), so the stock mock answers 400 to a correct request. Test against a copy of the spec without the `format: date-time` lines; do not add `Z` (it would mean UTC).
- In the single update `notes` is an array: `notes: [{ <querytype>: 1, notecontent? }]`. A note on its own opens a general query. The UI blocks `noshowarrival`/`noshowdeparture` until that journey's pickup time and requires `notecontent` for `wrongresort`, `ratediscrepancy` and a general query; the server checks again.
- Notes are refreshed with `GET /bookings/notes/{ref}` when a booking page opens (at most once a minute per booking, 6 s cap). HolidayTaxis notes are replaced; local notes are never sent or touched.

### 2.10 Driver events (v1 uses PUT and DELETE only)

- Email spm@holidaytaxis.com before sending any driver events.
- PUT body: `driver` required with `phoneNumber` (E.164, `^\+[1-9]\d{1,14}$`) and `preferredContactMethod` (VOICE, SMS, VIBER, WHATSAPP). Optional: `name`, `contactMethods[]`, `licenseNumber`. `vehicle` optional, min 1 field: brand, model, color (English), description (English), registration. `additionalProperties: false`, so no extra fields.
- A PUT replaces everything for that vehicle identifier. Always send the full record.
- vehicleIdentifier: max 40 chars, `[A-Za-z0-9._~-]`, unique within the booking. Store it. Replacement vehicle = DELETE old id, PUT new id.
- Responses: 200 OK, 202 accepted but maybe not used, 400 errors (cancelled, travelled too long ago, too far in future, wrong booking type, unknown identifier, data too early).
- Timing (flow diagram): PUT accepted from booking creation; best sent 48 to 24 h before pickup; shown to the passenger from 30 min before pickup until about 5 h after; 400 after completion. Pickup time here means arrival time for inbound and pickup time for outbound.
- Return transfers carry two journeys under one ref. Use one identifier per journey, e.g. `arr-1`, `dep-1`. Confirm with HolidayTaxis how they display this.
- Staging test refs: TEST-111111 (200), TEST-222222 (404), TEST-333333 (400 cancelled), TEST-444444 (400 travelled too long ago), TEST-555555 (400 too far in future), TEST-666666 (400 wrong booking type), TEST-888888 (400 unknown identifier), TEST-999999 (202 too early).
- Live location (later): POST every 5 s, at least every 60 s, from 30 min before pickup to completion; timestamps older than 10 s rejected; statuses BEFORE_PICKUP, WAITING_FOR_CUSTOMER, AFTER_PICKUP, COMPLETED, NO_SHOW.

### 2.10a How the portal sends driver events (task 06)

- Only from the Assign driver window ("Save and send to HolidayTaxis"), one journey at a time, never automatically and never retried. Bodies come from `buildDriverEventBody` in `src/connectors/holidaytaxis/driver-events.ts`; the plan of calls from `planAssignment` in `assign-plan.ts`. The window previews that same plan, so what is shown is what is sent.
- PUT body: `driver` {name, phoneNumber (E.164), preferredContactMethod, contactMethods (always includes the preferred one), licenseNumber} and `vehicle` {brand (= make), model, color (= colour), description, registration}. Empty values are left out (every field has minLength 1); `vehicle` is left out when no vehicle is chosen.
- Identifiers: `arr-N`, `dep-N`, `tai-N` per journey, N one higher than any number that booking has used with that prefix (removed ones included), so an identifier HolidayTaxis has seen is never reused. A multi-vehicle booking (`unittype` vehicle, `unitcount` > 1) gets one row, and one identifier, per vehicle.
- Change of driver or vehicle that HolidayTaxis holds: `DELETE /bookings/{ref}/vehicles/{old}` first, then `PUT /bookings/{ref}/vehicles/{new}`. All DELETEs of a change run before any PUT. If a DELETE fails nothing else is sent and the current driver stays (a 400 "identifier does not exist" counts as removed). Such changes cannot be saved without sending, or the passenger would keep seeing the old driver.
- Unchanged row: nothing is sent, unless HolidayTaxis has not confirmed it (never sent, failed, 202) or the driver or vehicle record was edited after the last 200. Then the same identifier is PUT again with the full record.
- "Save without sending" stores a draft allocation (no `sent_at`); drafts are replaced locally without any call.
- One save at a time per booking: the server takes a short claim (a lock row `assign:<bookingId>` in `settings`, 2 minutes, or 20 seconds per vehicle row when that is longer) and plans inside it, so two tabs cannot both PUT the same new identifier. A second save meanwhile is refused with a message.
- If, in a multi-vehicle change, an earlier DELETE succeeded and a later one fails, the message names the vehicles that now have no driver; no PUT is sent.
- A PUT with no answer (network error or timeout) is treated as possibly received: `sent_at` is set but it is not confirmed, so "Save and send" sends it again and any change DELETEs it first.
- Results: 200 = sent; 202 = stored as sent (HolidayTaxis may hold it) with a warning toast to send again closer to pickup; 400/404/network = the allocation stays saved here but not sent, and the window explains why. Reserved-ref codes (CANCELLED, BOOKING_TRAVELLED_TOO_LONG_AGO, BOOKING_TRAVELS_TOO_LONG_IN_THE_FUTURE, INFORMATION_NOT_EXPECTED_FOR_THIS_BOOKING_TYPE, ATTEMPT_TO_DE_ALLOCATE_A_VEHICLE_IDENTIFIER_THAT_DOES_NOT_EXIST, BOOKING_DATA_PROVIDED_TOO_EARLY) are matched anywhere in the error keys, messages and warnings, because the spec does not say where they appear. Confirm on staging.
- The Prism mock answers 200 for every ref; 202 and 400 were checked with its `Prefer: code=...` header. The real TEST-111111 to TEST-999999 behaviour needs staging.
- Cancelled bookings (PCAN/ACAN): drivers can only be removed, not assigned.

### 2.11 Errors

- Shape `{ "errors": { "<category>": "<message>" }, "warnings": [] }`.
- Known categories: unsupported, unauthorised, notfound, invalidstatus, dateformat, invalidhour, error.
- Batch update and reconfirm return 400 on partial failure. The booking ref is only inside the message text (e.g. `"...incorrect format: TEST-26769017"`), and errors are keyed by category, so two failures of the same type cannot both be represented reliably. After any partial failure, re-GET every booking in the batch and compare state. Simpler: in v1 send status updates one booking at a time with PUT.
- Always store `warnings`. HolidayTaxis uses them for deprecation notices.

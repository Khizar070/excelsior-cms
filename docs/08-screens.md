# Screens

What each screen shows and does. Visual rules (colours, components, responsive behaviour) are in `07-design-system.md`. Field meanings are in `02-holidaytaxis-api.md`.

## Navigation

| Item | Route | Badge |
|---|---|---|
| Dashboard | `/` | |
| Pending | `/pending` | count of PCON + PAMM + PCAN |
| Day sheet | `/day` | |
| Bookings | `/bookings` | |
| Drivers | `/drivers` | |
| Vehicles | `/vehicles` | |
| Sync log | `/sync` | red dot if the last run failed |
| Settings | `/settings` | |

Mobile bottom tabs: Dashboard, Pending, Day sheet, Bookings. The rest live in the menu sheet.

Top bar on every page: sync status chip ("Synced 12 min ago", amber after 90 min, red after 3 h or on failure), "Sync now" button, theme toggle, account menu (Settings, Log out). The theme toggle is one icon button (moon in Light, sun in Dark) that switches straight to the other theme with a circular reveal from the click point; on mobile it sits next to the sync status dot.

---

## 1. Login `/login`

- Email, password, "Sign in". Then a 6-digit 2FA step (`input-otp`) once 2FA is set up.
- Error messages do not reveal whether the email exists.
- Brand logo on top, works in both themes (use the white logo on purple in dark, purple version in light; if only the white logo exists, place it on a `#60198A` block in light theme).
- Mobile: single column, full width. Desktop: centred card, max 400 px.

## 2. Dashboard `/`

Purpose: what needs attention right now.

Blocks, in this order on mobile (one column) and a grid on desktop:
1. **Needs action:** counts for New, Amended, Cancelled awaiting acceptance; tap goes to Pending with that filter. Red highlight if any pending booking travels within 24 h.
2. **Today:** number of jobs, how many without a driver, next three pickups (time, route, driver).
3. **Tomorrow:** same as Today.
4. **Open queries:** bookings with `hasopenquery = Y`.
5. **Sync health:** last run time and result, bookings changed, link to Sync log.

## 3. Pending `/pending`

Purpose: accept new bookings, amendments and cancellations.

- Tabs: New (PCON), Amended (PAMM), Cancelled (PCAN). Count on each tab.
- Sorted by pickup time, soonest first. Anything travelling within 24 h is flagged.
- Each row/card: status badge, pickup date and time, booking type, route, passengers (A/C/I), vehicle, lead passenger name, ref.
- **Amended:** shows a "What changed" list from our stored previous version (field, old value, new value), e.g. pickup time 14:35 to 16:10, passengers 2 to 3.
- **Cancelled with a driver assigned:** warning that accepting will also remove the driver from HolidayTaxis.
- Actions: "Accept" per booking (confirmation dialog shows the exact status that will be sent), "Open booking". Bulk select and "Accept selected" on desktop only, sent one booking at a time with progress.
- After accepting: toast, row leaves the list, event written to history.

## 4. Bookings `/bookings`

Purpose: find any booking.

- Search box: ref, booking reference, order ref, passenger name, flight number.
- Filters: date range (pickup), status, booking type, gateway (airport/port/station), driver assigned yes/no, open query.
- Desktop table columns: Pickup, Status, Type, Route, Pax, Vehicle, Passenger, Driver, Ref. Sortable by pickup. Pagination 50 per page.
- Mobile: cards as described in the design system.
- Row tap opens the booking.

## 5. Booking detail `/bookings/[ref]`

Purpose: everything about one booking and every action on it.

Header: ref (mono, copy), booking reference, status badge, booking type, open query badge. Primary actions (desktop header, mobile sticky bottom bar): Accept (only when pending), Assign driver, More menu (Reconfirm pickup, Raise query, Remove driver).

Sections (cards, single column on mobile, two columns from `lg`):
1. **Journeys:** one card per journey. Return transfers show two: Arrival and Departure.
   - Arrival: arrival time, gateway (name and code), flight number with origin, then drop-off accommodation and address.
   - Departure: pickup time (highlight if a new pickup address/time exists), pickup accommodation and address, then gateway, flight number and departure time with destination.
   - Tailormade: pickup time, full pickup address, drop-off address, additional info.
   - Each journey shows its driver allocation and an "Assign driver" button.
2. **Passengers:** lead passenger (title, first, last), phone (tap to call), adults / children / infants, language.
3. **Vehicle and extras:** vehicle name, unit type and count ("2 vehicles" or "4 passengers"), optional extras with quantities (child seats prominent).
4. **Price:** transfer, extras, credits, total, currency.
5. **Notes:** list from HolidayTaxis (author, time, text) and local notes. Add local note field.
6. **History:** sync changes, acknowledgements, reconfirmations, queries, allocations, each with time, user and result.
7. **Dates:** booked, last modified, cancelled (UK time).

## 6. Assign driver (dialog / drawer)

Opened from Booking detail or Day sheet, per journey.

- Searchable driver picker (name, phone) and vehicle picker (make, model, plate, seats). "Add new driver" and "Add new vehicle" links open the forms inline.
- For multi-vehicle bookings (`unitcount > 1`), one row per vehicle.
- Preview of exactly what will be sent to HolidayTaxis: driver name, phone, preferred contact, contact methods, vehicle make, model, colour, plate, description.
- Buttons: "Save and send to HolidayTaxis", "Save without sending" (for drafts), "Cancel".
- Changing an assigned driver shows that the old allocation will be removed first.
- Result shown as a toast; failures stay in the dialog with the reason.
- Built (task 06): a header "Assign driver" button (journey menu for return transfers), a "Change" / "Assign driver" button on each journey card and "Remove driver" in the More menu. The window lists every call in order (DELETE before PUT) with the driver and vehicle fields and the raw body. "Save without sending" is disabled when the change touches a driver HolidayTaxis already has. Choosing a driver pre-selects the vehicle they used last.

## 7. Day sheet `/day`

Purpose: plan and print a day.

- Date picker with Previous / Today / Tomorrow / Next.
- Jobs sorted by pickup time. Each line: time, type icon, route, pax, extras (child seat icon), vehicle type, driver (inline picker), status.
- Filter: unassigned only.
- Summary: total jobs, unassigned, by vehicle type.
- "Print" produces a clean black-and-white layout (print stylesheet), one line per job with flight numbers and phone numbers.
- Mobile: grouped by hour, cards, inline assign opens the drawer.
- Built (task 06): `/day?date=YYYY-MM-DD&unassigned=1`. Desktop rows have an inline driver picker; picking opens the assign window pre-filled, so nothing is sent without seeing it. Multi-vehicle jobs open the window directly. A job counts as unassigned (filter and "Need a driver" count) until every vehicle has a driver; partly staffed jobs show "1 of 3 drivers". All extras show on screen, child seats highlighted. From `md` to `xl` the vehicle type sits under the passenger count ("Pax and vehicle"); from `xl` it has its own column. Print is A4 landscape with passenger and driver phone numbers; only pending and accepted bookings are jobs (cancellations are left out).

## 8. Drivers `/drivers` and Vehicles `/vehicles`

- List with search and active/inactive filter. Mobile cards, desktop table.
- Driver form: name, phone (validated E.164, country default +44), preferred contact method, other contact methods (checkboxes), licence number, active.
- Vehicle form: make, model, colour (English), registration, seats, description, active.
- Deactivate instead of delete when the record has allocations. Delete only unused records, with confirmation.
- Seed with demo data for development.

## 9. Sync log `/sync`

- Table of runs: started, duration, window, pages, bookings seen, changed, result. Failed runs highlighted.
- Run detail: errors and warnings returned by HolidayTaxis, list of refs changed.
- "Run sync now" button (also in the top bar).
- Second tab: API calls (method, path, status, duration, error category). No personal data shown here.
- Built (task 07): `/sync` (runs, 50 per page, newest first, `?page=`), `/sync?tab=calls` (API calls, "Show errors only" = `&errors=1`: no answer, HTTP 400+ or an error category), `/sync/[id]` (summary, errors with ref links, warnings, refs changed, not-found page). Cards below `md`, table from `md`; failed runs and calls have a red tint; the window column appears from `xl`. Reconciliation windows are shown as UK local travel times, the others as UK time of the UTC instants. Errors make the card text red; warnings alone stay muted.

## 10. Settings `/settings`

- Profile: name, email, change password.
- Security: set up 2FA (QR code, verify code, recovery codes), active session info.
- Appearance: theme Light / Dark.
- Integration (read-only): environment (Staging / Production), API version, last successful sync, server outbound IP (helps with whitelisting).
- Alerts: email address for alerts (default info@excelsiorcarslondon.co.uk).
- Built (task 07): two columns from `lg`, one below. Profile (changing the email needs the current password); password change (current + new + repeat, then every session ends and the browser goes to `/login`); appearance (Light / Dark, stored in the browser; changed 2026-12-09 from Light / Dark / System, and switching uses the same circular reveal as the top bar); two-factor setup in a Dialog (Drawer below `lg`): QR code plus the key as text, first code turns it on, the 10 recovery codes are shown once with a copy button; "New recovery codes" and "Turn off" (password + code) accept an app code or a recovery code; session facts and "Sign out on every device"; alert address with "Send a test email"; integration facts (environment, API version, last successful sync, outbound IP from api.ipify.org cached 6 h, and whether the job secret, SMTP and Sentry are set; never their values). Every security change emails the alert address.

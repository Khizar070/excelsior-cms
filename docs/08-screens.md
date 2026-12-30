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

Phones (below 768 px): bottom tabs Dashboard, Pending, Day sheet, Bookings, with the pending count on Pending; the rest live in the menu sheet. Tablets (768–1023 px): a fixed, collapsed icon sidebar (44 px buttons, tooltips, pending count on the Pending icon) and no bottom tabs, except on booking detail, which keeps the bottom tabs up to `lg` under its action bar. Desktop (from 1024 px): full sidebar with a larger logo and a small "Booking portal" label under it, collapsible to icons.

Top bar on every page from 768 px: sync status chip ("Synced 12 min ago", amber after 90 min, red after 3 h or on failure), "Sync now" button, theme toggle, account menu (Settings, Log out). On phones: menu button, page title (no pending badge: the bottom tabs show it), the sync status dot and the theme toggle. The dot is a button that opens a small bottom sheet with the status, last successful sync (UK time), last run result, "Sync now" and a link to the Sync log. The theme toggle is one icon button (moon in Light, sun in Dark) that switches straight to the other theme with a circular reveal from the click point; on mobile it sits next to the sync status dot.

---

## 1. Login `/login`

- Email, password, "Sign in". Then a 6-digit 2FA step (`input-otp`) once 2FA is set up.
- Error messages do not reveal whether the email exists.
- Brand logo on top, works in both themes (use the white logo on purple in dark, purple version in light; if only the white logo exists, place it on a `#60198A` block in light theme).
- Mobile: single column, full width. Desktop: centred card, max 400 px.
- Top bar (56 px, plus the safe-area inset) with the theme switch on the right (44 x 44 px), in the page flow above the logo card, so the switch never overlaps it (it used to be absolutely positioned and covered the card's corner on phones). Checked at 320, 360, 390 and 768 px in both themes: at least 14 px clear above the card, no horizontal scroll.
- Password field: show/hide toggle inside the field on the right (`PasswordInput`, `src/components/password-input.tsx`): eye / eye-off icon, `aria-label` "Show password" / "Hide password" with `aria-pressed`, `type="button"` (never submits), reachable with Tab and works with Space and Enter. A click keeps focus and the caret in the field; the caret and selection are restored after the type changes. 44 x 44 px, 36 px from `lg`. `autocomplete="current-password"` is kept. The 2FA step has no password field (the code only).

## 2. Dashboard `/`

Purpose: what needs attention right now.

Blocks, in this order on mobile (one column) and a grid on desktop:
1. **Needs action:** counts for New, Amended, Cancelled awaiting acceptance; tap goes to Pending with that filter. Only a tile with a pending booking travelling within 24 h gets the red border; the others keep the normal border. Phones show a short "2 urgent" line under the number; from `md` the full hint. Bookings whose pickup has already passed are not counted as "within 24 h" and do not raise the red banner.
2. **Today:** number of jobs, how many without a driver, and the jobs. Desktop table rows: arrival/departure icon and time, compact route with gateway codes where the place is a gateway ("LHR → Demo Kensington Gardens Hotel", full names in the tooltip) and the flight on a small second line, "7 pax", vehicle (from `xl`), driver, status.
3. **Tomorrow:** same as Today.
4. **Open queries:** bookings with `hasopenquery = Y`.
5. **Sync health:** last run time and result, bookings changed, link to Sync log.

## 3. Pending `/pending`

Purpose: accept new bookings, amendments and cancellations.

- Tabs: New (PCON), Amended (PAMM), Cancelled (PCAN). Count on each tab.
- Sorted by pickup time, soonest first, so bookings whose first pickup has already passed come first. Those get a red "Pickup passed" badge and are kept out of the "Within 24 h" flag and count; a pickup still ahead and within 24 h gets "Within 24 h".
- Each row/card: status badge, pickup date and time, booking type, route, passengers ("7 pax", breakdown in the tooltip), vehicle, lead passenger name, ref.
- Cards below `lg` (two columns on tablets) with equal-width Accept and Open booking buttons; table from `lg`.
- **Amended:** shows a "What changed" list from our stored previous version (field, old value, new value), e.g. pickup time 14:35 to 16:10, passengers 2 to 3.
- **Cancelled with a driver assigned:** warning that accepting will also remove the driver from HolidayTaxis.
- Actions: "Accept" per booking (confirmation dialog shows the exact status that will be sent), "Open booking". Bulk select and "Accept selected" on desktop only, sent one booking at a time with progress.
- After accepting: toast, row leaves the list, event written to history.

## 4. Bookings `/bookings`

Purpose: find any booking.

- Search box (placeholder "Search bookings"; it matches ref, booking reference, order ref, passenger name, flight number).
- Filters: date range (pickup), status, booking type, gateway (airport/port/station), driver assigned yes/no, open query. The dates use the shadcn Calendar in a Popover (UK format "8 Dec 2026", weeks from Monday, "Clear date"), not the browser's date input.
- Desktop table columns: Pickup, Status, Type, Route, Pax, Vehicle, Passenger, Driver, Ref. Sortable by pickup. Pagination 50 per page.
- Below `lg`: cards (two columns on tablets). Pax shows as "7 pax" with the breakdown in the tooltip; vehicle size ranges ("1–3") never break across lines.
- Row tap opens the booking.

## 5. Booking detail `/bookings/[ref]`

Purpose: everything about one booking and every action on it.

Header: ref (mono, copy), booking reference, status badge, booking type, open query badge. Primary actions (desktop header, mobile sticky bottom bar): Accept (only when pending), Assign driver, More menu (Reconfirm pickup, Raise query, Remove driver).

Sections (cards, single column on mobile, two columns from `lg`; on desktop the right column (Notes, History, Dates) is sticky under the top bar and scrolls on its own if taller than the screen). Definition lists stack the label above a full-width value below `sm`:
1. **Journeys:** one card per journey. Return transfers show two: Arrival and Departure.
   - Arrival: arrival time, gateway (name and code), flight number with origin, then drop-off accommodation and address.
   - Departure: pickup time (highlight if a new pickup address/time exists), pickup accommodation and address, then gateway, flight number and departure time with destination.
   - Tailormade: pickup time, full pickup address, drop-off address, additional info.
   - Each journey shows its driver allocation and an "Assign driver" button.
2. **Passengers:** lead passenger (title, first, last), phone formatted like driver phones ("+44 7700 900204", tap to call, aligned with its label), passengers with plurals and zero groups hidden ("3 adults", "4 adults, 2 children, 1 infant") plus the total, language.
3. **Vehicle and extras:** vehicle name, unit type and count ("2 vehicles" or "4 passengers"), optional extras grouped per journey ("Arrival: 1 child seat, 1 infant seat · Departure: 1 child seat"), and a short seat warning with the total ("3 child seats needed"). Each journey card still lists its own extras in full (with the weight ranges).
4. **Price:** transfer, extras, credits, total, currency.
5. **Notes:** list from HolidayTaxis (author, time, text) and local notes. Add local note field.
6. **History:** sync changes, acknowledgements, reconfirmations, queries, allocations, each with time, user and result.
7. **Dates:** booked, last modified, cancelled (UK time).

## 6. Assign driver (dialog / drawer)

Opened from Booking detail or Day sheet, per journey.

- Searchable driver picker (name, phone) and vehicle picker (make, model, plate, seats). "Add new driver" and "Add new vehicle" links open the forms inline.
- For multi-vehicle bookings (`unittype` vehicle, `unitcount > 1`), one row per vehicle with no upper limit: 13 units give 13 rows, `arr-1` to `arr-13` (or `dep-1` to `dep-13`).
- Preview of exactly what will be sent to HolidayTaxis: driver name, phone, preferred contact, contact methods, vehicle make, model, colour, plate, description.
- Buttons: "Save and send to HolidayTaxis", "Save without sending" (for drafts), "Cancel".
- Changing an assigned driver shows that the old allocation will be removed first.
- Result shown as a toast; failures stay in the dialog with the reason.
- Built (task 06): a header "Assign driver" button (journey menu for return transfers), a "Change" / "Assign driver" button on each journey card and "Remove driver" in the More menu. The window lists every call in order (DELETE before PUT) with the driver and vehicle fields and the raw body. "Save without sending" is disabled when the change touches a driver HolidayTaxis already has. Choosing a driver pre-selects the vehicle they used last, if it suits the booking.
- A last vehicle that does not suit the booking is not pre-filled; the row shows a warning with the plate and the reason, until a vehicle is chosen (`src/modules/dispatch/vehicle-fit.ts`). It does not suit when it has fewer seats than the passengers per vehicle (all passengers divided by `unitcount`, rounded up; all passengers when `unittype` is passenger), or when its type (car, minibus, coach) differs from the type in the booked vehicle name. Fleet vehicles have no type field: the type comes from the words in description, make and model, otherwise from the seats (up to 4 car, 8 to 16 minibus, 17 or more coach; 5 to 7 counts as either car or minibus). Standard / Executive is not compared, and unknown seats or types do not block. Staff can still pick any vehicle by hand; the picker marks those with too few seats.

## 7. Day sheet `/day`

Purpose: plan a day. (No print view: removed 2026-12-09.)

- From `md`: Previous / Today / Tomorrow / Next and a date field (shadcn Calendar in a Popover, "8 Dec 2026", weeks from Monday); summary tiles (jobs, need a driver, by vehicle type); "Unassigned only" filter.
- Phones: a one-line date strip "‹ Tue 8 Dec · Today ›" (tap the date for the calendar; a "Today" button when on another day), then compact chips: "6 jobs" and "3 need a driver" (the chip toggles the unassigned-only filter), and "By vehicle type" collapsed. The first job is visible without scrolling at 390 x 844.
- Jobs sorted by pickup time and grouped under Morning (before 12:00), Afternoon (12:00–17:59) and Evening (from 18:00) headings. Each line: time, type icon, route, pax ("7 pax"), extras (child seat icon), vehicle type, driver (inline picker), status. Jobs that still need a driver have an amber left marker.
- Cards below `lg` (two columns on tablets), inline assign opens the drawer; table from `lg`.
- Built (task 06): `/day?date=YYYY-MM-DD&unassigned=1`. Desktop rows have an inline driver picker; picking opens the assign window pre-filled, so nothing is sent without seeing it. Multi-vehicle jobs open the window directly. A job counts as unassigned (filter and "Need a driver" count) until every vehicle has a driver; partly staffed jobs show "1 of 3 drivers". All extras show on screen, child seats highlighted. Up to `xl` the vehicle type sits under the passenger count ("Pax and vehicle"); from `xl` it has its own column. Only pending and accepted bookings are jobs (cancellations are left out).

## 8. Drivers `/drivers` and Vehicles `/vehicles`

- List with search and a status filter: drivers default to "All drivers", vehicles to "Active" (the default is left out of the URL). Mobile cards, desktop table.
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
- Built (task 07): two columns from `lg`, one below. Profile (changing the email needs the current password); password change (current + new + repeat, then every session ends and the browser goes to `/login`); appearance (Light / Dark, stored in the browser; changed 2026-12-09 from Light / Dark / System, and switching uses the same circular reveal as the top bar); every password field (current, new, repeat, and the one for changing the email) has the same show/hide toggle as the login page, keeping `autocomplete="current-password"` / `"new-password"`; two-factor setup in a Dialog (Drawer below `lg`): QR code plus the key as text, first code turns it on, the 10 recovery codes are shown once with a copy button; "New recovery codes" and "Turn off" (password with the show/hide toggle + code) accept an app code or a recovery code; session facts and "Sign out on every device"; alert address with "Send a test email"; integration facts (environment, API version, last successful sync, outbound IP from api.ipify.org cached 6 h, and whether the job secret, SMTP and Sentry are set; never their values). Every security change emails the alert address.

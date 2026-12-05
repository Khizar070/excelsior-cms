# Task 05: Bookings list and Booking detail

Read CLAUDE.md, docs/PROGRESS.md, docs/02-holidaytaxis-api.md (pickup rules and queries), docs/07-design-system.md and docs/08-screens.md (sections 4 and 5) first.

Build:
1. Bookings `/bookings`: search (ref, booking reference, order ref, passenger name, flight), filters (date range, status, type, gateway, driver assigned, open query) in a toolbar on desktop and a Sheet on mobile, TanStack Table on desktop, cards on mobile, pagination 50.
2. Booking detail `/bookings/[ref]`: header with ref (mono, copy), status, type, open query badge; journeys (two for a return transfer), passengers, vehicle and extras, price, notes (HolidayTaxis + local, add local note), history, dates. Sticky action bar on mobile.
3. Actions: Accept (when pending), Reconfirm pickup (time and address, sending newpickupaccom, newpickupaddress1-3 and departure.pickupdate together as the API requires), Raise query (one type per request, notecontent required for wrongresort and ratediscrepancy, no-show blocked before pickup time). Each with a confirmation that shows what will be sent, result in booking_events.
4. Refresh notes from GET /bookings/notes/{ref} on open.

Test every action against the mock. Check 360 px and 1440 px in both themes.
Before finishing: lint, type-check, update docs/PROGRESS.md, commit and push.

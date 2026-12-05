# Task 04: Dashboard and Pending queue

Read CLAUDE.md, docs/PROGRESS.md, docs/07-design-system.md and docs/08-screens.md (sections 2 and 3) first. The dashboard layout should follow the approved prototype: needs-action tiles, 24-hour alert, today's jobs table (cards on mobile), tomorrow, open queries, sync health.

Build:
1. Dashboard `/` with real data from the database, skeleton loading, empty and error states, auto-refresh every 60 seconds.
2. Pending `/pending` with tabs New / Amended / Cancelled and counts, sorted by pickup time, 24-hour flag.
3. Amended rows show "What changed" from booking_versions using the diff module.
4. Accept action: confirmation dialog (Drawer on mobile) showing the exact status that will be sent (PCON to ACON, PAMM to AAMM, PCAN to ACAN), sent with PUT one booking at a time through the connector, result written to booking_events, toast on success, clear error on failure. Never auto-accept.
5. Cancelled with a driver assigned: warn that accepting also removes the driver, and send the de-allocation after ACAN succeeds.
6. Desktop bulk select with "Accept selected", processed one by one with progress.

Test the accept flow against the Prism mock. Check 360 px and 1440 px in both themes.
Before finishing: lint, type-check, update docs/PROGRESS.md, commit and push.

# Task 06: Drivers, vehicles, assign driver and day sheet

Read CLAUDE.md, docs/PROGRESS.md, docs/02-holidaytaxis-api.md (driver events), docs/07-design-system.md and docs/08-screens.md (sections 6, 7 and 8) first.

Build:
1. Drivers `/drivers` and Vehicles `/vehicles`: list with search and active filter, create/edit forms with Zod validation (E.164 phone with +44 default, contact methods, licence; make, model, colour in English, plate, seats, description). Deactivate when allocations exist, delete only unused records.
2. Assign driver dialog (Drawer on mobile), per journey: searchable driver and vehicle pickers, one row per vehicle when unitcount > 1, preview of exactly what goes to HolidayTaxis, "Save and send" / "Save without sending". vehicleIdentifier per journey and vehicle (for example arr-1, dep-1), stored in allocations. Changing a driver sends DELETE for the old identifier first, then PUT with the full record. Handle 200, 202 and 400 responses with clear messages.
3. Day sheet `/day`: date picker with previous/today/tomorrow/next, jobs by pickup time with inline driver assign, unassigned filter, summary counts, print stylesheet (black and white, one line per job with flight and phone).

Test with the reserved TEST refs on the mock. Check 360 px and 1440 px in both themes.
Before finishing: lint, type-check, update docs/PROGRESS.md, commit and push.

# Excelsior Cars London booking portal

Next.js (App Router, TypeScript strict) portal that syncs HolidayTaxis bookings via the Supplier Connect API (version 2026-A). Docs index: `docs/00-README.md`. Read the doc files relevant to the task before writing code.

## Stack
Next.js, TypeScript, Tailwind CSS, shadcn/ui, lucide-react, next-themes, Prisma + MySQL, Auth.js, Zod, react-hook-form, TanStack Table, openapi-typescript + openapi-fetch, Nodemailer, Sentry. Mock HolidayTaxis API with Prism.

## Commands
- `npm run dev` start locally
- `npm run mock` start the Prism mock of HolidayTaxis
- `npm run gen:api` regenerate `src/connectors/holidaytaxis/schema.d.ts` from `docs/openapi/holidaytaxis-2026-A.yaml`
- `npx prisma migrate dev` apply schema changes locally
- `npm run db:seed` load demo partner, drivers, vehicles and bookings (re-runnable; refuses when NODE_ENV=production)
- `npm run db:seed-demo` load the same demo data on any server for a client walkthrough (DEMO- refs, dates from today; never touches users). In production needs `-- --confirm-demo`; always refuses when HTX_API_KEY is anything but empty or "pending"
- `npm run db:wipe-demo` delete all DEMO- bookings and the demo drivers and vehicles with their assignments, history and API call rows; lists them and asks you to type DELETE
- `npm run db:seed-admin` create or reset the admin from ADMIN_EMAIL (optional ADMIN_NAME); asks for the password with hidden input unless ADMIN_PASSWORD is set
- `npm run job -- <sync|initial-load|reconcile|retention|alerts>` run a background job from the shell (same lock and sync_runs record as `/api/jobs/*`)
- `npm run job:initial-load` initial load from HTX_CONTRACT_START, from the shell (use on Hostinger instead of the HTTP route)
- `npm test` run tests (Vitest)
- `npm run lint` / `npm run typecheck` / `npm run build` lint, type-check (runs `next typegen` first), production build (runs `prisma generate` and `prisma migrate deploy` first, so it migrates the database in DATABASE_URL)
- `npm start` production server on `PORT` (default 3000)
(Keep this list in sync with package.json.)

## Rules
- Never read, print or edit `.env` or `.env.*`. Add new variables to `.env.example` only, with empty values.
- Never hard-code secrets, API keys, passwords or real customer data. Never log passenger names, phones or addresses; log booking refs only.
- HolidayTaxis field names, request bodies and status rules come from the OpenAPI spec and `docs/02-holidaytaxis-api.md`. Do not guess fields.
- Every request to HolidayTaxis sends `API_KEY`, `VERSION: 2026-A` and `Accept: application/json` (plus `Content-Type: application/json` on PUT/POST/DELETE; DELETE has no body, and staging answered 415 without the header although the spec does not list it).
- Travel times from HolidayTaxis are UK local time: store and show them as received, never convert to UTC. System dates (booked, modified, cancelled, lastaction, notes) are UTC; display in Europe/London.
- Normalise `""` to `null` when ingesting HolidayTaxis data. `bookings` and `notes` come as `booking_0`, `note_0` objects: convert to arrays in the connector.
- Code outside `src/app/` must not import from `src/app/`. Partner-specific code stays in `src/connectors/<partner>/`.
- Status acknowledgement is always a manual admin action. Never auto-accept.

## UI rules (details in docs/07-design-system.md and docs/08-screens.md)
- Mobile first: build at 360 px, then add `md:`/`lg:` layouts. No horizontal page scroll.
- Use shadcn/ui components and theme tokens; no hard-coded colours in components.
- Font Space Grotesk (UI) and Space Mono (refs, flight numbers, plates) via next/font/google.
- Brand purple `#60198A`, white `#FFFFFF`. Two themes only, Light and Dark (no System option): a single icon button in the top bar switches between them with a circular reveal from the click point (View Transitions API; instant under reduced motion). Details in docs/07-design-system.md.
- Tables become cards below `md`. Dialogs become drawers below `lg`.
- Every screen has loading (skeleton), empty and error states.

## Before finishing a task
- Type-check and lint pass.
- Check the screen at 360 px and 1440 px in both themes if UI changed.
- Update the relevant doc in `docs/` if behaviour or decisions changed.
- Add an entry to `docs/CHANGELOG.md` for every change, fix or decision (date, what changed, bugs fixed, decisions with the reason).

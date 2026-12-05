# Build plan, open questions and phase 2

## Build order (matches the plan sent to HolidayTaxis)

| Dates | Work |
|---|---|
| 4 to 8 Dec | Repo, Prisma schema, generated client, mapper with fixtures from the spec examples, sync job, pending queue, booking screens, drivers/vehicles |
| 9 to 10 Dec | Staging credentials, auth, initial load, check timezone of search params |
| 11 to 14 Dec | Acknowledge, reconfirm, queries, allocations on staging; reserved TEST refs |
| 15 to 17 Dec | End-to-end testing, every booking type, errors, rate limits |
| 18 Dec | Production keys, initial load, monitor first runs |

Use the JSON examples in the spec as test fixtures for the mapper before staging access arrives.

## Open questions

For HolidayTaxis:
1. Is access restricted by IP? How do we register ours?
2. Are search `dateFrom`/`dateTo` interpreted as UTC or local time for last-action search?
3. Return transfers have one ref with two journeys. How should driver events identify the arrival leg versus the departure leg?
4. Expected time to acknowledge PCON/PAMM/PCAN? Does API acknowledgement replace whatever we do today?
5. Can they create test bookings on staging for us (one of each type)?
6. Contract start date for the initial load. Is tailormade enabled for us?

For the client:
1. How are HolidayTaxis bookings handled today (email, extranet), and roughly how many per day?
2. How many drivers and vehicles, and do drivers have WhatsApp?
3. Who will use the portal and with what roles?
4. Hostinger plan details: Node.js web hosting or VPS?

## Phase 2 (not in v1, keep the doors open)

| Item | Plan |
|---|---|
| Hosting | VPS with a fixed IP, PM2 or Docker, Nginx, Redis |
| Repo | Convert to a Turborepo monorepo: `apps/web`, `apps/driver`, `packages/core`, `packages/connectors` |
| Driver app | React Native (Expo): login, job list, push notifications, status buttons. Distribute with APK and TestFlight, not the public stores |
| Live tracking | Background location only from 30 min before pickup to drop-off, every 10 to 15 s, `POST /api/v1/locations` -> queue (BullMQ) -> HolidayTaxis location endpoint. Drop points older than 10 s |
| Dispatcher map | Live map in the portal using Server-Sent Events |
| Before starting | Email spm@holidaytaxis.com; written consent from drivers and a privacy notice (UK GDPR) |
| Other partners | New connector per partner behind the `PartnerConnector` interface |
| Estimate | 40 to 60 hours on top of v1 |

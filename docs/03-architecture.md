# Architecture and stack

## Recommended stack

Built as a modular monolith. One codebase, clear module boundaries, so the HolidayTaxis connector is one adapter among future ones (Mozio, Karhoo, Booking.com transfers, direct website bookings) and the background worker can move to its own process without code changes.

| Layer | Choice | Why |
|---|---|---|
| Language | TypeScript, strict | One language front and back; types generated from the OpenAPI spec |
| Web app | Next.js (App Router) | Portal UI and API routes in one project; AI coding tools handle it well |
| UI | Tailwind CSS + shadcn/ui, TanStack Table | Fast, consistent admin screens with filtering and sorting |
| Database | MySQL 8 now (Hostinger), via Prisma | Already available. Prisma keeps a later move to PostgreSQL to a config change |
| API client | `openapi-typescript` + `openapi-fetch` | Types straight from `holidaytaxis-2026-A.yaml`, no hand-written field names |
| Validation | Zod at the connector boundary | The API mixes `""` and null; validate and normalise on the way in |
| Rate limiting | `bottleneck` (or a small token bucket) | Stay under 400 GET/min with retry and backoff on 429 |
| Auth | Auth.js (credentials) with roles admin / operator | Simple, self-hosted |
| Jobs v1 | Cron hits `POST /api/jobs/sync` with a secret header; a DB lock row prevents overlapping runs | Works on shared hosting |
| Jobs later | BullMQ + Redis worker process | When volume, other partners or live tracking arrive |
| Email alerts | SMTP (Hostinger mailbox) via Nodemailer | Sync failures and pending-queue reminders |
| Errors | Sentry free tier | Visibility into production errors |
| Hosting | See below | |

### Hosting decision

| | Hostinger Node.js web hosting | Hostinger VPS (recommended) |
|---|---|---|
| Fixed outbound IP for HolidayTaxis whitelist | Shared IP, may change | Dedicated IP |
| Background worker | Cron only | Cron, PM2 or Docker worker |
| Redis / queues | No | Yes |
| Live tracking later | Not practical | Fine |
| Effort | Lowest | Slightly more setup |

If HolidayTaxis confirms IP whitelisting, the VPS stops being optional. Code is the same either way.

### Folder layout (single Next.js app, monorepo-ready)

```
src/
  app/                     Next.js routes (portal pages, /api/jobs/*, /api/v1/*)
  modules/
    bookings/              partner-agnostic booking domain (types, services, repo)
    dispatch/              drivers, vehicles, allocations
    audit/                 sync runs, api log, history
  connectors/
    types.ts               PartnerConnector interface
    holidaytaxis/
      client.ts            openapi-fetch client, headers, rate limiter, retries
      schema.d.ts          generated from docs/openapi/holidaytaxis-2026-A.yaml
      mapper.ts            HTX payload -> internal Booking/Journey
      sync.ts              last-action sync, initial load
      actions.ts           acknowledge, reconfirm, query, allocate, deallocate
  lib/                     db (prisma), auth, mail, time helpers
prisma/schema.prisma
docs/openapi/*.yaml
```

Rules that keep a later move to a monorepo (web + driver app) cheap: nothing in `modules/` or `connectors/` imports from `app/`; all config comes from env vars; API routes used by a future app live under `/api/v1/`.

```ts
// connectors/types.ts
export interface PartnerConnector {
  code: string;                                     // "holidaytaxis"
  fetchChangedSince(since: Date): AsyncIterable<PartnerBookingSummary>;
  fetchBooking(ref: string): Promise<NormalizedBooking>;
  acknowledge(ref: string, status: PendingStatus): Promise<ActionResult>;
  sendAllocation(ref: string, vehicleId: string, a: Allocation): Promise<ActionResult>;
  removeAllocation(ref: string, vehicleId?: string): Promise<ActionResult>;
}
```

## Environment variables

Commit this as `.env.example` with empty values. Real values only in hPanel (production) or a local `.env` (mock/staging).

```
# App
APP_URL=https://bms.excelsiorcarslondon.co.uk
AUTH_SECRET=                     # long random string
JOB_SECRET=                      # long random string for /api/jobs/*
DATABASE_URL=mysql://user:pass@localhost:3306/dbname

# HolidayTaxis
HTX_BASE_URL=https://suppliers.htxstaging.com   # production: https://suppliers.holidaytaxis.com
HTX_API_KEY=
HTX_VERSION=2026-A
HTX_USE_MOCK=false               # true = point at the local Prism mock
HTX_CONTRACT_START=              # YYYY-MM-DD, for the initial load
SYNC_OVERLAP_HOURS=2

# Email
SMTP_HOST=
SMTP_PORT=465
SMTP_USER=
SMTP_PASS=
ALERT_EMAIL_FROM=noreply@excelsiorcarslondon.co.uk
ALERT_EMAIL_TO=info@excelsiorcarslondon.co.uk

# First admin (used once by npm run db:seed-admin, then removed)
ADMIN_EMAIL=
ADMIN_PASSWORD=
ADMIN_NAME=

# Monitoring and data
SENTRY_DSN=
DATA_RETENTION_MONTHS=12
TZ_DISPLAY=Europe/London
```

## Setup notes (6 Dec 2026)

- Versions at setup: Next.js 16.5, React 19.3, Tailwind 4.3, shadcn/ui (Radix base, Nova preset), Prisma 7.10, Zod 4, Auth.js v5 beta.
- Prisma 7: `DATABASE_URL` is read by `prisma.config.ts` (CLI) and by `src/lib/db.ts` (runtime). The client is generated into `src/generated/prisma` (git-ignored, regenerated on `npm install`) and connects through `@prisma/adapter-mariadb`, which works with MySQL 8 and MariaDB (production: MariaDB 12). `src/lib/db.ts` pins the connection collation to `utf8mb4_unicode_ci` (the collation of every text column) and turns Prisma's relation joins off, so local MySQL and production MariaDB run the same SQL (DEPLOY.md section 9).
- `src/components/` holds shared UI (`ui/` is shadcn). Like `modules/` and `connectors/`, it must not import from `app/`; ESLint enforces this.
- HolidayTaxis client (`connectors/holidaytaxis/client.ts`): sets `API_KEY`, `VERSION`, `Accept` (and `Content-Type` on PUT/POST/DELETE) in one middleware. Its types strip the spec's header parameters from every operation, so callers only pass path/query/body. Requests are throttled to ~4/s; GETs retry on 429/5xx with backoff (honouring `Retry-After`); writes are never retried automatically.
- `HTX_USE_MOCK=true` points the client at the Prism mock on `http://127.0.0.1:4010` (`npm run mock`).
- The spec's own example dates have no timezone and fail strict `date-time` validation (Prism reports this). Parse them as naive `YYYY-MM-DDTHH:MM[:SS]` strings, never with a strict ISO/RFC 3339 validator.

## Auth and app shell (task 03, 6 Dec 2026)

- `src/auth.config.ts`: edge-safe Auth.js config (JWT session, callbacks) shared by the proxy. `src/auth.ts`: full config with the Credentials provider. `src/app/api/auth/[...nextauth]/route.ts` exposes the handlers.
- `src/lib/auth/`: `password.ts` (argon2id), `throttle.ts` (login_attempts), `two-factor.ts` (TOTP + recovery codes), `secret-box.ts` (AES-GCM for the TOTP secret), `authorize.ts` (login flow), `session.ts` (`getCurrentUser`, `requireUser` for pages, `getActionUser` for Server Actions; all re-check the DB, so do not rely on the proxy alone). Every Server Action starts with `const user = await getActionUser(); if (!user) return UNAUTHORISED;` (`unauthorised.ts`) and never redirects; its client caller wraps it with `withSession()` (`with-session.ts`), which loads `/login` with a full page load.
- `src/proxy.ts`: deny-by-default route protection (Next 16 renamed middleware to proxy).
- `src/lib/mail.ts`: Nodemailer alerts; `sendAlert` never throws and skips when SMTP is unset.
- App shell: route group `src/app/(app)/` with `layout.tsx` (sidebar, top bar, bottom tabs), `loading.tsx`, `error.tsx`. Shell components live in `src/components/shell/`, including their server actions (`actions.ts`: Sync now, sign out) because `components/` may not import from `app/`. Data that needs the session or DB (pending badge, sync chip, account menu) renders in `slots.tsx` behind `<Suspense>` so the static frame prerenders (Cache Components).
- The sidebar/Sheet breakpoint is `lg` (1024 px): `use-mobile.ts` and `components/ui/sidebar.tsx` were changed from shadcn's default `md`.
- `npm run typecheck` runs `next typegen` first so route types (`LayoutProps`, `PageProps`) exist without a build.

## Task 07 additions (8 Dec 2026)

- `src/modules/alerts/` (rules + email), `src/modules/bookings/retention.ts`, `src/modules/audit/sync-log.ts`, `src/lib/auth/account.ts` (Settings self-service), `src/lib/auth/password-rules.ts` (length rules that client forms can import without pulling in argon2), `src/lib/outbound-ip.ts`, `src/lib/sentry-scrub.ts`.
- `scripts/run-job.ts`: CLI for every job (`npm run job -- …`).
- `src/instrumentation.ts` / `src/instrumentation-client.ts`: Sentry, only when `SENTRY_DSN` is set. No new env variable: `NEXT_PUBLIC_SENTRY_DSN` is derived from `SENTRY_DSN` in `next.config.ts` at build time.
- New dependency: `qrcode` (2FA setup QR as an SVG data URL; CSP already allows `data:` images).

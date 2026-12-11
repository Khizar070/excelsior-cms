# Project docs: Excelsior Cars London booking portal

Web portal at `bms.excelsiorcarslondon.co.uk` that receives HolidayTaxis bookings through the Supplier Connect API, lets the admin accept them, plan jobs and assign drivers, and sends driver details back to HolidayTaxis.

Read only the files the current task needs.

| File | Read when |
|---|---|
| `01-scope-and-decisions.md` | Starting any task. Decisions already made and what is in or out of scope |
| `02-holidaytaxis-api.md` | Anything that calls HolidayTaxis, maps their data or handles their errors |
| `openapi/holidaytaxis-2026-A.yaml` | Generating types; checking exact field names and request bodies |
| `03-architecture.md` | Stack, folder layout, connector interface, environment variables |
| `04-data-model.md` | Prisma schema and migrations |
| `05-sync-and-jobs.md` | Sync, initial load, reconciliation, cron jobs, alerts |
| `06-security.md` | Auth, secrets, logging, retention, anything touching personal data. Always before go-live |
| `07-design-system.md` | Any UI work: colours, themes, typography, components, responsive rules |
| `08-screens.md` | Building or changing a specific screen |
| `09-testing.md` | Writing tests, mock server, staging checklist |
| `10-deployment.md` | Hostinger setup, cron, IP, VPS move |
| `DEPLOY.md` | Hostinger Node.js app step by step: build/start, env vars, first run, cron per job route |
| `11-plan-and-open-questions.md` | Schedule, unanswered questions, phase 2 |
| `PROGRESS.md` | What each task built and how it was verified |
| `CHANGELOG.md` | Every change, fix and decision, newest first. Add an entry for each change |
| `FINAL-REPORT.md` | v1 summary: what was built, testing, bugs, decisions, staging checks, go-live checklist |

Project rules for AI coding agents are in `/CLAUDE.md` at the repo root.

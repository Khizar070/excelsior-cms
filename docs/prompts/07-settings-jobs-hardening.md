# Task 07: Sync log, settings, jobs and go-live readiness

Read CLAUDE.md, docs/PROGRESS.md, docs/05-sync-and-jobs.md, docs/06-security.md, docs/08-screens.md (sections 9 and 10), docs/09-testing.md and docs/10-deployment.md first.

Build:
1. Sync log `/sync`: runs table, run detail with errors and warnings, Run sync now, second tab with API calls (no personal data).
2. Settings `/settings`: profile, change password, 2FA setup (QR, verify, recovery codes), theme, read-only integration info (environment, API version, last sync, server outbound IP), alert email.
3. Jobs: `/api/jobs/reconcile` (arrivals and departures for the next 72 hours), `/api/jobs/retention` (anonymise passenger data older than DATA_RETENTION_MONTHS, delete old booking_versions), and alerts to the alert email for sync failure, no successful sync in 3 hours, repeated 401s, and pending bookings travelling within 24 hours.
4. Sentry wiring with PII scrubbing (disabled when SENTRY_DSN is empty).
5. Hardening: run the full test suite, lint and type-check; fix anything failing. Walk through the pre-go-live checklist in 06-security.md and report each item as done or not done. Run gitleaks if available.
6. Production build: confirm `npm run build` and `npm start` work, and write a short deployment checklist in docs/10-deployment.md for Hostinger (build command, start command, env vars, cron commands).

Finish with a summary of what is ready, what needs HolidayTaxis staging keys to test, and any open risks.
Before finishing: update docs/PROGRESS.md, commit and push.

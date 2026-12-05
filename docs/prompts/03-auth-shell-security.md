# Task 03: Login, 2FA, app shell and security basics

Read CLAUDE.md, docs/PROGRESS.md, docs/06-security.md, docs/07-design-system.md and docs/08-screens.md (Navigation and Login) first.

Build:
1. Auth.js with credentials: one admin user, argon2id hashes, minimum 12 characters, login rate limit and lockout, generic error messages. Seed script that creates the admin from env vars ADMIN_EMAIL and ADMIN_PASSWORD (add them to .env.example only).
2. TOTP 2FA with input-otp: setup in Settings later, but the login flow must ask for the code once 2FA is enabled. Recovery codes hashed.
3. Middleware: every page and API route requires a session except /login and /api/jobs/*.
4. Security headers (CSP, HSTS, X-Frame-Options DENY, nosniff, Referrer-Policy, Permissions-Policy), robots.txt disallow all, noindex meta.
5. Email alert on every new admin login using Nodemailer and the SMTP env vars (skip quietly when SMTP is not set in development).
6. App shell exactly as in 07-design-system.md: desktop sidebar (collapsible), mobile top bar with Sheet menu and bottom tabs (Dashboard, Pending, Day sheet, Bookings), top bar with sync status chip, Sync now button, theme toggle (Light/Dark/System) and account menu. Pending badge count from the database. Logo from public/logo.png on a #60198A block.
7. Login page as described in 08-screens.md, mobile first.

Check at 360 px and 1440 px in both themes.
Before finishing: lint, type-check, update docs/PROGRESS.md, commit and push.

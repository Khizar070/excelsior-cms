# Deployment on Hostinger Business

1. Create the subdomain `cms.excelsiorcarslondon.co.uk` in hPanel and enable SSL.
2. Create the MySQL database and user in hPanel. Put the connection string in `DATABASE_URL`.
3. Create the Node.js app for the subdomain (connect the GitHub repo if hPanel offers it, otherwise upload the build). Node LTS. Build `npm ci && npx prisma migrate deploy && npm run build`, start `npm start`.
4. Add all environment variables from 03-architecture.md in the app settings.
5. Add an hourly cron job in hPanel:
   `curl -fsS -X POST -H "x-job-secret: <JOB_SECRET>" https://cms.excelsiorcarslondon.co.uk/api/jobs/sync`
   and a nightly one for `/api/jobs/retention` and a daily one for `/api/jobs/reconcile`.
6. Find the server's outbound IP with a one-off cron or SSH: `curl https://api.ipify.org`. Send it to HolidayTaxis if they whitelist.
7. If HolidayTaxis requires a fixed IP and the shared IP is not accepted, move to a Hostinger VPS (same code; steps: set up VPS, get the new IP whitelisted first, move the database with mysqldump, copy env vars, set cron, switch DNS).

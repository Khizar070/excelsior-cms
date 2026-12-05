# Scope and decisions

## Decisions (5 Dec 2026)

| Topic | Decision |
|---|---|
| Built with | Claude Code and Antigravity |
| Repo | GitHub, created at kickoff |
| Structure | Single Next.js app for now, with clean `src/modules` and `src/connectors` folders so it can become a monorepo later |
| Hosting | Hostinger Business web hosting (Node.js app + MySQL). Move to VPS if HolidayTaxis requires IP whitelisting |
| Portal URL | `cms.excelsiorcarslondon.co.uk` (new subdomain; main site is WordPress on the root domain) |
| Users | One admin user. Keep roles in the schema for later, no user management screen in v1 |
| Acknowledgement | Every booking reviewed and accepted manually. No auto-accept |
| Coverage | London plus other UK cities. Display travel times exactly as sent (UK local). Show UTC system times converted to Europe/London |
| Drivers and vehicles | Added from the portal (CRUD). Seed with demo data for testing |
| Alerts | Sync failure and stale-sync emails to info@excelsiorcarslondon.co.uk. Sending mailbox and SMTP details come from env vars |
| Partners | HolidayTaxis only. Keep the connector interface so others can be added later |
| Shuttle vs private | Build reconfirm/pickup confirmation for both until the client confirms which they run |
| Pending | API keys, IP whitelisting, supplier agreement status, sending mailbox (owner: Khizar) |

## What we are building

A web portal for Excelsior Cars London's operations team that:

1. Pulls HolidayTaxis bookings into our own database every hour.
2. Shows new bookings, amendments and cancellations in a pending queue so an operator can accept them (status acknowledgement through the API).
3. Lets operators plan jobs: see full booking details, group by date, assign a driver and vehicle.
4. Sends driver and vehicle details back to HolidayTaxis so the customer sees them.
5. Confirms or corrects pickup times and addresses (reconfirm).
6. Raises booking queries to HolidayTaxis when something is wrong (flight number, resort, rate, no-show, etc).
7. Keeps an audit trail: every sync run, every API call result, every status change, every amendment diff.

HolidayTaxis does not push anything to us. Every change is pulled by polling. There are no webhooks.

Out of scope for v1: live GPS tracking, driver mobile app, other booking partners. The architecture must allow all three later without a rewrite.

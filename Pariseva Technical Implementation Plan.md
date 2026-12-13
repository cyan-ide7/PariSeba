# Pariseva: Technical Implementation Plan

Dec 10, 2026 · @subham

Pariseva is built in 11 steps (0 to 10). Each step is finished, tested and locked before the next one starts, and later steps only add to earlier ones, so development never goes back. It uses the stack from the requirements document: React Native apps, a React admin portal, a Node.js backend and PostgreSQL, run locally first and then on your own server.

## 1. Working rules

- A step is done when every box in its checklist is ticked, all automated tests pass and the code is tagged in Git (for example step-3-done).
- A locked step is not reopened. Later steps add tables, endpoints and screens, but do not change what earlier steps do.
- All endpoints live under /v1. A breaking change means a new /v2, never an edit to /v1.
- Database migrations only add: new tables and new nullable columns. Nothing in use is renamed or dropped.
- The full test suite runs on every step, so a break in an earlier step shows up at once.
- Features on hold sit behind a simple feature flag, switched off, with a clear plug-in point (section 6).
- Contract first: write the endpoint list for a step before coding it, so backend, apps and admin can be built in parallel.
- Each step ends with a short demo on the local setup before it is locked.

## 2. Progress tracker

Update this table at the end of every step. Times are indicative for one developer working with AI tools.

| Step | Outcome you can demo | Time | Status |
| --- | --- | --- | --- |
| 0 | Empty but working project: all apps start, database connects, tests run | 1 week | Done (`step-0-done`) |
| 1 | People can sign up and log in, and admins can log in | 2 weeks | Done (`step-1-done`) |
| 2 | Admin sets up service areas and the catalog, customers can browse | 2 weeks | Implemented (verified in tests & live DB) |
| 3 | Providers upload documents, admin approves them | 2 weeks | Implemented (verified in tests) |
| 4 | A customer can place a booking | 2 weeks | Implemented (verified in tests) |
| 5 | Providers get the job and the first one to accept gets it | 2 weeks | Implemented (verified in tests) |
| 6 | A job runs from start to finish with live tracking | 3 weeks | Implemented (verified in tests) |
| 7 | Payment after service, invoices and provider earnings | 2 weeks | Implemented (verified in tests) |
| 8 | Ratings, provider tiers and support tickets | 2 weeks | Implemented (verified in tests) |
| 9 | Admin dashboard, reports and offers | 2 weeks | Implemented (verified in tests & live DB) |
| 10 | Security, backups, deploy to your server, pilot launch | 3 weeks | Infra, load test & runbooks ready (pending server deploy & pilot) |

## 3. Architecture

Three clients talk to one backend over REST, plus Socket.IO for live location. The backend is a single Node.js app split into modules. PostgreSQL holds all data, uploaded files sit in a folder on the server, and Firebase Cloud Messaging sends push notifications.

| Part | Technology |
| --- | --- |
| Customer App, Partner App | React Native with TypeScript, using Expo |
| Admin Portal | React with TypeScript and Vite |
| Backend | Node.js, TypeScript, Express, Prisma ORM |
| Database | PostgreSQL |
| Background jobs | pg-boss (a job queue that runs on PostgreSQL, so no Redis needed) |
| Live tracking | Socket.IO |
| Push | Firebase Cloud Messaging |
| Maps | OpenStreetMap with MapLibre |
| Local and server setup | Docker Compose |

Backend modules: auth, users and roles, areas, catalog, files, providers and KYC, bookings, dispatch, tracking, payments and ledger, ratings, tickets, notifications, admin and reports, settings.

One repository (monorepo):

```
pariseva/
  apps/api         Node.js backend
  apps/admin       React admin portal
  apps/customer    React Native customer app
  apps/partner     React Native provider app
  packages/shared  types, validation schemas, API client
  infra/           docker-compose files, proxy config, backup scripts
  docs/            requirements, API spec, runbooks
```

## 4. Standards used in every step

- TypeScript everywhere. ESLint and Prettier. Validation schemas in packages/shared are used by backend and apps.
- IDs are UUIDs. Times are stored in UTC. Money is stored as whole paise (integers), never decimals.
- Auth: short-lived access token (15 minutes) plus refresh token (30 days) with rotation. Roles are checked in middleware.
- Errors use one JSON format: code, message, details. Every request has a request ID in the logs.
- Logging: structured JSON logs (pino). Admin actions are written to an audit log.
- Tests: Vitest and Supertest for the API, Playwright for the admin portal, Maestro for a mobile smoke test per step.
- One command, npm run verify, runs lint, type checks and all tests. CI runs the same command on every push.
- Configuration comes from .env files. No secrets in Git.

## 5. The steps

### Step 0: Project setup

**Goal:** a working empty project that every later step builds on.

- Create the monorepo and the folders above, with npm workspaces.
- Docker Compose with PostgreSQL, Mailpit (local test inbox) and the API.
- API skeleton: Express, Prisma, health endpoint, error format, logging, config loader.
- Shared package with types, validation and a typed API client.
- Admin portal and both Expo apps open and call the health endpoint.
- Scripts for dev, test and verify, plus CI.

Done when:

- [x] docker compose up starts everything
- [x] all three front ends show the backend health as OK
- [x] npm run verify passes
- [x] README explains the setup

### Step 1: Accounts and login

**Goal:** customers, providers and admins can sign up and log in securely.

- OTP login by mobile number. In development the OTP is printed in the server log. Sending sits behind one SmsSender interface, so a real SMS provider can be added later without touching login.
- Access and refresh tokens, logout, token rotation. OTP limit of 5 per hour per number.
- Roles: customer, provider, admin. Admin sub-roles: operations, support, finance, catalog, verifier.
- Customer and Partner apps: language choice, login, profile, secure token storage.
- Admin Portal: email and password login, role-based menu, admin user management. The first admin is created by a seed script.
- Audit log and feature flags tables, used by all later steps.

Data: users, otp\_requests, refresh\_tokens, customer\_profiles, provider\_profiles (basic), admin\_roles, audit\_logs, feature\_flags.

API: POST /v1/auth/otp/request, /otp/verify, /refresh, /logout. GET and PATCH /v1/me. POST /v1/admin/auth/login. GET and POST /v1/admin/users.

Done when:

- [x] a customer and a provider can sign up and log in on a phone
- [x] an admin can log in and only sees what their role allows
- [x] OTP limit and token refresh are covered by tests
- [x] admin actions appear in the audit log

### Step 2: Service areas and catalog

**Goal:** the admin defines where and what Pariseva sells, and customers can browse it.

- Admin: service areas (city, town or village) with their pincodes, switched on or off.
- Admin: categories, services, options and add-ons, price per area, duration, images, FAQs, inclusions, GST rate, visiting charge and commission per category.
- Admin: rate card for extra work and parts.
- Files module: upload with size and type limits, stored in a server folder, with public and private areas.
- Customer app: pincode check, home screen with categories, search using PostgreSQL text search, category and service pages.
- Seed script with sample categories so every later demo has data.

Data: service\_areas, area\_pincodes, categories, services, service\_options, service\_prices, rate\_card\_items, files, banners.

API: GET /v1/areas/check, /v1/catalog/categories, /services, /search. Admin create, update and list endpoints for each table above.

Done when:

- [ ] admin can create a service and price it for two areas
- [ ] customer app shows it only in an area that has it
- [ ] search finds services by name in English and a local language
- [ ] image upload rejects wrong file types and large files

### Step 3: Provider onboarding and KYC

**Goal:** only verified providers can work.

- Partner app: profile, service areas and categories, upload Aadhaar, PAN, bank details and address proof (compress photos before upload), status screen, resubmit after rejection, accept partner terms.
- Documents are stored in a private folder, encrypted at rest, and shown only to the verifier role through short-lived, signed links. ID numbers and bank details are encrypted columns and appear masked.
- Admin: onboarding queue, document viewer, approve or reject each document with a reason, activate, suspend and reactivate a provider, add notes.
- Provider status flow: draft, submitted, under review, approved or rejected, active or suspended.
- Notifications: device tokens, a notification service with templates, and push through Firebase Cloud Messaging. Used by every later step.
- Placeholder table provider\_checks for training and background verification. It stays empty and switched off.

Data: provider\_documents, provider\_bank\_accounts, provider\_status\_history, provider\_service\_areas, provider\_categories, device\_tokens, notifications, provider\_checks.

API: POST /v1/provider/documents, GET /v1/provider/status, POST /v1/provider/submit. Admin: GET /v1/admin/providers, POST /v1/admin/providers/:id/documents/:docId/review, POST /v1/admin/providers/:id/activate.

Done when:

- [ ] a provider can upload all four documents and submit
- [ ] a verifier can approve or reject and the provider gets a push notification
- [ ] other roles cannot open documents
- [ ] an unapproved provider cannot see any jobs (tested)

### Step 4: Booking creation

**Goal:** a customer can book a service.

- Addresses: add, edit, delete, with a map pin, house number and landmark, and an area check.
- Slots: working hours, slot length and capacity per area and category, set by the admin.
- Checkout: choose options, date and slot, address, notes and photos. The server calculates the price, GST and commission and stores them on the booking as a snapshot that is never recalculated.
- Booking starts in status requested. Customer can cancel or reschedule before a provider is assigned.
- Customer app: summary screen, My bookings, booking detail.
- Admin: bookings list and detail with filters, and create a booking for a customer who phones in.

Data: addresses, slot\_rules, bookings, booking\_items, booking\_status\_history, booking\_photos.

API: GET and POST /v1/addresses. GET /v1/slots. POST /v1/bookings. GET /v1/bookings and /v1/bookings/:id. POST /v1/bookings/:id/cancel and /reschedule. Admin: GET /v1/admin/bookings and POST /v1/admin/bookings.

Done when:

- [ ] a booking can be placed end to end in the customer app
- [ ] a full slot cannot be booked, even with two people booking at once (tested)
- [ ] price on an old booking does not change when the catalog price changes
- [ ] admin sees the booking with its full status history

### Step 5: Job matching and acceptance

**Goal:** the right providers see the job and the first one to accept gets it.

- On a new booking, dispatch finds eligible providers: active, right category and area, online, no clash. It creates job offers and sends a push notification.
- Partner app: online and offline toggle, nearby jobs list, job detail, accept, schedule view.
- Accepting uses one atomic database update (set assigned where status is still open), so only one provider can win.
- A pg-boss job re-notifies after a short time and moves the job to the admin queue if nobody accepts.
- Admin: unassigned queue, assign and reassign by hand.
- Customer app: provider assigned screen with name, photo and rating, and a push notification.
- If a provider cancels, the job is posted again and the customer is told.

Data: job\_offers, assignments, provider\_availability, provider\_last\_location.

API: POST /v1/provider/online. GET /v1/provider/jobs. POST /v1/provider/jobs/:id/accept and /decline. Admin: POST /v1/admin/bookings/:id/assign.

Done when:

- [ ] only matching, active providers get the job
- [ ] ten providers accepting at the same moment gives exactly one winner (tested)
- [ ] an unaccepted job reaches the admin queue on time
- [ ] reassigning a job notifies both providers and the customer

### Step 6: Job execution and live tracking

**Goal:** a job runs from start to finish with the customer able to follow it.

- Provider statuses: on the way, arrived, started (customer gives a start OTP), completed (customer gives an end OTP).
- Checklists per service, set by the admin, and before and after photos.
- Live location: the Partner app sends its position every 10 seconds while on the way (Android foreground service). Socket.IO sends it to the customer, who sees a map and an estimated arrival time.
- Extra work: the provider adds items from the rate card and the customer approves or rejects in the app.
- Calling uses the phone dialer after assignment.
- Cancellation and reschedule rules after assignment, no-show handling and penalty records.
- SOS button in both apps. The admin sees alerts with the location.
- Offline queue: status updates made without network are sent when the connection returns.

Data: job\_events, checklists, checklist\_responses, booking\_extras, sos\_alerts, provider\_penalties, location\_pings (kept 30 days).

API: POST /v1/provider/jobs/:id/status. GET and POST /v1/bookings/:id/extras. POST /v1/sos. Socket.IO room per booking.

Done when:

- [ ] a full job can be completed on two real phones
- [ ] start and end need the customer OTP
- [ ] the customer sees the provider moving on the map
- [ ] status changes made offline sync correctly

### Step 7: Payment after service and earnings

**Goal:** record what the customer paid and what each provider earns, without an online payment gateway.

- The provider marks the payment as collected (cash or UPI) and enters the amount. The customer confirms in the app.
- A PDF invoice with the GST breakup is created for each completed booking and emailed.
- A ledger records each booking in balanced entries: customer paid, platform commission, GST, provider earning, cash held by the provider.
- Partner app: earnings screen showing what the provider owes Pariseva (cash) and what Pariseva owes the provider.
- Admin: weekly payout run that calculates, lets finance review, exports a CSV for bank transfers, and marks paid with a reference. Cash settlement records. Manual refund and credit records with a reason.
- A PaymentProvider interface with a manual version now. A payment gateway can be plugged in later without changing bookings.

Data: payments, ledger\_entries, invoices, payouts, payout\_items, cash\_settlements, refunds.

API: POST /v1/provider/jobs/:id/payment. POST /v1/bookings/:id/payment/confirm. GET /v1/provider/earnings. GET /v1/bookings/:id/invoice. Admin: payout run endpoints, settlements, refunds.

Done when:

- [ ] ledger entries always balance (tested for many cases)
- [ ] invoice totals match the booking snapshot
- [ ] a payout run gives the same numbers as the provider earnings screen
- [ ] only finance can run and approve payouts

### Step 8: Ratings, provider tiers and support tickets

**Goal:** quality is measured and problems get resolved.

- Customer rates the service and provider from 1 to 5 stars with an optional comment after completion.
- A nightly job calculates average rating and completed jobs and sets each provider tier: Bronze, Silver or Gold. The thresholds are settings.
- Provider sees tier and ratings. Admin can moderate reviews.
- Tickets: customers and providers create a ticket from a booking with text and photos. Admin assigns it, replies, changes status (open, in progress, resolved, closed) and adds notes.
- Resolution actions from a ticket: manual refund record, re-service booking, warning or suspension for the provider.
- Push notifications for ticket updates.

Data: ratings, provider\_stats, tickets, ticket\_messages, ticket\_actions.

API: POST /v1/bookings/:id/rating. GET and POST /v1/tickets, POST /v1/tickets/:id/messages. Admin: ticket queue, assign, reply, resolve.

Done when:

- [ ] ratings update the provider average and tier after the nightly job
- [ ] a ticket moves from open to closed with a full history
- [ ] a resolution action creates the right refund or re-service record

### Step 9: Dashboard, reports and offers

**Goal:** the admin can see how the business is doing and run simple offers.

- Dashboard: today’s bookings by status, unassigned jobs, active providers, open tickets.
- Business summary: bookings, completed and cancelled jobs, job value, commission, cash collected, filtered by date, category and area, with CSV export. Built on SQL views.
- Coupons and referral credit, checked on the server at checkout, with limits and expiry.
- Banner and home screen management, notification templates and push campaigns by area.
- Settings screen for cancellation rules, commission, slots and tier thresholds.

Data: coupons, coupon\_redemptions, referrals, report views.

API: GET /v1/admin/dashboard and /v1/admin/reports. Coupon endpoints. GET /v1/offers.

Done when:

- [ ] dashboard numbers match a manual count on test data
- [ ] a coupon cannot be used twice by the same customer when limited
- [ ] CSV exports open correctly in a spreadsheet

### Step 10: Hardening and go-live

**Goal:** safe to put real customers and providers on it.

- Security: HTTPS through a reverse proxy (Caddy or Nginx with a free Let’s Encrypt certificate), firewall, secure headers, strict CORS, dependency audit, rate limits, upload checks, 2FA for admins.
- Data protection (DPDP Act): consent records, delete account and export data flows, retention jobs, privacy policy and terms pages.
- Backups: nightly database dump and a copy of the files folder to a second machine or disk, with a restore test.
- Deploy: production Docker Compose file on your server, restart on failure, deploy script. Android build to Play Console internal testing, iOS build to TestFlight.
- Monitoring: uptime check, log rotation, alerts for low disk space, optional Sentry free plan.
- Load test with k6: 50 users at once, p95 response under 800 ms on the main flows.
- Pilot in one city area and one rural area with a small group of providers. Runbook and support SOPs written before launch.

Done when:

- [ ] a backup has been restored on a clean machine
- [ ] the security checklist has no open high issues
- [ ] the load test target is met
- [ ] a full booking works on the production server with real phones

## 6. On-hold items and where they plug in

| Item | Plug-in point already built |
| --- | --- |
| Payment gateway and online refunds | PaymentProvider interface and refunds table (Step 7) |
| Real SMS OTP | SmsSender interface (Step 1) |
| Training and skill assessment | provider\_checks table and feature flag (Step 3) |
| Background and police verification | provider\_checks table and feature flag (Step 3) |
| Kit, uniform, tools and deposit | Deduction entry type in the ledger (Step 7) |
| In-app chat and masked calling | Socket.IO rooms (Step 6) and ticket messages (Step 8) |
| WhatsApp and SMS notifications | Channel list in the notification service (Step 3) |
| Wallet and credits | Ledger accounts (Step 7) |

## 7. Scaling path

Do these only when the numbers call for it, in this order. None needs changes to locked steps.

1. Add database indexes and connection pooling (PgBouncer).
2. Move uploaded files to S3-compatible object storage.
3. Run two or more API instances behind the proxy, and add Redis for Socket.IO and caching.
4. Move the database to its own server and add a read replica for reports.
5. Split dispatch and notifications into separate services, only if they become a bottleneck.
6. Switch to paid map tiles, managed backups and monitoring.

## 8. Tracking progress

- Update the tracker in section 2 at the end of every step, and tag the release in Git.
- Each step keeps three things: its endpoint list, its demo script and its test count.
- Weekly check: tests passing, open bugs by step, current step status.
- A task is done only when it has code, tests, the endpoint documented and its migration included.

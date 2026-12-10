# Pariseva: Product Requirements Document

Version 0.1 (Draft) | 10 December 2026 | Owner: Subham

## 1. Introduction

### 1.1 Purpose

This document defines the functional and non-functional requirements for Pariseva, an on-demand home services marketplace. It covers three products and one shared backend: the Customer App, the Service Provider (Partner) App, the Admin Web Portal, and the platform services behind them. It is written so that design, engineering, QA and operations can plan from it directly.

### 1.2 Product vision

Pariseva connects people who need home services with local service providers, in cities and rural areas. Customers use the app to book a service. Service providers use the app to find jobs near them, accept them and get paid. Keep it simple: one job, one customer, one provider.

### 1.3 Assumptions (to be confirmed)

- Business model: commission-based marketplace. Pariseva owns the catalog, pricing and customer relationship, and providers are independent partners.
- Launch market: both cities and rural areas. The first service areas are to be decided. Currency INR. English first, with local languages added per area.
- Platforms: Customer App on Android and iOS, Partner App on Android first, Admin Portal on web. The apps are built with React Native and the portal with React.
- Launch categories (Phase 1): AC service and repair, deep home cleaning, bathroom cleaning, plumbing, electrician, appliance repair, salon at home for women, men’s grooming, pest control, painting (quote based).
- How it works: the customer books a service in the app, nearby providers see the job in their app, and the first provider to accept gets it. The admin can assign a job by hand if nobody accepts.

### 1.4 Out of scope for MVP

Product sales/e-commerce, subscriptions and memberships, B2B/enterprise accounts, in-app chat translation, provider-owned storefronts, and the on-hold items: payment gateway, training and skill assessment, background and police verification, and kit, uniform and tools with deposit deduction.

### 1.5 Success metrics

| Metric | Target (first 6 months) |
| --- | --- |
| Booking completion rate | 90% or more |
| Provider acceptance rate within 60 seconds | 70% or more |
| Average customer rating | 4.6 or more |
| Cancellation (customer + provider) | under 8% |
| Payment success rate (once online payments launch) | 97% or more |
| Support tickets per 100 bookings | under 6 |
| App crash-free sessions | 99.5% or more |

## 2. Users and Roles

| Role | Description | Primary app |
| --- | --- | --- |
| Customer | Books and pays for services | Customer App |
| Service Provider (Partner) | Individual professional who performs jobs | Partner App |
| Team Lead / Vendor (P2) | Manages several providers | Partner App / Portal |
| Super Admin | Full platform control | Admin Portal |
| Operations Manager | Bookings, dispatch, city operations | Admin Portal |
| Support Agent | Handles customer and partner issues | Admin Portal |
| Finance Manager | Payments, payouts, reconciliation | Admin Portal |
| Content/Catalog Manager | Services, pricing, banners, offers | Admin Portal |
| Onboarding/Verification Officer | Document verification and activation of partners | Admin Portal |

## 3. System Overview

- **Customer App** (Android, iOS): discover, book, pay, track, rate.
- **Partner App** (Android first): get jobs, navigate, execute, collect payment, earn.
- **Admin Portal** (web): operations, catalog, partners, finance, support, analytics.
- **Backend platform**: auth, catalog, booking, matching and dispatch, pricing, payments and payouts, notifications, ratings, support, referrals, analytics.
- **Third-party services**: maps, push notifications, email, file storage, monitoring.

Priority legend used below: **P0** = must have for launch, **P1** = within 3 months of launch, **P2** = later, and On hold = a placeholder kept for a later release.

## 4. Customer App Requirements

### 4.1 Onboarding and authentication

- C-01 (P0) Sign up and log in with mobile number and OTP. Auto-read OTP on Android.
- C-02 (P0) Optional sign-in with Google and Apple (Apple required on iOS if other social logins exist).
- C-03 (P0) Profile: name, email, photo (optional), gender (optional, needed for salon).
- C-04 (P0) Language selection at first launch, changeable later.
- C-05 (P0) Location permission flow with a manual address fallback.
- C-06 (P0) Clear consent for terms, privacy policy and communication preferences (DPDP Act).
- C-07 (P1) Guest browsing before login, with login required at checkout.

### 4.2 Address and serviceability

- C-10 (P0) Save multiple addresses (home, work, other) with map pin, house/flat number, landmark.
- C-11 (P0) Check serviceability by pincode or service area (city, town or village). If unserved, show a waitlist sign-up.
- C-12 (P0) Edit and delete addresses. Address chosen at checkout is locked to the booking.
- C-13 (P1) Book for someone else (different contact name and number).

### 4.3 Home and discovery

- C-20 (P0) Home screen with category grid, banners, offers, most booked services, recommended for you, and recent bookings.
- C-21 (P0) Search with auto-suggest, recent searches and typo tolerance.
- C-22 (P0) Category and sub-category pages with filters and sorting where relevant.
- C-23 (P1) Rebook previous service in one tap.
- C-24 (P1) Personalised recommendations and seasonal collections (for example summer AC service).
- C-25 (P2) Wishlist/favourites.

### 4.4 Service detail

- C-30 (P0) Service page: description, what is included and excluded, duration, price, images/videos, FAQs, reviews and rating, warranty details, and safety/hygiene notes.
- C-31 (P0) Configurable options (for example number of ACs, BHK size, add-ons) with live price calculation.
- C-32 (P0) Transparent pricing: base price, taxes (GST), fees, discounts, and any extra charge rules shown before payment.
- C-33 (P1) Quote-based services (painting, renovation): request, site visit, quote approval in app.

### 4.5 Cart, scheduling and checkout

- C-40 (P0) Cart with multiple services from the same category, edit quantity and remove items.
- C-41 (P0) Date and time slot selection showing only real availability, with slot capacity controlled by the backend.
- C-42 (P1) Instant booking option (provider arrives within a promised window) for eligible services.
- C-43 (P0) Apply coupon or referral credit. Show savings clearly.
- C-44 (P0) Booking summary with address, slot, items, price breakup and cancellation policy.
- C-45 (P0) Special instructions field and optional photo upload (for repair issues).
- C-46 (P1) Preferred provider request for repeat customers, subject to availability.
- C-47 (P1) Recurring bookings (weekly or monthly cleaning).

### 4.6 Payments

- C-50 (On hold) Online payments through a payment gateway (UPI, cards, net banking, wallets, saved cards, retries and online refunds). To be implemented later. Until then, refunds are settled manually by the admin team.
- C-51 (P0) Pay after service: the customer pays the provider by cash or UPI, and the provider marks the payment as collected in the app.
- C-52 (P0) GST invoice per booking, downloadable and emailed.
- C-53 (P1) Extra work approval: the provider raises extra charges, and the customer approves or rejects them in the app before they are added.
- C-54 (On hold) Wallet and credits, and tipping. These depend on the payment gateway.

### 4.7 Booking lifecycle and tracking

- C-60 (P0) Booking confirmation screen and notification (push, SMS, WhatsApp).
- C-61 (P0) Booking statuses: Requested, Confirmed, Provider Assigned, On the Way, Arrived, In Progress, Completed, Cancelled.
- C-62 (P0) Provider details once assigned: name, photo, rating, jobs done, verified badge.
- C-63 (P0) Live tracking on map with ETA once the provider is on the way.
- C-64 (P0) Start and end job OTP shared with the provider to confirm arrival and completion.
- C-65 (P0) Call the provider from the app once the job is assigned. In-app chat and masked calling are on hold.
- C-66 (P0) Reschedule and cancel with policy-based fees or free window, and instant refund calculation.
- C-67 (P1) If a provider cancels or is late, auto reassign and notify, with a goodwill credit.
- C-68 (P0) Booking history with filters, and detail view with invoice and receipt.

### 4.8 After service

- C-70 (P0) Rate and review (stars, tags, text, photos) for service and provider.
- C-71 (P0) Raise a complaint or claim warranty/re-service within the warranty window.
- C-72 (P1) Before and after photos shared by the provider in the booking record.
- C-73 (P1) Rate prompts for low-rated jobs trigger a support callback.

### 4.9 Account, offers and engagement

- C-80 (P0) Notifications centre and preference settings.
- C-81 (P0) Help and support: FAQs, call support, and raise a ticket with status tracking.
- C-82 (P1) Referral program with invite link and reward tracking.
- C-83 (P1) Offers and coupons page with eligibility and expiry.
- C-84 (P0) Account deletion and data export request (DPDP Act).
- C-85 (P1) Membership plan (discounts and priority) in a later release.

### 4.10 Safety and trust

- C-90 (P0) SOS/safety button during a job that alerts support and emergency contact.
- C-91 (P0) Verified provider badge (KYC approved) and contact details shown only after assignment.
- C-92 (P1) Share booking details with a trusted contact.
- C-93 (P1) Women-only provider option for salon and sensitive categories.

## 5. Service Provider (Partner) App Requirements

### 5.1 Registration and onboarding

- P-01 (P0) Sign up with mobile OTP, then choose service area (city, town or village) and service categories.
- P-02 (P0) KYC by upload: Aadhaar card, PAN card, bank details and address proof. No third-party KYC service is used.
- P-03 (P0) Document status in the app: Submitted, Under review, Approved, or Rejected with a reason and a way to resubmit. The admin team verifies the documents by hand in the Admin Portal.
- P-04 (P0) Accept the partner terms and commission in the app, with a record of the acceptance.
- P-05 (On hold) Training modules and skill assessment. Placeholder for a later release.
- P-06 (On hold) Background verification and police verification.
- P-07 (On hold) Kit, uniform and tools ordering, and deposit deduction.

### 5.2 Availability and job assignment

- P-10 (P0) Online and offline toggle, with simple working days and leave.
- P-11 (P0) Nearby jobs list: open jobs in the provider’s service area and categories, showing the service, place, time, distance and earning. The provider accepts a job, and the first to accept gets it.
- P-12 (P0) Push notification when a matching job is posted.
- P-13 (P0) Schedule view of accepted and upcoming jobs, with clashes prevented.
- P-14 (P1) The admin can assign a job to a provider by hand.
- P-15 (P1) Cancellation rules shown to the provider, with warnings for repeated no-shows.

### 5.3 Job execution

- P-20 (P0) Job details: customer name (first name), address, map, service items, notes, photos.
- P-21 (P0) Navigation hand-off to Google Maps, with live location sharing to the customer.
- P-22 (P0) Status updates: Start trip, Arrived, Start job (customer OTP), Complete job (customer OTP).
- P-23 (P0) Checklists per service (for example AC service steps) required before completion.
- P-24 (P0) Before and after photo capture with timestamp and geotag.
- P-25 (P0) Raise extra work or additional parts with price from the approved rate card, for customer approval.
- P-26 (P0) Collect cash or UPI payment, with cash tracking and daily deposit rules.
- P-27 (P1) Report customer issues (unsafe, unreachable, wrong address) with evidence.
- P-28 (P0) Support access and SOS button.
- P-29 (P0) Offline tolerance: queued updates when network is weak, synced on reconnect.

### 5.4 Earnings and payouts

- P-30 (P0) Earnings dashboard: today, week, month, per job breakup (price, commission, taxes, incentives, penalties).
- P-31 (P0) Payout schedule (daily or weekly) to bank or UPI, with payout history and statements.
- P-32 (P0) Cash collected vs payable settlement ledger.
- P-33 (P1) Incentives, streak bonuses and surge/peak-hour earnings displayed clearly.
- P-34 (P1) Tax documents (TDS where applicable) and monthly statements.
- P-35 (P2) Instant payout option (on hold with the payment gateway).

### 5.5 Performance and growth

- P-40 (P0) Ratings and reviews visible, with the provider’s performance tier (Bronze, Silver or Gold).
- P-41 (P1) Ongoing training and certifications (on hold, with the training modules).
- P-42 (P1) Referral program for onboarding other providers.
- P-43 (P1) Support tickets, payout disputes and appeals for penalties.
- P-44 (P2) Partner community, announcements and welfare benefits (insurance, accident cover).

## 6. Admin Web Portal Requirements

All admin actions must be permission controlled (role-based access control), logged in an audit trail, and exportable where applicable. Support SSO or 2FA for admin login.

### 6.1 Dashboard and analytics

- A-01 (P0) Simple dashboard: today’s bookings by status, unassigned jobs, active providers and open tickets.
- A-02 (P0) Business summary: bookings, completed and cancelled jobs, total job value, platform commission and cash collected. Filter by date, category and service area, with CSV export.

### 6.2 User management

- A-10 (P0) Customer list and profile: bookings, payments, complaints, wallet, notes, block/unblock.
- A-11 (P0) Admin user and role management with fine-grained permissions.

### 6.3 Provider management

- A-20 (P0) Provider onboarding queue: review the uploaded Aadhaar, PAN, bank details and address proof, then approve or reject with a reason. Approved providers are activated.
- A-21 (P0) Provider profile: categories, service areas, ratings, jobs, earnings, documents, notes, suspend and reactivate.
- A-22 (P0) Service area and category assignment.
- A-23 (P1) Provider tier shown from ratings and completed jobs (see 7.5).
- A-24 (On hold) Training results, background and police verification status, and kit and deposit tracking.

### 6.4 Catalog and pricing

- A-30 (P0) Manage categories, sub-categories, services, add-ons, images, videos, FAQs, inclusions and exclusions, duration.
- A-31 (P0) City-wise pricing, GST rates, minimum order values and visiting charges.
- A-32 (P1) Dynamic and peak pricing rules by time, demand and area, with caps.
- A-33 (P0) Commission configuration per category, city and provider tier.
- A-34 (P0) Rate card for parts and extra work.
- A-35 (P1) Versioned changes with scheduled go-live and rollback.

### 6.5 Bookings and dispatch

- A-40 (P0) Search and view any booking with full timeline, communication log and payment details.
- A-41 (P0) Manual assign, reassign, reschedule, cancel and refund with reason codes.
- A-42 (P0) Create booking on behalf of a customer (call-in orders).
- A-43 (P0) Live map of providers and ongoing jobs.
- A-44 (P1) Slot capacity management by area.

### 6.6 Payments and finance

- A-50 (P0) Transaction ledger and manual refunds. Gateway reconciliation and failed payment review are on hold until the payment gateway is added.
- A-51 (P0) Provider payout runs: generate, approve, export and track, with holds and adjustments.
- A-52 (P0) Cash settlement tracking from providers.
- A-53 (P0) Invoices, credit notes, GST reports and TDS reports.
- A-54 (P1) Commission and revenue reports, wallet liabilities, and finance audit exports.

### 6.7 Marketing and engagement

- A-60 (P0) Coupons and offers: rules, budgets, user segments, usage limits and expiry.
- A-61 (P0) Banners, home screen layout and collections management.
- A-62 (P1) Push notifications to all users or by service area.
- A-63 (P1) Referral program setup and fraud monitoring.

### 6.8 Support and trust and safety

- A-70 (P0) Simple ticketing for disputes and issues from customers and providers: create a ticket from the app or by admin, link it to a booking, assign it to an agent, reply, set the status (Open, In progress, Resolved, Closed) and add notes.
- A-71 (P0) Resolution actions from a ticket: manual refund, re-service booking, and a warning or suspension for the provider.
- A-72 (P0) SOS alerts shown to the admin with the user’s location.
- A-73 (P1) Review moderation and basic abuse flags (fake bookings, coupon abuse, off-platform dealings).

### 6.9 Settings and content

- A-80 (P0) City and geofence management, service area polygons and launch/pause switches.
- A-81 (P0) Cancellation, refund and penalty policies configuration.
- A-82 (P0) Notification templates, CMS for FAQs, terms and privacy policy, and app version control (force update).
- A-83 (P1) Feature flags and experiments.

## 7. Core Platform Requirements

### 7.1 Job matching

- When a customer books, the job is posted to eligible providers: the right category, inside the service area and free at that time.
- Providers get a push notification and see the job in their nearby jobs list. The first provider to accept gets the job.
- If nobody accepts within a set time, the job goes to the admin queue for manual assignment.
- If a provider cancels, the job is posted again.

### 7.2 Pricing and fees

- Price = base service price + add-ons + visiting or convenience fee, adjusted by dynamic rules, minus discounts, plus GST.
- Provider payout = job value minus commission, plus incentives, minus penalties.
- All price calculations happen server side and are stored with an immutable snapshot on the booking.

### 7.3 Payments and payouts (gateway on hold)

- On hold: the payment gateway integration (collections, online refunds, webhooks and settlement reports) will be implemented later, and the gateway will be chosen then.
- Until then, the finance team runs provider payouts manually by bank or UPI transfer, using an export from the admin portal.
- The booking ledger records every price, commission, cash collection and payout, so the gateway can be added later without changing bookings.

### 7.4 Notifications

- Channels: push notifications (Firebase Cloud Messaging) and in-app. SMS and WhatsApp are on hold.
- Event driven templates for every booking and payment state, with user preferences and quiet hours for promotions.
- Delivery tracking for push notifications.

### 7.5 Ratings and provider tier

- Customers rate the service and the provider from 1 to 5 stars, with an optional comment. Admin can moderate reviews.
- Each provider has a tier based on average rating and completed jobs: Bronze for new providers, then Silver and Gold. The tier shows in the provider app and the Admin Portal.
- Low ratings trigger a warning, and repeated low ratings are reviewed by the admin.

### 7.6 Search and catalog

- Database search (PostgreSQL text search) with local language terms and popular services first.

### 7.7 Fraud and abuse prevention

- Basic checks for coupon abuse, fake reviews and repeated fake bookings, flagged for admin review. More fraud controls come later.

## 8. Non-Functional Requirements

### 8.1 Performance and scalability

- API p95 latency under 400 ms for reads and under 800 ms for writes. App cold start under 3 seconds on mid-range Android.
- Size the MVP for a few thousand bookings a day on a single backend. Keep the backend stateless so it can scale out later.
- Provider location updates every 5 to 10 seconds while on a job, with battery-aware behaviour.

### 8.2 Availability and reliability

- 99.9% uptime for booking flows. Daily automated database backups, with a tested restore.
- Graceful degradation: queueing and retries when third parties are down. Circuit breakers on external calls.

### 8.3 Security

- TLS everywhere, encryption at rest, secrets in a vault, short-lived JWT access tokens with refresh rotation, device binding for providers.
- OWASP Top 10 and OWASP MASVS compliance, certificate pinning, root/jailbreak detection for the Partner App, rate limiting and bot protection on OTP and payment endpoints.
- PII fields (Aadhaar, PAN, bank details) encrypted with field-level keys, access logged, and never shown in full. Aadhaar copies and other documents uploaded by providers are stored encrypted, shown masked, and visible only to the verification team.
- No card data is stored, since online payments are on hold.
- Annual third-party penetration test and a vulnerability disclosure process.

### 8.4 Privacy and compliance (India)

- Digital Personal Data Protection Act 2023: consent, purpose limitation, data retention schedule, deletion on request, breach notification, and grievance officer details.
- GST invoicing, TDS and e-invoice requirements as applicable. Platform and provider agreements reviewed for gig-worker regulations, including applicable state laws and the Code on Social Security provisions for platform workers.
- RBI card payment rules apply once the payment gateway is added. Consumer Protection (E-Commerce) Rules for grievance redressal, pricing transparency and returns/refunds.
- Data stored in India where required, and a defined data retention and audit log policy.

### 8.5 Usability and accessibility

- Material and iOS design guidelines, WCAG 2.1 AA for the admin portal, support for large fonts, screen readers and dark mode.
- Localisation framework from day one (strings, dates, currency). Low-bandwidth mode and small app size for both apps, since many rural areas have slow networks (target under 40 MB).
- Support Android 8.0 and above, iOS 15 and above. Admin on latest two versions of Chrome, Edge, Safari and Firefox.

### 8.6 Observability and operations

- Centralised structured logging, metrics, distributed tracing, uptime checks, and alerting with on-call rotation.
- Crash reporting and performance monitoring in apps. Business alerts (payment success drop, unassigned jobs spike).
- Runbooks for incidents, a status page, and post-incident reviews.

## 9. Core Data Entities

User, CustomerProfile, ProviderProfile, ProviderDocument, ProviderSkill, Address, ServiceArea (geofence), Category, Service, ServiceVariant/Option, AddOn, PriceRule, CommissionRule, Slot/Capacity, Cart, Booking, BookingItem, BookingStatusHistory, Assignment/JobOffer, ProviderLocation, Payment, Refund, Wallet, LedgerEntry, Payout, CashSettlement, Invoice, Coupon, CouponRedemption, Referral, Rating/Review, Ticket, TicketMessage, Warranty/Claim, SOSAlert, Notification, Template, AdminUser, Role, Permission, AuditLog, Banner/Collection, FeatureFlag.

## 10. Third-Party Services (free for the MVP)

| Need | Free option for the MVP | Notes |
| --- | --- | --- |
| Hosting | Your own computer for testing, then your own server | No cloud plan needed. Run the backend, admin portal and database locally first, then move them to your server. |
| Database | PostgreSQL on your own computer and server | Free and open source. |
| File storage (photos, documents) | A folder on the backend server | Free. Keep KYC documents private, encrypted and backed up. |
| Push notifications | Firebase Cloud Messaging | Free on Firebase’s no-cost plan, with no billing account. |
| Login OTP | Built into the backend. In testing, the OTP is printed in the server log. | Free for testing. Sending real SMS costs money, so add an SMS provider only when you go live. |
| Maps inside the apps | OpenStreetMap with MapLibre | Free, with no billing account. Fine for testing. For heavy use later, run your own map tiles or use a paid map service. |
| Navigation to the customer | Open Google Maps or Apple Maps from the job | Free. A link, no API needed. |
| Address search | Nominatim (OpenStreetMap), light use only | Free. Rural addresses can be thin, so let users drop a pin on the map. |
| Email for invoices | Mailpit (a local test inbox) while testing | Free. Add a free email plan, for example Brevo, when you go live. |
| Error monitoring | Server logs | Free. Add Sentry’s free plan later if needed. |
| Analytics | Dashboard numbers from your own database (A-01 and A-02) | Free. No separate tool needed. |
| Payments | On hold | Added later. |
| KYC and background checks | Not used | The admin team verifies uploaded documents by hand. |
| WhatsApp, masked calling, in-app chat | On hold | Added later. |

Everything above runs on your own computer or server with no cloud plan. Firebase Cloud Messaging is the only outside service, and it is free. Free limits can change, so confirm them before relying on them.

## 11. Recommended Technical Approach

- Customer App and Partner App: React Native with TypeScript, using Expo. One codebase for Android and iOS.
- Admin Portal: React with TypeScript.
- Backend: Node.js with TypeScript and Express. One REST API serves all three apps, with Socket.IO for live job tracking.
- Database: PostgreSQL, one database for all data. Uploaded files are kept in a folder on the server.
- Push notifications: Firebase Cloud Messaging (free). OTP login is built into the backend, and real SMS is added later.
- Hosting: run everything locally for testing with Docker Compose (backend, database and admin portal). Later, deploy the same containers on your own server. No cloud plan is needed.

## 12. Analytics and Reporting

- Track the basic steps: service viewed, booked, job accepted, job completed, rating given.
- Track provider steps: applied, documents approved, first job done.
- Show the daily numbers on the admin dashboard (A-01 and A-02): bookings, completed and cancelled jobs, commission, cash collected and average rating.

## 13. Quality Assurance and Release

- Test every release on low-end and mid-range Android phones and current iPhones.
- Pilot in one city area and one rural area first, then roll out in stages.
- Train the support team and write simple SOPs for refunds, SOS and escalations.

## 

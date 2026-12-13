# Pariseva: Master Application Contract (Steps 0–10)

**Status:** Locked (`@pariseva/shared` master contract published)  
**Scope:** Complete data model, `/v1` REST API, Socket.IO events, `pg-boss` background jobs, plug-in interfaces, and UI screen map across Customer App, Partner App, Admin Portal, and Backend API.

> **Standards across all modules:**
>
> - **IDs:** UUID v4 everywhere.
> - **Timestamps:** UTC (`TIMESTAMPTZ`), serialized as ISO-8601 strings.
> - **Money:** Whole **paise** (`INT` / `BIGINT`), never floating-point decimals.
> - **Errors:** `{ "code": "ERROR_CODE", "message": "...", "details": ... }` + `X-Request-Id` header.
> - **Validation:** All request/response schemas live in `packages/shared` (Zod) and are enforced server-side.
> - **Migrations:** Additive only (`CREATE TABLE`, nullable `ADD COLUMN`). Never drop or rename active columns.

---

## 1. Domain & Database Blueprint (PostgreSQL via Prisma)

### Steps 0–1 (Implemented)

- `system_settings`, `users`, `otp_requests`, `refresh_tokens`, `customer_profiles`, `provider_profiles`, `admin_roles`, `audit_logs`, `feature_flags`

### Step 2 — Service Areas, Catalog & Files

- `service_areas` (`id`, `name`, `area_type`: `city|town|village`, `is_active`, `created_at`)
- `area_pincodes` (`id`, `area_id` FK, `pincode`, `is_active`, unique `(pincode)`)
- `categories` (`id`, `slug`, `name_en`, `name_local`, `icon_file_id`, `commission_bps`, `is_active`, `sort_order`)
- `services` (`id`, `category_id` FK, `slug`, `name_en`, `name_local`, `description`, `inclusions`, `exclusions`, `faqs` JSONB, `duration_minutes`, `gst_rate_bps`, `visiting_charge_paise`, `is_active`)
- `service_options` (`id`, `service_id` FK, `name`, `option_type`: `variant|addon`, `price_delta_paise`, `duration_delta_minutes`)
- `service_prices` (`id`, `service_id` FK, `area_id` FK, `base_price_paise`, `is_active`, unique `(service_id, area_id)`)
- `rate_card_items` (`id`, `category_id` FK, `title`, `unit`, `price_paise`, `is_active`)
- `files` (`id`, `owner_user_id` FK, `visibility`: `public|private`, `storage_key`, `mime_type`, `size_bytes`, `created_at`)
- `banners` (`id`, `title`, `image_file_id` FK, `target_type`, `target_id`, `area_id` nullable, `is_active`, `sort_order`)

### Step 3 — Provider Onboarding, KYC & Notifications

- `provider_documents` (`id`, `provider_id` FK, `doc_type`: `aadhaar|pan|address_proof|bank_proof`, `file_id` FK, `masked_number_encrypted`, `status`: `pending|approved|rejected`, `rejection_reason`, `reviewed_by`, `reviewed_at`)
- `provider_bank_accounts` (`id`, `provider_id` FK, `account_holder`, `account_number_encrypted`, `account_last4`, `ifsc`, `upi_id_encrypted`)
- `provider_status_history` (`id`, `provider_id` FK, `from_status`, `to_status`, `reason`, `actor_user_id`, `created_at`)
- `provider_service_areas` (`provider_id` FK, `area_id` FK, PK)
- `provider_categories` (`provider_id` FK, `category_id` FK, PK)
- `device_tokens` (`id`, `user_id` FK, `platform`: `android|ios|web`, `fcm_token`, `updated_at`)
- `notifications` (`id`, `user_id` FK, `channel`: `push|in_app`, `title`, `body`, `data` JSONB, `read_at`, `created_at`)
- `provider_checks` _(On hold placeholder)_ (`id`, `provider_id` FK, `check_type`: `training|bgv`, `status`, `metadata` JSONB)

### Step 4 — Addresses, Slots & Bookings

- `addresses` (`id`, `customer_id` FK, `label`: `home|work|other`, `area_id` FK, `pincode`, `house_no`, `landmark`, `street`, `lat`, `lng`, `is_default`)
- `slot_rules` (`id`, `area_id` FK, `category_id` FK, `day_of_week`, `start_time`, `end_time`, `slot_minutes`, `capacity`, `is_active`)
- `bookings` (`id`, `booking_code`, `customer_id` FK, `provider_id` FK nullable, `area_id` FK, `category_id` FK, `address_snapshot` JSONB, `slot_date`, `slot_start`, `slot_end`, `status`: `requested|confirmed|assigned|on_the_way|arrived|in_progress|completed|cancelled`, `subtotal_paise`, `discount_paise`, `visiting_charge_paise`, `extras_paise`, `gst_paise`, `total_paise`, `commission_paise`, `start_otp_hash`, `end_otp_hash`, `notes`, `created_by_admin_id`, `created_at`)
- `booking_items` (`id`, `booking_id` FK, `service_id` FK, `title_snapshot`, `quantity`, `unit_price_paise`, `options_snapshot` JSONB, `line_total_paise`)
- `booking_status_history` (`id`, `booking_id` FK, `from_status`, `to_status`, `actor_user_id`, `reason`, `created_at`)
- `booking_photos` (`id`, `booking_id` FK, `stage`: `issue|before|after`, `file_id` FK, `captured_at`, `lat`, `lng`)

### Step 5 — Dispatch & Matching

- `provider_availability` (`provider_id` PK/FK, `is_online`, `working_days` JSONB, `updated_at`)
- `provider_last_location` (`provider_id` PK/FK, `lat`, `lng`, `recorded_at`)
- `job_offers` (`id`, `booking_id` FK, `provider_id` FK, `status`: `pending|accepted|declined|expired`, `expires_at`, `created_at`)
- `assignments` (`id`, `booking_id` unique FK, `provider_id` FK, `assigned_by`: `auto|admin`, `assigned_at`, `released_at`)

### Step 6 — Execution, Tracking & Safety

- `job_events` (`id`, `booking_id` FK, `provider_id` FK, `client_event_id` unique, `event_type`, `payload` JSONB, `occurred_at`, `synced_at`)
- `checklists` (`id`, `service_id` FK, `items` JSONB)
- `checklist_responses` (`id`, `booking_id` FK, `responses` JSONB, `completed_at`)
- `booking_extras` (`id`, `booking_id` FK, `rate_card_item_id` FK nullable, `title`, `quantity`, `unit_price_paise`, `status`: `pending|approved|rejected`, `responded_at`)
- `sos_alerts` (`id`, `booking_id` FK, `user_id` FK, `lat`, `lng`, `status`: `open|acknowledged|resolved`, `resolved_by`, `created_at`)
- `provider_penalties` (`id`, `provider_id` FK, `booking_id` FK, `reason`, `amount_paise`, `created_at`)
- `location_pings` (`id`, `booking_id` FK, `provider_id` FK, `lat`, `lng`, `recorded_at`) _(30-day retention purge job)_

### Step 7 — Payments, Double-Entry Ledger, Invoices & Payouts

- `payments` (`id`, `booking_id` FK, `provider_id` FK, `method`: `cash|upi|gateway`, `amount_paise`, `status`: `collected_by_provider|confirmed_by_customer|settled`, `collected_at`, `confirmed_at`)
- `ledger_entries` (`id`, `booking_id` FK nullable, `payout_id` FK nullable, `account`: `customer_receivable|provider_payable|platform_commission|gst_payable|cash_held_by_provider|provider_deduction|refunds_payable`, `direction`: `debit|credit`, `amount_paise`, `entry_type`, `created_at`) _(Every transaction group sums debits == credits)_
- `invoices` (`id`, `booking_id` unique FK, `invoice_number` unique, `file_id` FK, `gst_breakup` JSONB, `total_paise`, `issued_at`)
- `payouts` (`id`, `period_start`, `period_end`, `status`: `draft|approved|paid`, `total_paise`, `bank_reference`, `approved_by`, `paid_at`)
- `payout_items` (`id`, `payout_id` FK, `provider_id` FK, `gross_paise`, `commission_paise`, `cash_deducted_paise`, `penalties_paise`, `net_paise`)
- `cash_settlements` (`id`, `provider_id` FK, `amount_paise`, `reference`, `recorded_by`, `settled_at`)
- `refunds` (`id`, `booking_id` FK, `amount_paise`, `reason`, `method`: `manual|gateway`, `status`: `pending|completed`, `reference`, `processed_by`, `created_at`)

### Step 8 — Ratings, Tiers & Support

- `ratings` (`id`, `booking_id` unique FK, `customer_id` FK, `provider_id` FK, `service_stars`, `provider_stars`, `comment`, `is_hidden`, `created_at`)
- `provider_stats` (`provider_id` PK/FK, `avg_rating`, `completed_jobs`, `tier`: `bronze|silver|gold`, `updated_at`)
- `tickets` (`id`, `booking_id` FK nullable, `created_by_user_id` FK, `assigned_admin_id` FK nullable, `subject`, `status`: `open|in_progress|resolved|closed`, `priority`, `created_at`)
- `ticket_messages` (`id`, `ticket_id` FK, `sender_user_id` FK, `is_internal_note`, `body`, `attachment_file_ids` JSONB, `created_at`)
- `ticket_actions` (`id`, `ticket_id` FK, `action_type`: `manual_refund|reservice_booking|provider_warning|provider_suspend`, `reference_id`, `actor_admin_id`, `created_at`)

### Step 9–10 — Offers, Reports, Consent & Data Requests

- `coupons` (`id`, `code` unique, `discount_type`: `flat|percent`, `value`, `max_discount_paise`, `min_order_paise`, `per_user_limit`, `total_limit`, `starts_at`, `expires_at`, `is_active`)
- `coupon_redemptions` (`id`, `coupon_id` FK, `user_id` FK, `booking_id` FK, `discount_paise`, `redeemed_at`)
- `referrals` (`id`, `referrer_user_id` FK, `referred_user_id` unique FK, `reward_paise`, `status`: `pending|credited`, `created_at`)
- `consent_records` (`id`, `user_id` FK, `policy_type`: `terms|privacy|marketing`, `policy_version`, `accepted_at`, `ip`)
- `data_requests` (`id`, `user_id` FK, `request_type`: `export|delete`, `status`: `requested|processing|completed`, `export_file_id` nullable, `created_at`)
- SQL View: `v_daily_business_summary` (aggregated bookings, completed/cancelled counts, GMV, commission, cash collected grouped by date, area, category)

---

## 2. REST API Contract (`/v1`)

### A. Public & Customer Endpoints

| Area                                       | Endpoints                                                                                                                                                                                                                                                                                                                          |
| ------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Health & Auth** _(Step 0–1)_             | `GET /v1/health`, `POST /v1/auth/otp/request`, `/otp/verify`, `/refresh`, `/logout`, `GET`/`PATCH /v1/me`                                                                                                                                                                                                                          |
| **Areas & Catalog** _(Step 2)_             | `GET /v1/areas/check?pincode=...`, `GET /v1/banners?areaId=...`, `GET /v1/catalog/categories`, `GET /v1/catalog/services?categoryId=...&areaId=...`, `GET /v1/catalog/services/:id`, `GET /v1/catalog/search?q=...&areaId=...`                                                                                                     |
| **Addresses & Slots** _(Step 4)_           | `GET`/`POST /v1/addresses`, `PATCH`/`DELETE /v1/addresses/:id`, `GET /v1/slots?areaId=...&categoryId=...&date=YYYY-MM-DD`                                                                                                                                                                                                          |
| **Bookings** _(Step 4, 6, 7, 8)_           | `POST /v1/bookings`, `GET /v1/bookings`, `GET /v1/bookings/:id`, `POST /v1/bookings/:id/cancel`, `POST /v1/bookings/:id/reschedule`, `GET /v1/bookings/:id/extras`, `POST /v1/bookings/:id/extras/:extraId/respond`, `POST /v1/bookings/:id/payment/confirm`, `GET /v1/bookings/:id/invoice`, `POST /v1/bookings/:id/rating`       |
| **Offers, Notifs, Tickets, Safety, Legal** | `GET /v1/offers`, `POST /v1/devices/token`, `GET /v1/notifications`, `POST /v1/notifications/:id/read`, `GET`/`POST /v1/tickets`, `GET`/`POST /v1/tickets/:id/messages`, `POST /v1/sos`, `POST /v1/files`, `GET /v1/files/:id`, `POST /v1/me/export`, `POST /v1/me/delete-request`, `GET /v1/legal/terms`, `GET /v1/legal/privacy` |

### B. Partner (Provider) Endpoints (`primary_role = provider`)

| Area                                 | Endpoints                                                                                                                                                                                                       |
| ------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Onboarding & KYC** _(Step 3)_      | `GET /v1/provider/status`, `PUT /v1/provider/preferences`, `POST /v1/provider/documents`, `POST /v1/provider/submit`                                                                                            |
| **Availability & Jobs** _(Step 5)_   | `POST /v1/provider/online`, `GET /v1/provider/jobs`, `GET /v1/provider/jobs/:id`, `POST /v1/provider/jobs/:id/accept`, `POST /v1/provider/jobs/:id/decline`, `GET /v1/provider/schedule`                        |
| **Execution & Payment** _(Step 6–7)_ | `POST /v1/provider/jobs/:id/status` _(supports `clientEventId` offline queue)_, `POST /v1/provider/location`, `POST /v1/bookings/:id/extras`, `POST /v1/provider/jobs/:id/payment`, `GET /v1/provider/earnings` |

### C. Admin Portal Endpoints (`primary_role = admin`, sub-role enforced)

| Sub-Role                           | Endpoints                                                                                                                                                                                                                                                                                                                                                      |
| ---------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Auth & Security** _(Step 1, 10)_ | `POST /v1/admin/auth/login`, `POST /v1/admin/auth/2fa/verify`                                                                                                                                                                                                                                                                                                  |
| **super_admin**                    | `GET`/`POST /v1/admin/users`, `PATCH /v1/admin/users/:id`, `GET /v1/admin/audit-logs`, `GET`/`PATCH /v1/admin/settings`                                                                                                                                                                                                                                        |
| **catalog**                        | CRUD `/v1/admin/areas`, `/v1/admin/pincodes`, `/v1/admin/categories`, `/v1/admin/services`, `/v1/admin/rate-card`, `/v1/admin/banners`, `/v1/admin/checklists`, `/v1/admin/coupons`                                                                                                                                                                            |
| **verifier**                       | `GET /v1/admin/providers`, `GET /v1/admin/providers/:id`, `GET /v1/admin/files/:id/signed-url`, `POST /v1/admin/providers/:id/documents/:docId/review`, `POST /v1/admin/providers/:id/activate`, `POST /v1/admin/providers/:id/suspend`                                                                                                                        |
| **operations**                     | `GET`/`POST /v1/admin/bookings`, `GET /v1/admin/bookings/:id`, `POST /v1/admin/bookings/:id/assign`, `POST /v1/admin/bookings/:id/cancel`, `GET /v1/admin/dispatch/unassigned`, `GET /v1/admin/live-map`, `GET`/`POST /v1/admin/slot-rules`, `GET /v1/admin/sos`, `POST /v1/admin/sos/:id/resolve`, `GET /v1/admin/dashboard`, `GET /v1/admin/reports/summary` |
| **finance**                        | `POST /v1/admin/payouts/run`, `GET /v1/admin/payouts`, `GET /v1/admin/payouts/:id/export`, `POST /v1/admin/payouts/:id/mark-paid`, `POST /v1/admin/settlements`, `POST /v1/admin/refunds`, `GET /v1/admin/reports/summary`                                                                                                                                     |
| **support**                        | `GET /v1/admin/tickets`, `POST /v1/admin/tickets/:id/assign`, `POST /v1/admin/tickets/:id/reply`, `POST /v1/admin/tickets/:id/status`, `POST /v1/admin/tickets/:id/actions`, `GET`/`PATCH /v1/admin/ratings/:id`                                                                                                                                               |

---

## 3. Real-Time (Socket.IO), Background Jobs (`pg-boss`) & Plug-in Interfaces

### Socket.IO (`/tracking` namespace, JWT auth handshake)

- **Room:** `booking:<bookingId>` (joined only by booking's customer, assigned provider, or `operations` admin).
- **Client → Server:** `location:ping` `{ bookingId, lat, lng, recordedAt }`
- **Server → Client:** `provider:location`, `booking:status`, `booking:extra_updated`

### `pg-boss` Queues (PostgreSQL-backed)

- `dispatch.booking` — creates `job_offers` for eligible active providers and sends FCM push.
- `dispatch.renotify` — re-notifies after timeout; moves unaccepted jobs to admin unassigned queue.
- `invoice.generate` — generates GST PDF invoice and emails customer (Mailpit in dev).
- `notifications.push` — sends templated FCM push notifications.
- `nightly.provider_tiers` — recalculates `provider_stats` and updates Bronze/Silver/Gold tiers.
- `nightly.retention_cleanup` — purges `location_pings` older than 30 days and processes `data_requests`.

### On-Hold Plug-In Interfaces (behind `feature_flags`)

- `SmsSender` (`DevLogSmsSender` → real SMS provider)
- `PaymentProvider` (`ManualPaymentProvider` → gateway + webhook verification)
- `provider_checks` table & `provider_training` / `provider_bgv` flags

---

## 4. UI Screen Map (All 3 Apps)

### Customer App (`apps/customer`)

1. **Onboarding & Auth _(Step 1)_:** Language Picker → OTP Login → Profile
2. **Discovery _(Step 2)_:** Pincode/Area Check → Home (Banners, Categories, Offers) → Search → Category List → Service Detail (Options, Inclusions, FAQs)
3. **Booking & Checkout _(Step 4)_:** Addresses + Map Pin → Date & Slot Picker → Checkout Summary + Coupon + Notes/Photos
4. **Live Tracking & Payment _(Step 5–7)_:** Booking Detail → Provider Card → Live Map + ETA (OpenStreetMap/MapLibre) → Start/End OTP Display → Extra Work Approval Modal → Payment Confirm → PDF Invoice Download
5. **After Service & Safety _(Step 8, 10)_:** Rating & Review → Support Tickets → SOS Button → Notifications → Privacy/Export/Delete Account

### Partner App (`apps/partner`)

1. **Onboarding _(Step 1, 3)_:** Language Picker → OTP Login → Area & Category Setup → KYC Upload (Aadhaar, PAN, Bank, Address Proof) → Verification Status
2. **Jobs & Schedule _(Step 5)_:** Online/Offline Toggle → Nearby Jobs Feed → Job Detail & Atomic Accept → Schedule Calendar
3. **Execution _(Step 6)_:** Navigation Handoff + 10s Foreground GPS → Status Stepper (On the way → Arrived → Start OTP → Checklist → Before/After Photos → End OTP) → Add Rate-Card Extras → Offline Sync Indicator → SOS
4. **Earnings & Quality _(Step 7–8)_:** Earnings & Cash-Held Ledger → Weekly Payout History → Tier & Ratings → Support Tickets

### Admin Web Portal (`apps/admin`)

- **Shell:** Role-filtered sidebar (`super_admin`, `operations`, `support`, `finance`, `catalog`, `verifier`) + 2FA login (Step 10).
- **Modules:** Dashboard & Reports (CSV) · Areas/Pincodes · Catalog/Pricing/Rate Card/Checklists · Coupons & Banners · Provider KYC Queue (signed doc viewer) · Bookings & Call-in Creation · Unassigned Dispatch & Live Map · Payout Runs (CSV) & Cash Settlements & Refunds · Tickets & SOS Alerts & Review Moderation · Admin Users, Audit Logs & Settings.

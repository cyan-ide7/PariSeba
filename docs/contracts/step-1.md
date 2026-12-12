# Step 1 Contract Draft: Accounts and Login

**Status:** Locked (`@pariseva/shared` contract published)

**Goal:** Customers, providers, and admins can sign up and log in securely with OTP (mobile) or email/password (admin), role-based access control, token rotation, and audit logging.

---

## 1. Database Schema (Additive Prisma Migration)

All IDs are UUIDs. All timestamps are UTC. Existing `system_settings` table remains untouched.

| Table               | Key Columns                                                                                                                                                                                                                                                                            | Purpose                                          |
| ------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------ |
| `users`             | `id` (UUID PK), `phone` (unique, nullable), `email` (unique, nullable), `password_hash` (nullable, admins only), `primary_role` (`customer \| provider \| admin`), `status` (`active \| suspended`), `preferred_language` (`en \| hi \| bn`, default `en`), `created_at`, `updated_at` | Core identity across all 3 apps                  |
| `otp_requests`      | `id` (UUID PK), `phone`, `role` (`customer \| provider`), `code_hash`, `attempts` (default `0`), `expires_at`, `consumed_at` (nullable), `created_at`                                                                                                                                  | OTP verification + 5/hour/phone rate-limit check |
| `refresh_tokens`    | `id` (UUID PK), `user_id` (FK), `token_hash` (unique), `family_id` (UUID), `expires_at`, `revoked_at` (nullable), `created_at`                                                                                                                                                         | 30-day refresh token rotation & reuse detection  |
| `customer_profiles` | `user_id` (PK/FK), `full_name`, `email` (nullable), `gender` (nullable), `terms_accepted_at` (nullable), `updated_at`                                                                                                                                                                  | Customer profile & consent                       |
| `provider_profiles` | `user_id` (PK/FK), `full_name`, `email` (nullable), `onboarding_status` (default `draft`), `terms_accepted_at` (nullable), `updated_at`                                                                                                                                                | Basic partner profile (expanded in Step 3)       |
| `admin_roles`       | `id` (UUID PK), `user_id` (FK), `role` (`super_admin \| operations \| support \| finance \| catalog \| verifier`), `created_at`                                                                                                                                                        | Admin sub-roles (unique on `user_id, role`)      |
| `audit_logs`        | `id` (UUID PK), `actor_user_id` (FK, nullable), `actor_role`, `action`, `target_type`, `target_id` (nullable), `metadata` (JSONB), `request_id`, `created_at`                                                                                                                          | Immutable trail of admin actions                 |
| `feature_flags`     | `key` (PK), `enabled` (boolean), `description`, `updated_at`                                                                                                                                                                                                                           | Toggleable feature flags for on-hold items       |

---

## 2. Auth, Security & Interfaces

- **Tokens:**
  - **Access token:** JWT (`HS256`), `15m` expiry, payload `{ sub: userId, role: primaryRole, adminRoles: string[] }`.
  - **Refresh token:** Cryptographically random 48-byte hex string, stored as SHA-256 hash in `refresh_tokens`, `30d` expiry.
  - **Rotation:** `POST /v1/auth/refresh` revokes the used token and issues a new pair in the same `family_id`. Reusing an already-revoked token revokes the entire `family_id` and returns `401 TOKEN_REUSE_DETECTED`.
- **`SmsSender` interface:**
  - `sendOtp(phone: string, otp: string): Promise<void>`
  - Step 1 ships `DevLogSmsSender` (logs OTP via `pino` in `development`/`test`). Never returns OTP in the HTTP response.
- **OTP rules:**
  - `6`-digit numeric code, `5` minutes expiry, max `5` verification attempts per OTP, max `5` OTP requests per hour per phone number (`429 OTP_RATE_LIMITED`).
- **Seed script (`apps/api/prisma/seed.ts`):**
  - Creates initial `super_admin` user from env vars (`SEED_ADMIN_EMAIL`, `SEED_ADMIN_PASSWORD`) and default feature flags (`false`).

---

## 3. API Endpoints (`/v1`)

All errors follow `{ code, message, details }`.

### Public Mobile Auth

| Method & Path               | Request Body                                                         | Response (`200`)                                       | Error Codes                                                                                        |
| --------------------------- | -------------------------------------------------------------------- | ------------------------------------------------------ | -------------------------------------------------------------------------------------------------- |
| `POST /v1/auth/otp/request` | `{ phone, role: "customer" \| "provider" }`                          | `{ expiresInSeconds: 300, resendCooldownSeconds: 30 }` | `VALIDATION_ERROR`, `OTP_RATE_LIMITED` (`429`)                                                     |
| `POST /v1/auth/otp/verify`  | `{ phone, otp, role: "customer" \| "provider", preferredLanguage? }` | `{ accessToken, refreshToken, user, isNewUser }`       | `INVALID_OTP` (`401`), `OTP_EXPIRED` (`401`), `OTP_MAX_ATTEMPTS` (`429`), `USER_SUSPENDED` (`403`) |
| `POST /v1/auth/refresh`     | `{ refreshToken }`                                                   | `{ accessToken, refreshToken }`                        | `INVALID_REFRESH_TOKEN` (`401`), `TOKEN_REUSE_DETECTED` (`401`)                                    |
| `POST /v1/auth/logout`      | `{ refreshToken }`                                                   | `{ success: true }`                                    | `INVALID_REFRESH_TOKEN` (`401`)                                                                    |

### Authenticated User Profile (`Authorization: Bearer <accessToken>`)

| Method & Path  | Request Body                                                       | Response (`200`)                                            | Notes                                             |
| -------------- | ------------------------------------------------------------------ | ----------------------------------------------------------- | ------------------------------------------------- |
| `GET /v1/me`   | —                                                                  | `{ user, customerProfile?, providerProfile?, adminRoles? }` | Returns profile for caller's role                 |
| `PATCH /v1/me` | `{ fullName?, email?, gender?, preferredLanguage?, acceptTerms? }` | Updated `GET /v1/me` payload                                | Updates `users.preferred_language` & role profile |

### Admin Auth & Management

| Method & Path               | Access                      | Request / Query                                         | Response                                                                           |
| --------------------------- | --------------------------- | ------------------------------------------------------- | ---------------------------------------------------------------------------------- |
| `POST /v1/admin/auth/login` | Public                      | `{ email, password }`                                   | `{ accessToken, refreshToken, user, adminRoles }` (writes `ADMIN_LOGIN` audit log) |
| `GET /v1/admin/users`       | `super_admin`               | `?page=1&limit=20`                                      | `{ items: AdminUserSummary[], total }`                                             |
| `POST /v1/admin/users`      | `super_admin`               | `{ email, password, fullName?, roles: AdminSubRole[] }` | `201` `{ user }` (writes `ADMIN_USER_CREATED` audit log)                           |
| `PATCH /v1/admin/users/:id` | `super_admin`               | `{ status?, roles? }`                                   | `200` `{ user }` (writes `ADMIN_USER_UPDATED` audit log)                           |
| `GET /v1/admin/audit-logs`  | `super_admin`, `operations` | `?page=1&limit=20`                                      | `{ items: AuditLogEntry[], total }`                                                |

---

## 4. UI Screen Lock

### Customer App (`apps/customer`)

1. **Language Choice Screen** (shown on first launch, selectable anytime): English (`en`), Hindi (`hi`), Bengali (`bn`). Persists locally and syncs to `PATCH /v1/me`.
2. **OTP Login Screen**: Mobile number input (`+91` / 10 digits), DPDP terms & privacy checkbox, **Send OTP** button, 6-digit OTP input + **Verify & Continue**, resend countdown.
3. **Profile / Home Tab (Step 1 Shell)**: Displays greeting, phone number, editable `fullName`, `email`, optional `gender`, language switcher, and **Log out** button. Tokens stored in `expo-secure-store` on native (with `localStorage` fallback on web).

### Partner App (`apps/partner`)

1. **Language Choice Screen**: Same 3 languages, persisted locally & synced via `PATCH /v1/me`.
2. **OTP Login Screen**: Partner-branded mobile OTP login + partner terms consent.
3. **Partner Profile Screen (Step 1 Shell)**: Displays phone number, editable `fullName` & `email`, onboarding status badge (`Draft — KYC opens in Step 3`), language switcher, and **Log out** button.

### Admin Portal (`apps/admin`)

1. **Admin Login Page**: Email & password form with validation and error banner.
2. **Role-Based App Shell**: Sidebar showing only links permitted for the signed-in admin's `adminRoles` (e.g. `Admin Users` for `super_admin`; `Audit Logs` for `super_admin` / `operations`; placeholder sections clearly labeled for upcoming steps for `support`, `finance`, `catalog`, `verifier`), plus top bar with email, role badges, and **Log out**.
3. **Admin Users Page** (`super_admin` only): Table of admin users with role badges and status, plus **Create Admin** form/modal (`email`, `password`, `roles` checkboxes) and role/status toggle.
4. **Audit Log Page** (`super_admin`, `operations`): Table of recent audit entries (timestamp, actor, action, target, request ID).

---

## 5. Step 1 Done Checklist (from Implementation Plan)

- [ ] Customer and provider can sign up and log in on a phone/web via OTP
- [ ] Admin can log in and only sees what their role allows
- [ ] OTP rate limit (5/hr) and refresh token rotation are covered by automated tests
- [ ] Admin actions appear in `audit_logs`
- [ ] `npm run verify` passes

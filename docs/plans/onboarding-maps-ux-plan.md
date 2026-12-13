# Pariseva UX Plan: Maps (No Raw Lat/Lng), Login & Guided Onboarding

## 1. Current State Audit (What Is Implemented Right Now)

### A. Maps & Coordinates

- **Planned stack:** OpenStreetMap with MapLibre (`Pariseva Technical Implementation Plan.md`).
- **Currently implemented:** No visual map renderer or geocoding library is installed yet.
  - **Customer Checkout (`apps/customer/src/screens/CheckoutScreen.tsx`):** Exposes raw **Latitude** and **Longitude** text inputs (`addrLat`, `addrLng`) inside the Add Address form.
  - **Customer Live Tracking (`apps/customer/src/screens/BookingDetailSections.tsx`):** Subscribes to Socket.IO `/tracking` and displays raw numeric coordinates (`22.57260, 88.36390`) + ETA minutes instead of a visual map.
  - **Partner Active Job (`apps/partner/src/screens/ActiveJobPanel.tsx`):** Shows manual **Lat / Lng** input boxes for sending location pings, plus an external Google Maps link (`Linking.openURL`) for navigation.
  - **Admin Live Map (`apps/admin/src/pages/BookingsDispatchPage.tsx`):** Fetches `/v1/admin/live-map` and renders a text list of pins rather than an interactive map.

### B. Customer Login & Onboarding (`apps/customer/src/views.tsx`)

- Forces a full-screen **Language Choice** screen before seeing anything else.
- Displays developer badges (`Customer App · Step 0` / `Backend Health: OK`) prominently on login and every screen.
- Single-input OTP screen; after verifying OTP, drops straight into Home without collecting the user's name on first sign-up.

### C. Partner Login & Onboarding (`apps/partner/App.tsx`, `apps/partner/src/screens/KycOnboardingScreen.tsx`)

- Displays developer chrome (`Partner App · Step 0`, `Backend Health: OK` pill) on login.
- **All-in-one-page KYC wall:** Dumps 4 heavy sections onto one long scroll view (Pincode input → Categories → Bank Account/IFSC/UPI → 4 KYC document uploads + Terms).
- **Area selection friction:** Partners must type 6-digit pincodes one by one instead of browsing/tapping available service areas (`GET /v1/areas` or searchable list); saved areas display truncated UUID prefixes (`1a2b3c4d…`).
- **Missing basic info step:** Partner's **Full Name** is separate in the `Profile` tab instead of step 1 of onboarding ("giving their info").
- **Developer artifacts in UI:** Exposes `"Upload Sample"` buttons on KYC document cards and keeps the full upload form visible even while `onboardingStatus` is `submitted` or `under_review`.

---

## 2. UX Research Summary (Best-in-Class App Patterns)

1. **Zero Visible Coordinates (Hide Lat/Lng Completely):**
   - **Address Entry:** Use **"Use Current Location" (GPS)** + **Search Locality/Pincode** (OpenStreetMap Nominatim geocoding) + **Draggable Center-Pin Map**. Users only type _House/Flat No._, _Street/Society_, and _Landmark_—coordinates are saved invisibly in the background.
   - **Live Tracking:** Render an interactive OpenStreetMap view showing the **customer home pin**, **moving partner marker**, and human-friendly **ETA + status** (e.g., _"Ravi is 8 mins away"_), never raw decimals.
   - **Partner Pings:** Capture GPS automatically via `expo-location` (or `navigator.geolocation` on web) while `on_the_way`, with zero coordinate text boxes.

2. **Frictionless Customer Login & First-Time Setup:**
   - Clean branded welcome card with an inline **language pill** (`EN | हि | বাং`) in the corner—no blocking pre-login language wall.
   - Split 6-digit **OTP box UI** with auto-focus, clear countdown timer, and instant `"Edit number"` link.
   - **1-step First-Time Welcome** (`isNewUser === true`): Ask only for **Full Name** (and optional referral/address) in a friendly 10-second modal/card before entering Home.

3. **Guided Multi-Step Partner Onboarding Wizard (Progressive Disclosure):**
   - Break the giant KYC page into **4 focused steps with a progress bar** (`Step 1 of 4` → `Step 4 of 4`):
     1. **About You:** Full Name, preferred language, and work skills/categories (large visual cards).
     2. **Work Area:** Pick from active cities/towns/villages (browseable list + pincode search + `"Detect my area"` via GPS/Nominatim), showing human-readable area names.
     3. **Bank / Payout Details:** Account Holder, Account Number, IFSC (with inline format check & helper text explaining why: _"Used for weekly bank payouts"_), and optional UPI ID.
     4. **ID & Verification Upload:** Clean checklist of 4 cards (Aadhaar, PAN, Address Proof, Bank Proof) with photo tips, masked ID number field, progress counter (`2 of 4 uploaded`), and Partner Terms consent.
   - **Post-Submission Status Screen:** When `onboardingStatus` is `submitted` or `under_review`, show a calm verification tracker (_"Application Submitted — Under Review"_) with per-document status pills, only expanding re-upload if an item is `rejected` (highlighting the exact rejection reason).

---

## 3. Implementation Plan

### Phase 1: Backend & Shared Contract Additions (Additive Only)

1. **Public/Provider Active Areas Endpoint:**
   - Add `GET /v1/areas` (returns active `ServiceArea[]` with pincodes) in `apps/api` + `listActiveAreas()` in `@pariseva/shared` so Partner Onboarding and Customer App can show clickable area names instead of UUIDs or blind pincode typing.
2. **Backend Geocoding Proxy (Optional/Recommended for Rate-Limit Safety):**
   - Add `GET /v1/geo/search?q=...` and `GET /v1/geo/reverse?lat=...&lng=...` in `apps/api` calling OpenStreetMap Nominatim (with proper `User-Agent` header + in-memory cache), keeping client code clean and respecting Nominatim's rate policy.

### Phase 2: Map & Automatic Location Layer (Zero Lat/Lng in UI)

1. **Install cross-platform location & map packages:**
   - `expo-location` for automatic GPS on Android/iOS/Web (no manual coordinate inputs).
   - Cross-platform map component (`MapView.web.tsx` using OpenStreetMap `leaflet` / `maplibre-gl` for Web/Admin, and native-safe interactive OpenStreetMap WebView/MapLibre view for Expo Go & dev builds so it works everywhere without crashing Expo Go!).
2. **Customer Address Picker (`apps/customer`):**
   - Replace `addrLat` / `addrLng` text inputs with **"Use Current Location"** + **Place Search** + **Interactive Map Pin**, auto-filling pincode/street from reverse geocoding while keeping `lat`/`lng` invisible.
3. **Customer Live Tracking (`apps/customer`) & Admin Live Map (`apps/admin`):**
   - Replace raw `lat, lng` text in `LiveTrackingCard` and Admin `BookingsDispatchPage` with the OpenStreetMap live marker + ETA card.
4. **Partner Background/Foreground Ping (`apps/partner`):**
   - Remove `latInput` / `lngInput` boxes from `ActiveJobPanel.tsx`; read GPS automatically via `expo-location` / browser Geolocation with a friendly `"Location sharing active"` indicator.

### Phase 3: Customer Login & Welcome Polish (`apps/customer`)

1. Move language selection to an inline top-right pill (`EN / हि / বাং`) on the Login screen (still saving choice locally & syncing via `PATCH /v1/me`), eliminating the mandatory blocker screen.
2. Hide developer `Backend Health: OK` / `Step 0` badges behind a small `"Dev Info"` toggle or footer debug indicator so the login feels consumer-grade.
3. Upgrade OTP input to a clean 6-box/large-digit code entry with auto-submit and clear inline errors.
4. Add a quick **"What's your name?"** first-time screen when `isNewUser === true` (if `fullName` is still default/empty).

### Phase 4: Partner Login & 4-Step Guided Onboarding Wizard (`apps/partner`)

1. Clean consumer-grade Partner Login with inline language pill (`EN / हि / বাং`), benefit highlights (_"Weekly bank payouts · Flexible hours · Nearby jobs"_), and clean OTP flow.
2. Replace single-page `KycOnboardingScreen.tsx` with a **4-step wizard** (`WizardProgressHeader` + Next/Back buttons + auto-save per step):
   - **Step 1 — Personal & Skills:** Full Name (`PATCH /v1/me`) + Skill Category cards.
   - **Step 2 — Work Areas:** Search/tap active areas from `GET /v1/areas` + pincode check (no UUID chips).
   - **Step 3 — Payout Account:** Bank Account + IFSC + UPI with clear validation & trust micro-copy.
   - **Step 4 — KYC Documents & Terms:** Clean upload cards (hide `"Use Sample"` behind `__DEV__` or remove from main CTA), ID input, and Terms acceptance.
3. Add a dedicated **Verification Status Screen** for `submitted` / `under_review` / `rejected` states so partners clearly see progress and only fix rejected documents.

### Phase 5: Verification

- Update Vitest suites across `@pariseva/shared`, `@pariseva/api`, `@pariseva/customer`, `@pariseva/partner`, and `@pariseva/admin`.
- Run `npm run verify` and visually test all 3 web apps (`5173`, `8081`, `8082`) end-to-end.

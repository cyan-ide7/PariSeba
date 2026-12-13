# Pariseva Action Plan: Marketplace Transparency, Vendor Listing & Job Flow

## 1. Benchmark Research (Urban Company, Pronto, TaskRabbit & Uber)

| Platform                | How Vendors / Services Are Listed                                                                                          | Pre-Booking & Post-Booking Transparency                                                              | What We Should Adopt for Pariseva                                                                                                                                                     |
| ----------------------- | -------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Urban Company**       | Standardized service catalog with fixed pricing; algorithmic dispatch to verified pros.                                    | Post-assignment card shows verified badge, rating, jobs completed, and arrival OTP.                  | Keep standardized catalog pricing & Start/End OTPs, but surface provider experience & reliability upfront too.                                                                        |
| **Pronto**              | Address-first availability, instant vs scheduled slots, localized hub dispatch, and seamless backup reassignment on delay. | Clear ETA countdown, background-verified profile, live map tracking, and zero-friction reassignment. | Show provider's origin zone/hub + live tracking + easy **"Request Different Provider"** safeguard.                                                                                    |
| **TaskRabbit**          | Lists multiple available local professionals for a task sorted by distance, rating, and completed jobs.                    | Customer sees _who_ is available in their area and their track record _before_ confirming.           | Let customers view eligible active providers in their area/slot (with origin locality, experience, reliability) OR pick _"Any Available / Fastest Match"_.                            |
| **Uber (Driver Offer)** | Deterministic upfront trip card: **Earnings**, **Pickup Distance + Minutes**, **Origin/Area**, and **Rider Rating**.       | Driver sees exact distance & net payout before tapping Accept.                                       | Give Pariseva partners a deterministic Job Offer Card showing **Distance (km)**, **Job Locality**, **Customer Total**, **Platform Fee**, and **Net Partner Payout** before accepting. |

---

## 2. Consolidated Action Points (For Decision Before Implementation)

### A. Streamline Checkout & Payment (Remove Coupons)

1. **Remove Coupon / Offer Sections:**
   - Remove the coupon input & offer chips from Customer Cart/Checkout (`CartScreen.tsx`, `CheckoutScreen.tsx`) and remove `Coupons` from Admin Portal navigation/pages.
   - Keep direct **Pay After Service (Cash / UPI exchange between customer & partner)** with no online payment gateway.

### B. Job Start & End OTP Visibility on Arrival

2. **Persist Encrypted OTPs & Reveal at the Right Stage:**
   - Encrypt and store `startOtp` & `endOtp` on the `bookings` row (or generate on status transition) instead of storing only one-way hashes—currently `GET /v1/bookings/:id` cannot return them after initial booking creation.
   - Return `startOtp` in `GET /v1/bookings/:id` (and emit `booking:status` via Socket.IO) as soon as the partner marks **`Arrived`**, and `endOtp` when **`In Progress`**, displaying it prominently in the Customer App.

### C. Partner Availability Lock & Deterministic Job Cards

3. **Lock Online/Offline Toggle During Active Jobs:**
   - Block switching **Offline** in both `POST /v1/provider/online` and the Partner App UI whenever the partner has any active booking (`assigned`, `on_the_way`, `arrived`, or `in_progress`).
   - Only allow going offline when the partner has **no active/pending accepted jobs** (or after declining open offers).
4. **Deterministic Partner Job Preview (Before Accepting):**
   - Enrich `GET /v1/provider/jobs` and `JobsFeedScreen.tsx` so every job card clearly shows upfront before clicking **Accept**:
     - **Distance from partner** (calculated via Haversine from partner's last GPS/area to customer address, e.g., `3.4 km away`)
     - **Job locality & landmark** (e.g., `Salt Lake Sector V · Near Webel More`)
     - **Transparent payout breakup:** Customer Total (`₹X`), **Platform Fee / Commission (`-₹Y`)**, and **Net Partner Earning (`₹Z`)**.

### D. Customer Transparency: Multiple Vendors, Origin, Experience & Reliability

5. **List Available Providers & Show Experience/Reliability Before Booking:**
   - Add `GET /v1/catalog/providers?areaId=...&categoryId=...&slotDate=...&slotStart=...` returning eligible active providers in that area/category, ranked deterministically by **reliability/rating & proximity**:
     - **Display name & tier badge** (`Bronze`, `Silver`, `Gold`)
     - **Experience:** total `completedJobs` (e.g., `48 jobs completed`)
     - **Reliability:** `avgRating` (e.g., `4.8 ★`) + completion/reliability %
     - **Origin locality & distance:** where they are coming from (e.g., `From Salt Lake · ~3.2 km away`)
   - In Cart/Checkout, let the customer either **pick a specific preferred provider** from the list (dispatching first to them) OR choose **"Fastest Available (Auto-Assign)"**.
6. **Show Provider Origin & Track Record After Assignment:**
   - Enrich `BookingDetail.providerInfo` (`GET /v1/bookings/:id`) with `originAreaName`, `distanceKm`, `completedJobs`, `reliabilityScore`, `avgRating`, and `tier`.
   - Show clearly on the Customer Booking Detail card: _"Coming from Salt Lake (3.2 km away) · 48 jobs done · 98% reliable"_, plus live OpenStreetMap tracking once `on_the_way`.

### E. Post-Booking Flexibility (Reschedule, Cancel, or Different Provider)

7. **Customer Reassignment Request ("Different Provider"):**
   - Add `POST /v1/bookings/:id/reassign-request` (allowed before `in_progress`) so a customer can request a **different service provider** (or reschedule to a different provider/slot), releasing the current assignment, re-opening dispatch to other providers (excluding the previous one if requested), and notifying both parties.
   - Keep **Reschedule** and **Cancel** actions clearly accessible alongside **Request Different Provider** in Customer Booking Detail.

# Pariseva: Real-World End-to-End Product Workflow (Urban Company Model)

This document explains how a real on-demand home-services marketplace works from **Day 0 setup** to **after-service payout**, and how all three apps (**Admin Portal**, **Customer App**, **Partner App**) move step by step.

---

## High-Level Journey

```mermaid
flowchart LR
    A["1. Admin Setup (Areas, Catalog, Slots)"] --> B["2. Partner Onboards & Gets Verified"]
    B --> C["3. Customer Browses & Books Slot"]
    C --> D["4. Dispatch Sends Job to Nearby Partners"]
    D --> E["5. First Partner Accepts (Atomic Lock)"]
    E --> F["6. Live Tracking, Start OTP & Checklist"]
    F --> G["7. End OTP, Cash/UPI Pay & GST Invoice"]
    G --> H["8. Ratings, Support & Weekly Payout"]
```

---

## Stage 1: Admin Portal — Setting Up the Marketplace (Before Launch)

Nothing works until the **Admin Team** sets the rules of the city/town:

1. **Service Areas & Pincodes (`catalog`):**
   - Admin creates areas (e.g., _Kolkata Central_) and maps serviceable pincodes (`700001`, `700019`), with an on/off launch switch per area.
2. **Catalog & Pricing (`catalog`):**
   - Admin creates categories (_AC Repair_, _Plumbing_, _Deep Cleaning_), services, variants/add-ons, inclusions/exclusions, FAQs, GST %, visiting charge, and platform commission %.
   - Admin sets area-specific prices and a **Rate Card** for extra parts/work (so partners can't overcharge).
3. **Time Slots & Checklists (`operations` / `catalog`):**
   - Admin sets working hours, slot length (e.g. 60 mins), and max bookings per slot per area.
   - Admin creates quality checklists per service (e.g., _Check gas pressure_, _Clean filter_, _Test cooling_).

---

## Stage 2: Partner App — Onboarding, KYC & Going Online

How a technician/vendor joins and becomes eligible to receive jobs:

1. **Quick Sign-Up:** Partner enters mobile number → verifies 6-digit OTP.
2. **4-Step Guided Wizard:**
   - **Step 1 (Identity & Skills):** Enters full name and selects skills/categories (e.g., _Plumbing_).
   - **Step 2 (Work Zones):** Selects active areas/towns where they can travel.
   - **Step 3 (Payout Account):** Enters Bank Account, IFSC, and optional UPI ID for weekly payouts.
   - **Step 4 (KYC Upload):** Uploads Aadhaar, PAN, Address Proof, Bank Proof, and accepts Partner Terms.
3. **Admin Verification (`verifier`):**
   - Admin opens the **Onboarding Queue**, views encrypted documents via short-lived links, and clicks **Approve** (or **Reject with reason** → partner gets a push notification and fixes only that document).
   - Once approved and activated, the partner switches from `Submitted` → **Active**.
4. **Go Online:** Partner flips the **Online / Available** toggle in the Partner App to start receiving live job alerts.

---

## Stage 3: Customer App — Discovery, Pinning Address & Checkout

How the customer moves screen by screen to book a service:

1. **First Launch & Login:**
   - Customer opens the app → enters phone number (with inline `EN / हि / বাং` language pill) → enters OTP → on first sign-up, enters their name (_"What should we call you?"_).
2. **Serviceability & Browsing (Home):**
   - Customer enters pincode or uses current location → sees banners, categories, offers (`WELCOME10`), or searches (in English or local language).
   - Taps a service → sees what's included/excluded, FAQs, picks options/add-ons, sees live price, and taps **Book Now**.
3. **Address Picker (No Lat/Lng Shown):**
   - Customer taps **Use Current Location**, searches their street/locality, or drags the map pin to their building → enters _Flat/House No._ and _Landmark_ → saves address.
4. **Slot & Checkout:**
   - Customer picks a date and an available time slot (backend checks real capacity so two people can't double-book the last slot).
   - Applies coupon, adds special instructions/photos, reviews transparent price breakup (Base + Visiting Fee − Discount + GST), and taps **Place Booking**.
   - Booking starts in status **`Requested`**.

---

## Stage 4: Matching & Dispatch — Who Gets the Job?

1. **Automatic Fan-Out:**
   - The backend (`pg-boss` queue) finds partners who are: **Active (KYC approved)** + **Online** + **Match the category & area** + **Free in that time slot**.
   - Sends a push notification and places the job in their **Nearby Jobs** feed.
2. **First-to-Accept Wins:**
   - The first partner who taps **Accept Job** locks the booking via one atomic database update (`Assigned`). All other partners see it disappear immediately.
   - If nobody accepts within the timeout, the job moves to the Admin **Unassigned Queue**, where an **Operations Manager** assigns a partner manually.
3. **Customer Sees Who Is Coming:**
   - Customer gets a push notification and sees the partner's **name, rating, tier badge (Bronze/Silver/Gold), a Call button**, and a **4-digit Start OTP** (plus End OTP later).

---

## Stage 5: Job Execution & Live Tracking (In the Field)

How both apps stay in sync while the job happens:

1. **Partner Leaves (`On the way`):**
   - Partner taps **Start Trip** and opens Google Maps navigation.
   - Partner App silently sends GPS pings every 10 seconds in the background; Customer App shows the partner moving on the **OpenStreetMap Live Tracking** screen with an ETA (_"~8 mins away"_).
2. **Arrival & Start (`Arrived` → `In Progress`):**
   - Partner arrives, taps **Arrived**, asks the customer for the **4-digit Start OTP**, and enters it to start the job (proves the partner is physically at the customer's door).
3. **Work, Checklists & Extra Parts:**
   - Partner takes **Before** photos, completes the service checklist, and—if extra parts/work are needed—adds items from the approved **Rate Card**.
   - Customer gets an instant prompt in their app to **Approve** or **Reject** the extra charge before it's added to the bill.
   - _(If mobile signal drops inside a basement/apartment, Partner App queues status updates offline and syncs automatically when signal returns.)_
4. **Safety (SOS):**
   - Either side can tap **SOS** during an active job, raising an instant alert with location in the Admin Portal.
5. **Completion (`Completed`):**
   - Partner takes **After** photos and enters the customer's **4-digit End OTP** to close the job.

---

## Stage 6: Payment, GST Invoice, Ratings & Payouts

1. **Pay After Service:**
   - Customer pays the partner via **Cash** or **UPI**.
   - Partner marks payment collected in the Partner App; Customer taps **Confirm Payment** in the Customer App.
   - Backend generates a **PDF GST Invoice** and emails it to the customer.
2. **Balanced Ledger:**
   - Every rupee (paise) is recorded in a double-entry ledger: _Total Paid_, _GST_, _Platform Commission_, _Partner Earning_, and _Cash Held by Partner_.
3. **Ratings & Support:**
   - Customer rates the service and partner (1–5 stars + comment). A nightly job updates the partner's tier (**Bronze → Silver → Gold**).
   - If anything went wrong, customer or partner raises a **Support Ticket**; Admin (`support`) replies, triggers a manual refund, schedules a free re-service, or warns/suspends the partner.
4. **Weekly Partner Payouts (`finance`):**
   - Every week, the Finance Manager runs a **Payout Batch**: calculates `Partner Earnings − Commission − Cash Already Collected`, exports the bank transfer CSV, transfers money to the partners' bank/UPI accounts, and marks the payout **Paid** with the bank reference.

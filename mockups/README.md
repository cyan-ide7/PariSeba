# Pariseva — Simple Modern Icon System & Mockup Pages (`mockups/`)

A cohesive, **simple modern** SVG icon pack (`24×24` grid, uniform `1.8px` rounded strokes with subtle `0.12–0.18` duotone fills and solid `#FD6B22` active variants) wired into all three interactive mockup pages.

## Mockup Pages (Open Directly in Any Browser)

- **Customer App:** [shifty-customer-app.html](./shifty-customer-app.html) (OTP Login, Home Catalog, Service Detail, Cart & Slot, Checkout & Pro, Bookings & Live Tracking, Support, Profile)
- **Partner App:** [shifty-partner-app.html](./shifty-partner-app.html) (Login & 4-Step KYC, Jobs & Execution, My Services & Guardrails, Weekly Schedule, Earnings & Support, Profile)
- **Admin Console:** [shifty-admin-console.html](./shifty-admin-console.html) (Dashboard & Reports, Areas & Catalog, Providers & KYC, Bookings & Live Map + SOS, Finance & Payouts, Support & Ratings, Admin Users & Audit)
- **Icon Showcase:** [icon-showcase.html](./icon-showcase.html) (Preview all `61` SVG assets, toggle `20px` / `24px` / `32px`, filter by app, copy SVG)

## Using in `apps/customer`, `apps/partner`, and `apps/admin`

- **Admin (`apps/admin`):** Import `.svg` files directly via Vite or inline as React components.
- **Customer & Partner (`apps/customer`, `apps/partner`):** Install `react-native-svg` (`npx expo install react-native-svg`) and render these paths inside a shared `<ParisevaIcon />` component.

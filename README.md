# LEE ARDHIEEN URBAN RESIDENCE — Booking Website Prototype

Elegant minimalist responsive booking website.

## Booking packages
- Transit 3, 4, 6, 8, and 10 hours
- Per malam (checkout time is set by admin during approval)
- 24 hours (checkout is calculated exactly 24 hours after check-in)

## Current behavior
- Select a package from the cards or booking form.
- Select check-in date and time.
- Automatically calculate checkout for hourly and 24-hour packages.
- For per malam, show that checkout time is set by admin during approval.
- Show a reservation summary and send a reservation request to WhatsApp.

## Important limitations
This is a front-end prototype. It does not yet read live room inventory/rates from Supabase, create reservations in ARTHA PMS, support admin approval in the dashboard, or process Midtrans/manual-transfer payments. Those require secure backend/API integration and a reviewed database migration. Do not add Supabase service-role or Midtrans server keys to browser code.

## Run locally
Open `index.html` in a browser or deploy the folder to a static hosting provider.

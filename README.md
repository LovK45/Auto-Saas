# AutoPilot — Growth OS

AutoPilot is a browser-first business growth workspace for planning campaigns, drafting marketing content, organizing leads, tracking business activity, and connecting paid plans.

## Current architecture

- Static HTML, CSS, and JavaScript frontend.
- Browser-first workspace persistence for local workflows.
- Optional Supabase integration for authentication and cross-device data.
- Stripe subscription checkout and billing portal are invoked through secured Supabase Edge Functions; secret keys must remain server-side.
- Optional provider integrations are configured separately and must be tested before being described as live.

## Pricing currently shown in the product

- Free: $0
- Pro: $19/month or $149/year
- Business: pricing and entitlements to be finalized before public launch.

## Phase 1 — foundation

- Existing single-page workspace and feature navigation retained.
- White-first design system added as a dedicated stylesheet so the original application stylesheet remains intact.
- Responsive layout and reduced-motion support retained/strengthened.
- Keyboard focus states added for interactive controls.
- Billing remains configuration-dependent; no checkout is represented as live until the server functions and Stripe account are configured and verified.

## Local preview

This is a static site. Open `index.html` in a local static web server or deploy the repository root to a static host. No build step is required for the current frontend.

## Configuration and security

1. Configure Supabase URL and public anon key in the existing browser-safe configuration file only.
2. Apply and verify the Supabase migrations before enabling account-based features.
3. Deploy the Stripe Edge Functions using server-side Stripe secrets stored in Supabase secrets.
4. Configure real Stripe Price IDs and verify test-mode checkout, webhook signature handling, subscription updates, and billing portal access before enabling production checkout.
5. Never put Stripe secret keys, service-role keys, SMTP passwords, or other private credentials in frontend files or Git.

## Release status

This repository is under phased development. A successful GitHub commit is not a production release. Production readiness requires end-to-end testing of authentication, data isolation, billing, exports, email delivery, integrations, mobile layouts, accessibility, and deployment. Hostinger deployment and live Stripe activation are separate release gates and must be verified before launch.

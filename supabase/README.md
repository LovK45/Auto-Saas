# Supabase backend setup

This repository's frontend is hosted as static files. The schema in `schema.sql` is a database foundation only; it does not provision a Supabase project or connect the current browser dashboard automatically.

## Configure Supabase
1. Create a Supabase project.
2. Run `schema.sql` in the Supabase SQL Editor.
3. Configure Supabase Auth and allow the exact deployed site origin in redirect settings.
4. Keep the service-role key private. Never put it in `index.html`, `app.js`, GitHub Pages, or any public repository file.

## Security model
The tables use Supabase Row Level Security and `auth.uid()` owner checks. Purchases are readable by their owner, but the browser must not be allowed to write purchase rows. A verified Stripe webhook should be the only writer. Do not grant access based on a checkout success URL or a client-side flag.

## Frontend authentication status
The Connections screen loads the Supabase JS v2 browser client and supports email/password account creation and sign-in. The public anon key is intended for browser use with correctly configured Row Level Security. Configure the deployed site URL and email-confirmation redirect URLs in Supabase Auth. If email confirmation is enabled, users must confirm before signing in. The app reports connection/session state and provides explicit backup/restore actions. Routine edits are not automatically synchronized.

## Still required before production
- Deploy authenticated Edge Functions for AI generation and checkout creation.
- Deploy a Stripe webhook that verifies the raw request signature and records paid sessions idempotently.
- Supabase email/password sign-up, sign-in, session persistence and sign-out controls are now present in the frontend. Configure the project URL and public anon key in Connections.
- The Connections screen now offers explicit cloud backup and restore using `workspace_snapshots`. The snapshot is private to the signed-in user through RLS. Back up local records manually; restore replaces the current browser records after confirmation. Routine CRUD still runs locally between backups, so this is manual snapshot sync rather than live multi-device synchronization.
- Add per-user AI quotas, request throttling, spend limits, monitoring, backups, and abuse protection.
- Add an email delivery provider and social publishing APIs only after consent, unsubscribe, account authorization, and provider review flows are implemented.

No provider is live merely because this folder exists. Use Stripe test mode and verify webhook events before accepting real payments. Traffic and revenue are not guaranteed.


## Current CRM and email sequence scope

- The browser-local CRM supports contact search, status filtering, tag filtering, editable status/tags/internal notes, and CSV export of those fields.
- The sequence planner saves a trigger label and up to two drafted email steps with a configured delay. It is a planning tool only: there is no enrollment engine, scheduler, delivery provider, unsubscribe processor, or send tracking yet.
- CRM records and sequence plans are included in manual workspace snapshot backups. This is not automatic row-level cloud sync.


## Visual automation designer scope

- Workflow definitions are stored in the browser workspace with a trigger label, optional contact condition, ordered action steps, and optional per-step delay metadata.
- Users can mark a workflow as ready or pause it. This is a local readiness flag only; it does not register a server-side trigger or execute actions.
- The test bench evaluates the selected contact condition locally and writes an explicitly labelled simulation record. It does not modify contacts, send email, create tasks, wait for delays, or call external services.
- Workflow definitions and simulation history are included in manual workspace snapshots. A production execution service still needs authenticated server-side event intake, durable job storage, a scheduler/queue, idempotency, retry handling, audit logs and provider integrations.


## Local workflow event bridge

Enabled workflows now listen to two supported browser-local events: creation of a permission-confirmed lead and addition of a contact tag. Conditions are evaluated against that contact. Zero-delay actions can add a contact tag, create a local follow-up task, create a local email draft, record workspace activity, or create a local admin notification. These actions run only in the active browser session and are not a distributed automation service. Steps with a configured delay are recorded as pending and are not executed because there is no scheduler. Purchase and campaign triggers remain design-only until trusted server-side event sources are integrated. The browser must not be treated as a secure source of payment events.


## Tasks and notification inbox

- The Tasks & Alerts workspace view supports local task creation, optional CRM contact association, due dates, priority, notes, completion/reopening, filtering and deletion.
- The notification inbox supports unread counts, mark-one-read, mark-all-read and clearing read or individual alerts.
- Tasks and notifications created by enabled local workflow actions appear in these views. Records remain browser-local and are included in manual workspace snapshots; they are not cross-device synchronized except through manual snapshot backup/restore.
- Due-date overdue counts use the browser's current date. No background reminders or push notifications are scheduled.


## Content calendar

- The Content Calendar stores planned content with title, date, platform, content type and a caption/production brief.
- Entries can be filtered, marked published/reopened, copied as text, deleted and exported as CSV. Published status is user-managed and is not verified against a social platform.
- This module is a planning queue only. It does not publish, schedule posts with providers, upload media, or send email. Calendar data is included in manual workspace snapshots; no automatic cloud sync is implemented.


## Unified business timeline

The Business Timeline derives a chronological activity view from existing local activity records, lead creation timestamps, task creation/completion timestamps, content calendar creation timestamps, notifications and workflow history. It supports category filtering, text search and CSV export. It does not create a separate audit database, guarantee immutable audit history, or add events retroactively where source records lack timestamps. It remains browser-local and is included in the existing manual workspace snapshot through its source records.


## Campaign performance reporting

Campaign performance stores manually entered reporting snapshots on each local campaign: impressions, clicks, conversions, ad spend, recorded revenue, and a source/period note. The dashboard calculates click-through rate, conversion rate, cost per conversion and return on ad spend, plus aggregate totals and CSV export. Values are user-entered and are not imported from ad networks, analytics providers or payment processors. Recorded revenue is not verified payment data. This module does not claim attribution accuracy and does not count general affiliate clicks as campaign clicks. Performance snapshots are included in campaign objects in the existing manual workspace backup.


## First-party UTM lead attribution

The lead form has a separate, unchecked attribution-consent control; it is distinct from permission to store/contact the person. When the operator confirms that separate consent, a new lead can retain the first-touch UTM source, medium, campaign, content and term values from the current browser session. The first-touch values are held in session storage and are not refreshed on subsequent tagged page visits in that session. The Campaign Performance view groups consented attributed leads by source/medium/campaign. These are lead counts only, not purchases or verified revenue. No fingerprinting, third-party analytics tags, cross-device stitching or ad-network import is performed. Attribution is available only when the visitor arrives with UTM parameters and the lead is entered in the same browser session. Existing leads are not retroactively attributed. UTM values are user-controlled and can be inaccurate. The workspace remains browser-local until the user manually backs up to Supabase; lead attribution fields are included in that snapshot because they are part of each lead record.

The left feature navigation is independently scrollable on desktop and mobile; the workspace footer remains visible while the feature list scrolls.


## Lead outcome tracking

CRM users can manually mark a lead as converted or undo that mark. Conversion timestamps and the explicit `manual_lead_conversion` type are saved on the lead record, included in CSV exports and manual workspace snapshots, and shown as a separate count in the consented UTM attribution report. These marks are operator-entered lead outcomes only; they do not create purchase records, verify Stripe payments, add revenue, or alter campaign performance revenue/ROAS. The business timeline records conversion marks. New lead creation timestamps are recorded for timeline reporting.


## Verified Stripe purchase ledger (Edge Function)

The repository now includes a signed-webhook handler at `functions/stripe-webhook/index.ts` and an additive migration at `migrations/20261031_verified_stripe_purchases.sql`.

### Required deployment sequence
1. Apply the original `schema.sql` if it has not already been applied.
2. Apply `migrations/20261031_verified_stripe_purchases.sql` in the Supabase SQL Editor.
3. Deploy the Edge Function from this repository folder:
   `supabase functions deploy stripe-webhook --no-verify-jwt`
4. Set function secrets in Supabase (never in the frontend or GitHub Pages):
   - `STRIPE_SECRET_KEY`
   - `STRIPE_WEBHOOK_SECRET`
   - `SUPABASE_URL`
   - `SUPABASE_SERVICE_ROLE_KEY`
5. In Stripe test mode, create a webhook endpoint pointing to the deployed function URL. Subscribe to `checkout.session.completed`, `checkout.session.async_payment_succeeded`, `checkout.session.async_payment_failed`, and `charge.refunded`. Copy the endpoint signing secret into `STRIPE_WEBHOOK_SECRET`.
6. Send test events and verify rows/statuses in the Supabase database before switching any real payment flow on.

### Checkout metadata contract
A trusted checkout-creation endpoint must set these Stripe Checkout Session metadata fields: `owner_id`, `workspace_id`, and `product_key`. The webhook checks that the workspace belongs to the stated authenticated owner before recording a session. Do not let an untrusted browser choose arbitrary owner metadata; the checkout-creation endpoint must derive owner identity from the verified Supabase access token and validate workspace ownership. Existing manually pasted Stripe Payment Links are not automatically connected to this ledger and may not supply the required metadata.

### Security and scope
- The handler verifies the exact raw request body with Stripe's signature before reading event data.
- Event IDs are reserved to prevent duplicate processing; failed processing releases the reservation so Stripe retries can be handled.
- Purchase rows are written with the Supabase service-role key inside the Edge Function only. Browser roles retain owner-scoped read access and cannot write purchases.
- Checkout sessions are recorded as paid only when Stripe reports `payment_status=paid`; asynchronous failures are recorded as failed. Refund events update the linked payment intent and refunded amount.
- The current static app does not yet create trusted Checkout Sessions, display a live verified-sales dashboard, grant customer entitlements, or reconcile disputes/chargebacks. Do not treat a payment-link redirect, local conversion mark, or client-side flag as proof of payment.
- Test the webhook and confirm owner/workspace isolation before production use. This code has been structurally reviewed here but not deployed against a live Supabase or Stripe account.


## Authenticated one-time Checkout creation

A second Edge Function now lives at `functions/create-checkout/index.ts`. It requires a valid Supabase user session, confirms that the requested workspace belongs to that user, and looks up a server-managed Stripe Price ID. The browser cannot send an amount or redirect URL to override the configured price or return destination.

### Additional setup
1. Apply `migrations/20261031_stripe_product_catalog.sql` after the verified-purchases migration.
2. Deploy with `supabase functions deploy create-checkout` (JWT verification remains enabled).
3. Set Edge Function secrets: `STRIPE_SECRET_KEY`, `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, and `APP_BASE_URL` (the exact HTTPS origin of the deployed static app).
4. Insert one `stripe_products` row per sellable item using the authenticated owner's workspace ID, a stable `product_key`, the Stripe Price ID created in Stripe Dashboard, and `active=true`. The table has no browser grants or policies; manage it through trusted admin tooling or the Supabase SQL Editor.
5. The signed webhook described above must also be deployed and configured. Checkout metadata is populated by this function and validated again by the webhook.

The frontend is not yet wired to call this function, and the static local product catalog does not provision Stripe Prices or rows in `stripe_products`. Do not assume checkout is available until the database migrations, secrets, Stripe Price records, both Edge Functions, and webhook endpoint are configured and tested in Stripe test mode. Do not switch to live mode until successful, failed, duplicate, and refund test cases have been verified.


## Verified sales dashboard and checkout UI

The Products & Sales screen now loads the authenticated owner's purchase ledger from Supabase after sign-in and refresh. It displays verified paid order count, gross amount, refunded amount, net paid amount, and the latest 250 purchase records with customer email, product key, payment state, amounts, and timestamps. Totals are grouped by currency rather than incorrectly adding unlike currencies together.

The screen can create the owner's first workspace if needed, display the workspace/owner IDs for trusted product-catalog setup, and invoke the authenticated `create-checkout` Edge Function for a local catalog item. The local item's numeric ID is used as its `product_key`; a matching active `stripe_products` row and Stripe Price ID must be inserted by an administrator. Checkout remains unavailable until both functions, both migrations, secrets, and Stripe webhook configuration are deployed. The dashboard is not live until Supabase is configured and the user signs in. No customer entitlement or digital delivery is automatically provisioned.


## Private customer digital delivery

The `purchase_entitlements` migration adds a private `customer-deliveries` Storage bucket and server-only entitlement records. Configure each active `stripe_products` row with `delivery_bucket='customer-deliveries'` and a `delivery_path` matching an object uploaded to that private bucket. Apply `migrations/20261031_purchase_entitlements.sql` after the product catalog and verified-purchases migrations.

Deploy the updated webhook and the new customer download function:
- `supabase functions deploy stripe-webhook --no-verify-jwt`
- `supabase functions deploy get-download`

The Checkout function no longer pre-fills the seller's email or marks the seller as the buyer. Stripe Checkout collects the actual customer's email. The signed webhook records that email and creates an active entitlement only when Stripe reports the session paid and a private delivery object is configured. A full refund revokes access; a partial refund currently suspends access pending seller review.

Customers create/sign in to an app account using the same email used at Checkout, enter the Checkout Session ID returned in the success URL, and request a signed private Storage URL. The Edge Function verifies the Supabase JWT and exact email match, checks the active entitlement, and issues a 90-second signed URL. The app does not expose the private bucket or service-role key. This flow is not an email-based magic-link system; the customer must have an account and know their Checkout Session ID.

The seller must upload files privately and configure the matching bucket/path. This app currently supports one delivery object per product. No email delivery, automatic account provisioning, license keys, subscription entitlements, or partial-refund prorating is included. Test with Stripe test mode and a test customer account before production.


## Customer purchase library

Deploy `my-library` with `supabase functions deploy my-library`. It requires the same Supabase environment secrets as `get-download`. It validates the caller's Supabase JWT, derives the customer email from the verified user record (never from request input), and returns only purchase/entitlement rows associated with that email. The customer library in Products & Sales shows product key, payment state, amount, date, and access state; active paid rows can request a short-lived private download URL through `get-download`. A purchase without a configured delivery object will not appear until an entitlement is created by the webhook.


## Seller-managed product delivery configuration

Apply `migrations/20261031_product_delivery_metadata.sql` after the purchase-entitlements migration. Deploy `configure-delivery` with `supabase functions deploy configure-delivery`. The seller-side form sends the authenticated seller's workspace, local product key, display name, description, and private Storage object path. The Edge Function independently verifies the seller JWT and requires a matching active `stripe_products` row owned by that seller/workspace before updating the server-managed delivery fields. The bucket is fixed to `customer-deliveries`; the browser cannot choose a public bucket.

Upload the file first to the private bucket, then configure the exact object path in Products & Sales. The matching Stripe product row must already exist. Product display names/descriptions are saved in the server catalog for use in buyer-facing order history. This form does not upload file bytes or create Stripe catalog entries.


## Shareable public product checkout

The storefront is a separate static page at `storefront.html`. Apply `migrations/20261031_public_checkout_keys.sql` after the product catalog migration; each Stripe catalog row receives an opaque, unique public checkout key. Deploy:

- `supabase functions deploy public-checkout --no-verify-jwt` (public endpoint; the opaque key identifies an active product, and all price/owner/workspace metadata is read from the server catalog)
- `supabase functions deploy seller-products` (JWT-protected seller endpoint that returns the seller's shareable URLs)

Set `APP_BASE_URL` to the exact HTTPS origin where the static app and `storefront.html` are hosted. In `storefront-config.js`, set the public Supabase project URL and public anon key; never put a service-role key or Stripe secret there. The storefront uses that public configuration to read product details and start checkout. The seller signs in, opens Products & Sales, and selects **Generate / refresh public checkout links** to copy buyer URLs. The endpoint accepts no client-supplied amount, Stripe Price ID, owner ID, workspace ID, or redirect URL. Apply the existing webhook setup so paid checkout events create purchase records and delivery entitlements.

The public endpoint is intentionally callable without a user JWT and uses an unguessable UUID key, but this is not a complete anti-abuse system: add rate limiting, bot protection/CAPTCHA, monitoring and operational alerts before broad public promotion. The storefront does not expose a file until the signed webhook records a paid purchase and a customer account matches the checkout email. The buyer still needs to create/sign in to an account to access the purchase library; no email magic-link or automated delivery email is included.


## Passwordless customer sign-in

The shared authentication panel now supports a passwordless email sign-in link using Supabase Auth `signInWithOtp` with `shouldCreateUser: false`. Customers must already have an account and should enter the same email used at Stripe Checkout. Configure Supabase Auth's Site URL and allowed redirect URLs to include the deployed static app origin. Configure an email provider/template in Supabase; link delivery and inbox behavior depend on that external configuration. The browser never receives a service-role key. The existing library and download Edge Functions still derive the verified email from the authenticated Supabase JWT and check the paid entitlement before issuing a short-lived signed URL.


## Automated buyer purchase confirmations

The signed Stripe webhook can send a transactional purchase-confirmation email through Resend after Stripe reports a paid Checkout Session. Apply `migrations/20261031_purchase_email_notifications.sql` before deploying the updated webhook. Set these Edge Function secrets in Supabase:

- `RESEND_API_KEY`: private Resend API key
- `PURCHASE_EMAIL_FROM`: verified sender, for example `Your Store <orders@yourdomain.com>`
- `APP_BASE_URL`: exact HTTPS origin of the deployed app (also used by checkout redirects)

The email is sent only for paid sessions and includes product details, amount, and a link to the app's customer library. The buyer must register/sign in with the same email used at checkout; this notification does not create accounts or attach files. Resend receives an idempotency key based on the Checkout Session ID. Notification status is stored in a service-role-only table; missing provider configuration leaves the notification pending, and provider errors are recorded as failed without rolling back a verified purchase. Review delivery, sender-domain verification, and provider logs in Resend before production use. This integration has not been deployed or tested against live accounts.


## Seller purchase-email delivery monitoring and retry

Apply the updated `migrations/20261031_purchase_email_notifications.sql` (it adds owner/workspace ownership and retry-attempt fields), then redeploy the updated webhook and deploy `manage-purchase-emails` with `supabase functions deploy manage-purchase-emails`. The function requires `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `APP_BASE_URL`, `RESEND_API_KEY`, and `PURCHASE_EMAIL_FROM`.

The Products & Sales screen includes a seller-only notification panel. It loads notification rows through a JWT-verified Edge Function, not direct browser table access. Sellers can retry pending/failed confirmation messages. Before sending, the function verifies the seller owns the notification and that the related purchase is recorded as paid or partially refunded. Each retry uses a distinct provider idempotency key and records attempt count, timestamp, provider message ID, and outcome. The function does not retry already-sent messages. This is a manual retry control, not a background queue or automatic retry scheduler; review Resend delivery events/bounces separately.


## Checkout success return page

Both the public storefront and authenticated Checkout creation now return buyers to `/checkout-success.html` with Stripe's Checkout Session ID. This page deliberately says the payment is being verified: a successful browser redirect is not proof of payment. Buyers can continue to the dashboard, where the session ID is prefilled for the existing secure download verification flow, or sign in and refresh the purchase library. The Stripe webhook remains the source of truth for paid status and entitlements.


## Customer order history and account library

The Products & Sales customer library now presents order cards using records returned by the JWT-authenticated `my-library` Edge Function. Buyers can filter all orders, paid, partially refunded, refunded, and orders without active download access; expand an order to inspect its checkout reference and product key; and export their returned order history to CSV. The view displays the recorded order date, payment total, refunded amount, payment status, and entitlement status. Download controls remain enabled only when the verified record reports a paid payment and active entitlement. The CSV is generated locally from the authenticated library response and is not uploaded elsewhere.

The library is a digital-delivery purchase history, not a complete payment processor ledger: it includes purchases for which the seller's delivery entitlement exists. Refund and payment states update only when the Stripe webhook receives and processes the corresponding event. It does not expose card details or allow buyers to change or cancel payments.


## Customer support and refund-request tracking

Apply `migrations/20261229_purchase_support_cases.sql` after the purchase-entitlements migration and deploy `manage-purchase-support`. The function requires `SUPABASE_URL`, `SUPABASE_ANON_KEY`, and `SUPABASE_SERVICE_ROLE_KEY`. Buyers must sign in with the checkout email; the function checks that email against the private purchase entitlement before accepting an order-linked request. Sellers can list and update only cases owned by their authenticated user. Browser roles have no direct table grants.

Buyers can submit product questions, access issues, or refund requests from an order card. Sellers can move cases between open, in-progress, resolved and closed. A refund request is only a support case: it does not issue a Stripe refund, change payment status, or revoke access. The seller must process approved refunds in Stripe; the signed webhook remains the source of truth. No support email notifications or SLA automation are configured.


## Seller-initiated full refunds

Apply `migrations/20270101_stripe_refund_operations.sql` and deploy `manage-stripe-refund` with `STRIPE_SECRET_KEY`, `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, and `APP_BASE_URL`. The endpoint requires a valid seller session, verifies that the Stripe checkout session belongs to that seller, and refunds only the remaining paid balance. It uses a client-generated idempotency UUID plus Stripe's idempotency key and stores a private audit record. The UI asks for explicit confirmation before requesting a full refund. The signed webhook listens for `refund.updated`, `refund.failed`, and `charge.refunded` and reconciles seller audit rows using Stripe refund IDs. If a refund was created at Stripe but its initial database update failed, the webhook can recover the newest unresolved matching reservation by payment intent and amount. The webhook remains authoritative for the purchase ledger and entitlement state. The seller Refund Operations Ledger displays the latest 100 operations and their outcomes. Start in Stripe test mode and verify refund creation, pending/success/failure events, and the ledger end-to-end before live use. This first version supports full remaining-balance refunds only; partial refunds, dispute handling, and automated refund emails are not included.


## Stripe disputes and chargeback preparation

Apply `migrations/20270101_stripe_disputes.sql`, deploy `manage-stripe-disputes`, and redeploy the signed `stripe-webhook`. Subscribe the Stripe webhook endpoint to `charge.dispute.created`, `charge.dispute.updated`, and `charge.dispute.closed` in addition to the existing payment/refund events. The webhook maps disputes to purchases by PaymentIntent and stores only disputes it can safely associate with a workspace. Dispute records and seller evidence drafts are private; browser roles have no direct table grants. The seller dashboard displays status, amount, reason, evidence deadline, and whether Stripe reports evidence submitted. Sellers can save a JSON evidence draft and internal notes. Saving a draft does not submit evidence, upload documents, contact the card network, or change a dispute status. Evidence submission, file upload, deadline alerts, and dispute-outcome automation are not included. Verify all event types in Stripe test mode before live use.


## Auto-Saas platform subscriptions (separate from seller checkouts)

The platform membership flow is separate from seller digital-product sales. Auto-Saas customers subscribe to Pro or Business; their own buyers continue using the existing one-time product Checkout, purchase ledger, private delivery, refunds and disputes.

### New subscription files
- Migration: `migrations/20270101_autopilot_subscriptions.sql`
- Checkout: `functions/create-platform-subscription/index.ts`
- Customer Portal: `functions/create-billing-portal/index.ts`
- Dedicated signed webhook: `functions/platform-subscription-webhook/index.ts`
- Browser UI: `../billing.js` and the Membership & Billing panel in `../index.html`

### Deployment sequence
1. Apply `migrations/20270101_autopilot_subscriptions.sql` in the Supabase SQL Editor.
2. Deploy:
   ```sh
   supabase functions deploy create-platform-subscription
   supabase functions deploy create-billing-portal
   supabase functions deploy platform-subscription-webhook --no-verify-jwt
   ```
3. Set function secrets (never in browser code): `STRIPE_SECRET_KEY`, `STRIPE_PLATFORM_SUBSCRIPTION_WEBHOOK_SECRET`, `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, and `APP_BASE_URL`.
4. In Stripe test mode, create recurring monthly and annual Prices for the Pro and Business plans. Add their Price IDs to the private `autopilot_plan_prices` table:
   - `plan_key='pro'`, `stripe_monthly_price_id`, `stripe_annual_price_id`, `active=true`
   - `plan_key='business'`, `stripe_monthly_price_id`, `stripe_annual_price_id`, `active=true`
5. Create a separate Stripe webhook endpoint for `platform-subscription-webhook`. Subscribe to `checkout.session.completed`, `customer.subscription.created`, `customer.subscription.updated`, `customer.subscription.deleted`, `invoice.payment_failed`, and `invoice.payment_succeeded`. Store its signing secret only as `STRIPE_PLATFORM_SUBSCRIPTION_WEBHOOK_SECRET`.
6. Enable the Stripe Customer Portal in the Stripe Dashboard and configure allowed plan changes and cancellation behavior. Recommended default: cancellation at period end; allow customers to update payment methods and manage eligible plan changes.
7. Test new monthly and annual subscriptions, duplicate webhook delivery, failed invoice payment, cancellation at period end, and Customer Portal return before enabling live prices.

### Proposed launch pricing displayed in the app
- Free: $0
- Pro: $19/month or $190/year
- Business: $49/month or $490/year

These are proposed prices, not yet created Stripe Prices. The migration intentionally seeds both paid plans as inactive and with no Price IDs. Checkout stays blocked until real Price IDs are entered and the plans are activated. No live-mode account or live recurring Price has been configured by this code change.

### Access-control note
The subscription webhook records Stripe's subscription lifecycle in a private server-written table. The current app UI displays billing status, but production feature gating must be enforced by server-side authorization in every protected Edge Function and any shared-data RLS policy. Do not rely on hiding buttons in browser JavaScript as access control. This release adds the subscription ledger and hosted billing flows; it does not yet enforce Pro/Business limits across every feature. Test all entitlement boundaries before selling paid access.

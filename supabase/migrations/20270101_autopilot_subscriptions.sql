-- Auto-Saas platform subscriptions. Seller product purchases remain in the separate purchases ledger.
create table if not exists public.autopilot_plan_prices (
  plan_key text primary key check (plan_key in ('pro','business')),
  stripe_monthly_price_id text,
  stripe_annual_price_id text,
  active boolean not null default false,
  updated_at timestamptz not null default now()
);
alter table public.autopilot_plan_prices enable row level security;
revoke all on public.autopilot_plan_prices from anon, authenticated;

create table if not exists public.autopilot_subscriptions (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  stripe_customer_id text,
  stripe_subscription_id text unique,
  stripe_checkout_session_id text unique,
  plan_key text not null check (plan_key in ('pro','business')),
  billing_interval text not null check (billing_interval in ('month','year')),
  status text not null default 'incomplete',
  current_period_start timestamptz,
  current_period_end timestamptz,
  cancel_at_period_end boolean not null default false,
  canceled_at timestamptz,
  trial_end timestamptz,
  latest_invoice_id text,
  updated_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);
create index if not exists autopilot_subscriptions_customer_idx on public.autopilot_subscriptions(stripe_customer_id) where stripe_customer_id is not null;
create index if not exists autopilot_subscriptions_owner_idx
  on public.autopilot_subscriptions(owner_id, updated_at desc);
alter table public.autopilot_subscriptions enable row level security;
drop policy if exists "Owners can read their platform subscription" on public.autopilot_subscriptions;
create policy "Owners can read their platform subscription"
  on public.autopilot_subscriptions for select to authenticated
  using (owner_id = auth.uid());
revoke insert, update, delete on public.autopilot_subscriptions from anon, authenticated;
grant select on public.autopilot_subscriptions to authenticated;

create table if not exists public.autopilot_subscription_webhook_events (
  stripe_event_id text primary key,
  event_type text not null,
  processing_status text not null default 'processing',
  processed_at timestamptz,
  created_at timestamptz not null default now()
);
alter table public.autopilot_subscription_webhook_events enable row level security;
revoke all on public.autopilot_subscription_webhook_events from anon, authenticated;

insert into public.autopilot_plan_prices(plan_key,active)
values ('pro',false),('business',false)
on conflict (plan_key) do nothing;

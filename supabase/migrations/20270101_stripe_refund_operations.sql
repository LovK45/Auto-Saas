-- Seller-initiated Stripe refund audit and idempotency ledger.
create table if not exists public.stripe_refund_operations (
 id uuid primary key default gen_random_uuid(),
 idempotency_key text not null unique,
 owner_id uuid not null references auth.users(id) on delete cascade,
 workspace_id uuid references public.workspaces(id) on delete set null,
 stripe_checkout_session_id text not null,
 stripe_payment_intent_id text not null,
 stripe_refund_id text unique,
 amount integer not null check (amount > 0),
 currency text not null,
 reason text not null check (reason in ('requested_by_customer','duplicate','fraudulent')),
 status text not null check (status in ('processing','succeeded','pending','failed','canceled')),
 failure_code text,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);
create index if not exists stripe_refund_owner_created_idx on public.stripe_refund_operations(owner_id,created_at desc);
create index if not exists stripe_refund_session_idx on public.stripe_refund_operations(stripe_checkout_session_id);
alter table public.stripe_refund_operations enable row level security;
revoke all on public.stripe_refund_operations from anon,authenticated;

-- Prevent concurrent or repeated active/full refund requests for the same checkout session.
create unique index if not exists stripe_refund_one_active_per_session_idx on public.stripe_refund_operations(stripe_checkout_session_id) where status in ('processing','pending','succeeded');

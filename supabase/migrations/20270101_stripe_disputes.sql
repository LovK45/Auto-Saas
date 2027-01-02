-- Private Stripe dispute/chargeback tracking and seller-prepared evidence drafts.
create table if not exists public.stripe_disputes (
 id uuid primary key default gen_random_uuid(),
 stripe_dispute_id text not null unique,
 stripe_charge_id text,
 stripe_payment_intent_id text not null,
 stripe_checkout_session_id text not null,
 owner_id uuid not null references auth.users(id) on delete cascade,
 workspace_id uuid references public.workspaces(id) on delete set null,
 product_key text,
 customer_email text,
 amount integer not null check (amount >= 0),
 currency text not null,
 reason text not null,
 status text not null,
 evidence_due_by timestamptz,
 evidence_submitted boolean not null default false,
 is_charge_refundable boolean not null default false,
 stripe_created_at timestamptz,
 evidence_draft jsonb not null default '{}'::jsonb check (jsonb_typeof(evidence_draft) = 'object'),
 seller_notes text,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);
create index if not exists stripe_disputes_owner_due_idx on public.stripe_disputes(owner_id,evidence_due_by);
create index if not exists stripe_disputes_payment_intent_idx on public.stripe_disputes(stripe_payment_intent_id);
alter table public.stripe_disputes enable row level security;
revoke all on public.stripe_disputes from anon,authenticated;

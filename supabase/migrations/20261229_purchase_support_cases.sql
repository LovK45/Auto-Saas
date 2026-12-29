-- Order-linked customer support and refund-request tracking.
create table if not exists public.purchase_support_cases (
 id uuid primary key default gen_random_uuid(),
 stripe_checkout_session_id text not null references public.purchase_entitlements(stripe_checkout_session_id) on delete cascade,
 owner_id uuid not null references auth.users(id) on delete cascade,
 workspace_id uuid not null references public.workspaces(id) on delete cascade,
 customer_email text not null,
 product_key text not null,
 product_name text,
 case_type text not null check (case_type in ('product_question','refund_request','access_issue')),
 subject text not null check (char_length(subject) between 3 and 120),
 message text not null check (char_length(message) between 5 and 3000),
 status text not null default 'open' check (status in ('open','in_progress','resolved','closed')),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);
create index if not exists purchase_support_owner_created_idx on public.purchase_support_cases(owner_id,created_at desc);
create index if not exists purchase_support_customer_created_idx on public.purchase_support_cases(lower(customer_email),created_at desc);
alter table public.purchase_support_cases enable row level security;
revoke all on public.purchase_support_cases from anon,authenticated;

-- Spec 7.7 Payments and ledger
create table public.products (
  id uuid primary key default gen_random_uuid(),
  creator_id uuid references public.creators(id),
  kind text not null check (kind in ('subscription','credit_pack','live_call')),
  name text not null,
  price_minor int not null check (price_minor >= 0),
  currency text not null,
  credits int,
  interval text,
  stripe_price_id text,
  iap_product_id text,
  is_active boolean default true,
  created_at timestamptz default now(),
  updated_at timestamptz
);

create table public.payments (
  id uuid primary key default gen_random_uuid(),
  fan_id uuid not null references public.profiles(id),
  creator_id uuid references public.creators(id),
  product_id uuid references public.products(id),
  provider text not null check (provider in ('stripe','lemonsqueezy','promptpay','onepay','apple_iap','google_iap')),
  provider_ref text not null,
  amount_minor int not null,
  currency text not null,
  status text not null check (status in ('pending','succeeded','failed','refunded')),
  created_at timestamptz default now(),
  updated_at timestamptz,
  unique (provider, provider_ref)            -- idempotent webhooks
);

alter table public.bookings
  add constraint bookings_payment_id_fkey
  foreign key (payment_id) references public.payments(id) on delete set null;

create table public.credit_ledger (           -- append-only
  id uuid primary key default gen_random_uuid(),
  fan_id uuid not null references public.profiles(id),
  delta int not null,
  reason text not null check (reason in
    ('purchase','chat_message','voice_minute','image','alarm','refund','promo')),
  ref_id uuid,
  created_at timestamptz default now()
);
create index on public.credit_ledger (fan_id, created_at desc);

create view public.credit_balances with (security_invoker = true) as
  select fan_id, sum(delta)::int as balance from public.credit_ledger group by fan_id;

create table public.subscriptions (
  id uuid primary key default gen_random_uuid(),
  fan_id uuid not null references public.profiles(id),
  creator_id uuid not null references public.creators(id),
  provider text not null,
  provider_subscription_id text not null,
  status text not null check (status in ('active','past_due','canceled')),
  current_period_end timestamptz,
  created_at timestamptz default now(),
  updated_at timestamptz,
  unique (provider, provider_subscription_id)
);

create table public.creator_earnings (        -- append-only
  id uuid primary key default gen_random_uuid(),
  creator_id uuid not null references public.creators(id),
  payment_id uuid references public.payments(id),
  gross_minor int not null,
  platform_fee_minor int not null,
  net_minor int not null,
  currency text not null,
  payout_status text default 'pending',
  created_at timestamptz default now(),
  check (net_minor = gross_minor - platform_fee_minor)
);

-- Append-only enforcement for ledgers.
create or replace function public.prevent_mutation()
returns trigger
language plpgsql
as $$
begin
  raise exception '% is append-only', tg_table_name;
end;
$$;
create trigger credit_ledger_append_only before update or delete on public.credit_ledger
  for each row execute function public.prevent_mutation();
create trigger creator_earnings_append_only before delete on public.creator_earnings
  for each row execute function public.prevent_mutation();

create trigger products_updated_at before update on public.products
  for each row execute function public.set_updated_at();
create trigger payments_updated_at before update on public.payments
  for each row execute function public.set_updated_at();
create trigger subscriptions_updated_at before update on public.subscriptions
  for each row execute function public.set_updated_at();

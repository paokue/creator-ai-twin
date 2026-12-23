-- Spec 7.6 Live call bookings
create table public.availability_rules (
  id uuid primary key default gen_random_uuid(),
  creator_id uuid not null references public.creators(id) on delete cascade,
  kind text not null check (kind in ('weekly','one_off','blackout')),
  weekday smallint check (weekday between 1 and 7),
  start_local time,
  end_local time,
  date date,
  timezone text not null,
  slot_minutes int not null default 15 check (slot_minutes > 0),
  buffer_minutes int not null default 5 check (buffer_minutes >= 0),
  price_minor int not null check (price_minor >= 0),
  currency text not null default 'THB',
  call_mode text default 'video' check (call_mode in ('video','audio')),
  created_at timestamptz default now(),
  updated_at timestamptz,
  check (kind <> 'weekly' or (weekday is not null and start_local is not null and end_local is not null)),
  check (kind = 'weekly' or date is not null)
);
create index on public.availability_rules (creator_id);

create table public.bookings (
  id uuid primary key default gen_random_uuid(),
  creator_id uuid not null references public.creators(id),
  fan_id uuid not null references public.profiles(id),
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  status text not null default 'held'
    check (status in ('held','confirmed','completed','cancelled_by_fan','cancelled_by_creator','no_show_fan','no_show_creator','refunded')),
  hold_expires_at timestamptz,
  price_minor int not null,
  currency text not null,
  payment_id uuid,                             -- FK added after payments exists
  created_at timestamptz default now(),
  updated_at timestamptz,
  check (ends_at > starts_at),
  -- No double booking (spec 10.2).
  constraint bookings_no_overlap exclude using gist (
    creator_id with =,
    tstzrange(starts_at, ends_at) with &&
  ) where (status in ('held','confirmed'))
);
create index on public.bookings (fan_id, starts_at);
create index on public.bookings (status, hold_expires_at) where status = 'held';

alter table public.calls
  add constraint calls_booking_id_fkey
  foreign key (booking_id) references public.bookings(id) on delete set null;

create trigger availability_rules_updated_at before update on public.availability_rules
  for each row execute function public.set_updated_at();
create trigger bookings_updated_at before update on public.bookings
  for each row execute function public.set_updated_at();

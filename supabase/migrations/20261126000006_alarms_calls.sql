-- Spec 7.5 Alarms and calls
create table public.alarms (
  id uuid primary key default gen_random_uuid(),
  relationship_id uuid not null references public.fan_creator_relationships(id) on delete cascade,
  local_time time not null,
  timezone text not null,
  days_of_week smallint[] not null check (days_of_week <@ array[1,2,3,4,5,6,7]::smallint[] and cardinality(days_of_week) > 0),
  delivery text not null default 'voip' check (delivery in ('voip','phone')),
  topic text,
  max_duration_seconds int default 180,
  snooze_minutes int default 5,
  max_retries smallint default 2,
  is_active boolean default true,
  next_fire_at timestamptz not null,
  created_at timestamptz default now(),
  updated_at timestamptz
);
create index on public.alarms (next_fire_at) where is_active;

create table public.calls (
  id uuid primary key default gen_random_uuid(),
  type text not null check (type in ('ai_voice_chat','ai_alarm','live_creator')),
  relationship_id uuid references public.fan_creator_relationships(id) on delete set null,
  alarm_id uuid references public.alarms(id) on delete set null,
  booking_id uuid,                             -- FK added after bookings exists
  livekit_room text,
  twilio_call_sid text,
  status text not null default 'scheduled'
    check (status in ('scheduled','ringing','in_progress','completed','missed','failed','cancelled')),
  started_at timestamptz,
  ended_at timestamptz,
  duration_seconds int,
  credits_charged int default 0,
  disclosure_played boolean default false,
  created_at timestamptz default now(),
  updated_at timestamptz,
  -- Spec 12.1: an AI call can never be in progress or completed without the disclosure.
  constraint ai_calls_require_disclosure check (
    type = 'live_creator'
    or status not in ('in_progress','completed')
    or disclosure_played
  )
);
create index on public.calls (relationship_id, created_at desc);

create trigger alarms_updated_at before update on public.alarms
  for each row execute function public.set_updated_at();
create trigger calls_updated_at before update on public.calls
  for each row execute function public.set_updated_at();

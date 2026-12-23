-- Fans' own photo album (owner's decision, 2026-12-18). Only for the fan to keep and look at: these pictures are never
-- given to an image model, a creator or anyone else, and never used to make content (spec 12.2).
insert into storage.buckets (id, name, public) values ('fan-uploads', 'fan-uploads', false) on conflict (id) do nothing;

create table public.fan_uploads (
  id uuid primary key default gen_random_uuid(),
  fan_id uuid not null references public.profiles(id) on delete cascade,
  storage_path text not null unique,
  width int,
  height int,
  created_at timestamptz not null default now()
);
create index on public.fan_uploads (fan_id, created_at desc);
alter table public.fan_uploads enable row level security;
-- The fan sees their own list; adding goes through the API, which checks every picture first.
create policy "fan reads own uploads" on public.fan_uploads for select to authenticated using (fan_id = auth.uid());
comment on table public.fan_uploads is 'A fan''s private album. Never used to generate content, never shown to creators.';

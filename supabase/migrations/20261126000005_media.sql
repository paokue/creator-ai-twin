-- Spec 7.4 Media generation
create table public.scene_catalog (
  id uuid primary key default gen_random_uuid(),
  slug text unique not null,
  label text not null,
  prompt_template text not null,
  time_of_day text[],
  is_active boolean default true,
  created_at timestamptz default now(),
  updated_at timestamptz
);

create table public.generated_media (
  id uuid primary key default gen_random_uuid(),
  twin_id uuid not null references public.twins(id) on delete cascade,
  kind text not null check (kind in ('image','audio')),
  scene_id uuid references public.scene_catalog(id),
  prompt text,
  storage_path text not null,
  c2pa_manifest_id text,
  has_visible_ai_badge boolean not null default true,
  moderation_status text not null default 'pending',
  is_cached_variant boolean default false,
  cost_usd numeric(10,4),
  created_at timestamptz default now(),
  -- Spec 12.3: every generated image carries a visible AI badge.
  constraint images_have_ai_badge check (kind <> 'image' or has_visible_ai_badge)
);
create index on public.generated_media (twin_id, scene_id) where is_cached_variant;

alter table public.messages
  add constraint messages_media_id_fkey
  foreign key (media_id) references public.generated_media(id) on delete set null;

create trigger scene_catalog_updated_at before update on public.scene_catalog
  for each row execute function public.set_updated_at();

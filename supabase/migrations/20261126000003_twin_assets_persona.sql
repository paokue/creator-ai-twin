-- Spec 7.2 Twin, assets and persona
create table public.twins (
  id uuid primary key default gen_random_uuid(),
  creator_id uuid unique not null references public.creators(id) on delete cascade,
  status text not null default 'draft'
    check (status in ('draft','training','review','live','paused','deleted')),
  persona jsonb not null default '{}'::jsonb,
  system_prompt text,
  persona_version int not null default 1,
  voice_provider text default 'elevenlabs',
  voice_id text,
  image_lora_url text,
  image_lora_trigger text,
  languages text[] default '{en}',
  topics_to_avoid text[] default '{}',
  allowed_scene_ids uuid[] default '{}',
  free_messages_for_new_fans int default 10,
  published_at timestamptz,
  paused_at timestamptz,
  created_at timestamptz default now(),
  updated_at timestamptz
);

create table public.creator_assets (
  id uuid primary key default gen_random_uuid(),
  creator_id uuid not null references public.creators(id) on delete cascade,
  kind text not null check (kind in ('photo','voice_sample','voice_live_phrase','social_export')),
  storage_path text not null,
  face_match_similarity numeric,
  speaker_match_score numeric,
  status text not null default 'pending' check (status in ('pending','accepted','rejected')),
  rejection_reason text,
  duration_seconds numeric,
  created_at timestamptz default now(),
  updated_at timestamptz
);
create index on public.creator_assets (creator_id, kind, status);

create table public.social_connections (
  id uuid primary key default gen_random_uuid(),
  creator_id uuid not null references public.creators(id) on delete cascade,
  platform text not null check (platform in ('instagram','facebook','tiktok')),
  method text not null check (method in ('oauth','data_export')),
  external_user_id text,
  access_token_encrypted text,             -- encrypt with Vault/pgsodium before storing
  refresh_token_encrypted text,
  token_expires_at timestamptz,
  last_synced_at timestamptz,
  status text default 'active',
  created_at timestamptz default now(),
  updated_at timestamptz,
  unique (creator_id, platform)
);

create table public.persona_sources (
  id uuid primary key default gen_random_uuid(),
  creator_id uuid not null references public.creators(id) on delete cascade,
  source text not null check (source in
    ('instagram_caption','tiktok_description','fb_post','questionnaire','faq')),
  external_id text,
  content text not null,
  posted_at timestamptz,
  embedding extensions.vector(1024),
  is_style_example boolean default false,
  excluded boolean default false,
  created_at timestamptz default now(),
  updated_at timestamptz
);
create index on public.persona_sources using hnsw (embedding extensions.vector_cosine_ops);
create index on public.persona_sources (creator_id);

create table public.creator_faq (
  id uuid primary key default gen_random_uuid(),
  creator_id uuid not null references public.creators(id) on delete cascade,
  question text not null,
  answer text not null,
  embedding extensions.vector(1024),
  created_at timestamptz default now(),
  updated_at timestamptz
);
create index on public.creator_faq (creator_id);

create trigger twins_updated_at before update on public.twins
  for each row execute function public.set_updated_at();
create trigger creator_assets_updated_at before update on public.creator_assets
  for each row execute function public.set_updated_at();
create trigger social_connections_updated_at before update on public.social_connections
  for each row execute function public.set_updated_at();
create trigger persona_sources_updated_at before update on public.persona_sources
  for each row execute function public.set_updated_at();
create trigger creator_faq_updated_at before update on public.creator_faq
  for each row execute function public.set_updated_at();

-- Spec 12.2: a twin can only leave 'draft' when its creator is verified.
create or replace function public.enforce_twin_requires_verified_creator()
returns trigger
language plpgsql
as $$
begin
  if new.status <> 'draft' and not exists (
    select 1 from public.creators c
    where c.id = new.creator_id and c.verification_status = 'verified'
  ) then
    raise exception 'Twin requires a verified creator' using errcode = 'check_violation';
  end if;
  return new;
end;
$$;
create trigger twins_require_verified_creator
  before insert or update of status on public.twins
  for each row execute function public.enforce_twin_requires_verified_creator();

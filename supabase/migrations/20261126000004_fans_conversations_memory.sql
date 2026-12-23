-- Spec 7.3 Fans, conversations and memory
create table public.fan_creator_relationships (
  id uuid primary key default gen_random_uuid(),
  fan_id uuid not null references public.profiles(id) on delete cascade,
  creator_id uuid not null references public.creators(id) on delete cascade,
  nickname_for_fan text,
  free_messages_remaining int not null default 10,
  is_blocked boolean default false,
  last_interaction_at timestamptz,
  created_at timestamptz default now(),
  updated_at timestamptz,
  unique (fan_id, creator_id)
);
create index on public.fan_creator_relationships (creator_id);

create table public.conversations (
  id uuid primary key default gen_random_uuid(),
  relationship_id uuid unique not null references public.fan_creator_relationships(id) on delete cascade,
  summary text,
  summary_updated_at timestamptz,
  last_disclosure_at timestamptz,          -- spec 12.1: re-disclose every 7 days of activity
  created_at timestamptz default now(),
  updated_at timestamptz
);

create type public.message_sender as enum ('fan','twin','creator','system');
create type public.message_kind as enum ('text','voice_note','image','call_event','disclosure');

create table public.messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  sender public.message_sender not null,
  kind public.message_kind not null default 'text',
  content text,
  media_id uuid,                               -- FK added after generated_media exists
  is_ai_generated boolean not null,
  moderation_status text default 'ok' check (moderation_status in ('ok','flagged','blocked')),
  moderation_labels jsonb,
  tokens_in int,
  tokens_out int,
  credits_charged int default 0,
  created_at timestamptz default now(),
  -- Spec 12.1: every twin message is labeled as AI.
  constraint twin_messages_are_ai check (sender <> 'twin' or is_ai_generated)
);
create index on public.messages (conversation_id, created_at desc);

create table public.fan_memories (
  id uuid primary key default gen_random_uuid(),
  relationship_id uuid not null references public.fan_creator_relationships(id) on delete cascade,
  category text check (category in
    ('name','birthday','work','study','family','pet','preference','event','other')),
  content text not null,
  importance smallint default 3 check (importance between 1 and 5),
  source_message_id uuid references public.messages(id) on delete set null,
  embedding extensions.vector(1024),
  expires_at timestamptz,
  created_at timestamptz default now(),
  updated_at timestamptz
);
create index on public.fan_memories using hnsw (embedding extensions.vector_cosine_ops);
create index on public.fan_memories (relationship_id);

create trigger fan_creator_relationships_updated_at before update on public.fan_creator_relationships
  for each row execute function public.set_updated_at();
create trigger conversations_updated_at before update on public.conversations
  for each row execute function public.set_updated_at();
create trigger fan_memories_updated_at before update on public.fan_memories
  for each row execute function public.set_updated_at();

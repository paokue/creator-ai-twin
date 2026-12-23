-- Spec 7.8 Safety
create table public.moderation_events (
  id uuid primary key default gen_random_uuid(),
  subject_type text not null,
  subject_id uuid not null,
  stage text not null check (stage in ('input','output','image_prompt','image_result')),
  provider text not null,
  labels jsonb,
  action text not null check (action in ('allowed','rewritten','blocked','escalated')),
  created_at timestamptz default now()
);
create index on public.moderation_events (action, created_at desc);

create table public.reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid references public.profiles(id),
  subject_type text not null,
  subject_id uuid not null,
  reason text not null,
  details text,
  status text default 'open' check (status in ('open','reviewing','actioned','dismissed')),
  resolved_by uuid references public.profiles(id),
  resolved_at timestamptz,
  created_at timestamptz default now()
);
create index on public.reports (status, created_at);

create table public.audit_log (
  id bigserial primary key,
  actor_id uuid,
  action text not null,
  target_type text,
  target_id uuid,
  metadata jsonb,
  created_at timestamptz default now()
);
create trigger audit_log_append_only before update or delete on public.audit_log
  for each row execute function public.prevent_mutation();

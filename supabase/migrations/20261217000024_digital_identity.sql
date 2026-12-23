-- One authorized digital identity per creator: personality, appearance and voice, each built only from that creator's own
-- approved materials. The database decides what exists: a system is "ready" only when its processing really finished and
-- every permission it needs is still given. Nothing here can be shared between creators.

-- ---------- permissions: separate, recorded, revocable ----------
alter table public.consents drop constraint consents_consent_type_check;
alter table public.consents add constraint consents_consent_type_check check (consent_type in
  ('likeness_clone', 'voice_clone', 'social_import', 'fan_terms', 'ai_disclosure', 'phone_calls', 'marketing',
   'ai_personality', 'image_generation', 'commercial_use', 'promotional_use', 'training_storage'));

create function public.creator_allows(p_creator uuid, p_scope text)
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce((select c.granted from public.consents c join public.creators k on k.profile_id = c.profile_id
    where k.id = p_creator and c.consent_type = p_scope order by c.created_at desc, c.granted limit 1), false);
$$;

/* What each system needs. One permission never stands in for another. */
create function public.identity_allowed(p_creator uuid, p_system text)
returns boolean language sql stable security definer set search_path = '' as $$
  select public.creator_allows(p_creator, 'training_storage') and case p_system
    when 'personality' then public.creator_allows(p_creator, 'ai_personality')
    when 'appearance' then public.creator_allows(p_creator, 'likeness_clone') and public.creator_allows(p_creator, 'image_generation')
    when 'voice' then public.creator_allows(p_creator, 'voice_clone')
    else false end;
$$;

-- ---------- profile and materials ----------
alter table public.creators
  add column professional_name text check (char_length(professional_name) between 1 and 60),
  add column category text check (category in ('music', 'acting', 'sports', 'comedy', 'beauty', 'food', 'lifestyle', 'gaming', 'education', 'art'));
alter table public.twins add column approved_topics text[] not null default '{}';

alter table public.persona_sources drop constraint persona_sources_source_check;
alter table public.persona_sources
  add column title text check (char_length(title) <= 120),
  add constraint persona_sources_source_check check (source in
    ('instagram_caption', 'tiktok_description', 'fb_post', 'questionnaire', 'faq', 'biography', 'own_words', 'interview', 'preference', 'fact')),
  add constraint persona_sources_size check (char_length(content) between 1 and 20000);

create function public.enforce_material_permission()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if not public.creator_allows(new.creator_id, 'training_storage') then
    raise exception 'consent_required' using errcode = 'check_violation';
  end if;
  return new;
end; $$;
create trigger materials_need_permission before insert or update of content on public.persona_sources
  for each row execute function public.enforce_material_permission();

-- Who checked an upload. 'test' is the local stand-in and never counts for a real build.
alter table public.creator_assets add column checked_by text;

-- ---------- builds: proof that the processing happened ----------
create table public.identity_builds (
  id uuid primary key default gen_random_uuid(),
  creator_id uuid not null references public.creators(id) on delete cascade,
  system text not null check (system in ('personality', 'appearance', 'voice')),
  status text not null default 'processing' check (status in ('processing', 'ready', 'failed', 'replaced', 'revoked')),
  provider text not null,
  provider_ref text,
  result jsonb,
  source_ids uuid[] not null check (cardinality(source_ids) > 0),
  error text,
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  constraint ready_means_built check (status <> 'ready' or (result is not null and finished_at is not null and (system = 'personality' or provider_ref is not null)))
);
create index on public.identity_builds (creator_id, system, started_at desc);
create unique index one_ready_build on public.identity_builds (creator_id, system) where status = 'ready';
create unique index one_running_build on public.identity_builds (creator_id, system) where status = 'processing';
alter table public.identity_builds enable row level security;
create policy "admin read" on public.identity_builds for select to authenticated using (public.is_admin());

create function public.enforce_own_materials()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'UPDATE' and new.creator_id <> old.creator_id then
    raise exception 'foreign_material' using errcode = 'check_violation';
  end if;
  if tg_op = 'INSERT' or new.source_ids is distinct from old.source_ids or (new.status = 'ready' and old.status <> 'ready') then
    if exists (select 1 from unnest(new.source_ids) s(id) where not case when new.system = 'personality'
      then exists (select 1 from public.persona_sources p where p.id = s.id and p.creator_id = new.creator_id and not coalesce(p.excluded, false))
      else exists (select 1 from public.creator_assets a where a.id = s.id and a.creator_id = new.creator_id and a.status = 'accepted'
        and a.kind = case new.system when 'appearance' then 'photo' else 'voice_sample' end) end) then
      raise exception 'foreign_material' using errcode = 'check_violation';
    end if;
  end if;
  return new;
end; $$;
create trigger builds_use_own_materials before insert or update on public.identity_builds
  for each row execute function public.enforce_own_materials();

-- Anything kept outside this database that must go: provider voices and models, and stored files. Worked off by the API.
create table public.pending_removals (
  id bigint generated always as identity primary key,
  provider text not null,
  ref text not null,
  attempts int not null default 0,
  last_error text,
  created_at timestamptz not null default now(),
  done_at timestamptz
);
alter table public.pending_removals enable row level security;
create policy "admin read" on public.pending_removals for select to authenticated using (public.is_admin());

create function public.queue_build_removal(b public.identity_builds)
returns void language sql security definer set search_path = '' as $$
  insert into public.pending_removals (provider, ref)
  select x.provider, x.ref from (values
    (b.provider, case b.system when 'appearance' then b.result ->> 'lora_url' when 'voice' then b.provider_ref end),
    -- Still training: whatever it produces must be removed too.
    (b.provider || ':request', case when b.system = 'appearance' and b.result is null then b.provider_ref end)) x(provider, ref)
  where x.ref is not null;
$$;

create function public.start_identity_build(p_creator uuid, p_system text, p_provider text, p_sources uuid[])
returns uuid language plpgsql security definer set search_path = '' as $$
declare new_id uuid;
begin
  if not exists (select 1 from public.creators c where c.id = p_creator and c.verification_status = 'verified') then
    raise exception 'not_verified' using errcode = 'check_violation';
  end if;
  if not public.identity_allowed(p_creator, p_system) then raise exception 'consent_required' using errcode = 'check_violation'; end if;
  insert into public.identity_builds (creator_id, system, provider, source_ids) values (p_creator, p_system, p_provider, p_sources) returning id into new_id;
  return new_id;
end; $$;

-- False: the build was stopped in the meantime (permission taken back). The caller must remove what the provider made.
create function public.finish_identity_build(p_build uuid, p_ref text, p_result jsonb)
returns boolean language plpgsql security definer set search_path = '' as $$
declare b public.identity_builds; old public.identity_builds;
begin
  select * into b from public.identity_builds where id = p_build for update;
  if b.status is distinct from 'processing' or not public.identity_allowed(b.creator_id, b.system) then return false; end if;
  for old in select * from public.identity_builds where creator_id = b.creator_id and system = b.system and status = 'ready' for update loop
    perform public.queue_build_removal(old);
    update public.identity_builds set status = 'replaced', result = null where id = old.id;
  end loop;
  update public.identity_builds set status = 'ready', provider_ref = p_ref, result = p_result, finished_at = now(), error = null where id = p_build;
  return true;
end; $$;

create function public.identity_ready(p_creator uuid, p_system text)
returns boolean language sql stable security definer set search_path = '' as $$
  select public.identity_allowed(p_creator, p_system)
    and exists (select 1 from public.identity_builds b where b.creator_id = p_creator and b.system = p_system and b.status = 'ready');
$$;

-- ---------- generated media: who it is for, and which identity made it ----------
alter table public.generated_media alter column storage_path drop not null;
alter table public.generated_media
  add column fan_id uuid references public.profiles(id) on delete cascade,
  add column message_id uuid references public.messages(id) on delete cascade,
  add column build_id uuid references public.identity_builds(id) on delete set null,
  add column face_similarity numeric,
  add column status text not null default 'ready' check (status in ('processing', 'ready', 'failed', 'revoked')),
  add column error text,
  add constraint ready_media_is_complete check (status <> 'ready' or storage_path is not null),
  add constraint ready_images_are_checked check (status <> 'ready' or kind <> 'image'
    or (c2pa_manifest_id is not null and face_similarity is not null and moderation_status = 'ok'));
create index on public.generated_media (fan_id, created_at desc);
create unique index one_voice_per_message on public.generated_media (message_id) where kind = 'audio' and status in ('processing', 'ready');

create function public.enforce_media_identity()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.build_id is not null and not exists (select 1 from public.identity_builds b join public.twins t on t.creator_id = b.creator_id
      where b.id = new.build_id and t.id = new.twin_id and b.system = case new.kind when 'image' then 'appearance' else 'voice' end) then
    raise exception 'foreign_identity' using errcode = 'check_violation';
  end if;
  return new;
end; $$;
create trigger media_uses_own_identity before insert or update of build_id, twin_id, kind on public.generated_media
  for each row execute function public.enforce_media_identity();

-- ---------- taking a permission back ----------
create function public.apply_revoked_permission()
returns trigger language plpgsql security definer set search_path = '' as $$
declare cr uuid; hit text[]; b public.identity_builds;
begin
  select id into cr from public.creators where profile_id = new.profile_id;
  -- Saying no to something never allowed changes nothing.
  if new.granted or cr is null or not exists (select 1 from public.consents c where c.profile_id = new.profile_id
    and c.consent_type = new.consent_type and c.granted) then return null; end if;
  hit := case new.consent_type when 'ai_personality' then '{personality}' when 'likeness_clone' then '{appearance}'
    when 'image_generation' then '{appearance}' when 'voice_clone' then '{voice}'
    when 'training_storage' then '{personality,appearance,voice}' else '{}' end::text[];
  for b in select * from public.identity_builds where creator_id = cr and system = any (hit) and status in ('ready', 'processing') for update loop
    perform public.queue_build_removal(b);
    update public.identity_builds set status = 'revoked', result = null, finished_at = now() where id = b.id;
  end loop;
  -- Photos and recordings already made for fans go too.
  with gone as (update public.generated_media m set status = 'revoked' from public.twins t
    where t.id = m.twin_id and t.creator_id = cr and m.status in ('ready', 'processing')
      and case m.kind when 'image' then 'appearance' else 'voice' end = any (hit) returning m.storage_path)
  insert into public.pending_removals (provider, ref) select 'storage:generated-media', storage_path from gone where storage_path is not null;
  if 'personality' = any (hit) then
    update public.twins set status = 'paused', paused_at = now() where creator_id = cr and status = 'live';
    update public.twins set status = 'draft' where creator_id = cr and status = 'review';
  end if;
  if new.consent_type = 'training_storage' then
    with gone as (delete from public.creator_assets where creator_id = cr returning storage_path)
    insert into public.pending_removals (provider, ref) select 'storage:creator-assets-private', storage_path from gone;
    delete from public.persona_sources where creator_id = cr;
  end if;
  insert into public.audit_log (actor_id, action, target_type, target_id, metadata)
    values (new.profile_id, 'creator.permission.revoked', 'creator', cr, jsonb_build_object('permission', new.consent_type));
  return null;
end; $$;
create trigger revoked_permission_takes_effect after insert on public.consents
  for each row execute function public.apply_revoked_permission();

-- ---------- what fans can see and use ----------
create or replace view public.public_creators as
  select c.id as creator_id, c.handle, c.bio, coalesce(c.professional_name, p.display_name) as display_name, p.avatar_url, t.languages, t.published_at,
    c.category, public.identity_ready(c.id, 'personality') as chat_ready, public.identity_ready(c.id, 'appearance') as image_ready,
    public.identity_ready(c.id, 'voice') as voice_ready
  from public.creators c
  join public.profiles p on p.id = c.profile_id
  join public.twins t on t.creator_id = c.id
  where c.verification_status = 'verified' and t.status = 'live' and not coalesce(p.is_suspended, false);

create or replace function public.chat_ai_answers(p_conversation uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.conversations c
    join public.fan_creator_relationships r on r.id = c.relationship_id
    join public.profiles f on f.id = r.fan_id
    join public.public_creators k on k.creator_id = r.creator_id and k.chat_ready -- live, not suspended, and really built
    where c.id = p_conversation and c.ai_paused_at is null and not coalesce(r.is_blocked, false) and not coalesce(f.is_suspended, false));
$$;

-- Everything one creator's AI may know. Nothing (no row) unless their personality is built and permitted.
create function public.chat_identity(p_creator uuid)
returns table (creator_id uuid, build_id uuid, name text, personality jsonb, languages text[], approved_topics text[], topics_to_avoid text[], sources jsonb)
language sql stable security definer set search_path = '' as $$
  select c.id, b.id, coalesce(c.professional_name, p.display_name), b.result, t.languages, t.approved_topics, t.topics_to_avoid,
    (select coalesce(jsonb_agg(jsonb_build_object('id', s.id, 'creator_id', s.creator_id, 'source', s.source, 'title', s.title, 'content', s.content)
        order by s.created_at, s.id), '[]') from public.persona_sources s
      where s.creator_id = c.id and s.id = any (b.source_ids) and not coalesce(s.excluded, false))
  from public.creators c
  join public.profiles p on p.id = c.profile_id
  join public.twins t on t.creator_id = c.id
  join public.identity_builds b on b.creator_id = c.id and b.system = 'personality' and b.status = 'ready'
  where c.id = p_creator and public.identity_ready(c.id, 'personality');
$$;

-- A photo arriving in the chat is not a part of the reply being typed.
create or replace function public.ai_turn_is_current(p_conversation uuid, p_for uuid, p_part int)
returns boolean language sql stable security definer set search_path = '' as $$
  select public.chat_ai_answers(p_conversation)
    and p_for = (select m.id from public.messages m where m.conversation_id = p_conversation and m.sender = 'fan'
                 and m.moderation_status is distinct from 'blocked' order by m.created_at desc, m.id limit 1)
    and p_part = (select count(*) from public.messages m, public.messages q where q.id = p_for and m.conversation_id = p_conversation
                  and m.created_at > q.created_at and m.sender = 'twin' and m.media_id is null)
    and not exists (select 1 from public.messages m, public.messages q where q.id = p_for and m.conversation_id = p_conversation
                    and m.created_at > q.created_at and m.sender in ('team', 'creator', 'system'));
$$;

-- A fan asks for a photo or to hear a message: checks, daily limit and the identity to use, in one step.
create function public.request_photo(p_fan uuid, p_creator uuid, p_scene uuid, p_daily_limit int)
returns table (media_id uuid, lora_url text, trigger_word text, scene_prompt text)
language plpgsql security definer set search_path = '' as $$
declare b public.identity_builds; t public.twins; scene text; new_id uuid;
begin
  perform pg_advisory_xact_lock(hashtextextended('photo' || p_fan::text, 0));
  if not exists (select 1 from public.fan_creator_relationships r join public.profiles f on f.id = r.fan_id join public.conversations c on c.relationship_id = r.id
      where r.fan_id = p_fan and r.creator_id = p_creator and f.role = 'fan' and not coalesce(r.is_blocked, false) and not coalesce(f.is_suspended, false)) then
    raise exception 'chat_first' using errcode = 'check_violation';
  end if;
  if not exists (select 1 from public.public_creators k where k.creator_id = p_creator and k.image_ready) then
    raise exception 'photos_unavailable' using errcode = 'check_violation';
  end if;
  select * into t from public.twins where creator_id = p_creator;
  select s.prompt_template into scene from public.scene_catalog s where s.id = p_scene and s.is_active
    and (coalesce(cardinality(t.allowed_scene_ids), 0) = 0 or s.id = any (t.allowed_scene_ids));
  if scene is null then raise exception 'scene_unavailable' using errcode = 'check_violation'; end if;
  if (select count(*) from public.generated_media m where m.fan_id = p_fan and m.kind = 'image' and m.status <> 'failed'
      and m.created_at > now() - interval '1 day') >= p_daily_limit then
    raise exception 'daily_limit' using errcode = 'check_violation';
  end if;
  select * into b from public.identity_builds where creator_id = p_creator and system = 'appearance' and status = 'ready';
  insert into public.generated_media (twin_id, kind, scene_id, fan_id, build_id, status) values (t.id, 'image', p_scene, p_fan, b.id, 'processing') returning id into new_id;
  return query select new_id, b.result ->> 'lora_url', b.result ->> 'trigger', scene;
end; $$;

create function public.request_voice(p_fan uuid, p_message uuid, p_daily_limit int)
returns table (media_id uuid, ready_path text, voice_id text, text_to_say text)
language plpgsql security definer set search_path = '' as $$
declare m record; b public.identity_builds; had public.generated_media; new_id uuid;
begin
  perform pg_advisory_xact_lock(hashtextextended('voice' || p_fan::text, 0));
  select x.content, r.creator_id, t.id as twin_id into m from public.messages x
    join public.conversations c on c.id = x.conversation_id
    join public.fan_creator_relationships r on r.id = c.relationship_id
    join public.profiles f on f.id = r.fan_id
    join public.twins t on t.creator_id = r.creator_id
    where x.id = p_message and r.fan_id = p_fan and x.sender = 'twin' and x.content is not null and x.moderation_status is distinct from 'blocked'
      and not coalesce(r.is_blocked, false) and not coalesce(f.is_suspended, false);
  if m is null then raise exception 'not_found' using errcode = 'no_data_found'; end if;
  if not exists (select 1 from public.public_creators k where k.creator_id = m.creator_id and k.voice_ready) then
    raise exception 'voice_unavailable' using errcode = 'check_violation';
  end if;
  select * into had from public.generated_media g where g.message_id = p_message and g.kind = 'audio' and g.status in ('processing', 'ready');
  if had.status = 'ready' then return query select had.id, had.storage_path, null::text, null::text; return; end if;
  if had.status = 'processing' then
    if had.created_at > now() - interval '2 minutes' then raise exception 'busy' using errcode = 'check_violation'; end if;
    update public.generated_media set status = 'failed', error = 'timeout' where id = had.id;
  end if;
  if (select count(*) from public.generated_media g where g.fan_id = p_fan and g.kind = 'audio' and g.status <> 'failed'
      and g.created_at > now() - interval '1 day') >= p_daily_limit then
    raise exception 'daily_limit' using errcode = 'check_violation';
  end if;
  select * into b from public.identity_builds where creator_id = m.creator_id and system = 'voice' and status = 'ready';
  insert into public.generated_media (twin_id, kind, fan_id, message_id, build_id, status) values (m.twin_id, 'audio', p_fan, p_message, b.id, 'processing') returning id into new_id;
  return query select new_id, null::text, b.provider_ref, m.content;
end; $$;

-- Saves a finished photo or recording. A photo also lands in the chat. False: no longer allowed, so the file must be removed.
create function public.finish_media(p_media uuid, p_path text, p_prompt text default null, p_manifest text default null, p_similarity numeric default null, p_cost numeric default null)
returns boolean language plpgsql security definer set search_path = '' as $$
declare g public.generated_media; cr uuid;
begin
  select * into g from public.generated_media where id = p_media for update;
  select creator_id into cr from public.twins where id = g.twin_id;
  if g.status is distinct from 'processing' or not exists (select 1 from public.public_creators k where k.creator_id = cr
      and case g.kind when 'image' then k.image_ready else k.voice_ready end) then return false; end if;
  update public.generated_media set status = 'ready', storage_path = p_path, prompt = p_prompt, c2pa_manifest_id = p_manifest, face_similarity = p_similarity,
    moderation_status = 'ok', cost_usd = p_cost where id = p_media;
  if g.kind = 'image' then
    insert into public.messages (conversation_id, sender, kind, media_id, is_ai_generated)
      select c.id, 'twin', 'image', p_media, true from public.conversations c join public.fan_creator_relationships r on r.id = c.relationship_id
      where r.fan_id = g.fan_id and r.creator_id = cr;
  end if;
  return true;
end; $$;

-- ---------- going public: a person checks identity, documents and permissions ----------
create table public.publish_requests (
  id uuid primary key default gen_random_uuid(),
  creator_id uuid not null references public.creators(id) on delete cascade,
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  legal_name text not null check (char_length(legal_name) between 2 and 120),
  id_document_path text,
  authorization_path text,
  permissions jsonb not null,
  created_at timestamptz not null default now(),
  reviewed_at timestamptz,
  reviewed_by uuid references public.profiles(id) on delete set null,
  review_note text
);
create unique index one_open_request on public.publish_requests (creator_id) where status = 'pending';
alter table public.publish_requests enable row level security;
create policy "admin read" on public.publish_requests for select to authenticated using (public.is_admin());

create function public.request_publish(p_creator uuid, p_legal_name text, p_id_document text, p_authorization text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare new_id uuid;
begin
  if not public.identity_ready(p_creator, 'personality') then raise exception 'personality_first' using errcode = 'check_violation'; end if;
  if p_id_document not like p_creator::text || '/id/%' or p_authorization not like p_creator::text || '/authorization/%' then
    raise exception 'foreign_material' using errcode = 'check_violation';
  end if;
  insert into public.publish_requests (creator_id, legal_name, id_document_path, authorization_path, permissions)
    values (p_creator, trim(p_legal_name), p_id_document, p_authorization, (select jsonb_object_agg(x, public.creator_allows(p_creator, x))
      from unnest('{ai_personality,likeness_clone,image_generation,voice_clone,commercial_use,promotional_use,training_storage}'::text[]) x)) returning id into new_id;
  update public.twins set status = 'review' where creator_id = p_creator and status = 'draft';
  return new_id;
end; $$;

create function public.admin_review_publish(p_request uuid, p_decision text, p_reason text)
returns void language plpgsql security definer set search_path = '' as $$
declare r text; q public.publish_requests;
begin
  perform public.admin_assert();
  r := public.admin_reason(p_reason);
  select * into q from public.publish_requests where id = p_request and status = 'pending' for update;
  if q.id is null then raise exception 'not_found' using errcode = 'no_data_found'; end if;
  if p_decision = 'approve' then
    -- Both documents must have been opened by this admin: approval is a check, not a click.
    if (select count(distinct a.action) from public.audit_log a where a.actor_id = auth.uid() and a.target_id = p_request
        and a.action in ('admin.view.id_document', 'admin.view.authorization_document')) < 2 then
      raise exception 'open_documents_first' using errcode = 'check_violation';
    end if;
    update public.creators set id_document_verified_at = now() where id = q.creator_id;
    update public.twins set status = 'live', published_at = coalesce(published_at, now()), paused_at = null where creator_id = q.creator_id;
  elsif p_decision = 'reject' then
    update public.twins set status = 'draft' where creator_id = q.creator_id and status = 'review';
  else
    raise exception 'invalid_decision' using errcode = 'check_violation';
  end if;
  -- Raw ID images are never kept after the decision (spec 12.7). The signed authorization is.
  insert into public.pending_removals (provider, ref) values ('storage:verification-private', q.id_document_path);
  update public.publish_requests set status = case p_decision when 'approve' then 'approved' else 'rejected' end, id_document_path = null,
    reviewed_at = now(), reviewed_by = auth.uid(), review_note = r where id = p_request;
  perform public.admin_audit('admin.publish.' || p_decision, 'creator', q.creator_id, jsonb_build_object('reason', r, 'permissions', q.permissions));
end; $$;

create or replace function public.admin_open_file(p_kind text, p_id uuid)
returns table (bucket text, path text) language plpgsql security definer set search_path = '' as $$
begin
  perform public.admin_assert();
  perform public.admin_audit('admin.view.' || p_kind, p_kind, p_id);
  if p_kind = 'reference_face' then
    return query select 'verification-private'::text, c.reference_face_s3_key from public.creators c
      where c.id = p_id and c.reference_face_s3_key is not null;
  elsif p_kind = 'creator_asset' then
    return query select 'creator-assets-private'::text, a.storage_path from public.creator_assets a where a.id = p_id;
  elsif p_kind = 'generated_media' then
    return query select 'generated-media'::text, g.storage_path from public.generated_media g where g.id = p_id and g.storage_path is not null;
  elsif p_kind in ('id_document', 'authorization_document') then
    return query select 'verification-private'::text, case p_kind when 'id_document' then q.id_document_path else q.authorization_path end
      from public.publish_requests q where q.id = p_id and case p_kind when 'id_document' then q.id_document_path else q.authorization_path end is not null;
  else
    raise exception 'invalid_decision' using errcode = 'check_violation';
  end if;
end; $$;

-- Every earlier rule stays. New: going live also needs a personality that was really built and is still permitted.
create or replace function public.enforce_twin_requires_verified_creator()
returns trigger language plpgsql as $$
declare c record;
begin
  if new.admin_hold_at is not null and new.status not in ('paused', 'deleted') then
    raise exception 'Twin is paused by an admin' using errcode = 'check_violation';
  end if;
  select verification_status, id_document_verified_at into c from public.creators where id = new.creator_id;
  if new.status not in ('draft', 'paused', 'deleted') and (c is null or c.verification_status <> 'verified') then
    raise exception 'Twin requires a verified creator' using errcode = 'check_violation';
  end if;
  if new.status = 'live' and c.id_document_verified_at is null then
    raise exception 'Publishing requires an ID-verified creator' using errcode = 'check_violation';
  end if;
  if new.status = 'live' and not public.identity_ready(new.creator_id, 'personality') then
    raise exception 'Publishing requires a built and permitted personality' using errcode = 'check_violation';
  end if;
  return new;
end; $$;

-- AIs that were live on a typed-in description are not authorized identities. They go back to draft until they are built.
update public.twins set status = 'draft' where status = 'live' and not public.identity_ready(creator_id, 'personality');

revoke execute on function public.creator_allows(uuid, text), public.identity_allowed(uuid, text), public.start_identity_build(uuid, text, text, uuid[]),
  public.finish_identity_build(uuid, text, jsonb), public.queue_build_removal(public.identity_builds), public.chat_identity(uuid),
  public.request_photo(uuid, uuid, uuid, int), public.request_voice(uuid, uuid, int), public.finish_media(uuid, text, text, text, numeric, numeric),
  public.request_publish(uuid, text, text, text), public.enforce_material_permission(), public.enforce_own_materials(), public.enforce_media_identity(),
  public.apply_revoked_permission() from public, anon, authenticated;
grant execute on function public.creator_allows(uuid, text), public.identity_allowed(uuid, text), public.start_identity_build(uuid, text, text, uuid[]),
  public.finish_identity_build(uuid, text, jsonb), public.chat_identity(uuid), public.request_photo(uuid, uuid, uuid, int),
  public.request_voice(uuid, uuid, int), public.finish_media(uuid, text, text, text, numeric, numeric), public.request_publish(uuid, text, text, text) to service_role;
-- Only yes or no, and the creators list needs it.
grant execute on function public.identity_ready(uuid, text) to anon, authenticated, service_role;
revoke execute on function public.admin_review_publish(uuid, text, text) from public, anon;
grant execute on function public.admin_review_publish(uuid, text, text) to authenticated;

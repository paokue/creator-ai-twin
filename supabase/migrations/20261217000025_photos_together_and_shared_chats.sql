-- Owner's decisions (2026-12-17): fans get photos of the situation they ask for, also together with the creator, and
-- creators can read the chats of fans who agreed. Each needs a permission of its own from the person it is about.

-- ---------- permissions ----------
alter table public.consents drop constraint consents_consent_type_check;
alter table public.consents add constraint consents_consent_type_check check (consent_type in
  ('likeness_clone', 'voice_clone', 'social_import', 'fan_terms', 'ai_disclosure', 'phone_calls', 'marketing',
   'ai_personality', 'image_generation', 'commercial_use', 'promotional_use', 'training_storage',
   'custom_scenes', 'fan_photos', 'fan_likeness'));

-- A fan's own face, for photos together. One per fan, private, gone when they take the permission back.
create table public.fan_selfies (
  fan_id uuid primary key references public.profiles(id) on delete cascade,
  storage_path text not null,
  checked_by text not null,
  created_at timestamptz not null default now()
);
alter table public.fan_selfies enable row level security; -- no policies: only the API

create function public.latest_consent(p_profile uuid, p_type text)
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce((select c.granted from public.consents c where c.profile_id = p_profile and c.consent_type = p_type order by c.created_at desc, c.granted limit 1), false);
$$;

create function public.save_fan_selfie(p_fan uuid, p_path text, p_checked_by text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.latest_consent(p_fan, 'fan_likeness') then raise exception 'consent_required' using errcode = 'check_violation'; end if;
  if p_path not like 'fans/' || p_fan::text || '/%' then raise exception 'foreign_material' using errcode = 'check_violation'; end if;
  insert into public.pending_removals (provider, ref) select 'storage:verification-private', storage_path from public.fan_selfies where fan_id = p_fan and storage_path <> p_path;
  insert into public.fan_selfies (fan_id, storage_path, checked_by) values (p_fan, p_path, p_checked_by)
    on conflict (fan_id) do update set storage_path = excluded.storage_path, checked_by = excluded.checked_by, created_at = now();
end; $$;

-- ---------- photos ----------
alter table public.generated_media
  add column situation text check (char_length(situation) <= 600),
  add column with_fan boolean not null default false,
  add column fan_similarity numeric,
  add constraint together_is_checked check (status <> 'ready' or not with_fan or fan_similarity is not null);

-- The chat shows a photo from the moment it is being made. Touching the message tells the app to look again.
create function public.touch_media_message(p_media uuid)
returns void language sql security definer set search_path = '' as $$
  update public.messages set media_id = media_id where media_id = p_media;
$$;

create function public.revoke_photos_together(p_creator uuid, p_fan uuid)
returns void language sql security definer set search_path = '' as $$
  with gone as (update public.generated_media m set status = 'revoked' from public.twins t
    where t.id = m.twin_id and m.with_fan and m.status in ('ready', 'processing') and (p_creator is null or t.creator_id = p_creator)
      and (p_fan is null or m.fan_id = p_fan) and coalesce(p_creator, p_fan) is not null returning m.storage_path)
  insert into public.pending_removals (provider, ref) select 'storage:generated-media', storage_path from gone where storage_path is not null;
$$;

create or replace function public.apply_revoked_permission()
returns trigger language plpgsql security definer set search_path = '' as $$
declare cr uuid; hit text[]; b public.identity_builds;
begin
  -- A fan takes their selfie back: it goes, and so does every photo that shows them.
  if new.consent_type = 'fan_likeness' then
    if not new.granted then
      with gone as (delete from public.fan_selfies where fan_id = new.profile_id returning storage_path)
      insert into public.pending_removals (provider, ref) select 'storage:verification-private', storage_path from gone;
      perform public.revoke_photos_together(null, new.profile_id);
    end if;
    return null;
  end if;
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
  if new.consent_type = 'fan_photos' then perform public.revoke_photos_together(cr, null); end if;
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

-- What this fan can ask this creator for right now. The AI is told the same, so it never promises a photo that can't come.
create function public.photo_options(p_fan uuid, p_creator uuid, p_daily_limit int)
returns table (photos boolean, situations boolean, together boolean, has_selfie boolean, left_today int)
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.public_creators k where k.creator_id = p_creator and k.image_ready),
    public.creator_allows(p_creator, 'custom_scenes') and coalesce((select cardinality(t.allowed_scene_ids) from public.twins t where t.creator_id = p_creator), 0) = 0,
    public.creator_allows(p_creator, 'fan_photos'),
    public.latest_consent(p_fan, 'fan_likeness') and exists (select 1 from public.fan_selfies s where s.fan_id = p_fan),
    greatest(0, p_daily_limit - (select count(*)::int from public.generated_media m where m.fan_id = p_fan and m.kind = 'image'
      and m.status <> 'failed' and m.created_at > now() - interval '1 day'));
$$;

drop function public.request_photo(uuid, uuid, uuid, int);
-- Either an approved scene, or a situation in the fan's words (already checked by the API).
create function public.request_photo(p_fan uuid, p_creator uuid, p_scene uuid, p_daily_limit int, p_situation text default null, p_together boolean default false)
returns table (media_id uuid, lora_url text, trigger_word text, scene_prompt text, selfie_path text)
language plpgsql security definer set search_path = '' as $$
declare b public.identity_builds; t public.twins; o record; scene text; about text; conv uuid; selfie text; new_id uuid;
begin
  perform pg_advisory_xact_lock(hashtextextended('photo' || p_fan::text, 0));
  select c.id into conv from public.fan_creator_relationships r join public.profiles f on f.id = r.fan_id join public.conversations c on c.relationship_id = r.id
    where r.fan_id = p_fan and r.creator_id = p_creator and f.role = 'fan' and not coalesce(r.is_blocked, false) and not coalesce(f.is_suspended, false);
  if conv is null then raise exception 'chat_first' using errcode = 'check_violation'; end if;
  select * into o from public.photo_options(p_fan, p_creator, p_daily_limit);
  if not o.photos then raise exception 'photos_unavailable' using errcode = 'check_violation'; end if;
  select * into t from public.twins where creator_id = p_creator;
  if p_situation is null then
    select s.prompt_template, s.label into scene, about from public.scene_catalog s where s.id = p_scene and s.is_active
      and (coalesce(cardinality(t.allowed_scene_ids), 0) = 0 or s.id = any (t.allowed_scene_ids));
  elsif o.situations then
    scene := '{trigger} ' || trim(translate(p_situation, '{}', '')) || ', candid phone photo';
    about := trim(p_situation);
  end if;
  if scene is null then raise exception 'scene_unavailable' using errcode = 'check_violation'; end if;
  if p_together then
    if not o.together then raise exception 'together_unavailable' using errcode = 'check_violation'; end if;
    if not o.has_selfie then raise exception 'selfie_needed' using errcode = 'check_violation'; end if;
    select s.storage_path into selfie from public.fan_selfies s where s.fan_id = p_fan;
  end if;
  if o.left_today < 1 then raise exception 'daily_limit' using errcode = 'check_violation'; end if;
  select * into b from public.identity_builds where creator_id = p_creator and system = 'appearance' and status = 'ready';
  insert into public.generated_media (twin_id, kind, scene_id, situation, with_fan, fan_id, build_id, status)
    values (t.id, 'image', case when p_situation is null then p_scene end, about, p_together, p_fan, b.id, 'processing') returning id into new_id;
  insert into public.messages (conversation_id, sender, kind, media_id, is_ai_generated) values (conv, 'twin', 'image', new_id, true);
  return query select new_id, b.result ->> 'lora_url', b.result ->> 'trigger', scene, selfie;
end; $$;

drop function public.finish_media(uuid, text, text, text, numeric, numeric);
-- Saves a finished photo or recording. False: no longer allowed, so the file must be removed.
create function public.finish_media(p_media uuid, p_path text, p_prompt text default null, p_manifest text default null, p_similarity numeric default null,
  p_cost numeric default null, p_fan_similarity numeric default null)
returns boolean language plpgsql security definer set search_path = '' as $$
declare g public.generated_media; cr uuid;
begin
  select * into g from public.generated_media where id = p_media for update;
  select creator_id into cr from public.twins where id = g.twin_id;
  if g.status is distinct from 'processing' or not exists (select 1 from public.public_creators k where k.creator_id = cr
      and case g.kind when 'image' then k.image_ready else k.voice_ready end) then return false; end if;
  if g.with_fan and not (public.creator_allows(cr, 'fan_photos') and public.latest_consent(g.fan_id, 'fan_likeness')) then return false; end if;
  update public.generated_media set status = 'ready', storage_path = p_path, prompt = p_prompt, c2pa_manifest_id = p_manifest, face_similarity = p_similarity,
    fan_similarity = p_fan_similarity, moderation_status = 'ok', cost_usd = p_cost where id = p_media;
  perform public.touch_media_message(p_media);
  return true;
end; $$;

create function public.fail_media(p_media uuid, p_error text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  update public.generated_media set status = 'failed', error = left(p_error, 300) where id = p_media and status = 'processing';
  if found then perform public.touch_media_message(p_media); end if;
end; $$;

-- Photos whose server stopped halfway. The fan sees that it didn't work instead of waiting forever.
create function public.fail_lost_media()
returns void language sql security definer set search_path = '' as $$
  select public.fail_media(id, 'timeout') from public.generated_media where status = 'processing' and created_at < now() - interval '8 minutes';
$$;

create or replace function public.request_publish(p_creator uuid, p_legal_name text, p_id_document text, p_authorization text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare new_id uuid;
begin
  if not public.identity_ready(p_creator, 'personality') then raise exception 'personality_first' using errcode = 'check_violation'; end if;
  if p_id_document not like p_creator::text || '/id/%' or p_authorization not like p_creator::text || '/authorization/%' then
    raise exception 'foreign_material' using errcode = 'check_violation';
  end if;
  insert into public.publish_requests (creator_id, legal_name, id_document_path, authorization_path, permissions)
    values (p_creator, trim(p_legal_name), p_id_document, p_authorization, (select jsonb_object_agg(x, public.creator_allows(p_creator, x))
      from unnest('{ai_personality,likeness_clone,image_generation,voice_clone,commercial_use,promotional_use,training_storage,custom_scenes,fan_photos}'::text[]) x)) returning id into new_id;
  update public.twins set status = 'review' where creator_id = p_creator and status = 'draft';
  return new_id;
end; $$;

-- ---------- creators read chats, if the fan agrees ----------
alter table public.fan_creator_relationships
  add column creator_reads_from timestamptz,   -- only what is written after this; null: private
  add column sharing_decided_at timestamptz;   -- null: the fan hasn't been asked yet
create table public.chat_sharing_log (
  id bigint generated always as identity primary key,
  relationship_id uuid not null references public.fan_creator_relationships(id) on delete cascade,
  granted boolean not null,
  version text not null,
  created_at timestamptz not null default now()
);
alter table public.chat_sharing_log enable row level security;
create policy "own choices" on public.chat_sharing_log for select to authenticated using (public.owns_relationship(relationship_id));
create policy "admin read" on public.chat_sharing_log for select to authenticated using (public.is_admin());

create function public.set_chat_sharing(p_conversation uuid, p_share boolean, p_version text)
returns void language plpgsql security definer set search_path = '' as $$
declare rel uuid;
begin
  select r.id into rel from public.conversations c join public.fan_creator_relationships r on r.id = c.relationship_id
    where c.id = p_conversation and r.fan_id = auth.uid() for update of r;
  if rel is null then raise exception 'not_found' using errcode = 'no_data_found'; end if;
  update public.fan_creator_relationships set sharing_decided_at = now(),
    creator_reads_from = case when p_share then coalesce(creator_reads_from, now()) end where id = rel;
  insert into public.chat_sharing_log (relationship_id, granted, version) values (rel, p_share, p_version);
end; $$;

-- The one rule for what a creator sees: what the fan and the AI wrote since the fan agreed. Never messages about a crisis,
-- helpline notes, blocked messages, or what the TwinMe team and the fan talk about.
create function public.creator_may_see(m public.messages, p_from timestamptz)
returns boolean language sql immutable set search_path = '' as $$
  select p_from is not null and m.created_at >= p_from and m.sender in ('fan', 'twin') and m.moderation_status is not distinct from 'ok';
$$;

create function public.my_creator_id()
returns uuid language sql stable security definer set search_path = '' as $$
  select c.id from public.creators c join public.profiles p on p.id = c.profile_id
    where c.profile_id = auth.uid() and c.verification_status = 'verified' and not coalesce(p.is_suspended, false);
$$;

create function public.creator_list_chats()
returns table (id uuid, fan_name text, messages bigint, last_sender text, last_kind text, last_content text, last_message_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select c.id, f.display_name::text, n.n, l.sender::text, l.kind::text, left(l.content, 140), l.created_at
  from public.fan_creator_relationships r
  join public.conversations c on c.relationship_id = r.id
  join public.profiles f on f.id = r.fan_id
  cross join lateral (select count(*) as n from public.messages m where m.conversation_id = c.id and public.creator_may_see(m, r.creator_reads_from)) n
  left join lateral (select * from public.messages m where m.conversation_id = c.id and public.creator_may_see(m, r.creator_reads_from)
    order by m.created_at desc, m.id limit 1) l on true
  where r.creator_id = public.my_creator_id() and r.creator_reads_from is not null
  order by coalesce(l.created_at, r.creator_reads_from) desc limit 200;
$$;

create function public.creator_open_chat(p_conversation uuid)
returns table (id uuid, sender text, kind text, content text, created_at timestamptz)
language plpgsql security definer set search_path = '' as $$
declare since timestamptz;
begin
  select r.creator_reads_from into since from public.conversations c join public.fan_creator_relationships r on r.id = c.relationship_id
    where c.id = p_conversation and r.creator_id = public.my_creator_id() and r.creator_reads_from is not null;
  if since is null then raise exception 'not_found' using errcode = 'no_data_found'; end if;
  if not exists (select 1 from public.audit_log a where a.actor_id = auth.uid() and a.action = 'creator.view.chat' and a.target_id = p_conversation
      and a.created_at > now() - interval '1 hour') then
    insert into public.audit_log (actor_id, action, target_type, target_id) values (auth.uid(), 'creator.view.chat', 'conversation', p_conversation);
  end if;
  return query select x.id, x.sender::text, x.kind::text, coalesce(x.content, g.situation), x.created_at from
    (select * from public.messages m where m.conversation_id = p_conversation and public.creator_may_see(m, since) order by m.created_at desc, m.id limit 200) x
    left join public.generated_media g on g.id = x.media_id order by x.created_at, x.id;
end; $$;

drop function public.my_conversations();
create function public.my_conversations()
returns table (id uuid, creator_id uuid, creator_name text, avatar_url text, last_sender text, last_kind text, last_content text,
  last_message_at timestamptz, unread int, team_last_read_at timestamptz, ai_answers boolean, shared boolean, sharing_decided boolean)
language sql stable security definer set search_path = '' as $$
  select c.id, k.id, coalesce(k.professional_name, p.display_name)::text, p.avatar_url::text, m.sender::text, m.kind::text, left(m.content, 140), m.created_at,
    (select count(*)::int from public.messages u where u.conversation_id = c.id and u.sender <> 'fan'
      and u.moderation_status is distinct from 'blocked' and u.created_at > coalesce(c.fan_last_read_at, '-infinity')),
    c.team_last_read_at, public.chat_ai_answers(c.id), r.creator_reads_from is not null, r.sharing_decided_at is not null
  from public.fan_creator_relationships r
  join public.conversations c on c.relationship_id = r.id
  join public.creators k on k.id = r.creator_id
  join public.profiles p on p.id = k.profile_id
  left join lateral (select * from public.messages x where x.conversation_id = c.id and x.moderation_status is distinct from 'blocked'
                     order by x.created_at desc, x.id limit 1) m on true
  where r.fan_id = auth.uid()
  order by coalesce(m.created_at, c.created_at) desc
  limit 100;
$$;

revoke execute on function public.latest_consent(uuid, text), public.save_fan_selfie(uuid, text, text), public.touch_media_message(uuid),
  public.revoke_photos_together(uuid, uuid), public.photo_options(uuid, uuid, int), public.request_photo(uuid, uuid, uuid, int, text, boolean),
  public.finish_media(uuid, text, text, text, numeric, numeric, numeric), public.fail_media(uuid, text), public.fail_lost_media(),
  public.creator_may_see(public.messages, timestamptz) from public, anon, authenticated;
grant execute on function public.latest_consent(uuid, text), public.save_fan_selfie(uuid, text, text), public.photo_options(uuid, uuid, int),
  public.request_photo(uuid, uuid, uuid, int, text, boolean), public.finish_media(uuid, text, text, text, numeric, numeric, numeric),
  public.fail_media(uuid, text), public.fail_lost_media() to service_role;
revoke execute on function public.my_conversations(), public.set_chat_sharing(uuid, boolean, text), public.my_creator_id(), public.creator_list_chats(),
  public.creator_open_chat(uuid) from public, anon;
grant execute on function public.my_conversations(), public.set_chat_sharing(uuid, boolean, text), public.creator_list_chats(), public.creator_open_chat(uuid) to authenticated;

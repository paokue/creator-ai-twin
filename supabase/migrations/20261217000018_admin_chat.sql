-- Admin chat: list every conversation, open one (always logged), and write to the fan as the TwinMe team.
-- Direct table access stays closed: admins still have no policy on messages or conversations.

alter table public.messages
  add column attachment_path text,
  add column attachment_mime text,
  add constraint team_messages_are_human check (sender <> 'team' or not is_ai_generated),
  -- Uploaded files only ever come from the team. Creator and AI media stay in generated_media, with its own rules.
  add constraint only_team_attaches check (attachment_path is null or sender = 'team');

-- ---------- files the team sends: <conversation id>/<file> ----------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('team-media', 'team-media', false, 8388608, '{image/jpeg,image/png,image/webp,audio/mpeg,audio/mp4,audio/wav}')
on conflict (id) do nothing;

create function public.can_read_team_media(p_name text)
returns boolean language sql stable security definer set search_path = '' as $$
  select public.is_admin() or exists (
    select 1 from public.messages m
    join public.conversations c on c.id = m.conversation_id
    where m.attachment_path = p_name and public.owns_relationship(c.relationship_id)
  );
$$;
revoke execute on function public.can_read_team_media(text) from public, anon;
grant execute on function public.can_read_team_media(text) to authenticated;
create index on public.messages (attachment_path) where attachment_path is not null;

create policy "admin uploads team media" on storage.objects
  for insert to authenticated with check (bucket_id = 'team-media' and public.is_admin());
create policy "team media readable by its fan" on storage.objects
  for select to authenticated using (bucket_id = 'team-media' and public.can_read_team_media(name));

-- ---------- list: who talks to whom, never what they say ----------
create function public.admin_list_chats(p_q text default '', p_limit int default 25, p_offset int default 0, p_id uuid default null)
returns table (id uuid, fan_id uuid, fan_name text, fan_email text, creator_profile_id uuid, creator_name text, creator_handle text,
  ai_status text, messages bigint, last_message_at timestamptz, created_at timestamptz, total bigint)
language plpgsql stable security definer set search_path = '' as $$
declare q text := '%' || replace(replace(replace(trim(coalesce(p_q, '')), '\', '\\'), '%', '\%'), '_', '\_') || '%';
begin
  perform public.admin_assert();
  return query
    select c.id, f.id, f.display_name::text, u.email::text, k.profile_id, kp.display_name::text, k.handle::text,
      t.status::text, m.n, m.last_at, c.created_at, count(*) over ()
    from public.conversations c
    join public.fan_creator_relationships r on r.id = c.relationship_id
    join public.profiles f on f.id = r.fan_id
    join auth.users u on u.id = f.id
    join public.creators k on k.id = r.creator_id
    join public.profiles kp on kp.id = k.profile_id
    left join public.twins t on t.creator_id = k.id
    left join lateral (select count(*) n, max(x.created_at) last_at from public.messages x where x.conversation_id = c.id) m on true
    where (p_id is null or c.id = p_id)
      and (f.display_name ilike q or u.email ilike q or k.handle::text ilike q or kp.display_name ilike q)
    order by coalesce(m.last_at, c.created_at) desc, c.id
    limit least(greatest(p_limit, 1), 100) offset greatest(p_offset, 0);
end; $$;

-- ---------- open: logged before anything is returned (once per 15 minutes of viewing) ----------
create function public.admin_open_chat(p_conversation uuid, p_limit int default 100)
returns table (id uuid, sender text, kind text, content text, media_id uuid, attachment_path text, attachment_mime text,
  moderation_status text, created_at timestamptz)
language plpgsql security definer set search_path = '' as $$
begin
  perform public.admin_assert();
  if not exists (select 1 from public.conversations c where c.id = p_conversation) then
    raise exception 'not_found' using errcode = 'no_data_found';
  end if;
  if not exists (select 1 from public.audit_log a where a.actor_id = auth.uid() and a.action = 'admin.view.chat'
                 and a.target_id = p_conversation and a.created_at > now() - interval '15 minutes') then
    perform public.admin_audit('admin.view.chat', 'conversation', p_conversation);
  end if;
  return query
    select * from (
      select m.id, m.sender::text, m.kind::text, m.content, m.media_id, m.attachment_path, m.attachment_mime, m.moderation_status, m.created_at
      from public.messages m where m.conversation_id = p_conversation
      order by m.created_at desc, m.id limit least(greatest(p_limit, 1), 1000)
    ) x order by x.created_at, x.id;
end; $$;

-- ---------- write as the TwinMe team ----------
create function public.admin_send_message(p_conversation uuid, p_content text default null, p_path text default null, p_mime text default null)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  body text := nullif(trim(coalesce(p_content, '')), '');
  k public.message_kind := case when p_path is null then 'text' when p_mime like 'image/%' then 'image' when p_mime like 'audio/%' then 'voice_note' end;
  new_id uuid;
begin
  perform public.admin_assert();
  if not exists (select 1 from public.conversations c where c.id = p_conversation) then
    raise exception 'not_found' using errcode = 'no_data_found';
  end if;
  if (body is null and p_path is null) or length(body) > 2000 or k is null then
    raise exception 'message_invalid' using errcode = 'check_violation';
  end if;
  -- The file must be one that was really uploaded for this conversation.
  if p_path is not null and (p_path not like p_conversation::text || '/%'
     or not exists (select 1 from storage.objects o where o.bucket_id = 'team-media' and o.name = p_path)) then
    raise exception 'message_invalid' using errcode = 'check_violation';
  end if;
  insert into public.messages (conversation_id, sender, kind, content, attachment_path, attachment_mime, is_ai_generated)
    values (p_conversation, 'team', k, body, p_path, case when p_path is not null then p_mime end, false) returning messages.id into new_id;
  update public.fan_creator_relationships r set last_interaction_at = now()
    from public.conversations c where c.id = p_conversation and r.id = c.relationship_id;
  perform public.admin_audit('admin.chat.send', 'conversation', p_conversation, jsonb_build_object('message_id', new_id, 'kind', k));
  return new_id;
end; $$;

-- ---------- start a chat between a fan and a live creator ----------
create function public.admin_start_chat(p_email text, p_creator uuid)
returns uuid language plpgsql security definer set search_path = '' as $$
declare fan uuid; rel uuid; conv uuid;
begin
  perform public.admin_assert();
  select p.id into fan from auth.users u join public.profiles p on p.id = u.id
    where lower(u.email) = lower(trim(p_email)) and p.role = 'fan' and not coalesce(p.is_suspended, false);
  if fan is null then raise exception 'fan_not_found' using errcode = 'no_data_found'; end if;
  if not exists (select 1 from public.public_creators k where k.creator_id = p_creator) then
    raise exception 'creator_not_live' using errcode = 'check_violation';
  end if;
  insert into public.fan_creator_relationships (fan_id, creator_id) values (fan, p_creator) on conflict (fan_id, creator_id) do nothing;
  select r.id into rel from public.fan_creator_relationships r where r.fan_id = fan and r.creator_id = p_creator;
  insert into public.conversations (relationship_id) values (rel) on conflict (relationship_id) do nothing returning conversations.id into conv;
  if conv is null then
    select c.id into conv from public.conversations c where c.relationship_id = rel;
  else
    perform public.admin_audit('admin.chat.start', 'conversation', conv);
  end if;
  return conv;
end; $$;

-- ---------- the fan's own chat list (creator names aren't readable through RLS) ----------
create function public.my_conversations()
returns table (id uuid, creator_id uuid, creator_name text, avatar_url text, last_sender text, last_kind text, last_content text, last_message_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select c.id, k.id, p.display_name::text, p.avatar_url::text, m.sender::text, m.kind::text, left(m.content, 140), m.created_at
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

do $$
declare f text;
begin
  foreach f in array array['admin_list_chats(text,int,int,uuid)', 'admin_open_chat(uuid,int)', 'admin_send_message(uuid,text,text,text)',
    'admin_start_chat(text,uuid)', 'my_conversations()'] loop
    execute format('revoke execute on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $$;

-- The creator's AI answers fans (spec 9.2). The API writes the reply; these functions decide whether it may still be sent.
-- A possible crisis hands the chat to people: the AI stays off there until an admin turns it on again (spec 12.4).
alter table public.conversations
  add column ai_paused_at timestamptz,
  add column ai_paused_reason text check (ai_paused_reason in ('crisis', 'admin')),
  add column ai_typing_at timestamptz,
  add constraint ai_pause_has_reason check ((ai_paused_at is null) = (ai_paused_reason is null));

-- The fan's app hears about "typing" and about who answers.
alter publication supabase_realtime drop table public.conversations;
alter publication supabase_realtime add table public.conversations (id, relationship_id, fan_last_read_at, team_last_read_at, ai_typing_at, ai_paused_at);

create function public.chat_ai_answers(p_conversation uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.conversations c
    join public.fan_creator_relationships r on r.id = c.relationship_id
    join public.profiles f on f.id = r.fan_id
    join public.public_creators k on k.creator_id = r.creator_id -- live and not suspended
    where c.id = p_conversation and c.ai_paused_at is null and not coalesce(r.is_blocked, false) and not coalesce(f.is_suspended, false));
$$;

-- The AI may still answer message p_for: it's the fan's latest, nobody from the team stepped in, and exactly p_part
-- parts of this reply were sent so far (so a reply is never sent twice).
create function public.ai_turn_is_current(p_conversation uuid, p_for uuid, p_part int)
returns boolean language sql stable security definer set search_path = '' as $$
  select public.chat_ai_answers(p_conversation)
    and p_for = (select m.id from public.messages m where m.conversation_id = p_conversation and m.sender = 'fan'
                 and m.moderation_status is distinct from 'blocked' order by m.created_at desc, m.id limit 1)
    and p_part = (select count(*) from public.messages m, public.messages q where q.id = p_for and m.conversation_id = p_conversation
                  and m.created_at > q.created_at and m.sender = 'twin')
    and not exists (select 1 from public.messages m, public.messages q where q.id = p_for and m.conversation_id = p_conversation
                    and m.created_at > q.created_at and m.sender in ('team', 'creator', 'system'));
$$;

-- "Read" and "typing…". False: stop, this turn is over.
create function public.ai_turn_progress(p_conversation uuid, p_for uuid, p_part int, p_typing boolean)
returns boolean language plpgsql security definer set search_path = '' as $$
begin
  if not public.ai_turn_is_current(p_conversation, p_for, p_part) then return false; end if;
  update public.conversations c set ai_typing_at = case when p_typing then clock_timestamp() end,
      team_last_read_at = greatest(c.team_last_read_at, (select m.created_at from public.messages m where m.id = p_for))
    where c.id = p_conversation;
  return true;
end; $$;

-- One part of a reply, saved with its safety result. Null: not sent, this turn is over.
create function public.save_ai_message(p_conversation uuid, p_for uuid, p_part int, p_content text, p_more boolean, p_action text,
  p_labels jsonb, p_provider text, p_tokens_in int default null, p_tokens_out int default null)
returns uuid language plpgsql security definer set search_path = '' as $$
declare new_id uuid;
begin
  perform 1 from public.conversations c where c.id = p_conversation for update;
  if not public.ai_turn_is_current(p_conversation, p_for, p_part) then return null; end if;
  insert into public.messages (conversation_id, sender, content, is_ai_generated, tokens_in, tokens_out)
    values (p_conversation, 'twin', p_content, true, p_tokens_in, p_tokens_out) returning id into new_id;
  if p_part = 0 then
    insert into public.moderation_events (subject_type, subject_id, stage, provider, labels, action)
      values ('message', new_id, 'output', p_provider, p_labels, p_action);
  end if;
  update public.conversations set ai_typing_at = case when p_more then clock_timestamp() end where id = p_conversation;
  return new_id;
end; $$;

-- Replies lost because the server stopped in between. Recent ones only: a late answer is worse than a person's.
create function public.ai_lost_turns()
returns table (conversation_id uuid, message_id uuid) language sql stable security definer set search_path = '' as $$
  select c.id, m.id from public.conversations c
  cross join lateral (select x.id, x.created_at from public.messages x where x.conversation_id = c.id and x.sender = 'fan'
    and x.moderation_status is distinct from 'blocked' order by x.created_at desc, x.id limit 1) m
  where m.created_at between now() - interval '1 hour' and now() - interval '90 seconds' and public.ai_turn_is_current(c.id, m.id, 0)
  limit 50;
$$;

-- As before. New: a message stops the AI's "typing…" (it starts over with the new message), and a crisis turns the AI off.
create or replace function public.save_fan_message(p_conversation uuid, p_content text, p_status text, p_action text, p_labels jsonb,
  p_provider text, p_crisis_reply text default null)
returns uuid language plpgsql security definer set search_path = '' as $$
declare new_id uuid;
begin
  perform 1 from public.conversations c where c.id = p_conversation for update;
  insert into public.messages (conversation_id, sender, content, is_ai_generated, moderation_status, moderation_labels)
    values (p_conversation, 'fan', p_content, false, p_status, p_labels) returning id into new_id;
  insert into public.moderation_events (subject_type, subject_id, stage, provider, labels, action)
    values ('message', new_id, 'input', p_provider, p_labels, p_action);
  if p_status <> 'blocked' then
    update public.fan_creator_relationships r set last_interaction_at = now()
      from public.conversations c where c.id = p_conversation and r.id = c.relationship_id;
    update public.conversations set ai_typing_at = null where id = p_conversation and ai_typing_at is not null;
  end if;
  if p_crisis_reply is not null then
    insert into public.messages (conversation_id, sender, content, is_ai_generated)
      values (p_conversation, 'system', p_crisis_reply, false);
    update public.conversations set ai_paused_at = clock_timestamp(), ai_paused_reason = 'crisis', ai_typing_at = null where id = p_conversation;
  end if;
  return new_id;
end; $$;

create function public.admin_set_chat_ai(p_conversation uuid, p_on boolean)
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform public.admin_assert();
  update public.conversations set ai_paused_at = case when p_on then null else clock_timestamp() end,
    ai_paused_reason = case when p_on then null else 'admin' end, ai_typing_at = null where id = p_conversation;
  if not found then raise exception 'not_found' using errcode = 'no_data_found'; end if;
  perform public.admin_audit(case when p_on then 'admin.chat.ai_on' else 'admin.chat.ai_off' end, 'conversation', p_conversation);
end; $$;

-- Waiting for a person: not while the AI is about to answer, but again when it didn't manage to.
create or replace function public.chat_is_waiting(p_conversation uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce((select m.sender = 'fan' and (m.created_at < now() - interval '2 minutes' or not public.chat_ai_answers(p_conversation))
    from public.messages m
    where m.conversation_id = p_conversation and m.sender <> 'system' and m.moderation_status is distinct from 'blocked'
    order by m.created_at desc, m.id limit 1), false);
$$;

drop function public.my_conversations();
create function public.my_conversations()
returns table (id uuid, creator_id uuid, creator_name text, avatar_url text, last_sender text, last_kind text, last_content text,
  last_message_at timestamptz, unread int, team_last_read_at timestamptz, ai_answers boolean)
language sql stable security definer set search_path = '' as $$
  select c.id, k.id, p.display_name::text, p.avatar_url::text, m.sender::text, m.kind::text, left(m.content, 140), m.created_at,
    (select count(*)::int from public.messages u where u.conversation_id = c.id and u.sender <> 'fan'
      and u.moderation_status is distinct from 'blocked' and u.created_at > coalesce(c.fan_last_read_at, '-infinity')),
    c.team_last_read_at, public.chat_ai_answers(c.id)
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

drop function public.admin_list_chats(text, int, int, uuid, boolean);
create function public.admin_list_chats(p_q text default '', p_limit int default 25, p_offset int default 0, p_id uuid default null, p_waiting boolean default false)
returns table (id uuid, fan_id uuid, fan_name text, fan_email text, creator_profile_id uuid, creator_name text, creator_handle text,
  ai_status text, messages bigint, last_message_at timestamptz, created_at timestamptz, waiting boolean,
  unread int, last_sent_read boolean, fan_last_read_at timestamptz, ai_answers boolean, ai_paused_reason text, total bigint)
language plpgsql stable security definer set search_path = '' as $$
declare q text := '%' || replace(replace(replace(trim(coalesce(p_q, '')), '\', '\\'), '%', '\%'), '_', '\_') || '%';
begin
  perform public.admin_assert();
  return query
    select c.id, f.id, f.display_name::text, u.email::text, k.profile_id, kp.display_name::text, k.handle::text,
      t.status::text, m.n, m.last_at, c.created_at, w.waiting, m.unread,
      -- null when nothing has been sent to the fan yet
      case when m.last_out is null then null else coalesce(c.fan_last_read_at >= m.last_out, false) end,
      c.fan_last_read_at, public.chat_ai_answers(c.id), c.ai_paused_reason, count(*) over ()
    from public.conversations c
    join public.fan_creator_relationships r on r.id = c.relationship_id
    join public.profiles f on f.id = r.fan_id
    join auth.users u on u.id = f.id
    join public.creators k on k.id = r.creator_id
    join public.profiles kp on kp.id = k.profile_id
    left join public.twins t on t.creator_id = k.id
    left join lateral (
      select count(*) n, max(x.created_at) last_at,
        max(x.created_at) filter (where x.sender in ('team', 'twin', 'creator') and x.moderation_status is distinct from 'blocked') last_out,
        (count(*) filter (where x.sender = 'fan' and x.moderation_status is distinct from 'blocked'
          and x.created_at > coalesce(c.team_last_read_at, '-infinity')))::int unread
      from public.messages x where x.conversation_id = c.id) m on true
    cross join lateral (select public.chat_is_waiting(c.id) waiting) w
    where (p_id is null or c.id = p_id) and (not p_waiting or w.waiting)
      and (f.display_name ilike q or u.email ilike q or k.handle::text ilike q or kp.display_name ilike q)
    order by coalesce(m.last_at, c.created_at) desc, c.id
    limit least(greatest(p_limit, 1), 100) offset greatest(p_offset, 0);
end; $$;

revoke execute on function public.my_conversations(), public.admin_list_chats(text, int, int, uuid, boolean), public.admin_set_chat_ai(uuid, boolean) from public, anon;
grant execute on function public.my_conversations(), public.admin_list_chats(text, int, int, uuid, boolean), public.admin_set_chat_ai(uuid, boolean) to authenticated;
revoke execute on function public.chat_ai_answers(uuid), public.ai_turn_is_current(uuid, uuid, int), public.ai_turn_progress(uuid, uuid, int, boolean),
  public.save_ai_message(uuid, uuid, int, text, boolean, text, jsonb, text, int, int), public.ai_lost_turns() from public, anon, authenticated;
grant execute on function public.chat_ai_answers(uuid), public.ai_turn_is_current(uuid, uuid, int), public.ai_turn_progress(uuid, uuid, int, boolean),
  public.save_ai_message(uuid, uuid, int, text, boolean, text, jsonb, text, int, int), public.ai_lost_turns() to service_role;

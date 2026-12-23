-- Fan messages, saved together with their safety result. Only the API (service role) can call this, and it does so
-- after packages/ai moderation, so a message can't exist without having been checked (spec 12.4).
-- Exact time, not the transaction's: messages saved together must keep their order.
alter table public.messages alter column created_at set default clock_timestamp();

create function public.save_fan_message(p_conversation uuid, p_content text, p_status text, p_action text, p_labels jsonb,
  p_provider text, p_crisis_reply text default null)
returns uuid language plpgsql security definer set search_path = '' as $$
declare new_id uuid;
begin
  insert into public.messages (conversation_id, sender, content, is_ai_generated, moderation_status, moderation_labels)
    values (p_conversation, 'fan', p_content, false, p_status, p_labels) returning id into new_id;
  insert into public.moderation_events (subject_type, subject_id, stage, provider, labels, action)
    values ('message', new_id, 'input', p_provider, p_labels, p_action);
  if p_status <> 'blocked' then
    update public.fan_creator_relationships r set last_interaction_at = now()
      from public.conversations c where c.id = p_conversation and r.id = c.relationship_id;
  end if;
  if p_crisis_reply is not null then
    insert into public.messages (conversation_id, sender, content, is_ai_generated)
      values (p_conversation, 'system', p_crisis_reply, false);
  end if;
  return new_id;
end; $$;
revoke execute on function public.save_fan_message(uuid, text, text, text, jsonb, text, text) from public, anon, authenticated;
grant execute on function public.save_fan_message(uuid, text, text, text, jsonb, text, text) to service_role;

-- ---------- admin console: live updates, without any message text ----------
create function public.announce_message() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  perform realtime.send(jsonb_build_object('conversation_id', new.conversation_id), 'message', 'admin-chats', true);
  return null;
end; $$;
revoke execute on function public.announce_message() from public, anon, authenticated;
create trigger messages_announce after insert on public.messages for each row execute function public.announce_message();

create policy "admins hear about new messages" on realtime.messages
  for select to authenticated using (extension = 'broadcast' and (select realtime.topic()) = 'admin-chats' and (select public.is_admin()));

-- ---------- "waiting": the last real message is from the fan ----------
create function public.chat_is_waiting(p_conversation uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce((select m.sender = 'fan' from public.messages m
    where m.conversation_id = p_conversation and m.sender <> 'system' and m.moderation_status is distinct from 'blocked'
    order by m.created_at desc, m.id limit 1), false);
$$;
revoke execute on function public.chat_is_waiting(uuid) from public, anon, authenticated;

create function public.admin_chats_waiting()
returns int language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.admin_assert();
  return (select count(*) from public.conversations c where public.chat_is_waiting(c.id));
end; $$;

drop function public.admin_list_chats(text, int, int, uuid);
create function public.admin_list_chats(p_q text default '', p_limit int default 25, p_offset int default 0, p_id uuid default null, p_waiting boolean default false)
returns table (id uuid, fan_id uuid, fan_name text, fan_email text, creator_profile_id uuid, creator_name text, creator_handle text,
  ai_status text, messages bigint, last_message_at timestamptz, created_at timestamptz, waiting boolean, total bigint)
language plpgsql stable security definer set search_path = '' as $$
declare q text := '%' || replace(replace(replace(trim(coalesce(p_q, '')), '\', '\\'), '%', '\%'), '_', '\_') || '%';
begin
  perform public.admin_assert();
  return query
    select c.id, f.id, f.display_name::text, u.email::text, k.profile_id, kp.display_name::text, k.handle::text,
      t.status::text, m.n, m.last_at, c.created_at, w.waiting, count(*) over ()
    from public.conversations c
    join public.fan_creator_relationships r on r.id = c.relationship_id
    join public.profiles f on f.id = r.fan_id
    join auth.users u on u.id = f.id
    join public.creators k on k.id = r.creator_id
    join public.profiles kp on kp.id = k.profile_id
    left join public.twins t on t.creator_id = k.id
    left join lateral (select count(*) n, max(x.created_at) last_at from public.messages x where x.conversation_id = c.id) m on true
    cross join lateral (select public.chat_is_waiting(c.id) waiting) w
    where (p_id is null or c.id = p_id) and (not p_waiting or w.waiting)
      and (f.display_name ilike q or u.email ilike q or k.handle::text ilike q or kp.display_name ilike q)
    order by coalesce(m.last_at, c.created_at) desc, c.id
    limit least(greatest(p_limit, 1), 100) offset greatest(p_offset, 0);
end; $$;
revoke execute on function public.admin_chats_waiting(), public.admin_list_chats(text, int, int, uuid, boolean) from public, anon;
grant execute on function public.admin_chats_waiting(), public.admin_list_chats(text, int, int, uuid, boolean) to authenticated;

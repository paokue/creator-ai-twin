-- Read receipts both ways. A side's marker only moves when there is something new to read; otherwise each side's
-- live update would trigger the other's, forever.
alter table public.conversations add column team_last_read_at timestamptz;

create or replace function public.mark_chat_read(p_conversation uuid)
returns void language sql security definer set search_path = '' as $$
  update public.conversations c set fan_last_read_at = clock_timestamp()
  where c.id = p_conversation and public.owns_relationship(c.relationship_id)
    and exists (select 1 from public.messages m where m.conversation_id = c.id and m.sender <> 'fan'
      and m.moderation_status is distinct from 'blocked' and m.created_at > coalesce(c.fan_last_read_at, '-infinity'));
$$;

-- As before, and opening the chat now also marks the fan's messages as read by the team.
create or replace function public.admin_open_chat(p_conversation uuid, p_limit int default 100)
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
  update public.conversations c set team_last_read_at = clock_timestamp()
    where c.id = p_conversation and exists (select 1 from public.messages m where m.conversation_id = c.id and m.sender = 'fan'
      and m.moderation_status is distinct from 'blocked' and m.created_at > coalesce(c.team_last_read_at, '-infinity'));
  return query
    select * from (
      select m.id, m.sender::text, m.kind::text, m.content, m.media_id, m.attachment_path, m.attachment_mime, m.moderation_status, m.created_at
      from public.messages m where m.conversation_id = p_conversation
      order by m.created_at desc, m.id limit least(greatest(p_limit, 1), 1000)
    ) x order by x.created_at, x.id;
end; $$;

-- ---------- live: the fan's app hears about its own conversation; the console gets its content-free signal ----------
alter publication supabase_realtime add table public.conversations (id, relationship_id, fan_last_read_at, team_last_read_at);

create function public.announce_read() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  perform realtime.send(jsonb_build_object('conversation_id', new.id), 'message', 'admin-chats', true);
  return null;
end; $$;
revoke execute on function public.announce_read() from public, anon, authenticated;
create trigger conversations_announce_read after update of fan_last_read_at on public.conversations
  for each row when (old.fan_last_read_at is distinct from new.fan_last_read_at) execute function public.announce_read();

-- ---------- lists ----------
drop function public.my_conversations();
create function public.my_conversations()
returns table (id uuid, creator_id uuid, creator_name text, avatar_url text, last_sender text, last_kind text, last_content text,
  last_message_at timestamptz, unread int, team_last_read_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select c.id, k.id, p.display_name::text, p.avatar_url::text, m.sender::text, m.kind::text, left(m.content, 140), m.created_at,
    (select count(*)::int from public.messages u where u.conversation_id = c.id and u.sender <> 'fan'
      and u.moderation_status is distinct from 'blocked' and u.created_at > coalesce(c.fan_last_read_at, '-infinity')),
    c.team_last_read_at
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
  unread int, last_sent_read boolean, fan_last_read_at timestamptz, total bigint)
language plpgsql stable security definer set search_path = '' as $$
declare q text := '%' || replace(replace(replace(trim(coalesce(p_q, '')), '\', '\\'), '%', '\%'), '_', '\_') || '%';
begin
  perform public.admin_assert();
  return query
    select c.id, f.id, f.display_name::text, u.email::text, k.profile_id, kp.display_name::text, k.handle::text,
      t.status::text, m.n, m.last_at, c.created_at, w.waiting, m.unread,
      -- null when nothing has been sent to the fan yet
      case when m.last_out is null then null else coalesce(c.fan_last_read_at >= m.last_out, false) end,
      c.fan_last_read_at, count(*) over ()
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
revoke execute on function public.my_conversations(), public.admin_list_chats(text, int, int, uuid, boolean) from public, anon;
grant execute on function public.my_conversations(), public.admin_list_chats(text, int, int, uuid, boolean) to authenticated;

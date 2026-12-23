-- Unread counts for the fan's chat list.
alter table public.conversations add column fan_last_read_at timestamptz;

create function public.mark_chat_read(p_conversation uuid)
returns void language sql security definer set search_path = '' as $$
  update public.conversations c set fan_last_read_at = clock_timestamp()
  where c.id = p_conversation and public.owns_relationship(c.relationship_id);
$$;

drop function public.my_conversations();
create function public.my_conversations()
returns table (id uuid, creator_id uuid, creator_name text, avatar_url text, last_sender text, last_kind text, last_content text,
  last_message_at timestamptz, unread int)
language sql stable security definer set search_path = '' as $$
  select c.id, k.id, p.display_name::text, p.avatar_url::text, m.sender::text, m.kind::text, left(m.content, 140), m.created_at,
    (select count(*)::int from public.messages u where u.conversation_id = c.id and u.sender <> 'fan'
      and u.moderation_status is distinct from 'blocked' and u.created_at > coalesce(c.fan_last_read_at, '-infinity'))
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
revoke execute on function public.mark_chat_read(uuid), public.my_conversations() from public, anon;
grant execute on function public.mark_chat_read(uuid), public.my_conversations() to authenticated;

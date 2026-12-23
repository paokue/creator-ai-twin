-- A fan opens a chat with any live creator (spec 8.3 "follow": relationship + conversation). Safe to call again: the
-- same chat comes back. It only opens the chat; messages still go through the API and its safety check.
create function public.start_chat(p_creator uuid)
returns uuid language plpgsql security definer set search_path = '' as $$
declare rel uuid; conv uuid;
begin
  if not exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'fan' and not coalesce(p.is_suspended, false)) then
    raise exception 'fans_only' using errcode = 'insufficient_privilege';
  end if;
  if not exists (select 1 from public.public_creators k where k.creator_id = p_creator) then
    raise exception 'creator_not_live' using errcode = 'check_violation';
  end if;
  insert into public.fan_creator_relationships (fan_id, creator_id) values (auth.uid(), p_creator) on conflict (fan_id, creator_id) do nothing;
  select r.id into rel from public.fan_creator_relationships r where r.fan_id = auth.uid() and r.creator_id = p_creator;
  insert into public.conversations (relationship_id) values (rel) on conflict (relationship_id) do nothing;
  select c.id into conv from public.conversations c where c.relationship_id = rel;
  return conv;
end; $$;
revoke execute on function public.start_chat(uuid) from public, anon;
grant execute on function public.start_chat(uuid) to authenticated;

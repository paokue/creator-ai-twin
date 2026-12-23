-- Spec 7.10 RLS. Every table has RLS enabled; anything without a policy is service-role only.

-- ---------- helpers ----------
create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and role = 'admin' and not coalesce(is_suspended, false)
  );
$$;

create or replace function public.current_creator_id()
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select c.id from public.creators c where c.profile_id = auth.uid();
$$;

create or replace function public.owns_relationship(rel_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.fan_creator_relationships r
    where r.id = rel_id and r.fan_id = auth.uid()
  );
$$;

revoke execute on function public.is_admin() from anon;
revoke execute on function public.current_creator_id() from anon;
revoke execute on function public.owns_relationship(uuid) from anon;

-- ---------- enable RLS on every public table + admin read ----------
do $$
declare t text;
begin
  for t in
    select tablename from pg_tables where schemaname = 'public'
  loop
    execute format('alter table public.%I enable row level security', t);
    execute format(
      'create policy "admin read" on public.%I for select to authenticated using (public.is_admin())', t);
  end loop;
end $$;

-- ---------- profiles: read/update own row (safe columns only) ----------
create policy "own profile read" on public.profiles
  for select to authenticated using (id = auth.uid());
create policy "own profile update" on public.profiles
  for update to authenticated using (id = auth.uid()) with check (id = auth.uid());
-- Users may only change these columns directly; role, DOB, verification and suspension are server-side.
revoke update on public.profiles from authenticated, anon;
grant update (display_name, avatar_url, locale, timezone) on public.profiles to authenticated;

create policy "own consents read" on public.consents
  for select to authenticated using (profile_id = auth.uid());

-- ---------- creator-owned ----------
create policy "own creator read" on public.creators
  for select to authenticated using (profile_id = auth.uid());

-- twins and assets: read-only for the creator. Status changes, voice/LoRA ids and
-- asset acceptance go through the API so verification + face/speaker match can't be bypassed (spec 12.2, 18.5).
create policy "own twin read" on public.twins
  for select to authenticated using (creator_id = public.current_creator_id());
create policy "own assets read" on public.creator_assets
  for select to authenticated using (creator_id = public.current_creator_id());

create policy "own persona sources" on public.persona_sources
  for all to authenticated
  using (creator_id = public.current_creator_id())
  with check (creator_id = public.current_creator_id());
create policy "own faq" on public.creator_faq
  for all to authenticated
  using (creator_id = public.current_creator_id())
  with check (creator_id = public.current_creator_id());
create policy "own availability" on public.availability_rules
  for all to authenticated
  using (creator_id = public.current_creator_id())
  with check (creator_id = public.current_creator_id());

-- ---------- fan-owned (read only; writes via service role) ----------
-- Creators cannot read fan chats (spec 12.7).
create policy "fan reads own relationships" on public.fan_creator_relationships
  for select to authenticated using (fan_id = auth.uid());
create policy "fan reads own conversations" on public.conversations
  for select to authenticated using (public.owns_relationship(relationship_id));
create policy "fan reads own messages" on public.messages
  for select to authenticated using (
    exists (select 1 from public.conversations c
            where c.id = conversation_id and public.owns_relationship(c.relationship_id)));
create policy "fan reads own memories" on public.fan_memories
  for select to authenticated using (public.owns_relationship(relationship_id));
create policy "fan reads own alarms" on public.alarms
  for select to authenticated using (public.owns_relationship(relationship_id));
create policy "fan reads own calls" on public.calls
  for select to authenticated using (public.owns_relationship(relationship_id));
create policy "fan reads own subscriptions" on public.subscriptions
  for select to authenticated using (fan_id = auth.uid());

-- ---------- bookings: fan or creator ----------
create policy "fan reads own bookings" on public.bookings
  for select to authenticated using (fan_id = auth.uid());
create policy "creator reads own bookings" on public.bookings
  for select to authenticated using (creator_id = public.current_creator_id());

-- ---------- public catalog ----------
create policy "active scenes readable" on public.scene_catalog
  for select to authenticated using (is_active);
create policy "active products readable" on public.products
  for select to anon, authenticated using (is_active);

-- ---------- public creator directory (only safe columns of live, verified twins) ----------
create view public.public_creators as
  select
    c.id as creator_id,
    c.handle,
    c.bio,
    p.display_name,
    p.avatar_url,
    t.languages,
    t.published_at
  from public.creators c
  join public.profiles p on p.id = c.profile_id
  join public.twins t on t.creator_id = c.id
  where c.verification_status = 'verified'
    and t.status = 'live'
    and not coalesce(p.is_suspended, false);
grant select on public.public_creators to anon, authenticated;

-- ---------- realtime ----------
alter publication supabase_realtime add table public.messages;

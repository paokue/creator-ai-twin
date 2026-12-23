-- A fan hearts or follows a creator. Separate from fan_creator_relationships: following somebody doesn't open a chat.
create table public.creator_marks (
  fan_id uuid not null references public.profiles(id) on delete cascade,
  creator_id uuid not null references public.creators(id) on delete cascade,
  kind text not null check (kind in ('like', 'follow')),
  created_at timestamptz not null default now(),
  primary key (fan_id, creator_id, kind)
);
create index on public.creator_marks (creator_id, kind);
alter table public.creator_marks enable row level security;
revoke all on public.creator_marks from anon, authenticated;
grant select, delete on public.creator_marks to authenticated;
grant insert (fan_id, creator_id, kind) on public.creator_marks to authenticated;

-- Who likes or follows is private to the fan; everybody else only sees the totals below.
create policy "fan reads own marks" on public.creator_marks for select to authenticated using (fan_id = auth.uid());
create policy "fan removes own marks" on public.creator_marks for delete to authenticated using (fan_id = auth.uid());
create policy "fan marks live creators" on public.creator_marks for insert to authenticated with check (
  fan_id = auth.uid()
  and exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'fan' and not coalesce(p.is_suspended, false))
  and exists (select 1 from public.public_creators k where k.creator_id = creator_marks.creator_id)
);

create or replace view public.public_creators as
  select c.id as creator_id, c.handle, c.bio, coalesce(c.professional_name, p.display_name) as display_name, p.avatar_url, t.languages, t.published_at,
    c.category, public.identity_ready(c.id, 'personality') as chat_ready, public.identity_ready(c.id, 'appearance') as image_ready,
    public.identity_ready(c.id, 'voice') as voice_ready,
    (select count(*) from public.creator_marks m where m.creator_id = c.id and m.kind = 'follow')::int as followers,
    (select count(*) from public.creator_marks m where m.creator_id = c.id and m.kind = 'like')::int as likes
  from public.creators c
  join public.profiles p on p.id = c.profile_id
  join public.twins t on t.creator_id = c.id
  where c.verification_status = 'verified' and t.status = 'live' and not coalesce(p.is_suspended, false);

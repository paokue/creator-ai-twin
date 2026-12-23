-- Morning calls (spec 10, 11): a fan picks a time, a creator's digital identity calls in that creator's own voice, and
-- credits are taken only when the fan really answered. Everything is written through these functions by the API.

-- ---------- credits ----------
alter table public.payments drop constraint payments_provider_check;
alter table public.payments add constraint payments_provider_check
  check (provider in ('stripe', 'lemonsqueezy', 'promptpay', 'onepay', 'apple_iap', 'google_iap', 'test'));
create unique index one_charge_per_call on public.credit_ledger (ref_id) where reason = 'alarm';
create unique index one_grant_per_payment on public.credit_ledger (ref_id) where reason = 'purchase';

-- Starting prices, changeable here without an app release.
insert into public.products (id, kind, name, price_minor, currency, credits) values
  ('c1000000-0000-0000-0000-000000000030', 'credit_pack', '30 credits', 2500, 'KRW', 30),
  ('c1000000-0000-0000-0000-000000000070', 'credit_pack', '70 credits', 4900, 'KRW', 70),
  ('c1000000-0000-0000-0000-000000000300', 'credit_pack', '300 credits', 14900, 'KRW', 300);

-- What a fan may spend (spec 12.4). No row: the standard limit. A fan can only go lower than that.
create table public.spending_limits (
  fan_id uuid primary key references public.profiles(id) on delete cascade,
  monthly_minor int not null check (monthly_minor >= 0),
  updated_at timestamptz not null default now()
);
alter table public.spending_limits enable row level security;
create policy "own limit" on public.spending_limits for select to authenticated using (fan_id = auth.uid());

create function public.credit_balance(p_fan uuid) returns int language sql stable security definer set search_path = '' as $$
  select coalesce(sum(delta), 0)::int from public.credit_ledger where fan_id = p_fan;
$$;

-- Called before every checkout. Returns the pack; raises when the fan may not buy it.
create function public.check_purchase(p_fan uuid, p_product uuid, p_daily_max int, p_monthly_max int)
returns public.products language plpgsql security definer set search_path = '' as $$
declare p public.products; month_max int; day_spent bigint; month_spent bigint;
begin
  perform pg_advisory_xact_lock(hashtextextended('pay' || p_fan::text, 0));
  if not exists (select 1 from public.profiles f where f.id = p_fan and f.role = 'fan' and not coalesce(f.is_suspended, false)) then
    raise exception 'fans_only' using errcode = 'check_violation';
  end if;
  select * into p from public.products where id = p_product and kind = 'credit_pack' and is_active and creator_id is null;
  if p.id is null then raise exception 'not_found' using errcode = 'no_data_found'; end if;
  select least(p_monthly_max, coalesce((select monthly_minor from public.spending_limits where fan_id = p_fan), p_monthly_max)) into month_max;
  select coalesce(sum(amount_minor) filter (where created_at > now() - interval '1 day'), 0), coalesce(sum(amount_minor), 0) into day_spent, month_spent
    from public.payments where fan_id = p_fan and status in ('pending', 'succeeded') and currency = p.currency and created_at > now() - interval '30 days';
  if day_spent + p.price_minor > p_daily_max then raise exception 'daily_spending' using errcode = 'check_violation'; end if;
  if month_spent + p.price_minor > month_max then raise exception 'monthly_spending' using errcode = 'check_violation'; end if;
  return p;
end; $$;

-- Only after the provider confirmed the payment. The same payment twice gives its credits once.
create function public.record_purchase(p_fan uuid, p_product uuid, p_provider text, p_ref text)
returns int language plpgsql security definer set search_path = '' as $$
declare p public.products; pay uuid;
begin
  select * into p from public.products where id = p_product and kind = 'credit_pack';
  if p.id is null then raise exception 'not_found' using errcode = 'no_data_found'; end if;
  insert into public.payments (fan_id, product_id, provider, provider_ref, amount_minor, currency, status)
    values (p_fan, p.id, p_provider, p_ref, p.price_minor, p.currency, 'succeeded') on conflict (provider, provider_ref) do nothing returning id into pay;
  if pay is not null then
    insert into public.credit_ledger (fan_id, delta, reason, ref_id) values (p_fan, p.credits, 'purchase', pay);
  end if;
  return public.credit_balance(p_fan);
end; $$;

-- ---------- alarms ----------
alter table public.alarms add column lang text not null default 'en' check (lang in ('en', 'ko'));
alter table public.alarms add constraint topic_is_short check (char_length(topic) <= 200);

-- The next time this alarm rings, in the fan's own time zone: summer time is handled by the zone.
create function public.next_alarm(p_time time, p_tz text, p_days smallint[], p_after timestamptz)
returns timestamptz language sql stable set search_path = '' as $$
  select min(x.at) from (select (((p_after at time zone p_tz)::date + i) + p_time) at time zone p_tz as at, (p_after at time zone p_tz)::date + i as day
    from generate_series(0, 8) i) x
  where x.at > p_after and extract(isodow from x.day)::smallint = any (p_days);
$$;
create function public.set_next_alarm() returns trigger language plpgsql set search_path = '' as $$
begin
  new.next_fire_at := public.next_alarm(new.local_time, new.timezone, new.days_of_week, now());
  return new;
end; $$;
create trigger alarm_next_time before insert or update of local_time, timezone, days_of_week, is_active on public.alarms
  for each row execute function public.set_next_alarm();

-- Why this creator can't call this fan; null: they can. p_test (never in production): a creator without a voice yet,
-- whose words are then only shown on the screen.
create function public.call_blocker(p_fan uuid, p_creator uuid, p_test boolean)
returns text language sql stable security definer set search_path = '' as $$
  select case
    when not exists (select 1 from public.profiles f where f.id = p_fan and f.role = 'fan' and not coalesce(f.is_suspended, false)) then 'fans_only'
    when not exists (select 1 from public.public_creators k where k.creator_id = p_creator and k.chat_ready and (k.voice_ready or p_test)) then 'calls_unavailable'
    when not public.creator_allows(p_creator, 'commercial_use') then 'calls_unavailable'
    when exists (select 1 from public.fan_creator_relationships r left join public.conversations c on c.relationship_id = r.id
      where r.fan_id = p_fan and r.creator_id = p_creator and (r.is_blocked or c.ai_paused_reason = 'crisis')) then 'calls_unavailable'
  end;
$$;

-- Creates (p_alarm null) or changes a morning call. `p_topic` must have passed the text check.
create function public.save_alarm(p_fan uuid, p_creator uuid, p_alarm uuid, p_time time, p_tz text, p_days smallint[], p_topic text, p_lang text, p_active boolean, p_cost int, p_test boolean)
returns uuid language plpgsql security definer set search_path = '' as $$
declare cr uuid := p_creator; rel uuid; was public.alarms; blocker text; done uuid;
begin
  perform pg_advisory_xact_lock(hashtextextended('alarm' || p_fan::text, 0));
  if p_alarm is not null then
    select a.* into was from public.alarms a join public.fan_creator_relationships r on r.id = a.relationship_id where a.id = p_alarm and r.fan_id = p_fan;
    if was.id is null then raise exception 'not_found' using errcode = 'no_data_found'; end if;
    select creator_id into cr from public.fan_creator_relationships where id = was.relationship_id;
  end if;
  if not exists (select 1 from pg_catalog.pg_timezone_names where name = p_tz) then raise exception 'unknown_timezone' using errcode = 'check_violation'; end if;
  if p_active then
    blocker := public.call_blocker(p_fan, cr, p_test);
    if blocker is not null then raise exception '%', blocker using errcode = 'check_violation'; end if;
    if public.credit_balance(p_fan) < p_cost then raise exception 'need_credits' using errcode = 'check_violation'; end if;
    if (select count(*) from public.alarms a join public.fan_creator_relationships r on r.id = a.relationship_id
        where r.fan_id = p_fan and a.is_active and a.id is distinct from p_alarm) >= 5 then raise exception 'too_many_alarms' using errcode = 'check_violation'; end if;
  end if;
  if p_alarm is not null then
    update public.alarms set local_time = p_time, timezone = p_tz, days_of_week = p_days, topic = p_topic, lang = p_lang, is_active = p_active where id = p_alarm;
    -- A call already being prepared for the old time doesn't ring any more.
    update public.calls set status = 'cancelled' where alarm_id = p_alarm and status = 'scheduled';
    return p_alarm;
  end if;
  insert into public.fan_creator_relationships (fan_id, creator_id) values (p_fan, cr) on conflict (fan_id, creator_id) do nothing;
  select id into rel from public.fan_creator_relationships where fan_id = p_fan and creator_id = cr;
  insert into public.alarms (relationship_id, local_time, timezone, days_of_week, topic, lang, is_active, next_fire_at)
    values (rel, p_time, p_tz, p_days, p_topic, p_lang, p_active, now()) returning id into done;
  return done;
end; $$;

create function public.delete_alarm(p_fan uuid, p_alarm uuid) returns boolean language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.alarms a join public.fan_creator_relationships r on r.id = a.relationship_id where a.id = p_alarm and r.fan_id = p_fan) then return false; end if;
  update public.calls set status = 'cancelled' where alarm_id = p_alarm and status in ('scheduled', 'ringing');
  delete from public.alarms where id = p_alarm;
  return true;
end; $$;

-- ---------- calls ----------
alter table public.calls add column due_at timestamptz, add column ring_at timestamptz, add column snoozes smallint not null default 0, add column error text;
create unique index one_call_per_alarm_time on public.calls (alarm_id, due_at);
create index on public.calls (ring_at) where status in ('scheduled', 'ringing');

-- What is said. No policies: the API gives out the greeting only after the opening AI notice was played.
create table public.call_content (
  call_id uuid primary key references public.calls(id) on delete cascade,
  intro text not null,
  greeting text not null,
  intro_media uuid references public.generated_media(id) on delete set null,
  greeting_media uuid references public.generated_media(id) on delete set null,
  created_at timestamptz not null default now()
);
alter table public.call_content enable row level security;

-- Alarms due in the next three minutes become calls, once each. Returns the ones to write and record now.
create function public.claim_due_calls(p_cost int, p_test boolean)
returns table (call_id uuid, fan_id uuid, creator_id uuid, conversation_id uuid, topic text, lang text, due_at timestamptz, voice_id text)
language plpgsql security definer set search_path = '' as $$
declare a record; new_id uuid; why text;
begin
  for a in select x.*, r.fan_id as fan, r.creator_id as creator, c.id as conv from public.alarms x
      join public.fan_creator_relationships r on r.id = x.relationship_id left join public.conversations c on c.relationship_id = r.id
      where x.is_active and x.next_fire_at <= now() + interval '3 minutes' order by x.next_fire_at limit 100 for update of x skip locked loop
    update public.alarms set next_fire_at = public.next_alarm(a.local_time, a.timezone, a.days_of_week, greatest(a.next_fire_at, now())) where id = a.id;
    -- The server was down: a wake-up call that is this late helps nobody.
    if a.next_fire_at < now() - interval '2 minutes' then continue; end if;
    why := coalesce(public.call_blocker(a.fan, a.creator, p_test), case when public.credit_balance(a.fan) < p_cost then 'need_credits' end);
    insert into public.calls (type, relationship_id, alarm_id, status, due_at, ring_at, error)
      values ('ai_alarm', a.relationship_id, a.id, case when why is null then 'scheduled' else 'failed' end, a.next_fire_at, a.next_fire_at, why)
      on conflict do nothing returning id into new_id;
    if new_id is null or why is not null then continue; end if;
    call_id := new_id; fan_id := a.fan; creator_id := a.creator; conversation_id := a.conv; topic := a.topic; lang := a.lang; due_at := a.next_fire_at;
    voice_id := (select b.provider_ref from public.identity_builds b where b.creator_id = a.creator and b.system = 'voice' and b.status = 'ready' and public.identity_ready(a.creator, 'voice'));
    return next;
  end loop;
end; $$;

-- The finished call. Without recordings only in the local test mode.
create function public.save_call_content(p_call uuid, p_intro text, p_greeting text, p_intro_path text, p_greeting_path text, p_test boolean)
returns boolean language plpgsql security definer set search_path = '' as $$
declare r record; b uuid; m1 uuid; m2 uuid;
begin
  select c.status, x.fan_id, x.creator_id, t.id as twin into r from public.calls c join public.fan_creator_relationships x on x.id = c.relationship_id
    join public.twins t on t.creator_id = x.creator_id where c.id = p_call for update of c;
  if r.status is distinct from 'scheduled' or public.call_blocker(r.fan_id, r.creator_id, p_test) is not null then return false; end if;
  if p_intro_path is null or p_greeting_path is null then
    if not p_test then return false; end if;
  else
    select id into b from public.identity_builds where creator_id = r.creator_id and system = 'voice' and status = 'ready';
    if b is null then return false; end if;
    insert into public.generated_media (twin_id, kind, fan_id, build_id, status, storage_path, moderation_status) values (r.twin, 'audio', r.fan_id, b, 'ready', p_intro_path, 'ok') returning id into m1;
    insert into public.generated_media (twin_id, kind, fan_id, build_id, status, storage_path, moderation_status) values (r.twin, 'audio', r.fan_id, b, 'ready', p_greeting_path, 'ok') returning id into m2;
  end if;
  insert into public.call_content (call_id, intro, greeting, intro_media, greeting_media) values (p_call, p_intro, p_greeting, m1, m2);
  return true;
end; $$;

-- Every few seconds: ring what is due, give up on what wasn't answered, close what was left open.
create function public.advance_calls() returns void language sql security definer set search_path = '' as $$
  update public.calls c set status = 'ringing' where status = 'scheduled' and ring_at <= now() and exists (select 1 from public.call_content x where x.call_id = c.id);
  update public.calls set status = 'failed', error = coalesce(error, 'not_ready') where status = 'scheduled' and ring_at < now() - interval '2 minutes';
  update public.calls set status = 'missed', ended_at = now() where status = 'ringing' and ring_at < now() - interval '10 minutes';
  update public.calls set status = 'completed', ended_at = now(), duration_seconds = extract(epoch from now() - started_at)::int
    where type = 'ai_alarm' and status = 'in_progress' and started_at < now() - interval '15 minutes';
$$;

-- The fan's side of one call. 'intro': the opening notice. 'heard': it was played, so the greeting follows and the credits
-- are taken, once. Returns the call's new state.
create function public.call_step(p_fan uuid, p_call uuid, p_step text, p_cost int, p_test boolean)
returns text language plpgsql security definer set search_path = '' as $$
declare c public.calls; cr uuid; x public.call_content;
begin
  perform pg_advisory_xact_lock(hashtextextended('pay' || p_fan::text, 0));
  select k.* into c from public.calls k join public.fan_creator_relationships r on r.id = k.relationship_id
    where k.id = p_call and r.fan_id = p_fan and k.type = 'ai_alarm' for update of k;
  if c.id is null then raise exception 'not_found' using errcode = 'no_data_found'; end if;
  if p_step = 'end' then
    if c.status = 'in_progress' then
      update public.calls set status = 'completed', ended_at = now(), duration_seconds = extract(epoch from now() - started_at)::int where id = c.id;
    end if;
    return 'completed';
  end if;
  if p_step = 'heard' and c.status = 'in_progress' then return 'in_progress'; end if;
  if c.status <> 'ringing' then raise exception 'call_over' using errcode = 'check_violation'; end if;
  if p_step = 'decline' then
    update public.calls set status = 'cancelled', ended_at = now() where id = c.id;
    return 'cancelled';
  elsif p_step = 'snooze' then
    if c.snoozes >= 2 then raise exception 'no_more_snoozes' using errcode = 'check_violation'; end if;
    update public.calls set status = 'scheduled', snoozes = snoozes + 1,
      ring_at = now() + make_interval(mins => coalesce((select snooze_minutes from public.alarms where id = c.alarm_id), 5)) where id = c.id;
    return 'scheduled';
  elsif p_step not in ('intro', 'heard') then raise exception 'unknown_step' using errcode = 'check_violation';
  end if;
  select creator_id into cr from public.fan_creator_relationships where id = c.relationship_id;
  select * into x from public.call_content where call_id = c.id;
  -- Permission or voice taken back since it was recorded.
  if x.call_id is null or public.call_blocker(p_fan, cr, p_test) is not null
     or (not p_test and (x.intro_media is null or x.greeting_media is null))
     or exists (select 1 from public.generated_media g where g.id in (x.intro_media, x.greeting_media) and g.status <> 'ready') then
    update public.calls set status = 'failed', error = 'calls_unavailable' where id = c.id;
    return 'failed';
  end if;
  if public.credit_balance(p_fan) < p_cost then raise exception 'need_credits' using errcode = 'check_violation'; end if;
  if p_step = 'intro' then return 'ringing'; end if;
  insert into public.credit_ledger (fan_id, delta, reason, ref_id) values (p_fan, -p_cost, 'alarm', c.id);
  update public.calls set status = 'in_progress', disclosure_played = true, started_at = now(), credits_charged = p_cost where id = c.id;
  return 'in_progress';
end; $$;

-- The call ringing for the signed-in fan right now.
create function public.my_ringing_call()
returns table (id uuid, creator_id uuid, creator_name text, avatar_url text, snoozes_left int, due_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select c.id, k.creator_id, k.display_name::text, k.avatar_url::text, 2 - c.snoozes, c.due_at from public.calls c
    join public.fan_creator_relationships r on r.id = c.relationship_id join public.public_creators k on k.creator_id = r.creator_id
    where r.fan_id = auth.uid() and c.type = 'ai_alarm' and c.status = 'ringing' order by c.ring_at desc limit 1;
$$;

revoke execute on function public.credit_balance(uuid), public.check_purchase(uuid, uuid, int, int), public.record_purchase(uuid, uuid, text, text), public.set_next_alarm(),
  public.call_blocker(uuid, uuid, boolean), public.save_alarm(uuid, uuid, uuid, time, text, smallint[], text, text, boolean, int, boolean), public.delete_alarm(uuid, uuid),
  public.claim_due_calls(int, boolean), public.save_call_content(uuid, text, text, text, text, boolean), public.advance_calls(), public.call_step(uuid, uuid, text, int, boolean),
  public.my_ringing_call() from public, anon, authenticated;
grant execute on function public.credit_balance(uuid), public.check_purchase(uuid, uuid, int, int), public.record_purchase(uuid, uuid, text, text),
  public.call_blocker(uuid, uuid, boolean), public.save_alarm(uuid, uuid, uuid, time, text, smallint[], text, text, boolean, int, boolean), public.delete_alarm(uuid, uuid),
  public.claim_due_calls(int, boolean), public.save_call_content(uuid, text, text, text, text, boolean), public.advance_calls(), public.call_step(uuid, uuid, text, int, boolean) to service_role;
grant execute on function public.my_ringing_call() to authenticated;
alter publication supabase_realtime add table public.calls;

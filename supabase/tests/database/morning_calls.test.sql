-- Credits and morning calls. Uses the seed's demo accounts.
begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;
select plan(41);
create temp table mine (a uuid);
create function pg_temp.f() returns uuid language sql as $$ select '22222222-2222-2222-2222-222222222222'::uuid $$;
create function pg_temp.p() returns uuid language sql as $$ select '11111111-1111-1111-1111-111111111111'::uuid $$;
create function pg_temp.c() returns uuid language sql as $$ select '44444444-4444-4444-4444-444444444444'::uuid $$;
create function pg_temp.say(t text, yes boolean default true) returns void language sql as
  $$ insert into public.consents (profile_id, consent_type, consent_version, granted, created_at) values (pg_temp.p(), t, 't', yes, clock_timestamp()) $$;
create function pg_temp.alarm(test boolean, a uuid default null, act boolean default true) returns uuid language sql as
  $$ select public.save_alarm(pg_temp.f(), pg_temp.c(), a, '07:00', 'Asia/Seoul', '{1,2,3,4,5,6,7}', 'Exam', 'en', act, 10, test) $$;
create function pg_temp.step(s text, test boolean default false, who uuid default pg_temp.f()) returns text language sql as
  $$ select public.call_step(who, (select id from public.calls where alarm_id = (select a from mine) order by due_at desc limit 1), s, 10, test) $$;
create function pg_temp.due(at interval default '1 minute') returns void language sql as $$ update public.alarms set next_fire_at = now() + at where id = (select a from mine) $$;
create function pg_temp.the(col text) returns text language plpgsql as $$ declare r text; begin
  execute format('select %I::text from public.calls where alarm_id = (select a from mine) order by due_at desc limit 1', col) into r; return r; end $$;

-- ---------- time zones ----------
select is(public.next_alarm('07:00', 'Asia/Seoul', '{1,2,3,4,5}', '2026-12-18 00:00+00'), '2026-12-20 22:00+00'::timestamptz, 'after Friday 9am in Seoul comes Monday 7am');
select is(public.next_alarm('07:00', 'America/New_York', '{1,2,3,4,5,6,7}', '2027-03-13 13:00+00'), '2027-03-14 11:00+00'::timestamptz, 'summer time starts: still 7am, one hour earlier');
select is(public.next_alarm('07:00', 'America/New_York', '{1,2,3,4,5,6,7}', '2026-10-31 12:00+00'), '2026-11-01 12:00+00'::timestamptz, 'and ends');
select is(public.next_alarm('07:00', 'Asia/Seoul', '{5}', '2026-12-17 22:00+00'), '2026-12-24 22:00+00'::timestamptz, 'at the very moment it rings, the next one is a week later');

-- ---------- credits ----------
select throws_ok($$select public.check_purchase(pg_temp.p(), 'c1000000-0000-0000-0000-000000000070', 50000, 200000)$$, '23514', 'fans_only', 'creator accounts don''t buy');
select is((public.check_purchase(pg_temp.f(), 'c1000000-0000-0000-0000-000000000070', 50000, 200000)).credits, 70, 'a fan can');
create temp table start as select public.credit_balance(pg_temp.f()) n;
select is(public.record_purchase(pg_temp.f(), 'c1000000-0000-0000-0000-000000000030', 'test', 'r1') - (select n from start), 30, 'a payment gives its credits');
select is(public.record_purchase(pg_temp.f(), 'c1000000-0000-0000-0000-000000000030', 'test', 'r1') - (select n from start), 30, 'the same payment again gives nothing');
select throws_ok($$select public.check_purchase(pg_temp.f(), 'c1000000-0000-0000-0000-000000000300', 15000, 200000)$$, '23514', 'daily_spending', 'the daily limit holds');
insert into public.spending_limits values (pg_temp.f(), 5000);
select throws_ok($$select public.check_purchase(pg_temp.f(), 'c1000000-0000-0000-0000-000000000070', 50000, 200000)$$, '23514', 'monthly_spending', 'and the lower one the fan chose');

-- 89,000 dong count as 4,450 won, on top of what was already spent in won.
create temp table spent as select coalesce(sum(public.limit_value(amount_minor, currency)), 0)::int n from public.payments
  where fan_id = pg_temp.f() and status in ('pending', 'succeeded') and created_at > now() - interval '30 days';
update public.spending_limits set monthly_minor = (select n from spent) + 4449 where fan_id = pg_temp.f();
select throws_ok($$select public.check_purchase(pg_temp.f(), 'c1000000-0000-0000-0000-000000001070', 50000, 200000)$$, '23514', 'monthly_spending', 'dong and won count towards one limit');
update public.spending_limits set monthly_minor = (select n from spent) + 4450 where fan_id = pg_temp.f();
select is((public.check_purchase(pg_temp.f(), 'c1000000-0000-0000-0000-000000001070', 50000, 200000)).currency, 'VND', 'a pack in dong can be bought within it');
select throws_ok($$select public.check_purchase(pg_temp.f(), 'c1000000-0000-0000-0000-000000001070', 2500 + 4449, 200000)$$, '23514', 'daily_spending', 'also for the day');
select throws_ok($$select public.limit_value(1, 'USD')$$, '23514', 'unknown_currency', 'an unknown currency is refused');

-- ---------- who can call ----------
select pg_temp.say(x) from unnest('{training_storage,ai_personality}'::text[]) x;
insert into public.persona_sources (id, creator_id, source, content) values ('ee000000-0000-0000-0000-000000000001', pg_temp.c(), 'own_words', 'hi');
select public.finish_identity_build(public.start_identity_build(pg_temp.c(), 'personality', 'claude', '{ee000000-0000-0000-0000-000000000001}'), null, '{}');
update public.creators set id_document_verified_at = now() where id = pg_temp.c();
update public.twins set status = 'live' where creator_id = pg_temp.c();
select throws_ok($$select pg_temp.alarm(true)$$, '23514', 'calls_unavailable', 'paid calls need the creator''s commercial permission');
select pg_temp.say('commercial_use');
select throws_ok($$select pg_temp.alarm(false)$$, '23514', 'calls_unavailable', 'and the creator''s own voice');
select pg_temp.say('voice_clone');
insert into public.creator_assets (id, creator_id, kind, status, storage_path, speaker_match_score) values ('ee000000-0000-0000-0000-000000000003', pg_temp.c(), 'voice_sample', 'accepted', 'v.mp3', 0.99);
select public.finish_identity_build(public.start_identity_build(pg_temp.c(), 'voice', 'elevenlabs', '{ee000000-0000-0000-0000-000000000003}'), 'voice-1', '{}');
insert into mine select pg_temp.alarm(false);
select ok((select next_fire_at > now() from public.alarms where id = (select a from mine)), 'a morning call is set for the next time');
select throws_ok($$select public.save_alarm(pg_temp.p(), pg_temp.c(), (select a from mine), '08:00', 'Asia/Seoul', '{1}', null, 'en', true, 10, false)$$, 'P0002', 'not_found', 'nobody else can change it');

-- ---------- ringing ----------
select is((select count(*) from public.claim_due_calls(10, false))::int, 0, 'nothing is due yet');
select pg_temp.due();
select is((select voice_id from public.claim_due_calls(10, false)), 'voice-1', 'when due it is prepared, in this creator''s voice');
select pg_temp.due();
select is((select count(*) from public.claim_due_calls(10, false))::int, 0, 'never twice for the same time');
update public.calls set ring_at = now() where alarm_id = (select a from mine);
select public.advance_calls();
select is(pg_temp.the('status'), 'scheduled', 'it doesn''t ring before it is ready');
select ok(not public.save_call_content(pg_temp.the('id')::uuid, 'i', 'g', null, null, false), 'no recording, no call');
select ok(public.save_call_content(pg_temp.the('id')::uuid, 'i', 'g', 'f/i.mp3', 'f/g.mp3', false), 'recorded');
select public.advance_calls();
select is(pg_temp.the('status'), 'ringing', 'now it rings');
select throws_ok($$select pg_temp.step('intro', false, pg_temp.p())$$, 'P0002', 'not_found', 'only for this fan');

-- ---------- answering ----------
select is(pg_temp.step('snooze'), 'scheduled', 'snoozed');
update public.calls set ring_at = now() where alarm_id = (select a from mine);
select public.advance_calls();
select is(pg_temp.step('intro'), 'ringing', 'answered: first the AI notice');
select is(public.credit_balance(pg_temp.f()) - (select n from start), 30, 'which costs nothing yet');
select is(pg_temp.step('heard'), 'in_progress', 'then the greeting');
select is(pg_temp.step('heard'), 'in_progress', 'a repeated request changes nothing');
select is(public.credit_balance(pg_temp.f()) - (select n from start), 20, 'charged exactly once');
select is(pg_temp.the('disclosure_played'), 'true', 'never in progress without the notice');
select is(pg_temp.step('end'), 'completed', 'hung up');
select throws_ok($$select pg_temp.step('heard')$$, '23514', 'call_over', 'an ended call stays ended');

-- ---------- not answered, and permission taken back ----------
select pg_temp.due('2 minutes');
select public.claim_due_calls(10, false);
select public.save_call_content(pg_temp.the('id')::uuid, 'i', 'g', 'f/i2.mp3', 'f/g2.mp3', false);
update public.calls set ring_at = now() where id = pg_temp.the('id')::uuid;
select public.advance_calls();
update public.calls set ring_at = now() - interval '11 minutes' where id = pg_temp.the('id')::uuid;
select public.advance_calls();
select is(pg_temp.the('status') || (public.credit_balance(pg_temp.f()) - (select n from start)), 'missed20', 'a missed call is free');
update public.calls set status = 'ringing', ring_at = now(), ended_at = null where id = pg_temp.the('id')::uuid;
select pg_temp.say('voice_clone', false);
select is(pg_temp.step('intro'), 'failed', 'voice taken back: the call is not played');
select is((select count(*) from public.pending_removals where ref in ('f/i.mp3', 'f/g.mp3', 'f/i2.mp3', 'f/g2.mp3'))::int, 4, 'and every recording is deleted');

-- ---------- access ----------
set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', pg_temp.f(), 'role', 'authenticated')::text, true);
select is((select count(*) from public.call_content)::int, 0, 'the words can''t be read around the notice');
select throws_ok($$select public.record_purchase(auth.uid(), 'c1000000-0000-0000-0000-000000000300', 'test', 'x')$$, '42501', null, 'nobody can give themselves credits');
select throws_ok($$insert into public.credit_ledger (fan_id, delta, reason) values (auth.uid(), 1000, 'promo')$$, '42501', null, 'nor write them directly');
reset role;
select * from finish();
rollback;

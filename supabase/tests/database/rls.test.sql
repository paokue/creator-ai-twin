-- RLS + safety-constraint tests. Run with `pnpm db:test` (supabase test db). Uses seed users.
begin;
create extension if not exists pgtap with schema extensions;
select plan(21);

-- ---------- every public table has RLS ----------
select is(
  (select count(*)::int from pg_tables where schemaname = 'public' and not rowsecurity),
  0, 'every public table has RLS enabled');

-- ---------- fixtures (as postgres) ----------
-- Chats made while trying the app don't count (undone by the rollback at the end).
delete from public.fan_creator_relationships where fan_id = '22222222-2222-2222-2222-222222222222';
insert into public.fan_creator_relationships (id, fan_id, creator_id)
values ('55555555-5555-5555-5555-555555555555', '22222222-2222-2222-2222-222222222222', '44444444-4444-4444-4444-444444444444');
insert into public.conversations (id, relationship_id)
values ('66666666-6666-6666-6666-666666666666', '55555555-5555-5555-5555-555555555555');
insert into public.messages (conversation_id, sender, content, is_ai_generated)
values ('66666666-6666-6666-6666-666666666666', 'fan', 'hello', false);
insert into public.credit_ledger (fan_id, delta, reason)
values ('22222222-2222-2222-2222-222222222222', 10, 'promo');

-- ---------- safety constraints ----------
select throws_ok(
  $$insert into public.messages (conversation_id, sender, content, is_ai_generated)
    values ('66666666-6666-6666-6666-666666666666', 'twin', 'hi', false)$$,
  '23514', null, 'twin messages must be labeled AI');

select throws_ok(
  $$insert into public.calls (type, status, disclosure_played) values ('ai_voice_chat', 'in_progress', false)$$,
  '23514', null, 'AI call cannot be in progress without disclosure');

select lives_ok(
  $$insert into public.calls (type, status, disclosure_played) values ('ai_alarm', 'in_progress', true)$$,
  'AI call with disclosure is allowed');

select throws_ok(
  $$update public.profiles set date_of_birth = current_date - interval '17 years' where id = '22222222-2222-2222-2222-222222222222'$$,
  '23514', null, 'under-18 DOB is rejected');

select throws_ok(
  $$update public.credit_ledger set delta = 1000 where fan_id = '22222222-2222-2222-2222-222222222222'$$,
  'P0001', null, 'credit ledger is append-only');

select throws_ok(
  $$insert into public.generated_media (twin_id, kind, storage_path, has_visible_ai_badge)
    select id, 'image', 'x.png', false from public.twins limit 1$$,
  '23514', null, 'images must carry the visible AI badge');

-- twin of an unverified creator cannot go live
update public.creators set verification_status = 'pending' where id = '44444444-4444-4444-4444-444444444444';
select throws_ok(
  $$update public.twins set status = 'live' where creator_id = '44444444-4444-4444-4444-444444444444'$$,
  '23514', null, 'unverified creator cannot publish a twin');
update public.creators set verification_status = 'verified' where id = '44444444-4444-4444-4444-444444444444';

-- double booking is impossible
insert into public.bookings (creator_id, fan_id, starts_at, ends_at, price_minor, currency)
values ('44444444-4444-4444-4444-444444444444', '22222222-2222-2222-2222-222222222222',
        '2030-01-01 10:00+00', '2030-01-01 10:15+00', 50000, 'THB');
select throws_ok(
  $$insert into public.bookings (creator_id, fan_id, starts_at, ends_at, price_minor, currency)
    values ('44444444-4444-4444-4444-444444444444', '22222222-2222-2222-2222-222222222222',
            '2030-01-01 10:10+00', '2030-01-01 10:25+00', 50000, 'THB')$$,
  '23P01', null, 'overlapping held/confirmed bookings are rejected');

-- ---------- as the fan ----------
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"22222222-2222-2222-2222-222222222222","role":"authenticated"}', true);

select is((select count(*)::int from public.profiles), 1, 'fan sees only own profile');
select is((select count(*)::int from public.messages), 1, 'fan sees own messages');
select is((select count(*)::int from public.credit_ledger), 0, 'fan cannot read ledger directly');
select is((select count(*)::int from public.bookings), 1, 'fan sees own bookings');

select throws_ok(
  $$update public.profiles set role = 'admin' where id = '22222222-2222-2222-2222-222222222222'$$,
  '42501', null, 'fan cannot change own role');

update public.profiles set display_name = 'Renamed Fan' where id = '22222222-2222-2222-2222-222222222222';
select is((select display_name from public.profiles), 'Renamed Fan', 'fan can update own display name');

select is(
  (select count(*)::int from public.messages where sender = 'fan'), 1, 'fan cannot insert messages (sanity count)');
select throws_ok(
  $$insert into public.messages (conversation_id, sender, content, is_ai_generated)
    values ('66666666-6666-6666-6666-666666666666', 'twin', 'fake', true)$$,
  '42501', null, 'fan cannot write messages directly');

-- ---------- as the creator ----------
select set_config('request.jwt.claims', '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}', true);
select is((select count(*)::int from public.messages), 0, 'creator cannot read fan chats (spec 12.7)');
select is((select count(*)::int from public.twins), 1, 'creator sees own twin');
select is((select count(*)::int from public.bookings), 1, 'creator sees bookings for them');

-- ---------- as admin ----------
select set_config('request.jwt.claims', '{"sub":"33333333-3333-3333-3333-333333333333","role":"authenticated"}', true);
select ok((select count(*) from public.profiles) >= 3, 'admin can read all profiles');

select * from finish();
rollback;

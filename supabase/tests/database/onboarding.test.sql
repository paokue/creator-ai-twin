-- Phase 1 onboarding rules (spec 12.2). Run with `pnpm db:test`. Uses seed users.
begin;
create extension if not exists pgtap with schema extensions;
select plan(12);

-- Fan and creator accounts are separate (decision 2026-11-27).
select throws_ok(
  $$insert into public.creators (profile_id, handle) values ('22222222-2222-2222-2222-222222222222', 'fan_tries')$$,
  '23514', null, 'a fan account cannot register as a creator');
select is(
  (select role::text from public.profiles where id = '22222222-2222-2222-2222-222222222222'), 'fan',
  'the fan account stays a fan');

-- An unverified creator: a separate creator account (reusing a seed user, made a creator here).
update public.profiles set role = 'creator' where id = '22222222-2222-2222-2222-222222222222';
insert into public.creators (id, profile_id, handle, verification_status)
values ('77777777-7777-7777-7777-777777777777', '22222222-2222-2222-2222-222222222222', 'pending_creator', 'pending');

select throws_ok(
  $$insert into public.creator_assets (creator_id, kind, storage_path)
    values ('77777777-7777-7777-7777-777777777777', 'photo', 'x/photo/a.jpg')$$,
  '23514', null, 'unverified creators cannot add likeness photos');

select throws_ok(
  $$insert into public.creator_assets (creator_id, kind, storage_path)
    values ('77777777-7777-7777-7777-777777777777', 'voice_sample', 'x/voice/a.webm')$$,
  '23514', null, 'unverified creators cannot add voice samples');

-- The seeded demo creator is verified.
select lives_ok(
  $$insert into public.creator_assets (id, creator_id, kind, storage_path)
    values ('88888888-8888-8888-8888-888888888888', '44444444-4444-4444-4444-444444444444', 'photo', 'y/photo/a.jpg')$$,
  'verified creators can upload photos (pending until matched)');

select throws_ok(
  $$update public.creator_assets set status = 'accepted' where id = '88888888-8888-8888-8888-888888888888'$$,
  '23514', null, 'a photo cannot be accepted without a face-match score');

select lives_ok(
  $$update public.creator_assets set status = 'accepted', face_match_similarity = 96
    where id = '88888888-8888-8888-8888-888888888888'$$,
  'a matched photo can be accepted');

-- Face-scan verified but no ID yet: can set up, cannot publish (decision 2026-11-27).
update public.creators set verification_status = 'verified', id_document_verified_at = null
  where id = '77777777-7777-7777-7777-777777777777';
insert into public.twins (creator_id) values ('77777777-7777-7777-7777-777777777777');
select throws_ok(
  $$update public.twins set status = 'live' where creator_id = '77777777-7777-7777-7777-777777777777'$$,
  '23514', null, 'a face-scan-only creator cannot publish before the ID check');
update public.creators set id_document_verified_at = now() where id = '77777777-7777-7777-7777-777777777777';
select throws_ok(
  $$update public.twins set status = 'live' where creator_id = '77777777-7777-7777-7777-777777777777'$$,
  '23514', 'Publishing requires a built and permitted personality', 'an ID alone is not enough: the personality must be built');
insert into public.consents (profile_id, consent_type, consent_version, granted) values
  ('22222222-2222-2222-2222-222222222222', 'ai_personality', 't', true), ('22222222-2222-2222-2222-222222222222', 'training_storage', 't', true);
insert into public.persona_sources (id, creator_id, source, content) values ('e0000000-0000-0000-0000-000000000002', '77777777-7777-7777-7777-777777777777', 'biography', 'test');
do $x$ begin perform public.finish_identity_build(public.start_identity_build('77777777-7777-7777-7777-777777777777', 'personality', 'test', '{e0000000-0000-0000-0000-000000000002}'), null, '{}'); end $x$;
select lives_ok(
  $$update public.twins set status = 'live' where creator_id = '77777777-7777-7777-7777-777777777777'$$,
  'an ID-verified creator with a built personality can publish');

insert into public.voice_phrase_challenges (creator_id, phrase, expires_at)
values ('44444444-4444-4444-4444-444444444444', 'golden teacup and quiet harbor shines 47', now() + interval '10 minutes');

-- As the creator: their own assets are visible, live-phrase answers are not.
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}', true);
select is((select count(*)::int from public.creator_assets), 1, 'creator sees their own assets');
select is((select count(*)::int from public.voice_phrase_challenges), 0, 'creators cannot read live phrases directly');

select * from finish();
rollback;

-- Two celebrities, two identities that can never mix. Permissions are separate and taking one back works at once. Run with `pnpm db:test`.
begin;
create extension if not exists pgtap with schema extensions;
select plan(40);

-- A = the seeded creator. B = another creator account. F = a fan.
insert into auth.users (id, email, raw_user_meta_data) values
  ('a0000000-0000-0000-0000-0000000000bb', 'b-identity@example.com', '{"display_name":"B","date_of_birth":"1990-01-01","account_type":"creator"}');
insert into public.creators (id, profile_id, handle, verification_status, id_document_verified_at)
  values ('b0000000-0000-0000-0000-0000000000bb', 'a0000000-0000-0000-0000-0000000000bb', 'b_identity', 'verified', null);
insert into public.twins (creator_id) values ('b0000000-0000-0000-0000-0000000000bb');
update public.twins set status = 'draft' where creator_id = '44444444-4444-4444-4444-444444444444';
create function pg_temp.a() returns uuid language sql as $$ select '44444444-4444-4444-4444-444444444444'::uuid $$;
create function pg_temp.b() returns uuid language sql as $$ select 'b0000000-0000-0000-0000-0000000000bb'::uuid $$;
create function pg_temp.f() returns uuid language sql as $$ select '22222222-2222-2222-2222-222222222222'::uuid $$;
-- Each record is a moment later, as in real life.
create function pg_temp.allow(who uuid, what text, yes boolean default true) returns void language sql as $$
  insert into public.consents (profile_id, consent_type, consent_version, granted, created_at)
    select profile_id, what, 't', yes, clock_timestamp() from public.creators where id = who $$;

-- ---------- materials ----------
select throws_ok($$insert into public.persona_sources (creator_id, source, content) values (pg_temp.a(), 'fact', 'x')$$, '23514', 'consent_required', 'no materials without permission to store them');
select pg_temp.allow(pg_temp.a(), 'training_storage'), pg_temp.allow(pg_temp.b(), 'training_storage');
insert into public.persona_sources (id, creator_id, source, content) values
  ('c0000000-0000-0000-0000-00000000000a', pg_temp.a(), 'own_words', 'A says: fair trade.'), ('c0000000-0000-0000-0000-00000000000b', pg_temp.b(), 'own_words', 'B says: BUTTER!!!');
insert into public.creator_assets (id, creator_id, kind, storage_path, status, face_match_similarity, speaker_match_score) values
  ('d0000000-0000-0000-0000-00000000000a', pg_temp.a(), 'photo', 'a/1.jpg', 'accepted', 97, null), ('d0000000-0000-0000-0000-00000000000b', pg_temp.b(), 'photo', 'b/1.jpg', 'accepted', 97, null),
  ('d0000000-0000-0000-0000-0000000000aa', pg_temp.a(), 'voice_sample', 'a/1.m4a', 'accepted', null, 0.9), ('d0000000-0000-0000-0000-0000000000ab', pg_temp.a(), 'photo', 'a/2.jpg', 'pending', null, null);

-- ---------- permissions are separate ----------
select throws_ok($$select public.start_identity_build(pg_temp.a(), 'personality', 't', '{c0000000-0000-0000-0000-00000000000a}')$$, '23514', 'consent_required', 'storing alone does not allow a personality');
select pg_temp.allow(pg_temp.a(), 'ai_personality'), pg_temp.allow(pg_temp.b(), 'ai_personality');
select ok(public.identity_allowed(pg_temp.a(), 'personality'), 'personality allowed');
select ok(not public.identity_allowed(pg_temp.a(), 'appearance') and not public.identity_allowed(pg_temp.a(), 'voice'), 'which allows neither photos nor voice');
select pg_temp.allow(pg_temp.a(), 'likeness_clone');
select ok(not public.identity_allowed(pg_temp.a(), 'appearance'), 'likeness alone does not allow making images');
select pg_temp.allow(pg_temp.a(), 'image_generation'), pg_temp.allow(pg_temp.a(), 'voice_clone'), pg_temp.allow(pg_temp.b(), 'likeness_clone'), pg_temp.allow(pg_temp.b(), 'image_generation');

-- ---------- never another creator's materials ----------
select throws_ok($$select public.start_identity_build(pg_temp.a(), 'personality', 't', '{c0000000-0000-0000-0000-00000000000b}')$$, '23514', 'foreign_material', 'A cannot learn from B''s words');
select throws_ok($$select public.start_identity_build(pg_temp.a(), 'personality', 't', '{c0000000-0000-0000-0000-00000000000a,c0000000-0000-0000-0000-00000000000b}')$$, '23514', 'foreign_material', 'not even mixed with their own');
select throws_ok($$select public.start_identity_build(pg_temp.a(), 'appearance', 't', '{d0000000-0000-0000-0000-00000000000b}')$$, '23514', 'foreign_material', 'A cannot train on B''s photos');
select throws_ok($$select public.start_identity_build(pg_temp.a(), 'appearance', 't', '{d0000000-0000-0000-0000-0000000000ab}')$$, '23514', 'foreign_material', 'nor on a photo that was not matched to them');
select throws_ok($$select public.start_identity_build(pg_temp.a(), 'voice', 't', '{d0000000-0000-0000-0000-00000000000a}')$$, '23514', 'foreign_material', 'a photo is not a recording');

-- ---------- ready means really built ----------
create temp table built (who text, system text, id uuid);
insert into built select 'a', 'personality', public.start_identity_build(pg_temp.a(), 'personality', 't', '{c0000000-0000-0000-0000-00000000000a}');
select ok(not public.identity_ready(pg_temp.a(), 'personality'), 'a started build is not ready');
select throws_ok($$select public.start_identity_build(pg_temp.a(), 'personality', 't', '{c0000000-0000-0000-0000-00000000000a}')$$, '23505', null, 'one build at a time');
select throws_ok($$update public.identity_builds set status = 'ready' where id = (select id from built)$$, '23514', null, 'it cannot be called ready without a result');
select ok(public.finish_identity_build((select id from built where who = 'a'), null, '{"summary":"A"}'), 'finished');
insert into built select 'b', 'personality', public.start_identity_build(pg_temp.b(), 'personality', 't', '{c0000000-0000-0000-0000-00000000000b}');
select ok(public.finish_identity_build((select id from built where who = 'b'), null, '{"summary":"B"}'), 'B finished');
select is((select string_agg(i.personality ->> 'summary' || ':' || (i.sources -> 0 ->> 'content'), '|') from (select * from public.chat_identity(pg_temp.a()) union all select * from public.chat_identity(pg_temp.b())) i),
  'A:A says: fair trade.|B:B says: BUTTER!!!', 'each AI gets its own personality and words only');
select throws_ok($$update public.identity_builds set creator_id = pg_temp.b() where id = (select id from built where who = 'a')$$, null, null, 'an identity cannot be moved to someone else');

insert into built select 'a', 'appearance', public.start_identity_build(pg_temp.a(), 'appearance', 'fal', '{d0000000-0000-0000-0000-00000000000a}');
insert into built select 'b', 'appearance', public.start_identity_build(pg_temp.b(), 'appearance', 'fal', '{d0000000-0000-0000-0000-00000000000b}');
insert into built select 'a', 'voice', public.start_identity_build(pg_temp.a(), 'voice', 'elevenlabs', '{d0000000-0000-0000-0000-0000000000aa}');
select public.finish_identity_build(id, who || '-ref', jsonb_build_object('lora_url', 'https://x/' || who, 'trigger', 'tm' || who)) from built where system = 'appearance';
select public.finish_identity_build(id, 'voice-a', '{}') from built where system = 'voice';

-- ---------- going public ----------
select throws_ok($$update public.twins set status = 'live' where creator_id = pg_temp.b()$$, '23514', null, 'B is not public without an ID check');
select throws_ok($$select public.request_publish(pg_temp.b(), 'Real B', pg_temp.a() || '/id/x.jpg', pg_temp.b() || '/authorization/x.jpg')$$, '23514', 'foreign_material', 'documents of someone else refused');
create temp table pub as select public.request_publish(pg_temp.b(), 'Real B', pg_temp.b() || '/id/x.jpg', pg_temp.b() || '/authorization/x.jpg') id;
grant select on pub, built to authenticated;
set local role authenticated;
set local request.jwt.claims = '{"sub":"a0000000-0000-0000-0000-0000000000bb","role":"authenticated"}';
select throws_ok($$select public.admin_review_publish((select id from pub), 'approve', 'mine')$$, '42501', null, 'a creator cannot approve themselves');
select is((select count(*) from public.identity_builds)::int, 0, 'builds (model addresses, voice ids) are not readable by creators');
select throws_ok($$select * from public.chat_identity(pg_temp.a())$$, '42501', null, 'nobody can read another identity through the API');
set local request.jwt.claims = '{"sub":"33333333-3333-3333-3333-333333333333","role":"authenticated"}';
select throws_ok($$select public.admin_review_publish((select id from pub), 'approve', 'looks fine')$$, '23514', 'open_documents_first', 'an admin has to open both documents first');
select lives_ok($$select * from public.admin_open_file('id_document', (select id from pub))$$, 'admin opens the ID');
select lives_ok($$select * from public.admin_open_file('authorization_document', (select id from pub))$$, 'admin opens the authorization');
select lives_ok($$select public.admin_review_publish((select id from pub), 'approve', 'Documents match')$$, 'then approval works');
reset role;
select is((select status from public.twins where creator_id = pg_temp.b()), 'live', 'B is public');
select is((select count(*) from public.pending_removals where ref = pg_temp.b() || '/id/x.jpg')::int, 1, 'the ID image is queued for deletion');

-- ---------- photos and voice for a fan ----------
update public.creators set id_document_verified_at = now() where id = pg_temp.a();
update public.twins set status = 'live' where creator_id = pg_temp.a();
select throws_ok($$select * from public.request_photo(pg_temp.f(), pg_temp.b(), (select id from public.scene_catalog limit 1), 3)$$, '23514', 'chat_first', 'photos are for fans who chat with them');
delete from public.fan_creator_relationships where fan_id = pg_temp.f();
insert into public.fan_creator_relationships (id, fan_id, creator_id) values ('f0000000-0000-0000-0000-00000000000a', pg_temp.f(), pg_temp.a()), ('f0000000-0000-0000-0000-00000000000b', pg_temp.f(), pg_temp.b());
insert into public.conversations (id, relationship_id) values ('f1000000-0000-0000-0000-00000000000a', 'f0000000-0000-0000-0000-00000000000a'), ('f1000000-0000-0000-0000-00000000000b', 'f0000000-0000-0000-0000-00000000000b');
create temp table asked as select 'a' who, * from public.request_photo(pg_temp.f(), pg_temp.a(), (select id from public.scene_catalog where is_active limit 1), 3)
  union all select 'b', * from public.request_photo(pg_temp.f(), pg_temp.b(), (select id from public.scene_catalog where is_active limit 1), 3);
select is((select string_agg(who || '=' || lora_url || '=' || trigger_word, ' ' order by who) from asked), 'a=https://x/a=tma b=https://x/b=tmb', 'each photo uses that creator''s own trained model');
select throws_ok($$update public.generated_media set build_id = (select id from built where who = 'b' and system = 'appearance') where id = (select media_id from asked where who = 'a')$$, '23514', 'foreign_identity', 'a photo of A can never use B''s model');
select throws_ok($$select public.finish_media((select media_id from asked where who = 'a'), 'f/a.jpg')$$, '23514', null, 'a photo without face check and C2PA record cannot be delivered');
select ok(public.finish_media((select media_id from asked where who = 'a'), 'f/a.jpg', 'p', 'urn:c2pa:x', 98, 0.07), 'a checked photo is delivered');
select is((select string_agg(conversation_id::text || is_ai_generated, ',') from public.messages where media_id = (select media_id from asked where who = 'a')), 'f1000000-0000-0000-0000-00000000000atrue', 'into the chat with A, marked as AI');
insert into public.messages (id, conversation_id, sender, content, is_ai_generated) values
  ('f2000000-0000-0000-0000-00000000000a', 'f1000000-0000-0000-0000-00000000000a', 'twin', 'hi', true), ('f2000000-0000-0000-0000-00000000000b', 'f1000000-0000-0000-0000-00000000000b', 'twin', 'HI!!!', true);
select is((select voice_id from public.request_voice(pg_temp.f(), 'f2000000-0000-0000-0000-00000000000a', 5)), 'voice-a', 'A''s message is read in A''s voice');
select throws_ok($$select * from public.request_voice(pg_temp.f(), 'f2000000-0000-0000-0000-00000000000b', 5)$$, '23514', 'voice_unavailable', 'B has no voice: no stand-in is used');

-- ---------- taking permissions back ----------
select pg_temp.allow(pg_temp.a(), 'voice_clone', false);
select ok(not public.identity_ready(pg_temp.a(), 'voice') and public.identity_ready(pg_temp.a(), 'personality') and public.identity_ready(pg_temp.a(), 'appearance'), 'taking voice back leaves chat and photos alone');
select is((select count(*) from public.pending_removals where provider = 'elevenlabs' and ref = 'voice-a')::int, 1, 'the cloned voice is queued for deletion at the provider');
select pg_temp.allow(pg_temp.a(), 'training_storage', false);
select is((select string_agg(x, ',') from (select (select status from public.twins where creator_id = pg_temp.a()) x union all select (select count(*) from public.creator_assets where creator_id = pg_temp.a())::text
  union all select (select count(*) from public.persona_sources where creator_id = pg_temp.a())::text union all select (select count(*) from public.generated_media m join public.twins t on t.id = m.twin_id where t.creator_id = pg_temp.a() and m.status = 'ready')::text) y),
  'paused,0,0,0', 'taking storage back stops the AI and removes every photo, recording, text and generated photo');
select ok(public.identity_ready(pg_temp.b(), 'personality') and (select status from public.twins where creator_id = pg_temp.b()) = 'live', 'B is untouched');

select * from finish();
rollback;

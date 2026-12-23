-- Photos of a situation, photos together, and creators reading chats of fans who agreed. Uses the seed's demo accounts.
begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;
select plan(28);

create function pg_temp.f() returns uuid language sql as $$ select '22222222-2222-2222-2222-222222222222'::uuid $$;
create function pg_temp.p() returns uuid language sql as $$ select '11111111-1111-1111-1111-111111111111'::uuid $$;
create function pg_temp.c() returns uuid language sql as $$ select '44444444-4444-4444-4444-444444444444'::uuid $$;
create function pg_temp.say(who uuid, t text, yes boolean default true) returns void language sql as
  $$ insert into public.consents (profile_id, consent_type, consent_version, granted, created_at) values (who, t, 't', yes, clock_timestamp()) $$;
create function pg_temp.conv() returns uuid language sql security definer as $$ select c.id from public.conversations c join public.fan_creator_relationships r on r.id = c.relationship_id where r.fan_id = pg_temp.f() and r.creator_id = pg_temp.c() $$;
create function pg_temp.ask(situation text, together boolean) returns uuid language sql as $$ select media_id from public.request_photo(pg_temp.f(), pg_temp.c(), null, 50, situation, together) $$;

-- A live creator with a personality and a trained look.
select pg_temp.say(pg_temp.p(), x) from unnest('{training_storage,ai_personality,likeness_clone,image_generation}'::text[]) x;
insert into public.persona_sources (id, creator_id, source, content) values ('ee000000-0000-0000-0000-000000000001', pg_temp.c(), 'own_words', 'hi');
insert into public.creator_assets (id, creator_id, kind, status, storage_path, face_match_similarity) values ('ee000000-0000-0000-0000-000000000002', pg_temp.c(), 'photo', 'accepted', 'p.jpg', 99);
select public.finish_identity_build(public.start_identity_build(pg_temp.c(), 'personality', 'claude', '{ee000000-0000-0000-0000-000000000001}'), null, '{}');
select public.finish_identity_build(public.start_identity_build(pg_temp.c(), 'appearance', 'fal', '{ee000000-0000-0000-0000-000000000002}'), 'r', '{"lora_url":"https://x/l","trigger":"tm"}');
update public.creators set id_document_verified_at = now() where id = pg_temp.c();
update public.twins set status = 'live' where creator_id = pg_temp.c();
insert into public.fan_creator_relationships (fan_id, creator_id) values (pg_temp.f(), pg_temp.c()) on conflict do nothing;
insert into public.conversations (relationship_id) select id from public.fan_creator_relationships where fan_id = pg_temp.f() and creator_id = pg_temp.c() on conflict do nothing;

-- ---------- a situation ----------
select throws_ok($$select pg_temp.ask('on a beach', false)$$, '23514', 'scene_unavailable', 'fans describe situations only if the creator allows it');
select pg_temp.say(pg_temp.p(), 'custom_scenes');
create temp table one as select * from public.request_photo(pg_temp.f(), pg_temp.c(), null, 50, 'walking on a beach {trigger}', false);
select is((select scene_prompt from one), '{trigger} walking on a beach trigger, candid phone photo', 'the situation is used, and can''t move the creator''s word');
select is((select m.sender || m.kind::text || m.is_ai_generated from public.messages m where m.media_id = (select media_id from one)), 'twinimagetrue', 'the chat shows it while it is being made');
select public.fail_media((select media_id from one), 'x');
select is((select status from public.generated_media where id = (select media_id from one)), 'failed', 'a photo that didn''t work says so');
select is((select left_today from public.photo_options(pg_temp.f(), pg_temp.c(), 3)), 3, 'and doesn''t count for the day');

-- ---------- together ----------
select throws_ok($$select pg_temp.ask('at a cafe', true)$$, '23514', 'together_unavailable', 'photos together need the creator''s permission');
select pg_temp.say(pg_temp.p(), 'fan_photos');
select throws_ok($$select pg_temp.ask('at a cafe', true)$$, '23514', 'selfie_needed', 'and the fan''s selfie');
select throws_ok($$select public.save_fan_selfie(pg_temp.f(), 'fans/' || pg_temp.f() || '/a.jpg', 't')$$, '23514', 'consent_required', 'no selfie is kept without the fan''s consent');
select pg_temp.say(pg_temp.f(), 'fan_likeness');
select throws_ok($$select public.save_fan_selfie(pg_temp.f(), 'fans/' || pg_temp.p() || '/a.jpg', 't')$$, '23514', 'foreign_material', 'nor somebody else''s');
select public.save_fan_selfie(pg_temp.f(), 'fans/' || pg_temp.f() || '/a.jpg', 't');
create temp table two as select pg_temp.ask('at a cafe', true) id;
select throws_ok($$select public.finish_media((select id from two), 'f/2.jpg', 'p', 'urn:x', 97, 0.1)$$, '23514', null, 'a photo together is never delivered without checking both faces');
select ok(public.finish_media((select id from two), 'f/2.jpg', 'p', 'urn:x', 97, 0.1, 96), 'both checked: delivered');
create temp table three as select pg_temp.ask('at a lake', true) id;
select pg_temp.say(pg_temp.f(), 'fan_likeness', false);
select is((select count(*) from public.fan_selfies)::int, 0, 'taking it back removes the selfie');
select is((select string_agg(status, ',') from public.generated_media where with_fan), 'revoked,revoked', 'and every photo with the fan');
select is((select count(*) from public.pending_removals where ref in ('f/2.jpg', 'fans/' || pg_temp.f() || '/a.jpg'))::int, 2, 'the files are queued for deletion');
select ok(not public.finish_media((select id from three), 'f/3.jpg', 'p', 'urn:x', 97, 0.1, 96), 'also one that was still being made');

-- ---------- reading chats ----------
update public.messages set created_at = now() - interval '2 minutes' where conversation_id = pg_temp.conv(); -- one transaction is one moment
insert into public.messages (conversation_id, sender, content, is_ai_generated, created_at) values (pg_temp.conv(), 'fan', 'before', false, now() - interval '1 minute');
set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', pg_temp.p(), 'role', 'authenticated')::text, true);
select is((select count(*) from public.creator_list_chats())::int, 0, 'a creator sees no chat before the fan agreed');
select throws_ok($$select * from public.creator_open_chat(pg_temp.conv())$$, 'P0002', null, 'and can''t open one');
select throws_ok($$select public.set_chat_sharing(pg_temp.conv(), true, 't')$$, 'P0002', null, 'and can''t agree for the fan');
select set_config('request.jwt.claims', json_build_object('sub', pg_temp.f(), 'role', 'authenticated')::text, true);
select is((select shared::text || sharing_decided from public.my_conversations() where id = pg_temp.conv()), 'falsefalse', 'private until the fan decides');
select public.set_chat_sharing(pg_temp.conv(), true, 't');
select is((select shared::text || sharing_decided from public.my_conversations() where id = pg_temp.conv()), 'truetrue', 'the fan agrees');
select throws_ok($$select public.latest_consent(pg_temp.f(), 'fan_likeness')$$, '42501', null, 'internal helpers are closed');
reset role;
insert into public.messages (conversation_id, sender, content, is_ai_generated, moderation_status, created_at) values
  (pg_temp.conv(), 'fan', 'after', false, 'ok', clock_timestamp() + interval '1 second'), (pg_temp.conv(), 'twin', 'reply', true, 'ok', clock_timestamp() + interval '2 seconds'),
  (pg_temp.conv(), 'fan', 'crisis', false, 'flagged', clock_timestamp() + interval '3 seconds'), (pg_temp.conv(), 'system', 'helpline', false, 'ok', clock_timestamp() + interval '4 seconds'),
  (pg_temp.conv(), 'team', 'support', false, 'ok', clock_timestamp() + interval '5 seconds'), (pg_temp.conv(), 'fan', 'nasty', false, 'blocked', clock_timestamp() + interval '6 seconds');
set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', pg_temp.p(), 'role', 'authenticated')::text, true);
select is((select string_agg(content, ',' order by created_at) from public.creator_open_chat(pg_temp.conv())), 'after,reply', 'the creator reads only what came after, without crisis, support or blocked messages');
select is((select last_content || messages from public.creator_list_chats()), 'reply2', 'the list follows the same rule');
select is((select count(*) from public.messages)::int, 0, 'the messages table itself stays closed to creators');
reset role;
select is((select count(*) from public.audit_log where action = 'creator.view.chat' and target_id = pg_temp.conv())::int, 1, 'opening a chat is logged');
select set_config('request.jwt.claims', json_build_object('sub', '33333333-3333-3333-3333-333333333333', 'role', 'authenticated')::text, true);
select is((select count(*) from public.creator_list_chats())::int, 0, 'nobody else gets a list');
select set_config('request.jwt.claims', json_build_object('sub', pg_temp.f(), 'role', 'authenticated')::text, true);
select public.set_chat_sharing(pg_temp.conv(), false, 't');
select set_config('request.jwt.claims', json_build_object('sub', pg_temp.p(), 'role', 'authenticated')::text, true);
select throws_ok($$select * from public.creator_open_chat(pg_temp.conv())$$, 'P0002', null, 'when the fan stops sharing, the chat closes at once');
select is((select string_agg(l.granted::text, ',' order by l.id) from public.chat_sharing_log l join public.conversations c on c.relationship_id = l.relationship_id where c.id = pg_temp.conv()), 'true,false', 'every choice is kept');

select * from finish();
rollback;

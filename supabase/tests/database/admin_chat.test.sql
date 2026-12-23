-- Admin chat: admins only, every opening logged, staff never pose as the AI or the creator. Run with `pnpm db:test`.
begin;
create extension if not exists pgtap with schema extensions;
select plan(74);

delete from public.fan_creator_relationships where fan_id = '22222222-2222-2222-2222-222222222222';
insert into public.fan_creator_relationships (id, fan_id, creator_id) values
  ('b0000000-0000-0000-0000-000000000001', '22222222-2222-2222-2222-222222222222', '44444444-4444-4444-4444-444444444444');
insert into public.conversations (id, relationship_id) values ('b0000000-0000-0000-0000-000000000002', 'b0000000-0000-0000-0000-000000000001');
insert into public.messages (conversation_id, sender, content, is_ai_generated) values ('b0000000-0000-0000-0000-000000000002', 'fan', 'hello', false);
insert into storage.objects (bucket_id, name) values ('team-media', 'b0000000-0000-0000-0000-000000000002/a.jpg'), ('team-media', 'other/b.jpg');
-- Going live needs a personality built from the creator's own materials (digital_identity migration).
insert into public.consents (profile_id, consent_type, consent_version, granted) values ('11111111-1111-1111-1111-111111111111', 'ai_personality', 't', true), ('11111111-1111-1111-1111-111111111111', 'training_storage', 't', true);
insert into public.persona_sources (id, creator_id, source, content) values ('e0000000-0000-0000-0000-000000000001', '44444444-4444-4444-4444-444444444444', 'biography', 'test');
do $x$ begin perform public.finish_identity_build(public.start_identity_build('44444444-4444-4444-4444-444444444444', 'personality', 'test', '{e0000000-0000-0000-0000-000000000001}'), null, '{}'); end $x$;
update public.twins set status = 'draft' where creator_id = '44444444-4444-4444-4444-444444444444';

select throws_ok($$insert into public.messages (conversation_id, sender, content, is_ai_generated) values ('b0000000-0000-0000-0000-000000000002', 'team', 'x', true)$$, '23514', null, 'a team message can never be marked as AI');
select throws_ok($$insert into public.messages (conversation_id, sender, attachment_path, is_ai_generated) values ('b0000000-0000-0000-0000-000000000002', 'twin', 'x', true)$$, '23514', null, 'the AI cannot send an uploaded file');

set local role authenticated;
set local request.jwt.claims = '{"sub":"22222222-2222-2222-2222-222222222222","role":"authenticated"}';
select throws_ok($$select * from public.admin_list_chats()$$, '42501', null, 'fan: no chat list');
select throws_ok($$select * from public.admin_open_chat('b0000000-0000-0000-0000-000000000002')$$, '42501', null, 'fan: cannot open through the admin function');
select throws_ok($$select public.admin_send_message('b0000000-0000-0000-0000-000000000002', 'x')$$, '42501', null, 'fan: cannot send as the team');
select throws_ok($$select public.admin_start_chat('fan@example.com', '44444444-4444-4444-4444-444444444444')$$, '42501', null, 'fan: cannot start through the admin function');
select throws_ok($$insert into storage.objects (bucket_id, name) values ('team-media', 'b0000000-0000-0000-0000-000000000002/z.jpg')$$, '42501', null, 'fan: cannot upload team files');
select is((select count(*) from storage.objects where bucket_id = 'team-media')::int, 0, 'fan: no files before one is sent');

-- The creator in this chat still can't read it.
set local request.jwt.claims = '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}';
select throws_ok($$select * from public.admin_open_chat('b0000000-0000-0000-0000-000000000002')$$, '42501', null, 'creator: cannot open a fan chat');

set local request.jwt.claims = '{"sub":"33333333-3333-3333-3333-333333333333","role":"authenticated"}';
select is((select messages from public.admin_list_chats(p_id => 'b0000000-0000-0000-0000-000000000002'))::int, 1, 'admin: chat is listed');
select is((select count(*) from public.admin_list_chats('%', 100))::int, 0, 'search treats % as a character');
select is((select content from public.admin_open_chat('b0000000-0000-0000-0000-000000000002')), 'hello', 'admin: can open a chat');
select lives_ok($$select * from public.admin_open_chat('b0000000-0000-0000-0000-000000000002')$$, 'admin: can open it again');
select is((select count(*) from public.audit_log where action = 'admin.view.chat' and target_id = 'b0000000-0000-0000-0000-000000000002')::int, 1, 'opening is logged, once per visit');
select throws_ok($$select public.admin_send_message('b0000000-0000-0000-0000-000000000002', '   ')$$, '23514', 'message_invalid', 'empty message refused');
select throws_ok($$select public.admin_send_message('b0000000-0000-0000-0000-000000000002', null, 'other/b.jpg', 'image/jpeg')$$, '23514', 'message_invalid', 'file from another chat refused');
select lives_ok($$select public.admin_send_message('b0000000-0000-0000-0000-000000000002', 'hi from the team')$$, 'admin: sends text');
select lives_ok($$select public.admin_send_message('b0000000-0000-0000-0000-000000000002', null, 'b0000000-0000-0000-0000-000000000002/a.jpg', 'image/jpeg')$$, 'admin: sends an image');
select is((select count(*) from public.audit_log where action = 'admin.chat.send' and target_id = 'b0000000-0000-0000-0000-000000000002')::int, 2, 'sending is logged');
select throws_ok($$select public.admin_start_chat('fan@example.com', '44444444-4444-4444-4444-444444444444')$$, '23514', 'creator_not_live', 'cannot start a chat with an unpublished creator');
select throws_ok($$select public.admin_start_chat('creator@example.com', '44444444-4444-4444-4444-444444444444')$$, 'P0002', 'fan_not_found', 'cannot start a chat with a creator account');

set local request.jwt.claims = '{"sub":"22222222-2222-2222-2222-222222222222","role":"authenticated"}';
select is((select string_agg(distinct sender::text || is_ai_generated, ',') from public.messages where sender <> 'fan'), 'teamfalse', 'fan: sees it as the team, not AI');
select is((select count(*) from storage.objects where bucket_id = 'team-media')::int, 1, 'fan: can open only the file sent to them');
select is((select count(*) from public.my_conversations())::int, 1, 'fan: sees only their own chats');
select is((select unread from public.my_conversations()), 2, 'fan: two unread');
set local request.jwt.claims = '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}';
select lives_ok($$select public.mark_chat_read('b0000000-0000-0000-0000-000000000002')$$, 'someone else marking it read does nothing');
set local request.jwt.claims = '{"sub":"22222222-2222-2222-2222-222222222222","role":"authenticated"}';
select is((select unread from public.my_conversations()), 2, 'fan: still two unread');
select public.mark_chat_read('b0000000-0000-0000-0000-000000000002');
select is((select unread from public.my_conversations()), 0, 'fan: none unread after opening');

-- ---------- fan replies ----------
select throws_ok($$select public.save_fan_message('b0000000-0000-0000-0000-000000000002', 'x', 'ok', 'allowed', '[]', 't')$$, '42501', null, 'fan: cannot skip the safety check');
select throws_ok($$insert into public.messages (conversation_id, sender, content, is_ai_generated) values ('b0000000-0000-0000-0000-000000000002', 'fan', 'x', false)$$, '42501', null, 'fan: cannot write a message directly');
set local role service_role;
select lives_ok($$select public.save_fan_message('b0000000-0000-0000-0000-000000000002', 'bad', 'blocked', 'blocked', '["sexual"]', 't')$$, 'blocked message is kept for review');
set local role authenticated;
set local request.jwt.claims = '{"sub":"33333333-3333-3333-3333-333333333333","role":"authenticated"}';
select is((select waiting from public.admin_list_chats(p_id => 'b0000000-0000-0000-0000-000000000002')), false, 'a blocked message does not ask for a reply');
set local role service_role;
select lives_ok($$select public.save_fan_message('b0000000-0000-0000-0000-000000000002', 'help', 'flagged', 'escalated', '["self_harm"]', 't', 'crisis help')$$, 'crisis message is saved');
set local role authenticated;
select is((select waiting from public.admin_list_chats(p_id => 'b0000000-0000-0000-0000-000000000002')), true, 'it waits for a person, even after the automatic help');
select is((select count(*) from public.moderation_events e join lateral (select 1) x on true where e.action = 'escalated' and e.reviewed_at is null and e.provider = 't')::int, 1, 'it is in the moderation queue');
select is((select string_agg(sender, ',') from (select sender from public.admin_open_chat('b0000000-0000-0000-0000-000000000002', 2)) s), 'fan,system', 'help comes straight after the message');
set local request.jwt.claims = '{"sub":"22222222-2222-2222-2222-222222222222","role":"authenticated"}';
select throws_ok($$select public.admin_chats_waiting()$$, '42501', null, 'fan: no waiting count');
select throws_ok($$select public.chat_is_waiting('b0000000-0000-0000-0000-000000000002')$$, '42501', null, 'helper is not public');

-- ---------- read receipts ----------
set local role service_role;
select public.save_fan_message('b0000000-0000-0000-0000-000000000002', 'seen?', 'ok', 'allowed', '[]', 't');
set local role authenticated;
select is((select last_message_at <= coalesce(team_last_read_at, '-infinity') from public.my_conversations()), false, 'fan: new message is not read yet');
set local request.jwt.claims = '{"sub":"33333333-3333-3333-3333-333333333333","role":"authenticated"}';
select is((select unread from public.admin_list_chats(p_id => 'b0000000-0000-0000-0000-000000000002')), 1, 'admin: one new message, listing does not mark it read');
select is((select content from public.admin_open_chat('b0000000-0000-0000-0000-000000000002', 1)), 'seen?', 'admin opens the chat');
select is((select unread from public.admin_list_chats(p_id => 'b0000000-0000-0000-0000-000000000002')), 0, 'admin: nothing new after opening');
select public.admin_send_message('b0000000-0000-0000-0000-000000000002', 'yes');
select is((select last_sent_read from public.admin_list_chats(p_id => 'b0000000-0000-0000-0000-000000000002')), false, 'admin: the answer is not read yet');
set local request.jwt.claims = '{"sub":"22222222-2222-2222-2222-222222222222","role":"authenticated"}';
select public.mark_chat_read('b0000000-0000-0000-0000-000000000002');
set local request.jwt.claims = '{"sub":"33333333-3333-3333-3333-333333333333","role":"authenticated"}';
select is((select last_sent_read from public.admin_list_chats(p_id => 'b0000000-0000-0000-0000-000000000002')), true, 'admin: read once the fan opens the chat');
-- ---------- a fan starts a chat ----------
set local role service_role;
update public.twins set status = 'live' where creator_id = '44444444-4444-4444-4444-444444444444';
delete from public.fan_creator_relationships where fan_id = '22222222-2222-2222-2222-222222222222';
set local role authenticated;
set local request.jwt.claims = '{"sub":"22222222-2222-2222-2222-222222222222","role":"authenticated"}';
select lives_ok($$select public.start_chat('44444444-4444-4444-4444-444444444444')$$, 'fan: starts a chat with a live creator');
select is(public.start_chat('44444444-4444-4444-4444-444444444444'), (select id from public.my_conversations()), 'fan: starting again opens the same chat');
select is((select count(*) from public.my_conversations())::int, 1, 'fan: there is still one chat');
select throws_ok($$select public.start_chat('b0000000-0000-0000-0000-00000000000f')$$, '23514', 'creator_not_live', 'unknown creator refused');
set local request.jwt.claims = '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}';
select throws_ok($$select public.start_chat('44444444-4444-4444-4444-444444444444')$$, '42501', 'fans_only', 'creator accounts cannot start fan chats');
set local role service_role;
update public.twins set status = 'paused' where creator_id = '44444444-4444-4444-4444-444444444444';
set local role authenticated;
set local request.jwt.claims = '{"sub":"22222222-2222-2222-2222-222222222222","role":"authenticated"}';
select throws_ok($$select public.start_chat('44444444-4444-4444-4444-444444444444')$$, '23514', 'creator_not_live', 'a paused creator cannot be opened');
set local role service_role;
update public.twins set status = 'live' where creator_id = '44444444-4444-4444-4444-444444444444';
update public.profiles set is_suspended = true where id = '22222222-2222-2222-2222-222222222222';
set local role authenticated;
select throws_ok($$select public.start_chat('44444444-4444-4444-4444-444444444444')$$, '42501', 'fans_only', 'suspended fan refused');
select throws_ok($$insert into public.conversations (relationship_id) values (gen_random_uuid())$$, '42501', null, 'fan: cannot create a chat directly');
set local role anon;
select throws_ok($$select public.start_chat('44444444-4444-4444-4444-444444444444')$$, '42501', null, 'guests cannot start a chat');

-- ---------- the AI answers ----------
reset role;
update public.profiles set is_suspended = false where id = '22222222-2222-2222-2222-222222222222';
insert into public.conversations (id, relationship_id) select 'b0000000-0000-0000-0000-0000000000aa', r.id from public.fan_creator_relationships r
  where r.fan_id = '22222222-2222-2222-2222-222222222222' and not exists (select 1 from public.conversations c where c.relationship_id = r.id);
create temp table t (name text primary key, id uuid);
grant all on t to service_role, authenticated;
insert into t select 'chat', c.id from public.conversations c join public.fan_creator_relationships r on r.id = c.relationship_id where r.fan_id = '22222222-2222-2222-2222-222222222222';
create function pg_temp.chat() returns uuid language sql as $$select id from t where name = 'chat'$$;
create function pg_temp.msg(n text) returns uuid language sql as $$select id from t where name = n$$;
set local role authenticated;
select throws_ok($$select public.save_ai_message((select id from t where name = 'chat'), gen_random_uuid(), 0, 'x', false, 'allowed', '[]', 't')$$, '42501', null, 'fan: cannot write as the AI');
select throws_ok($$select public.admin_set_chat_ai((select id from t where name = 'chat'), false)$$, '42501', null, 'fan: cannot switch the AI');
select is((select ai_answers from public.my_conversations()), true, 'fan: the AI answers here');
set local role service_role;
insert into t select 'one', public.save_fan_message(pg_temp.chat(), 'hi', 'ok', 'allowed', '[]', 't');
select is(public.chat_is_waiting(pg_temp.chat()), false, 'nobody is needed while the AI is about to answer');
select is(public.ai_turn_progress(pg_temp.chat(), pg_temp.msg('one'), 0, true), true, 'the AI reads and types');
select is((select ai_typing_at is not null from public.conversations where id = pg_temp.chat()), true, 'typing is on');
insert into t select 'two', public.save_fan_message(pg_temp.chat(), 'are you there', 'ok', 'allowed', '[]', 't');
select is((select ai_typing_at from public.conversations where id = pg_temp.chat()), null, 'another message stops the typing');
select is(public.save_ai_message(pg_temp.chat(), pg_temp.msg('one'), 0, 'old', false, 'allowed', '[]', 't'), null, 'an outdated reply is not sent');
select isnt(public.save_ai_message(pg_temp.chat(), pg_temp.msg('two'), 0, 'hey', true, 'allowed', '[]', 't'), null, 'the reply to the latest message is');
select is(public.save_ai_message(pg_temp.chat(), pg_temp.msg('two'), 0, 'hey', true, 'allowed', '[]', 't'), null, 'the same part is never sent twice');
select isnt(public.save_ai_message(pg_temp.chat(), pg_temp.msg('two'), 1, 'what''s up', false, 'allowed', '[]', 't'), null, 'the second part follows');
select is((select bool_and(is_ai_generated) from public.messages where conversation_id = pg_temp.chat() and sender = 'twin'), true, 'always marked as AI');
insert into t select 'three', public.save_fan_message(pg_temp.chat(), 'not much', 'ok', 'allowed', '[]', 't');
set local role authenticated;
set local request.jwt.claims = '{"sub":"33333333-3333-3333-3333-333333333333","role":"authenticated"}';
select public.admin_send_message(pg_temp.chat(), 'the team here');
set local role service_role;
select is(public.save_ai_message(pg_temp.chat(), pg_temp.msg('three'), 0, 'x', false, 'allowed', '[]', 't'), null, 'the AI does not talk over the team');
insert into t select 'four', public.save_fan_message(pg_temp.chat(), 'ok', 'ok', 'allowed', '[]', 't');
set local role authenticated;
select lives_ok($$select public.admin_set_chat_ai(pg_temp.chat(), false)$$, 'admin: turns the AI off');
set local role service_role;
select is(public.ai_turn_progress(pg_temp.chat(), pg_temp.msg('four'), 0, true), false, 'then it stops at once');
select is(public.chat_is_waiting(pg_temp.chat()), true, 'and the chat waits for a person');
set local role authenticated;
select lives_ok($$select public.admin_set_chat_ai(pg_temp.chat(), true)$$, 'admin: turns it on');
select is((select count(*) from public.audit_log where target_id = pg_temp.chat() and action in ('admin.chat.ai_on', 'admin.chat.ai_off'))::int, 2, 'both are logged');
set local role service_role;
insert into t select 'five', public.save_fan_message(pg_temp.chat(), 'help', 'flagged', 'escalated', '["self_harm"]', 't', 'crisis help');
select is((select ai_paused_reason from public.conversations where id = pg_temp.chat()), 'crisis', 'a crisis turns the AI off');
insert into t select 'six', public.save_fan_message(pg_temp.chat(), 'still here', 'ok', 'allowed', '[]', 't');
select is(public.save_ai_message(pg_temp.chat(), pg_temp.msg('six'), 0, 'x', false, 'allowed', '[]', 't'), null, 'and it stays off for later messages');
select is(public.chat_is_waiting(pg_temp.chat()), true, 'a person is needed');
reset role;
select * from finish();
rollback;

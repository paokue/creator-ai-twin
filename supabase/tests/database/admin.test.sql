-- Admin console functions: admins only, always audited, safety gates kept. Run with `pnpm db:test`.
begin;
create extension if not exists pgtap with schema extensions;
select plan(27);

-- A reported message and a private one, from the seed fan to the seed creator.
insert into public.fan_creator_relationships (id, fan_id, creator_id) values
  ('a0000000-0000-0000-0000-000000000001', '22222222-2222-2222-2222-222222222222', '44444444-4444-4444-4444-444444444444');
insert into public.conversations (id, relationship_id) values
  ('a0000000-0000-0000-0000-000000000002', 'a0000000-0000-0000-0000-000000000001');
insert into public.messages (id, conversation_id, sender, content, is_ai_generated) values
  ('a0000000-0000-0000-0000-000000000003', 'a0000000-0000-0000-0000-000000000002', 'fan', 'reported text', false),
  ('a0000000-0000-0000-0000-000000000004', 'a0000000-0000-0000-0000-000000000002', 'fan', 'private text', false);
insert into public.reports (id, subject_type, subject_id, reason) values
  ('a0000000-0000-0000-0000-000000000005', 'message', 'a0000000-0000-0000-0000-000000000003', 'harassment');
insert into auth.sessions (id, user_id) values (gen_random_uuid(), '11111111-1111-1111-1111-111111111111');
-- Going live needs a personality built from the creator's own materials (digital_identity migration).
insert into public.consents (profile_id, consent_type, consent_version, granted) values ('11111111-1111-1111-1111-111111111111', 'ai_personality', 't', true), ('11111111-1111-1111-1111-111111111111', 'training_storage', 't', true);
insert into public.persona_sources (id, creator_id, source, content) values ('e0000000-0000-0000-0000-000000000001', '44444444-4444-4444-4444-444444444444', 'biography', 'test');
do $x$ begin perform public.finish_identity_build(public.start_identity_build('44444444-4444-4444-4444-444444444444', 'personality', 'test', '{e0000000-0000-0000-0000-000000000001}'), null, '{}'); end $x$;
update public.twins set status = 'live', published_at = now() where creator_id = '44444444-4444-4444-4444-444444444444';
create temp table tw as select id from public.twins where creator_id = '44444444-4444-4444-4444-444444444444';
grant select on tw to authenticated, anon;

-- ---------- a fan can't use any of it ----------
set local role authenticated;
set local request.jwt.claims = '{"sub":"22222222-2222-2222-2222-222222222222","role":"authenticated"}';
select throws_ok($$select public.admin_overview()$$, '42501', null, 'fan: no overview');
select throws_ok($$select * from public.admin_list_users('fan')$$, '42501', null, 'fan: no user list');
select throws_ok($$select public.admin_set_suspended('11111111-1111-1111-1111-111111111111', true, 'because')$$, '42501', null, 'fan: cannot suspend');
select throws_ok($$select public.admin_pause_twin((select id from tw), 'because')$$, '42501', null, 'fan: cannot pause an AI');
select throws_ok($$select * from public.admin_reveal_message('a0000000-0000-0000-0000-000000000003')$$, '42501', null, 'fan: cannot reveal messages');
select throws_ok($$select * from public.admin_open_file('reference_face', '44444444-4444-4444-4444-444444444444')$$, '42501', null, 'fan: cannot open private files');
set local role anon;
select throws_ok($$select public.admin_overview()$$, '42501', null, 'signed out: nothing');

-- ---------- admin ----------
set local role authenticated;
set local request.jwt.claims = '{"sub":"33333333-3333-3333-3333-333333333333","role":"authenticated"}';
select ok((public.admin_overview()->>'fans')::int >= 1, 'admin: overview');
select is((select email from public.admin_list_users('fan', 'fan@example.com')), 'fan@example.com', 'admin: finds a user by email');
select throws_ok($$select public.admin_audit('x', 'y', null)$$, '42501', null, 'admin: cannot write audit entries by hand');

-- private chats
select is((select count(*) from public.messages)::int, 0, 'admin: chats are not browsable');
select is((select content from public.admin_reveal_message('a0000000-0000-0000-0000-000000000003')), 'reported text', 'admin: can open a reported message');
select throws_ok($$select * from public.admin_reveal_message('a0000000-0000-0000-0000-000000000004')$$, '42501', null, 'admin: cannot open an unreported message');
select is((select count(*) from public.audit_log where action = 'admin.view.message' and target_id = 'a0000000-0000-0000-0000-000000000003'
  and actor_id = '33333333-3333-3333-3333-333333333333')::int, 1, 'opening a message is audited');

-- pause / resume
select throws_ok($$select public.admin_pause_twin((select id from tw), ' ')$$, '23514', 'reason_required', 'a reason is required');
select lives_ok($$select public.admin_pause_twin((select id from tw), 'Impersonation report')$$, 'admin: pause');
select is((select status from public.twins where id = (select id from tw)), 'paused', 'the AI is paused');
reset role;
select throws_ok($$update public.twins set status = 'live' where id = (select id from tw)$$, '23514', 'Twin is paused by an admin', 'nobody can bypass an admin hold');
set local role authenticated;
select lives_ok($$select public.admin_resume_twin((select id from tw), 'Cleared')$$, 'admin: resume');
select is((select status from public.twins where id = (select id from tw)), 'live', 'back to the earlier status');

-- suspend
select throws_ok($$select public.admin_set_suspended('33333333-3333-3333-3333-333333333333', true, 'because')$$, '23514', 'cannot_suspend_admin', 'admins cannot be suspended');
select lives_ok($$select public.admin_set_suspended('11111111-1111-1111-1111-111111111111', true, 'Fraud')$$, 'admin: suspend a creator');
select is((select status from public.twins where id = (select id from tw)), 'paused', 'their AI is paused too');
reset role;
select is((select count(*) from auth.sessions where user_id = '11111111-1111-1111-1111-111111111111')::int, 0, 'signed out everywhere');
set local role authenticated;

-- verification: no approve, and rejecting pauses
select throws_ok($$select public.admin_review_verification('44444444-4444-4444-4444-444444444444', 'approve', 'because')$$, '23514', 'invalid_decision', 'there is no manual approve');
select lives_ok($$select public.admin_review_verification('44444444-4444-4444-4444-444444444444', 'reject', 'Not the same person')$$, 'admin: reject');
select throws_ok($$select public.admin_resume_twin((select id from tw), 'try')$$, '23514', null, 'a rejected creator''s AI cannot go live again');

select * from finish();
rollback;

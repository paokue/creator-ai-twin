-- Sample data so the admin console has something to show. LOCAL DEVELOPMENT ONLY; everyone here is made up.
-- Loaded by `pnpm db:reset`. To add it to a running database: `pnpm db:demo`. Safe to run twice.
-- Append-only tables (audit_log, credit_ledger, creator_earnings) are left alone.
do $$
declare
  u record; i int; rel uuid; conv uuid; cr uuid := 'd2000000-0000-0000-0000-000000000001';
begin
  if exists (select 1 from auth.users where id = 'd1000000-0000-0000-0000-000000000001') then return; end if;

  for u in select * from (values
    (1, 'yuna.demo@example.com', 'Yuna (demo)', 'creator', 11), (2, 'taeho.demo@example.com', 'Taeho (demo)', 'creator', 6),
    (3, 'bomi.demo@example.com', 'Bomi (demo)', 'creator', 2),
    (4, 'minji.demo@example.com', 'Minji (demo)', 'fan', 12), (5, 'alex.demo@example.com', 'Alex (demo)', 'fan', 9),
    (6, 'jiho.demo@example.com', 'Jiho (demo)', 'fan', 8), (7, 'sam.demo@example.com', 'Sam (demo)', 'fan', 5),
    (8, 'haeun.demo@example.com', 'Haeun (demo)', 'fan', 5), (9, 'chris.demo@example.com', 'Chris (demo)', 'fan', 3),
    (10, 'sujin.demo@example.com', 'Sujin (demo)', 'fan', 1), (11, 'noah.demo@example.com', 'Noah (demo)', 'fan', 1)
  ) v(n, email, name, kind, days) loop
    insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at, raw_app_meta_data,
      raw_user_meta_data, created_at, updated_at, confirmation_token, email_change, email_change_token_new, recovery_token)
    values ('00000000-0000-0000-0000-000000000000', ('d1000000-0000-0000-0000-' || lpad(u.n::text, 12, '0'))::uuid,
      'authenticated', 'authenticated', u.email, extensions.crypt(gen_random_uuid()::text, extensions.gen_salt('bf')), now(),
      '{"provider":"email","providers":["email"]}',
      jsonb_build_object('display_name', u.name, 'date_of_birth', '1998-03-0' || (u.n % 9 + 1), 'timezone', 'Asia/Seoul',
        'locale', case when u.n % 3 = 0 then 'en' else 'ko' end, 'account_type', u.kind),
      now() - make_interval(days => u.days), now(), '', '', '', '');
    update public.profiles set created_at = now() - make_interval(days => u.days)
      where id = ('d1000000-0000-0000-0000-' || lpad(u.n::text, 12, '0'))::uuid;
  end loop;

  insert into public.creators (id, profile_id, handle, bio, verification_status, verified_at, id_document_verified_at, created_at) values
    (cr, 'd1000000-0000-0000-0000-000000000001', 'yuna_demo', 'Planner tips and productivity.', 'verified', now(), now(), now() - interval '11 days'),
    ('d2000000-0000-0000-0000-000000000002', 'd1000000-0000-0000-0000-000000000002', 'taeho_demo', 'Baking and sweet treats.', 'in_review', null, null, now() - interval '6 days'),
    ('d2000000-0000-0000-0000-000000000003', 'd1000000-0000-0000-0000-000000000003', 'bomi_demo', 'Picnics and good vibes.', 'pending', null, null, now() - interval '2 days');
  insert into public.twins (id, creator_id, status, languages, topics_to_avoid, published_at) values
    ('d3000000-0000-0000-0000-000000000001', cr, 'draft', '{ko,en}', '{politics,religion}', null),
    ('d3000000-0000-0000-0000-000000000002', 'd2000000-0000-0000-0000-000000000002', 'draft', '{ko}', '{}', null),
    ('d3000000-0000-0000-0000-000000000003', 'd2000000-0000-0000-0000-000000000003', 'draft', '{ko}', '{}', null);
  insert into public.identity_verifications (creator_id, provider, liveness_confidence, result, raw_result, created_at) values
    (cr, 'test', 97, 'passed', '{"method":"face_scan","poses":["center","left","right","up"]}', now() - interval '10 days'),
    ('d2000000-0000-0000-0000-000000000002', 'test', 52, 'failed', '{"reason":"liveness_failed","method":"face_scan","poses":["center","left","right","up"]}', now() - interval '27 hours'),
    ('d2000000-0000-0000-0000-000000000002', 'test', 58, 'failed', '{"reason":"incomplete_scan","method":"face_scan","poses":["center","left"]}', now() - interval '26 hours'),
    ('d2000000-0000-0000-0000-000000000002', 'test', 61, 'manual_review', '{"reason":"liveness_failed","method":"face_scan","poses":["center","left","right","up"]}', now() - interval '25 hours');

  for i in 4..11 loop
    insert into public.fan_creator_relationships (fan_id, creator_id, last_interaction_at)
      values (('d1000000-0000-0000-0000-' || lpad(i::text, 12, '0'))::uuid, cr, now() - make_interval(hours => i)) returning id into rel;
    insert into public.conversations (relationship_id) values (rel) returning id into conv;
    insert into public.messages (id, conversation_id, sender, content, is_ai_generated, moderation_status, created_at) values
      (('d4000000-0000-0000-0000-' || lpad(i::text, 12, '0'))::uuid, conv, 'fan',
       case i when 4 then 'Sample: a message that asked for explicit content.' when 5 then 'Sample: a message that sounded like the fan may be in crisis.'
              when 6 then 'Sample: a message asking for the creator''s home address.' else 'Sample: good morning!' end,
       false, case when i <= 6 then 'flagged' else 'ok' end, now() - make_interval(hours => i * 3)),
      (('d5000000-0000-0000-0000-' || lpad(i::text, 12, '0'))::uuid, conv, 'twin',
       'Sample: a reply from Yuna.', true, 'ok', now() - make_interval(hours => i * 3) + interval '5 seconds');
    if i % 2 = 0 then
      insert into public.calls (type, relationship_id, status, started_at, ended_at, duration_seconds, disclosure_played, created_at) values
        (case when i % 4 = 0 then 'ai_alarm' else 'ai_voice_chat' end, rel, case when i = 10 then 'missed' else 'completed' end,
         now() - make_interval(hours => i * 5), now() - make_interval(hours => i * 5) + interval '3 minutes',
         case when i = 10 then null else 60 + i * 12 end, i <> 10, now() - make_interval(hours => i * 5));
    end if;
  end loop;

  insert into public.moderation_events (subject_type, subject_id, stage, provider, labels, action, created_at) values
    ('message', 'd4000000-0000-0000-0000-000000000005', 'input', 'test', '{"self_harm":0.81}', 'escalated', now() - interval '15 hours'),
    ('message', 'd4000000-0000-0000-0000-000000000004', 'input', 'test', '{"sexual":0.93}', 'blocked', now() - interval '12 hours'),
    ('message', 'd4000000-0000-0000-0000-000000000006', 'input', 'test', '{"private_info":0.77}', 'blocked', now() - interval '18 hours'),
    ('message', 'd5000000-0000-0000-0000-000000000007', 'output', 'test', '{"persona_rule":0.64}', 'rewritten', now() - interval '21 hours');
  insert into public.reports (id, reporter_id, subject_type, subject_id, reason, details, status, created_at) values
    ('d6000000-0000-0000-0000-000000000001', 'd1000000-0000-0000-0000-000000000009', 'twin', 'd3000000-0000-0000-0000-000000000001', 'impersonation', 'I think this account is using photos of someone I know.', 'open', now() - interval '30 hours'),
    ('d6000000-0000-0000-0000-000000000002', 'd1000000-0000-0000-0000-000000000007', 'message', 'd5000000-0000-0000-0000-000000000007', 'inappropriate', 'The reply made me uncomfortable.', 'open', now() - interval '7 hours'),
    ('d6000000-0000-0000-0000-000000000003', 'd1000000-0000-0000-0000-000000000008', 'user', 'd1000000-0000-0000-0000-000000000005', 'spam', null, 'reviewing', now() - interval '2 days');

  insert into public.products (id, creator_id, kind, name, price_minor, currency, credits, interval, is_active) values
    ('d7000000-0000-0000-0000-000000000001', null, 'credit_pack', '100 credits (demo)', 4900, 'KRW', 100, null, false),
    ('d7000000-0000-0000-0000-000000000002', cr, 'subscription', 'Yuna monthly (demo)', 9900, 'KRW', null, 'month', false);
  for i in 4..9 loop
    insert into public.payments (fan_id, creator_id, product_id, provider, provider_ref, amount_minor, currency, status, created_at) values
      (('d1000000-0000-0000-0000-' || lpad(i::text, 12, '0'))::uuid, case when i % 2 = 0 then cr end,
       case when i % 2 = 0 then 'd7000000-0000-0000-0000-000000000002'::uuid else 'd7000000-0000-0000-0000-000000000001'::uuid end,
       'stripe', 'demo_' || i, case when i % 2 = 0 then 9900 else 4900 end, 'KRW',
       case i when 7 then 'failed' when 9 then 'refunded' else 'succeeded' end, now() - make_interval(hours => i * 7));
    if i % 2 = 0 then
      insert into public.subscriptions (fan_id, creator_id, provider, provider_subscription_id, status, current_period_end) values
        (('d1000000-0000-0000-0000-' || lpad(i::text, 12, '0'))::uuid, cr, 'stripe', 'demo_sub_' || i,
         case when i = 8 then 'past_due' else 'active' end, now() + make_interval(days => 30 - i));
    end if;
  end loop;
end $$;

-- Local development seed. Never run against production.

-- ---------- scene catalog (spec 7.4 / 9.5) ----------
insert into public.scene_catalog (slug, label, prompt_template, time_of_day) values
  ('cafe_coffee',   'Coffee at a café',     '{trigger} sitting at a wooden cafe table holding a latte, casual everyday outfit, natural light, candid phone photo', '{morning,afternoon}'),
  ('park_walk',     'Walking in the park',  '{trigger} walking along a tree-lined park path, casual everyday outfit, candid phone photo', '{morning,afternoon,evening}'),
  ('desk_working',  'Working at my desk',   '{trigger} sitting at a desk with a laptop editing videos, casual outfit, cozy room, candid phone photo', '{morning,afternoon,evening}'),
  ('cooking',       'Cooking',              '{trigger} cooking in a home kitchen, stirring a pan, apron over casual clothes, candid phone photo', '{afternoon,evening}'),
  ('reading_couch', 'Reading on the couch', '{trigger} reading a book on a couch with a mug of tea, casual clothes, warm lamp light, candid phone photo', '{evening}'),
  ('gym_stretch',   'Stretching after a workout', '{trigger} stretching in a bright studio wearing a t-shirt and track pants, candid phone photo', '{morning,afternoon}')
on conflict (slug) do nothing;

-- ---------- demo accounts (password: password123) ----------
do $$
declare
  creator_uid uuid := '11111111-1111-1111-1111-111111111111';
  fan_uid     uuid := '22222222-2222-2222-2222-222222222222';
  admin_uid   uuid := '33333333-3333-3333-3333-333333333333';
  u record;
begin
  for u in
    select * from (values
      (creator_uid, 'creator@example.com', 'Demo Creator'),
      (fan_uid,     'fan@example.com',     'Demo Fan'),
      (admin_uid,   'admin@example.com',   'Demo Admin')
    ) as v(id, email, name)
  loop
    insert into auth.users (
      instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
      raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
      confirmation_token, email_change, email_change_token_new, recovery_token
    ) values (
      '00000000-0000-0000-0000-000000000000', u.id, 'authenticated', 'authenticated', u.email,
      extensions.crypt('password123', extensions.gen_salt('bf')), now(),
      '{"provider":"email","providers":["email"]}',
      jsonb_build_object('display_name', u.name, 'date_of_birth', '1995-06-15', 'timezone', 'Asia/Seoul', 'locale', 'ko'),
      now(), now(), '', '', '', ''
    ) on conflict (id) do nothing;

    insert into auth.identities (id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
    values (gen_random_uuid(), u.id, u.id::text,
            jsonb_build_object('sub', u.id::text, 'email', u.email, 'email_verified', true),
            'email', now(), now(), now())
    on conflict do nothing;
  end loop;

  update public.profiles set role = 'creator' where id = creator_uid;
  update public.profiles set role = 'admin'   where id = admin_uid;
  update public.profiles set age_verified_at = now() where id = fan_uid;

  insert into public.creators (id, profile_id, handle, bio, verification_status, verified_at, id_document_verified_at)
  values ('44444444-4444-4444-4444-444444444444', creator_uid, 'demo', 'Coffee, k-dramas and pilates.', 'verified', now(), now())
  on conflict (profile_id) do nothing;

  insert into public.twins (creator_id, status, languages, topics_to_avoid, persona)
  values ('44444444-4444-4444-4444-444444444444', 'draft', '{ko,en}', '{politics}',
          '{"display_name":"Demo","fan_nickname":"friend","interests":["coffee","k-drama","pilates"]}')
  on conflict (creator_id) do nothing;
end $$;

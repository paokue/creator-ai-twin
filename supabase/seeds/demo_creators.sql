-- The sample creators on the app's home page, so a fan can chat with any of them. LOCAL DEVELOPMENT ONLY; all made up.
-- Nobody here passed a real ID check: never load this into a real environment.
-- They start as drafts: `pnpm demo:identities` gives them made-up materials, builds each identity from those and publishes it.
-- Ids match DEMO_CREATOR_IDS in apps/mobile/src/lib/preview-creators.ts (Yuna comes from admin_demo.sql). Safe to run twice.
do $$
declare c record; uid uuid; cid uuid;
begin
  for c in select * from (values
    (0, 'mina_demo', 'Mina', 'Coffee, k-dramas & pilates'), (1, 'jun_demo', 'Jun', 'Guitar covers & late-night talks'),
    (2, 'ara_demo', 'Ara', 'Daily vlogs & study with me'), (3, 'sora_demo', 'Sora', 'Travel diaries & sunsets'),
    (4, 'hana_demo', 'Hana', 'Home café & cozy mornings'), (5, 'min_demo', 'Min', 'Tea, books & slow living'),
    (7, 'tae_demo', 'Tae', 'Baking & sweet treats'), (8, 'eun_demo', 'Eun', 'Healthy recipes & wellness'),
    (9, 'rio_demo', 'Rio', 'Theme parks & city walks'), (10, 'jin_demo', 'Jin', 'Architecture & photography'),
    (11, 'bomi_live_demo', 'Bomi', 'Fruit, picnics & good vibes')
  ) v(n, handle, name, bio) loop
    uid := ('d1000000-0000-0000-0000-' || lpad((100 + c.n)::text, 12, '0'))::uuid;
    cid := ('d2000000-0000-0000-0000-' || lpad((100 + c.n)::text, 12, '0'))::uuid;
    continue when exists (select 1 from auth.users where id = uid);
    -- Random password: nobody signs in to these accounts.
    insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at, raw_app_meta_data,
      raw_user_meta_data, created_at, updated_at, confirmation_token, email_change, email_change_token_new, recovery_token)
    values ('00000000-0000-0000-0000-000000000000', uid, 'authenticated', 'authenticated', replace(c.handle, '_', '.') || '@example.com',
      extensions.crypt(gen_random_uuid()::text, extensions.gen_salt('bf')), now(), '{"provider":"email","providers":["email"]}',
      jsonb_build_object('display_name', c.name || ' (demo)', 'date_of_birth', '1998-03-01', 'timezone', 'Asia/Seoul', 'locale', 'ko', 'account_type', 'creator'),
      now() - interval '5 days', now(), '', '', '', '');
    insert into public.creators (id, profile_id, handle, bio, verification_status, verified_at, id_document_verified_at)
      values (cid, uid, c.handle, c.bio, 'verified', now(), now());
    insert into public.twins (creator_id, status, languages, published_at)
      values (cid, 'draft', '{ko,en}');
  end loop;
end $$;

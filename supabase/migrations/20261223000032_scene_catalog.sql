-- The scenes for photos, also outside of local development (seed.sql must never run on a real project).
insert into public.scene_catalog (slug, label, prompt_template, time_of_day) values
  ('cafe_coffee',   'Coffee at a café',     '{trigger} sitting at a wooden cafe table holding a latte, casual everyday outfit, natural light, candid phone photo', '{morning,afternoon}'),
  ('park_walk',     'Walking in the park',  '{trigger} walking along a tree-lined park path, casual everyday outfit, candid phone photo', '{morning,afternoon,evening}'),
  ('desk_working',  'Working at my desk',   '{trigger} sitting at a desk with a laptop editing videos, casual outfit, cozy room, candid phone photo', '{morning,afternoon,evening}'),
  ('cooking',       'Cooking',              '{trigger} cooking in a home kitchen, stirring a pan, apron over casual clothes, candid phone photo', '{afternoon,evening}'),
  ('reading_couch', 'Reading on the couch', '{trigger} reading a book on a couch with a mug of tea, casual clothes, warm lamp light, candid phone photo', '{evening}'),
  ('gym_stretch',   'Stretching after a workout', '{trigger} stretching in a bright studio wearing a t-shirt and track pants, candid phone photo', '{morning,afternoon}')
on conflict (slug) do nothing;

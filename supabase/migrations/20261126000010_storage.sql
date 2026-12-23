-- Spec 7.9 Storage buckets. Private buckets have no policies: service role only.
insert into storage.buckets (id, name, public) values
  ('verification-private', 'verification-private', false),
  ('creator-assets-private', 'creator-assets-private', false),
  ('generated-media', 'generated-media', false),   -- served via signed URLs scoped to the receiving fan
  ('public', 'public', true)
on conflict (id) do nothing;

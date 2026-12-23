-- Phase 1 (part 1): creator identity, likeness photos and voice capture.

-- Random phrases a creator must read live in the app (spec 3.2 / 12.2): proves the voice
-- sample is recorded now, by the account holder, and not a pre-recorded clip of someone else.
create table public.voice_phrase_challenges (
  id uuid primary key default gen_random_uuid(),
  creator_id uuid not null references public.creators(id) on delete cascade,
  phrase text not null,
  locale text not null default 'en' check (locale in ('en', 'ko')),
  expires_at timestamptz not null,
  used_at timestamptz,
  created_at timestamptz default now()
);
create index on public.voice_phrase_challenges (creator_id, created_at desc);

alter table public.voice_phrase_challenges enable row level security;
create policy "admin read" on public.voice_phrase_challenges
  for select to authenticated using (public.is_admin());
-- No creator policies: phrases are issued and checked by the API only.

alter table public.creator_assets
  add column challenge_id uuid references public.voice_phrase_challenges(id) on delete set null,
  add column content_type text,
  add column byte_size integer;

-- Spec 12.2: likeness and voice assets can only exist for a verified creator.
create or replace function public.enforce_assets_require_verified_creator()
returns trigger
language plpgsql
as $$
begin
  if new.kind in ('photo', 'voice_sample', 'voice_live_phrase') and not exists (
    select 1 from public.creators c
    where c.id = new.creator_id and c.verification_status = 'verified'
  ) then
    raise exception 'Likeness and voice assets require a verified creator' using errcode = 'check_violation';
  end if;
  return new;
end;
$$;
create trigger creator_assets_require_verified_creator
  before insert on public.creator_assets
  for each row execute function public.enforce_assets_require_verified_creator();

-- An accepted photo must carry a face-match score; an accepted voice sample a speaker score.
alter table public.creator_assets
  add constraint accepted_photo_has_face_match
    check (kind <> 'photo' or status <> 'accepted' or face_match_similarity is not null),
  add constraint accepted_voice_has_speaker_match
    check (kind <> 'voice_sample' or status <> 'accepted' or speaker_match_score is not null);

-- Upload limits on the private buckets (enforced by Storage on signed uploads too).
update storage.buckets
  set file_size_limit = 15 * 1024 * 1024,
      allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp', 'image/heic']
  where id = 'verification-private';
update storage.buckets
  set file_size_limit = 25 * 1024 * 1024,
      allowed_mime_types = array[
        'image/jpeg', 'image/png', 'image/webp', 'image/heic',
        'audio/webm', 'audio/mp4', 'audio/mpeg', 'audio/wav', 'audio/x-wav', 'audio/ogg',
        'application/zip'
      ]
  where id = 'creator-assets-private';

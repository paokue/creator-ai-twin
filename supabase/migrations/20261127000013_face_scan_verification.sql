-- Onboarding verifies the creator with a live face scan only (product decision 2026-11-27).
-- The ID-document check moves to publishing: a twin can be set up after the face scan, but it
-- can only go live once the creator's ID has been verified (spec 12.2 / 12.5, now enforced at
-- publish time, together with payout KYC).

alter table public.creators
  add column id_document_verified_at timestamptz;

comment on column public.creators.verification_status is
  'Live face-scan (liveness) verification. "verified" allows setup; publishing also needs id_document_verified_at.';

create or replace function public.enforce_twin_requires_verified_creator()
returns trigger
language plpgsql
as $$
declare c record;
begin
  select verification_status, id_document_verified_at into c from public.creators where id = new.creator_id;
  if new.status <> 'draft' and (c is null or c.verification_status <> 'verified') then
    raise exception 'Twin requires a verified creator' using errcode = 'check_violation';
  end if;
  if new.status = 'live' and c.id_document_verified_at is null then
    raise exception 'Publishing requires an ID-verified creator' using errcode = 'check_violation';
  end if;
  return new;
end;
$$;

-- The seeded demo creator has completed both checks.
update public.creators set id_document_verified_at = coalesce(verified_at, now())
  where id = '44444444-4444-4444-4444-444444444444';

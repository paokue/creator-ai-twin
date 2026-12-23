-- Spec 7.1 Identity and profiles
create type public.user_role as enum ('fan', 'creator', 'admin');

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  role public.user_role not null default 'fan',
  display_name text not null,
  avatar_url text,
  locale text default 'en' check (locale in ('en','ko')),  -- UI + twin reply language
  timezone text not null default 'UTC',
  date_of_birth date,
  age_verified_at timestamptz,          -- fan 18+ check passed
  phone_e164 text,
  phone_verified_at timestamptz,
  is_suspended boolean default false,
  created_at timestamptz default now(),
  updated_at timestamptz
);

create table public.creators (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid unique not null references public.profiles(id) on delete cascade,
  handle text unique not null check (handle ~ '^[a-z0-9_]{3,30}$'),
  bio text,
  verification_status text not null default 'pending'
    check (verification_status in ('pending','in_review','verified','rejected')),
  verified_at timestamptz,
  reference_face_s3_key text,
  stripe_account_id text,
  payout_enabled boolean default false,
  commission_bps int not null default 2000 check (commission_bps between 0 and 10000),
  created_at timestamptz default now(),
  updated_at timestamptz
);

create table public.identity_verifications (
  id uuid primary key default gen_random_uuid(),
  creator_id uuid not null references public.creators(id) on delete cascade,
  provider text not null,
  liveness_session_id text,
  liveness_confidence numeric,
  id_document_match_similarity numeric,
  result text not null check (result in ('passed','failed','manual_review')),
  raw_result jsonb,
  created_at timestamptz default now()
);

create table public.consents (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references public.profiles(id) on delete cascade,
  consent_type text not null check (consent_type in
    ('likeness_clone','voice_clone','social_import','fan_terms','ai_disclosure','phone_calls','marketing')),
  consent_version text not null,
  granted boolean not null,
  ip inet,
  user_agent text,
  created_at timestamptz default now()
);
create index on public.consents (profile_id, consent_type, created_at desc);

create trigger profiles_updated_at before update on public.profiles
  for each row execute function public.set_updated_at();
create trigger creators_updated_at before update on public.creators
  for each row execute function public.set_updated_at();

-- Spec 12.5: under-18 DOB can never be stored on a profile.
create or replace function public.enforce_adult_dob()
returns trigger
language plpgsql
as $$
begin
  if new.date_of_birth is not null
     and new.date_of_birth > (current_date - interval '18 years')::date then
    raise exception 'User must be 18 or older' using errcode = 'check_violation';
  end if;
  return new;
end;
$$;
create trigger profiles_enforce_adult_dob
  before insert or update of date_of_birth on public.profiles
  for each row execute function public.enforce_adult_dob();

-- Create a profile for every new auth user. Role is always 'fan' here;
-- creator/admin roles are granted server-side only.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, display_name, date_of_birth, timezone, locale)
  values (
    new.id,
    coalesce(nullif(new.raw_user_meta_data->>'display_name', ''), split_part(new.email, '@', 1), 'New user'),
    nullif(new.raw_user_meta_data->>'date_of_birth', '')::date,
    coalesce(nullif(new.raw_user_meta_data->>'timezone', ''), 'UTC'),
    case when new.raw_user_meta_data->>'locale' in ('en','ko') then new.raw_user_meta_data->>'locale' else 'en' end
  );
  return new;
end;
$$;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

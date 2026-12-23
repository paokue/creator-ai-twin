-- Fan and creator accounts are separate (product decision 2026-11-27).
-- The account type is chosen at sign-up and cannot be switched: a fan account can never
-- register as a creator. Admin is never assignable from sign-up.

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, role, display_name, date_of_birth, timezone, locale)
  values (
    new.id,
    -- Only "creator" or "fan" can come from sign-up metadata.
    case when new.raw_user_meta_data->>'account_type' = 'creator'
      then 'creator'::public.user_role else 'fan'::public.user_role end,
    coalesce(nullif(new.raw_user_meta_data->>'display_name', ''), split_part(new.email, '@', 1), 'New user'),
    nullif(new.raw_user_meta_data->>'date_of_birth', '')::date,
    coalesce(nullif(new.raw_user_meta_data->>'timezone', ''), 'UTC'),
    case when new.raw_user_meta_data->>'locale' in ('en','ko') then new.raw_user_meta_data->>'locale' else 'en' end
  );
  return new;
end;
$$;

-- A creator profile can only belong to a creator account.
create or replace function public.enforce_creator_account()
returns trigger
language plpgsql
as $$
begin
  if not exists (select 1 from public.profiles p where p.id = new.profile_id and p.role = 'creator') then
    raise exception 'Only creator accounts can create a creator profile' using errcode = 'check_violation';
  end if;
  return new;
end;
$$;
create trigger creators_require_creator_account
  before insert or update of profile_id on public.creators
  for each row execute function public.enforce_creator_account();

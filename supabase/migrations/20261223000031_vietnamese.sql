-- Vietnamese is the third language of the app and the website (owner's decision, 2026-12-23).
alter table public.profiles drop constraint profiles_locale_check, add constraint profiles_locale_check check (locale in ('en', 'ko', 'vi'));
alter table public.voice_phrase_challenges drop constraint voice_phrase_challenges_locale_check,
  add constraint voice_phrase_challenges_locale_check check (locale in ('en', 'ko', 'vi'));
alter table public.alarms drop constraint alarms_lang_check, add constraint alarms_lang_check check (lang in ('en', 'ko', 'vi'));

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
    case when new.raw_user_meta_data->>'locale' in ('en', 'ko', 'vi') then new.raw_user_meta_data->>'locale' else 'en' end
  );
  return new;
end;
$$;

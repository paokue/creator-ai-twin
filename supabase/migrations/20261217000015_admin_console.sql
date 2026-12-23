-- Admin console (apps/admin). Admins read through the existing "admin read" RLS policies.
-- Every change goes through a function below, which checks is_admin() and writes audit_log in the
-- same transaction, so there is no way to act from the console without a trace (spec 3.11, 8.8).

-- ---------- columns ----------
alter table public.twins
  add column admin_hold_at timestamptz,
  add column held_from_status text;
comment on column public.twins.admin_hold_at is
  'Set when an admin paused this twin. Only an admin can lift it; the creator cannot resume.';

alter table public.creators add column verification_retry_from timestamptz;
comment on column public.creators.verification_retry_from is
  'Failed face scans before this time no longer count: an admin allowed another try.';

alter table public.moderation_events
  add column reviewed_at timestamptz,
  add column reviewed_by uuid references public.profiles(id),
  add column review_note text;
create index on public.moderation_events (created_at desc) where reviewed_at is null;

alter table public.reports add column resolution_note text;

-- ---------- twin status rules ----------
-- Same gates as before for training/review/live. New: pausing is always possible (an admin must be able
-- to stop any twin, even if its creator is no longer verified), and an admin hold can't be bypassed.
create or replace function public.enforce_twin_requires_verified_creator()
returns trigger
language plpgsql
as $$
declare c record;
begin
  if new.admin_hold_at is not null and new.status not in ('paused', 'deleted') then
    raise exception 'Twin is paused by an admin' using errcode = 'check_violation';
  end if;
  select verification_status, id_document_verified_at into c from public.creators where id = new.creator_id;
  if new.status not in ('draft', 'paused', 'deleted') and (c is null or c.verification_status <> 'verified') then
    raise exception 'Twin requires a verified creator' using errcode = 'check_violation';
  end if;
  if new.status = 'live' and c.id_document_verified_at is null then
    raise exception 'Publishing requires an ID-verified creator' using errcode = 'check_violation';
  end if;
  return new;
end;
$$;

-- ---------- helpers (not callable from the API) ----------
create or replace function public.admin_assert()
returns uuid language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_admin() then
    raise exception 'not_admin' using errcode = 'insufficient_privilege';
  end if;
  return auth.uid();
end;
$$;

create or replace function public.admin_audit(p_action text, p_type text, p_id uuid, p_meta jsonb default '{}')
returns void language sql security definer set search_path = '' as $$
  insert into public.audit_log (actor_id, action, target_type, target_id, metadata)
  values (auth.uid(), p_action, p_type, p_id, jsonb_strip_nulls(p_meta));
$$;

create or replace function public.admin_reason(p_reason text)
returns text language plpgsql immutable set search_path = '' as $$
begin
  if length(trim(coalesce(p_reason, ''))) < 3 then
    raise exception 'reason_required' using errcode = 'check_violation';
  end if;
  return left(trim(p_reason), 500);
end;
$$;

create or replace function public.admin_hold_twin(p_twin uuid)
returns boolean language plpgsql security definer set search_path = '' as $$
begin
  update public.twins
    set held_from_status = case when status = 'paused' then coalesce(held_from_status, 'paused') else status end,
        status = 'paused', paused_at = coalesce(paused_at, now()), admin_hold_at = now()
    where id = p_twin and status <> 'deleted' and admin_hold_at is null;
  return found;
end;
$$;

-- ---------- actions ----------
create or replace function public.admin_record_sign_in()
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform public.admin_audit('admin.sign_in', 'user', public.admin_assert());
end;
$$;

-- Suspending signs the person out everywhere and blocks new sign-ins. A creator's twin is paused too.
create or replace function public.admin_set_suspended(p_user uuid, p_suspend boolean, p_reason text)
returns void language plpgsql security definer set search_path = '' as $$
declare me uuid := public.admin_assert(); r text := public.admin_reason(p_reason); target public.user_role; tw uuid;
begin
  select role into target from public.profiles where id = p_user for update;
  if target is null then raise exception 'not_found' using errcode = 'no_data_found'; end if;
  if p_user = me or target = 'admin' then raise exception 'cannot_suspend_admin' using errcode = 'check_violation'; end if;

  update public.profiles set is_suspended = p_suspend where id = p_user;
  update auth.users set banned_until = case when p_suspend then now() + interval '100 years' end where id = p_user;
  if p_suspend then
    delete from auth.sessions where user_id = p_user;
    select t.id into tw from public.twins t join public.creators c on c.id = t.creator_id where c.profile_id = p_user;
    if tw is not null and public.admin_hold_twin(tw) then
      perform public.admin_audit('admin.twin.pause', 'twin', tw, jsonb_build_object('reason', r, 'because', 'user_suspended'));
    end if;
  end if;
  perform public.admin_audit(case when p_suspend then 'admin.user.suspend' else 'admin.user.unsuspend' end,
    'user', p_user, jsonb_build_object('reason', r));
end;
$$;

create or replace function public.admin_pause_twin(p_twin uuid, p_reason text)
returns void language plpgsql security definer set search_path = '' as $$
declare r text;
begin
  perform public.admin_assert();
  r := public.admin_reason(p_reason);
  if not public.admin_hold_twin(p_twin) then raise exception 'not_found' using errcode = 'no_data_found'; end if;
  perform public.admin_audit('admin.twin.pause', 'twin', p_twin, jsonb_build_object('reason', r));
end;
$$;

-- Returns to the status it had before the hold; the trigger above still applies every gate.
create or replace function public.admin_resume_twin(p_twin uuid, p_reason text)
returns void language plpgsql security definer set search_path = '' as $$
declare r text;
begin
  perform public.admin_assert();
  r := public.admin_reason(p_reason);
  update public.twins
    set status = coalesce(held_from_status, 'draft'), admin_hold_at = null, held_from_status = null,
        paused_at = case when held_from_status = 'paused' then paused_at end
    where id = p_twin and admin_hold_at is not null and status = 'paused';
  if not found then raise exception 'not_found' using errcode = 'no_data_found'; end if;
  perform public.admin_audit('admin.twin.resume', 'twin', p_twin, jsonb_build_object('reason', r));
end;
$$;

-- There is deliberately no "approve": failed scans keep no images, so approving would create a verified
-- creator without a reference face (spec 12.2). The creator must pass a live scan.
create or replace function public.admin_review_verification(p_creator uuid, p_decision text, p_reason text)
returns void language plpgsql security definer set search_path = '' as $$
declare r text; st text; tw uuid;
begin
  perform public.admin_assert();
  r := public.admin_reason(p_reason);
  select verification_status into st from public.creators where id = p_creator for update;
  if st is null then raise exception 'not_found' using errcode = 'no_data_found'; end if;

  if p_decision = 'retry' and st in ('in_review', 'rejected') then
    update public.creators set verification_status = 'pending', verified_at = null, verification_retry_from = now()
      where id = p_creator;
  elsif p_decision = 'reject' and st <> 'rejected' then
    update public.creators set verification_status = 'rejected', verified_at = null where id = p_creator;
    select id into tw from public.twins where creator_id = p_creator;
    if tw is not null and public.admin_hold_twin(tw) then
      perform public.admin_audit('admin.twin.pause', 'twin', tw, jsonb_build_object('reason', r, 'because', 'verification_rejected'));
    end if;
  else
    raise exception 'invalid_decision' using errcode = 'check_violation';
  end if;
  perform public.admin_audit('admin.verification.' || p_decision, 'creator', p_creator,
    jsonb_build_object('reason', r, 'from', st));
end;
$$;

create or replace function public.admin_update_report(p_report uuid, p_status text, p_note text)
returns void language plpgsql security definer set search_path = '' as $$
declare me uuid := public.admin_assert(); n text; done boolean := p_status in ('actioned', 'dismissed');
begin
  if p_status is null or p_status not in ('open', 'reviewing', 'actioned', 'dismissed') then
    raise exception 'invalid_decision' using errcode = 'check_violation';
  end if;
  n := case when done then public.admin_reason(p_note) else nullif(left(trim(coalesce(p_note, '')), 500), '') end;
  update public.reports
    set status = p_status, resolution_note = coalesce(n, resolution_note),
        resolved_by = case when done then me end, resolved_at = case when done then now() end
    where id = p_report;
  if not found then raise exception 'not_found' using errcode = 'no_data_found'; end if;
  perform public.admin_audit('admin.report.' || p_status, 'report', p_report, jsonb_build_object('reason', n));
end;
$$;

create or replace function public.admin_review_moderation(p_event uuid, p_note text)
returns void language plpgsql security definer set search_path = '' as $$
declare me uuid := public.admin_assert(); n text := public.admin_reason(p_note);
begin
  update public.moderation_events set reviewed_at = now(), reviewed_by = me, review_note = n
    where id = p_event and reviewed_at is null;
  if not found then raise exception 'not_found' using errcode = 'no_data_found'; end if;
  perform public.admin_audit('admin.moderation.review', 'moderation_event', p_event, jsonb_build_object('reason', n));
end;
$$;

create or replace function public.admin_set_scene_active(p_scene uuid, p_active boolean)
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform public.admin_assert();
  update public.scene_catalog set is_active = p_active where id = p_scene;
  if not found then raise exception 'not_found' using errcode = 'no_data_found'; end if;
  perform public.admin_audit(case when p_active then 'admin.scene.enable' else 'admin.scene.disable' end, 'scene', p_scene);
end;
$$;

-- ---------- sensitive reads: logged before anything is returned (spec 12.7) ----------
-- Private chat text: only messages that were reported or flagged.
create or replace function public.admin_reveal_message(p_message uuid)
returns table (content text, sender text, kind text, created_at timestamptz)
language plpgsql security definer set search_path = '' as $$
begin
  perform public.admin_assert();
  if not exists (select 1 from public.reports r where r.subject_type = 'message' and r.subject_id = p_message)
     and not exists (select 1 from public.moderation_events e where e.subject_type = 'message' and e.subject_id = p_message
                     and e.action in ('blocked', 'escalated', 'rewritten')) then
    raise exception 'not_flagged' using errcode = 'insufficient_privilege';
  end if;
  perform public.admin_audit('admin.view.message', 'message', p_message);
  return query select m.content, m.sender::text, m.kind::text, m.created_at from public.messages m where m.id = p_message;
end;
$$;

-- Where a private file lives. The server turns this into a link that expires in a minute.
create or replace function public.admin_open_file(p_kind text, p_id uuid)
returns table (bucket text, path text)
language plpgsql security definer set search_path = '' as $$
begin
  perform public.admin_assert();
  perform public.admin_audit('admin.view.' || p_kind, p_kind, p_id);
  if p_kind = 'reference_face' then
    return query select 'verification-private'::text, c.reference_face_s3_key from public.creators c
      where c.id = p_id and c.reference_face_s3_key is not null;
  elsif p_kind = 'creator_asset' then
    return query select 'creator-assets-private'::text, a.storage_path from public.creator_assets a where a.id = p_id;
  elsif p_kind = 'generated_media' then
    return query select 'generated-media'::text, g.storage_path from public.generated_media g where g.id = p_id;
  else
    raise exception 'invalid_decision' using errcode = 'check_violation';
  end if;
end;
$$;

-- ---------- lists ----------
create or replace function public.admin_list_users(
  p_role public.user_role, p_q text default '', p_limit int default 25, p_offset int default 0, p_id uuid default null)
returns table (
  id uuid, email text, display_name text, role public.user_role, is_suspended boolean, locale text, timezone text,
  date_of_birth date, age_verified_at timestamptz, created_at timestamptz, last_sign_in_at timestamptz,
  creator_id uuid, handle text, verification_status text, twin_id uuid, twin_status text, total bigint)
language plpgsql stable security definer set search_path = '' as $$
declare q text := lower(trim(coalesce(p_q, '')));
begin
  perform public.admin_assert();
  return query
    select p.id, u.email::text, p.display_name, p.role, coalesce(p.is_suspended, false), p.locale, p.timezone,
      p.date_of_birth, p.age_verified_at, p.created_at, u.last_sign_in_at,
      c.id, c.handle, c.verification_status, t.id, t.status, count(*) over ()
    from public.profiles p
    join auth.users u on u.id = p.id
    left join public.creators c on c.profile_id = p.id
    left join public.twins t on t.creator_id = c.id
    where (p_id is null or p.id = p_id) and (p_role is null or p.role = p_role)
      and (q = '' or position(q in lower(p.display_name)) > 0 or position(q in lower(u.email::text)) > 0
           or position(q in coalesce(c.handle, '')) > 0)
    order by p.created_at desc, p.id
    limit least(greatest(p_limit, 1), 100) offset greatest(p_offset, 0);
end;
$$;

create or replace function public.admin_overview(p_tz text default 'UTC')
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.admin_assert();
  return jsonb_build_object(
    'fans', (select count(*) from public.profiles where role = 'fan'),
    'creators', (select count(*) from public.profiles where role = 'creator'),
    'live_ais', (select count(*) from public.twins where status = 'live'),
    'suspended', (select count(*) from public.profiles where is_suspended),
    'messages_7d', (select count(*) from public.messages where created_at > now() - interval '7 days'),
    'open_reports', (select count(*) from public.reports where status in ('open', 'reviewing')),
    'oldest_report', (select min(created_at) from public.reports where status in ('open', 'reviewing')),
    'open_moderation', (select count(*) from public.moderation_events where action in ('blocked', 'escalated') and reviewed_at is null),
    'escalated', (select count(*) from public.moderation_events where action = 'escalated' and reviewed_at is null),
    'in_review', (select count(*) from public.creators where verification_status = 'in_review'),
    'signups', (
      select jsonb_agg(jsonb_build_object('day', d.day::date, 'count',
        (select count(*) from public.profiles p where p.role <> 'admin' and (p.created_at at time zone p_tz)::date = d.day::date))
        order by d.day)
      from generate_series((now() at time zone p_tz)::date - 13, (now() at time zone p_tz)::date, interval '1 day') d(day))
  );
end;
$$;

-- ---------- permissions ----------
do $$
declare f record;
begin
  for f in
    select p.oid::regprocedure as sig, p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname like 'admin\_%'
  loop
    execute format('revoke execute on function %s from public, anon, authenticated', f.sig);
    if f.proname not in ('admin_assert', 'admin_audit', 'admin_reason', 'admin_hold_twin') then
      execute format('grant execute on function %s to authenticated', f.sig);
    end if;
  end loop;
end $$;

-- A primary key made of both foreign keys makes the API read creator_marks as a second link between creators and
-- profiles, so every query that loads a creator with their profile fails as ambiguous. A key of its own avoids that.
alter table public.creator_marks drop constraint creator_marks_pkey;
alter table public.creator_marks add column id bigint generated always as identity primary key;
alter table public.creator_marks add constraint one_mark_each unique (fan_id, creator_id, kind);
notify pgrst, 'reload schema';

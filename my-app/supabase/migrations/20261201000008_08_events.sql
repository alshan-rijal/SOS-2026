-- 08_events.sql
-- Purpose: the community events feature — the events table (every column the app
--          reads or writes), its RLS and review guard, the status-history table,
--          the participants table and the two storage buckets the form uploads
--          to.
-- Run order: 8 (after 07; standalone).
-- safe to run twice: create table/index if not exists, add column if not exists,
--                    drop policy/trigger if exists before create, DO-block guards
--                    for constraints.
--
-- Column names the app expects (lib/events/supabase.js EVENT_COLUMNS). Where a
-- name differs from the brief it is mapped there and here:
--   the app's `type`              = the event category
--   the app's `address`           = the venue
--   the app's `organization_name` = the organiser's organisation
--   the app's `max_participants`  = the capacity
--   the app's `cover_url`         = the cover image URL
-- `answers` (jsonb) and `document_paths` (text[]) hold what used to live in an
-- event_applications table.

-- ---------------------------------------------------------------------------
-- events — the one table the whole feature reads and writes.
-- ---------------------------------------------------------------------------
create table if not exists public.events (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users (id) on delete set null,
  type text not null default '',
  title text not null default '',
  title_ne text,
  description text not null default '',
  description_ne text,
  event_date date,
  start_time time,
  end_time time,
  address text not null default '',
  address_ne text,
  ward text not null default '',
  latitude double precision,
  longitude double precision,
  radius_m integer not null default 150,
  max_participants integer,
  what_to_bring text not null default '',
  cover_url text,
  organization_name text not null default '',
  contact_name text not null default '',
  contact_phone text not null default '',
  contact_email text not null default '',
  answers jsonb not null default '{}'::jsonb,
  document_paths text[] not null default '{}',
  status text not null default 'pending',
  status_reason text,
  reviewed_by uuid references auth.users (id) on delete set null,
  reviewed_at timestamptz,
  submitted_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Tolerate an earlier events table: add whatever is missing (no-ops on fresh).
alter table public.events add column if not exists user_id uuid references auth.users (id) on delete set null;
alter table public.events add column if not exists type text not null default '';
alter table public.events add column if not exists title text not null default '';
alter table public.events add column if not exists title_ne text;
alter table public.events add column if not exists description text not null default '';
alter table public.events add column if not exists description_ne text;
alter table public.events add column if not exists event_date date;
alter table public.events add column if not exists start_time time;
alter table public.events add column if not exists end_time time;
alter table public.events add column if not exists address text not null default '';
alter table public.events add column if not exists address_ne text;
alter table public.events add column if not exists ward text not null default '';
alter table public.events add column if not exists latitude double precision;
alter table public.events add column if not exists longitude double precision;
alter table public.events add column if not exists radius_m integer not null default 150;
alter table public.events add column if not exists max_participants integer;
alter table public.events add column if not exists what_to_bring text not null default '';
alter table public.events add column if not exists cover_url text;
alter table public.events add column if not exists organization_name text not null default '';
alter table public.events add column if not exists contact_name text not null default '';
alter table public.events add column if not exists contact_phone text not null default '';
alter table public.events add column if not exists contact_email text not null default '';
alter table public.events add column if not exists answers jsonb not null default '{}'::jsonb;
alter table public.events add column if not exists document_paths text[] not null default '{}';
alter table public.events add column if not exists status text not null default 'pending';
alter table public.events add column if not exists status_reason text;
alter table public.events add column if not exists reviewed_by uuid references auth.users (id) on delete set null;
alter table public.events add column if not exists reviewed_at timestamptz;
alter table public.events add column if not exists submitted_at timestamptz not null default now();
alter table public.events add column if not exists created_at timestamptz not null default now();
alter table public.events add column if not exists updated_at timestamptz not null default now();

-- Constraints, added with duplicate guards so a re-run is safe.
do $$ begin
  alter table public.events add constraint events_title_check
    check (char_length(btrim(title)) between 3 and 140);
exception when duplicate_object then null; end $$;

do $$ begin
  alter table public.events add constraint events_description_check
    check (char_length(description) <= 4000);
exception when duplicate_object then null; end $$;

do $$ begin
  alter table public.events add constraint events_status_check
    check (status in ('pending', 'approved', 'rejected'));
exception when duplicate_object then null; end $$;

do $$ begin
  alter table public.events add constraint events_capacity_check
    check (max_participants is null or max_participants >= 0);
exception when duplicate_object then null; end $$;

do $$ begin
  alter table public.events add constraint events_times_check
    check (end_time is null or start_time is null or end_time > start_time);
exception when duplicate_object then null; end $$;

do $$ begin
  alter table public.events add constraint events_latitude_check
    check (latitude is null or latitude between -90 and 90);
exception when duplicate_object then null; end $$;

do $$ begin
  alter table public.events add constraint events_longitude_check
    check (longitude is null or longitude between -180 and 180);
exception when duplicate_object then null; end $$;

-- Indexes: the admin queue, the owner list and the public date browse.
create index if not exists events_status_submitted_idx on public.events (status, submitted_at);
create index if not exists events_user_id_idx on public.events (user_id);
create index if not exists events_event_date_idx on public.events (event_date);

-- ---------------------------------------------------------------------------
-- events_status_history — the timeline, written by triggers below.
-- ---------------------------------------------------------------------------
create table if not exists public.events_status_history (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events (id) on delete cascade,
  from_status text,
  to_status text,
  reason text,
  note text,
  changed_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now()
);

create index if not exists events_status_history_event_idx on public.events_status_history (event_id, created_at);

-- ---------------------------------------------------------------------------
-- event_participants — one row per person joining an approved event.
-- ---------------------------------------------------------------------------
create table if not exists public.event_participants (
  event_id uuid not null references public.events (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (event_id, user_id)
);

create index if not exists event_participants_user_idx on public.event_participants (user_id);

-- ---------------------------------------------------------------------------
-- updated_at
-- ---------------------------------------------------------------------------
drop trigger if exists events_touch_updated_at on public.events;
create trigger events_touch_updated_at
  before update on public.events
  for each row execute function public.touch_updated_at();

-- ---------------------------------------------------------------------------
-- Review guard: only an admin may move status or touch a review field.
-- auth.uid() is null in the SQL Editor / service role, which bypasses this.
-- ---------------------------------------------------------------------------
create or replace function public.events_guard_review_fields()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then
    return new;
  end if;
  if public.is_admin() then
    return new;
  end if;

  if new.status        is distinct from old.status
     or new.status_reason is distinct from old.status_reason
     or new.reviewed_by   is distinct from old.reviewed_by
     or new.reviewed_at   is distinct from old.reviewed_at
     or new.user_id       is distinct from old.user_id then
    raise exception 'Only admins can change an event review field' using errcode = 'P0001';
  end if;

  return new;
end;
$$;

revoke all on function public.events_guard_review_fields() from public;

drop trigger if exists events_guard_review_fields on public.events;
create trigger events_guard_review_fields
  before update on public.events
  for each row execute function public.events_guard_review_fields();

-- An admin account may not organise an event.
drop trigger if exists events_block_admin_insert on public.events;
create trigger events_block_admin_insert
  before insert on public.events
  for each row execute function public.block_admin_write('organise events');

-- ---------------------------------------------------------------------------
-- History: a first row on insert, one more on every status change.
-- ---------------------------------------------------------------------------
create or replace function public.events_log_initial_status()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.events_status_history (event_id, to_status, note, changed_by, created_at)
  values (new.id, new.status, 'Submitted', auth.uid(), coalesce(new.created_at, now()));
  return new;
end;
$$;

revoke all on function public.events_log_initial_status() from public;

drop trigger if exists events_log_initial_status on public.events;
create trigger events_log_initial_status
  after insert on public.events
  for each row execute function public.events_log_initial_status();

create or replace function public.events_log_status()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.status is distinct from old.status then
    insert into public.events_status_history
      (event_id, from_status, to_status, reason, changed_by)
    values
      (new.id, old.status, new.status, new.status_reason, auth.uid());
  end if;
  return new;
end;
$$;

revoke all on function public.events_log_status() from public;

drop trigger if exists events_log_status on public.events;
create trigger events_log_status
  after update on public.events
  for each row execute function public.events_log_status();

-- ---------------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------------
alter table public.events enable row level security;
alter table public.events_status_history enable row level security;
alter table public.event_participants enable row level security;

-- Read: approved is public; owners see their own in any status; admins see all.
drop policy if exists "Approved events are public" on public.events;
create policy "Approved events are public"
  on public.events for select
  to anon, authenticated
  using (status = 'approved' or user_id = auth.uid() or public.is_admin());

-- Insert: own event only, always pending, and an admin may not organise.
drop policy if exists "Signed-in users can submit events" on public.events;
create policy "Signed-in users can submit events"
  on public.events for insert
  to authenticated
  with check (user_id = auth.uid() and status = 'pending' and not public.is_admin());

-- Update: owners may edit their own event only while it is still pending; the
-- guard trigger stops any status or review-field change.
drop policy if exists "Owners can edit their pending events" on public.events;
create policy "Owners can edit their pending events"
  on public.events for update
  to authenticated
  using (user_id = auth.uid() and status = 'pending')
  with check (user_id = auth.uid() and status = 'pending');

-- Update: admins approve or reject any event.
drop policy if exists "Admins can review any event" on public.events;
create policy "Admins can review any event"
  on public.events for update
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- events_status_history: read when the parent event is visible; inserts come
-- from the security-definer triggers (or an admin by hand).
drop policy if exists "Event history follows its event's visibility" on public.events_status_history;
create policy "Event history follows its event's visibility"
  on public.events_status_history for select
  to anon, authenticated
  using (
    exists (
      select 1 from public.events e
      where e.id = event_id
        and (e.status = 'approved' or e.user_id = auth.uid() or public.is_admin())
    )
  );

drop policy if exists "Admins can add event history" on public.events_status_history;
create policy "Admins can add event history"
  on public.events_status_history for insert
  to authenticated
  with check (public.is_admin());

-- event_participants: read for a visible event; join an approved event you do
-- not organise; leave your own.
drop policy if exists "Participants of visible events are readable" on public.event_participants;
create policy "Participants of visible events are readable"
  on public.event_participants for select
  to anon, authenticated
  using (
    exists (
      select 1 from public.events e
      where e.id = event_id
        and (e.status = 'approved' or e.user_id = auth.uid() or public.is_admin())
    )
  );

drop policy if exists "Signed-in users can join an approved event" on public.event_participants;
create policy "Signed-in users can join an approved event"
  on public.event_participants for insert
  to authenticated
  with check (
    user_id = auth.uid()
    and not public.is_admin()
    and exists (
      select 1 from public.events e
      where e.id = event_id
        and e.status = 'approved'
        and e.user_id is distinct from auth.uid()
    )
  );

drop policy if exists "Users can leave an event" on public.event_participants;
create policy "Users can leave an event"
  on public.event_participants for delete
  to authenticated
  using (user_id = auth.uid());

-- ---------------------------------------------------------------------------
-- Grants
-- ---------------------------------------------------------------------------
grant select on public.events to anon, authenticated;
grant insert, update, delete on public.events to authenticated;
grant select on public.events_status_history to anon, authenticated;
grant insert on public.events_status_history to authenticated;
grant select on public.event_participants to anon, authenticated;
grant insert, delete on public.event_participants to authenticated;

-- ---------------------------------------------------------------------------
-- Storage buckets the form uploads to (paths: `${userId}/${Date.now()}.${ext}`).
--   event-photos    -> the public cover image
--   event-documents -> private supporting documents
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('event-photos', 'event-photos', true, 1048576,
        array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('event-documents', 'event-documents', false, 5242880,
        array['application/pdf', 'image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "Event photos are publicly readable" on storage.objects;
create policy "Event photos are publicly readable"
  on storage.objects for select
  to anon, authenticated
  using (bucket_id = 'event-photos');

drop policy if exists "Signed-in users can upload event photos" on storage.objects;
create policy "Signed-in users can upload event photos"
  on storage.objects for insert
  to authenticated
  with check (bucket_id = 'event-photos' and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists "Uploaders can replace their event photos" on storage.objects;
create policy "Uploaders can replace their event photos"
  on storage.objects for update
  to authenticated
  using (bucket_id = 'event-photos' and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists "Uploaders can delete their event photos" on storage.objects;
create policy "Uploaders can delete their event photos"
  on storage.objects for delete
  to authenticated
  using (bucket_id = 'event-photos' and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists "Event documents readable by owner and admins" on storage.objects;
create policy "Event documents readable by owner and admins"
  on storage.objects for select
  to authenticated
  using (
    bucket_id = 'event-documents'
    and ((storage.foldername(name))[1] = auth.uid()::text or public.is_admin())
  );

drop policy if exists "Owners upload their event documents" on storage.objects;
create policy "Owners upload their event documents"
  on storage.objects for insert
  to authenticated
  with check (bucket_id = 'event-documents' and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists "Owners replace their event documents" on storage.objects;
create policy "Owners replace their event documents"
  on storage.objects for update
  to authenticated
  using (bucket_id = 'event-documents' and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists "Owners delete their event documents" on storage.objects;
create policy "Owners delete their event documents"
  on storage.objects for delete
  to authenticated
  using (bucket_id = 'event-documents' and (storage.foldername(name))[1] = auth.uid()::text);

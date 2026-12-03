-- 03_reports.sql
-- Purpose: the reports table (every column the app reads or writes), the
--          verification table, the status-history table, and the public category
--          view. Tables and indexes only; RLS is in 05.
-- Run order: 3 (after 02; run alone, then 04).
-- safe to run twice: create table/index/view if not exists, add column if not
--                    exists.

-- ---------------------------------------------------------------------------
-- reports — the app selects '*' plus report_verifications(count), so every
-- column it maps in lib/reports.js normalizeReport() lives here.
-- ---------------------------------------------------------------------------
create table if not exists public.reports (
  id uuid primary key default gen_random_uuid(),
  -- on delete set null: deleting an account keeps the public civic record.
  user_id uuid references auth.users (id) on delete set null,
  reporter_name text not null default 'Anonymous',
  title text not null default '',
  description text not null default '',
  category text not null,
  severity public.report_severity not null default 'medium',
  status public.report_status not null default 'reported',
  -- the app calls this location_name (not address/place)
  location_name text not null default '',
  latitude double precision,
  longitude double precision,
  -- a public report-images URL, or a private issue-photos-confidential path
  image_url text,
  is_confidential boolean not null default false,
  status_reason text,
  official_note text,
  status_changed_at timestamptz,
  status_changed_by uuid references auth.users (id) on delete set null,
  verified_at timestamptz,
  verified_by uuid references auth.users (id) on delete set null,
  resolved_at timestamptz,
  -- bilingual twins the app reads with localizeField() (title_ne, ...)
  title_ne text not null default '',
  description_ne text not null default '',
  location_name_ne text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint reports_title_check check (char_length(btrim(title)) between 3 and 140),
  constraint reports_description_check check (char_length(description) <= 4000),
  constraint reports_category_check check (category in (
    'Road & Potholes', 'Water Supply', 'Electricity', 'Waste Management', 'Drainage'
  )),
  constraint reports_latitude_check check (latitude is null or latitude between -90 and 90),
  constraint reports_longitude_check check (longitude is null or longitude between -180 and 180),
  constraint reports_cannot_fix_reason_check check (
    status <> 'cannot_fix' or char_length(btrim(coalesce(status_reason, ''))) >= 10
  )
);

-- Tolerate an earlier reports table: add whatever is missing (no-ops on fresh).
alter table public.reports add column if not exists reporter_name text not null default 'Anonymous';
alter table public.reports add column if not exists location_name text not null default '';
alter table public.reports add column if not exists location_name_ne text not null default '';
alter table public.reports add column if not exists title_ne text not null default '';
alter table public.reports add column if not exists description_ne text not null default '';
alter table public.reports add column if not exists is_confidential boolean not null default false;
alter table public.reports add column if not exists status_reason text;
alter table public.reports add column if not exists official_note text;
alter table public.reports add column if not exists status_changed_at timestamptz;
alter table public.reports add column if not exists status_changed_by uuid references auth.users (id) on delete set null;
alter table public.reports add column if not exists verified_at timestamptz;
alter table public.reports add column if not exists verified_by uuid references auth.users (id) on delete set null;
alter table public.reports add column if not exists resolved_at timestamptz;

-- Indexes: the map (<=500 reports, ordered by created_at), the admin filters,
-- the owner list, the category breakdown and the coordinate range checks.
create index if not exists reports_status_created_idx on public.reports (status, created_at desc);
create index if not exists reports_is_confidential_created_idx on public.reports (is_confidential, created_at desc);
create index if not exists reports_user_id_idx on public.reports (user_id);
create index if not exists reports_category_idx on public.reports (category);
create index if not exists reports_lat_lng_idx on public.reports (latitude, longitude);

-- ---------------------------------------------------------------------------
-- report_verifications — one row per citizen verification; the composite key
-- stops double-voting. The app counts it as report_verifications(count).
-- ---------------------------------------------------------------------------
create table if not exists public.report_verifications (
  report_id uuid not null references public.reports (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (report_id, user_id)
);

-- The app also filters verifications by user_id (my verifications), which the
-- composite primary key does not cover.
create index if not exists report_verifications_user_id_idx on public.report_verifications (user_id);

-- ---------------------------------------------------------------------------
-- report_status_history — the timeline. The app reads from_status, to_status,
-- reason, note, changed_by and created_at.
-- ---------------------------------------------------------------------------
create table if not exists public.report_status_history (
  id uuid primary key default gen_random_uuid(),
  report_id uuid not null references public.reports (id) on delete cascade,
  from_status text,
  to_status text,
  reason text,
  note text,
  changed_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now()
);

create index if not exists report_status_history_report_idx on public.report_status_history (report_id, created_at);

-- ---------------------------------------------------------------------------
-- report_category_counts — the dashboard bar list. security_invoker so the
-- caller's RLS on reports applies; confidential rows are excluded explicitly.
-- ---------------------------------------------------------------------------
create or replace view public.report_category_counts
  with (security_invoker = true) as
  select category, count(*)::int as count
  from public.reports
  where is_confidential = false
  group by category
  order by count desc;

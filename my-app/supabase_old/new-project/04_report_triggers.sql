-- 04_report_triggers.sql
-- Purpose: keep updated_at, write the history timeline, stamp the review
--          timestamps, protect the review fields, and never store an email as a
--          reporter name.
-- Run order: 4 (after 03; run alone, then 05).
-- safe to run twice: create or replace, drop trigger if exists before create.

-- ---------------------------------------------------------------------------
-- updated_at
-- ---------------------------------------------------------------------------
drop trigger if exists reports_touch_updated_at on public.reports;
create trigger reports_touch_updated_at
  before update on public.reports
  for each row execute function public.touch_updated_at();

-- ---------------------------------------------------------------------------
-- Reporter name: if empty or if it looks like an email, take the profile's
-- full_name, else 'Anonymous'. A public record must never print an email.
-- ---------------------------------------------------------------------------
create or replace function public.reports_set_reporter_name()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  profile_name text;
begin
  if coalesce(btrim(new.reporter_name), '') = ''
     or position('@' in coalesce(new.reporter_name, '')) > 0 then
    select nullif(btrim(p.full_name), '') into profile_name
    from public.profiles p where p.id = new.user_id;
    new.reporter_name := coalesce(profile_name, 'Anonymous');
  end if;
  return new;
end;
$$;

revoke all on function public.reports_set_reporter_name() from public;

drop trigger if exists reports_set_reporter_name on public.reports;
create trigger reports_set_reporter_name
  before insert on public.reports
  for each row execute function public.reports_set_reporter_name();

-- ---------------------------------------------------------------------------
-- AFTER INSERT: the first history row, so a brand-new report has a timeline.
-- ---------------------------------------------------------------------------
create or replace function public.reports_log_initial_status()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.report_status_history (report_id, to_status, note, changed_by, created_at)
  values (new.id, new.status::text, 'Reported', auth.uid(), coalesce(new.created_at, now()));
  return new;
end;
$$;

revoke all on function public.reports_log_initial_status() from public;

drop trigger if exists reports_log_initial_status on public.reports;
create trigger reports_log_initial_status
  after insert on public.reports
  for each row execute function public.reports_log_initial_status();

-- ---------------------------------------------------------------------------
-- BEFORE UPDATE: stamp status_changed_at/by, verified_at (on entering
-- under_verification or later) and resolved_at (on fixed / cannot_fix).
-- ---------------------------------------------------------------------------
create or replace function public.reports_stamp_status()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.status is distinct from old.status then
    new.status_changed_at := now();
    new.status_changed_by := auth.uid();

    if new.status in ('under_verification', 'in_progress', 'fixed', 'cannot_fix')
       and new.verified_at is null then
      new.verified_at := now();
      new.verified_by := coalesce(new.verified_by, auth.uid());
    end if;

    if new.status in ('fixed', 'cannot_fix') and new.resolved_at is null then
      new.resolved_at := now();
    end if;
  end if;
  return new;
end;
$$;

revoke all on function public.reports_stamp_status() from public;

drop trigger if exists reports_stamp_status on public.reports;
create trigger reports_stamp_status
  before update on public.reports
  for each row execute function public.reports_stamp_status();

-- ---------------------------------------------------------------------------
-- AFTER UPDATE: write a history row on every status change.
-- ---------------------------------------------------------------------------
create or replace function public.reports_log_status()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.status is distinct from old.status then
    insert into public.report_status_history
      (report_id, from_status, to_status, reason, note, changed_by)
    values
      (new.id, old.status::text, new.status::text, new.status_reason, new.official_note, auth.uid());
  end if;
  return new;
end;
$$;

revoke all on function public.reports_log_status() from public;

drop trigger if exists reports_log_status on public.reports;
create trigger reports_log_status
  after update on public.reports
  for each row execute function public.reports_log_status();

-- ---------------------------------------------------------------------------
-- BEFORE UPDATE: a non-admin may never move the workflow, change a review
-- field, reassign the owner, or flip the confidential flag after review starts.
-- auth.uid() is null in the SQL Editor / service role, which bypasses this.
-- ---------------------------------------------------------------------------
create or replace function public.reports_guard_review_fields()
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

  if new.status          is distinct from old.status
     or new.status_reason is distinct from old.status_reason
     or new.official_note is distinct from old.official_note
     or new.verified_at   is distinct from old.verified_at
     or new.verified_by   is distinct from old.verified_by
     or new.resolved_at   is distinct from old.resolved_at
     or new.user_id       is distinct from old.user_id then
    raise exception 'Only admins can change a report review field' using errcode = 'P0001';
  end if;

  if new.is_confidential is distinct from old.is_confidential
     and old.status <> 'reported' then
    raise exception 'A report can only be made confidential while it is still reported' using errcode = 'P0001';
  end if;

  return new;
end;
$$;

revoke all on function public.reports_guard_review_fields() from public;

drop trigger if exists reports_guard_review_fields on public.reports;
create trigger reports_guard_review_fields
  before update on public.reports
  for each row execute function public.reports_guard_review_fields();

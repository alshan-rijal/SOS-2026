-- 01_types.sql
-- Purpose: create the two enums the app relies on. Enum values are defined here,
--          at creation, and never added later.
-- Run order: 1 of the new-project files (run alone, then 02).
-- safe to run twice: each create is guarded by a pg_type check.

-- report_status: the five workflow values, in order. The app sorts and compares
-- these, so the enum order matters.
do $$
begin
  if not exists (select 1 from pg_type where typname = 'report_status') then
    create type public.report_status as enum (
      'reported', 'under_verification', 'in_progress', 'fixed', 'cannot_fix'
    );
  end if;
end $$;

-- report_severity: the app sorts admin lists with order('severity', ascending:false),
-- which uses enum order, so this must be an enum (low < medium < high < critical).
do $$
begin
  if not exists (select 1 from pg_type where typname = 'report_severity') then
    create type public.report_severity as enum ('low', 'medium', 'high', 'critical');
  end if;
end $$;

-- category is NOT an enum: the code only ever matches it as a string, so a text
-- column with a check constraint in 03_reports.sql is simpler and lets the SQL
-- carry the exact values the app uses.

-- 98_verify.sql
-- Purpose: read-only proof that 01-07 (and 08 if run) are correct.
-- Run order: 98 (after the others). Re-run any time.
-- safe to run twice: it only selects.

-- Tables that should exist.
select 'table' as check, table_name
from information_schema.tables
where table_schema = 'public'
  and table_name in ('profiles','profile_private','reports','report_verifications',
                     'report_status_history','admin_audit_log',
                     'events','event_applications','event_participants',
                     'event_status_history','notifications')
order by table_name;

-- Columns and types for reports.
select 'column' as check, column_name, data_type, udt_name, is_nullable
from information_schema.columns
where table_schema = 'public' and table_name = 'reports'
order by ordinal_position;

-- Enum values.
select 'enum' as check, t.typname, e.enumlabel, e.enumsortorder
from pg_enum e join pg_type t on t.oid = e.enumtypid
where t.typname in ('report_status','report_severity')
order by t.typname, e.enumsortorder;

-- Named constraints on reports and profiles.
select 'constraint' as check, conrelid::regclass as tbl, conname, pg_get_constraintdef(oid) as definition
from pg_constraint
where conrelid in ('public.reports'::regclass, 'public.profiles'::regclass)
  and contype = 'c'
order by tbl, conname;

-- Indexes on the report tables.
select 'index' as check, tablename, indexname
from pg_indexes
where schemaname = 'public'
  and tablename in ('reports','report_verifications','report_status_history')
order by tablename, indexname;

-- Triggers.
select 'trigger' as check, event_object_table, trigger_name
from information_schema.triggers
where trigger_schema = 'public'
  and (event_object_table in ('reports','profiles','profile_private')
       or event_object_schema = 'auth')
order by event_object_table, trigger_name;

-- Functions.
select 'function' as check, p.proname, p.prosecdef as security_definer
from pg_proc p join pg_namespace n on n.oid = p.pronamespace
where n.nspname = 'public'
  and p.proname in ('is_admin','touch_updated_at','handle_new_user','profiles_guard_role',
                    'reports_set_reporter_name','reports_log_initial_status','reports_stamp_status',
                    'reports_log_status','reports_guard_review_fields','reports_audit_changes',
                    'block_admin_write','public_report_stats',
                    'events_before_update','events_log_status','events_notify_organizer',
                    'event_participants_before_insert')
order by p.proname;

-- RLS on.
select 'rls' as check, relname, relrowsecurity
from pg_class
where relname in ('profiles','profile_private','reports','report_verifications',
                  'report_status_history','admin_audit_log','events','event_applications',
                  'event_participants','event_status_history','notifications')
order by relname;

-- Every policy with its command.
select 'policy' as check, tablename, policyname, cmd, roles
from pg_policies
where schemaname = 'public'
order by tablename, policyname;

-- Buckets and their settings.
select 'bucket' as check, id, public, file_size_limit, allowed_mime_types
from storage.buckets
order by id;

-- Grants for anon and authenticated on the report objects.
select 'grant' as check, table_name, grantee, privilege_type
from information_schema.role_table_grants
where table_schema = 'public'
  and grantee in ('anon','authenticated')
  and table_name in ('reports','report_verifications','report_status_history',
                     'report_category_counts','profiles','profile_private','admin_audit_log')
order by table_name, grantee, privilege_type;

-- People and admins.
select 'profiles count' as check, count(*) as profiles from public.profiles;
select 'admin' as check, id, full_name, role from public.profiles where role = 'admin' order by full_name;

-- ---------------------------------------------------------------------------
-- Manual test block (commented). Run one statement at a time, in the SQL Editor
-- where auth.uid() is null, so the guards treat you as the service role.
-- ---------------------------------------------------------------------------
-- Promote an admin:
--   update public.profiles set role = 'admin' where id = '00000000-0000-0000-0000-000000000000';
--
-- Move a report and see the history the triggers wrote:
--   update public.reports set status = 'under_verification'
--   where id = '11111111-1111-4111-8111-111111111101' returning id, status, verified_at;
--   select to_status, from_status, changed_by, created_at
--   from public.report_status_history
--   where report_id = '11111111-1111-4111-8111-111111111101' order by created_at;
--
-- An admin insert is expected to fail with P0001 (run as the admin's session, or
-- set auth.uid via a signed-in client, not the SQL Editor):
--   insert into public.reports (user_id, title, category, severity)
--   values (auth.uid(), 'Admin test', 'Drainage', 'low');  -- expect: Admin accounts cannot file reports

-- 99_reset_dev_only.sql
-- !!! DEV ONLY — THIS DELETES EVERY APP TABLE AND ALL ROWS IN THEM !!!
-- Purpose: wipe the objects this project creates so you can re-run 01-08 on a
--          clean slate. Use on a development project only.
-- Run order: last (any time you want a clean wipe).
-- safe to run twice: every drop uses if exists.
--
-- It does NOT touch auth.users, it does NOT delete storage buckets, and it does
-- NOT delete stored files. To remove the buckets and their files, go to the
-- Supabase dashboard -> Storage, empty each bucket, then delete it:
--   report-images, avatars, issue-photos-confidential, event-photos, event-documents.

-- ---------------------------------------------------------------------------
-- Triggers first (on auth.users and on the app tables).
-- ---------------------------------------------------------------------------
drop trigger if exists on_auth_user_created on auth.users;
drop trigger if exists profiles_touch_updated_at on public.profiles;
drop trigger if exists profile_private_touch_updated_at on public.profile_private;
drop trigger if exists reports_touch_updated_at on public.reports;
drop trigger if exists reports_set_reporter_name on public.reports;
drop trigger if exists reports_log_initial_status on public.reports;
drop trigger if exists reports_stamp_status on public.reports;
drop trigger if exists reports_log_status on public.reports;
drop trigger if exists reports_guard_review_fields on public.reports;
drop trigger if exists reports_audit_changes on public.reports;
drop trigger if exists reports_block_admin_insert on public.reports;
drop trigger if exists report_verifications_block_admin_insert on public.report_verifications;
drop trigger if exists events_touch_updated_at on public.events;
drop trigger if exists event_applications_touch_updated_at on public.event_applications;
drop trigger if exists events_before_update on public.events;
drop trigger if exists events_log_status on public.events;
drop trigger if exists events_notify_organizer on public.events;
drop trigger if exists event_participants_before_insert on public.event_participants;
drop trigger if exists events_block_admin_insert on public.events;
drop trigger if exists event_participants_block_admin_insert on public.event_participants;

-- ---------------------------------------------------------------------------
-- Storage policies created by 07 and 08 (does not touch buckets or objects).
-- ---------------------------------------------------------------------------
drop policy if exists "Report images are publicly readable" on storage.objects;
drop policy if exists "Signed-in users can upload report images" on storage.objects;
drop policy if exists "Uploaders can replace their own report images" on storage.objects;
drop policy if exists "Uploaders can delete their own report images" on storage.objects;
drop policy if exists "Avatars are publicly readable" on storage.objects;
drop policy if exists "Users can upload their own avatar" on storage.objects;
drop policy if exists "Users can update their own avatar" on storage.objects;
drop policy if exists "Users can delete their own avatar" on storage.objects;
drop policy if exists "Confidential photos readable by owner and admins" on storage.objects;
drop policy if exists "Owners upload their confidential photos" on storage.objects;
drop policy if exists "Owners replace their confidential photos" on storage.objects;
drop policy if exists "Owners delete their confidential photos" on storage.objects;
drop policy if exists "Event photos are publicly readable" on storage.objects;
drop policy if exists "Organisers upload their own event photos" on storage.objects;
drop policy if exists "Organisers update their own event photos" on storage.objects;
drop policy if exists "Organisers delete their own event photos" on storage.objects;
drop policy if exists "Event documents readable by the organiser or admins" on storage.objects;
drop policy if exists "Organisers upload their own event documents" on storage.objects;
drop policy if exists "Organisers update their own event documents" on storage.objects;
drop policy if exists "Organisers delete their own event documents" on storage.objects;

-- ---------------------------------------------------------------------------
-- View.
-- ---------------------------------------------------------------------------
drop view if exists public.report_category_counts;

-- ---------------------------------------------------------------------------
-- Tables, children before parents.
-- ---------------------------------------------------------------------------
drop table if exists public.notifications;
drop table if exists public.event_status_history;
drop table if exists public.event_participants;
drop table if exists public.event_applications;
drop table if exists public.events;
drop table if exists public.admin_audit_log;
drop table if exists public.report_status_history;
drop table if exists public.report_verifications;
drop table if exists public.reports;
drop table if exists public.profile_private;
drop table if exists public.profiles;

-- ---------------------------------------------------------------------------
-- Functions.
-- ---------------------------------------------------------------------------
drop function if exists public.public_report_stats();
drop function if exists public.reports_audit_changes();
drop function if exists public.reports_log_status();
drop function if exists public.reports_log_initial_status();
drop function if exists public.reports_stamp_status();
drop function if exists public.reports_guard_review_fields();
drop function if exists public.reports_set_reporter_name();
drop function if exists public.block_admin_write();
drop function if exists public.profiles_guard_role();
drop function if exists public.handle_new_user();
drop function if exists public.is_admin();
drop function if exists public.touch_updated_at();
drop function if exists public.events_before_update();
drop function if exists public.events_log_status();
drop function if exists public.events_notify_organizer();
drop function if exists public.event_participants_before_insert();

-- ---------------------------------------------------------------------------
-- Types.
-- ---------------------------------------------------------------------------
drop type if exists public.report_status;
drop type if exists public.report_severity;

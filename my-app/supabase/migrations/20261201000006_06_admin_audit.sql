-- 06_admin_audit.sql
-- Purpose: the admin audit trail, the trigger that logs status and confidential
--          changes, and the guard that stops admin accounts filing public
--          content.
-- Run order: 6 (after 05; run alone, then 07).
-- safe to run twice: create table if not exists, create or replace, drop
--                    trigger/policy if exists before create.

-- ---------------------------------------------------------------------------
-- admin_audit_log — append-only: admins read and insert, nobody updates/deletes.
-- The app reads id, admin_id, action, entity, entity_id, details, created_at.
-- ---------------------------------------------------------------------------
create table if not exists public.admin_audit_log (
  id uuid primary key default gen_random_uuid(),
  admin_id uuid references auth.users (id) on delete set null,
  action text not null,
  entity text,
  entity_id uuid,
  details jsonb,
  created_at timestamptz not null default now()
);

create index if not exists admin_audit_log_created_idx on public.admin_audit_log (created_at desc);
create index if not exists admin_audit_log_entity_idx on public.admin_audit_log (entity, entity_id);

alter table public.admin_audit_log enable row level security;

drop policy if exists "Admins can read the audit log" on public.admin_audit_log;
create policy "Admins can read the audit log"
  on public.admin_audit_log for select
  to authenticated
  using (public.is_admin());

drop policy if exists "Admins can write the audit log" on public.admin_audit_log;
create policy "Admins can write the audit log"
  on public.admin_audit_log for insert
  to authenticated
  with check (public.is_admin());

grant select, insert on public.admin_audit_log to authenticated;

-- ---------------------------------------------------------------------------
-- Audit trigger: every status change and confidential-flag change is logged.
-- (The app records exports itself, because a row count is only known there.)
-- ---------------------------------------------------------------------------
create or replace function public.reports_audit_changes()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.status is distinct from old.status then
    insert into public.admin_audit_log (admin_id, action, entity, entity_id, details)
    values (
      auth.uid(), 'report.status_change', 'report', new.id,
      jsonb_build_object('from', old.status::text, 'to', new.status::text, 'reason', new.status_reason)
    );
  end if;

  if new.is_confidential is distinct from old.is_confidential then
    insert into public.admin_audit_log (admin_id, action, entity, entity_id, details)
    values (
      auth.uid(), 'report.confidential_change', 'report', new.id,
      jsonb_build_object('is_confidential', new.is_confidential)
    );
  end if;

  return new;
end;
$$;

revoke all on function public.reports_audit_changes() from public;

drop trigger if exists reports_audit_changes on public.reports;
create trigger reports_audit_changes
  after update on public.reports
  for each row execute function public.reports_audit_changes();

-- ---------------------------------------------------------------------------
-- Guard: an admin account may not file public content. The noun is passed as a
-- trigger argument. auth.uid() is null in the SQL Editor / service role, which
-- bypasses this.
-- ---------------------------------------------------------------------------
create or replace function public.block_admin_write()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is not null and public.is_admin() then
    raise exception 'Admin accounts cannot %', coalesce(TG_ARGV[0], 'file reports')
      using errcode = 'P0001';
  end if;
  return new;
end;
$$;

revoke all on function public.block_admin_write() from public;

drop trigger if exists reports_block_admin_insert on public.reports;
create trigger reports_block_admin_insert
  before insert on public.reports
  for each row execute function public.block_admin_write('file reports');

drop trigger if exists report_verifications_block_admin_insert on public.report_verifications;
create trigger report_verifications_block_admin_insert
  before insert on public.report_verifications
  for each row execute function public.block_admin_write('verify reports');

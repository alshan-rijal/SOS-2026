-- 05_reports_rls.sql
-- Purpose: turn on RLS for every report table, add the policies, the grants, and
--          the public stats function.
-- Run order: 5 (after 04; run alone, then 06).
-- safe to run twice: drop policy if exists before create policy, create or
--                    replace function.

-- ---------------------------------------------------------------------------
-- RLS on
-- ---------------------------------------------------------------------------
alter table public.reports enable row level security;
alter table public.report_verifications enable row level security;
alter table public.report_status_history enable row level security;

-- ---------------------------------------------------------------------------
-- reports
-- ---------------------------------------------------------------------------
-- Read: public unless confidential; owner and admins always.
drop policy if exists "Reports are visible unless confidential" on public.reports;
create policy "Reports are visible unless confidential"
  on public.reports for select
  to anon, authenticated
  using (is_confidential = false or user_id = auth.uid() or public.is_admin());

-- Insert: own report only, and an admin account may not file one.
drop policy if exists "Signed-in users can create reports" on public.reports;
create policy "Signed-in users can create reports"
  on public.reports for insert
  to authenticated
  with check (user_id = auth.uid() and not public.is_admin());

-- Update: admins any row; an owner only while the report is still 'reported'.
-- Postgres cannot restrict columns, so the reports_guard_review_fields trigger
-- (04) stops an owner touching status or any review field.
drop policy if exists "Owners can update their reported reports" on public.reports;
create policy "Owners can update their reported reports"
  on public.reports for update
  to authenticated
  using (user_id = auth.uid() and status = 'reported')
  with check (user_id = auth.uid() and status = 'reported');

drop policy if exists "Admins can update any report" on public.reports;
create policy "Admins can update any report"
  on public.reports for update
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- Delete: admins, or an owner while still 'reported'.
drop policy if exists "Owners can delete their reported reports" on public.reports;
create policy "Owners can delete their reported reports"
  on public.reports for delete
  to authenticated
  using (user_id = auth.uid() and status = 'reported');

drop policy if exists "Admins can delete any report" on public.reports;
create policy "Admins can delete any report"
  on public.reports for delete
  to authenticated
  using (public.is_admin());

-- ---------------------------------------------------------------------------
-- report_verifications
-- ---------------------------------------------------------------------------
-- Read: only for a report the reader can see.
drop policy if exists "Verifications follow their report's visibility" on public.report_verifications;
create policy "Verifications follow their report's visibility"
  on public.report_verifications for select
  to anon, authenticated
  using (
    exists (
      select 1 from public.reports r
      where r.id = report_id
        and (r.is_confidential = false or r.user_id = auth.uid() or public.is_admin())
    )
  );

-- Insert: own verification, not an admin, on a visible report you do not own.
drop policy if exists "Signed-in users can verify a visible report" on public.report_verifications;
create policy "Signed-in users can verify a visible report"
  on public.report_verifications for insert
  to authenticated
  with check (
    user_id = auth.uid()
    and not public.is_admin()
    and exists (
      select 1 from public.reports r
      where r.id = report_id
        and (r.is_confidential = false or public.is_admin())
        and r.user_id is distinct from auth.uid()
    )
  );

-- Delete: your own verification.
drop policy if exists "Users can remove their own verification" on public.report_verifications;
create policy "Users can remove their own verification"
  on public.report_verifications for delete
  to authenticated
  using (user_id = auth.uid());

-- ---------------------------------------------------------------------------
-- report_status_history
-- ---------------------------------------------------------------------------
-- Read: only when the parent report is visible.
drop policy if exists "Status history follows its report's visibility" on public.report_status_history;
create policy "Status history follows its report's visibility"
  on public.report_status_history for select
  to anon, authenticated
  using (
    exists (
      select 1 from public.reports r
      where r.id = report_id
        and (r.is_confidential = false or r.user_id = auth.uid() or public.is_admin())
    )
  );

-- Insert: the triggers are security definer and bypass RLS; an admin may also
-- insert by hand. No other role can write history.
drop policy if exists "Admins can add status history" on public.report_status_history;
create policy "Admins can add status history"
  on public.report_status_history for insert
  to authenticated
  with check (public.is_admin());

-- ---------------------------------------------------------------------------
-- Public stats: totals by status and category, excluding confidential reports,
-- plus the verification and contributor counts. security definer so it can
-- aggregate rows the caller cannot see.
-- ---------------------------------------------------------------------------
create or replace function public.public_report_stats()
returns table (
  status text,
  category text,
  total bigint,
  verifications bigint,
  contributors bigint
)
language sql
stable
security definer
set search_path = public
as $$
  select
    r.status::text as status,
    r.category as category,
    count(*)::bigint as total,
    coalesce(sum(v.cnt), 0)::bigint as verifications,
    count(distinct r.user_id)::bigint as contributors
  from public.reports r
  left join (
    select report_id, count(*) as cnt
    from public.report_verifications
    group by report_id
  ) v on v.report_id = r.id
  where r.is_confidential = false
  group by r.status::text, r.category;
$$;

revoke all on function public.public_report_stats() from public;
grant execute on function public.public_report_stats() to anon, authenticated;

-- ---------------------------------------------------------------------------
-- Grants
-- ---------------------------------------------------------------------------
grant select on public.reports to anon, authenticated;
grant insert, update, delete on public.reports to authenticated;
grant select on public.report_verifications to anon, authenticated;
grant insert, delete on public.report_verifications to authenticated;
grant select on public.report_status_history to anon, authenticated;
grant insert on public.report_status_history to authenticated;
grant select on public.report_category_counts to anon, authenticated;
grant usage, select on all sequences in schema public to authenticated;

# New Supabase project — schema for Sajha Pahal

Everything the app needs, written for a brand-new empty Supabase project. Run the
files by hand in the SQL Editor, **one file per run**. No file was executed and
no project was contacted.

## NAME LIST (every name the code uses, then the file that creates it)

**Tables**
- `reports` — id, user_id, reporter_name, title, description, category, severity,
  status, location_name, location_name_ne, latitude, longitude, image_url,
  is_confidential, status_reason, official_note, status_changed_at,
  status_changed_by, verified_at, verified_by, resolved_at, title_ne,
  description_ne, created_at, updated_at → `03_reports.sql`
  (evidence: `lib/reports.js` `normalizeReport`, `createReport`, `updateReportStatus`,
  `REPORT_SELECT = '*', report_verifications(count)`).
- `report_verifications` — report_id, user_id, created_at → `03_reports.sql`
  (`setVerification`, `fetchMyVerifiedIds`, `report_verifications(count)`).
- `report_status_history` — id, report_id, from_status, to_status, reason, note,
  changed_by, created_at → `03_reports.sql` (`fetchReport`/`fetchReportHistory`
  `select('*')`, `StatusStepper`).
- `profiles` — id, full_name, avatar_url, phone, ward, bio, preferred_language,
  role, created_at, updated_at → `02_profiles_roles.sql` (`fetchProfile`/`fetchProfilesByIds`
  `select('*')`, `upsertProfile({ full_name, phone, ward, bio, avatar_url })`,
  `AppHeader` select `full_name, avatar_url`, middleware/AdminShell select `role`).
- `profile_private` — user_id, address, blood_group, date_of_birth, created_at,
  updated_at → `02_profiles_roles.sql` (new; the app does not read it yet).
- `admin_audit_log` — id, admin_id, action, entity, entity_id, details, created_at
  → `06_admin_audit.sql` (`listAuditLog`, `logAdminAction`).
- `events`, `event_applications`, `event_participants`, `event_status_history`,
  `notifications` → `08_events_optional.sql` (`lib/events/supabase.js`).

**Views**
- `report_category_counts` (category, count) → `03_reports.sql` (`fetchReportStats`).

**Enums**
- `report_status` = reported, under_verification, in_progress, fixed, cannot_fix.
- `report_severity` = low, medium, high, critical → `01_types.sql`
  (severity is an enum because the admin list sorts with `order('severity',
  ascending:false)`, which uses enum order).
- category is **text** with a check constraint: the app only matches it as a
  string (`CATEGORIES`).

**Functions / RPC**
- `public.is_admin()` → `02_profiles_roles.sql`
- `public.touch_updated_at()` → `02_profiles_roles.sql`
- `public.handle_new_user()` → `02_profiles_roles.sql`
- `public.profiles_guard_role()` → `02_profiles_roles.sql`
- `public.reports_set_reporter_name()`, `public.reports_log_initial_status()`,
  `public.reports_stamp_status()`, `public.reports_log_status()`,
  `public.reports_guard_review_fields()` → `04_report_triggers.sql`
- `public.reports_audit_changes()`, `public.block_admin_write()` → `06_admin_audit.sql`
- `public.public_report_stats()` → `05_reports_rls.sql` (created but not called by
  the app; kept so the counts are one query if you later use it)
- `public.events_before_update()`, `public.events_log_status()`,
  `public.events_notify_organizer()`, `public.event_participants_before_insert()`
  → `08_events_optional.sql`

**Buckets and storage paths (read from the code)**
- `report-images` (public, 5 MB, jpeg/png/webp) — `uploadReportImage` path
  `` `${userId}/${reportId}/${Date.now()}.${ext}` ``.
- `avatars` (public, 2 MB) — `uploadAvatar` path `` `${userId}/${Date.now()}.${ext}` ``.
- `issue-photos-confidential` (private, 5 MB) — `uploadConfidentialReportImage`
  path `` `${userId}/${reportId}/${Date.now()}.${ext}` ``.
- `event-photos` (public, 5 MB) and `event-documents` (private, 10 MB) —
  `EventForm` path `` `${userId}/${Date.now()}.${ext}` ``.

**Roles** are exactly `user` and `admin` (`profiles.role`).

## Run order

| file | does |
|---|---|
| `01_types.sql` | create `report_status`, `report_severity` |
| `02_profiles_roles.sql` | `profiles`, `profile_private`, `is_admin()`, sign-up trigger, role guard, backfill |
| `03_reports.sql` | `reports`, `report_verifications`, `report_status_history`, `report_category_counts` |
| `04_report_triggers.sql` | updated_at, reporter-name, history, stamps, review-field guard |
| `05_reports_rls.sql` | RLS, policies, grants, `public_report_stats()` |
| `06_admin_audit.sql` | `admin_audit_log`, audit trigger, `block_admin_write()` |
| `07_storage.sql` | the three report buckets + object policies |
| `08_events_optional.sql` | **optional** events feature (only if `NEXT_PUBLIC_EVENTS_BACKEND=supabase`) |
| `90_seed_sample.sql` | **optional** ~10 sample reports |
| `98_verify.sql` | read-only proof (run last) |
| `99_reset_dev_only.sql` | **dev only** wipe of the app objects |

## Verify

Run `98_verify.sql`. Every block prints the objects it should. The bottom has a
commented test: promote an admin, move a report status and read the history, and
try an admin insert (expect error `P0001`).

## Promote an admin

```sql
update public.profiles set role = 'admin' where id = 'USER-ID';
```

Run it in the SQL Editor, where `auth.uid()` is null, so the role guard allows it.

## Reset (dev only)

Run `99_reset_dev_only.sql`. It drops the app's tables, view, functions, triggers
and types and the storage **policies**. It does **not** touch `auth.users`, buckets
or stored files. Empty and delete the buckets yourself in the dashboard →
Storage: `report-images`, `avatars`, `issue-photos-confidential`, `event-photos`,
`event-documents`.

## Choices worth knowing

- **Every bucket is owner-scoped.** All upload paths start with the uploader's id
  (`report-images`: `` `${userId}/${reportId}/...` ``, avatars/confidential/events:
  `` `${userId}/...` ``), so insert/update/delete on all of them require
  `(storage.foldername(name))[1] = auth.uid()::text`.
- **`profile_private`.** `phone`, `ward`, `bio` stay on `profiles` because the app
  reads them with `select('*')` on public pages and writes them from the profile
  editor (`ProfileView` `handleSave` writes only `full_name`, `phone`, `ward`,
  `bio`, `avatar_url`). The new fields `address`, `blood_group`,
  `date_of_birth` go to a private table readable only by the owner and admins.
  **Nothing writes them yet** — `ProfileView` does not collect or save them, so no
  app change was needed; wire the form to `profile_private` when those inputs are
  added.
- **No app file was changed.** The SQL uses the code's real names (`location_name`,
  `image_url`, `report_verifications`), so no rename was needed.

## Troubleshooting

| error | meaning | fix |
|---|---|---|
| `22P02` invalid input value for enum | a write used a value the enum lacks | check 01; category/severity/status values must match `01`/`03` |
| `23514` violates check constraint | a value fails a `check` | read the constraint in `03`/`08`; category, severity, status and lengths must match the app |
| `42501` permission denied | RLS or `storage.objects` policy blocked it (Supabase refuses `delete from storage.*`) | check `05`/`07`; never delete from storage tables — use the dashboard |
| `42703` column does not exist | an old table is missing a column | re-run `02`/`03` (they use `add column if not exists`) |
| `42710` duplicate object | a type/policy already exists | each file is idempotent; re-run the file; for types `01` checks `pg_type` |
| `42P01` relation does not exist | a table is missing | run the files in order; `08` is only for events |
| `P0001` raised exception | a guard blocked it (admin cannot file/verify, or a non-admin changed a review field) | expected; use a non-admin account for filing, an admin for review |

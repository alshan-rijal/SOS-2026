-- 07_storage.sql
-- Purpose: the three report buckets and their object policies.
-- Run order: 7 (after 06; run alone, then 08 or skip 08).
-- safe to run twice: insert ... on conflict (id) do update, drop policy if
--                    exists before create.
--
-- Upload paths the code uses (read from lib/reports.js):
--   report-images              -> `${userId}/${reportId}/${Date.now()}.${ext}`
--   avatars                    -> `${userId}/${Date.now()}.${ext}`
--   issue-photos-confidential  -> `${userId}/${reportId}/${Date.now()}.${ext}`
-- Every bucket writes under the uploader's own folder, so all of them check
-- (storage.foldername(name))[1] = auth.uid()::text.

-- ---------------------------------------------------------------------------
-- Buckets
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('report-images', 'report-images', true, 5242880,
        array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('avatars', 'avatars', true, 2097152,
        array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('issue-photos-confidential', 'issue-photos-confidential', false, 5242880,
        array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

-- ---------------------------------------------------------------------------
-- report-images (public read; uploads go to the uploader's own folder)
-- ---------------------------------------------------------------------------
drop policy if exists "Report images are publicly readable" on storage.objects;
create policy "Report images are publicly readable"
  on storage.objects for select
  to anon, authenticated
  using (bucket_id = 'report-images');

drop policy if exists "Signed-in users can upload report images" on storage.objects;
create policy "Signed-in users can upload report images"
  on storage.objects for insert
  to authenticated
  with check (bucket_id = 'report-images' and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists "Uploaders can replace their own report images" on storage.objects;
create policy "Uploaders can replace their own report images"
  on storage.objects for update
  to authenticated
  using (bucket_id = 'report-images' and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists "Uploaders can delete their own report images" on storage.objects;
create policy "Uploaders can delete their own report images"
  on storage.objects for delete
  to authenticated
  using (bucket_id = 'report-images' and (storage.foldername(name))[1] = auth.uid()::text);

-- ---------------------------------------------------------------------------
-- avatars (public read; one folder per user id)
-- ---------------------------------------------------------------------------
drop policy if exists "Avatars are publicly readable" on storage.objects;
create policy "Avatars are publicly readable"
  on storage.objects for select
  to anon, authenticated
  using (bucket_id = 'avatars');

drop policy if exists "Users can upload their own avatar" on storage.objects;
create policy "Users can upload their own avatar"
  on storage.objects for insert
  to authenticated
  with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists "Users can update their own avatar" on storage.objects;
create policy "Users can update their own avatar"
  on storage.objects for update
  to authenticated
  using (bucket_id = 'avatars' and owner = auth.uid());

drop policy if exists "Users can delete their own avatar" on storage.objects;
create policy "Users can delete their own avatar"
  on storage.objects for delete
  to authenticated
  using (bucket_id = 'avatars' and owner = auth.uid());

-- ---------------------------------------------------------------------------
-- issue-photos-confidential (private: owner folder or admin)
-- ---------------------------------------------------------------------------
drop policy if exists "Confidential photos readable by owner and admins" on storage.objects;
create policy "Confidential photos readable by owner and admins"
  on storage.objects for select
  to authenticated
  using (
    bucket_id = 'issue-photos-confidential'
    and ((storage.foldername(name))[1] = auth.uid()::text or public.is_admin())
  );

drop policy if exists "Owners upload their confidential photos" on storage.objects;
create policy "Owners upload their confidential photos"
  on storage.objects for insert
  to authenticated
  with check (
    bucket_id = 'issue-photos-confidential'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "Owners replace their confidential photos" on storage.objects;
create policy "Owners replace their confidential photos"
  on storage.objects for update
  to authenticated
  using (bucket_id = 'issue-photos-confidential' and owner = auth.uid());

drop policy if exists "Owners delete their confidential photos" on storage.objects;
create policy "Owners delete their confidential photos"
  on storage.objects for delete
  to authenticated
  using (bucket_id = 'issue-photos-confidential' and owner = auth.uid());

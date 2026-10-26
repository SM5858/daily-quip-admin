-- Lets an admin manage every file in the `avatars` bucket, not just the ones
-- under their own user id folder. Run after supabase/admin.sql.

drop policy if exists "Admins manage every avatar" on storage.objects;
create policy "Admins manage every avatar"
  on storage.objects for all to authenticated
  using (bucket_id = 'avatars' and public.is_superadmin())
  with check (bucket_id = 'avatars' and public.is_superadmin());

-- 0007_brand_bucket.sql — storage for the /admin "Brand assets" page.
--
-- Run AFTER admin.sql (uses public.is_admin()). Safe to run more than once.
-- No table: the page lists the files in the bucket directly.
--
-- Public bucket "brand": anyone can download a file by its URL (so a logo
-- link can be shared with a printer or a partner); only admins can list,
-- upload, replace or delete.

insert into storage.buckets (id, name, public)
values ('brand', 'brand', true)
on conflict (id) do update set public = true;

-- Listing the bucket (the page shows what has been uploaded).
drop policy if exists "brand admin read" on storage.objects;
create policy "brand admin read" on storage.objects
  for select to authenticated
  using (bucket_id = 'brand' and public.is_admin());

drop policy if exists "brand admin insert" on storage.objects;
create policy "brand admin insert" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'brand' and public.is_admin());

-- Replacing a file is an upsert, which needs update as well as insert.
drop policy if exists "brand admin update" on storage.objects;
create policy "brand admin update" on storage.objects
  for update to authenticated
  using (bucket_id = 'brand' and public.is_admin());

drop policy if exists "brand admin delete" on storage.objects;
create policy "brand admin delete" on storage.objects
  for delete to authenticated
  using (bucket_id = 'brand' and public.is_admin());

-- =============================================================================
-- FormFlow · migration 08 · storage buckets and policies
-- =============================================================================
-- Design: docs/02-database.md §9.
--   form-assets       public read; administrators write (logos, cover images)
--   submission-files  private; respondents upload through signed upload URLs that
--                     the server issues, administrators read through short-lived
--                     signed URLs. No policy lets anon touch either bucket.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  (
    'form-assets',
    'form-assets',
    true,
    2097152,  -- 2 MB
    array['image/png', 'image/jpeg', 'image/webp']
  ),
  (
    'submission-files',
    'submission-files',
    false,
    10485760, -- 10 MB (questions can set a lower limit)
    array[
      'image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif',
      'application/pdf',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
    ]
  )
on conflict (id) do update
  set public             = excluded.public,
      file_size_limit    = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

create policy "form-assets: administrators manage"
  on storage.objects for all to authenticated
  using (bucket_id = 'form-assets' and (select private.is_admin()))
  with check (bucket_id = 'form-assets' and (select private.is_admin()));

create policy "submission-files: administrators read"
  on storage.objects for select to authenticated
  using (bucket_id = 'submission-files' and (select private.is_admin()));

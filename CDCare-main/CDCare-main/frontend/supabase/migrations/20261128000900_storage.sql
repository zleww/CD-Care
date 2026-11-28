-- Private bucket for credential files. Object names follow
-- {worker_id}/{credential_id}/{file_id}.
--
-- Uploads use signed upload URLs that the server issues after its own
-- checks (upload/initiate), so there is no insert policy for users.
-- Reviewers and ops admins never read objects directly: the server
-- checks assignment, file permission and scan_state = 'clean', writes an
-- audit event, then issues a ~60 second signed URL.

insert into storage.buckets
  (id, name, public, file_size_limit, allowed_mime_types)
values (
  'credentials', 'credentials', false, 10485760,
  array['application/pdf', 'image/jpeg', 'image/png']
)
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

-- A worker may read objects under their own prefix (used when the
-- server creates a signed URL with the worker's own session).
create policy credentials_owner_read on storage.objects
  for select to authenticated
  using (
    bucket_id = 'credentials'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

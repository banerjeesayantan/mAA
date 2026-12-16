-- Family Memory Companion — Phase 2: private storage bucket for agent files
--
-- Model: the mobile client has NO direct access to agent-private objects. Uploads use signed
-- upload URLs and downloads use short-lived signed URLs, both issued by Edge Functions after
-- verifying ownership, plan limits and file type (docs/07, docs/09). The agent_media_assets
-- table (RLS-protected) is the client's index of its files, so clients never need to list the
-- bucket. Object path: <owner-uuid>/<agent-uuid>/<object-uuid>/<safe-filename>, enforced for
-- the database record by migration 0002.
--
-- Review the exact behaviour against current Supabase Storage docs before production.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'agent-private', 'agent-private', false, 26214400,
  array['image/jpeg', 'image/png', 'image/webp', 'application/pdf', 'text/plain']
)
on conflict (id) do update
  set public = false,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

-- Tripwire: a RESTRICTIVE policy is ANDed with every permissive policy, so even if someone
-- later adds a broad permissive policy to storage.objects, client roles still cannot touch
-- this bucket. Opening it to clients requires deliberately replacing this policy.
drop policy if exists "agent-private: server only" on storage.objects;
create policy "agent-private: server only" on storage.objects
  as restrictive for all to anon, authenticated
  using (bucket_id <> 'agent-private')
  with check (bucket_id <> 'agent-private');

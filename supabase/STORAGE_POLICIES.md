# Storage policy (final model, Phase 2)

Bucket `agent-private` (created by migration `0003`): private, 25 MiB hard ceiling, allowed types `image/jpeg`, `image/png`, `image/webp`, `application/pdf`, `text/plain`.

## Access model

- **Mobile clients have no direct access** to this bucket: no list, read, upload, rename or delete.
- Uploads use **signed upload URLs** and downloads use **short-lived signed URLs**, both created by Edge Functions (service role) only after verifying ownership, plan limits, file type and size.
- `agent_media_assets` (RLS-protected) is the client's index of its files, so clients never need to list the bucket.
- A **RESTRICTIVE** policy on `storage.objects` blocks `anon` and `authenticated` from this bucket even if someone later adds a broad permissive policy. Opening the bucket to clients requires deliberately replacing that policy and updating the tests.

## Object path

`<owner-user-uuid>/<agent-uuid>/<object-uuid>/<safe-filename>`
Enforced for the database record by a CHECK constraint (format, no traversal, no hidden or overlong names, lowercase UUIDs) and a trigger (owner and agent segments must match the row's agent and its owner). Edge Functions must generate the path server-side; never accept a client-supplied path.

## Edge Function requirements (Phase 5)

Verify `agents.owner_user_id = auth user` and agent status before issuing any URL; re-check size and MIME type server-side (the client-declared type is not trusted); never log signed URLs; use the shortest practical expiry; keep deletion of the object and its database rows in one workflow.

## Verify against current Supabase docs before production

Signed-URL and policy behaviour is provided by Supabase's Storage API, which was **not** exercised by the local tests (they emulate `storage.objects` only). Test against a real project before launch.

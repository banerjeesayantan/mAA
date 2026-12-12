# Storage policy implementation notes

Create a private bucket named `agent-private`. Use object paths:
`<authenticated-user-uuid>/<agent-uuid>/<random-uuid>/<safe-filename>`

Do not permit public bucket access. Do not let clients list arbitrary bucket objects.

Example owner check for a storage object path (adapt and test in Supabase SQL editor):

```sql
create policy "owner manages own agent objects"
on storage.objects
for all
to authenticated
using (
  bucket_id = 'agent-private'
  and (storage.foldername(name))[1] = auth.uid()::text
  and exists (
    select 1 from public.agents a
    where a.id::text = (storage.foldername(name))[2]
      and a.owner_user_id = auth.uid()
  )
)
with check (
  bucket_id = 'agent-private'
  and (storage.foldername(name))[1] = auth.uid()::text
  and exists (
    select 1 from public.agents a
    where a.id::text = (storage.foldername(name))[2]
      and a.owner_user_id = auth.uid()
  )
);
```

Review the exact path parsing behaviour and policy syntax against the current Supabase Storage documentation before applying. Prefer short-lived signed URLs generated only after backend authorization. Never put private file URLs in logs.

-- ============================================================================
-- TEST SUPPORT ONLY.  NEVER APPLY TO A REAL SUPABASE PROJECT.
--
-- Emulates the parts of Supabase that the migrations depend on, so the RLS test
-- suite can run against a plain local PostgreSQL: roles, the auth and storage
-- schemas, auth.uid(), storage.foldername(), and Supabase's *broad* default
-- grants (so that the migrations' REVOKEs are actually exercised).
--
-- What this does NOT prove: PostgREST/GoTrue/Storage-API behaviour, JWT
-- validation, signed-URL handling, or Realtime. Those need a real Supabase
-- project (see docs/15_PHASE2_DATABASE_SECURITY.md, "Not verified").
-- ============================================================================
do $$
begin
  if exists (select 1 from pg_namespace where nspname in ('auth', 'storage')) then
    raise exception 'Refusing to run: auth/storage schemas already exist. This shim is for scratch databases only.';
  end if;
end $$;

do $$
begin
  if not exists (select 1 from pg_roles where rolname = 'anon') then
    create role anon nologin noinherit;
  end if;
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then
    create role authenticated nologin noinherit;
  end if;
  if not exists (select 1 from pg_roles where rolname = 'service_role') then
    create role service_role nologin noinherit bypassrls;
  end if;
end $$;

create schema extensions;
create schema auth;
create schema storage;
create extension if not exists pgtap with schema extensions;

grant usage on schema public, extensions, auth, storage to anon, authenticated, service_role;

-- Supabase grants broad privileges by default and relies on RLS. Emulate that.
alter default privileges for role postgres in schema public grant all on tables to anon, authenticated, service_role;
alter default privileges for role postgres in schema public grant all on sequences to anon, authenticated, service_role;
alter default privileges for role postgres in schema public grant all on functions to anon, authenticated, service_role;

create table auth.users (
  id uuid primary key default gen_random_uuid(),
  email text,
  raw_user_meta_data jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
grant select on auth.users to service_role;

create function auth.uid() returns uuid language sql stable as $$
  select coalesce(
    nullif(current_setting('request.jwt.claim.sub', true), ''),
    (nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub')
  )::uuid
$$;
create function auth.role() returns text language sql stable as $$
  select coalesce(
    nullif(current_setting('request.jwt.claim.role', true), ''),
    (nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'role')
  )::text
$$;
grant execute on function auth.uid(), auth.role() to anon, authenticated, service_role;

create table storage.buckets (
  id text primary key,
  name text not null unique,
  public boolean not null default false,
  file_size_limit bigint,
  allowed_mime_types text[],
  created_at timestamptz not null default now()
);
create table storage.objects (
  id uuid primary key default gen_random_uuid(),
  bucket_id text references storage.buckets (id),
  name text,
  owner uuid,
  metadata jsonb,
  created_at timestamptz not null default now(),
  unique (bucket_id, name)
);
alter table storage.objects enable row level security;
grant all on storage.buckets, storage.objects to anon, authenticated, service_role;

create function storage.foldername(name text) returns text[]
language plpgsql immutable as $$
declare _parts text[];
begin
  select string_to_array(name, '/') into _parts;
  return _parts[1:array_length(_parts, 1) - 1];
end $$;
grant execute on function storage.foldername(text) to anon, authenticated, service_role;

-- =============================================================================
-- AquaMetrics — Secure Administrator Role System Migration
-- Target: Existing Supabase PostgreSQL project (schkwilhgtvnymkkzrcj)
-- Run in: Supabase Dashboard -> SQL Editor (as postgres / project owner)
--
-- Design guarantees:
-- 1. Keyed strictly by Supabase Auth user ID (auth.users.id), never just email.
-- 2. Separates profile data (public.profiles) from role assignments (public.user_roles)
--    so users editing their own profile cannot escalate their own role.
-- 3. New sign-ups automatically receive 'viewer' (never 'admin').
-- 4. Row Level Security (RLS) enforced on both tables; no anon access granted.
-- 5. Does NOT create a duplicate user account.
-- 6. Does NOT modify, rename, or delete existing tables (ponds, water_quality, etc.).
-- =============================================================================

begin;

-- 1. Application role enum
do $$
begin
  if not exists (select 1 from pg_type where typname = 'app_role' and typnamespace = 'public'::regnamespace) then
    create type public.app_role as enum ('admin', 'manager', 'researcher', 'analyst', 'viewer');
  end if;
end $$;

-- 2. User profiles table (no mutable role column here)
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null default '',
  email text not null default '',
  avatar_url text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 3. Dedicated role-management table linked strictly to auth.users.id
create table if not exists public.user_roles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references auth.users(id) on delete cascade,
  role public.app_role not null default 'viewer',
  assigned_by uuid references auth.users(id) on delete set null,
  assigned_at timestamptz not null default now()
);

-- 4. Security-definer helper to check admin status without RLS recursion
create or replace function public.is_admin(check_user_id uuid default auth.uid())
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.user_roles ur
    where ur.user_id = check_user_id
      and ur.role = 'admin'
  );
$$;

revoke all on function public.is_admin(uuid) from public;
grant execute on function public.is_admin(uuid) to authenticated;

-- 5. Enable Row Level Security (RLS)
alter table public.profiles enable row level security;
alter table public.user_roles enable row level security;

-- Lock down anonymous access completely
revoke all on table public.profiles from anon;
revoke all on table public.user_roles from anon;
grant select, update (full_name, avatar_url, updated_at) on table public.profiles to authenticated;
grant select, insert, update, delete on table public.user_roles to authenticated;

-- 6. RLS policies for public.profiles
drop policy if exists "profiles_select_own_or_admin" on public.profiles;
create policy "profiles_select_own_or_admin"
  on public.profiles
  for select
  to authenticated
  using (auth.uid() = id or public.is_admin(auth.uid()));

drop policy if exists "profiles_update_own" on public.profiles;
create policy "profiles_update_own"
  on public.profiles
  for update
  to authenticated
  using (auth.uid() = id)
  with check (auth.uid() = id);

-- 7. RLS policies for public.user_roles
drop policy if exists "user_roles_select_own_or_admin" on public.user_roles;
create policy "user_roles_select_own_or_admin"
  on public.user_roles
  for select
  to authenticated
  using (auth.uid() = user_id or public.is_admin(auth.uid()));

drop policy if exists "user_roles_insert_admin_only" on public.user_roles;
create policy "user_roles_insert_admin_only"
  on public.user_roles
  for insert
  to authenticated
  with check (public.is_admin(auth.uid()));

drop policy if exists "user_roles_update_admin_only" on public.user_roles;
create policy "user_roles_update_admin_only"
  on public.user_roles
  for update
  to authenticated
  using (public.is_admin(auth.uid()))
  with check (public.is_admin(auth.uid()));

drop policy if exists "user_roles_delete_admin_only" on public.user_roles;
create policy "user_roles_delete_admin_only"
  on public.user_roles
  for delete
  to authenticated
  using (public.is_admin(auth.uid()));

-- 8. Automatically create profile + default 'viewer' role on future sign-ups
--    (Normal registered users NEVER become 'admin' automatically.)
create or replace function public.handle_new_auth_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, full_name, email, avatar_url)
  values (
    new.id,
    coalesce(nullif(trim(new.raw_user_meta_data->>'full_name'), ''), split_part(coalesce(new.email, ''), '@', 1)),
    coalesce(new.email, ''),
    nullif(trim(coalesce(new.raw_user_meta_data->>'avatar_url', '')), '')
  )
  on conflict (id) do update
    set email = excluded.email,
        full_name = case when excluded.full_name <> '' then excluded.full_name else public.profiles.full_name end,
        updated_at = now();

  insert into public.user_roles (user_id, role)
  values (new.id, 'viewer')
  on conflict (user_id) do nothing;

  return new;
end;
$$;

drop trigger if exists on_auth_user_created_aquametrics on auth.users;
create trigger on_auth_user_created_aquametrics
  after insert on auth.users
  for each row execute function public.handle_new_auth_user();

-- 9. Backfill profiles & default 'viewer' role for any already-existing auth.users rows
insert into public.profiles (id, full_name, email)
select
  u.id,
  coalesce(nullif(trim(u.raw_user_meta_data->>'full_name'), ''), split_part(coalesce(u.email, ''), '@', 1)),
  coalesce(u.email, '')
from auth.users u
on conflict (id) do update
  set email = excluded.email,
      updated_at = now();

insert into public.user_roles (user_id, role)
select u.id, 'viewer'::public.app_role
from auth.users u
on conflict (user_id) do nothing;

-- 10. Promote existing account dancunkiplangat865@gmail.com by looking up auth.users.id
--     Does NOT create a new account. Fails loudly if the account does not exist yet.
do $$
declare
  target_user_id uuid;
begin
  select id into target_user_id
  from auth.users
  where lower(email) = lower('dancunkiplangat865@gmail.com')
  limit 1;

  if target_user_id is null then
    raise exception 'Existing account dancunkiplangat865@gmail.com was not found in auth.users. No account was created and no role was assigned.';
  end if;

  insert into public.user_roles (user_id, role, assigned_by, assigned_at)
  values (target_user_id, 'admin', target_user_id, now())
  on conflict (user_id) do update
    set role = 'admin',
        assigned_at = now();

  -- Sync server-controlled app_metadata.role (never editable by browser clients)
  update auth.users
  set raw_app_meta_data = coalesce(raw_app_meta_data, '{}'::jsonb) || jsonb_build_object('role', 'admin')
  where id = target_user_id;
end $$;

commit;

-- 11. Verification query — confirm user ID, email, full name, role, and app_metadata
select
  u.id as auth_user_id,
  u.email,
  p.full_name,
  ur.role as user_roles_role,
  u.raw_app_meta_data->>'role' as app_metadata_role,
  ur.assigned_at
from auth.users u
left join public.profiles p on p.id = u.id
left join public.user_roles ur on ur.user_id = u.id
where lower(u.email) = lower('dancunkiplangat865@gmail.com');

-- =============================================================================
-- OPTIONAL: Protect existing domain tables (public.ponds, public.water_quality)
-- Review carefully before running — only execute after verifying your desired
-- read/write policies for authenticated farm users vs admins.
--
-- alter table public.ponds enable row level security;
-- create policy "ponds_select_authenticated" on public.ponds for select to authenticated using (true);
-- create policy "ponds_write_admin_only" on public.ponds for all to authenticated using (public.is_admin(auth.uid())) with check (public.is_admin(auth.uid()));
--
-- alter table public.water_quality enable row level security;
-- create policy "water_quality_select_authenticated" on public.water_quality for select to authenticated using (true);
-- create policy "water_quality_write_admin_only" on public.water_quality for all to authenticated using (public.is_admin(auth.uid())) with check (public.is_admin(auth.uid()));
-- =============================================================================

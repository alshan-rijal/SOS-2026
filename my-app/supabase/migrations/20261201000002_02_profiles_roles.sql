-- 02_profiles_roles.sql
-- Purpose: the profiles table, the private profile fields, the roles ('user' /
--          'admin'), public.is_admin(), the sign-up trigger that creates a
--          profile, and the role guard.
-- Run order: 2 (after 01; run alone, then 03).
-- safe to run twice: create table if not exists, add column if not exists,
--                    create or replace, drop trigger/policy if exists.

-- ---------------------------------------------------------------------------
-- profiles — public display data. The app reads full_name, avatar_url, phone,
-- ward and bio with select('*') on public pages, so those stay here.
-- ---------------------------------------------------------------------------
create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  full_name text not null default '',
  avatar_url text,
  phone text not null default '',
  ward text not null default '',
  bio text not null default '',
  preferred_language text not null default 'en',
  role text not null default 'user',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint profiles_role_check check (role in ('user', 'admin')),
  constraint profiles_preferred_language_check check (preferred_language in ('en', 'ne'))
);

-- Tolerate an older profiles table (schema.sql) gaining the columns the app uses.
alter table public.profiles add column if not exists full_name text not null default '';
alter table public.profiles add column if not exists avatar_url text;
alter table public.profiles add column if not exists phone text not null default '';
alter table public.profiles add column if not exists ward text not null default '';
alter table public.profiles add column if not exists bio text not null default '';
alter table public.profiles add column if not exists preferred_language text not null default 'en';
alter table public.profiles add column if not exists role text not null default 'user';
alter table public.profiles add column if not exists created_at timestamptz not null default now();
alter table public.profiles add column if not exists updated_at timestamptz not null default now();

-- ---------------------------------------------------------------------------
-- profile_private — fields the app does not read yet and that must not be
-- world-readable (address, blood_group, date_of_birth). Owner or admin only.
-- Chosen instead of widening public.profiles, which the app reads publicly.
-- ---------------------------------------------------------------------------
create table if not exists public.profile_private (
  user_id uuid primary key references auth.users (id) on delete cascade,
  address text not null default '',
  blood_group text,
  date_of_birth date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint profile_private_blood_group_check check (blood_group is null or blood_group in ('A+','A-','B+','B-','AB+','AB-','O+','O-'))
);

-- ---------------------------------------------------------------------------
-- updated_at trigger (shared)
-- ---------------------------------------------------------------------------
create or replace function public.touch_updated_at()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists profiles_touch_updated_at on public.profiles;
create trigger profiles_touch_updated_at
  before update on public.profiles
  for each row execute function public.touch_updated_at();

drop trigger if exists profile_private_touch_updated_at on public.profile_private;
create trigger profile_private_touch_updated_at
  before update on public.profile_private
  for each row execute function public.touch_updated_at();

-- ---------------------------------------------------------------------------
-- public.is_admin() — security definer so a policy on profiles can read the
-- role without recursing through profiles RLS. Reads auth.uid() only.
-- ---------------------------------------------------------------------------
create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce((select p.role = 'admin' from public.profiles p where p.id = auth.uid()), false);
$$;

revoke all on function public.is_admin() from public;
grant execute on function public.is_admin() to anon, authenticated;

-- ---------------------------------------------------------------------------
-- New sign-up: create the profile from the auth metadata. Never fails sign-up.
-- Google login puts the name in raw_user_meta_data->>'name' / picture.
-- ---------------------------------------------------------------------------
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, full_name, avatar_url)
  values (
    new.id,
    coalesce(new.raw_user_meta_data->>'full_name', new.raw_user_meta_data->>'name', ''),
    coalesce(new.raw_user_meta_data->>'avatar_url', new.raw_user_meta_data->>'picture')
  )
  on conflict (id) do nothing;
  return new;
exception
  when others then
    -- A profile failure must never block the account being created.
    return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------------------------------------------------------------------------
-- Role guard: only an admin may change a role. auth.uid() is null in the SQL
-- Editor / service role, which is how the first admin is promoted.
-- ---------------------------------------------------------------------------
create or replace function public.profiles_guard_role()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.role is distinct from old.role
     and auth.uid() is not null
     and not public.is_admin() then
    raise exception 'Only admins can change a profile role' using errcode = 'P0001';
  end if;
  return new;
end;
$$;

drop trigger if exists profiles_guard_role on public.profiles;
create trigger profiles_guard_role
  before update on public.profiles
  for each row execute function public.profiles_guard_role();

-- ---------------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------------
alter table public.profiles enable row level security;
alter table public.profile_private enable row level security;

drop policy if exists "Profiles are publicly readable" on public.profiles;
create policy "Profiles are publicly readable"
  on public.profiles for select
  to anon, authenticated
  using (true);

drop policy if exists "Users can insert their own profile" on public.profiles;
create policy "Users can insert their own profile"
  on public.profiles for insert
  to authenticated
  with check (auth.uid() = id);

drop policy if exists "Users can update their own profile" on public.profiles;
create policy "Users can update their own profile"
  on public.profiles for update
  to authenticated
  using (auth.uid() = id)
  with check (auth.uid() = id);

drop policy if exists "Private profile readable by owner and admins" on public.profile_private;
create policy "Private profile readable by owner and admins"
  on public.profile_private for select
  to authenticated
  using (user_id = auth.uid() or public.is_admin());

drop policy if exists "Owners insert their private profile" on public.profile_private;
create policy "Owners insert their private profile"
  on public.profile_private for insert
  to authenticated
  with check (user_id = auth.uid());

drop policy if exists "Owners update their private profile" on public.profile_private;
create policy "Owners update their private profile"
  on public.profile_private for update
  to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

-- ---------------------------------------------------------------------------
-- Grants
-- ---------------------------------------------------------------------------
grant select on public.profiles to anon, authenticated;
grant insert, update on public.profiles to authenticated;
grant select, insert, update on public.profile_private to authenticated;

-- ---------------------------------------------------------------------------
-- Backfill: give every existing auth user a profile row.
-- ---------------------------------------------------------------------------
insert into public.profiles (id, full_name, avatar_url)
select
  u.id,
  coalesce(u.raw_user_meta_data->>'full_name', u.raw_user_meta_data->>'name', ''),
  coalesce(u.raw_user_meta_data->>'avatar_url', u.raw_user_meta_data->>'picture')
from auth.users u
on conflict (id) do nothing;

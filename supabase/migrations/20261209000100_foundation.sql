-- =====================================================================
-- The Chhatta Method — Foundation: extensions, enums, identity, tenancy
-- All ids are UUID, all timestamps are timestamptz (UTC).
-- =====================================================================

create extension if not exists vector with schema extensions;
create extension if not exists pg_trgm with schema extensions;

-- ---------- Enums ----------
create type public.platform_role as enum (
  'platform_owner', 'platform_admin', 'mentor_reviewer', 'knowledge_editor'
);
create type public.org_role as enum (
  'org_owner', 'org_admin', 'org_member', 'student', 'read_only'
);
create type public.knowledge_status as enum (
  'draft', 'ai_extracted', 'editorial_review', 'awaiting_mentor_approval',
  'approved', 'published', 'rejected', 'requires_revision',
  'superseded', 'retired', 'withdrawn'
);
create type public.knowledge_visibility as enum (
  'public',        -- may be shown to anyone, including marketing pages
  'members',       -- any signed-in user of the platform
  'restricted',    -- only users with an explicit knowledge_access_grant
  'internal'       -- knowledge staff only, never retrieved for users
);
create type public.principle_kind as enum (
  'universal_principle', 'conditional_rule', 'personal_preference',
  'historical_observation', 'platform_tactic', 'time_sensitive',
  'experimental_hypothesis'
);
create type public.job_status as enum (
  'queued', 'running', 'succeeded', 'failed', 'dead', 'cancelled'
);

-- ---------- Helpers ----------
create or replace function public.touch_updated_at()
returns trigger language plpgsql set search_path = '' as $$
begin
  new.updated_at = now();
  return new;
end $$;

-- ---------- Identity ----------
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email text not null,
  full_name text,
  display_name text,
  avatar_url text,
  timezone text not null default 'Asia/Karachi',
  preferred_language text not null default 'roman_ur'
    check (preferred_language in ('ur', 'roman_ur', 'en')),
  active_organization_id uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger profiles_touch before update on public.profiles
  for each row execute function public.touch_updated_at();

create table public.platform_roles (
  user_id uuid not null references auth.users (id) on delete cascade,
  role public.platform_role not null,
  granted_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  primary key (user_id, role)
);

create table public.organizations (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 120),
  slug text unique,
  is_personal boolean not null default false,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger organizations_touch before update on public.organizations
  for each row execute function public.touch_updated_at();

alter table public.profiles
  add constraint profiles_active_org_fk foreign key (active_organization_id)
  references public.organizations (id) on delete set null;

create table public.organization_members (
  organization_id uuid not null references public.organizations (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  role public.org_role not null default 'org_member',
  created_at timestamptz not null default now(),
  primary key (organization_id, user_id)
);
create index organization_members_user_idx on public.organization_members (user_id);

-- Permission catalogue (documented, enforced in SQL helpers + server code)
create table public.roles (
  key text primary key,
  scope text not null check (scope in ('platform', 'organization')),
  label text not null,
  description text
);
create table public.permissions (
  key text primary key,
  description text not null
);
create table public.role_permissions (
  role_key text not null references public.roles (key) on delete cascade,
  permission_key text not null references public.permissions (key) on delete cascade,
  primary key (role_key, permission_key)
);

create table public.invitations (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  email text not null,
  role public.org_role not null default 'org_member',
  token_hash text not null unique,
  invited_by uuid references auth.users (id) on delete set null,
  accepted_at timestamptz,
  expires_at timestamptz not null default now() + interval '7 days',
  created_at timestamptz not null default now()
);
create index invitations_org_idx on public.invitations (organization_id);

create table public.user_preferences (
  user_id uuid primary key references auth.users (id) on delete cascade,
  mentor_mode text not null default 'auto',
  reduced_motion boolean not null default false,
  sound_effects boolean not null default false,
  sidebar_collapsed boolean not null default false,
  sidebar_hidden_items text[] not null default '{}',
  updated_at timestamptz not null default now()
);

create table public.waitlist_entries (
  id uuid primary key default gen_random_uuid(),
  email text not null unique,
  name text,
  business_stage text,
  note text,
  status text not null default 'pending' check (status in ('pending', 'invited', 'declined')),
  created_at timestamptz not null default now()
);

-- ---------- Authorization helpers (security definer, stable) ----------
create or replace function public.has_platform_role(roles public.platform_role[])
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.platform_roles pr
    where pr.user_id = (select auth.uid()) and pr.role = any (roles)
  );
$$;

create or replace function public.is_platform_staff()
returns boolean language sql stable security definer set search_path = '' as $$
  select public.has_platform_role(array['platform_owner','platform_admin']::public.platform_role[]);
$$;

create or replace function public.is_knowledge_staff()
returns boolean language sql stable security definer set search_path = '' as $$
  select public.has_platform_role(array['platform_owner','platform_admin','mentor_reviewer','knowledge_editor']::public.platform_role[]);
$$;

create or replace function public.is_org_member(org uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.organization_members m
    where m.organization_id = org and m.user_id = (select auth.uid())
  );
$$;

create or replace function public.org_role_of(org uuid)
returns public.org_role language sql stable security definer set search_path = '' as $$
  select m.role from public.organization_members m
  where m.organization_id = org and m.user_id = (select auth.uid());
$$;

create or replace function public.can_write_org(org uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce(public.org_role_of(org) in ('org_owner','org_admin','org_member'), false);
$$;

create or replace function public.can_admin_org(org uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce(public.org_role_of(org) in ('org_owner','org_admin'), false);
$$;

-- ---------- New user bootstrap: profile + personal workspace ----------
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  org_id uuid;
  nice_name text;
begin
  nice_name := coalesce(nullif(new.raw_user_meta_data ->> 'full_name', ''), split_part(new.email, '@', 1));
  insert into public.organizations (name, is_personal, created_by)
    values (nice_name || '''s workspace', true, new.id)
    returning id into org_id;
  insert into public.profiles (id, email, full_name, display_name, active_organization_id)
    values (new.id, new.email, nullif(new.raw_user_meta_data ->> 'full_name', ''), nice_name, org_id);
  insert into public.organization_members (organization_id, user_id, role)
    values (org_id, new.id, 'org_owner');
  insert into public.user_preferences (user_id) values (new.id);
  return new;
end $$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------- RLS ----------
alter table public.profiles enable row level security;
alter table public.platform_roles enable row level security;
alter table public.organizations enable row level security;
alter table public.organization_members enable row level security;
alter table public.roles enable row level security;
alter table public.permissions enable row level security;
alter table public.role_permissions enable row level security;
alter table public.invitations enable row level security;
alter table public.user_preferences enable row level security;
alter table public.waitlist_entries enable row level security;

create policy profiles_self_read on public.profiles for select to authenticated
  using (id = (select auth.uid()) or public.is_platform_staff()
    or exists (select 1 from public.organization_members a
               join public.organization_members b on a.organization_id = b.organization_id
               where a.user_id = (select auth.uid()) and b.user_id = profiles.id));
create policy profiles_self_update on public.profiles for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

create policy platform_roles_read on public.platform_roles for select to authenticated
  using (user_id = (select auth.uid()) or public.is_platform_staff());
-- writes only via service role / grant_platform_role() below

create policy orgs_member_read on public.organizations for select to authenticated
  using (public.is_org_member(id));
create policy orgs_insert on public.organizations for insert to authenticated
  with check (created_by = (select auth.uid()));
create policy orgs_admin_update on public.organizations for update to authenticated
  using (public.can_admin_org(id)) with check (public.can_admin_org(id));

create policy members_read on public.organization_members for select to authenticated
  using (public.is_org_member(organization_id));
create policy members_admin_write on public.organization_members for all to authenticated
  using (public.can_admin_org(organization_id)) with check (public.can_admin_org(organization_id));

create policy roles_read on public.roles for select to authenticated using (true);
create policy permissions_read on public.permissions for select to authenticated using (true);
create policy role_permissions_read on public.role_permissions for select to authenticated using (true);

create policy invitations_admin on public.invitations for all to authenticated
  using (public.can_admin_org(organization_id)) with check (public.can_admin_org(organization_id));

create policy prefs_self on public.user_preferences for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

create policy waitlist_insert on public.waitlist_entries for insert to anon, authenticated with check (true);
create policy waitlist_staff_read on public.waitlist_entries for select to authenticated using (public.is_platform_staff());
create policy waitlist_staff_update on public.waitlist_entries for update to authenticated using (public.is_platform_staff());

-- When an organization is created by a user directly, make them its owner.
create or replace function public.handle_new_org()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.created_by is not null and not new.is_personal then
    insert into public.organization_members (organization_id, user_id, role)
      values (new.id, new.created_by, 'org_owner') on conflict do nothing;
  end if;
  return new;
end $$;
create trigger on_org_created after insert on public.organizations
  for each row execute function public.handle_new_org();

-- M0 Foundation: profiles, worlds, members, invites.
--
-- Rules (docs/03-data-model.md, CLAUDE.md rule 1):
--   * Clients never write. Every write goes through the game server, which
--     connects with the secret key (role service_role, bypasses RLS).
--   * A signed-in client (guests included: they have the authenticated role
--     with is_anonymous = true) can read only its own profile, and the public
--     metadata and member list of worlds it belongs to.
--   * The anon role (no session) can read nothing.

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text not null check (char_length(display_name) between 2 and 16),
  created_at timestamptz not null default now()
);

create table public.worlds (
  id uuid primary key default gen_random_uuid(),
  owner uuid not null references public.profiles (id),
  name text not null check (char_length(name) between 1 and 32),
  seed bigint not null,
  settings jsonb not null default '{}'::jsonb,
  -- Saved WorldState. Never readable by clients.
  state jsonb,
  save_version int not null default 1,
  last_active_at timestamptz,
  created_at timestamptz not null default now()
);

create table public.world_members (
  world_id uuid not null references public.worlds (id) on delete cascade,
  profile_id uuid not null references public.profiles (id) on delete cascade,
  role text not null check (role in ('owner', 'member', 'guest')),
  joined_at timestamptz not null default now(),
  primary key (world_id, profile_id)
);
create index world_members_profile_idx on public.world_members (profile_id);

create table public.world_invites (
  code text primary key check (code ~ '^[A-Z2-9]{6,12}$'),
  world_id uuid not null references public.worlds (id) on delete cascade,
  created_by uuid not null references public.profiles (id) on delete cascade,
  expires_at timestamptz not null,
  uses_left int not null check (uses_left >= 0),
  created_at timestamptz not null default now()
);
create index world_invites_world_idx on public.world_invites (world_id);

-- ---------------------------------------------------------------------------
-- A profile for every new account, guests included
-- ---------------------------------------------------------------------------

create function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  -- A friendly placeholder. The player picks a real name on first launch.
  insert into public.profiles (id, display_name)
  values (new.id, 'Sprout ' || lpad(floor(random() * 10000)::int::text, 4, '0'));
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------------------------------------------------------------------------
-- Privileges: start from nothing, then grant the few reads clients need
-- ---------------------------------------------------------------------------

revoke all on public.profiles, public.worlds, public.world_members, public.world_invites
  from anon, authenticated;

grant select on public.profiles to authenticated;
-- World metadata only: no "state", no "seed".
grant select (id, owner, name, settings, last_active_at, created_at)
  on public.worlds to authenticated;
grant select on public.world_members to authenticated;
-- world_invites: no client access at all.

grant all on public.profiles, public.worlds, public.world_members, public.world_invites
  to service_role;

-- ---------------------------------------------------------------------------
-- Row Level Security
-- ---------------------------------------------------------------------------

alter table public.profiles enable row level security;
alter table public.worlds enable row level security;
alter table public.world_members enable row level security;
alter table public.world_invites enable row level security;

-- Membership check that policies can call without recursing into
-- world_members' own policy.
create function public.is_world_member(p_world_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.world_members m
    where m.world_id = p_world_id
      and m.profile_id = (select auth.uid())
  );
$$;
revoke all on function public.is_world_member(uuid) from public, anon;
grant execute on function public.is_world_member(uuid) to authenticated, service_role;

create policy "read own profile"
  on public.profiles for select to authenticated
  using (id = (select auth.uid()));

create policy "read worlds you belong to"
  on public.worlds for select to authenticated
  using (public.is_world_member(id));

create policy "read members of worlds you belong to"
  on public.world_members for select to authenticated
  using (public.is_world_member(world_id));

-- No insert, update or delete policies anywhere, and no policies at all on
-- world_invites: with RLS on, that means clients cannot do those things.

-- ---------------------------------------------------------------------------
-- Server-only operations that must be atomic
-- ---------------------------------------------------------------------------

-- Creates a world and makes its creator the owner, in one step.
create function public.create_world(p_owner uuid, p_name text, p_seed bigint)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_world_id uuid;
begin
  insert into public.worlds (owner, name, seed)
  values (p_owner, p_name, p_seed)
  returning id into v_world_id;

  insert into public.world_members (world_id, profile_id, role)
  values (v_world_id, p_owner, 'owner');

  return v_world_id;
end;
$$;

-- Uses an invite code. Returns the outcome and the world it was for.
-- status: ok | already_member | invalid | expired | full
-- The member limit is passed in so the number lives in one place (balance.ts).
create function public.redeem_invite(p_code text, p_profile uuid, p_max_members int)
returns table (status text, world_id uuid)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_invite public.world_invites%rowtype;
  v_count int;
begin
  select * into v_invite
  from public.world_invites i
  where i.code = p_code
  for update;

  if not found then
    return query select 'invalid'::text, null::uuid;
    return;
  end if;

  if exists (
    select 1 from public.world_members m
    where m.world_id = v_invite.world_id and m.profile_id = p_profile
  ) then
    return query select 'already_member'::text, v_invite.world_id;
    return;
  end if;

  if v_invite.expires_at <= now() or v_invite.uses_left <= 0 then
    return query select 'expired'::text, v_invite.world_id;
    return;
  end if;

  -- Lock the world so two people redeeming different codes at the same moment
  -- cannot both take the last place.
  perform 1 from public.worlds w where w.id = v_invite.world_id for update;

  select count(*) into v_count
  from public.world_members m
  where m.world_id = v_invite.world_id;

  if v_count >= p_max_members then
    return query select 'full'::text, v_invite.world_id;
    return;
  end if;

  insert into public.world_members (world_id, profile_id, role)
  values (v_invite.world_id, p_profile, 'member');

  update public.world_invites i
  set uses_left = i.uses_left - 1
  where i.code = p_code;

  return query select 'ok'::text, v_invite.world_id;
end;
$$;

revoke all on function public.create_world(uuid, text, bigint) from public, anon, authenticated;
revoke all on function public.redeem_invite(text, uuid, int) from public, anon, authenticated;
revoke all on function public.handle_new_user() from public, anon, authenticated;
grant execute on function public.create_world(uuid, text, bigint) to service_role;
grant execute on function public.redeem_invite(text, uuid, int) to service_role;

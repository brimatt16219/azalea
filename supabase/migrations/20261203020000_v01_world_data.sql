-- v0.1 First Tree: where a world's blocks, tile entities, characters and chat live
-- (docs/20-milestone-v0.1-spec.md, section 9).
--
-- Rules, as in M0:
--   * Only the game server reads and writes these tables. Clients get nothing:
--     no privileges and, with Row Level Security on, no policies.
--   * A save is one function call, so it is one transaction: everything in it
--     is written, or nothing is (D-046).

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------

-- One row per chunk that holds at least one block, in the sim's chunk format.
create table public.chunks (
  world_id uuid not null references public.worlds (id) on delete cascade,
  zone_id text not null,
  cx int not null,
  cy int not null,
  data bytea not null,
  updated_at timestamptz not null default now(),
  primary key (world_id, zone_id, cx, cy)
);

-- One row per chunk that holds at least one tile entity: a JSON list of them.
create table public.tile_entities (
  world_id uuid not null references public.worlds (id) on delete cascade,
  zone_id text not null,
  cx int not null,
  cy int not null,
  data jsonb not null,
  primary key (world_id, zone_id, cx, cy)
);

-- One character per profile and world.
create table public.characters (
  world_id uuid not null references public.worlds (id) on delete cascade,
  profile_id uuid not null references public.profiles (id) on delete cascade,
  data jsonb not null,
  updated_at timestamptz not null default now(),
  primary key (world_id, profile_id)
);

create table public.chat_log (
  id bigint generated always as identity primary key,
  world_id uuid not null references public.worlds (id) on delete cascade,
  ts timestamptz not null default now(),
  profile_id uuid not null references public.profiles (id) on delete cascade,
  name text not null,
  body text not null check (char_length(body) between 1 and 200)
);
create index chat_log_world_idx on public.chat_log (world_id, id);

-- ---------------------------------------------------------------------------
-- Privileges and Row Level Security: the server only
-- ---------------------------------------------------------------------------

revoke all on public.chunks, public.tile_entities, public.characters, public.chat_log
  from anon, authenticated;
grant all on public.chunks, public.tile_entities, public.characters, public.chat_log
  to service_role;

alter table public.chunks enable row level security;
alter table public.tile_entities enable row level security;
alter table public.characters enable row level security;
alter table public.chat_log enable row level security;
-- No policies on purpose.

-- ---------------------------------------------------------------------------
-- Saving and loading a world
-- ---------------------------------------------------------------------------

-- Writes everything that changed since the last save.
--   p_chunks:         [{ zone_id, cx, cy, data }]      data is the chunk bytes in base64
--   p_removed_chunks: [{ zone_id, cx, cy }]            chunks that hold no block any more
--   p_tile_entities:  [{ zone_id, cx, cy, entities }]  every tile entity now in that chunk
--   p_characters:     [{ profile_id, data }]
create function public.save_world(
  p_world_id uuid,
  p_state jsonb,
  p_save_version int,
  p_chunks jsonb,
  p_removed_chunks jsonb,
  p_tile_entities jsonb,
  p_characters jsonb
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.worlds w
  set state = p_state,
      save_version = p_save_version,
      last_active_at = now()
  where w.id = p_world_id;
  if not found then
    raise exception 'save_world: no world %', p_world_id;
  end if;

  insert into public.chunks (world_id, zone_id, cx, cy, data, updated_at)
  select p_world_id, c.zone_id, c.cx, c.cy, decode(c.data, 'base64'), now()
  from jsonb_to_recordset(p_chunks) as c(zone_id text, cx int, cy int, data text)
  on conflict (world_id, zone_id, cx, cy)
  do update set data = excluded.data, updated_at = excluded.updated_at;

  delete from public.chunks k
  using jsonb_to_recordset(p_removed_chunks) as r(zone_id text, cx int, cy int)
  where k.world_id = p_world_id
    and k.zone_id = r.zone_id
    and k.cx = r.cx
    and k.cy = r.cy;

  -- A chunk whose list is empty has no tile entities left: its row goes.
  delete from public.tile_entities t
  using jsonb_to_recordset(p_tile_entities) as e(zone_id text, cx int, cy int, entities jsonb)
  where t.world_id = p_world_id
    and t.zone_id = e.zone_id
    and t.cx = e.cx
    and t.cy = e.cy
    and jsonb_array_length(e.entities) = 0;

  insert into public.tile_entities (world_id, zone_id, cx, cy, data)
  select p_world_id, e.zone_id, e.cx, e.cy, e.entities
  from jsonb_to_recordset(p_tile_entities) as e(zone_id text, cx int, cy int, entities jsonb)
  where jsonb_array_length(e.entities) > 0
  on conflict (world_id, zone_id, cx, cy)
  do update set data = excluded.data;

  -- A character whose account is gone is skipped, so it can never block a save.
  insert into public.characters (world_id, profile_id, data, updated_at)
  select p_world_id, c.profile_id, c.data, now()
  from jsonb_to_recordset(p_characters) as c(profile_id uuid, data jsonb)
  where exists (select 1 from public.profiles p where p.id = c.profile_id)
  on conflict (world_id, profile_id)
  do update set data = excluded.data, updated_at = excluded.updated_at;
end;
$$;

-- A whole world in one read, so the pieces always belong together. Null if
-- there is no such world. Chunk bytes come back in base64.
create function public.load_world(p_world_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'state', w.state,
    'save_version', w.save_version,
    'chunks', coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'zone_id', k.zone_id,
          'cx', k.cx,
          'cy', k.cy,
          'data', translate(encode(k.data, 'base64'), E'\n', '')
        )
        order by k.zone_id, k.cy, k.cx
      )
      from public.chunks k
      where k.world_id = w.id
    ), '[]'::jsonb),
    'tile_entities', coalesce((
      select jsonb_agg(
        jsonb_build_object('zone_id', t.zone_id, 'cx', t.cx, 'cy', t.cy, 'entities', t.data)
        order by t.zone_id, t.cy, t.cx
      )
      from public.tile_entities t
      where t.world_id = w.id
    ), '[]'::jsonb)
  )
  from public.worlds w
  where w.id = p_world_id;
$$;

-- ---------------------------------------------------------------------------
-- Chat
-- ---------------------------------------------------------------------------

-- Adds a line and keeps only the world's newest lines. The number to keep is
-- passed in so it lives in one place (balance.ts).
create function public.append_chat(
  p_world_id uuid,
  p_profile_id uuid,
  p_name text,
  p_body text,
  p_keep int default 200
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.chat_log (world_id, profile_id, name, body)
  values (p_world_id, p_profile_id, p_name, p_body);

  delete from public.chat_log c
  where c.world_id = p_world_id
    and c.id not in (
      select k.id
      from public.chat_log k
      where k.world_id = p_world_id
      order by k.id desc
      limit greatest(p_keep, 1)
    );
end;
$$;

revoke all on function public.save_world(uuid, jsonb, int, jsonb, jsonb, jsonb, jsonb)
  from public, anon, authenticated;
revoke all on function public.load_world(uuid) from public, anon, authenticated;
revoke all on function public.append_chat(uuid, uuid, text, text, int)
  from public, anon, authenticated;
grant execute on function public.save_world(uuid, jsonb, int, jsonb, jsonb, jsonb, jsonb)
  to service_role;
grant execute on function public.load_world(uuid) to service_role;
grant execute on function public.append_chat(uuid, uuid, text, text, int) to service_role;

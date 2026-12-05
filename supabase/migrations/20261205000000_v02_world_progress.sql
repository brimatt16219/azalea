-- v0.2 Sprout: how far a world has come, for the world list
-- (docs/23-milestone-v0.2-spec.md, section 9).
--
--   * worlds.blooms: petals open on the Azalea, 0 to 5.
--   * worlds.day: the world's calendar day, from 1.
--
-- Both are copies of what is inside the saved state, so the world list can
-- show them without reading the state (which clients never see). save_world
-- writes them from the state it is given, in the same transaction (D-046).
-- Clients may read them for worlds they belong to, and write nothing, as
-- with every other column of worlds (acceptance test 85).

alter table public.worlds
  add column blooms smallint not null default 0 check (blooms between 0 and 5),
  add column day int not null default 1 check (day >= 1);

-- Worlds saved before this: take what their state already says.
update public.worlds w
set blooms = coalesce((w.state ->> 'blooms')::smallint, 0),
    day = coalesce((w.state -> 'time' ->> 'day')::int, 1)
where w.state is not null;

grant select (blooms, day) on public.worlds to authenticated;

-- As before, and now also copies the petals and the day out of the state. A
-- state that does not carry them (a v0.1 save) leaves them as they were.
create or replace function public.save_world(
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
      blooms = coalesce((p_state ->> 'blooms')::smallint, w.blooms),
      day = coalesce((p_state -> 'time' ->> 'day')::int, w.day),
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

-- create or replace keeps the grants, but say them again so this file stands alone.
revoke all on function public.save_world(uuid, jsonb, int, jsonb, jsonb, jsonb, jsonb)
  from public, anon, authenticated;
grant execute on function public.save_world(uuid, jsonb, int, jsonb, jsonb, jsonb, jsonb)
  to service_role;

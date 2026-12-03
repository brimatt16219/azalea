-- Database tests for v0.1 world data (acceptance test 34): saving and loading
-- a world, the chat log, and that clients can touch none of it.
-- Run with `supabase test db`.
begin;

create extension if not exists pgtap with schema extensions;
select no_plan();

insert into auth.users (id, instance_id, aud, role, email, is_anonymous) values
  ('00000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'ada@example.test', false),
  ('00000000-0000-0000-0000-00000000000b', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'ben@example.test', false);

create function pg_temp.sign_in(p_user uuid)
returns void language plpgsql as $$
begin
  perform set_config(
    'request.jwt.claims',
    json_build_object('sub', p_user, 'role', 'authenticated', 'is_anonymous', false)::text,
    true
  );
  set local role authenticated;
end;
$$;

create temp table t on commit drop as
  select public.create_world('00000000-0000-0000-0000-00000000000a', 'Petal Rock', 42) as world_id;
grant select on t to authenticated, anon;

-- ---------------------------------------------------------------------------
-- Loading
-- ---------------------------------------------------------------------------

select is(
  public.load_world('00000000-0000-0000-0000-0000000000ff'),
  null,
  'a world that does not exist loads as nothing'
);
select is(
  (select public.load_world(world_id) from t),
  '{"state": null, "save_version": 1, "chunks": [], "tile_entities": []}'::jsonb,
  'a world that was never saved loads with no state and no pieces'
);

-- ---------------------------------------------------------------------------
-- A first save, in the shapes the server sends
-- ---------------------------------------------------------------------------

select lives_ok(
  $$select public.save_world(
    (select world_id from t),
    '{"saveVersion": 2, "seed": 42, "rngState": 7, "time": {"tick": 100}, "zones": {}, "pity": {}}',
    2,
    '[{"zone_id": "home", "cx": 0, "cy": 0, "data": "AQIDBA=="},
      {"zone_id": "home", "cx": 1, "cy": 0, "data": "BQY="}]',
    '[]',
    '[{"zone_id": "home", "cx": 0, "cy": 0, "entities": [{"def": "te.azalea_bud", "x": 2, "y": 3, "z": 9, "state": {}}]},
      {"zone_id": "home", "cx": 1, "cy": 0, "entities": []}]',
    '[{"profile_id": "00000000-0000-0000-0000-00000000000a", "data": {"name": "Ada", "selected": 0}},
      {"profile_id": "00000000-0000-0000-0000-0000000000ee", "data": {"name": "Nobody"}}]'
  )$$,
  'a save in the server''s shapes works'
);

select is(
  (select (state -> 'time' ->> 'tick')::int from public.worlds w, t where w.id = t.world_id),
  100,
  'the world state is written'
);
select is(
  (select save_version from public.worlds w, t where w.id = t.world_id),
  2,
  'the save version is written'
);
select isnt(
  (select last_active_at from public.worlds w, t where w.id = t.world_id),
  null,
  'saving marks the world as active'
);
select is(
  (select data from public.chunks k, t where k.world_id = t.world_id and k.cx = 0),
  '\x01020304'::bytea,
  'chunk bytes are stored as bytes'
);
select is(
  (select count(*)::int from public.tile_entities e, t where e.world_id = t.world_id),
  1,
  'a chunk with no tile entities gets no row'
);
select is(
  (select array_agg(profile_id::text) from public.characters c, t where c.world_id = t.world_id),
  array['00000000-0000-0000-0000-00000000000a'],
  'characters are written, and one whose account is gone is skipped'
);

select is(
  (select public.load_world(world_id) from t),
  '{
    "state": {"saveVersion": 2, "seed": 42, "rngState": 7, "time": {"tick": 100}, "zones": {}, "pity": {}},
    "save_version": 2,
    "chunks": [
      {"zone_id": "home", "cx": 0, "cy": 0, "data": "AQIDBA=="},
      {"zone_id": "home", "cx": 1, "cy": 0, "data": "BQY="}
    ],
    "tile_entities": [
      {"zone_id": "home", "cx": 0, "cy": 0, "entities": [{"def": "te.azalea_bud", "x": 2, "y": 3, "z": 9, "state": {}}]}
    ]
  }'::jsonb,
  'loading gives back exactly what was saved'
);

-- A long chunk comes back as one unbroken base64 string.
select lives_ok(
  format(
    $$select public.save_world(%L, '{"saveVersion": 2}', 2, %L, '[]', '[]', '[]')$$,
    (select world_id from t),
    jsonb_build_array(jsonb_build_object(
      'zone_id', 'home', 'cx', 2, 'cy', 2,
      'data', translate(encode(decode(repeat('ab', 500), 'hex'), 'base64'), E'\n', '')
    ))
  ),
  'a larger chunk saves'
);
select is(
  (select position(E'\n' in (c ->> 'data'))
    from t, jsonb_array_elements(public.load_world(t.world_id) -> 'chunks') c
    where (c ->> 'cx')::int = 2),
  0,
  'chunk bytes load without line breaks'
);
select is(
  (select length(data) from public.chunks k, t where k.world_id = t.world_id and k.cx = 2),
  500,
  'and with every byte'
);

-- ---------------------------------------------------------------------------
-- A later save changes only what it names
-- ---------------------------------------------------------------------------

select lives_ok(
  $$select public.save_world(
    (select world_id from t),
    '{"saveVersion": 2, "seed": 42, "rngState": 8, "time": {"tick": 200}, "zones": {}, "pity": {}}',
    2,
    '[{"zone_id": "home", "cx": 0, "cy": 0, "data": "CQk="}]',
    '[{"zone_id": "home", "cx": 1, "cy": 0}]',
    '[{"zone_id": "home", "cx": 0, "cy": 0, "entities": []}]',
    '[{"profile_id": "00000000-0000-0000-0000-00000000000a", "data": {"name": "Ada", "selected": 3}}]'
  )$$,
  'a second save works'
);
select is(
  (select data from public.chunks k, t where k.world_id = t.world_id and k.cx = 0),
  '\x0909'::bytea,
  'a changed chunk is replaced'
);
select is(
  (select array_agg(cx order by cx) from public.chunks k, t where k.world_id = t.world_id),
  array[0, 2],
  'a removed chunk is gone and an unnamed one is untouched'
);
select is(
  (select count(*)::int from public.tile_entities e, t where e.world_id = t.world_id),
  0,
  'a chunk whose tile entities are all gone loses its row'
);
select is(
  (select (data ->> 'selected')::int from public.characters c, t where c.world_id = t.world_id),
  3,
  'a character is replaced, not doubled'
);

-- ---------------------------------------------------------------------------
-- All or nothing
-- ---------------------------------------------------------------------------

select throws_ok(
  $$select public.save_world(
    (select world_id from t),
    '{"saveVersion": 2, "time": {"tick": 999}}',
    2,
    '[{"zone_id": "home", "cx": 5, "cy": 5, "data": "AQ=="}, {"zone_id": "home", "cx": 6, "cy": 5}]',
    '[{"zone_id": "home", "cx": 0, "cy": 0}]',
    '[]',
    '[]'
  )$$,
  '23502',
  null,
  'a save with a broken chunk fails'
);
select is(
  (select (state -> 'time' ->> 'tick')::int from public.worlds w, t where w.id = t.world_id),
  200,
  'and leaves the world state as it was'
);
select is(
  (select array_agg(cx order by cx) from public.chunks k, t where k.world_id = t.world_id),
  array[0, 2],
  'and every chunk as it was'
);
select throws_ok(
  $$select public.save_world('00000000-0000-0000-0000-0000000000ff', '{}', 2, '[]', '[]', '[]', '[]')$$,
  'P0001',
  null,
  'saving a world that does not exist fails loudly'
);

-- ---------------------------------------------------------------------------
-- Chat
-- ---------------------------------------------------------------------------

select lives_ok(
  $$select public.append_chat((select world_id from t), '00000000-0000-0000-0000-00000000000a', 'Ada', 'line ' || n)
    from generate_series(1, 205) n$$,
  'chat lines are added'
);
select is(
  (select count(*)::int from public.chat_log c, t where c.world_id = t.world_id),
  200,
  'a world keeps its newest 200 lines'
);
select is(
  (select body from public.chat_log c, t where c.world_id = t.world_id order by id limit 1),
  'line 6',
  'the oldest lines are the ones dropped'
);
select lives_ok(
  $$select public.append_chat((select world_id from t), '00000000-0000-0000-0000-00000000000b', 'Ben', 'hi', 3)$$,
  'the number of lines to keep can be passed in'
);
select is(
  (select array_agg(body order by id) from public.chat_log c, t where c.world_id = t.world_id),
  array['line 204', 'line 205', 'hi'],
  'and is honored'
);
select throws_ok(
  $$select public.append_chat((select world_id from t), '00000000-0000-0000-0000-00000000000a', 'Ada', '')$$,
  '23514',
  null,
  'an empty line is refused'
);
select throws_ok(
  $$select public.append_chat((select world_id from t), '00000000-0000-0000-0000-00000000000a', 'Ada', repeat('x', 201))$$,
  '23514',
  null,
  'a line over 200 characters is refused'
);

-- ---------------------------------------------------------------------------
-- Ada, the world's owner, signed in as a client: none of it is hers to touch
-- ---------------------------------------------------------------------------

select pg_temp.sign_in('00000000-0000-0000-0000-00000000000a');

select throws_ok('select * from public.chunks', '42501', null, 'clients cannot read chunks');
select throws_ok('select * from public.tile_entities', '42501', null, 'clients cannot read tile entities');
select throws_ok('select * from public.characters', '42501', null, 'clients cannot read characters');
select throws_ok('select * from public.chat_log', '42501', null, 'clients cannot read the chat log');

select throws_ok(
  $$insert into public.chunks (world_id, zone_id, cx, cy, data) select world_id, 'home', 9, 9, '\x01' from t$$,
  '42501', null, 'clients cannot write chunks'
);
select throws_ok(
  $$insert into public.tile_entities (world_id, zone_id, cx, cy, data) select world_id, 'home', 9, 9, '[]' from t$$,
  '42501', null, 'clients cannot write tile entities'
);
select throws_ok(
  $$update public.characters set data = '{"inventory": "everything"}'$$,
  '42501', null, 'clients cannot change characters'
);
select throws_ok(
  $$insert into public.chat_log (world_id, profile_id, name, body)
    select world_id, '00000000-0000-0000-0000-00000000000a', 'Ada', 'sneaky' from t$$,
  '42501', null, 'clients cannot write the chat log'
);
select throws_ok('delete from public.chunks', '42501', null, 'clients cannot delete chunks');
select throws_ok(
  $$select public.save_world((select world_id from t), '{}', 2, '[]', '[]', '[]', '[]')$$,
  '42501', null, 'clients cannot call save_world'
);
select throws_ok(
  $$select public.load_world((select world_id from t))$$,
  '42501', null, 'clients cannot call load_world'
);
select throws_ok(
  $$select public.append_chat((select world_id from t), '00000000-0000-0000-0000-00000000000a', 'Ada', 'hi')$$,
  '42501', null, 'clients cannot call append_chat'
);

reset role;

set local role anon;
select throws_ok('select * from public.chunks', '42501', null, 'signed-out visitors cannot read chunks');
select throws_ok('select * from public.chat_log', '42501', null, 'signed-out visitors cannot read the chat log');
reset role;

-- ---------------------------------------------------------------------------
-- Deleting a world takes its pieces with it
-- ---------------------------------------------------------------------------

delete from public.worlds where id = (select world_id from t);
select is(
  (select count(*)::int from public.chunks) + (select count(*)::int from public.characters)
    + (select count(*)::int from public.chat_log),
  0,
  'deleting a world removes its chunks, characters and chat'
);

select * from finish();
rollback;

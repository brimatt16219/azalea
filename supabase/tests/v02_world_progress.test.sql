-- Database tests for v0.2 world progress (acceptance test 85): save_world
-- copies the petals and the day out of the state, members can read them, and
-- no client can write them. Run with `supabase test db`.
begin;

create extension if not exists pgtap with schema extensions;
select no_plan();

insert into auth.users (id, instance_id, aud, role, email, is_anonymous) values
  ('00000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'ada@example.test', false),
  ('00000000-0000-0000-0000-00000000000c', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'cy@example.test', true);

create function pg_temp.sign_in(p_user uuid, p_anonymous boolean default false)
returns void language plpgsql as $$
begin
  perform set_config(
    'request.jwt.claims',
    json_build_object('sub', p_user, 'role', 'authenticated', 'is_anonymous', p_anonymous)::text,
    true
  );
  set local role authenticated;
end;
$$;

create temp table t on commit drop as
  select public.create_world('00000000-0000-0000-0000-00000000000a', 'Petal Rock', 42) as world_id;
grant select on t to authenticated, anon;

-- Saves a world state with nothing else in it.
create function pg_temp.save(p_state jsonb)
returns void language sql as $$
  select public.save_world((select world_id from t), p_state, 3, '[]', '[]', '[]', '[]');
$$;

-- ---------------------------------------------------------------------------
-- What save_world writes
-- ---------------------------------------------------------------------------

select is(
  (select array[blooms, day] from public.worlds where id = (select world_id from t)),
  array[0, 1],
  'a new world has no petals open and is on day 1'
);

select pg_temp.save('{"saveVersion": 3, "blooms": 2, "time": {"tick": 9, "day": 31, "tickOfDay": 0}}');
select is(
  (select array[blooms, day] from public.worlds where id = (select world_id from t)),
  array[2, 31],
  'a save copies the petals and the day out of the state'
);

select pg_temp.save('{"saveVersion": 2, "time": {"tick": 12}}');
select is(
  (select array[blooms, day] from public.worlds where id = (select world_id from t)),
  array[2, 31],
  'a state without them (a v0.1 save) leaves them as they were'
);

select throws_ok(
  $$select pg_temp.save('{"saveVersion": 3, "blooms": 6, "time": {"day": 1}}')$$,
  '23514', null, 'there are only five petals'
);
select throws_ok(
  $$select pg_temp.save('{"saveVersion": 3, "blooms": 0, "time": {"day": 0}}')$$,
  '23514', null, 'days count from 1'
);

-- ---------------------------------------------------------------------------
-- Ada, the owner: can read them, cannot write them
-- ---------------------------------------------------------------------------

select pg_temp.sign_in('00000000-0000-0000-0000-00000000000a');

select is(
  (select array[blooms, day] from public.worlds),
  array[2, 31],
  'a member can read the petals and the day of their world'
);
select throws_ok(
  'update public.worlds set blooms = 5',
  '42501', null, 'clients cannot write worlds.blooms'
);
select throws_ok(
  'update public.worlds set day = 999',
  '42501', null, 'clients cannot write worlds.day'
);
select throws_ok(
  $$select public.save_world((select world_id from t), '{"blooms": 5}', 3, '[]', '[]', '[]', '[]')$$,
  '42501', null, 'clients cannot call save_world'
);

reset role;

-- ---------------------------------------------------------------------------
-- Cy, a guest in no world: sees no world at all
-- ---------------------------------------------------------------------------

select pg_temp.sign_in('00000000-0000-0000-0000-00000000000c', true);
select is((select count(*)::int from public.worlds), 0, 'someone outside a world cannot see its progress');
reset role;

select is(
  (select array[blooms, day] from public.worlds where id = (select world_id from t)),
  array[2, 31],
  'nothing a client tried changed them'
);

select * from finish();
rollback;

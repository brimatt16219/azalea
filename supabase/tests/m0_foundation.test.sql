-- Database tests for the M0 schema: profile trigger, server-only functions,
-- and what each kind of client can and cannot see. Run with `supabase test db`.
begin;

create extension if not exists pgtap with schema extensions;
select no_plan();

-- Three accounts: Ada (will own a world), Ben (will join), Cy (a guest who never joins).
insert into auth.users (id, instance_id, aud, role, email, is_anonymous) values
  ('00000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'ada@example.test', false),
  ('00000000-0000-0000-0000-00000000000b', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'ben@example.test', false),
  ('00000000-0000-0000-0000-00000000000c', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', null, true);

-- Become a signed-in client. Guests use the same role, with is_anonymous in the token.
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

-- ---------------------------------------------------------------------------
-- Profile trigger
-- ---------------------------------------------------------------------------

select is(
  (select count(*)::int from public.profiles),
  3,
  'every new account gets a profile, guests included'
);
select matches(
  (select display_name from public.profiles where id = '00000000-0000-0000-0000-00000000000c'),
  '^Sprout [0-9]{4}$',
  'the placeholder name is friendly and fits the name rules'
);

-- ---------------------------------------------------------------------------
-- Server-only functions (running as the database owner, like the server does)
-- ---------------------------------------------------------------------------

create temp table t on commit drop as
  select public.create_world('00000000-0000-0000-0000-00000000000a', 'Petal Rock', 42) as world_id;
grant select on t to authenticated, anon;

select is(
  (select role from public.world_members m, t
    where m.world_id = t.world_id and m.profile_id = '00000000-0000-0000-0000-00000000000a'),
  'owner',
  'creating a world makes its creator the owner'
);

insert into public.world_invites (code, world_id, created_by, expires_at, uses_left)
  select 'GOODCODE', world_id, '00000000-0000-0000-0000-00000000000a', now() + interval '1 day', 2 from t;
insert into public.world_invites (code, world_id, created_by, expires_at, uses_left)
  select 'OLDCODE2', world_id, '00000000-0000-0000-0000-00000000000a', now() - interval '1 minute', 5 from t;
insert into public.world_invites (code, world_id, created_by, expires_at, uses_left)
  select 'USEDUP22', world_id, '00000000-0000-0000-0000-00000000000a', now() + interval '1 day', 0 from t;

select throws_ok(
  $$insert into public.world_invites (code, world_id, created_by, expires_at, uses_left)
    select 'lowercase', world_id, '00000000-0000-0000-0000-00000000000a', now(), 1 from t$$,
  '23514',
  null,
  'invite codes must be uppercase letters and digits'
);

select is(
  (select status from public.redeem_invite('NOSUCHCODE', '00000000-0000-0000-0000-00000000000b', 8)),
  'invalid',
  'an unknown code is invalid'
);
select is(
  (select status from public.redeem_invite('OLDCODE2', '00000000-0000-0000-0000-00000000000b', 8)),
  'expired',
  'a code past its date is expired'
);
select is(
  (select status from public.redeem_invite('USEDUP22', '00000000-0000-0000-0000-00000000000b', 8)),
  'expired',
  'a code with no uses left is expired'
);
select is(
  (select status from public.redeem_invite('GOODCODE', '00000000-0000-0000-0000-00000000000b', 1)),
  'full',
  'a full world refuses a new member'
);
select is(
  (select count(*)::int from public.world_members m, t where m.world_id = t.world_id),
  1,
  'none of the refused attempts added a member'
);
select is(
  (select uses_left from public.world_invites where code = 'GOODCODE'),
  2,
  'none of the refused attempts used up the invite'
);

select is(
  (select status from public.redeem_invite('GOODCODE', '00000000-0000-0000-0000-00000000000b', 8)),
  'ok',
  'a good code lets the player in'
);
select is(
  (select role from public.world_members m, t
    where m.world_id = t.world_id and m.profile_id = '00000000-0000-0000-0000-00000000000b'),
  'member',
  'the new player is a member'
);
select is(
  (select status from public.redeem_invite('GOODCODE', '00000000-0000-0000-0000-00000000000b', 8)),
  'already_member',
  'using a code for a world you are already in is harmless'
);
select is(
  (select uses_left from public.world_invites where code = 'GOODCODE'),
  1,
  'the invite was used exactly once'
);

-- ---------------------------------------------------------------------------
-- Ada, a member: sees her own things, cannot write anything
-- ---------------------------------------------------------------------------

select pg_temp.sign_in('00000000-0000-0000-0000-00000000000a');

select is(
  (select array_agg(id::text) from public.profiles),
  array['00000000-0000-0000-0000-00000000000a'],
  'a player can read only their own profile'
);
select is((select count(*)::int from public.worlds), 1, 'a member can see their world');
select is((select name from public.worlds), 'Petal Rock', 'a member can read world metadata');
select throws_ok('select state from public.worlds', '42501', null, 'saved world state is hidden from clients');
select throws_ok('select seed from public.worlds', '42501', null, 'the world seed is hidden from clients');
select is((select count(*)::int from public.world_members), 2, 'a member can see who else is in their world');
select throws_ok('select * from public.world_invites', '42501', null, 'clients cannot read invites');

select throws_ok(
  $$update public.profiles set display_name = 'Hacker' where id = '00000000-0000-0000-0000-00000000000a'$$,
  '42501', null, 'clients cannot change profiles directly'
);
select throws_ok(
  $$insert into public.worlds (owner, name, seed) values ('00000000-0000-0000-0000-00000000000a', 'Free World', 1)$$,
  '42501', null, 'clients cannot create worlds directly'
);
select throws_ok(
  $$insert into public.world_members (world_id, profile_id, role)
    select world_id, '00000000-0000-0000-0000-00000000000c', 'owner' from t$$,
  '42501', null, 'clients cannot add members directly'
);
select throws_ok('delete from public.world_members', '42501', null, 'clients cannot remove members');
select throws_ok('delete from public.worlds', '42501', null, 'clients cannot delete worlds');
select throws_ok(
  $$select public.create_world('00000000-0000-0000-0000-00000000000a', 'Sneaky', 1)$$,
  '42501', null, 'clients cannot call create_world'
);
select throws_ok(
  $$select * from public.redeem_invite('GOODCODE', '00000000-0000-0000-0000-00000000000c', 8)$$,
  '42501', null, 'clients cannot call redeem_invite'
);

reset role;

-- ---------------------------------------------------------------------------
-- Cy, a guest who is not a member: sees no worlds
-- ---------------------------------------------------------------------------

select pg_temp.sign_in('00000000-0000-0000-0000-00000000000c', true);

select is((select count(*)::int from public.profiles), 1, 'a guest can read their own profile');
select is((select count(*)::int from public.worlds), 0, 'a non-member cannot see the world');
select is((select count(*)::int from public.world_members), 0, 'a non-member cannot see its members');
select throws_ok(
  $$update public.profiles set display_name = 'Guesty'$$,
  '42501', null, 'a guest cannot write either'
);

reset role;

-- ---------------------------------------------------------------------------
-- No session at all
-- ---------------------------------------------------------------------------

set local role anon;
select throws_ok('select * from public.profiles', '42501', null, 'signed-out visitors cannot read profiles');
select throws_ok('select id from public.worlds', '42501', null, 'signed-out visitors cannot read worlds');
select throws_ok('select * from public.world_members', '42501', null, 'signed-out visitors cannot read members');
reset role;

-- ---------------------------------------------------------------------------
-- Deleting an account cleans up after itself
-- ---------------------------------------------------------------------------

delete from auth.users where id = '00000000-0000-0000-0000-00000000000b';
select is(
  (select count(*)::int from public.world_members m, t where m.world_id = t.world_id),
  1,
  'deleting an account removes its profile and memberships'
);

select * from finish();
rollback;

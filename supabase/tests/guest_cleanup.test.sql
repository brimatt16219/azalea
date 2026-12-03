-- Database tests for cleaning up old guest accounts. Run with `supabase test db`.
begin;

create extension if not exists pgtap with schema extensions;
select no_plan();

-- old guest, no world            -> removed
-- old guest, member of a world   -> kept
-- new guest, no world            -> kept
-- old guest who signed in lately -> kept
-- old full account, no world     -> kept
insert into auth.users (id, instance_id, aud, role, email, is_anonymous, created_at, last_sign_in_at) values
  ('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', null, true, now() - interval '90 days', now() - interval '90 days'),
  ('00000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', null, true, now() - interval '90 days', now() - interval '90 days'),
  ('00000000-0000-0000-0000-0000000000a3', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', null, true, now() - interval '2 days', null),
  ('00000000-0000-0000-0000-0000000000a4', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', null, true, now() - interval '90 days', now() - interval '3 days'),
  ('00000000-0000-0000-0000-0000000000a5', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'eve@example.test', false, now() - interval '90 days', now() - interval '90 days');

select public.create_world('00000000-0000-0000-0000-0000000000a2', 'Quiet Rock', 7);

select throws_ok(
  $$select public.cleanup_stale_guests(interval '1 hour')$$,
  'P0001', null, 'a window shorter than a day is refused'
);

select is(public.cleanup_stale_guests(interval '30 days'), 1, 'exactly one account is removed');

select is(
  (select array_agg(right(id::text, 2) order by id) from auth.users
    where id::text like '00000000-0000-0000-0000-0000000000a%'),
  array['a2', 'a3', 'a4', 'a5'],
  'only the old guest with no world is gone'
);
select is(
  (select count(*)::int from public.profiles where id = '00000000-0000-0000-0000-0000000000a1'),
  0,
  'its profile went with it'
);
select is(
  (select count(*)::int from public.worlds where name = 'Quiet Rock'),
  1,
  'a world owned by a long-absent guest is untouched'
);
select is(public.cleanup_stale_guests(interval '30 days'), 0, 'running it again removes nothing');

set local role authenticated;
select throws_ok(
  $$select public.cleanup_stale_guests(interval '30 days')$$,
  '42501', null, 'clients cannot run the cleanup'
);
reset role;

select * from finish();
rollback;

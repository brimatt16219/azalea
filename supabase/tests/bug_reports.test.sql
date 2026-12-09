-- Database tests for bug reports (issue 241, D-300). Run with `supabase test db`.
begin;

create extension if not exists pgtap with schema extensions;
select no_plan();

-- A guest (Gil) and a full account (Hal).
insert into auth.users (id, instance_id, aud, role, email, is_anonymous) values
  ('00000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', null, true),
  ('00000000-0000-0000-0000-0000000000b2', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'hal@example.test', false);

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

select is(
  (select public from storage.buckets where id = 'bug-screenshots'),
  false,
  'the screenshot bucket is private'
);

-- The server (database owner here) writes every column.
insert into public.bug_reports (account_id, text, category, context, screenshot_path)
values ('00000000-0000-0000-0000-0000000000b2', 'The tree floats', 'visual', '{"day": 3}', 'x.png');

select throws_ok(
  $$insert into public.bug_reports (text, category) values ('', 'other')$$,
  '23514', null, 'an empty report is refused'
);
select throws_ok(
  $$insert into public.bug_reports (text, category) values ('hi', 'spam')$$,
  '23514', null, 'an unknown category is refused'
);
select throws_ok(
  format($$insert into public.bug_reports (text, category) values (%L, 'other')$$, repeat('a', 2001)),
  '23514', null, 'a report over 2000 characters is refused'
);

-- A guest may insert a report as themself.
select pg_temp.sign_in('00000000-0000-0000-0000-0000000000b1', true);
select lives_ok(
  $$insert into public.bug_reports (account_id, text, category, context)
    values ('00000000-0000-0000-0000-0000000000b1', 'Stuck on a rock', 'controls', '{}')$$,
  'a guest can send a report as themself'
);
select throws_ok(
  $$insert into public.bug_reports (account_id, text, category)
    values ('00000000-0000-0000-0000-0000000000b2', 'Not me', 'other')$$,
  '42501', null, 'nobody can send a report as someone else'
);
select throws_ok(
  $$insert into public.bug_reports (account_id, text, category, github_issue_url)
    values ('00000000-0000-0000-0000-0000000000b1', 'Hi', 'other', 'https://example.test')$$,
  '42501', null, 'a player cannot set the issue link'
);
select throws_ok('select * from public.bug_reports', '42501', null, 'players cannot read reports');
select throws_ok('delete from public.bug_reports', '42501', null, 'players cannot delete reports');
select throws_ok(
  $$update public.bug_reports set text = 'x'$$,
  '42501', null, 'players cannot change reports'
);
reset role;

set local role anon;
select throws_ok(
  $$insert into public.bug_reports (text, category) values ('hi', 'other')$$,
  '42501', null, 'signed-out visitors cannot send reports'
);
reset role;

-- A report outlives its account, with the id gone.
delete from auth.users where id = '00000000-0000-0000-0000-0000000000b1';
select is(
  (select count(*)::int from public.bug_reports where text = 'Stuck on a rock' and account_id is null),
  1,
  'a report stays when its account is removed, without the id'
);

select * from finish();
rollback;

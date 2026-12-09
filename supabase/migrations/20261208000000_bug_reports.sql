-- Bug reports sent from inside the game (issue 241, D-300).
--
-- Rules:
--   * The game server writes reports with the secret key, after checking the
--     body and how many the player has sent this hour.
--   * A signed-in player (guests included) may insert only a report with
--     their own account id, and only the columns a player writes. Nobody
--     reads reports through a client, not even their own.
--   * A report holds the account id, never an email. Once the account is
--     gone (a guest cleaned up) the id becomes null and the report stays for
--     its bug.
--   * The server removes reports and their screenshots after 180 days
--     (balance.bugReports.keepDays), screenshots first.

create table public.bug_reports (
  id uuid primary key default gen_random_uuid(),
  account_id uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  text text not null check (char_length(text) between 1 and 2000),
  category text not null
    check (category in ('visual', 'controls', 'quest', 'crash', 'other')),
  context jsonb not null default '{}'::jsonb,
  -- A path in the private bug-screenshots bucket.
  screenshot_path text,
  -- Set by the owner's script when the report is copied to GitHub.
  github_issue_url text
);
create index bug_reports_created_idx on public.bug_reports (created_at);
create index bug_reports_account_idx on public.bug_reports (account_id);

revoke all on public.bug_reports from anon, authenticated;
grant insert (account_id, text, category, context) on public.bug_reports to authenticated;
grant all on public.bug_reports to service_role;

alter table public.bug_reports enable row level security;

create policy "insert own bug reports"
  on public.bug_reports for insert to authenticated
  with check (account_id = (select auth.uid()));

-- No select, update or delete policies: with RLS on, clients cannot do those.

-- ---------------------------------------------------------------------------
-- Screenshots: a private bucket. With no policies on storage.objects for it,
-- only the secret key can read or write. PNG only, 1.5 MB at most
-- (balance.bugReports.screenshotMaxBytes).
-- ---------------------------------------------------------------------------

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('bug-screenshots', 'bug-screenshots', false, 1500000, array['image/png'])
on conflict (id) do nothing;

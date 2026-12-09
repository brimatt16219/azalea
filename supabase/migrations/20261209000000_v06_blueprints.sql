-- Blueprints shared by code (docs/27-milestone-v0.6-spec.md, call 32, D-220).
--
-- Rules:
--   * The game server writes and reads blueprints with the secret key. No
--     client reads or writes this table: a player gets a blueprint only by
--     giving the server its code.
--   * A blueprint holds blocks and tile entity kinds with their facings,
--     never items, contents or a sign's words. Its cells are checked by the
--     server before they are kept and after they are read.
--   * A code is public to anyone who has it. Once its maker's account is gone
--     (a guest cleaned up) the owner becomes null and the code still loads.

create table public.blueprints (
  id uuid primary key default gen_random_uuid(),
  code text not null unique check (code ~ '^[A-HJ-NP-Z2-9]{8}$'),
  owner uuid references public.profiles (id) on delete set null,
  name text not null check (char_length(name) between 1 and 64),
  data jsonb not null check (pg_column_size(data) <= 65536),
  created_at timestamptz not null default now()
);
create index blueprints_owner_idx on public.blueprints (owner);

revoke all on public.blueprints from anon, authenticated;
grant all on public.blueprints to service_role;

alter table public.blueprints enable row level security;
-- No policies: with row level security on, clients can do nothing here.

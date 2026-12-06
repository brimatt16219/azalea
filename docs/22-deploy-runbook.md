# 22. Deploy Runbook

How Azalea gets from `main` to the internet, what is configured where, and how to roll back.

## The pieces

| Piece | Where it runs | Deployed by |
|---|---|---|
| Client (`apps/client`) | Vercel | Vercel's GitHub integration: every push to `main` goes live, every PR gets a preview |
| Game server (`apps/server`) | Fly.io, one always-on machine (D-037) | `.github/workflows/deploy-server.yml` on pushes to `main` that touch server code |
| Database | Supabase Postgres | `.github/workflows/deploy-database.yml`, run first by every server deploy |

Order on `main`: migrations, then the server, with the client deployed by Vercel alongside. A migration must therefore keep working with the server version before it (add first, remove in a later release).

## Settings

Only public values are in the repo. Secrets live in the service that needs them and nowhere else.

| Setting | Where | Secret? |
|---|---|---|
| `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY` | Vercel project environment variables | No |
| `VITE_SERVER_URL` (the Fly.io address, `https://<app>.fly.dev`) | Vercel project environment variables | No |
| `VITE_GOOGLE_SIGN_IN` | Vercel, `true` once Google is set up in Supabase | No |
| `SUPABASE_URL`, `PORT`, `CLIENT_ORIGINS` | `fly.toml` | No |
| `SHELL_GOOGLE_SIGN_IN` (`true` shows Google sign-in in the shell builds, once `azalea://auth` is in Supabase's redirect URLs) | GitHub Actions repository variable | No |
| `SUPABASE_SECRET_KEY` | Fly.io secret (`fly secrets set`) | **Yes** |
| `VITE_SENTRY_DSN` (client error reports) | Vercel project environment variables | No |
| `SENTRY_AUTH_TOKEN`, `SENTRY_ORG`, `SENTRY_PROJECT` (source map upload during the client build) | Vercel project environment variables | Token: **Yes** |
| `SENTRY_DSN` (server error reports) | Fly.io secret | No, but kept with the others |
| `DEV_TOOLS` (`1` turns on the dev tools in every world on the server, D-086) | Fly.io secret, or unset | No. Unset it before release |
| `FLY_API_TOKEN` | GitHub Actions secret (a Fly deploy token for this one app) | **Yes** |
| `SUPABASE_ACCESS_TOKEN`, `SUPABASE_DB_PASSWORD`, `SUPABASE_SECRET_KEY` | GitHub Actions secrets | **Yes** |

`CLIENT_ORIGINS` is the list of sites allowed to call the server from a browser. It holds the live site address and the origins of the phone and desktop shells (D-090). Preview deploys have other addresses, so a preview can show screens but cannot sign in to the live server.

## Shell test builds

`.github/workflows/shells.yml` builds the Android debug APK and the Windows, macOS and Linux bundles on every push to `main` (and by hand from the Actions tab). Download them from the run's artifacts. They talk to the live server. Google sign-in in them needs `azalea://auth` in Supabase's redirect URLs (Authentication, URL Configuration) and the `SHELL_GOOGLE_SIGN_IN` variable. Guest play needs nothing. The builds are unsigned: Windows shows a SmartScreen warning, and macOS needs a right click and Open.

## Rules that keep worlds safe

- **One server machine, never two.** Worlds and join tokens live in the server process (D-041). Deploys use `--ha=false`. Do not run `fly scale count 2`.
- **Never stopped when idle.** `fly.toml` turns auto-stop off.
- A deploy restarts the server. Each world saves as it closes, players see the "can't reach the sky" screen, and Retry reconnects them once the new version is up (well under a minute).

## Housekeeping

Once a day the server removes guest accounts that are in no world and have been away 30 days (`balance.accounts.guestCleanupDays`). A guest in any world is never removed. Each run logs `job_done` with a count, or `job_failed`.

## Error reports

Sentry collects errors from both sides, tagged with the commit they came from. Reporting is off wherever the DSN is not set (local development, tests, CI).

- **Client:** uncaught errors and errors inside React components. Source maps are uploaded during the Vercel build and then deleted, so they are never served.
- **Server:** crashes, plus every `error` log line (failed saves, failed requests, failed jobs). One "Azalea server started" note per start marks each release.
- Reports carry no names, emails or addresses. There is no session recording and no performance tracing.
- To test the client: open `/dev/sprites` and press "Send a test error".

## Checking that it is healthy

- `https://<app>.fly.dev/health` answers `{"ok":true,"protocolVersion":N}`.
- `fly logs` shows one JSON line per event (`server_listening`, `world_awake`, `world_asleep`, `world_save_failed`).
- `fly status` shows exactly one machine, started.

## Rolling back

| What broke | What to do |
|---|---|
| Client | Vercel dashboard, Deployments, pick the last good one, "Promote to Production". Then revert the commit on `main` |
| Server | `fly releases` to list, then `fly deploy --image <image of the last good release> --ha=false`. Then revert the commit on `main` |
| Database | Migrations are not undone automatically. Write a new migration that reverses the change and merge it |

If the protocol version changed between the bad and good versions, clients on the wrong one are told to refresh.

## First-time setup

Done once by the owner. The steps are in the M0 conversation and summarized here.

1. **Fly.io:** create the app, set the `SUPABASE_SECRET_KEY` secret, create a deploy token and save it as the `FLY_API_TOKEN` GitHub secret. Put the app name and region in `fly.toml`.
2. **Vercel:** import the GitHub repository with Root Directory `apps/client`, set the four `VITE_` variables, deploy.
3. Put the Vercel site address in `CLIENT_ORIGINS` in `fly.toml`.
4. **Supabase:** Authentication, URL Configuration: set the Site URL to the Vercel address (needed for Google sign-in later).

## Moving to another Supabase project

A project cannot change region, so moving means a new project (D-069 did this once). The project ref is not a secret: it lives in `.github/workflows/deploy-database.yml` (`SUPABASE_PROJECT_REF`), `fly.toml` (`SUPABASE_URL`) and the two `.env.example` files.

1. Create the project. In Authentication, turn on anonymous sign-ins and Google (the same client ID and secret), and copy the Site URL and redirect URLs from the old project. In Google Cloud Console, add the new `https://<ref>.supabase.co/auth/v1/callback` to the OAuth client's authorized redirect URIs.
2. To keep worlds and accounts, copy the old database into the new one (`pg_dump` and `pg_restore`, the `auth` schema included) while nobody is playing. Otherwise start empty.
3. Change the ref in the four files above in one PR.
4. Before merging it, replace the GitHub secrets `SUPABASE_DB_PASSWORD` and `SUPABASE_SECRET_KEY`, run `fly secrets set SUPABASE_SECRET_KEY=...`, and change `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` on Vercel. `SUPABASE_ACCESS_TOKEN` belongs to the account and stays.
5. Merge. The deploy applies every migration to the new project, then deploys the server. Redeploy the client on Vercel, check sign-in and a world, then pause the old project.

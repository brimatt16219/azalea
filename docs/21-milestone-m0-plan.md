# 21. Milestone M0 "Foundation": Plan

Status: **approved by the owner on 2026-12-03**, with the recommended defaults for the open choices in Part 3 (Fly.io, one Supabase project plus local Docker, Google sign-in in M0, default URLs, Node chosen in PR 1). Any of these can still be changed before the PR that uses it.

Written 2026-12-03 from `13-roadmap.md` (M0), `01-architecture.md`, `02-netcode.md`, `03-data-model.md` and `12-art-direction.md`.

## Goal

A deployed, empty but real Azalea: the monorepo, CI, auth, a live Colyseus server, a client on Vercel, content and protocol packages, and the art pipeline with an approved palette.

**Done when (from the roadmap):** a guest can log in on the deployed site, create a world, join a room and see their name in a connected-players list from two browsers.

## Out of scope for M0

- Anything in `20-milestone-v0.1-spec.md`: tiles, chunks, movement, inventory, crafting, chat, autosave of world state.
- Capacitor and Tauri shells (roadmap puts them in v0.3). M0 only keeps the client shell-friendly.
- Offline local worlds (v0.6). M0 only keeps `host` transport-agnostic.
- Real game art beyond the palette, swatch sheet and three sample tiles.

---

## Part 1. Version check (2026-12-03)

Versions are the `latest` npm dist-tags on this date. Docs read: Phaser 4 migration guide and changelog, Colyseus 0.17 and 0.18 migration guides and getting started, Capacitor 9 update guide and environment setup, Tauri 2 prerequisites and release pages, Supabase API keys, signing keys, JWT, anonymous sign-in, Google login and CLI pages.

| Tool | Version to pin | Notes |
|---|---|---|
| Phaser | 4.2.x | New major since the docs were written from memory of v3. See A1 |
| @colyseus/core and @colyseus/ws-transport (server) | 0.18.x | Needs Node 22 or newer. See A2. The umbrella `colyseus` package is not used: it pulls in uWebSockets.js from a git repository, which pnpm blocks, along with the modules D-035 leaves out |
| @colyseus/sdk (client) | 0.18.x | Architecture doc already names this package correctly. `colyseus.js` stops at 0.16 |
| @colyseus/schema | 5.0.x | Required by 0.18. At most 63 fields per Schema class |
| @supabase/supabase-js | 2.x | v3 is prerelease only. See A3 |
| supabase (CLI) | 3.x | Dev dependency. Local stack needs Docker |
| Capacitor | 9.0 | Not used until v0.3. See A4 |
| Tauri | 2.13 | Not used until v0.3. v3 is alpha only. See A5 |
| Node | 24 or 26 LTS line | Capacitor 9 needs 24 or newer, Colyseus needs 22 or newer. Dev machine has 26.13.1 |
| pnpm | 12.x | Not installed on the dev machine yet |
| Turborepo | 2.11.x | |
| TypeScript | 6.0.x | 7.0 is out, but typescript-eslint 8.74 supports only below 6.1. Found in PR 1. Revisit between milestones |
| Vite / Vitest | 8.4.x / 5.1.x | |
| React / Zustand | 19.3.x / 5.1.x | |
| Tailwind CSS | 4.3.x | CSS-first config, no `tailwind.config.js` by default |
| Zod | 4.6.x | v4 API |
| ESLint | 10.x | Flat config only |
| Playwright | 1.65.x | |
| Sentry (`@sentry/react`, `@sentry/node`) | 11.x | |

### What is outdated in `01-architecture.md`, with proposed fixes

**A1. Phaser is now v4, and its renderer is different.**
- The doc says "Phaser (WebGL), pin the latest stable major". That now means Phaser 4. The v3 pipeline system is gone, replaced by render nodes and filters. `roundPixels` now defaults to `false`. `Mesh`, `BitmapMask`, `Geom.Point` and `setTintFill` were removed. The Canvas renderer is deprecated.
- "ChunkRenderer bakes each chunk into static layers" and "at most 2 draw calls per chunk layer" were written with v3 in mind. Phaser 4 adds `TilemapGPULayer` (one draw, cost per screen pixel, single tileset texture, orthogonal only, needs `generateLayerDataTexture()` after edits) and `SpriteGPULayer`. Either can meet the budget, and both need all tile sprites on **one** atlas texture.
- `12-art-direction.md` says wind sway uses "a vertex shader or row offset". In v4 that is a filter or a custom render node.
- **Fix:** name Phaser 4 in the stack table. Reword the client section to "ChunkRenderer bakes each chunk into static GPU layers (technique chosen in the v0.1 spec)". Add to the art pipeline: all tile faces pack into a single atlas page. The actual renderer choice is a v0.1 decision, not M0. M0 only boots an empty Phaser 4 scene.

**A2. Colyseus 0.18 has features that overlap our design.**
- 0.18 ships built-in client prediction and lag compensation (`defineInput`, `setFixedTimestep`, `Predict`), plus `@colyseus/database`, `@colyseus/admin` and `@colyseus/auth`.
- **Fix (proposed decision):** do not use any of them. Prediction stays in `packages/sim` and `packages/host` so the same code runs in the offline worker (D-017). Persistence and auth stay on Supabase (D-004). Add one line to the stack table saying so.
- Per-client filtering is now `StateView` with `@view()` fields. The Colyseus docs warn against using it for large datasets. That matches `02-netcode.md` (Schema for nearby entities only, messages for tiles and inventories), so no design change. Note the 63 field limit per Schema class in `02-netcode.md`.
- Auth hook is `static onAuth(token, options, context)`. `onLeave` receives a close code, not a boolean. `setSimulationInterval` is now `setTimestep`. These affect code only.

**A3. Supabase keys and token verification changed.**
- The doc and CLAUDE.md rule 8 say "service role key". Supabase is retiring the legacy `anon` and `service_role` JWT keys (their docs give end of 2026 on one page and early 2027 on another). Replacements are the **publishable key** (`sb_publishable_...`, client) and the **secret key** (`sb_secret_...`, server only, bypasses RLS, rejected from browsers).
- "auth/: verifies the Supabase JWT on join" should not use the shared HS256 secret, which is now legacy. The supported path is asymmetric signing keys (ES256) verified against the project JWKS endpoint (`/auth/v1/.well-known/jwks.json`) with a standard library such as `jose`.
- Anonymous guests get the `authenticated` Postgres role with an `is_anonymous` claim, so RLS policies must account for them. Upgrading a guest to Google uses `linkIdentity` and needs manual linking enabled in the project. Supabase recommends CAPTCHA (Turnstile) on anonymous sign-in and does not clean up old anonymous users automatically.
- **Fix:** replace "service role key" with "secret key" in the architecture doc and CLAUDE.md rule 8. State JWKS verification in the server section. Add a `jobs/` item for anonymous user cleanup (only guests with no world membership, so nobody loses a world).

**A4. Capacitor 9 (for v0.3, noted now).**
- Needs Node 24 or newer, Xcode 27, iOS 16 minimum, Android API 26 minimum. iOS builds need a Mac (or a cloud build service). Swift Package Manager is the default.
- Capacitor 9 no longer injects `--safe-area-inset-*` CSS variables by default, so the `platform/` safe area adapter should use standard `env(safe-area-inset-*)`.
- **Fix:** none to the architecture text beyond the safe area note. Recorded here so v0.3 does not rediscover it.

**A5. Tauri (for v0.3, noted now).**
- 2.13 is current. A 3.0 alpha is on npm, so "latest stable" must be read as 2.x. Windows builds need the MSVC C++ build tools. Unsigned Windows builds trigger SmartScreen, and macOS distribution needs a paid Apple Developer account.
- **Fix:** none. Listed under "needed later" in Part 3.

**A6. Tooling majors the doc does not pin.**
- TypeScript 7, Vite 8, Vitest 5, Zod 4, Tailwind 4, ESLint 10, pnpm 12 are all newer majors than most examples online. PR 1 verifies they work together (especially typescript-eslint on TypeScript 7) before anything else is built. If one combination is broken, PR 1 pins the previous major for that tool and records why.
- pnpm blocks dependency install scripts unless allowed. PR 1 adds an explicit allowlist.
- **Fix:** add a "Pinned versions" note to the architecture doc pointing at the root `package.json` as the source of truth.

**A7. Small inconsistencies between docs.**
- CLAUDE.md lists commands without `pnpm art:lint`, and its CI list omits `art:build` and `art:lint`. The roadmap and art doc include them. Fix: add both to CLAUDE.md.
- The architecture doc offers "Fly.io, Railway or a small VPS" for the server. One must be chosen (see Part 3).
- `02-netcode.md` says worlds are invite-only, but the roadmap's M0 migrations list only profiles, worlds and members. The M0 done check needs a second browser to join the same world, so M0 needs a minimal `world_invites` table and invite code flow. Fix: add `world_invites` to the M0 list in the roadmap.

### Proposed decision log entries (added in PR 0 if approved)

| Id | Decision |
|---|---|
| D-034 | Rendering uses **Phaser 4**. Chunk rendering technique is chosen in the v0.1 spec |
| D-035 | **Colyseus 0.18** for rooms and Schema sync only. Its built-in netcode, database, admin and auth modules are not used |
| D-036 | Supabase uses **publishable and secret keys** and **asymmetric JWT verification via JWKS**. Legacy keys are never created or used |
| D-037 | Server host is Fly.io (region confirmed at deploy time) |
| D-038 | Toolchain majors pinned in M0 (table above), upgraded only between milestones |
| D-039 | M0 includes a basic invite code flow (`world_invites`) |

---

## Part 2. Work plan, in small PRs

Each PR is one branch into `main` with conventional commits and green CI. Sizes: S is under about 300 changed lines, M under about 800.

Order: PR 0, then 1, then 2. After that, 3, 4 and 9 can go in any order. 5 needs 4. 6 needs owner setup. 7 needs 5 and 6. 8 needs 7. 10 needs 7 and 8. 11 is last.

### PR 0. Docs: plan and architecture fixes (S)
- This file, the fixes A1 to A7 applied to `01-architecture.md`, `02-netcode.md`, `12-art-direction.md`, `13-roadmap.md` and CLAUDE.md, decisions D-034 to D-038.
- **Accept:** owner has approved this plan and each decision.

### PR 1. Monorepo scaffold (M)
- pnpm workspace, Turborepo, root `tsconfig.base.json` (strict, no `any`), ESLint flat config (no default exports, import boundaries matching the layering rules), Prettier, `.editorconfig`, `.gitignore`, Node version file, `CHANGELOG.md`.
- Empty packages with one passing Vitest test each: `packages/sim`, `content`, `protocol`, `host`, `art`. Empty `apps/client` and `apps/server`. `tools/` folders.
- Lint rule for `packages/sim`: no `Date.now`, no `Math.random`, no imports outside `content`.
- Root scripts: `dev`, `test`, `typecheck`, `lint`, `build`, `content:validate`, `art:build`, `art:preview`, `art:lint` (stubs where the tool arrives in a later PR).
- **Accept:** `pnpm install`, `pnpm typecheck`, `pnpm lint`, `pnpm test`, `pnpm build` all pass on Windows from a clean clone. A deliberate `Math.random()` in `sim` fails lint (checked, then removed).

### PR 2. CI (S)
- GitHub Actions workflow on PR and `main`: install with cache, `typecheck`, `lint`, `test`, `build`, `content:validate`. Turborepo caching.
- **Accept:** green on the PR. A failing test turns it red (checked on a throwaway commit).
- **Owner:** turn on branch protection for `main` requiring this workflow.

### PR 3. `packages/content` and `content:validate` (M)
- Zod schemas and `defineBlock`, `defineItem`, `defineRecipe`, `defineTileEntity` helpers from `03-data-model.md`, plus `Condition`, `LootTable`, `ItemRef`, `Tag`.
- `balance.ts` (empty structure), `strings/en.ts` with a typed `StringKey` and the M0 UI strings.
- Generated id unions (`BlockId`, `ItemId`, ...).
- `tools/content-validate`: schema validation, duplicate ids, referential integrity (every referenced id, string key and sprite id exists). Reachability test scaffold that passes on an empty set.
- Two or three fixture definitions under a test folder only, to exercise the validator. No v0.1 content.
- **Accept:** unit tests cover a valid set and each failure kind (bad shape, duplicate id, dangling reference, missing string). `pnpm content:validate` passes and runs in CI.

### PR 4. `packages/protocol` (S)
- `PROTOCOL_VERSION` constant. Zod message envelope and a typed message registry.
- M0 messages only: `welcome { protocolVersion, profileId, worldId }`, `reject { seq, reason }`, `ping`.
- Colyseus Schema classes for M0: `WorldRoomState { players: Map<sessionId, PlayerPresence { profileId, name, isGuest } > }`.
- **Accept:** round-trip encode and decode tests. A test that an unknown or malformed message fails validation.

### PR 5. `packages/sim` and `packages/host` skeletons (M)
- `sim`: `SimContext` (injected clock, seeded RNG, content lookups), a seeded RNG with a determinism test, the `(state, action, ctx) => { state, events }` reducer shape with a no-op world state.
- `host`: `WorldHost` with `Transport` and `Storage` interfaces, an in-memory `Transport` and `Storage`, fixed-step tick loop driven by an injected clock, join and leave handling, protocol version check, per-player token bucket rate limiter.
- **Accept:** host integration tests over the in-memory transport: two scripted players join and both see each other in the list, one leaves and the other sees it, a client with the wrong protocol version is rejected with the "please refresh" reason, a flood of messages is rate limited.

### PR 6. Supabase schema and auth config (M)
- `supabase/config.toml` (anonymous sign-in on, Google provider from env, manual linking on).
- Migrations: `profiles`, `worlds`, `world_members`, `world_invites`. Trigger that creates a `profiles` row for each new auth user with a friendly default name.
- RLS on every table: a client can select only its own profile and the metadata of worlds it is a member of. No client writes.
- SQL tests for RLS (member can read, non-member cannot, anonymous user is treated like any other user, nobody can write).
- **Accept:** `supabase db reset` applies cleanly locally, RLS tests pass, migrations apply to the hosted project.
- **Owner:** Supabase project and Google OAuth client must exist (Part 3).

### PR 7. `apps/server` (M)
- Colyseus 0.18 app with `WorldRoom` adapting `WorldHost` to a room (`Transport` implementation), `static onAuth` verifying a short-lived join token.
- HTTP: `GET /health`, `GET /worlds`, `POST /worlds`, `POST /worlds/:id/invites`, `POST /invites/:code/redeem`, `POST /worlds/:id/join-token`. Every request verifies the Supabase access token against JWKS. Zod on every body. Rate limits.
- Postgres `Storage` for what M0 needs (world metadata and membership), using the secret key from env only.
- World cap of 8 members enforced on redeem. Room shuts down 60 seconds after the last player leaves.
- SIGTERM handler, structured logs, Dockerfile.
- **Accept:** integration tests with `@colyseus/testing`: valid token joins, bad or expired token is refused, non-member is refused, ninth member is refused. `docker build` succeeds and the container answers `/health`.

### PR 8. `apps/client` (M, may split into 8a shell and 8b screens)
- Vite, React, Tailwind 4, Zustand, typed event bus, Phaser 4 booting one empty sky scene behind the React overlay with pixel art settings.
- `net/`: `GameConnection` interface and `ColyseusConnection`. `platform/` stubs.
- Screens: welcome (play as guest, sign in with Google), name entry, world list, create world, join by invite code or link, world lobby with the connected-players list and an invite button, "please refresh" on protocol mismatch, upgrade guest to Google.
- All strings from `strings/en.ts`. Every screen works with keyboard and mouse, touch, and gamepad focus navigation, at 360x640 and 1920x1080. No hover-only controls.
- Only the publishable key and public URLs in client env. A CI check greps the built bundle for `sb_secret_`.
- **Accept:** locally, two browser windows as two guests end up in the same lobby and each sees both names. Component tests for the stores. Screens checked at both sizes.

### PR 9. Art pipeline and palette (M, may split into 9a tools and 9b palette)
- `packages/art/palette.json` proposal: 48 named colors in the ramps from `12-art-direction.md`.
- `tools/atlas`: `art:build` (validate, expand variants, pack, write PNG, atlas JSON and `spriteIds.ts`), `art:preview` (8x, `--tile`, `--strip`, `--with`, `--sheet`), `art:lint` (palette compliance, row sizes, stray pixels, outlines, tile seams). Plain Node with `pngjs`.
- Swatch sheet PNG and three sample tiles (grass top, dirt front, heartwood planks) for review.
- `/dev/sprites` gallery page in the client.
- CI runs `art:build` and `art:lint`.
- **Accept:** unit tests for the validator, variant expansion and packer. Owner approves the palette from the swatch sheet and sample tiles. After approval the palette is locked and a decision is logged.

### PR 10. Deploy (S)
- Vercel project for `apps/client` with preview deploys per PR.
- Server container on the chosen host with secrets set there, never in the repo.
- GitHub Actions on `main`: run Supabase migrations, then deploy the server, then the client.
- `docs/` runbook page: environments, env vars, how to roll back.
- **Accept:** the deployed site loads, `/health` is green, a guest can reach the lobby on the deployed stack.

### PR 11. Sentry, smoke test, M0 wrap-up (S)
- Sentry on client and server with source maps and release tags. A test error from each shows up.
- Playwright smoke: two browser contexts, each signs in as a guest, one creates a world and invites, the other joins, both see both names. Runs in CI against a local stack.
- Solo check: one player alone completes everything M0 adds.
- `CHANGELOG.md` entry, decisions log, docs updated to match what shipped.
- **Accept:** the roadmap "done when" passes on the deployed site from two real browsers, checked by the owner.

---

## Part 3. What I need from the owner

### Approvals
1. This plan and the PR split.
2. Decisions D-034 to D-036 and D-038 (Phaser 4, Colyseus 0.18 without its extra modules, new Supabase keys with JWKS, pinned toolchain).
3. Adding `world_invites` and a basic invite code flow to M0 (A7).
4. The color palette, from the swatch sheet and three sample tiles (PR 9). This is the one long-lived art decision in M0.
5. Node line: 24 or 26. Recommendation: match the dev machine (26) if PR 1 confirms every tool supports it, else 24.

### Choices
6. **Server host (D-037).** Needs an always-on container with WebSockets. Recommendation: Fly.io, one small shared instance in a region near the friend group. Railway is the simpler alternative. Both cost a few dollars a month. Please confirm which, and the region.
7. **Domain.** A custom domain, or the default `*.vercel.app` and host subdomain for now.
8. **Supabase environments.** One hosted project for M0 plus a local Docker stack for tests (recommended), or separate hosted dev and prod projects.
9. **Google sign-in in M0 or later.** The done check only needs guests. Google can ship in M0 (recommended, the roadmap lists it) or wait if the Google Cloud setup is a hassle.

### Accounts and setup (owner creates, then shares only what is listed)
| Service | What to do | What I need |
|---|---|---|
| GitHub (`origin` already set) | Enable Actions, add branch protection on `main` after PR 2 | Nothing. Secrets are added by you in repo settings |
| Supabase | Create the project. Confirm it has publishable and secret keys and asymmetric JWT signing keys. Enable anonymous sign-ins and manual identity linking | Project ref and URL, the publishable key. The secret key, database password and a CLI access token go into GitHub and host secrets, not into chat |
| Google Cloud | OAuth consent screen and a Web application OAuth client with the Supabase callback URL | Nothing. Client id and secret go into the Supabase dashboard |
| Vercel | Create a project linked to the repo, root `apps/client` | Project name. Deploy token goes into GitHub secrets if we deploy from Actions |
| Fly.io or Railway | Create the account and add billing | App name and region. Deploy token goes into GitHub secrets |
| Sentry | Create an org with two projects (client, server) | The two DSNs (these are public). Auth token for source maps goes into GitHub secrets |
| Cloudflare Turnstile (optional) | Site key for CAPTCHA on guest sign-in | Site key. Secret goes into Supabase |

### On the dev machine
- Install pnpm 12 (`npm install -g pnpm`), since it is not installed yet.
- Docker Desktop, for the local Supabase stack and the server container build. Without it, PR 6 and PR 7 tests run only in CI.

### Needed later, not for M0
- A Mac with Xcode 27 (or a cloud build service) and an Apple Developer account for iOS builds (v0.3, v1.0).
- Google Play developer account. Windows code signing certificate. MSVC C++ build tools for Tauri.

---

## Risks

| Risk | Mitigation |
|---|---|
| A new toolchain major does not work with another (TypeScript 7 with lint tooling is the most likely) | PR 1 exists to find this first. Fall back one major for that tool and log it |
| Phaser 4 and Colyseus 0.18 examples online are mostly for older versions | Read the docs shipped in each package (`phaser/skills`, Colyseus migration guides) before writing code against them |
| Guest sign-in abuse on a public URL | Supabase rate limit on anonymous sign-ins, optional Turnstile, server rate limits, cleanup job for guests with no world |
| Guest loses their identity by clearing browser data | Lobby shows a gentle "save your progress" prompt to link Google. Kind, never blocking |
| Free tier project pausing or host sleep makes the site look broken | Always-on server instance. Check the Supabase plan's pause rules when creating the project |

## M0 exit checklist

- [x] All PRs merged, CI green on `main` (the Sentry PR, #15, was the last code change)
- [ ] Two real browsers, two guests, one world, both names visible on the deployed site. Checked on 2026-12-03 with one browser and one scripted guest. The owner still needs to try it from two devices
- [x] Solo check passed (one guest alone signs in, names, creates and enters a world: server tests, the smoke test, and the live site)
- [x] Palette approved and locked, decision logged (D-040)
- [x] No secret key in the client bundle (CI check)
- [x] Docs match what shipped, decisions D-034 onward recorded, `CHANGELOG.md` updated
- [x] Sentry on client and server. Checked on 2026-12-03: a test error from the live site and the server start note both showed up in Sentry

### What changed from the plan while building

- The server uses `@colyseus/core` and `@colyseus/ws-transport`, not the umbrella `colyseus` package (D-041).
- The client deploys through Vercel's GitHub integration, not a GitHub Actions step. The server workflow applies migrations first.
- The smoke test uses a local test sign-in (`DEV_AUTH=local` on the in-memory server), so CI makes no real accounts.
- Database tests and the server image build run only in CI (no Docker on the dev machine).

# 01. Architecture

## Stack

| Layer | Choice | Notes |
|---|---|---|
| Language | TypeScript (strict) everywhere | One language for sim, server, client, tools |
| Monorepo | pnpm workspaces + Turborepo | |
| World rendering | Phaser 4 (WebGL) | Render nodes and filters, not v3 pipelines. Read the docs shipped in the package (`phaser/skills`) before writing renderer code (D-034) |
| UI | React + Tailwind as a DOM overlay above the canvas | State via Zustand, fed by a typed event bus from the game layer |
| Game server | Colyseus 0.18 on Node LTS | Rooms, presence, Schema state sync only. Client package is `@colyseus/sdk`. Its built-in netcode, database, admin and auth modules are not used (D-035) |
| Persistence | Supabase Postgres | Server writes with the secret key (`sb_secret_...`). Clients use the publishable key and never write game tables. Legacy `anon` and `service_role` keys are not used (D-036) |
| Auth | Supabase Auth, Google OAuth plus anonymous guest that can be upgraded | Same approach as Chrysanthemum. Guests have the `authenticated` role with an `is_anonymous` claim, so RLS must account for them |
| Validation | Zod | Content definitions and every network message |
| Tests | Vitest (unit, integration), Playwright (smoke) | |
| Mobile | Capacitor (iOS, Android) wrapping the web client | |
| Desktop | Tauri wrapping the web client | |
| Web | Vite build, installable PWA | Hosted on Vercel |
| Server hosting | One always-on container on Fly.io | One process handles many worlds at friend-group scale (D-037) |
| Monitoring | Sentry on client and server | |

Before scaffolding, check current versions and breaking changes for Phaser, Colyseus, Capacitor and Tauri in their official docs. Do not rely on remembered APIs.

Pinned versions: the root `package.json` and the lockfile are the source of truth. Toolchain majors are pinned in M0 and upgraded only between milestones (D-038). The version check from 2026-12-03 is in `21-milestone-m0-plan.md`.

## Repository layout

```
azalea/
  CLAUDE.md
  docs/
  .claude/skills/azalea-pixel-art/
  apps/
    client/          # Vite + React + Phaser
    server/          # Colyseus app, HTTP endpoints, persistence
    mobile/          # Capacitor shell
    desktop/         # Tauri shell
  packages/
    sim/             # pure deterministic game rules (no IO)
    content/         # all definitions, balance, strings, zod schemas
    protocol/        # message schemas, Colyseus Schema classes, shared types
    host/            # WorldHost: runs sim for a world, transport-agnostic
    art/             # sprite sources (palette-indexed), palette
  tools/
    atlas/           # compiles packages/art into atlases
    content-validate/
    load/            # 8 bots on one host, tick budget checked (D-051)
    smoke/           # Playwright tests against a local stack
    worldgen-preview/
  supabase/
    migrations/
```

## Layering rules

```
content  <-  sim  <-  host  <-  server (Colyseus adapter, persistence)
                  \        \<-  client local worker (offline worlds)
protocol <- host, client
client: phaser scene layer  <->  event bus  <->  react ui
```

- `sim` depends only on `content`. It exposes pure functions of the form `(state, action, ctx) => { state, events }` and system tick functions. `ctx` carries the clock, a seeded RNG and content lookups.
- `host` owns a world's live state, the tick loop, action validation, interest management and save scheduling. It talks to the outside through two interfaces: `Transport` (send to player, broadcast to zone) and `Storage` (load and save).
- `server` implements `Transport` with a Colyseus room and `Storage` with Postgres.
- The client can also run `host` inside a Web Worker with an in-memory `Transport` and an IndexedDB `Storage`. That is how offline single-player worlds work, with the same rules as the live server.
- The client never imports `host` code paths that mutate state except through that worker. For movement prediction it imports the movement functions from `sim`.

## The 13 engines

Every system in the design is content on top of one or more of these. Build each engine once, generically.

| # | Engine | Used by |
|---|---|---|
| 1 | **World and tiles**: chunks, height layers, collision, placement rules, room detection | Building, islands, housing validity, multiblock detection |
| 2 | **Entities and containers**: tile entities, inventories, item stacks with instance data | Chests, machines, players, villagers, vehicles |
| 3 | **Recipes and processing**: station type, inputs, outputs, time, energy cost, unlock condition | Crafting, smelting, sieving, cooking, brewing, infusion, rituals, artisan goods |
| 4 | **Networks**: typed graphs of producers, consumers, storage and conduits | Torque, Spark, item ducts, fluid pipes, the Archive, Nectar, Vitality |
| 5 | **Item properties**: tags, aspects, Worth, quality, traits, modifiers | Modular tools, enchanting, Aspectry, transmutation, cooking quality |
| 6 | **Growth and genetics**: growth stages, genomes, crossbreeding, mutation | Crops, trees, flowers, animals, bees |
| 7 | **Quests and unlocks**: condition trees, rewards, unlock flags | Almanac, research, codex, museum, achievements, villager arrival |
| 8 | **Stats and modifiers**: base stats, stacked modifiers with sources and durations | Skills, perks, gear, food buffs, potions, attunement, weather |
| 9 | **Combat and AI**: hitboxes, damage, status effects, behavior trees, spawners | Enemies, bosses, raids, golems, familiars, pets |
| 10 | **NPCs**: schedules, pathing, dialogue, friendship, jobs | Villagers, merchants |
| 11 | **Calendar and events**: time, seasons, weather, scheduled and conditional events | Festivals, raids, caravans, drifting islands, banked time |
| 12 | **Zones and instances**: zone lifecycle, generation, travel, permissions | Home island, biome islands, dungeons, realms, pocket rooms, visiting |
| 13 | **Social services**: chat, mail, market, leaderboards, profiles | Out-of-world features backed by HTTP endpoints |

## Client structure

- `game/`: Phaser scenes. `WorldScene` renders the current zone. `strips.ts` flattens each chunk into one strip of visible faces per world row, and the scene rebuilds a strip when a block in it changes (D-043, details in the v0.1 spec). Every sprite shares one atlas texture. Dynamic entities are depth sorted by `(y, z)`, and the faces of blocks with room under them (roofs, canopies) are drawn after the entities of their row (D-168). `prediction.ts` moves the local player ahead of the host with the movement rules from `sim`.
- `net/`: `GameConnection` interface with `ColyseusConnection` and `LocalWorkerConnection`. Applies snapshots and deltas into a client world mirror (`WorldMirror`). A `WorldLink` (the mirror, the shared state and a way to send intents) is all the scene knows of a session.
- `input/`: device-agnostic actions (`move`, `primary`, `secondary`, `layerUp`, `layerDown`, `hotbarN`, `openBag`, ...) mapped from keyboard and mouse, touch and gamepad. Devices write into one `InputHub`, and the scene and the HUD read only that.
- `ui/`: React screens and HUD. UI never reads Phaser objects directly, only the Zustand stores. While playing that is the `play` store, which follows the world mirror and sends intents.
- `platform/`: thin adapters for storage, haptics, safe areas and deep links per platform. Safe areas use standard CSS `env(safe-area-inset-*)` (Capacitor 9 no longer injects its own variables by default).

## Server structure

- `rooms/WorldRoom.ts`: one room per active world. Creates a `WorldHost`, adapts messages.
- `storage/`: Postgres implementation of `Storage`, with write-behind queue and retries.
- `http/`: REST endpoints for world list, create and join world, invites, market, mail, leaderboards.
- `auth/`: verifies the Supabase JWT against the project's JWKS endpoint (asymmetric signing keys, never the legacy shared secret), maps to profile and character.
- `jobs/`: scheduled tasks (market expiry, leaderboard rollups, cleanup of old guest accounts that belong to no world).

## Performance budgets

- Server: 20 Hz sim tick, under 10 ms per tick for a world with 8 players and 2,000 active tile entities. Machines use event scheduling (next completion time), never per-tick polling.
- Client: 60 fps on a mid-range phone. Under 60 draw calls a frame at 1920x1080 (everything shares one atlas page so it batches together: measured at 2 draw calls for 9 full chunks in v0.1). Atlas pages at most 2048x2048.
- Network: under 20 KB/s per client in steady state.
- Simulation distance: zones with no players are paused (home excepted, while the world runs), and their timers wait out the pause when re-entered. Scheduled catch-up (the banked time mechanism) is for a paused zone that grows things, when one exists (D-110).

## Testing strategy

- **Sim unit tests**: every rule, recipe resolver, growth step, network solver. Seeded RNG for determinism.
- **Host integration tests**: scripted players over the in-memory transport ("two players break the same block in the same tick, exactly one gets the drop").
- **Content validation**: every referenced id exists, every recipe is reachable from the starter island (reachability test over the recipe graph), no orphan items.
- **Playwright smoke**: log in as guest, create world, break a log, craft planks, see a second client observe it.
- **Load script** (`pnpm load`): 8 bots walking, breaking and placing on one host for 10 minutes of game time, with the tick time and network budgets checked (D-051).

## Security and fairness

- Validate every message with Zod, then validate against game state (reach, cooldown, ownership, inventory contents).
- Rate limit actions per player (token bucket per action class).
- Server-side movement validation with a speed envelope, snap back on violation.
- Chat: length cap, rate limit, basic profanity filter toggle per world, mute and kick for the world owner.
- Row Level Security on all tables. Clients get read access only to their own profile and public market and leaderboard views.

## Deployment

- `main` deploys client to Vercel and server to the container host through GitHub Actions.
- Supabase migrations run in CI before server deploy.
- Protocol version constant in `packages/protocol`. Server rejects mismatched clients with a "please refresh" message.
- Save data carries a `saveVersion`. Migrations for save data live in `packages/host/src/migrations` with tests.

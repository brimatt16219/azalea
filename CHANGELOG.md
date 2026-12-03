# Changelog

All notable changes to Azalea are recorded here, one section per release.

## Unreleased (v0.1 First Tree)

- World host for v0.1: `WorldHost` now runs the real rules. Characters are loaded or made on join (a random look, a spot of their own on the south row), wait 30 seconds after a lost connection, and a second window takes over. Every message is checked, rate limited by class and answered with a reason when refused, movement cannot outrun real time, and players hear only about the chunks they asked for and the chests they have open. Chat is cleaned, stamped and kept. An empty world is frozen. Saves write only what changed, in one piece, with retries that lose nothing and a kind warning after 5 minutes of trouble. Save format version 2, with a migration from M0 saves. (Until the server PR, the live database still keeps only a world's seed and clock.)
- Protocol version 2: all 15 client messages and 11 server messages for v0.1 as strict schemas (cells, slots and counts are range checked before any rule runs), 12 new refusal reasons each with a kind line, rate classes, and synced state for players (position, facing, held item, look) and drops.
- Simulation, rules: everything that can happen in a v0.1 world, as pure rules behind one entry point (`stepGame`). Breaking with tools, wear and shared progress, placing, the 36 slot inventory, chests, drops that drift to you and never fall off the edge, crafting by hand and at the workbench, repair, the hoe, the bucket, turnips that wait for water, the compost barrel, saplings that grow into trees, leaves that fade without a trunk, spreading grass and tall grass, and the two safety nets (a sure sapling, and gifts from the Azalea bud). The same seed and the same actions always give the same world.
- Simulation, world: the tile grid with 16 layers and chunks, the chunk byte format used for saving and sending, the starter island built from its template, movement on heights (slab steps, hop downs, landing pauses, the edge guard, Leap and the forgiving fall), and reach. All pure and shared by server and client.
- Content for v0.1: 9 blocks, 19 items, 11 recipes, 7 tile entities, the Heartwood tree and the turnip, and the starter island, all as data. The content schemas gained species, structures, zone templates, an accumulator component (the compost barrel), break and place rules for tile entities, and a pity count on loot rolls. `content:validate` now follows growing, harvesting, composting, tilling and watering when it checks that everything can be reached from the starter island.

## Unreleased (M0 Foundation)

- Monorepo scaffold: pnpm workspaces, Turborepo, strict TypeScript, ESLint, Prettier, Vitest.
- CI on GitHub Actions: typecheck, lint, test, build, content and art checks on every PR and on `main`.
- Art pipeline: the approved, locked palette (58 colors in 13 ramps), `art:build` (validate, expand variants, pack atlases, generate sprite ids), `art:preview` and `art:lint`, with three sample tiles. Content validation now checks sprite references.
- Client shell: Vite, React, Tailwind 4 and Zustand over a Phaser 4 sky scene, a title screen, and the `/dev/sprites` gallery. Menus work with keyboard, touch and gamepad focus navigation.
- Supabase schema: profiles, worlds, members and invites with Row Level Security (clients read their own data and never write), a profile for every new account, and server-only functions to create a world and redeem an invite. Database tests run in CI, and migrations deploy from `main`.
- Pixel art UI: all text uses the pixel font Pixelify Sans, and buttons, panels and fields have hard pixel edges instead of smooth ones.
- Error reporting: Sentry on the client (with source maps) and the server, tagged by commit, off unless configured, with no personal details and no session recording.
- Smoke test: `pnpm smoke` drives two browsers (one phone sized, one desktop sized) through sign-in, naming, creating a world, inviting and joining, against a local stack with test sign-in. Runs in CI.
- Housekeeping: guest accounts that are in no world are removed after 30 days away. Guests in a world are never removed.
- Deploy: Fly.io settings for the one always-on server machine, Vercel settings for the client (with invite links and `/dev/sprites` working on refresh), a workflow that applies migrations and then deploys the server, and a runbook.
- Client screens: play as a guest, pick a name, your worlds (start one or join with a code), invite links, and a world lobby that shows who is here. Kind messages for full worlds, old invites, lost connections and a second window taking over. A no-secrets local server mode (`dev:memory`) for trying it all on your own machine.
- Game server: a Colyseus 0.18 world room that adapts `WorldHost` (one room per active world, asleep 60 seconds after the last player leaves, saving on the way), HTTP endpoints for profile name, world list and create, invites and join tokens, Supabase access tokens verified against the project's public keys, an 8 member cap, rate limits, and a Docker image built in CI.
- `packages/content`: Zod schemas for blocks, items, recipes and tile entities, define helpers, id unions, balance and English strings. `pnpm content:validate` checks shapes, duplicate ids, dangling references, missing strings and sprites, and reachability from the starter island.
- `packages/protocol`: protocol version, Zod-validated message registry (welcome, ping, pong, reject), and Colyseus Schema classes for the connected-players list.
- `packages/sim`: seeded random numbers, the simulation context (injected clock, randomness, content) and the pure `applyAction` reducer.
- `packages/host`: `WorldHost` with `Transport` and `Storage` interfaces, in-memory implementations, a 20 Hz fixed-step loop, join and leave, protocol version check and per-player rate limiting.

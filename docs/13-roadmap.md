# 13. Roadmap to v1.0

Version 1.0 contains every system in this bible. Milestones are grouped by the five Blooms, so finishing a group means a whole Bloom is playable end to end.

**How to run a milestone:** hardening pass (write `docs/2x-milestone-<version>-spec.md` from the design chapters, with schemas, formulas, messages and acceptance tests), owner approval, build, playtest (solo and with friends), balance pass, release notes, update the decisions log.

Scope honesty: this is a multi-year amount of game. The order protects the fun. If time runs short, cut content counts (crops, creatures, furniture, quest steps) before cutting systems.

Every milestone must pass a **solo check**: one player can complete everything the milestone adds.

| Version | Name | Bloom | Main additions |
|---|---|---|---|
| M0 | Foundation | | Repo, CI, deploy, auth, art pipeline |
| v0.1 | First Tree | 1 | Core loop slice |
| v0.2 | Sprout | 1 | Rest of Bloom 1 and the first Blooming |
| v0.3 | Forge and Kitchen | 2 | Metal, tools, farming, cooking pillar, platforms |
| v0.4 | Town | 2 | Villagers, quests, community projects, cafe, second Blooming |
| v0.5 | Gale | 3 | Torque, contraptions, carts and track, combat, islands, sailing, third Blooming |
| v0.6 | Spark and Signals | 4 | Tech branch I, offline worlds |
| v0.7 | First Magic | 4 | Florabinding, Brewing, Aspectry, callings |
| v0.8 | Living Things | 4 | Genetics, bees, artisan, workshops, districts, codex |
| v0.9 | Deep Magic | 4 | Heartcraft, Stargazing, Spellweaving, Golemcraft |
| v0.10 | Grand Works | 4 | Archive, pockets, transmutation, void quarry, research tree, airship |
| v0.11 | Far Horizons | 4 | Underside, realms, realm weaving, raids, lore, fourth Blooming |
| v0.12 | Together | 5 | Visiting, market, mail, leaderboards, events |
| v1.0 | Full Bloom | 5 | Endgame, Tempests, Reseed, polish, store builds |

---

## M0. Foundation

- Monorepo scaffold, strict TypeScript, lint, Vitest, Turborepo, GitHub Actions CI.
- Supabase project, migrations for profiles, worlds, members, invites (basic invite code flow). Google and guest auth.
- Colyseus server deployed. Client deployed to Vercel. Sentry on both.
- `packages/content` with Zod schemas and `content:validate`. `packages/protocol` with versioning.
- Art pipeline (`art:build`, `art:preview`, `art:lint`), palette proposed and approved, sprite gallery page.
- **Done when:** a guest can log in on the deployed site, create a world, join a room and see their name in a connected-players list from two browsers.

## Bloom 1

### v0.1 First Tree (core loop slice)

Build-ready spec: `20-milestone-v0.1-spec.md`.

- Tile world with height, chunk sync, movement with prediction, edge guard.
- Break and place, bridge mode, drops, inventory, hotbar, crafting, wood tools, chest.
- Heartwood Tree, saplings, compost barrel, dirt, grass spread, first crop, hoe, bucket.
- 2 to 4 players, text chat, persistence, autosave.
- **Done when:** four friends (or one player alone) can grow the island past 100 tiles, harvest a turnip, log off and find everything intact the next day.

### v0.2 Sprout

Build-ready spec: `23-milestone-v0.2-spec.md`. Built in five playable stages (D-052).

- Sieve and meshes, hammer chain, rain barrel, crucible, stone spring, clay, kiln, stone tools.
- Resource orchards and grafting. Sky nets. Tiny helpers. Bonsai pots. Compressed blocks. Mystery pods.
- Land plots. Slabs, stairs, ladders, fences, doors. Beds and sleeping.
- Day and night, calendar, seasons, weather v1 (clear, rain, windy).
- Lighting v1 (D-049): day and night tint, soft drop shadows, glow from light sources at night. Effects trial: a handful of pixelfx effects baked into the atlas (rain, a pickup sparkle, the Blooming), to decide whether to adopt it.
- Almanac v1 with reward satchels and the claim tray. Skills v1. Recipe lookup UI.
- Banked time and the "while you were away" summary.
- The Azalea, Blooming ritual framework, first Blooming with Fern, Bram, Pip and Wren arriving (basic homes and shops only).
- **Done when:** a new player completes the Sprout capstone and triggers the first Blooming guided only by the Almanac.

## Bloom 2

### v0.3 Forge and Kitchen

Build-ready spec: `24-milestone-v0.3-spec.md`. Built in five playable stages and a platform track (D-074).

- Ore pieces, furnace, metals, anvil, Foundry multiblock with casting. Modular tools.
- Farming v2: seasonal crops that rest out of season, greenhouses (D-078), sprinklers, fertilizer, quality, fruit trees, flowers with types and mutations.
- Cooking pillar: stations, freeform ingredient cooking, named recipe discovery, buffs, variety hearts, connected kitchen.
- Pottery, forging and weaving minigames. Storage tiers, drawers, backpacks.
- Fishing v1. Shipping crate and Pels.
- Platforms: Capacitor and Tauri shells, touch controls, gamepad, build mode.
- **Done when:** the game is comfortably playable from first tree to iron on a phone, and a player has discovered 15 dishes.

### v0.4 Town

Build-ready spec: `25-milestone-v0.4-spec.md`.

- Villagers in full: homes, shops, friendship, gifts, schedules, slice-of-life scenes, happiness, jobs. Relationship tiers that open more stock and services, raised mostly by finishing a villager's story (D-097). A welcome token chooses which home a villager moves into, and a Blooming or a boss restocks every shop (D-102).
- Villager stories (their quest chains, Bloom 1 and 2 chapters) with pieces of the island's lore (D-101), and daily requests. Licenses and Merit.
- Each villager's signature weapon: a friend at 4 hearts comes along into a dungeon as a companion (D-099). Tally the Treasurer, the town's cozy tax collector (D-100).
- Community projects, starting with the Town Hearth. Homes and upgrades.
- The cafe. Feasts and shared tables. Order board and sky caravans. Island rating.
- First animals and pets. Decor and furniture sets (first 4), character customization, dyes, signs, photo mode.
- Festivals framework with Sprout Day and the Harvest Fair, tavern and Petal Draughts.
- Combat core (D-071): auto-attack weapons in one slot, four classes (sword, dagger, bow, staff) with every weapon unique (D-098), the dodge roll, health, creatures with behavior trees, death rules. A second zone for the first time: dungeon islands that drift in and dock at the edge (D-070). The Sprout dungeon island joins the Sprout capstone, and the Rootcellar island with Old Mossback ends the Hearth capstone.
- Second Blooming.
- **Done when:** a festival day feels like an event solo and with four players, a villager runs a field alone, and the Hearth capstone is completable.

## Bloom 3

### v0.5 Gale

- Network engine with Torque. Windmill, waterwheel, shafts, belts, kinetic machines.
- Moving contraptions: bearing, piston, pulley. Ready-made carts (engine, rider, cargo, hand) on track the players lay anywhere on one island (D-148).
- Combat mode: auto-attack or aim and attack by hand, per character (D-151). Combat v1: many more unique weapons across the four classes (healing, summoning, books, flasks, swords that throw), made from Gale materials or found in dungeons and on creatures, accessories, more creatures. The roguelike island (D-072), its depth capped by Blooms done.
- Zones: sky-boat, all five anchored biome islands, big enough to explore for hours, each with a dungeon and a boss (D-149, D-153), trapped villagers to rescue (D-152), drifting islands, zone catch-up. Glider and grappling hook. The four Gale villagers arrive during Gale (D-150).
- Sailing the home island: sails, helm, sky chart, sky regions.
- Gale Roost dungeon and the Squall Matron. Weather vane and forecast. Remaining skills.
- Kite and Cloud Fair, Fishing Derby. Third Blooming and the Calling Stones (callings activate in v0.7).
- **Done when:** a mechanical sieve line runs unattended, the island has been sailed to three regions, and the Squall Matron is beaten solo with Assist off.

## Bloom 4

### v0.6 Spark and Signals

- Spark network, generators (dynamo from Torque, stirling, solar), cables and wires on poles with transformers, powered machines, ore processing ladders to 4x, steel, upgrade cards and side configuration (D-205).
- Ducts, pipes, tanks, filters. Signals and logic. Network overlay.
- Multiblocks: Steam Turbine, Storm Engine. Blueprints saved, placed and shared by code. (The greenhouse moved to v0.3, D-078.)
- Cart stations, schedules, the Spark engine cart, rail signals and villagers riding, on home. Lines between islands wait for the airship (D-204).
- The Silent Foundry, a tech island with a dungeon of three floors, the Overseer and Nell to rescue. Volt and Cog (D-206).
- Loot for each player in every dungeon chest, the minimap and atlas with pins, backpack and chest upgrade cards (D-202, D-203, D-208).
- Offline local worlds (host in a Web Worker, IndexedDB storage, upload to online, D-209).
- Spec: `27-milestone-v0.6-spec.md`.
- **Done when:** a logic-controlled ore line runs with no player input, and a local world works with no network.

### v0.7 First Magic

- Florabinding, Brewing, Aspectry (with the Unraveled), Enchanting Lectern, Arcana skill.
- Callings (all eight) with ranks, tools and capstones.
- Rituals with a circle of pedestals, for the magic schools. Gem sockets and loot rarity on found weapons and accessories (D-202). Armor in three slots (D-240).
- Wisteria Reach, a magic island in three rings with a dungeon of three floors, the Unraveled and Wick to rescue. Juniper and Quill (D-233). Canopy's first bud (D-241).
- Spec: `28-milestone-v0.7-spec.md`.
- **Done when:** a flower-powered farm runs without Torque or Spark, a player has completed an infusion, and a solo player has switched between three callings.
- **Built** (all rows, PRs #273 to #306): the scripted solo run plays it from both v0.6 capstones to the first bud in 5 game days (D-272). Waiting on the owner: the visual review, the playtests and the phone check (spec section 16), and the drawings and set pieces still standing in as ramp swaps and engine particles (spec section 17).

### v0.8 Living Things

- Genome engine: crop sticks, crossbreeding, seed stats, resource crops tiers 1 to 5.
- Bees, animal and bee genetics. Artisan goods chain. Cooking v2 (all stations, cafe ratings to five stars).
- Villager workshops chain. Town districts.
- Codex and Museum with set rewards. Void fishing.
- Bug catching (a net, bugs by season and weather, terrariums), the cutting board and rich soil, small decor (jars, globes, hanging signs, ropes, cages, item frames) (D-202).
- The Alchemy Bench, mutation vials and Heirloom Charms (D-283). Resource crops of tiers 1 to 4, tier 5 in v0.11 (D-284). Full Forestry bees with cozy limits (D-275).
- The Overgrown Ark, a life island with a dungeon of three floors, the Hive Mother and Hollis to rescue. Sorrel, Clover, Brie and the Wandering Archivist; Canopy's villager cap rises to 32 (D-274, D-277).
- Spec: `29-milestone-v0.8-spec.md`.
- **Done when:** a new species has been bred, a workshop runs end to end, and a district has formed.
- **Built** (all rows, PRs #309 to #323): the scripted solo run plays it from the first bud through the Husbandry, Agronomy and Culinary capstones, a museum set and the Overgrown Ark (D-313). Waiting on the owner: the visual review, the playtests, the load budgets and the phone check on a quiet machine (D-314), and the drawings and set pieces still standing in as ramp swaps and engine particles (spec section 17).

### v0.9 Deep Magic

- Light and Life first: pixelfx effects on everything built since v0.1, the night sky, and every owed drawing (D-316 to D-318). Then Heartcraft, Stargazing, Spellweaving, Golemcraft and familiars, the Nectar Dynamo, the island Starwatch, Starfall and Hollow Eve, and the second Canopy bud (`30-milestone-v0.9-spec.md`).
- **Done when:** a player has an attunement and a custom spell they use daily, and a golem crew maintains a farm.

### v0.10 Grand Works

- The Archive (D-201): drives and cells, terminals, import and export, storage buses, autocrafting with patterns and crafting cores, echo quartz and the inscriber, wireless terminals and level emitters, a device cap per core tier. Pocket rooms, transmutation, Kindred Shrines.
- Void quarry. Research tree and Study Benches.
- Airship and docks. The Orrery. (Carts and track moved to v0.5, D-148.)
- **Done when:** one terminal reaches every item on the island and the research tree is fully completable.

### v0.11 Far Horizons

- The Underside. Gloaming Wood, Cinder Deep, Halcyon Heights. Realm weaving.
- Delves with tiers. Mounts, waystones, late traversal gear.
- Raids, defenses, gentle bad events. Lore and archaeology.
- Remaining villagers and quest chain steps, remaining festivals and small events.
- Recipe modes (Gentle and Expert override sets). Fourth Blooming.
- **Done when:** all 12 Canopy chapters are completable solo and the fourth Blooming can be triggered.

## Bloom 5

### v0.12 Together

- Visiting with guest permissions and guest book. Friends list and profiles.
- Player market with escrow. Mail with attachments.
- Achievements and titles, leaderboards. Sprig card game.
- Moderation tools, reporting, rate limits reviewed.
- **Done when:** two friend groups can visit each other, eat at each other's cafes and trade through the market.

### v1.0 Full Bloom

- Convergent crafts, ultimate items, the Worldseed, the Hollow Sky finale, the fifth petal, Restored state.
- Tempests. Reseed and Seed Points.
- Forever-game content targets met: 600 or more blocks and decor pieces, 12 furniture sets, 32 villagers with full chains and 10-heart stories, 8 festivals and the small event rotation.
- Full balance pass in all three recipe modes. Onboarding and accessibility passes. Localization-ready strings.
- Lighting and effects polish pass over every zone, machine, spell and festival (D-049).
- Performance and load targets on all three platforms. Save migration tests from every prior version.
- Store builds: PWA, Android, iOS, desktop installers. Credits and licenses.
- **Done when:** the v1.0 success criteria in the vision doc are met and a solo player can go from first tree to Full Bloom.

---

## Standing tracks (every milestone)

- Art: sprites for all new content through the pixel art skill, contact sheet review.
- Audio: music layer and effects for new zones and machines.
- Lighting and effects: each new system ships with its light sources and effects (D-049), inside the client draw call and frame budgets.
- Tests: sim, host integration, content reachability, smoke, solo check.
- Docs: design chapter updated to match what shipped, decisions logged.
- Playtest and a short feedback note per release.

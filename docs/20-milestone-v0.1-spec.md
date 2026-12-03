# 20. Milestone v0.1 "First Tree": Build-Ready Spec

Prerequisite: M0 Foundation is done (see roadmap). This spec is the template for later milestone specs.

## Goal

Two to four friends join a world by invite, stand on a 25 tile island with one tree, and together grow it: gather wood, craft tools, make dirt, bridge outward, plant saplings and a first crop, chat, log off and come back to the same island.

## In scope

Tile world with height, chunk sync, movement, break and place, drops, inventory, crafting, tree growth, compost barrel, grass spread, first crop, chest, chat, persistence.

## Out of scope (do not build yet)

Day and night, seasons, weather, skills, Almanac, villagers, combat, sieving, touch controls polish (keyboard and mouse first, but use the input action layer so touch can be added without refactoring).

## Starter island

- Zone `home`, surface at `z = 8`.
- 5x5 `block.grass` at x 0..4, y 0..4, z 8. Two layers of `block.dirt` beneath (z 7, 6), tapering: 3x3 at z 6. One `block.bedrock_root` at (2, 2, 5) (unbreakable).
- Heartwood Tree at (2, 1): trunk `block.heartwood_log` at z 9, 10, 11, canopy of `block.heartwood_leaves` 3x3 at z 11 and 12 minus corners at z 12.
- `te.azalea_bud` at (2, 3) on z 9 (decorative in v0.1, not breakable).
- Spawn points around (2, 4).
- Everything else is void.

## Content

### Blocks

| Id | Hardness (s) | Tool | Min tier | Drops |
|---|---|---|---|---|
| `block.grass` | 0.6 | shovel | 0 | 1 dirt |
| `block.dirt` | 0.5 | shovel | 0 | 1 dirt |
| `block.farmland` | 0.5 | shovel | 0 | 1 dirt |
| `block.heartwood_log` | 2.0 | axe | 0 | 1 heartwood log |
| `block.heartwood_leaves` | 0.3 | any | 0 | sapling 12%, twig 25%, leaves 100% |
| `block.heartwood_planks` | 1.5 | axe | 0 | 1 planks |
| `block.plank_slab` | 1.0 | axe | 0 | 1 plank slab |
| `block.bedrock_root` | unbreakable | | | |

Tool rule: breaking with the wrong tool kind takes 3x as long and still drops (cozy). Breaking below `minTier` drops nothing. Tool power: hand 1.0, wood 2.0.

### Tile entities

| Id | Components | Notes |
|---|---|---|
| `te.workbench` | processor(station.workbench) | |
| `te.wood_chest` | container(18) | |
| `te.compost_barrel` | container(1 output), custom compost counter | Accepts items tagged `compostable`. 8 compost units make 1 dirt after 10 s |
| `te.sapling` | growable(species.heartwood) | Grows into a tree after 8 real minutes if a 3x3x4 space above is clear, else retries each minute |
| `te.tall_grass` | | Spawns on grass. Break for fiber 60%, turnip seeds 15% |
| `te.crop_turnip` | growable(species.turnip) | 4 stages, 2 real minutes per stage, needs farmland that has been watered since the last stage |
| `te.azalea_bud` | | Decorative |

Compost units: leaves 1, sapling 2, twig 1, fiber 1, turnip 2, tall grass seeds 1.

### Items

`item.heartwood_log`, `item.heartwood_planks`, `item.plank_slab`, `item.twig`, `item.leaves`, `item.sapling`, `item.fiber`, `item.dirt`, `item.turnip_seeds`, `item.turnip`, `item.rope`, `item.workbench`, `item.wood_chest`, `item.compost_barrel`, `item.wood_axe`, `item.wood_shovel`, `item.wood_hoe`, `item.wood_bucket`, `item.wood_bucket_water`.

Stack size 99 except tools (1) and buckets (1). Wood tool durability 120. A worn tool cannot be used and is repaired at the workbench with 1 planks.

### Recipes

| Recipe | Station | Inputs | Output | Time |
|---|---|---|---|---|
| Planks | hand | 1 log | 4 planks | 0 s |
| Twigs | hand | 1 planks | 4 twigs | 0 s |
| Workbench | hand | 4 planks | 1 workbench | 0 s |
| Rope | hand | 3 fiber | 1 rope | 0 s |
| Wood axe | workbench | 3 planks, 2 twigs | 1 | 2 s |
| Wood shovel | workbench | 1 planks, 2 twigs | 1 | 2 s |
| Wood hoe | workbench | 2 planks, 2 twigs | 1 | 2 s |
| Wood bucket | workbench | 3 planks, 1 rope | 1 | 2 s |
| Compost barrel | workbench | 6 planks, 1 plank slab | 1 | 3 s |
| Wood chest | workbench | 8 planks | 1 | 3 s |
| Plank slab | workbench | 3 planks | 6 slabs | 1 s |

### Rules

- **Grass spread:** every 60 s each dirt block with empty air above and an adjacent grass block has a 25% chance to become grass.
- **Tall grass:** every 120 s each grass block with empty air above has a 2% chance to grow tall grass, capped at 1 tall grass per 6 grass blocks.
- **Hoe:** use on grass or dirt with air above to make farmland. Farmland with nothing on it for 5 minutes reverts to dirt.
- **Bucket:** use at the island edge facing void to fill from the clouds (2 s). Use on farmland to water 1 tile (it stays watered until the next growth stage). 4 uses per fill.
- **Leaves decay:** leaves with no log within 4 blocks decay after 20 to 40 s and roll their drops.
- **Tree chopping:** logs are broken one at a time in v0.1.
- **Drops:** item entities drift toward the nearest player within 2 tiles, merge with same-type drops, never leave the island edge, and despawn after 10 minutes (v0.1 only, with a 30 s warning blink).
- **Inventory:** 27 slots plus 9 hotbar. Picking up fills existing stacks first.
- **Reach:** 4 tiles. **Move speed:** 4 tiles per second.

## Systems to build

1. `sim`: world grid and chunk structures, movement and collision with height rules and edge guard, break and place validation, inventory operations, recipe resolution, growables on a scheduled event queue, compost, grass and leaf rules, loot rolls with seeded RNG.
2. `host`: world lifecycle, tick loop, action queue, interest management, dirty tracking, autosave, `Transport` and `Storage` interfaces, in-memory implementations for tests.
3. `server`: `WorldRoom`, join token flow, Postgres `Storage`, world create, invite and join endpoints.
4. `client`: login and world list screens, `WorldScene` with `ChunkRenderer`, entity rendering and interpolation, prediction and reconciliation, targeting with ghost preview and layer keys, HUD (hotbar, toasts, chat), inventory, crafting and container screens.
5. `content`: everything listed above plus strings.
6. Art: all sprites listed in the art checklist below, through the pixel art skill.

## Messages

The v0.1 set in `02-netcode.md`, all implemented.

## Art checklist

Tiles (top and front): grass (3 top variants), dirt, farmland (dry, watered), heartwood log (top rings, bark front), leaves (2 variants), planks, plank slab, bedrock root.
Tile entities: workbench, chest (closed, open), compost barrel (empty, filling, ready), sapling, tall grass (2 frames sway), turnip stages 1 to 4, azalea bud.
Items: one icon each for every item id.
Character: body template with idle, walk and tool-use frames in 4 directions, 3 hair styles, 3 outfits.
UI: panel 9-slice, slot, hotbar highlight, cursor ghost, chat bubble.

## Acceptance tests

Automated (host integration unless noted):

1. Two players break the same log at once. It breaks once, in less time than solo, and exactly one drop exists.
2. A player cannot place a block outside reach, in an occupied cell, or unsupported in open void.
3. Bridge mode: placing dirt in void adjacent to the island at foot level succeeds and extends walkable area.
4. Edge guard: walking into void without Leap does not move the player off the island. With Leap, the player falls and respawns at spawn with inventory intact.
5. Crafting consumes exact inputs and fails atomically when inputs are missing, including under simultaneous chest withdrawals by another player.
6. 8 compost units produce exactly 1 dirt. Overfilling is rejected.
7. A sapling grows into a full tree after the configured time when space is clear, and not when blocked.
8. A turnip advances a stage only if watered. Harvest gives 1 turnip and 1 to 2 seeds.
9. Movement: a client that sends inputs exceeding the speed envelope is snapped back.
10. Save and load round trip: world state, chunks, tile entities and characters are identical after shutdown and restart (deep equality in test).
11. Content reachability (sim): every v0.1 item is obtainable starting from the starter island.
12. Chat messages over the length cap or rate limit are rejected with a reason.

Manual playtest script (4 people, 45 minutes): join by invite, each craft an axe, build one barrel, reach 100 island tiles, plant 4 trees, harvest 4 turnips, disconnect all, rejoin after 10 minutes, verify state.

## Performance checks

- Server tick under 2 ms average with 4 players on the starter island.
- Client holds 60 fps on a mid-range laptop with 16 chunks visible.

## Definition of done

All acceptance tests pass in CI, the manual script succeeds on the deployed environment, no Sentry errors during the playtest, `CHANGELOG.md` and the decisions log are updated, and the v0.2 hardening pass is opened.

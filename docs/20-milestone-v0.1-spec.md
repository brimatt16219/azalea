# 20. Milestone v0.1 "First Tree": Build-Ready Spec

Prerequisite: M0 Foundation is done. This spec is the template for later milestone specs.

Status: **hardened draft, waiting for owner approval.** Nothing in here is built until this document is merged. Section 1 lists the calls the owner should look at first.

All numbers are starting values and live in `packages/content/src/balance.ts` (rules) or in content definitions (per block, item, recipe), never inline.

## Goal

One to four friends join a world by invite, stand on a 25 tile island with one tree, and together grow it: gather wood, craft tools, make dirt, bridge outward, plant saplings and a first crop, chat, log off and come back to the same island.

**Done when:** four friends (or one player alone) can grow the island past 100 tiles, harvest a turnip, log off and find everything intact the next day.

## 1. Calls made in this pass

These are the places where the design docs were silent, disagreed with each other, or disagreed with the code. Each has a recommended answer already written into this spec. Entries marked **owner** change scope or feel and deserve a real look.

| # | Question | Answer in this spec | |
|---|---|---|---|
| 1 | The old spec said "keyboard and mouse first". Rule 6 says every screen works on all three inputs | v0.1 is fully playable with keyboard and mouse, touch, and gamepad. Polish items (build mode, remapping, quick chat wheel, one-handed layout) wait. See section 12 | **owner** (D-044) |
| 2 | A first tree can roll zero saplings (19 percent chance), which would end the world | Two safety nets: a pity counter on the sapling roll, and a gift from the Azalea bud when the world has no way left to get a tree or dirt. See section 6.9 | **owner** (D-045) |
| 3 | With one tree and an 8 minute sapling, a group of four has nothing to do for the first 8 minutes | Sapling time lowered to **4 minutes** for v0.1. Later Blooms add other things to do and can raise it again | **owner** |
| 4 | Chunk rendering technique (D-034 left it to this spec) | Row strips drawn through the normal quad batch. See section 11.2 | D-043 |
| 5 | `emote`, daily backups, the profanity filter and per-client view filtering are in the netcode chapter but not in the v0.1 scope line | Deferred. v0.1 has one small zone that every player can see whole. See "Out of scope" | **owner** (D-047) |
| 6 | What ticks while a world is empty | Nothing. The 60 second linger keeps the world in memory but frozen. Banked time arrives in v0.2 | D-046 |
| 7 | A crash between two separate writes could duplicate or lose items | Each save is one database transaction | D-046 |
| 8 | Wrong tool: `04-world.md` says the right tool is needed for drops, the old spec says wrong tool is slower and still drops | Slower and still drops (cozy). `04-world.md` is corrected in the same PR | |
| 9 | Watered farmland needs to be stored somewhere | A second block, `block.farmland_wet`. No engine change | |
| 10 | The compost barrel was "custom" | A generic `accumulator` component, reusable later (rain barrel, feed trough) | |
| 11 | Breaking something that holds things | A chest must be empty to be picked up. A barrel can be picked up when its output is empty, and partly filled compost is lost (at most 7 units, said in the prompt) | |
| 12 | `item.leaves` | Placeable as a block. Placed leaves do not decay unless a log is later removed near them | |
| 13 | Tool repair and crafting time | Crafting takes the inputs at once and hands over the result when the time is up. Walking away does not cancel it. One job per player | |
| 14 | Looks | Hair and outfit are picked at random for a new character and can be changed from the bag screen | |
| 15 | Home island size | 48x48 columns centered on the starter island, as `04-world.md` says for Bloom 1 | |

## 2. Scope

**In:** tile world with height, chunk sync, movement with prediction and edge guard, break and place, bridge mode, drops, inventory and hotbar, hand and workbench crafting, wood tools and repair, tree growth, compost barrel, grass spread, tall grass, hoe, bucket, turnips, chest, text chat, persistence and autosave, basic touch and gamepad play.

**Out (do not build yet):** day and night, seasons, weather, skills, Almanac, villagers, combat, health and energy, sieving, banked time, Pels, build mode, control remapping, emotes, world backups, profanity filter, per-client view filtering, offline local worlds, a second zone.

## 3. World model

### 3.1 Coordinates

- Cells are `(x, y, z)`: x east, y south, z up, all integers. `z` is 0 to 15.
- Chunk = 16 x 16 columns x 16 layers. `cx = floor(x / 16)`, `cy = floor(y / 16)`. Negative coordinates are normal.
- Zone `home` is bounded to columns `-22 <= x <= 25`, `-22 <= y <= 25` (48x48, centered on the starter island). That is 9 chunks (`cx`, `cy` in -2..1 hold land, requests outside are refused).
- Heights for standing are measured in **half layers** `h`. The top of a cube at layer `z` is `h = 2z + 2`. The top of a slab at layer `z` is `h = 2z + 1`.

### 3.2 Chunk bytes

Used for both the wire and the database, so there is one codec (in `packages/sim`, pure).

```
u8   format version (1)
u16  palette length P            (entry 0 is always "empty" and is not written)
P-1 x { u8 length, utf8 bytes }  block ids for palette entries 1..P-1
u16  run count R
R x  { u16 run length, u16 palette index }   cells in order i = (z * 16 + y) * 16 + x
```

Runs must add up to exactly 4,096 cells. A decoder rejects anything else. A chunk that is entirely empty is not stored and is sent as zero bytes.

### 3.3 Tile entities

- A tile entity sits in one air cell, on top of a cube. Its identity is its cell, so there are no tile entity ids. All v0.1 footprints are 1x1.
- Saved and sent as `{ def, x, y, z, state }`. `state` holds one entry per component that has state:

```ts
type TileEntityState = {
  container?: { slots: (ItemStack | null)[] };
  accumulator?: { units: number; readyAtTick: number | null; output: ItemStack | null };
  growable?: { stage: number; thirsty: boolean };
};
```

- Public state (sent to everyone with the chunk): `accumulator.units`, whether `readyAtTick` is set, whether `output` is set, and all of `growable`. Container contents go only to players who have the container open.

### 3.4 World and character state

```ts
interface WorldState {            // saveVersion 2
  saveVersion: number; seed: number; rngState: number;
  time: { tick: number };         // advances only while at least one player is connected
  zones: Record<ZoneId, ZoneMeta>;
  pity: Record<string, number>;   // "block.heartwood_leaves>item.sapling" -> misses so far
}
interface ZoneMeta {
  template: ZoneTemplateId;                       // "zone.home_start"
  bounds: { minX: number; minY: number; maxX: number; maxY: number };
  spawn: { x: number; y: number; h: number };
  events: ScheduledEvent[];                       // section 6.1
  drops: Drop[];                                  // section 6.6
  nextDropId: number;
}
interface CharacterState {        // one per (world, profile)
  profileId: string; name: string;
  appearance: { hair: 0 | 1 | 2; outfit: 0 | 1 | 2 };
  zoneId: ZoneId; pos: { x: number; y: number; h: number };
  inventory: (ItemStack | null)[];                // 36 slots: 0 to 8 hotbar, 9 to 35 bag
  selected: number;                               // 0 to 8
  activity: { kind: "craft"; recipe: RecipeId; count: number; endsAtTick: number }
          | { kind: "fill"; slot: number; endsAtTick: number } | null;
}
interface ItemStack { item: ItemId; count: number; inst?: { durability: number } | { charges: number } }
```

Fields from `03-data-model.md` that belong to later systems (health, skills, Pels, quests, weather) are added by the milestones that bring them.

Migration `1 -> 2` (`packages/host/src/migrations`, with a test): adds `zones` and `pity`. A world with no chunks for `home` gets the starter island generated on first load, so every M0 world becomes a v0.1 world.

### 3.5 Starter island

Generated by `sim/worldgen` from template `zone.home_start`. Fixed, not random.

- 5x5 `block.grass` at x 0..4, y 0..4, z 8. 5x5 `block.dirt` at z 7. 3x3 `block.dirt` at x 1..3, y 1..3, z 6. One `block.bedrock_root` at (2, 2, 5).
- Heartwood Tree with its trunk at (2, 1): `structure.heartwood_tree` placed at z 9 (section 5.4).
- `te.azalea_bud` at (2, 3, 9).
- Spawn at (2.5, 4.5), `h = 18`. Players who would overlap are nudged along the south row.
- Everything else is void.

## 4. Engine extensions to `packages/content`

Generic additions to the Zod schemas, made before any v0.1 content is written (rule 3).

| Where | Addition | Used by |
|---|---|---|
| `LootTable` roll | `pity?: number` (guaranteed after this many misses in a row, counted per world) | Sapling roll |
| `ItemDef.tool` | `repair?: { item: ItemId; count: number }` | Wood tools |
| `ItemDef` | `charges?: { max: number; emptyItem: ItemId }` | Filled bucket |
| `ItemDef` | `use?: { kind: "till" } \| { kind: "fill"; becomes: ItemId } \| { kind: "water" }` (what secondary does with this item in hand) | Hoe, buckets |
| `TileEntityDef` | `blocksMovement: boolean` | All |
| `TileEntityDef` | `placeOn?: Tag[]` (tags the block below must have, default any cube) | Sapling, seeds |
| `TileEntityDef` | `breakable?: { hardness; tool; minTier; drops: LootTable; requiresEmpty?: boolean }` (absent means it cannot be broken) | All |
| `ComponentDef` | `{ kind: "accumulator"; values: Record<ItemId, number>; threshold: number; timeSec: number; output: { item: ItemId; count: number } }` | Compost barrel |
| New `SpeciesDef` | `{ id; kind: "tree"; growSec; retrySec; structure: StructureId }` or `{ id; kind: "crop"; stages; stageSec; needsWater; harvest: LootTable; unripeDrops: LootTable }` | Sapling, turnip |
| New `StructureDef` | `{ id; cells: { dx; dy; dz; block: BlockId }[] }` | Tree shape |
| New `ZoneTemplateDef` | `{ id; bounds; spawn; fills: boxes of one block; structures; tileEntities; giftsBeside?; gifts: { item; whenNone }[] }` | Starter island, safety nets (6.9) |
| `BlockDef` | `becomes?: { hoe?: BlockId; water?: BlockId; dry?: BlockId; idle?: { block: BlockId; sec: number }; spread?: BlockId }` | Grass, dirt, farmland |
| `BlockDef` | `sprouts?: TileEntityId` (what may grow on top by itself) | Tall grass on grass |
| `BlockDef` | `unbreakable?: boolean` | Bedrock root |
| `BlockDef` | `sprite` is a base id with faces `<sprite>.top` and `<sprite>.front`. `faces?: { top?; front? }` borrows another block's art | Farmland uses the dirt front |

`content:validate` gains: every structure, species and template reference exists, every accumulator value points at a real item, every `becomes` target exists, and the reachability check learns three new sources (loot from breakable tile entities, accumulator outputs, crop harvests).

## 5. Content

### 5.1 Blocks

| Id | Hardness (s) | Tool | Min tier | Shape | Tags | Drops |
|---|---|---|---|---|---|---|
| `block.grass` | 0.6 | shovel | 0 | cube | `soil`, `grass` | 1 dirt |
| `block.dirt` | 0.5 | shovel | 0 | cube | `soil` | 1 dirt |
| `block.farmland` | 0.5 | shovel | 0 | cube | `farmland` | 1 dirt |
| `block.farmland_wet` | 0.5 | shovel | 0 | cube | `farmland`, `wet` | 1 dirt |
| `block.heartwood_log` | 2.0 | axe | 0 | cube | `log`, `wood` | 1 heartwood log |
| `block.heartwood_leaves` | 0.3 | any | 0 | cube | `leaves` | leaves 100%, twig 25%, sapling 12% (pity 10) |
| `block.heartwood_planks` | 1.5 | axe | 0 | cube | `wood` | 1 planks |
| `block.plank_slab` | 1.0 | axe | 0 | slab | `wood` | 1 plank slab |
| `block.bedrock_root` | cannot be broken | | | cube | | |

All are solid with a walkable top. `becomes`: grass and dirt turn into farmland with a hoe. Dirt spreads to grass. Farmland turns wet with water, wet turns dry when a crop drinks, and either turns to dirt after 300 s with nothing on it.

Tool tiers: 0 hand, 1 wood. Tool power: hand 1.0, wood 2.0.

### 5.2 Tile entities

| Id | Components | Blocks movement | Place on | Break (hardness, tool) | Drops |
|---|---|---|---|---|---|
| `te.workbench` | processor(`station.workbench`) | yes | any cube | 1.0, axe | 1 workbench |
| `te.wood_chest` | container(18) | yes | any cube | 1.0, axe, must be empty | 1 wood chest |
| `te.compost_barrel` | accumulator (below) | yes | any cube | 1.0, axe, output must be empty | 1 compost barrel |
| `te.sapling` | growable(`species.heartwood`) | no | `soil` | 0.2, any | 1 sapling |
| `te.tall_grass` | | no | `grass` | 0.2, any | fiber 60%, turnip seeds 15% |
| `te.crop_turnip` | growable(`species.turnip`) | no | `farmland` | 0.2, any | by stage (5.4) |
| `te.azalea_bud` | | yes | | cannot be broken | |

Compost accumulator: threshold 8 units, 10 s, output 1 dirt. Values: leaves 1, twig 1, fiber 1, turnip seeds 1, sapling 2, turnip 2.

### 5.3 Items

| Id | Stack | Notes |
|---|---|---|
| `item.heartwood_log`, `item.heartwood_planks`, `item.plank_slab`, `item.dirt`, `item.leaves` | 99 | Place their block (`item.dirt` places `block.dirt`) |
| `item.twig`, `item.fiber`, `item.rope`, `item.turnip` | 99 | |
| `item.sapling` | 99 | Places `te.sapling` |
| `item.turnip_seeds` | 99 | Places `te.crop_turnip` |
| `item.workbench`, `item.wood_chest`, `item.compost_barrel` | 99 | Place their tile entity |
| `item.wood_axe`, `item.wood_shovel` | 1 | Tool, tier 1, power 2.0, durability 120, repair 1 planks |
| `item.wood_hoe` | 1 | Same, `use: till` |
| `item.wood_bucket` | 1 | `use: fill` |
| `item.wood_bucket_water` | 1 | `use: water`, 4 charges, empties into `item.wood_bucket` |

### 5.4 Species and structures

- `species.heartwood`: tree, `growSec` 240, `retrySec` 60, structure `structure.heartwood_tree`.
- `structure.heartwood_tree`, relative to the sapling cell: logs at dz 0, 1, 2. Leaves at dz 2 in the 8 cells around the trunk. Leaves at dz 3 in a plus shape (center and 4 sides). 3 logs and 13 leaves, the same shape as the starter tree.
- `species.turnip`: crop, 4 stages, `stageSec` 120, needs water. Harvest at stage 4: 1 turnip and 1 to 2 turnip seeds. Broken earlier: 1 turnip seeds.

### 5.5 Recipes

| Id | Station | Inputs | Output | Time |
|---|---|---|---|---|
| `recipe.planks` | hand | 1 log | 4 planks | 0 s |
| `recipe.twigs` | hand | 1 planks | 4 twigs | 0 s |
| `recipe.workbench` | hand | 4 planks | 1 workbench | 0 s |
| `recipe.rope` | hand | 3 fiber | 1 rope | 0 s |
| `recipe.wood_axe` | workbench | 3 planks, 2 twigs | 1 | 2 s |
| `recipe.wood_shovel` | workbench | 1 planks, 2 twigs | 1 | 2 s |
| `recipe.wood_hoe` | workbench | 2 planks, 2 twigs | 1 | 2 s |
| `recipe.wood_bucket` | workbench | 3 planks, 1 rope | 1 | 2 s |
| `recipe.compost_barrel` | workbench | 6 planks, 1 plank slab | 1 | 3 s |
| `recipe.wood_chest` | workbench | 8 planks | 1 | 3 s |
| `recipe.plank_slab` | workbench | 3 planks | 6 slabs | 1 s |

### 5.6 Balance values (`balance.ts`)

```ts
player:  { moveSpeed: 4, reach: 4, bodyHalfWidth: 0.3, headroomCells: 2,
           maxStepUpHalf: 1, maxHopDownHalf: 6, softLandingHalf: 2,
           landingPauseSec: 0.2, leapLandingPauseSec: 0.4, respawnSec: 1.5,
           disconnectGraceSec: 30 },
tools:   { handPower: 1, wrongToolFactor: 3 },
inventory: { hotbarSlots: 9, bagSlots: 27 },
drops:   { magnetRadius: 2, pickupRadius: 0.5, magnetSpeed: 6, mergeRadius: 1,
           despawnSec: 600, blinkSec: 30, ownDropDelaySec: 2 },
breaking: { forgetSec: 2 },
rules:   { grassSpreadEverySec: 60, grassSpreadChance: 0.25,
           tallGrassEverySec: 120, tallGrassChance: 0.02, tallGrassPerGrass: 6,
           leafDecayMinSec: 20, leafDecayMaxSec: 40, leafLogRange: 4,
           giftEverySec: 60 },
bucket:  { fillSec: 2 },
chat:    { maxLength: 200, historyOnJoin: 50, keptLines: 200 },
net:     { patchHz: 10, interpolationMs: 100, maxInputDtMs: 100, inputCreditCapMs: 250,
           speedStrikes: 3, speedStrikeWindowSec: 5 },
```

### 5.7 Balance check (so the done line is reachable)

- One tree gives 3 logs and 13 leaves. One log is 4 planks, 4 plank blocks, 8 slabs, or 16 twigs (2 dirt through the barrel). A tree fully composted is about 8 dirt.
- First tree: 12 planks. Workbench (4), axe (3 and 1 for twigs), shovel (1), leaving 3. The barrel (9 planks) needs the second tree.
- Going from 25 to 100 tiles needs 75 walkable columns: about 10 logs as slabs, or about 10 trees as dirt.
- Saplings: 13 leaves at 12 percent with pity 10 gives at least 1 and about 1.7 a tree, so the grove grows by about 1.7 times every 4 minutes. A solo player passes 100 tiles in well under 45 minutes.
- Turnip: tall grass appears about once every 4 minutes on the starter island, 15 percent of those give seeds, and a turnip takes 6 minutes and 3 waterings. Expect the first turnip around 30 to 40 minutes in. This is slow on purpose for now and is the first thing to watch in the playtest.

## 6. Rules (`packages/sim`)

Every rule here is a pure function with a unit test. Randomness comes from the world's seeded generator. Iteration order is always fixed (chunks sorted by `cy`, `cx`, cells by index) so two runs with one seed match.

### 6.1 Scheduled events

```ts
interface ScheduledEvent { atTick: number; key: string; kind: EventKind; x?: number; y?: number; z?: number; profileId?: string }
```

- One queue per zone, ordered by `atTick`, then by insertion. Saved with the zone.
- Keys are unique. Scheduling a key that exists replaces it. Events can be cancelled by key.
- Each tick, due events run in order, then breaking progress is added, then drops move. An event checks the world again when it runs and does nothing if the world no longer fits (the leaf is gone, the farmland has a crop).
- Kinds in v0.1: `grow` (key `grow:x,y,z`), `leafDecay` (`leaf:x,y,z`), `idle` (`idle:x,y,z`, a block with `becomes.idle` left alone), `accumulatorDone` (`acc:x,y,z`), `activityDone` (`activity:profileId`), and three repeating rule ticks `grassSpread`, `sprout` and `gift` (keys `rule:...`). Drops carry their own `despawnAtTick` and need no event.
- Seconds become ticks by rounding `sec * 20`, with a minimum of 1.
- The rules live in `packages/sim/src/game`. The entry point is `stepGame(state, action, ctx) -> { state, events, reject? }`. A refused action returns the state it was given, untouched.

### 6.2 Movement

`stepMovement(body, input, grid) -> body`, shared by host and client.

- `input = { dx, dy, leap, dtMs }`. `dx` and `dy` are each -1, 0 or 1. Diagonals are normalized. `dtMs` is 1 to 100.
- The body is a square 0.6 wide (v0.5: a shallow box, see D-169). Moves are resolved on x, then on y, so players slide along walls.
- For a column, the **standing surface** seen from height `h` is the highest walkable top at or below `h + maxStepUpHalf`. It only counts if the 2 cells above it are clear, and the way to it is clear too (nothing solid between it and the top of the body). If something is in that space the column is a **wall**. A tile entity that blocks movement fills its own cell like a cube. A block floating at body height over the void is also a wall, not a fall.
- The column under the body's **center** decides the new height. A move is allowed if that column's surface is between `h - 6` and `h + 1`. Columns touched only by the body's corners block the move if they hold something solid above `h + 1` at body height, and are otherwise ignored (so a player can lean 0.3 over an edge). A column the body was already leaning over never blocks, so a body can always move away from what it touches.
- Dropping more than 2 half layers adds a 0.2 s landing pause (no movement). Pauses and falls are counted down by the time in the player's own inputs, so the client keeps sending inputs (with no direction if none is held) until both are over. That keeps prediction exact.
- **Edge guard:** a center column with no surface, or one lower than `h - 6`, blocks the move. With `leap` held the move is allowed. Landing on a lower surface is always safe (0.4 s pause). No surface means a fall into the void.
- **Void fall:** the player is placed at the zone spawn after 1.5 s with everything they carry. Nothing is lost in v0.1.
- If the block under a player is removed, the same rules apply on the next tick with `leap` treated as held.
- Going up needs a slab step: ground, slab (`+1`), full block (`+2`).

### 6.3 Reach and targets

A cell is in reach when the distance from the player's center to the cell's center on the x, y plane is at most `reach + 0.5`, and the cell's layer is within 4 of the player's feet. No line of sight is needed. Every action below checks reach on the host.

### 6.4 Breaking

- `breakStart { x, y, z }` targets the tile entity in that cell if there is one, otherwise the block.
- A player breaks one thing at a time. A new `breakStart` replaces the old one. `breakCancel`, leaving reach, changing the held slot or disconnecting stops it.
- Each tick, a target gains `sum over its breakers of power / (hardness * factor) / 20`. `power` is the held tool's power, or hand power when the held item is not a tool or is worn out. `factor` is 3 when the target needs a tool kind the breaker is not holding, otherwise 1. A target that wants `any` never has the factor, so any tool in hand speeds it up (leaves and plants) without wearing.
- At 1.0 the target is removed, drops are rolled once, and every breaker whose tool kind matched loses 1 durability. A tool at 0 durability stays in the bag, counts as a bare hand, and shows as worn.
- Drops appear in the middle of the broken cell and settle onto whatever is below. A ripe crop is the exception: its harvest goes straight to the breaker (the first by profile id if several).
- Drops roll if the best tier among the breakers is at least `minTier` (always true in v0.1).
- A target nobody has touched for 2 s loses its progress.
- Refused: bedrock root, the bud, a chest with anything in it, a barrel with output waiting, and a block with a movement-blocking tile entity on top (`supports_something`). A block with a small tile entity on top (sapling, tall grass, crop) can be broken, and the thing on top pops with its own drops.
- Removing a log schedules decay checks (6.8). Removing farmland or a crop updates the idle timer (6.7).

### 6.5 Placing

`place { slot, x, y, z }`. The item in `slot` must have `places`.

- The cell must be inside the zone bounds, empty (no block, no tile entity), and in reach.
- **Block:** must share a face with an existing block. No player's body may overlap the cell if the block is solid.
- **Tile entity:** the cell below must be a cube with a walkable top, carrying one of the `placeOn` tags if the definition has any. No player may overlap it if it blocks movement.
- On success one item is taken, the cell is set, and timers start (sapling `grow`, crop stage, farmland idle cancelled).
- "Bridge mode" is only how the client picks the cell (section 11.3). The host applies the same rules to every placement.

### 6.6 Inventory, drops and containers

- 36 slots. Slots 0 to 8 are the hotbar. `selectSlot { slot }` sets the held item, which other players can see.
- **Adding items** fills matching stacks first (lowest slot first), then the first empty slot. Items with `inst` never stack.
- `moveItem { from, to, count }` where a side is `{ c: "inv" | "container", slot }`. `container` always means the one container the player has open, so no cell is sent. `slot: -1` on the `to` side means "wherever it fits" (used by tap to transfer, only between the two sides) and moves as much as fits. Moving onto the same item merges up to the stack size. Moving a whole stack onto a different item swaps. Anything else is refused. A container must be open for that player.
- `dropItem { slot, count }` makes a drop at the player's feet. The dropper cannot pick it up for 2 s.
- **Drops** are `{ id, stack, x, y, h, despawnAtTick, heldFrom? }`, where `stack` is an `ItemStack` and `heldFrom` names the dropper and the tick their 2 s wait ends. A new drop joins a same-item drop within 1 tile (not tools, not hand-dropped ones). Drops rest on the highest walkable top at or below them, or hover where they are over the void. They drift at 6 tiles a second toward the nearest connected player within 2 tiles (and within 4 layers) who has room, and are picked up at 0.5 tiles. A player with room for only part of a drop takes that part. They never move past a walkable edge: a drop only enters a column that has ground no more than one layer above it. They blink for their last 30 s and are removed at 600 s (v0.1 only). Time only counts while someone is connected.
- **Containers:** `interact open` on a chest sends its contents and marks it open for that player. It closes on `containerClose`, on leaving reach, or on disconnect. Several players can have one chest open. Every change goes to all of them.

### 6.7 Crafting, tools and farming

- `craft { recipeId, count, x?, y?, z? }`. `count` is 1 to 99. Station recipes need the cell of a tile entity with that station, in reach. All inputs for all `count` are taken from the player's inventory at once, or nothing happens. The outputs must fit in the inventory as it will be after the inputs leave, or it is refused (`inventory_full`).
  - Time 0: outputs are added in the same tick.
  - Otherwise the player gets an activity ending after `count * timeSec`. Outputs are added when it ends, even if the player has walked off. If they no longer fit, the rest becomes a drop at the player's feet. If the character leaves the world first (the `leave` action, after the disconnect grace), the outputs are handed over at that moment, so the saved character has them.
  - One activity at a time (`busy`).
- `repair { slot, x, y, z }` at a workbench: takes the tool's repair cost and sets durability to full. Refused if the tool is already full.
- **Hoe** (`interact till`): a block with a `becomes.hoe` target and nothing solid above becomes farmland. A small tile entity on top pops. Costs 1 durability. Starts the idle timer.
- **Idle farmland:** farmland with no tile entity on it for 300 s becomes dirt. Planting cancels the timer. Harvesting or breaking the crop restarts it.
- **Bucket fill** (`interact fill`): the target column must be inside reach and hold no block at any layer. Starts a 2 s activity. When it ends, if the bucket is still in that slot it becomes a water bucket with 4 charges.
- **Bucket water** (`interact water`): dry farmland in reach becomes wet. 1 charge. At 0 the item becomes the empty bucket. If the crop on it was thirsty, it advances at once.
- **Crops:** planting schedules `grow` after 120 s. When it runs: wet farmland below means the stage goes up by 1, the farmland dries, and the next `grow` is scheduled unless the crop is ripe. Dry farmland means the crop is marked thirsty and waits for water. Stage 1 to stage 4 takes 3 waterings and at least 6 minutes.
- **Harvest** (`interact harvest`, or breaking it): a ripe crop gives its harvest drops straight into the player's inventory (overflow becomes drops) and is removed.
- **Compost** (`interact deposit` with a compostable item held): adds as many of the held stack as fit without going over 8 units. An item whose value does not fit is refused (`not_empty`). At 8 units the barrel schedules `accumulatorDone` after 10 s, which sets the output to 1 dirt and the units to 0. No deposits while it is working or holds output. `interact collect` moves the output to the player's inventory.

### 6.8 Trees, leaves and grass

- **Sapling:** `grow` runs after 240 s. The tree appears if every cell of the structure (other than the sapling's own) is empty, inside bounds and at most layer 15, and no player overlaps any cell of it. Otherwise it tries again every 60 s.
- **Leaf decay:** when a log is removed, every leaf block within 4 cells (largest of the three axis distances) that now has no log within 4 gets a `leafDecay` event 20 to 40 s out. When it runs and there is still no log in range, the leaf is removed and rolls its drops as drops on the ground. Placed leaves are never checked unless a log is removed near them.
- **Grass spread:** every 60 s, each dirt block with an empty cell above and a grass block on one of its 4 sides at the same layer has a 25 percent chance to become grass.
- **Tall grass:** every 120 s, if the zone has fewer than `floor(grassCount / 6)` tall grass, each grass block with an empty cell above and no player on it has a 2 percent chance to grow one, stopping at the cap.
- **Tree chopping:** logs break one at a time. Floating logs and leaves stay where they are.

### 6.9 Safety nets (pillar 2, rule 5)

- **Pity:** the sapling roll on leaves has `pity: 10`. The world counts misses in a row for that roll. After 10 misses the next one succeeds. Every tree has 13 leaves, so every tree gives at least one sapling.
- **Bud gift:** every 60 s the host checks the zone. Each gift is one item dropped beside the Azalea bud with a small sparkle (on the first of its south, east, west and north sides that has ground, otherwise hovering just south of it).
  - A sapling, if there are no leaf blocks, no planted saplings, no sapling drops, and no sapling in any connected player's inventory or any chest.
  - A dirt, if there are no blocks tagged `soil` or `farmland`, no dirt drops, and no dirt in any connected player's inventory, any chest or any barrel's output.
- Only the bud and the bedrock root cannot be broken. A group can dig up the whole starter island and still recover from the bud, because a block can always be placed against the bedrock root.

## 7. Network protocol (`packages/protocol`, version 2)

Every payload is a strict Zod object. Integers are checked for range (cells inside the zone bounds, slots 0 to 35, counts 1 to 99). Messages that change something carry `seq` so a refusal can be matched.

### 7.1 Client to server

| Message | Payload | Rate class |
|---|---|---|
| `ping` | `seq` | action |
| `input` | `seq, dx, dy, leap, dtMs` | move |
| `requestChunks` | `zoneId, coords[{cx, cy}]` (at most 16) | chunks |
| `selectSlot` | `slot` | action |
| `breakStart` | `seq, x, y, z` | action |
| `breakCancel` | | action |
| `place` | `seq, slot, x, y, z` | action |
| `interact` | `seq, verb, x, y, z` with verb `open`, `till`, `fill`, `water`, `harvest`, `deposit`, `collect` | action |
| `containerClose` | | action |
| `craft` | `seq, recipeId, count, x?, y?, z?` | action |
| `repair` | `seq, slot, x, y, z` | action |
| `moveItem` | `seq, from, to, count` | action |
| `dropItem` | `seq, slot, count` | action |
| `setAppearance` | `hair, outfit` | action |
| `chat` | `seq, text` | chat |

Rate classes (token buckets per player): move 40 burst and 30 a second, action 20 and 10, chunks 16 and 4, chat 5 and 0.5. The numbers are in `balance.net.rates`, and the class of each message is `RATE_CLASS` in the protocol package.

Details the schemas settle: cells are checked against the widest bounds of any zone template (the host checks the actual zone). A `moveItem` side is `{ c: "inv" | "container", slot }`, and only the `to` side may use slot -1. A `craft` sends `x, y, z` together or not at all. A `chat` text may be up to 2,000 characters on the wire, so the host can refuse a long line with `chat_too_long` instead of `bad_message`.

### 7.2 Server to client

| Message | Payload |
|---|---|
| `welcome` | `protocolVersion, sessionId, profileId, worldId, zoneId, bounds, tick, character { inventory, selected, appearance, activity }, chat[]` |
| `chunk` | `zoneId, cx, cy, bytes, tileEntities[]` (`bytes` is a `Uint8Array`, tile entities in their public form) |
| `blockDelta` | `zoneId, changes[{ x, y, z, block }]` (`block` is an id or null), batched per tick |
| `tileEntityDelta` | `zoneId, changes[{ x, y, z, def, state } or { x, y, z, removed: true }]`, batched per tick. `state` is the public form: `accumulator { units, working, hasOutput }` and `growable { stage, thirsty }`, never container contents |
| `inventoryDelta` | `container ("inv" or { x, y, z }), slots[{ slot, stack }]` |
| `containerOpen` | `x, y, z, slots[]` |
| `containerClosed` | `x, y, z` |
| `event` | `kind, data`. Kinds: `toast { text }` (a string key), `pickup { item, count }`, `activity { activity or null }`, `respawn {}`, `saveTrouble { ok }`, `gift { item, x, y, z }` (the bud's cell, for the sparkle) |
| `chat` | `from { profileId, name }, text, ts` |
| `pong` | `seq` |
| `reject` | `seq?, reason` |

### 7.3 Synced state (Colyseus Schema, patched at 10 Hz)

```
WorldRoomState { players: map<PlayerState>, drops: map<DropState>, tick: uint32 }
PlayerState    { profileId, name, isGuest, x: float32, y: float32, h: int8,
                 facing: uint8, action: uint8 (idle, walk, tool, falling),
                 held: string, hair: uint8, outfit: uint8, lastSeq: uint32 }
DropState      { item: string, count: uint16, x: float32, y: float32, h: int8, blink: boolean }
```

`facing` is an index into `down, up, left, right` and `action` into `idle, walk, tool, falling` (`FACINGS` and `PLAYER_ACTIONS` in the protocol package). `held` is an item id, or an empty string. Drops are keyed by their id. A drop's `count` is 16 bits because same-item drops merge and a pile can pass 255.

Every connected player sees all of it. The zone is 48x48, so there is nothing to filter yet.

### 7.4 Refusal reasons

Kept from M0: `protocol_mismatch`, `bad_message`, `rate_limited`, `world_full`, `not_allowed`, `signed_in_elsewhere`. New: `too_far`, `blocked`, `no_support`, `out_of_bounds`, `not_empty`, `supports_something`, `missing_items`, `inventory_full`, `busy`, `wrong_target`, `too_fast`, `chat_too_long`. Each has a warm one-line string in `strings/en.ts`. Most show as a small toast, movement and chunk refusals show nothing.

### 7.5 Movement sync

- The client steps its own body every 50 ms with `stepMovement`, sends the same input, and keeps unacknowledged inputs. It sends an input every step while a direction is held, and also while a landing pause or a fall is running.
- The host gives each player input credit: real elapsed milliseconds, capped at 250. Each input spends `dtMs`. An input with no credit is dropped and counts as a strike. 3 strikes in 5 s sends `reject { reason: "too_fast" }`.
- `lastSeq` in the player's state acknowledges inputs. On each patch the client resets to the host's position and replays what is not yet acknowledged.
- Other players are drawn 100 ms in the past, interpolated between patches.

### 7.6 Chat

One channel. Text is trimmed, must be 1 to 200 characters, and control characters are removed. The host stamps the name and time. The last 200 lines per world are kept, and the last 50 are sent on join. Over the length cap or rate limit is refused with a reason.

## 8. Host (`packages/host`)

- **Join:** loads or creates the character. A new character gets a random look and the spawn position. A returning one is placed at its saved position, or at spawn if that spot is no longer standable.
- **Disconnect:** the character stays for 30 s (it cannot be pushed or harmed, there is nothing to harm it yet), then leaves. Reconnecting inside the window resumes it. In the synced players map a waiting character is keyed `away:<profileId>` instead of a session id, so lobbies can leave it out. A second session for the same profile takes over the character and the first is closed with `signed_in_elsewhere`.
- **Empty world:** when the last player leaves, every character still waiting out a disconnect leaves with them, the host saves and stops stepping the simulation. The 60 s linger from M0 keeps it in memory. A player joining inside the linger resumes from the same tick, and no time is owed for the wait.
- **Chunk subscriptions:** a player is subscribed to every chunk they have requested. Deltas go to subscribers only.
- **Dirty tracking:** per chunk (blocks), per chunk (tile entities), per character, plus world state. A save writes only what changed.
- **Storage interface** (replaces the M0 one, `02-netcode.md` updated to match):

```ts
interface Storage {
  loadWorld(worldId): Promise<WorldSave | null>;       // state, all chunks and tile entities of all zones
  saveWorld(worldId, delta: SaveDelta): Promise<void>; // one transaction: state, changed chunks, removed chunks, changed characters
  loadCharacter(worldId, profileId): Promise<CharacterState | null>;
  appendChat(worldId, line): Promise<void>;
  loadChat(worldId, limit): Promise<ChatLine[]>;
}
```

- **Shared state:** the host hands the transport one whole view (tick, players, drops) every second tick, and at once when someone joins or leaves. The transport works out what changed.
- **Saving:** the host schedules its own saves (the room has no save timer): every 60 s while players are connected, when the last player leaves, and on shutdown. Every character in the world is written with each save. A failed save keeps its delta, merges it into the next one, and retries with backoff (1, 2, 4, up to 30 s). After 5 minutes of failures everyone gets a `saveTrouble` event, and again when saving recovers.

## 9. Server and database

New migration (with pgTAP tests, run in CI):

```sql
chunks        (world_id uuid, zone_id text, cx int, cy int, data bytea not null, updated_at timestamptz,
               primary key (world_id, zone_id, cx, cy))
tile_entities (world_id uuid, zone_id text, cx int, cy int, data jsonb not null,
               primary key (world_id, zone_id, cx, cy))
characters    (world_id uuid, profile_id uuid, data jsonb not null, updated_at timestamptz,
               primary key (world_id, profile_id))
chat_log      (id bigint generated always as identity primary key, world_id uuid, ts timestamptz,
               profile_id uuid, name text, body text check (char_length(body) between 1 and 200))
```

- All four reference `worlds` with `on delete cascade`, have Row Level Security on, and have **no** policies for clients. Only the server reads and writes them. `characters` and `chat_log` also reference `profiles` with `on delete cascade`. A `tile_entities` row holds the JSON list of every tile entity in that chunk, and a chunk with none has no row.
- `save_world(p_world_id, p_state, p_save_version, p_chunks, p_removed_chunks, p_tile_entities, p_characters)`: service role only, one transaction, also sets `last_active_at`. The lists are JSON, with chunk bytes in base64. A character whose account is gone is skipped, so it can never block a save.
- `load_world(p_world_id)`: service role only. Returns the state, every chunk and every tile entity as one JSON value, so the pieces always come from the same moment.
- `append_chat(p_world_id, p_profile_id, p_name, p_body, p_keep)`: inserts and trims the world to its newest lines (200, passed in from `balance.ts`). The database stamps the time.
- Everything the server reads back is checked with Zod (`apps/server/src/worlds/worldRows.ts`), so a row it cannot understand fails loudly.
- `WorldRoom` adapts the new messages and state. `SIGTERM` saves every room before exit (already true in M0, now covered by a test that closes a room under its players).
- No new HTTP endpoints.

## 10. Art checklist

Made through the `azalea-pixel-art` skill, drawn in Dotquill (D-050), reviewed with its previews and `art:preview`, and kept on **one atlas page** for v0.1 (tiles, tile entities, characters and drops together).

- **Tiles (top and front):** grass (3 top variants), dirt, farmland dry and wet (top only differs), heartwood log (rings on top, bark front), leaves (2 variants), planks, plank slab (top, half-height front), bedrock root.
- **Tile entities:** workbench, chest (closed, open), compost barrel (empty, filling, working, ready), sapling, tall grass (2 frame sway), turnip stages 1 to 4, thirsty mark, azalea bud. A tile entity's `sprite` is its look at rest. Its other looks are named in `looks` (`open`, `filling`, `working`, `ready`, `stage2` and up, `thirsty`), and `content:validate` checks that each has a sprite and that a crop has a look for every stage. The open chest and the bud are 16x24 and stand taller than their cell.
- **Items:** one 16x16 icon for each of the 19 item ids, plus a worn-tool overlay. The overlay is `ui.tool_worn`, a small mark the bag draws over the bottom right corner of a worn tool's icon. It is a `ui` sprite because it is mostly empty and cannot carry the full outline that items need.
- **Character:** body template with idle (2), walk (4) and tool-use (3) frames in 4 directions (right is left mirrored), 3 hair styles, 3 outfits, held-item overlay. The layers, the guide and the held item are described in `12-art-direction.md`. Hair 0, 1, 2 is tuft (brown), bob (dark), tail (auburn). Outfit 0, 1, 2 is meadow (green), tide (blue), blossom (pink): one cut in three colorings. There is one skin tone, and hair color comes with the style, because the v0.1 look has only the `hair` and `outfit` fields.
- **UI:** panel 9-slice, slot, hotbar highlight, target ghost (ok and blocked), break cracks (4 steps), chat bubble, touch stick and buttons, button glyphs for keyboard, touch and gamepad.

Already done in M0: grass top, dirt front, planks top.

Tile details settled while drawing: a block with more than one top look says so with `topVariants` (grass 3, leaves 2), and the extra looks are the sprites `<top>.2`, `<top>.3`. The renderer picks one per cell from the cell's position. The slab's front face is a 16x8 sprite (tiles have no transparent pixels). The log's front has no top lip, so a trunk reads as one piece. The second leaves look and the third grass look carry small pink blossoms.

## 11. Client

### 11.1 Structure

- `net/`: `GameConnection` grows the v0.1 messages. A `WorldMirror` holds chunks, tile entities, the player's inventory and open container. It applies deltas and feeds the stores and the scene through the event bus.
- `game/WorldScene`: camera, terrain, entities, target ghost. `game/prediction.ts`: the local body, pending inputs and replay.
- `stores/play`: one store for everything on screen while playing (the bag, the open chest, the activity, chat, toasts, the open screen, the prompt, the device in use). It follows the mirror and sends intents through the link. Screens read it and nothing else. One store, not four, because they all change from the same mirror events.
- `game/aim.ts`: pure targeting (11.3). `input/hub.ts`: the action layer (12).
- The lobby screen from M0 becomes the loading step. Once `welcome` and the first chunks arrive, the world shows.

### 11.2 Terrain rendering (D-043)

Because a face is always drawn at a fixed spot of the picture (`sx = x * 16`, `sy = (y - z) * 16`, and `sy = y * 16 - z * 12` since D-066 made fronts 12 pixels high), terrain can be flattened ahead of time.

- For each chunk and each world row `y`, build a **strip**: the faces of blocks in that row that are not covered by a block of the same row. Top faces only where the cell above is empty, front faces only where no full block stands in the cell to the south (a slab there is half as tall, so the front behind it still shows).
- A strip has depth `y`. An entity with its feet in row `y` is drawn after strip `y` and before strip `y + 1`. That ordering alone gives correct hiding behind walls and trees.
- Strips are plain quads from the one atlas page, drawn through Phaser 4's normal quad batch. A block change rebuilds only the strips of its row and the row north of it.
- Faces that hide the local player (drawn after the player and overlapping the player's sprite, within 2 tiles) are drawn at 40 percent.
- Why not the GPU layers: `TilemapGPULayer` is one flat orthogonal layer, so entities could not sit between rows. `SpriteGPULayer` wants all members added at once and is meant for static content, and this terrain is edited constantly.
- **Check in the first client PR:** 9 full chunks of terrain hold 60 fps at 1920x1080 on a mid-range laptop and at 360x640 on a mid-range phone, and the frame stays under 60 draw calls. If it does not, the fallback is to bake each strip into a texture. The "2 draw calls per chunk layer" line in `01-architecture.md` is reworded to this measured target.
- **Result (2026-12-03):** the page `/dev/terrain?debug` shows 9 filled chunks (3,187 faces, with trees, terraces, tile entities, a drop and a second player) and prints frames a second and draw calls. On a desktop with a GTX 1080 the whole frame is **2 draw calls** at both 1920x1080 and 360x640, at the full refresh rate of the screen. Because everything is on one atlas page, terrain, tile entities, drops and characters all go out in one batch. Baking strips is not needed. The same page is to be opened on a real mid-range phone during the wrap-up playtest, since a desktop at phone size says nothing about the speed of a phone.
- The camera lands on whole screen pixels. Half a pixel off and thin lines show between tiles.

Camera: follows the player, whole-number zoom `clamp(floor(shortSide / 176), 2, 6)` (2 on a 360 wide phone, 6 at 1080p).

### 11.3 Targeting

- The pointer picks the face drawn under it (`faceAt` in `strips.ts` walks the same faces the strips draw, nearest first).
- With a placeable item held: pointing at a top face targets the cell above it, and pointing at a front face targets the cell in front of it (one to the south). Pointing at empty sky next to the island at the player's foot layer targets that cell (bridge mode). Otherwise the nearest cell at foot layer that shares a face with a block.
- Layer up and layer down shift the target layer by one and show "Layer N" for a moment.
- The ghost is green when the host would accept and red with a reason when not. The checks in `sim` are tied to the host's working copy of the world, so `aim.ts` repeats them in the same order over the mirror, built from the same `sim` pieces (`inReach`, `bodyOverlapsCell`, the block table). The host still has the last word, and a refusal shows as a toast.
- Breaking progress is not synced, so the cracks are the client's own estimate from hardness, tool and time held.
- A held break carries on to the next block only when it is the same kind, so holding on a log does not dig on through the grass behind it.
- The break mark shows under a pointer only on something that can be broken, and otherwise only while the button is held.
- A context prompt names what secondary will do ("Open", "Water", "Harvest", "Add to compost 5/8", "Pick up (compost inside will be lost)").

### 11.4 Screens and HUD

- **HUD:** hotbar (9 slots, 6 with swipe under 480 wide), held item name, toasts for gains (merged), activity bar (crafting, filling), chat (fades when idle), a menu button.
- **Bag:** 27 slots and the hotbar, hand recipes listed beside it (craftable first, greyed with what is missing otherwise), the look picker.
- **Workbench:** recipe list with counts (1, 5, all), repair row for worn tools in the bag.
- **Chest:** chest slots above bag slots. Tap or click moves a stack across. "Place by hand" switches to select, then pick a slot, to place it exactly.
- Screens move things by "pick a thing, then pick where it goes", which works the same with a finger, a mouse, keyboard focus and a gamepad. Dragging and splitting a stack wait for a later milestone: whole stacks move in v0.1.
- **Menu:** resume, invite (owner only, from M0), leave world.
- All strings come from `strings/en.ts`.
- Every screen and HUD piece follows the pixel art UI rules in `12-art-direction.md` (D-048): the pixel font, hard notched frames, no smooth edges.

## 12. Input on the three platforms

All input goes through the action layer (`move`, `aim`, `primary`, `secondary`, `layerUp`, `layerDown`, `leap`, `hotbarN`, `hotbarNext`, `hotbarPrev`, `openBag`, `openChat`, `menu`, `back`). Screens never read a device.

| Action | Keyboard and mouse | Touch | Gamepad |
|---|---|---|---|
| Move | WASD or arrows | Left stick that appears under the thumb | Left stick |
| Aim | Mouse | Tap or drag on the world. With no touch on the world, the nearest valid cell in the facing direction | Right stick moves a reticle inside reach. Released, it snaps to the cell in front |
| Primary (break) | Hold left button | Hold the A button, or hold on the tile | RT |
| Secondary (place, use) | Right button or E | B button, or tap the tile | A |
| Layer up, down | Q, Z | Two arrows by the buttons | D-pad up, down |
| Leap | Hold Shift | Hold the Leap button | LB |
| Hotbar | 1 to 9, wheel | Tap a slot, swipe the bar | D-pad left, right |
| Bag | Tab or I | Bag button | Y |
| Chat | Enter | Chat button (system keyboard) | View button (system keyboard where there is one) |
| Menu, back | Esc | Menu button | Start, B |

- Menus use the focus navigation from M0. Every slot and button is at least 44x44 CSS pixels on touch.
- Nothing depends on hover. Item names show on focus, on tap, and under the bag.
- The HUD glyphs follow the last device used. A phone starts with the touch buttons showing.
- Touch: a finger on the left half that drags is the stick. Anywhere, a tap uses or places and a finger resting 300 ms breaks. The round buttons do the same for what is in front of the character.
- The local character steps on the real clock, not the frame clock, so a slow device walks as fast as the host allows.
- The React overlay lets touches through to the world wherever no screen or button is.
- Checked at 360x640 and 1920x1080.
- Waiting for later milestones: build mode, remapping, quick chat wheel, one-handed layout, haptics.

## 13. Acceptance tests

The smoke tests cannot see inside the canvas, so a dev build of the client answers two questions for them (`__azalea.blockAt` and `__azalea.self`). Production builds do not have it.

Automated. **S** is a sim unit test, **H** a host integration test over the in-memory transport, **D** a database test, **E** the two-browser smoke test.

Movement
1. S: walking onto a slab then a block climbs. Walking into a full block one layer up is blocked.
2. S: hop down 1 has no pause, hop down 3 has the landing pause, a drop of 4 is blocked without Leap.
3. H: walking into void without Leap leaves the player on the island. With Leap the player falls, respawns at spawn after 1.5 s, and the inventory is unchanged.
4. H: a client that sends more input time than has passed is dropped to real speed, and gets `too_fast` after 3 strikes.
5. H: removing the block under a standing player drops them by the same rules.

Breaking and placing
6. H: two players break the same log at once. It breaks once, sooner than solo, exactly one drop exists, and each axe loses 1 durability.
7. S: an axe breaks a log in 1 s and a bare hand in 6 s (half the power, three times slower for the wrong tool). A bare hand breaks leaves in 0.3 s with no penalty.
8. H: placing is refused out of reach, in an occupied cell, with no neighbor block, outside the bounds, and inside a player.
9. H: placing dirt in void beside the island at foot level works and the new column can be walked on.
10. H: a chest with items in it cannot be broken. An empty one returns the chest item.
11. H: bedrock root and the bud cannot be broken.

Inventory and crafting
12. S: adding items fills stacks first, tools never stack, 36 full slots refuses more.
13. H: crafting takes exactly the inputs and gives exactly the outputs. With one input short, nothing changes.
14. H: two players take the same stack from a chest in one tick. One gets it. If the loser then crafts with it, the craft is refused and nothing changes.
15. H: a 2 s craft delivers after 40 ticks, also when the player disconnects in between.
16. H: a worn axe breaks at hand speed. Repair takes 1 planks and restores 120.
17. H: `moveItem` with `slot: -1` merges into matching stacks, then uses an empty slot.

Growing
18. H: a sapling becomes a full tree after 240 s with space, and waits while a block is in the way, then grows once it is removed.
19. H: a turnip advances only when its farmland is wet, dries the farmland, and a thirsty crop advances as soon as it is watered. Harvest gives 1 turnip and 1 to 2 seeds.
20. H: farmland left empty for 300 s becomes dirt. Farmland with a crop does not. The timer restarts after harvest.
21. H: 8 compost units make exactly 1 dirt after 10 s. A ninth unit is refused. A sapling (2 units) is refused at 7 units.
22. S: grass spreads only to dirt with air above and grass beside it. Tall grass never passes its cap.
23. H: leaves with no log within 4 are gone within 40 s of the last log, and leaves near another trunk stay.
24. S: with a seed that misses 10 sapling rolls in a row, the 11th succeeds. Every one of 1,000 seeded trees gives at least one sapling.
25. H: a world with no saplings and no leaves gets one sapling from the bud within 60 s, and not a second one.
26. H: a bucket fills only when aimed at void, takes 2 s, waters 4 tiles, then is empty again.

Drops
27. H: a drop drifts to a player with room, is picked up, and never crosses the island edge. A full inventory leaves it floating.
28. H: a drop is removed after 600 s of live time and not at all while the world is empty.

Saving
29. H: after save, shutdown and load, world state, every chunk, every tile entity, the event queue, drops and characters are deeply equal.
30. H: an M0 save (version 1) loads as version 2 with the starter island.
31. H: a failed save is retried and nothing is lost. After 5 minutes players are told, and told again when it recovers.
32. H: nothing changes in a world during the empty linger.
33. S: the chunk codec round-trips random chunks, and rejects truncated bytes, bad run totals and unknown palette indexes.
34. D: clients cannot read or write `chunks`, `tile_entities`, `characters` or `chat_log`. `save_world` is all or nothing. `append_chat` keeps 200 lines.

Other
35. H: chat over 200 characters or over the rate limit is refused with a reason. A new joiner gets the last 50 lines.
36. H: every client message with a bad shape, a cell outside the bounds or a slot outside 0 to 35 is refused and changes nothing.
37. S: with one seed and one list of actions, two runs give identical state.
38. Content: every v0.1 item is reachable from the starter island. Every string and sprite exists.
39. E: two browsers (360x640 touch and 1920x1080 mouse). Both join, one breaks a log, crafts planks and places one, and the other sees the log vanish and the plank appear. One sends a chat line and the other reads it. Both reload and the plank is still there.
40. E: the same break and place done with a gamepad (Playwright's gamepad emulation, or a scripted `navigator.getGamepads` stand-in if that is not available).

**Solo check (manual, 1 person):** from a fresh world, reach 100 tiles and harvest a turnip, alone, once on keyboard and mouse and once on a phone.

**Playtest script (manual, 4 people, 45 minutes, on the live site):** join by invite, each craft an axe, build one barrel, reach 100 island tiles, plant 4 trees, harvest 4 turnips, everyone disconnects, rejoin after 10 minutes, check that everything is as it was.

## 14. Performance checks

- Load script: 8 bots walking, breaking and placing for 10 minutes. Server tick under 2 ms on average and under 10 ms at worst.
- Network under 20 KB a second per client in steady play.
- Client holds 60 fps with all 9 chunks filled, on a mid-range laptop and a mid-range phone.

**How the load script works (D-051).** `pnpm load` puts 8 bots on one `WorldHost` with in-memory storage, on the real starter island, and sends everything through `handleMessage`, the same door real players use. They wander, break what is in reach and put down what they hold. The 10 minutes are game time: the 12,000 ticks run back to back and each is timed on its own, so the run takes seconds and gives the same play every time for one seed. The network figure is a ceiling: messages are counted as JSON, and the shared state as the JSON of what changed at each sync. The real server packs both tighter.

**Result (2026-12-03, dev desktop):** mean tick 0.13 ms, 99th percentile 0.37 ms, worst 3.1 ms (budget 2 ms and 10 ms). At most 12.2 KB a second per client (budget 20 KB). 227 blocks broken, 188 placed, 11 saves, nobody dropped. The frame rate on a real phone is still to be checked by the owner (11.2).

## 15. Build order

One PR each, in this order. Art PRs run alongside from step 1.

| # | PR | Contains | Passes |
|---|---|---|---|
| 1 | Content | Schema extensions (section 4), all definitions, balance, strings, validator changes. From here until step 10, `content:validate` lists sprites that are not drawn yet as art still to do instead of failing | Test 38 |
| 2 | Sim: world | Grid, chunk codec, starter island, movement, reach | 1, 2, 33 |
| 3 | Sim: rules | Event queue, inventory, break, place, craft, activities, growables, compost, grass, leaves, drops, safety nets | 7, 12, 22, 24, 37 |
| 4 | Protocol v2 | Messages, refusal reasons, Schema classes | Message shape tests |
| 5 | Host | Characters, actions, subscriptions, saving, migration 1 to 2 | All H tests |
| 6 | Server | Migration, Postgres storage, room adapter, chat log | 34, server tests |
| 7 | Art | Section 10, in a few PRs | `art:lint` |
| 8 | Client: world | Mirror, scene, strips, prediction, other players, keyboard movement (the mouse comes with targeting in step 9) | Renderer check (11.2) |
| 9 | Client: play | Targeting, break and place, HUD, bag, workbench, chest, chat, touch and gamepad | 39, 40 |
| 10 | Wrap-up | Load script, a scripted solo play-through, changelog, decisions. CI runs `content:validate --strict-art`, so a missing sprite fails again. The playtest with people, the balance pass that follows from it, and the v0.2 hardening pass come after, with the owner (section 17) | Section 14 |

## 16. Definition of done

All acceptance tests pass in CI. The solo check and the playtest script succeed on the live site. No new Sentry errors during the playtest. `CHANGELOG.md` and the decisions log are updated. The v0.2 hardening pass is opened.

## 17. v0.1 exit checklist

- [x] Build order steps 1 to 10 merged, CI green on `main`
- [x] Acceptance tests 1 to 40 pass in CI
- [x] Load script inside its budget (section 14)
- [x] Every sprite that content points at is drawn. CI runs `content:validate --strict-art`
- [x] A scripted solo play-through with mouse and keyboard: fell the tree, planks, a workbench, a chest, something put in the chest (`tools/smoke/tests/solo.spec.ts`)
- [ ] Solo check on the live site by the owner: from a fresh world, reach 100 tiles and harvest a turnip, once on keyboard and mouse and once on a phone
- [ ] Playtest script on the live site with friends (section 13)
- [ ] No new Sentry errors during the playtest
- [ ] 60 fps on a real mid-range phone (`/dev/terrain?debug`)
- [ ] Balance pass from what the playtest shows, numbers changed only in `balance.ts`
- [x] v0.2 hardening pass opened (`23-milestone-v0.2-spec.md`)

### What changed from the plan while building

- Art is drawn in Dotquill, not typed as grids (D-050), and all of v0.1 was redrawn.
- One `play` store on the client where the plan listed four.
- Screens move whole stacks by "pick a thing, then pick where it goes". Dragging and splitting a stack wait for a later milestone.
- The load script runs on the host in game time, not as 8 browser clients for 10 real minutes (D-051).
- The smoke tests run one at a time with long timeouts, because CI draws the world without a graphics card.

### Found while playing it through in the wrap-up

- Nothing showed that a craft was running while the workbench screen was open, since the screen covers the HUD. The bar now shows in the recipe list too.
- The upper logs of a tree are drawn behind its leaves, so the leaves in front go first. That is how the picture is built, and it reads as "clear the leaves to reach the wood". To be judged by people in the playtest.

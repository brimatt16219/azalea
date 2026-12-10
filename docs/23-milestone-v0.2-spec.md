# 23. Milestone v0.2 "Sprout": Build-Ready Spec

Prerequisite: v0.1 "First Tree" is merged (`20-milestone-v0.1-spec.md`). This spec follows the same layout and only describes what v0.2 adds or changes. Anything not mentioned works as in v0.1.

Status: **hardened draft, waiting for owner approval.** Nothing in here is built until this document is merged. Section 1 lists the calls the owner should look at first.

All numbers are starting values and live in `packages/content/src/balance.ts` (rules) or in content definitions (per block, item, recipe, quest), never inline.

## Goal

The one-tree island of v0.1 becomes a self-sustaining home: stone from nothing, water and fire, a kiln, an orchard that grows materials, nets on the edge, days and nights with weather, a bed to sleep in, and a quest book that explains all of it. It ends with the first Blooming: a petal of the Azalea opens and four villagers move in.

**Done when:** a new player completes the Sprout capstone and triggers the first Blooming guided only by the Almanac. Target length: 6 to 10 hours alone, less with friends.

## 1. Calls made in this pass

Places where the design docs were silent, disagreed with each other, or asked for more than one milestone can hold. Each has a recommended answer already written into this spec. Entries marked **owner** change scope or feel and deserve a real look.

| # | Question | Answer in this spec | |
|---|---|---|---|
| 1 | v0.2 is about three times the size of v0.1 | Built in **five stages**, each one playable and deployed on its own: Almanac, Stone, Days, Growing, Blooming. About 20 PRs. See section 15 | **owner** (D-052) |
| 2 | Chapter 05 says the first Blooming brings Fern, Bram and Pip. The roadmap and chapter 10 add Wren | All four arrive. Chapter 05 is corrected in this PR | **owner** (D-055) |
| 3 | "Basic homes and shops only" for villagers | A villager claims a valid home, walks between home and the Azalea plaza by time of day, says a line, and trades. No friendship, gifts, quest chains, daily requests, festival, notice board or mail until v0.4. Sprout Day and the starter pet wait for v0.4 too | **owner** (D-055) |
| 4 | Shops need a currency, and Pels arrive in v0.3 | v0.2 shops are **barter**: a trade is a recipe at the villager's station (engine 3, no new system). Pel prices are added in v0.3 | **owner** (D-055) |
| 5 | The capstone asks for 10 different crops or flowers. v0.1 has one crop, and Farming v2 is v0.3 | v0.2 adds 4 simple crops and 6 wildflowers (11 kinds in all). No seasons per crop, no quality, no flower types yet | **owner** |
| 6 | The day runs 6:00 to 2:00. What happens from 2:00 to 6:00 | One day is 20 real minutes and shows 6:00 to 2:00. The small hours pass in a blink: at 2:00 the screen fades and it is 6:00. Whoever was awake starts the day woozy for 2 game hours | D-053 |
| 7 | A new world has no bed for its first hours, so everyone would be woozy every morning | A character who has never had a bed is never woozy (the Azalea shelters them). Woozy starts to matter once they sleep in a bed for the first time | **owner** (D-053) |
| 8 | Seasons: winter stalls outdoor crops, and there is no greenhouse yet | In v0.2 a season changes the weather table, the look, and two gentle modifiers (spring trees grow 25 percent faster, winter crops 25 percent slower). No crop ever stalls or dies. Per-crop seasons come with Farming v2 | **owner** |
| 9 | Fluids: flowing water and magma are a large system | Fluids live in **tanks** (barrel, crucible, bucket). `block.water` exists as a still block (ponds) that does not flow. The stone spring is a crafted tile entity (magma bucket, water bucket, cobble) that makes cobble over time | **owner** (D-054) |
| 10 | Hammering: break a placed block, or a station | Breaking a placed block with a hammer drops the next step (cobble to gravel to sand to dust). Generic `dropsWith` on blocks | |
| 11 | Machines that work by themselves (kiln, crucible, barrel) | A processor can be `auto`: it has its own input and output slots, starts when a recipe fits, and finishes on the event queue. This is the base of every later machine | D-056 |
| 12 | Banked time and the night skip are the same problem | One function, `catchUp`, gives elapsed time to growables, machines and generators. Every other timer (leaf decay, farmland drying out, drops) is pushed back by the same amount, so nothing bad happens while away or asleep | D-057 |
| 13 | Drops fade after 10 minutes ("v0.1 only") | A drop that would fade goes into a **lost and found basket** at the Azalea instead (27 slots). Only when the basket is full does a drop fade | **owner** (D-058) |
| 14 | Tiny helpers: four kinds, and pebble crabs need a home of their own | Silk moths, compost worms and dew bugs in v0.2. Pebble crabs wait for v0.3. A helper with no food naps, it never leaves or dies | **owner** |
| 15 | Compressed blocks: 5 materials times 4 tiers is 20 blocks | Tiers 1 and 2 in v0.2 (10 blocks). Tier 2 cobble is the furnace core of v0.3. Tiers 3 and 4 arrive when something needs them | **owner** |
| 16 | Skills v1 | Four skills gain XP: Farming, Foraging, Mining, Smithing. The passive per level works. Perk points are counted but perks are not built yet. The other eight skills appear with their systems | **owner** |
| 17 | Land plots on a 48x48 island | A 3x3 grid of 12x12 plots with the starter island in the middle one, and a 6 tile margin around it. 8 plots can be raised, the Bloom 1 cap of 6 applies. Raising a plot never replaces a block or tile entity that is already there | D-059 |
| 18 | Rooms | Room detection v1 answers one question: is this bed in a valid home, and if not, what is missing. No comfort score yet | |
| 19 | Beds and other furniture wider than one cell | Everything is still 1x1 in v0.2. A bed is drawn 16x24. Larger footprints come with v0.3 furniture | |
| 20 | Weather vane and forecast | Later (v0.5 in the roadmap). The HUD shows today's weather only | |
| 21 | The pixelfx trial needs a new dev dependency | The trial PR adds it only after the owner says go, pinned, in `tools/fx-bake`. Nothing of it ships in the game (D-049). If the trial fails, the three effects are drawn in Dotquill | **owner** |
| 22 | Per-client view filtering | Still not needed: one 48x48 zone | |

## 2. Scope

**In:** Almanac v1 (quest graph, shared progress, claim tray, pins, satchels), skills v1, recipe lookup, stat modifiers. Sieve and two meshes, pebbles and cobble, hammer chain, stone tools, tanks and two fluids, rain barrel, clay, kiln, campfire, crucible, stone spring, glass, torches and lanterns. Stairs, ladders, fences, doors, more slabs. Clock, calendar, seasons, three weathers, beds, sleeping and the sleep vote, woozy, banked time and the away summary, lighting v1, the effects trial. Land plots with feature cards, grafting and three resource trees, sky nets and drift, three helpers, bonsai pots, compressed blocks (two tiers), mystery pods, 4 crops and 6 flowers, bone meal. The Azalea, the Blooming framework, the first Blooming, room detection v1, four villagers with homes and barter.

**Out (do not build yet):** Pels, health, energy, combat, cooking, friendship, gifts, villager quests, festivals, notice board, mail, pets, pebble crabs, perks, crop seasons and quality, flower types and mutations, flowing fluids, item ducts, the weather vane, build mode, control remapping, emotes, world backups, offline local worlds, a second zone, per-client view filtering.

## 3. World model

### 3.1 Save version 3

```ts
interface WorldState {            // saveVersion 3
  saveVersion: number; seed: number; rngState: number;
  time: { tick: number; day: number; tickOfDay: number };   // day counts from 1, tickOfDay 0 is 6:00
  lastActiveAt: number | null;    // real milliseconds, set by the host when the last player leaves
  weather: { today: WeatherId; current: 0 | 1 | 2 | 3 };    // current: which edge the drift comes from
  blooms: number;                 // 0 to 5, petals open
  flags: Record<string, true>;
  counters: Record<string, number>;      // "crafted:item.brick", "grown:species.claybark", ...
  seen: Record<string, string[]>;        // "harvested" -> distinct species ids
  quests: Record<QuestId, { doneOnDay: number }>;
  plots: Record<string, PlotState>;      // key "px,py", px and py in 0..2
  villagers: Record<VillagerId, VillagerState>;
  helpers: number;                // helpers at work in the world, for the cap
  daily: Record<string, number>;  // per-day counts (trade limits), cleared each morning
  zones: Record<ZoneId, ZoneMeta>; pity: Record<string, number>;
}
interface PlotState { raised: boolean; feature?: PlotFeatureId; offer?: PlotFeatureId[] }
interface VillagerState { arrivedOnDay: number | null; home: Cell | null; pos: { x: number; y: number; h: number }; goal: "home" | "plaza" | "bed" }
interface CharacterState {        // adds to v0.1
  skills: Record<SkillId, { level: number; xp: number }>;
  bed: Cell | null; hasSlept: boolean;
  modifiers: { id: ModifierId; untilTick: number }[];
  claimed: QuestId[]; pins: QuestId[];   // at most 3 pins
}
```

Tile entity state gains:

```ts
type TileEntityState = {            // adds to v0.1
  processor?: { in: (ItemStack | null)[]; out: (ItemStack | null)[]; recipe: RecipeId | null; doneAtTick: number | null };
  tank?: { fluid: FluidId | null; mb: number };
  generator?: { nextAtTick: number | null };     // its buffer is the container
  helper?: { id: ItemId } | null;                // the helper living in a helperSlot, null for an empty slot
  upkeep?: { fedUntilTick: number; napping: boolean };   // something that eats (the silk moth)
  planter?: { species: SpeciesId; item: ItemId; readyAtTick: number | null; ready: boolean } | null;   // item: what was planted, handed back when the pot is emptied
  door?: { open: boolean };
};
```

Public state adds: `processor { working, hasOutput }`, `tank { fluid, mb }`, `generator { count }` (items waiting), `helper { id }` (or null), `upkeep { napping }`, `planter { species, ready }`, `door { open }`.

Migration `2 -> 3` (`packages/host/src/migrations`, with a test): day 1 of spring at 6:00, clear weather, no blooms, empty flags, counters, quests, plots and villagers. `te.azalea_bud` is renamed `te.azalea` (in stage E, with its content, by a rename on load rather than a version step: see the notes for PR 13). Characters get level 1 in each skill and no bed. A world that was played in v0.1 gets the `almanac.catch_up` flag (D-060). The first Almanac chapter uses objectives that look at the world as it stands, so a v0.1 island completes them on its first morning without redoing anything.

### 3.2 Time

- 20 ticks a second as before. One game hour is 1,200 ticks (one real minute). A day is 24,000 ticks and shows 6:00 to 2:00.
- `time.tick` keeps counting up and drives the event queue. `day` and `tickOfDay` are the calendar. They only differ in how catch-up treats them (6.3).
- Seasons are 28 days: spring, summer, autumn, winter. `season = floor((day - 1) / 28) % 4`.
- Night is 20:00 to 6:00 (`tickOfDay >= 16,800`). The `time` condition reads this.

### 3.3 Plot grid

Home zone columns stay `-22..25`. Plot `(px, py)` covers `x = -16 + 12 * px` to `-5 + 12 * px` and the same in y, for `px, py` in 0..2. Plot (1, 1) holds the starter island and counts as raised from the start. The 6 tile margin outside the grid is open sky to build into.

## 4. Engine extensions to `packages/content`

Generic additions, made before the content that uses them (rule 3). Each stage's content PR brings its rows.

| Where | Addition | Used by |
|---|---|---|
| New `QuestDef` | `{ id; tab; chapter; name; text; needs: QuestId[]; objectives: Objective[]; rewards: { items?: {item, count}[]; flags?: string[] }; pos?: {x, y}; icon: SpriteRef; guide?: (ItemId \| RecipeId)[] }` | Almanac |
| New `Objective` | `{ have: ItemRef; count }`, `{ count: counterKey; atLeast }`, `{ distinct: seenKey; tag?; atLeast }`, `{ standing: BlockId \| TileEntityId \| Tag; atLeast; perPlayer?: boolean }`, `{ tiles: number }`, `{ plots: number }`, `{ flag: string }` | Quests, capstone |
| New `SkillDef` | `{ id; name; icon; passive: { stat: StatId; perLevel: number } }` | Skills |
| New `ModifierDef` | `{ id; name; effects: { stat: StatId; op: "add" \| "mul"; value: number }[] }`: one modifier can change several stats (woozy slows walking and breaking, D-062). Stats in v0.2: `moveSpeed`, `breakSpeed`, `breakSpeed.axe`, `breakSpeed.pickaxe`, `breakSpeed.shovel`, `cropYield`, `toolWear`, `treeGrowth`, `cropGrowth` | Skills, woozy, pods, seasons |
| `BlockDef`, `SpeciesDef` crop, `TileEntityDef.breakable`, generator | `xp?: { skill; amount }` | Skills |
| `ToolKind` | adds `hammer` | Hammer chain |
| `BlockDef` | `dropsWith?: Partial<Record<ToolKind, LootTable>>` (drops when broken with that kind of tool) | Hammer chain |
| `BlockDef` | `rotates?: boolean`. A placed block faces the way the player faces and is stored as `<id>@n`, `@e`, `@s` or `@w` in the chunk palette (the codec does not change) | Stairs, ladders |
| `BlockDef` | `becomes.ripe?: { block; minSec; maxSec }` and `harvest?: { loot: LootTable; becomes: BlockId; xp? }`. What a block ripens into must have a `harvest` | Resource tree leaves |
| New `FluidDef` | `{ id; name; sprite }` | Water, magma |
| `ComponentDef` | `{ kind: "tank"; capacityMb; accepts: FluidId[]; rain?: { fluid; mbPerMin } }` | Rain barrel, crucible |
| `ComponentDef` processor | `auto?: { inSlots; outSlots }` and `needsHeat?: number` | Kiln, crucible, barrel |
| `ComponentDef` | `{ kind: "heat"; value }` | Campfire |
| `RecipeDef` | `fluidIn?: { fluid; mb }`, `fluidOut?: { fluid; mb }`, `inputs[].emptied?: boolean` (the bucket comes back empty), `loot?: LootTable` (rolled as well as `outputs`, which may then be empty), `dailyLimit?: number` | Barrel, crucible, sieve, trades |
| `ComponentDef` | `{ kind: "generator"; loot?: LootTable; table?: WeightedTable; everySec; xp?; boosts?: { weather?: WeatherId; facingCurrent?: true; near?: Tag; factor }[] }`. Exactly one of `loot` (rolled each time) and `table` (one entry picked by weight each time). A boost has exactly one cause. Needs a `container` beside it as its buffer and stops when that is full | Stone spring, nets, silk moth |
| `ComponentDef` | `{ kind: "helperSlot"; accepts: ItemId[] }` and `{ kind: "upkeep"; food: Tag; secPerItem; maxSec }` | Barrels, silk moth |
| `ItemDef` | `helper?: { speed: number } \| { fillMb: number; at: "morning" }`. A helper is its item: there is no separate family of helper definitions, and a slot lists the items it takes | Worms, dew bugs |
| `SpeciesDef` tree | `tags?: Tag[]` and `likes?: { near: Tag; within; factor }` (its leaves ripen that much faster with a block or tile entity of the tag within that many tiles) | Resource trees |
| `Objective` | adds `{ helpers: number }`. A counter key may end in a tag instead of an id (`grown:resource_tree`): a tree counts once under its species and once under each of its tags | Quests 35 and 42 |
| `ComponentDef` | `{ kind: "planter"; timeFactor; yieldFactor }` | Bonsai pot |
| `ComponentDef` light | `{ kind: "light"; value: radius; color: "warm" \| "glow"; when?: "working" }`. `ItemDef.light?` the same for a held item | Torch, lantern, campfire |
| `BlockDef.clear?` | `true` on a full block that light passes through. Drawing only (11.2) | Glass |
| `TileEntityDef` | `needsOpenSide?: boolean` (one of the four columns beside it must be empty from top to bottom) | Sky nets |
| `ItemUse` | `{ kind: "pour" }`, `{ kind: "open"; picks: number; table: WeightedTable }`, `{ kind: "pod" }`, `{ kind: "fertilize" }`, `{ kind: "plot" }` | Buckets, satchels, pods, bone meal, Land Seed |
| `ItemDef` | `holds?: FluidId` (a full bucket), `fills?: Record<FluidId, ItemId>` (an empty one) | Buckets |
| `SpeciesDef` tree | `likes?: { near: Tag; within: number; factor: number }`, `tags` | Resource trees |
| `SpeciesDef` | new kind `flower`: `{ growSec; harvest: LootTable }` (two looks, no water) | Wildflowers |
| New `WeatherDef`, `SeasonDef` | weather: `{ id; name; modifiers: ModifierId[]; wetsFarmland?: boolean }` (its `icon` comes with the HUD in PR 8). Season: `{ id; name; weather: { id; weight }[]; modifiers: ModifierId[] }` | Calendar |
| New `PlotFeatureDef` | `{ id; name; text; icon; weight; minBloom; fills; structures; tileEntities; open? }`, columns in plot coordinates 0..11, layers as the world's. `open` lists columns the grass patch leaves free (the cove) | Land plots |
| New `PodOutcomeDef` | `{ id; name; weight; minBloom; effect: { kind: "items"; loot } \| { kind: "show"; fx; sec } \| { kind: "buff"; modifier; sec } \| { kind: "grow"; radius } \| { kind: "gust"; radius; slide } }` | Mystery pods |
| New `VillagerDef` | `{ id; name; role; arrival: Objective[]; look: { hair; outfit }; lines: Record<"morning" \| "day" \| "evening" \| "rain" \| "home_broken", StringKey[]>; station: StationId }`. `arrival` is checked like a quest's objectives, all of them. `look` names a hair style and an outfit of the character guide | Villagers |
| New `BloomDef` | `{ id; index; name; capstone: QuestId; flags: string[] }`. The caps it raises are in `balance.ts` by Blooms done (`plots.cap`, `helpers.cap`, `villagers.cap`) | Blooming |

`content:validate` gains: every new reference exists, quest `needs` has no cycle and every quest is reachable from one with no needs, every objective points at a real key, every reward item exists, a `rotates` block has a sprite for each of its four facings (`blockSprites`), every generator has a container, every trade's villager exists. The reachability check learns the new sources: sieve loot, `dropsWith`, generators, block harvests, flower harvests, planters, plot features, satchels, pods, quest rewards and trades (trades and Bram's Land Seeds only count after `bloom.1`). **A new check walks the Sprout tab in order and fails if any quest needs an item that is only reachable after it.**

## 5. Content

Ids only where the name does not say it. Every placeable has an item of the same name.

### 5.1 Blocks

| Id | Hardness (s) | Tool | Notes |
|---|---|---|---|
| `block.cobblestone` | 2.5 | pickaxe | Tags `stone`. Hammer: 1 gravel. Mining 4 XP |
| `block.gravel` | 0.8 | shovel | Hammer: 1 sand |
| `block.sand` | 0.6 | shovel | Tag `sand`. Hammer: 1 dust |
| `block.dust` | 0.5 | shovel | |
| `block.clay` | 0.8 | shovel | Drops 4 clay. Found in the clay bank, or 4 clay at the workbench |
| `block.bricks` | 3.0 | pickaxe | Tag `stone` |
| `block.glass` | 0.5 | any | Counts as a wall and a roof |
| `block.cobble_slab`, `block.brick_slab` | 1.5, 2.0 | pickaxe | Slab |
| `block.plank_stairs`, `block.cobble_stairs` | 1.5, 2.5 | axe, pickaxe | `rotates`. Walks like a slab (6.2) |
| `block.ladder` | 0.4 | axe | `rotates`, not solid (6.2) |
| `block.plank_fence` | 1.0 | axe | Shape `fence`: blocks movement, nothing stands on it, counts as a wall 2 high |
| `block.water` | cannot be broken by hand | | Shape `liquid`, tag `water`. Still. A bucket fills from it at once and removes nothing |
| `block.<mat>_x1`, `block.<mat>_x2` for cobblestone, dirt, gravel, sand, dust | twice and four times the base | as base | Compressed. Tier 2 cobble is the furnace core of v0.3 |
| `block.claybark_leaves`, `block.flintthorn_leaves`, `block.sandwillow_leaves` | 0.3 | any | Do not decay. Ripen in 240 to 360 s into `..._ripe` |
| the three `..._leaves_ripe` | 0.3 | any | `harvest`: 1 to 2 clay, 1 flint, 1 to 2 sand. Turns back to plain leaves. Foraging 3 XP |

Breaking either kind of resource leaves drops leaves and, at 10 percent with pity 8, its grafted sapling. Stone tools are tier 2, power 3.0. No v0.2 block needs more than tier 0: a better tool is faster, never required.

### 5.2 Tile entities

| Id | Components | Notes |
|---|---|---|
| `te.sieve` | processor(`station.sieve`), container(1, `mesh`) | Worked by hand, one block at a time (6.5) |
| `te.rain_barrel` | tank(4,000 mb, water, rain 1,000 mb a minute), processor(`station.barrel`, auto 1 in, 1 out), helperSlot(dew bug) | |
| `te.kiln` | processor(`station.kiln`, auto 2 in, 1 out), light(2, warm) while working | |
| `te.campfire` | heat(1), light(4, warm) | Always lit. Does not block movement, cannot be walked through either (it nudges the player around) |
| `te.crucible` | processor(`station.crucible`, auto 1 in, needs heat 1), tank(1,000 mb, magma) | Needs a heat source in one of the 4 cells beside it |
| `te.stone_spring` | generator(1 cobble every 20 s), container(1 slot, so 99 cobble) | Mining 2 XP for each cobble collected |
| `te.torch`, `te.lantern` | light(3, warm), light(5, warm) | A torch in hand lights radius 2 |
| `te.bed` | bed | 16x24 sprite |
| `te.door` | door | Counts as a wall. Blocks movement while closed. Villagers open it for themselves |
| `te.wood_table`, `te.wood_stool` | comfort | |
| `te.grafting_bench` | processor(`station.grafting`) | Manual, like the workbench |
| `te.twine_net`, `te.silk_net` | generator(drift table every 90 s and 60 s), container(6 and 9), `needsOpenSide` | Windy 1.5 times faster. Facing the current 1.5 times faster. Foraging 1 XP for each thing collected |
| `te.silk_moth` | generator(1 silk every 300 s), container(1), upkeep(`plant`, 1,200 s an item, at most 3,600 s) | Placed on `leaves`. Counts as a helper |
| `te.bonsai_pot` | planter(time 1.5, yield 0.5) | Takes any sapling, seed or flower seed |
| `te.sapling_claybark`, `_flintthorn`, `_sandwillow` | growable | Placed on `soil` or `sand` |
| `te.crop_carrot`, `_potato`, `_bean`, `_flax` | growable | Like the turnip |
| `te.flower_daisy`, `_clover`, `_bluebell`, `_poppy`, `_marigold`, `_buttercup` | growable | Placed on `grass` or `soil`. Tag `decor` |
| `te.azalea` | container(27, the lost and found basket) | Replaces `te.azalea_bud`. Looks `petal1` to `petal5` and `ready` |

### 5.3 Items (new, besides one for each placeable above)

- Materials: `pebble`, `flint`, `clay`, `brick`, `charcoal`, `bone_meal` (use `fertilize`: the crop or flower aimed at grows one stage), `silk`.
- Meshes (tag `mesh`): `string_mesh`, `flint_mesh`.
- Tools: `wood_pickaxe`, and stone `axe`, `shovel`, `pickaxe`, `hoe`, `hammer` (tier 2, power 3.0, durability 250, repair 1 cobblestone).
- Clay: `clay_bucket_raw`, `clay_bucket` (use `fill`, holds water too), `clay_bucket_water` (4 charges), `clay_bucket_magma`, `crucible_raw`. A bucket pours 250 mb for each charge it holds (use `pour` on a tank), and a tank fills an empty bucket for 1,000 mb.
- Farming: `carrot_seeds`, `carrot`, `potato` (planted as it is), `bean_seeds`, `bean`, `flax_seeds`, six `<flower>_seeds` and six flowers. Flax gives fiber. Everything grown has tag `plant` and a compost value (seeds 1, produce and flowers 2).
- Growing: `sapling_claybark`, `sapling_flintthorn`, `sapling_sandwillow`, `silk_moth_cocoon` (places `te.silk_moth`), `compost_worm`, `dew_bug`, `land_seed` (use `plot`).
- Surprises: `satchel_common`, `satchel_fine` (use `open`), `mystery_pod` (use `pod`). Rare and radiant satchels arrive with Hearth.
- Fuel tag `fuel`: twig, planks, log, charcoal.

### 5.4 Species

| Species | Kind | Time | Harvest | XP |
|---|---|---|---|---|
| `carrot` | crop, 4 stages, water | 150 s a stage | 1 to 2 carrot, 1 to 2 seeds | Farming 6 |
| `potato` | crop, 4 stages, water | 180 s | 2 to 3 potato | 6 |
| `bean` | crop, 4 stages, water | 120 s | 2 to 3 bean, 1 seeds | 6 |
| `flax` | crop, 3 stages, no water | 150 s | 2 to 4 fiber, 1 to 2 seeds | 5 |
| six flowers | flower | 300 s | 1 flower, 60 percent 1 seeds | 4 |
| `claybark`, `flintthorn`, `sandwillow` | tree, tag `resource_tree` | 600 s, retry 60 s | Structure like the Heartwood Tree with heartwood logs and its own leaves | Foraging 20 when it grows |

The turnip gains Farming 6 XP. Resource trees like company: claybark within 3 tiles of `water` (a rain barrel counts), flintthorn near `stone`, sandwillow near `sand`. A tree that has what it likes ripens its leaves 1.5 times faster.

### 5.5 Recipes

Workbench unless noted. Times are 2 s for tools, 3 s for stations, 0 to 1 s for the rest. Recipes behind a flag show in the list as "???" with the name of the quest that opens them.

| Makes | From |
|---|---|
| 1 cobblestone | 4 pebble (hand) |
| string mesh, flint mesh | 2 rope and 4 twig. 4 flint, 2 rope and 4 twig |
| sieve | 4 planks, 4 twig |
| wood pickaxe. Stone axe, pickaxe, shovel, hoe, hammer | 3 planks, 2 twig. 3, 3, 1, 2, 2 cobblestone and 2 twig |
| rain barrel | 6 planks, 1 rope |
| 1 clay | 1 dust and 250 mb water (`station.barrel`, 10 s) |
| kiln | 8 cobblestone, 4 clay |
| campfire | 4 cobblestone, 2 log |
| 1 brick, 1 glass, 1 charcoal, clay bucket, crucible | 1 clay, 1 sand, 1 log, raw bucket, raw crucible, each with 1 `fuel` (`station.kiln`, 12 s) |
| raw clay bucket, raw crucible | 3 clay. 6 clay |
| 250 mb magma | 1 cobblestone (`station.crucible`, 20 s, heat 1) |
| stone spring | 1 magma bucket, 1 water bucket (either kind), 4 cobblestone. The empty buckets come back |
| 4 bricks (block), 4 torch, lantern | 4 brick. 1 charcoal and 1 twig. 1 torch and 2 glass |
| 6 slabs, 4 stairs, 3 ladder, 3 fence, door | 3 of the block. 6 of the block. 6 twig and 1 rope. 4 planks and 2 twig. 6 planks |
| bed, table, stool | 6 planks and 6 fiber. 4 planks. 2 planks |
| grafting bench | 6 planks, 2 flint, 1 rope |
| grafted sapling | 1 sapling and 4 clay, 4 flint or 4 sand (`station.grafting`, 5 s). Foraging 10 XP |
| twine net, silk net | 4 rope and 4 twig. 4 silk, 2 rope and 4 twig |
| bonsai pot | 2 brick, 1 dirt |
| compressed block, and back | 9 of the tier below. 1 gives 9 |
| sieving (`station.sieve`, 1.5 s, Foraging 2 XP) | one recipe for each block and mesh, see 5.6 |

Recipes that make tools give Smithing 8 XP, kiln recipes 3 XP.

### 5.6 Sieve tables

Each row is a recipe with the block as its input, the mesh as an input that is not used up, and a loot table.

| Block | String mesh | Flint mesh adds or changes |
|---|---|---|
| Dirt | 2 to 4 pebble. 15% flint. 10% bone meal. 8% carrot seeds, 8% daisy seeds, 6% clover seeds, 5% flax seeds, 4% potato. 3% compost worm | 3 to 5 pebble. 25% flint. 6% bean seeds. 1% mystery pod |
| Gravel | 60% 1 to 2 pebble. 30% flint | 45% flint. 5% 1 clay |
| Sand | 30% pebble. 10% poppy seeds, 8% marigold seeds. 3% dew bug | 6% dew bug. 6% bluebell seeds |
| Dust | 20% bone meal. 15% clay | 30% bone meal. 25% clay |

Other sources: breaking Heartwood leaves gives a silk moth cocoon at 2 percent (pity 60). Tall grass also gives flax seeds at 5 percent and a dew bug at 2 percent in rain.

### 5.7 Drift, satchels, pods, plots

- **Drift table** (one roll each time a net catches): twig 30, fiber 20, leaves 15, pebble 10, a random seed 12, sapling 4, rope 3, bean seeds 3, bluebell seeds 2, mystery pod 1 (weights).
- **Common satchel** (1 pick): 8 pebble, 4 cobblestone, 3 seeds of one kind, 4 rope, 2 bone meal, 4 clay. **Fine satchel** (2 picks): 8 cobblestone, 6 clay, 4 flint, 2 charcoal, 4 seeds of a kind not yet harvested in this world if there is one, 1 mystery pod (weight 1, next to 10 for the rest).
- **Pod outcomes:** seed shower (items: 6 to 10 mixed seeds around the player), rainbow (a show for 60 s), butterflies (every crop and flower within 4 tiles grows one stage), gust (loose drops within 6 tiles slide 2 tiles, nothing leaves the island). Never destructive.
- **Plot features** (three different ones offered, by weight): pond (a 3x3 of water), grove (3 Heartwood Trees), clay bank (8 clay blocks), flower meadow (6 wildflowers of 3 kinds), hilltop (the middle one layer higher, with a slab path up), cove (a notch at the outer edge, one layer lower, good for nets), stone arch (9 cobblestone). Each plot rises with about 36 grass tiles in a rounded patch that touches its raised neighbor, plus the feature. Ore outcrop, old ruin and hot spring come with later Blooms (`minBloom`).

### 5.8 Skills, modifiers, weather, seasons

- `xpToNext(level) = round(60 * level ^ 1.7)`, cap 50, a perk point every 5 levels (counted, not spent yet).
- Passives per level: Farming `cropYield` +1 percent (a chance of one more of the main harvest), Foraging `breakSpeed.axe` +1 percent, Mining `breakSpeed.pickaxe` +1 percent, Smithing `toolWear` -1 percent (a chance that a use costs no durability).
- XP not listed above: log 6 Foraging, leaves 1, tall grass 1, hammering a block 3 Mining, repairing a tool 2 Smithing.
- `modifier.woozy`: `moveSpeed` and `breakSpeed` times 0.8 for 2 game hours.
- Weather: `clear`, `rain` (wets farmland under open sky, fills rain barrels, crops do not get thirsty), `windy` (nets faster). Weights by season: spring 55 clear, 30 rain, 15 windy. Summer 70, 15, 15. Autumn 45, 20, 35. Winter 60, 20, 20. Day 1 of a world is always clear.
- Seasons: spring `treeGrowth` times 1.25, winter `cropGrowth` times 0.75 (two more stats, read by `grow` events when they are scheduled).

### 5.9 The Sprout tab of the Almanac

47 quests in 9 chapters. "Standing" means it exists in the world now. Rewards are for each member, once.

| # | Quest | Needs | Objective | Reward |
|---|---|---|---|---|
| | **Roots** | | | |
| 1 | A handful of leaves | | have 4 leaves | 2 twig |
| 2 | The next tree | 1 | have or standing 1 sapling | 4 leaves |
| 3 | Timber | 1 | have 1 log | 2 planks |
| 4 | A place to work | 3 | standing workbench | 2 twig |
| 5 | Sharper than hands | 4 | have a wood axe | common satchel |
| 6 | Rot is good | 4 | standing compost barrel | 8 leaves |
| 7 | Ground from nothing | 6 | have 1 dirt | 2 dirt |
| 8 | Room to breathe | 7 | island of 40 tiles | common satchel |
| 9 | First harvest | 7 | harvested 1 turnip | 3 carrot seeds |
| 10 | Somewhere to put it | 4 | standing wood chest | 2 rope |
| | **Stone** | | | |
| 11 | Shake it out | 7 | standing sieve | string mesh, 4 dirt |
| 12 | Little stones | 11 | have 8 pebble | 4 pebble |
| 13 | Something solid | 12 | crafted 4 cobblestone | wood pickaxe |
| 14 | The hammer | 13 | have a stone hammer | 2 cobblestone |
| 15 | Smaller and smaller | 14 | have 1 gravel, 1 sand and 1 dust | common satchel |
| 16 | Stone age | 13 | crafted a stone axe and a stone pickaxe | **Land Seed** |
| 17 | A finer mesh | 15 | have a flint mesh | 4 flint |
| | **Water and fire** | | | |
| 18 | Catching rain | 10 | standing rain barrel | wood bucket |
| 19 | Mud pies | 15, 18 | have 4 clay | 4 dust |
| 20 | The kiln | 19 | standing kiln | 4 charcoal |
| 21 | Bricks | 20 | crafted 8 brick | **Land Seed** |
| 22 | A pot for fire | 20 | standing crucible beside a campfire | clay bucket |
| 23 | Liquid stone | 22 | have a clay bucket of magma | 4 cobblestone |
| 24 | The stone spring | 23 | standing stone spring | fine satchel |
| 25 | Light the way | 20 | standing lantern | 4 torch |
| | **Days** | | | |
| 26 | A bed of your own | 9 | standing bed | common satchel |
| 27 | Sleep on it | 26 | 1 night slept through | 2 torch |
| 28 | Up and over | 5 | crafted 4 stairs and 1 door | 8 planks |
| | **Garden** | | | |
| 29 | A little of each | 9 | 3 different crops or flowers grown | 3 bean seeds |
| 30 | A proper garden | 29 | 6 different grown | 4 bone meal, 2 buttercup seeds |
| | **Growing** | | | |
| 31 | New land | 16 | 1 plot raised | 3 marigold seeds |
| 32 | Wide open | 8 | island of 100 tiles | **Land Seed** |
| 33 | Three corners | 31 | 3 plots raised | fine satchel, **Land Seed** |
| | **Orchard and sky** | | | |
| 34 | The grafting bench | 17 | standing grafting bench | 2 sapling |
| 35 | A tree with a purpose | 34 | 1 resource tree grown | bonsai pot |
| 36 | Picking season | 35 | 6 ripe leaves harvested | fine satchel |
| 37 | Tiny tree | 35 | 1 harvest from a bonsai pot | 2 brick |
| 38 | Cast a net | 10 | standing twine net | 4 rope |
| 39 | What the wind brings | 38 | 10 things collected from nets | mystery pod |
| 40 | A guest on the leaves | 2 | standing silk moth | 8 leaves |
| 41 | Silk | 40 | standing silk net | fine satchel |
| 42 | Little helpers | 6 | 2 helpers at work | 1 compost worm |
| 43 | Pack it tight | 13 | crafted 1 compressed cobblestone | 9 cobblestone |
| | **The first Blooming** | | | |
| 44 | Ready to bloom | 24, 30, 33, 35 | the capstone (below) | fine satchel |
| 45 | The first petal | 44 | flag `bloom.1` | fine satchel, mystery pod |
| | **Neighbors** | | | |
| 46 | A home for a friend | 45 | 1 valid home that nobody lives in, or 1 villager moved in | door, 2 torch |
| 47 | Full house | 46 | 4 villagers moved in | 2 fine satchel |

**Capstone (quest 44):** island of 150 tiles, 3 plots raised, a stone spring standing, a kiln standing, 3 resource trees grown, 8 different crops or flowers grown (10 until D-156), one bed standing for each player online.

### 5.10 Villagers and trades

| Villager | Arrives when | Trades (gives for takes, a day) |
|---|---|---|
| Fern, gardener | `bloom.1` | 3 seeds of any v0.2 crop for 4 turnip (6). 2 flower seeds for 4 of any flower (4). 4 bone meal for 6 carrot (2) |
| Bram, mason | `bloom.1` | 1 Land Seed for 32 brick (1). 8 cobblestone for 8 clay (4). 4 glass for 8 sand (4) |
| Pip, courier | `bloom.1` | 1 common satchel for 16 fiber (2). 1 fine satchel for 8 silk (1) |
| Wren, orchardist | `bloom.1` and 1 resource tree grown | 1 grafted sapling of each kind for 2 sapling and 8 of its material (1 each). 1 bonsai pot for 4 brick (2) |

Each has 3 lines for each time of day and for rain, and 2 for a home that needs fixing. Names and lines are placeholders for the owner (open question 4 in the decisions log).

### 5.11 Balance values (`balance.ts`, new)

```ts
time:     { ticksPerHour: 1200, hoursPerDay: 20, dayStartHour: 6, nightStartHour: 20,
            daysPerSeason: 28, woozyHours: 2 },
sleep:    { fromHour: 20, voteSec: 60, settleSec: 3, restSec: 3 },
bankedTime: { baseCapSec: 3600, maxCapSec: 43200 },              // already there
fluids:   { bucketMb: 1000, chargeMb: 250 },
machines: { heatRange: 1 },
sieve:    { workSec: 1.5 },
drift:    { windyFactor: 1.5, facingFactor: 1.5 },
helpers:  { cap: [4, 8, 12, 16, 20] },                            // by blooms done
plots:    { size: 12, cap: [6, 14, 24, 36, 999], offers: 3, startTiles: 36 },
rooms:    { minTiles: 12, maxTiles: 120, wallHeight: 2, roofWithin: 6 },
villagers:{ cap: [0, 4, 12, 20, 28, 32], plazaRadius: 5, moveSpeed: 2.5, pathNodes: 400,
            wakeHour: 6, outHour: 8, homeHour: 18, bedHour: 21 },
skills:   { xpBase: 60, xpPower: 1.7, cap: 50, perkEvery: 5 },
almanac:  { pins: 3, censusEverySec: 5 },
bloom:    { ritualSec: 10 },
drops:    { /* despawnSec now means "moves to the lost and found" */ },
lighting: { /* client only, see 11.2 */ },
```

### 5.12 Balance check (so the done line is reachable alone)

- **Dirt to stone.** A tree is about 8 dirt through the barrel. Dirt sieves into 3 pebbles on average, so 4 dirt make 3 cobblestone.
- **Cobblestone needed before the spring runs:** hammer 2, pickaxe 3, axe 3, kiln 8, campfire 4, spring 4, magma 4, and 14 for clay (kiln 4, raw bucket 3, raw crucible 6, one spare): about 42, so 56 dirt, so 7 trees. With a grove of 6 to 8 trees from v0.1 play that is one or two sessions. After the spring, cobblestone is 3 a minute for nothing.
- **Land Seeds before the Blooming:** four from quests 16, 21, 32 and 33. The capstone needs three. Bram trades more afterwards.
- **150 tiles:** 25 to start, 3 plots at about 36 each is 133, the rest is built. Quest 32 already asks for 100 without plots.
- **10 kinds:** turnip, carrot (quest 9), bean (quest 29), flax (tall grass), potato, daisy and clover (dirt), poppy and marigold (sand, quest 31), buttercup (quest 30), bluebell (drift). Seven of the eleven are handed out or come from common rolls, and a flower meadow plot gives three at once. Fine satchels lean toward kinds the world has not grown.
- **3 resource trees:** each graft is a sapling and 4 of a material that the chain already gives. 10 minutes to grow.
- **Skills:** a player who chops 60 logs and sieves 150 blocks is around Foraging 5. Nothing in v0.2 needs a level.
- **Clock check:** the capstone list takes about 5 hours of doing with waits filled by other quests. With learning and wandering, 6 to 10 hours. This is the first thing to watch in the playtest.

## 6. Rules (`packages/sim`)

Every rule is a pure function with a unit test, as in v0.1. New event kinds: `processDone` (`proc:x,y,z`), `generate` (`gen:x,y,z`), `ripen` (`ripe:x,y,z`), `planterReady` (`pot:x,y,z`), `upkeepOut` (`nap:x,y,z`), `modifierEnd` (`mod:profileId:id`), `sleepVote`, `census` (repeating, only while quest 44 is open).

### 6.1 Clock, weather and seasons

- Each tick with a player connected adds 1 to `tick` and `tickOfDay`. At 24,000 the day ends: `day` goes up, `tickOfDay` is 0, `daily` is cleared, the weather and the current are rolled from the season's table with the world's generator, morning helpers act, waiting villagers try to move in (6.11), and every character that was not asleep and has `hasSlept` gets `modifier.woozy`.
- Rain: while it rains, farmland with nothing solid above it is wet, crops on it are never thirsty, and tanks with `rain` fill. When rain starts mid-catch-up the same holds.
- A season's and a weather's modifiers apply to every character and to the world stats for as long as they last.

### 6.2 Movement additions

- **Stairs** stand like a slab (`h = 2z + 1`) from every side. They are drawn as steps facing one way.
- **Ladders:** a ladder cell is air that can be stood in. Moving out of a ladder cell onto a neighbor is allowed at any height from the bottom of the ladder's unbroken run to one layer above its top, up or down, with no landing pause. Moving into a ladder cell from above does the same in reverse.
- **Fences** and closed **doors** block movement. An open door does not. `block.water` blocks movement like an edge (no swimming yet) and Leap does not enter it.
- `moveSpeed` and `breakSpeed` read the character's modifiers. The client predicts with the same numbers.

### 6.3 Catch-up (banked time and sleep)

`catchUp(state, ticks, ctx, opts) -> { state, summary }`:

1. Events of kind `grow`, `ripen`, `processDone`, `generate`, `planterReady`, `accumulatorDone` and `upkeepOut` that fall inside the window run in order, each at its own time, and whatever they schedule inside the window runs too. A machine stops when its inputs run out or its output is full. A thirsty crop waits unless it rains.
2. Every other event and every drop's fade time moves later by `ticks`.
3. `tick` goes up by `ticks`. The calendar moves only when `opts.calendar` is set (sleep), never for banked time.
4. `summary` counts what happened: stages grown by species, trees grown, items made by machine, items caught, mb of rain.

Banked time: on the first join after a world was empty, `elapsed = min(now - lastActiveAt, cap)` in ticks. Sleep: the ticks from now to 6:00, with the calendar.

### 6.4 Machines, tanks and generators

- **Auto processor:** when its input slots (and tank) satisfy exactly one recipe of its station, the output has room, and any `needsHeat` is met by a `heat` component within 1 cell, it takes the inputs and schedules `processDone`. On done it puts the output in and tries again. If two recipes fit, the one listed first in content wins (the validator warns).
- Players put things in and take things out through the machine screen, or with the quick verbs: `deposit` (the held stack goes into the first input slot that takes it) and `collect`. A machine can be picked up only when all its slots and its tank are empty.
- **Tanks:** `pour` moves 250 mb for each charge from a bucket and leaves the empty bucket. `fill` takes 1,000 mb into an empty bucket of a kind that can hold that fluid (magma needs the clay bucket). Rain adds 1,000 mb a minute to a tank under open sky.
- **Generators** roll their loot into their container every `everySec` divided by their boosts, and stop while it is full. A `near` boost is checked when the next roll is scheduled.
- **Helpers:** using a helper item on a tile entity with a matching, empty `helperSlot` puts it in, if the world is under its helper cap. A `speed` helper divides that machine's or accumulator's time. A `fillMb` helper adds water each morning. Breaking the tile entity or using an empty hand with the `collect` verb on the helper gives the item back. **Upkeep:** food sets `fedUntilTick`. Past it the helper or generator naps (no effect, a "Zzz" look) until fed. Nothing is ever lost.

### 6.5 Sieve and hammer

- `interact work` on a manual processor with an item in hand finds the one recipe of that station whose first input is that item and whose other inputs are in the player's bag or the station's container (the mesh), and starts it as the player's activity. Holding the button repeats it. Loot goes to the bag, or falls at the player's feet when the bag is full.
- A block broken with a tool kind listed in its `dropsWith` drops that table instead.

### 6.6 Farming additions

- Flowers grow in one step and never need water. Harvesting a grown flower with secondary gives the flower and may give seeds, and leaves the plant as a sprout that blooms again. Breaking it removes it.
- `fertilize` moves a crop to its next stage, a flower to bloom, or a sapling 60 s closer. One bone meal each.
- Ripe resource leaves are harvested with secondary and turn back into plain leaves, which ripen again.
- A planter takes a sapling or seed (it is used up), and is `ready` after the species' full time times 1.5. Harvest with secondary: half the species' usual harvest, rounded up, at least 1 (a tree gives logs and leaves as items). It then starts again by itself. The `collect` verb on a pot that is still growing empties it and hands back what was planted, and only an empty pot can be picked up.
- `seen.harvested` gets the species the first time each crop or flower is harvested ripe. This is what "different crops or flowers grown" counts.

### 6.7 Almanac and skills

- A quest is **open** when all its `needs` are done. Objectives of open quests are checked when something they depend on changes: an inventory (have), a counter, a `seen` list, a flag, a placed or removed tile entity or block (standing), and on the `census` tick (tiles, plots, standing with `perPlayer`). A `have` objective is met when any one online member holds the items. A quest that completes stays complete.
- Counters go up on: an item crafted (by recipe output), a tree or planter grown, a harvest, a thing collected from a generator, a night slept, a plot raised.
- `claimQuest` gives the rewards to the asking character if the quest is done and not in their `claimed`. It is refused with `inventory_full` if the items do not fit. Flags in `rewards` are set when the quest completes, not when it is claimed.
- XP is added where the content says. On a level up the character gets an event, and the passive is a modifier computed from the level.
- **Island tiles** are columns of the home zone whose top block has a walkable top.

### 6.8 Satchels and pods

Opening rolls with the world's generator. Items go to the bag or fall at the feet. A pod picks one outcome by weight among those the world's blooms allow. A `grow` outcome uses the `fertilize` rule on everything in range.

### 6.9 Land plots

- Using a Land Seed opens the plot picker. A plot can be raised when it is not raised, shares a side with a raised plot, and the world is under its plot cap.
- The first time anyone looks at a plot, three features are drawn for it and stored in `offer`. They never change until it is raised.
- `raisePlot(px, py, feature)` takes one Land Seed, writes the plot's grass patch and the feature into **empty cells only**, and sets `raised`. Any block or tile entity already there stays exactly as it is. A player standing in the way is lifted onto the new ground.
- The patch is drawn from `(seed, px, py)`: a rounded shape of about 36 columns at z 8 with dirt below, always touching the side of the raised neighbor the player picked it from.

### 6.10 Beds and sleeping

- `interact sleep` on a bed nobody else lies in: the character lies down and the bed becomes theirs (`bed`, the respawn point after a fall, replacing any earlier one). Moving gets up. A bed a villager lives in cannot be used.
- Lying for 3 s at any hour removes woozy and sets `hasSlept`.
- From 20:00: when every online player lies in a bed, the night is skipped after 3 s. When at least one does and others do not, a 60 s vote starts and everyone else sees "Sleep through the night?". Anyone awake can answer "Stay up", which ends the vote until someone lies down again. With no objection the night is skipped. Players who were not in a bed are not woozy after a vote.
- Skipping runs `catchUp` to 6:00 with the calendar, then the morning (6.1).
- With one bed per sleeper there is never a fight over beds, and a solo player just lies down.

### 6.11 Rooms and villagers

- `findRoom(grid, bedCell) -> { valid, tiles, missing[] }`: flood fill over standable cells from the bed at its floor height, stopping at walls (solid cells, fences, glass) that are at least 2 high, and at a door, which stops it on its own. It fails as `open` if the fill leaves through a gap or passes 120 tiles, and reports `too_small` under 12, `no_door`, `no_roof` (a floor cell with nothing solid within 6 layers above), `no_light` (no `light` component inside), `no_comfort`.
- Each morning, each villager that has not arrived, whose `arrival` holds, and for whom the world is under its villager cap, takes the first valid room whose bed belongs to no one, in reading order (by row, then column, then layer). They appear at the Azalea and walk home.
- **Day:** out to their spot in the plaza (a free standable cell within 5 tiles of the Azalea, by index) at 8:00, home at 18:00, in bed at 21:00, and home at once in rain.
- **Walking:** A* over standable cells with the walking rules (half steps, stairs, hops down, doors; not ladders), at most 2,000 nodes, replanned when blocked. With no path the villager takes a shortcut: a small puff, and they are there. They never fall, are never stuck and cannot be pushed off.
- If the home stops being valid the villager stays, says a `home_broken` line, and `interact talk` lists what is missing. If the bed is removed they wait at the Azalea and take a home again the next morning.
- `interact talk` gives a line for the hour and weather and opens their trades. A trade is a `craft` at their station, counted in `daily` against its limit.

### 6.12 The Azalea and the Blooming

- When a Bloom's capstone quest is done, the Azalea shows its `ready` look and everyone gets a toast.
- `interact bloom` on it starts the ritual: 10 s in which nothing else changes for the Azalea, then `blooms` goes up, the Bloom's flags are set (`bloom.1`), its caps apply, and everyone online gets the `bloom` event. Players elsewhere on the island see the sky change and a line of text. It cannot fail or be interrupted.
- `interact open` on the Azalea opens the lost and found basket. Anyone may take from it, nobody can put in.
- **Lost and found:** a drop whose time is up moves into the basket, merging stacks. If the basket is full the drop blinks and fades as in v0.1.

## 7. Network protocol (`packages/protocol`)

Version 3 with stage A, and one higher with each later stage that changes a message (section 15). A client and server that differ get the "please refresh" message as today.

### 7.1 Client to server (new)

| Message | Payload | Class |
|---|---|---|
| `interact` | new verbs: `work`, `pour`, `sleep`, `wake`, `talk`, `bloom`, `toggle` (door), `helper`, `feed`, `plant`, `fertilize`, `use` (satchel, pod: uses `slot`, no cell) | action |
| `machineMove` | `seq, x, y, z, from, to, count` (sides are `inv`, `in`, `out` with a slot) | action |
| `craft` | gains `villager?: VillagerId` in place of a cell | action |
| `claimQuest` | `seq, questId` | action |
| `pinQuest` | `questId, pinned` | action |
| `plotLook` | `seq, px, py` | action |
| `plotRaise` | `seq, slot, px, py, feature` | action |
| `sleepVote` | `stayUp: true` | action |

### 7.2 Server to client (new)

| Message | Payload |
|---|---|
| `welcome` | gains `clock { day, tickOfDay }`, `weather`, `blooms`, `flags[]`, `quests { done[], claimed[], pins[], progress }`, `skills`, `modifiers[]`, `plots`, `away?` |
| `questDelta` | `done[]`, `progress { questId: number[] }` (one number for each objective, only for open quests), and for the character concerned `claimed[]?`, `pins[]?` |
| `flagDelta` | `set[]` |
| `skillDelta` | `skill, level, xp, gained` |
| `modifierDelta` | `added[], removed[]` |
| `machineOpen`, `machineState`, `machineClosed` | `x, y, z, in[], out[], tank?, recipe?, doneAtTick?` to whoever has it open |
| `plotOffer` | `px, py, features[3]` |
| `plotRaised` | `px, py, feature` (the blocks follow as normal deltas) |
| `talk` | `villager, line, trades[{ recipeId, left }]` |
| `event` | new kinds: `away { summary }`, `morning { day, season, weather }`, `sleepVote { secondsLeft, sleepers }`, `nightSkipped {}`, `bloom { index }`, `pod { outcome, x, y }`, `levelUp { skill, level }`, `questDone { questId }`, `lostAndFound { item, count }` |

### 7.3 Synced state

```
WorldRoomState adds { day: uint16, minute: uint16 (game minutes since 6:00), weather: string,
                      current: uint8, blooms: uint8, villagers: map<VillagerSyncState> }
PlayerState    adds  { action: sleep, woozy: boolean }
VillagerSyncState    { x: float32, y: float32, h: int8, facing: uint8, action: uint8 }
```

### 7.4 Refusal reasons (new)

`locked` (a recipe or plot behind a flag), `needs_heat`, `wrong_fluid`, `tank_full`, `tank_empty`, `not_done`, `already_claimed`, `helper_cap`, `needs_open_side` (a net with a block on every side), `plot_cap`, `not_adjacent`, `bed_taken`, `too_early` (not used after all: lying down before 20:00 is simply a rest, so nothing is refused), `sold_out`, `not_ready` (the Azalea). Each has a warm line in `strings/en.ts`.

## 8. Host (`packages/host`)

- **Clock in:** the host takes real time from an injected clock (never `Date.now()` in sim). It writes `lastActiveAt` when the last player leaves, and runs banked catch-up when the next one joins, before their `welcome`. That player's `welcome` carries the `away` summary, and anyone joining in the next 60 s gets it too. Under 2 minutes away shows nothing.
- **Quest progress** is worked out on the host after each action from what changed, and sent as `questDelta` to everyone.
- **Machine screens** work like containers: one viewer list per tile entity, state sent on change.
- **Villagers** take a step every 4 ticks, in the tick after sleep. Their positions go into the shared view.
- **Census** (tiles, plots, beds per online player) runs every 5 s only while the capstone quest is open.
- **Saving** is unchanged: the new world fields ride in the world state, the new character fields in the character.
- **Load script:** the 8 bots also sieve, feed a kiln and raise a plot, on an island that has every v0.2 machine and four villagers (section 14).

## 9. Server and database

- No new tables. One migration: `worlds.blooms smallint not null default 0` and `worlds.day int not null default 1`, written by `save_world`, so the world list can show petals and the day.
- The world list and the world card show them.
- RLS is unchanged. The database test checks the two new columns cannot be written by a client.

## 10. Art checklist

Made through the `azalea-pixel-art` skill, drawn in Dotquill (D-050), on the locked palette (D-040). About 300 new sprites. Each stage has its own art PRs, and `content:validate` lists what is still to draw until the stage's last PR.

- **Stage A (Almanac):** the book (cover, page 9-slice, tab, node frames for locked, open, done and claimable, connector pieces), 47 quest icons where an item icon does not already fit (about 12 new), satchels (2), pin, claim tray, 4 skill icons, XP bar, lookup glyphs.
- **Stage B (Stone):** tiles for cobblestone, gravel, sand, dust, clay, bricks, glass, 2 slabs, 2 stairs (4 facings), ladder, fence (post and 4 arms), water (2 frames). Tile entities: sieve (2 work frames), rain barrel (3 fill levels), kiln (idle, working, ready), campfire (3 frames), crucible (empty, 3 fill levels), stone spring (2 frames), torch, lantern, door (closed, open). About 40 item icons. The machine frame (slots, arrow, tank gauge, flame).
- **Stage C (Days):** bed, table, stool, sleeping pose (2 frames), clock face, 4 season marks, 3 weather icons, "Zzz", woozy mark, stepped light rings (warm and glow, 3 sizes), drop shadow blobs (3 sizes), the away summary sheet.
- **Stage D (Growing):** 3 resource leaves and their ripe looks, 3 grafted saplings, 4 crops (4 stages each), 6 flowers (sprout, bloom), nets (2, empty and full), silk moth (2 frames, napping), worm and dew bug marks on a barrel, bonsai pot (empty, growing, ready), 10 compressed tiles, plot picker and 7 feature cards, drift pieces (6 small sprites), mystery pod, Land Seed, about 45 item icons.
- **Stage E (Blooming):** the Azalea (bud, ready, 5 petal looks, 16x32), 4 villagers as hair and outfit layers on the shared body with a walk and an idle, speech bubble tail, trade arrow, the shortcut puff.
- **Effects (D-049):** rain, the pickup sparkle and the Blooming, from the pixelfx trial or from Dotquill (call 21). Butterflies, the rainbow and the gust are engine particles and one 48x16 rainbow sprite.

One atlas page still holds it: 300 more 16x16 cells is far inside 2048x2048.

## 11. Client

### 11.1 Screens and HUD

- **HUD:** top right gets the clock, day and season, and the weather icon. Left edge gets up to 3 pinned quests with their progress, collapsible. Level ups and quest completions are toast pills. The claim tray is a small badge on the Almanac button with the number waiting.
- **Almanac** (J, book button, Select): tabs (only Sprout in v0.2), the quest graph with pan and focus movement, a quest sheet (text, objectives with progress, rewards, Claim, Pin, and the guide: the recipes the quest names, drawn by the lookup). A "What now?" button lists up to 3 open quests, the ones with the most progress first.
- **Recipe lookup** (R on a slot, long press, right stick click): how the item is made and what it is used in, from content: recipes, sieve rows, hammer steps, drops, harvests, trades. Locked recipes show the quest that opens them.
- **Machine frame:** one screen for every auto processor: input slots, arrow with progress, output slots, tank gauge, heat mark. Quick deposit and collect work without opening it.
- **Skills:** a tab in the bag with the four skills, level, bar and passive.
- **Plot picker:** the 3x3 map with raised plots, the ones that can be raised, then the three cards and Confirm.
- **Talk:** a speech bubble with the line and a Trade button that opens the craft list for that villager, with what is left today.
- **Away summary:** a sheet on join, warm and short ("While you were away: 6 turnips grew up, the kiln fired 12 bricks, the nets caught 9 things").
- **Sleep:** the vote prompt with "Stay up" and a countdown, then a fade to morning with the day and weather.
- **Settings:** lighting full or low.

### 11.2 Light and depth (D-049, D-063)

Client only. It never changes what the rules see. It comes in two PRs: 8 (the base) and 9 (the look).

**In PR 8, the base:**

- **The color of the hour.** A color for dawn (6:00), day (8:00 to 17:00), dusk (19:00) and night (21:00 on), flowing from one to the next with every game minute. Never dark enough to hide the island. A rainy day is a little cooler. The sky behind the world takes the same color.
- **Light sources.** At dusk and at night every light (a torch, a lantern, a campfire, a kiln at work, a torch in hand) lifts the dark around it in a soft pool sized by its reach, with a calm flicker. Light falls off smoothly, in steps of one world pixel, so it stays on the pixel grid (D-063).
- **Depth shade.** Everything below the ground the player stands on is tinted dimmer and cooler, layer by layer, down to 6 layers. A drop reads as a drop, and a pit reads as a pit.
- **Thrown shadows.** The light comes from the top left. A block one layer up to the north or the west throws a short shadow on the top beside it, so a step up reads as a step up.
- **How:** a light map with one texel for each world pixel in view (the color of the hour, pools added into it), multiplied over the world camera's picture by a Phaser 4 Blend filter. The sky is another scene and is tinted on its own, so light never spills onto the air. Depth shade and thrown shadows are worked out when a strip is built, as a tint and one extra quad, and cost nothing per frame. By day the filter is off.
- **The low setting** (the menu, kept on the device) keeps the color of the hour only.

**In PR 9, the look:**

- **Walls stop light.** Light flows from the cell of its source through every cell that is not a full block, and the way it takes counts against its reach (the reach plus one and a half tiles, stepping to a neighbor or across an edge). A wall leaves its far side dark, a gap or a doorway lets light through, and light bends around a post or the end of a wall but does not get far. Glass lets light pass (`BlockDef.clear`). What is drawn inside a pool but reached by no light is painted back to the color of the hour in the light map, half a tile at a time. It is worked out again only when a block changes or a light moves to another cell.
- **Shadows under things:** an oval of ink at about a third alpha under every character and drop, and beside every tile entity that blocks the way, set a little to the right and down as the light comes from the top left. It is longer at dawn and at dusk and fainter at night. Under a character it stays on the ground in a leap, so the height of the leap shows.
- **Glow that blooms:** each light source carries a small halo, added over the picture, so the flame spills a little past its own edges. It follows the calm flicker and shows only when it is dark. (The Azalea and magma get theirs when they become lights, in stage E and later.)
- **A cursor that shows height:** the target mark is 16x28 and wraps the whole cell, the top and the front, as one box (`ui.cell_ok`, `ui.cell_blocked`, D-066). When a block in front hides the front of the cell, its second frame marks only the top. Beside the prompt the HUD writes the layer aimed at and how far it is from the ground underfoot: "Layer 10, 1 up", "Layer 7, 2 down", or "Layer 9" when level. It shows with a pointer, a stick and touch alike, because it follows the aim and not the mouse.
- **Fog of depth:** past 3 layers below the feet the depth shade also drifts toward the blue of the sky, on top of getting dimmer. It is part of the same tint, so it costs nothing.
- **The low setting** keeps the shadows under things and the cursor, and leaves out the pools, the walls and the halos.

Budget for both: 60 fps on a mid-range phone with 20 lights on screen, at most 4 extra draw calls.

### 11.3 Effects trial (D-049, result in D-064)

`tools/fx-bake` renders effects with a checkout of pixelfx, puts every pixel on the locked palette and writes them as sprite sources under `packages/art/pixel/fx`, which the atlas tool reads like any other sprite. The trial was to bake rain (a looping 4 frame sheet), a pickup sparkle and the Blooming burst, and it passes for an effect when it sits well beside the hand-drawn art, every pixel maps onto the palette, and the page budget holds.

**Result** (PR 9b):

| Effect | pixelfx source | Baked | Verdict |
|---|---|---|---|
| Blooming burst | `nature/healing-bloom` | 33 frames of 86x107 at 10 frames a second | **Kept** as `fx.bloom_burst`: a flower that opens in pink and gold is the right size and mood for a Blooming. Wired to the event in stage E |
| Pickup sparkle | `pickups/collect-burst` | 9 frames of 69x77 | **Not kept.** It bakes cleanly, but it is over four tiles wide: far too big for an item hopping into a bag. pixelfx has no smaller pickup effect |
| Rain | `weather/rain` | Not baked | **Not kept.** It is one 320x180 picture for the whole screen with a loop of 240 frames (80 at 10 a second, 4.6 million pixels, more than a whole atlas page), and it cannot be cut into a small looping tile |

- **Why:** pixelfx draws for a 24x38 character on a 320x180 screen. Azalea's character is 16x24 and its tiles are 16 pixels, so pixelfx effects are set pieces here, not small touches.
- **So (D-064):** pixelfx is adopted for **set pieces** (a Blooming, a boss entrance, a festival firework), baked this way. **Small and screen-wide effects are engine particles**: rain, pickup glints, dust, leaves. Their few sprites are drawn in Dotquill.
- **How a bake works:** `pnpm fx:bake [path]` (the path defaults to `PIXELFX_DIR`, then to a `pixelfx` folder beside the repository). The effects and their colors, by palette name, are listed in `tools/fx-bake/src/effects.ts`, with the one pixelfx commit they are baked from: the tool refuses any other. A pixel at least 55 percent solid becomes its nearest palette color, anything fainter is dropped (D-048: no half alpha in a sprite), the shared empty border is trimmed and the anchor is written to `sprites.meta.json`. The baked files are committed, so CI and the game never need pixelfx. The atlas page grew from 512x512 to 1024x512.
- **Lint:** sprites in the `fx` category are held to the palette and to nothing else. Sparks are lone pixels by nature.
- **In the client:** `effectFrame` plays a baked effect once, and the scene can play one over the world. A dev build has `__azalea.effect(sprite, x, y, z, hold?)` to look at one.

**Engine particles** (PR 9c, D-064): the small and screen-wide effects. Each one is a plain function of the time (`apps/client/src/game/particles.ts`), so the client keeps nothing but the sprites, and all of them share the atlas.

- **Rain.** While the weather wets farmland, drops fall across the whole view: 110 on a 320x180 view and as thick on any other, half on the low setting. Each drop falls on its own line through the world at 170 to 250 pixels a second, leaning with its sprite, so the rain stays put when the camera moves. About 10 spots at a time show a two frame splash, only where a drop would meet the top of a block. Rain comes and goes over 1.5 seconds. It is drawn in the world, so the night dims it. Sprites: `fx.rain_drop`, `fx.rain_splash`.
- **Pickup glints.** When a drop vanishes within 1.6 tiles of a player, five small golden glints fly up and out from where it was and fade in 0.36 seconds (`fx.glint`, three frames). A drop that fades into the lost and found, far from anyone, does not glint.
- The local test server wakes a world named "Kit: Rain..." to rain (`WorldHost.setWeather`, beside `setHour`).

### 11.4 World drawing

- Stairs and ladders pick their front sprite from the facing. Fences join their neighbors with arm sprites. Water animates in 2 frames.
- The drift: small sprites floating past the edge the current comes from, client only, a few on screen.
- Villagers are drawn like other players, with a name and no tag.
- A plot that rises is drawn rising for 1.5 s from the block deltas.

## 12. Input on the three platforms

| Action | Keyboard and mouse | Touch | Gamepad |
|---|---|---|---|
| Almanac | J | Book button | Select |
| Recipe lookup | R on a slot or the thing in hand | Long press a slot | Right stick click |
| Chat | Enter | Chat button | X (it was View in v0.1, which is the Select that now opens the Almanac) |
| Quick deposit, work, pour, talk, sleep, harvest | Secondary (right click or E), the HUD names it | B button or tap | A |
| Quick collect | Secondary with an empty hand | The same | The same |
| Stay up (vote) | Button, or N | Button | B |

Every new screen is reachable and usable with focus movement on a gamepad and has 44 pixel targets on touch. The quest graph pans with drag, stick or arrows. Nothing is hover only: the quest sheet opens on select.

## 13. Acceptance tests

Automated. **S** sim, **H** host over the in-memory transport, **D** database, **E** browser smoke. Numbers continue from v0.1 (1 to 40).

Almanac and skills
41. S: a quest opens when its needs are done, completes when its objectives hold, and stays complete when they stop holding.
42. H: two members, one crafts the item. The quest completes for the world, both can claim once, a second claim is refused, and a member who joins a week later can still claim.
43. H: a claim with a full bag is refused and can be made again later.
44. S: XP follows `round(60 * level ^ 1.7)`, the level stops at 50, and each passive changes its number (break time, a second harvest roll, durability).
45. Content: the Sprout tab has no cycle, every quest is reachable, and no quest needs an item that only comes after it (5.9).
46. H: a v0.1 save (version 2) loads as version 3, and an island that already has a workbench, barrel and chest completes those quests on the first check.

Stone, water and fire
47. S: a sieve with a string mesh turns dirt into the string table, and with a flint mesh into the flint table. Without a mesh it is refused.
48. S: a hammer on cobblestone drops gravel, a pickaxe drops cobblestone. Gravel to sand to dust the same way.
49. S: a kiln with clay and a twig makes a brick in 12 s, stops with no fuel, stops with a full output, and starts again when emptied.
50. S: a crucible with no campfire beside it does nothing, and with one makes 250 mb of magma from each cobblestone up to 1,000.
51. S: a bucket pours 250 mb for each charge, a wood bucket cannot take magma, a full tank refuses.
52. S: a rain barrel under open sky fills in rain and not under a roof.
53. S: a stone spring makes a cobblestone every 20 s and stops at a full slot.
54. H: a machine with anything in it cannot be picked up. Emptied, it can, and nothing is lost.
55. S: stairs climb like a slab. A ladder takes a player up 3 layers and down again with no pause. A fence and a closed door block, an open door does not.

Days
56. S: 24,000 ticks make a day, the season changes after 28, and the weather roll repeats for one seed.
57. S: rain wets open farmland and crops under it do not get thirsty.
58. S: `catchUp` over 30 minutes grows a watered crop through its stages until it is thirsty, runs a kiln until its fuel is gone, fills a net until it is full, and moves leaf decay, drying farmland and drop timers later by the same 30 minutes.
59. H: a world left for 3 hours gets exactly 1 hour, the calendar has not moved, and the first player back gets the summary. A world left for 1 minute gets no summary.
60. H: nothing changes during the empty linger (v0.1 test 32 still holds), and the time is owed on return.
61. H: one player alone lies down at 21:00 and wakes at 6:00 the next day with crops grown. Lying down at noon changes no clock.
62. H: of three players, one in bed starts a vote. "Stay up" ends it. With no answer in 60 s the night is skipped and nobody is woozy.
63. H: a player who has slept before and is awake at 2:00 is woozy until 8:00 or until 3 s in a bed. One who never had a bed is not.
64. H: a fall into the void respawns at the player's bed, or at the Azalea when the bed is gone.
65. H: a drop left for 10 minutes is in the lost and found. With the basket full it fades.

Growing
66. S: a plot can be raised only beside a raised one and under the cap. The three offers are the same each time they are asked for.
67. S: raising a plot over a player's chest, a planted crop and a plank bridge changes none of them.
68. S: a grafted sapling grows into its tree, its leaves ripen, harvesting gives the material and they ripen again. Near what it likes it ripens 1.5 times faster.
69. S: a net with no open side is refused. On a windy day facing the current it catches 2.25 times as fast.
70. S: a silk moth with no food naps and makes nothing, and works again when fed. A worm halves the barrel's time. A fifth helper is refused in Bloom 1.
71. S: a bonsai pot gives half a harvest at 1.5 times the time and starts again.
72. S: 9 cobblestone compress and uncompress with nothing gained or lost, twice.
73. S: every pod outcome leaves every block and tile entity as it was, and a gust moves no drop off the island.
74. S: harvesting ten kinds counts ten, harvesting one kind ten times counts one.

Blooming and villagers
75. S: `findRoom` accepts a closed room of 12 tiles with a door, roof, bed, torch and stool, and names what is missing for each thing removed.
76. H: the capstone completes only with all seven parts true, with one bed for each of two online players.
77. H: `bloom` before the capstone is refused. After it, `blooms` is 1, the flag is set, both players get the event, and the save holds it.
78. H: the next morning each villager with a free valid home moves in, in bed order. With two homes, two move in and two wait.
79. S: a villager walks home through a door and up stairs. With the path walled off they arrive by shortcut. They never stand in the void.
80. H: a trade takes and gives the right things, stops at its daily limit, and is back the next morning. Bram's Land Seed cannot pass the plot cap.
81. H: removing a villager's wall keeps them, and talking lists what is missing.

Other
82. H: every new client message with a bad shape, a plot outside 0 to 2, an unknown quest or a villager out of reach is refused and changes nothing.
83. S: with one seed and one list of actions, two runs through a full day, a night skip and a plot give identical state.
84. Content: every v0.2 item is reachable from the starter island. Every string and sprite exists.
85. D: clients cannot write `worlds.blooms` or `worlds.day`.
86. E: phone and desktop. One opens the Almanac, claims a quest and pins the next. The other sees the quest done and claims too.
87. E: one player works a sieve with touch, puts clay and a twig in a kiln with a mouse, and takes the brick out with a gamepad.
88. E: a solo player lies down in a bed at night (dev clock set forward) and sees the morning. The clock and the night tint are on screen at 360x640 and 1920x1080.
89. E: a scripted Blooming on a prepared island (dev hook): the petal opens for both browsers, and after a reload it is still open.

**Solo check (manual, 1 person, on the live site):** from a fresh world, reach the first Blooming using only the Almanac for guidance. Note every moment of "what now?". Once on keyboard and mouse, and at least the first two chapters on a phone.

**Playtest script (manual, 3 or 4 people, two sessions of an hour, a day apart):** finish Roots together, build a sieve and a kiln, each claim the same quests, sleep through a night by vote, raise a plot, leave, come back the next day and read the away summary. Check that nothing was lost and nobody was left behind.

## 14. Performance checks

- Load script on a full v0.2 island (every machine, 40 crops, 6 nets, 4 villagers, 8 bots): tick under 2 ms on average and under 10 ms at worst.
- A banked hour (72,000 ticks of catch-up) finishes in under 200 ms.
- A census takes under 1 ms. A villager path takes under 2 ms, and at most one path is planned a tick.
- Network under 20 KB a second per client.
- Client: 60 fps with lighting on full, 20 lights and rain, on a mid-range phone. Under 60 draw calls.
- Machines, generators and growables never poll: everything is on the event queue.

## 15. Build order

One PR each, in this order. Each stage ends with a deploy that is fun on its own. Art PRs run alongside their stage.

| # | Stage | PR | Contains | Passes |
|---|---|---|---|---|
| 1 | A Almanac | Content and schemas | Quest, objective, skill and modifier schemas, the quests that v0.1 content can already satisfy (Roots), the common satchel, XP on v0.1 actions, validator changes, and the five sprites it needs | 45 |
| 2 | | Sim and host | Save version 3 shapes, quests, counters, claims, skills, modifiers, satchels, migration 2 to 3, protocol 3 | 41 to 44, 46 |
| 3 | | Client | Almanac, pins, claim tray, skills tab, recipe lookup | 86 |
| 4 | B Stone | Content | Stone chain, fluids, machines, shapes, their quests | 84 for stage B |
| 5 | | Sim and host | Auto processors, tanks, generators, heat, sieve, hammer, stairs, ladders, fences, doors, protocol 4 | 47 to 55 |
| 6 | | Client | Machine frame, quick verbs, new shapes drawn | 87 |
| 7 | C Days | Sim and host | Clock, calendar, seasons, weather, catch-up, banked time, beds, sleep, woozy, lost and found, protocol 5 | 56 to 65 |
| 8 | | Client | HUD clock, sleep, away summary, light and depth: the base | 88 |
| 9 | | Client | Light and depth: the look (11.2) | 88 (the layer beside the prompt) |
| 9b | | Effects trial | `tools/fx-bake`, three effects, the decision (D-064) | 11.3 |
| 9c | | Client | Engine particles: rain on screen, pickup glints (11.3) | 88 (a rainy world runs) |
| 10 | D Growing | Content: the garden | Crops, flowers, bone meal's use, the garden's seeds in the sieve tables, quests 29 and 30 | 84 so far |
| 10b | | Content: orchard and sky | Grafting bench, resource trees, nets, silk moth, helpers, bonsai pot, quests 34 to 42 | 84 so far |
| 10c | | Content: land and surprises | Plot features, the Land Seed's use, compressed blocks, mystery pods, quests 31 to 33 and 43 | 84 for stage D |
| 11 | | Sim and host: farming and orchard | Flowers, bone meal, ripening, picking, planters, protocol 6 | 68, 71, 72, 74 |
| 11b | | Sim and host: sky and helpers | Nets and the drift table, open sides, helpers, upkeep | 69, 70 |
| 11c | | Sim and host: land and surprises | Pods, plots, their messages | 66, 67, 73 |
| 12 | | Client: garden and sky | Prompts for the new verbs, bloom, pot, net and nap looks, pods, the grafting bench screen | Manual check on three inputs |
| 12b | | Client: land | Plot picker (protocol 7: `plots` and `blooms` in `welcome`), a plot rising, the drift | Manual check on three inputs |
| 13 | E Blooming | Content | Blooms, villagers, trades, the last quests | 84, 45 in full |
| 14 | | Sim and host | Rooms, villagers, trades, the Azalea, the ritual, census, protocol 9 | 75 to 83 |
| 15 | | Server | Migration, world list petals and day | 85 |
| 16 | | Client | Villagers, talk and trade, the Blooming, the Azalea's looks | 89 |
| 17 | Wrap-up | | Load script on a v0.2 island, a scripted solo run of the first two chapters, strict art, changelog, exit checklist | Section 14 |

Art: each content PR draws the sprites it needs in the same PR, so CI stays on `--strict-art` all the way (the owner's call after stage A, PR 1). A large stage may split its content into smaller PRs to keep that reviewable.

Notes from building:
- **Wrap-up, PR 17 (load, the solo run, the exit checklist).**
  - **The load island** (`tools/load/src/island.ts`) is the island of section 14 built in code: every v0.2 machine and station stocked with a recipe's worth of inputs (each with a campfire beside it), 40 crops on wet farmland, six flowers, three grafted saplings, six nets on the edge, a silk moth, four homes with Fern, Bram, Pip and Wren, and the first Blooming done. `pnpm load` runs on it by default (`--starter` for the bare island) and also times one banked hour of the same island. Measured on a busy desktop: mean tick 0.25 ms, 99th percentile 0.75 ms, worst 5 to 7 ms, 14.1 KB a second per client, a banked hour in 7 to 10 ms. Now and then a single tick at a random moment takes 12 to 18 ms. Those land on different ticks from run to run while the seeded run repeats exactly, and the garbage collector does not explain them, so they are the machine, not the tick.
  - **What was slow, and what changed.** The first runs had ticks of 60 ms. (1) **A villager aimed at a plaza cell nobody could reach** (a pit the bots dug by the Azalea, a cell walled in by blocks), and a search that cannot reach its goal looks at every cell of the island before it gives up. Plaza spots are now only the cells a small flood reaches, in from every cell of the edge of the plaza square. (2) **The island-wide rules ran in one tick:** grass spread, the gift check and sprouting all fall on the hour, which is also when villagers set out. Each now starts one, two and three ticks after its period, so each has a tick of its own (`ruleEvents`; an island saved before keeps its old times). (3) **Reads got cheaper for everyone:** a grid remembers the chunk it last read, a column read starts at the highest layer a body could step up to instead of at the sky, `forEachBlock` walks a chunk without a division per cell, and a villager step keeps each cell it read and its plaza spots until the island changes. None of these changes an answer.
  - **`pathNodes` is 400, was 2,000.** The longest path the villagers found on the load island used about 250 cells. A path that is found takes 0.2 to 1.9 ms. A search that gives up at 400 cells takes 2 to 2.5 ms, a little over the 2 ms of section 14, and then the villager puffs to where it was going, which was already the rule. 300 was tried: it made 38-step paths fail as well, and saved little.
  - **A census** (a whole quest check with tiles and homes counted) took at most 0.7 ms.
  - **The scripted solo run** is a sim test (`solo.test.ts`): one player on the real starter island plays Roots and Stone with nothing given, by real actions and waiting. Only the walking is skipped: the player steps to where the next job is. On its seed it takes about 100 minutes of game time (5 game days): 205 things broken, 24 crafts, 36 things placed, the 40 tiles laid in plank slabs, a turnip grown with water scooped from the open sky, and every one of the 17 rewards claimed.
- **Stage E, PR 16b (client: the Blooming and the Azalea's looks).**
  - **The Azalea's look is worked out on each client** from `blooms` and the done quests (as PR 14 planned): the closed bud, `ready` once the next Bloom's capstone is done, then `petal1` to `petal5`. A client learns of a new petal from the `bloom` event and of a capstone from the quest delta, so both redraw it at once.
  - **A ready Azalea offers the petal, not its basket.** While the capstone is done and the petal is closed, the secondary action on the Azalea is `bloom` ("Open a petal"). Once it opens, the Azalea opens its lost and found basket again. Nothing is in the basket that cannot wait the few seconds a ritual takes.
  - **Protocol 10: a `ritual` event** (cell and seconds) goes to everyone when the ritual begins. The host only said so at the end before, so a friend across the island could not see the 10 seconds happen. The baked burst (`fx.bloom_burst`, D-064) plays over the Azalea and holds its last frame until the petal opens. Then the sky flashes pink for a moment, except for anyone who asked their system for less motion.
  - **Toasts for everyone:** "The Azalea is ready to bloom. Go and see!" when the capstone is done, "The Azalea is opening..." when the ritual begins, "A petal opened! The sky feels a little more whole." when it ends.
  - **The dev hook for test 89** is a host method, `finishQuests`, that marks quests done with every quest they need, as if their objectives had held, and sets their flags. Only the local test server calls it: a world whose name starts with "Kit: Bloom" wakes up with the Sprout capstone done. The smoke test opens the petal from one browser and checks it opened in both, and again after a reload.
  - Trades say "Trade 1" and "Trade all" on their buttons, not "Make".
- **Stage E, PR 16 (client: villagers, talk and trade).** The Blooming ritual and the Azalea's looks follow in PR 16b.
  - **Villagers are drawn with the shared character** (PR 13). Their definition names a hair style and an outfit, and the client looks them up in the character guide. They glide between patches like other players. Asleep in a bed they are tucked in, and asleep anywhere else they doze standing up under a "zzz".
  - **Aiming at a villager talks to them.** It works under the pointer (anywhere on the sprite, the one in front when two overlap) and in the cell we face (keyboard and gamepad). It needs the same reach as any other use. The prompt reads "Talk to Fern", and the scene sends `interact` with verb `talk` at the cell the host looks in (`floor(x)`, `floor(y)`, `floor(h / 2)`).
  - **The talk screen** shows what they said and, when their home is not valid, what it lacks, one line per room problem. Trade opens their trades: the craft list at their station, showing only the recipes they offered, each capped at what is left today ("2 left today", "All gone for today"). A trade sends `craft` with `villager` in place of a cell. The count goes down on screen at once. If the host refuses, the client talks to them again, and the answer refreshes only the counts, so the line stays the same.
  - **"Fern moved in. Say hello!"** is a toast for everyone. A shortcut shows a small puff of dust (`fx.puff`, four frames drawn in Dotquill, D-064) on the ground where they come out.
  - The renderer check page (`/dev/terrain`) has Fern standing near the start, and she answers a talk with all her trades, so villagers, the talk screen and the trade screen can be seen without a Blooming.
- **Stage E, PR 15 (server: petals and the day on the world list).**
  - **The columns are copies, written by `save_world` from the state it is given.** It reads `blooms` and `time.day` out of `p_state`, so the server's save call and its arguments are unchanged, and the copies can never disagree with the save they came from (one transaction, D-046). A state without them (a v0.1 save) leaves them as they were. The migration fills them in for worlds already saved.
  - **Checks in the database:** `blooms` is 0 to 5 and `day` is 1 or more. Members can read both, as they read a world's name. No client can write either, by the same grants as every other column of `worlds` (acceptance test 85, `supabase/tests/v02_world_progress.test.sql`).
  - **The world list** shows each world's day and the Azalea under its name: "Day 12, 1 petal open", "the bud is closed" before the first Blooming, "in full bloom" at five. `WorldSummary` gains `blooms` and `day`. A new world reads day 1 with the bud closed until its first save.
  - **There is no separate world card yet.** The world list row is the card. A fuller card (season, who is online) can come with the menu work of a later milestone.
  - **An open page from before this deploy** still parses the world list with the old strict schema and will show an error there until it is refreshed. Joining a world is unaffected, so no protocol bump.
- **Between stages, PR 14d (client and art: edges for every block, leaves with holes, see-through water, D-068).**
  - **Edge sets are made, not drawn.** `tools/atlas/src/edges.ts` lays the two masks over every block top and front at build time. The hand-drawn edge sets and the generic rim of PR 14c are gone, so the atlas page stays at 1024x1024 with an edge set for every full block. A front that turns with its facing has no edge set and is drawn plain.
  - **Rough edges never have holes.** The bites of the hand-drawn grass edge cut through to the sky along the sides of a block. A rough look now only thickens the outline.
  - **Leaves are cut out, not faded.** The first try drew leaves at 0.86 alpha, which darkened wherever two leaf faces overlapped and was not what the owner meant. Now the leaf faces have holes (Minecraft style), are drawn solid, and hide nothing (`cutout`), so leaves deeper in a canopy show through the holes. A leaf edge set keeps the holes and closes its outline over them.
  - **See-through water.** A see-through block hides nothing behind or under it, except another see-through block, so a pond is not drawn twice over. Water's front is cut to 9 pixels, and the bank's front shows through the water to its south. Its foam is a piece sheet with the water's frames, animated in step.
  - **Sway is drawing only.** `wind.ts` gives a lean of 0 or 1 pixel from the time and the cell, a gust that crosses the island from the north west. The scene moves swaying faces each frame, and does nothing with reduced motion.
  - `faceAt` now checks a piece's width, so picking a block by an edge quarter finds the quarter under the pointer.
- **Between stages, PR 14c (client and art: edges where ground ends, height light, D-067).**
  - **Edges are pieces, not tiles.** `edges.ts` picks a piece for each quarter of a top from the neighbors beside it and across its corner, and a piece for each half of a front from the neighbors west and east and whether anything is under it. `strips.ts` emits each piece as its own face, named `<frame>@x,y,w,h`, and the scene adds that rectangle to the atlas the first time it is drawn. A top with ground all round stays one whole face, so a field costs what it did.
  - **Ground joins ground.** A neighbor counts when it is a cube or a liquid on the same layer, of any kind, so a dirt path through grass has no edge between them and a pond has no cliff around it. Blending one ground into another is not done yet.
  - **The rim is an overlay.** A cube with no set of its own keeps its faces and gets `ui.rim.*` pieces of kind `rim` on top. `faceAt` skips them, as it skips shade, so picking still finds the block.
  - **Height light is in `depthTint`.** A blitter bob only multiplies, so level ground is drawn at 0.92 and each layer up brightens toward 1.
  - **Still to come:** see-through, swaying leaves and lower, see-through water with a foam edge, in the next PR.
- **Between stages, PR 14b (client: 12 pixel fronts and a one box cursor, D-066).**
  - **A layer is 12 pixels up the screen.** `strips.ts` has `LAYER = 12` beside `TILE = 16`, and `topPy` and `floorPy` give the top of a cell and its floor. Everything that turned a layer into pixels goes through them: faces, picking, the aim, effects, tile entities, beds, lights and a body's height over the ground. A slab or stairs is half a layer, 6 pixels.
  - **Open sky is picked by its height on the picture**, not by a row of tiles, because rows of tiles and layers no longer line up. `skyCell` finds the cell of a layer under that spot.
  - **The unlit parts of a pool of light are cut in 4 pixel strips**, a step that every top and full front starts on. The edge of a slab can be 2 pixels off.
  - **The fronts were shortened, not redrawn:** each lost 4 rows (2 for a slab or stairs) chosen so that each material keeps its pattern: whole boards for planks, whole courses for bricks, the fruit on ripe leaves and a rung every 4 rows on a ladder. The edge sets and new looks of the main grounds come in the art PR. Fences keep 16x16 sprites, standing on the floor of their cell.
  - **The cursor is one box**, 16x28, with a second frame for the top alone. The scene picks the frame, so it no longer crops.
  - The dev server hands out stacks of blocks and shapes in a world whose name starts with "Kit: Build".
- **Stage E, PR 14 (sim and host: rooms, villagers, trades, the ritual).**
  - **Beds are taken in reading order**, by row, then column, then layer. The spec said "in the order the beds were placed", but a world does not keep that order, and storing it on every bed would be a save change for a tie a player hardly sees. Section 6.11 says so now.
  - **A door stops the room's fill on its own.** A door is one cell high and a body needs two, so a doorway can have nothing above it. Counted as a wall 2 high, a door would always have let the fill out.
  - **Villagers do not climb ladders.** They walk with the same `walkInto` rule as a player's column check (half steps, stairs, hops down of up to 3 layers) and open doors as they pass. A home up a ladder is reached by the shortcut puff.
  - **The villager step is part of the tick**, every 4 ticks after sleep, not a repeating scheduled event. It has no cell and must not be pushed later by a catch-up, so the event queue added nothing. A step plans at most one path, and works out the plaza spots at most once. One villager costs under 0.01 ms a tick.
  - **A stool** (`te.stool`, a `seat`, three planks) is new, so a first home can be comfortable without waiting for later furniture.
  - **The Azalea's `ready` and petal looks are worked out by the client** from `blooms` and the done quests, so nothing about them is stored.
  - **An unknown villager in a trade is `wrong_target`**, like an unknown station, since villager ids are checked for shape in the message and against the world in the sim.
  - **Protocol 9.** `interact` gains `talk` and `bloom`, `craft` gains `villager` (never with a cell), there is a `talk` server message and `arrived`, `puff` and `bloom` events, and the reasons `sold_out` and `not_ready`. The Colyseus state gains `blooms` and a `villagers` map.
- **A fix before PR 14: a sieve says when it needs a mesh (protocol 8).** A playtester could not sieve dirt. Sieving works, but with no mesh in the bag or in the sieve the refusal was `missing_items`, "You don't have everything for that yet", and nothing said a mesh was the missing part. `work` now refuses with the new reason `needs_part` when the thing in hand fits a recipe and only a part that is not used up is missing. The client cannot predict it, because what sits inside a sieve goes only to whoever has it open, so the cursor stays green and the host's answer names the part. A new refusal reason is a changed message, so the protocol moves to 8 and PR 14 to 9.
- **Stage E, PR 13 (content: Blooms, villagers, trades, the last quests).**
  - **A villager's arrival is a list of objectives**, not a `Condition`: Wren waits for `bloom.1` and a resource tree grown, which is a world counter, and the Almanac already checks counters. The host will check arrivals with the same code as quests. Chapter 10 says so too.
  - **A Bloom holds no caps.** The plot, helper and villager caps were already numbers in `balance.ts` by Blooms done, so `BloomDef` is `{ id; index; name; capstone; flags }`. The stage E balance values are in: `rooms`, `villagers` and `bloom.ritualSec`.
  - **Trades are recipes at `station.villager.<name>`** with `dailyLimit`, made at once. "3 seeds of any v0.2 crop" and "2 flower seeds" are a trade for each kind, and **each kind has its own daily limit** (the kinder reading: a world can get 6 of each seed a day, not 6 in all). A potato is its own seed. Fern takes `4 flower` by tag, so any flower counts. Only a villager's trade may have a daily limit, and a villager must have trades and a station no machine or other villager has.
  - **Reachability:** a Bloom's flags count once its capstone does, and a villager's station once every objective of their arrival can hold. So every trade, and quests 45 to 47, can only be reached through the capstone, which needs the stone spring, the garden and three plots. `{ villagers: n }` counts as possible when n villagers can arrive, `{ freeHomes: n }` is a matter of time like tiles. With this, acceptance test 45 passes in full: 47 quests, no loop, all reachable.
  - **Two new objectives**, `freeHomes` and `villagers`, for quests 46 and 47. Until PR 14 brings rooms and villagers, the sim counts both as 0, which changes nothing: they sit behind `bloom.1`, and only the ritual of PR 14 sets it.
  - **`te.azalea_bud` is `te.azalea` now**, with its looks `ready` and `petal1` to `petal5`, at 16x32 with a mound of earth. A save is not migrated for it: every saved tile entity goes through a rename table as it loads (`RENAMED_TILE_ENTITIES` in the host), whatever its save version, so an older chunk keeps its basket and what is in it.
  - **Villager looks are extra styles of the shared character:** four hair styles (bun, crop with a beard, a courier cap, braid) and four outfits as ramp swaps (sprout, slate, sunny, russet), after the three a player can pick. `PLAYER_LOOKS` (3) in the protocol says how many are the players', and the bag shows only those. The trade arrow and the shortcut puff are client art, drawn with the client in PR 16.
  - **Names and lines are placeholders** for the owner (open question 4): 14 lines each, warm and short.
- **Stage D, PR 12b (client, part 2: land).**
  - **Protocol 7.** `welcome` gains `blooms` and `plots`: the plots the players raised, each with its feature. The starter island is not listed (it is always raised), and neither is a plot that was only looked at, since its offer goes to whoever looks. The villagers and the Blooming of PR 14 move to protocol 8.
  - **The plot picker** opens from the bag, where a Land Seed has a "Choose land" button next to where a satchel has "Open". It is the 3x3 map with home in the middle, raised plots with their feature, the plots that can be raised, the ones too far out (no raised neighbor) and the ones that wait for a petal. Picking a plot asks the host for its offer once (looking is free and an offer never changes), then the three cards, then Raise. The picker works the cap out with the host's rules, from `plotCapFor` and `plotOrigin`, which the sim now exports, and the host still has the last word. When the plot rises the picker closes for whoever raised it, and everyone gets a toast.
  - **A plot rises** in the scene for 1.5 s: the host sends `plotRaised` and then, in the same tick, the blocks and tile entities. For half a second after `plotRaised` every cell that fills in or around that plot is marked, and those faces and things come up 24 pixels from below and fade in. Only cells that were empty rise, so a neighbor's ground under the path stays still.
  - **The drift** is engine particles beside the rain: four pieces on a 320x180 view (two on the low light setting), floating in from the edge the current comes from, 9 to 16 pixels a second and half as fast again on a windy day, the same factor the nets use. They are drawn behind the island, so they only show over the open sky. Six 8x8 Dotquill sprites after the drift table: twig, leaf, fiber, pebble, seed, petal. The client's `Sky` now reads `current` from the synced state.
  - **"Kit: Garden"** on the local test server also hands out three Land Seeds.

- **Stage D, PR 12 (client, part 1: garden and sky).**
  - **PR 12 is two PRs.** This one gives every new verb of stage D its prompt and its look. 12b brings the plot picker, which needs the plots in `welcome` and so protocol 7, with a plot rising and the drift.
  - **Which verb the secondary action picks**, on a tile entity, in order: a helper in hand that its slot takes, food in hand for something that eats, a pot (plant, pick, or with an empty hand take back what was planted), bone meal on something that can still grow, then everything from before. A flower in bloom is picked like a ripe crop. With an empty hand and nothing else to take, a helper comes back out. Ripe leaves are picked with anything in hand, before placing. The client cannot see how full a moth is, so feeding is offered and the host says no when it would not fit.
  - **Looks:** a flower in bloom uses its `bloom` look, a pot `growing` and `ready`, a net or a moth with something waiting `full`, and a napping moth its `napping` look with the Zzz mark over it. A helper in a barrel has no look of its own yet (no sprite was drawn for it in 10b). The prompt names it, which is how a player finds out it is there.
  - **A pod** says what it did in a toast. A `show` outcome (the rainbow) stands on the ground where the pod opened for its seconds, on the effect layer. Pods open from the bag like satchels.
  - **The craft screen takes any station worked by hand** (the grafting bench). Its title is the name of the thing, and mending tools stays at the workbench.
  - **Names inside a prompt start small** ("Feed it leaves"), since they sit in the middle of a sentence.
  - **Checked by hand** on a local stack with local guest sign-in: a dev world named "Kit: Garden" hands each newcomer a pot, a sapling, bone meal, seeds, a compost barrel and worm, a cocoon, leaves and pods. A moth placed off leaves is refused, on leaves it naps with its Zzz until fed.
- **Stage D, PR 11c (rules, part 3: land and surprises).**
  - **`blooms` and `plots` are part of the game state now**, not carried past the rules by the host. The helper cap of 11b reads `blooms` too (it read `bloom.N` flags for one PR). Stage E only has to raise the number.
  - **The cap counts the starter island**: 6 in Bloom 1 means five new plots. The `plots` objective counts only plots the players raised, so "New land" is the first one.
  - **Looking is free and needs no seed.** `plotLook` on a plot that has not risen answers with `plotOffer` to whoever asked and draws the three features the first time. A raised plot answers `wrong_target`. `plotRaise` needs a Land Seed in `slot`, a raised neighbor (`not_adjacent`), room under the cap (`plot_cap`) and a feature from the stored offer (`not_allowed` otherwise, also when nobody has looked yet).
  - **The patch** is the middle 6x6 the features stand on, two or three more tiles on each rim so it is not a square, and a path two wide to **every** raised neighbor, reaching one step into that plot's middle so it always meets ground (the starter island is 5x5, smaller than a plot's middle). That is 45 to 60 tiles, more than the "about 36" of 5.7, which is the middle alone. The rim is drawn with the world's generator when the plot rises, not from `(seed, px, py)`: the rules have the generator and not the seed, and the result is saved as blocks either way.
  - **Empty cells only (D-059)** means: a cell with no block and no tile entity. The order is the feature's blocks, the grass and the dirt under it, the structures, then the tile entities, each skipping what is taken. A chest hanging in the air gets ground under it and nothing in its own cell. What a feature plants starts growing at once.
  - **A pod** is opened with the `use` verb like a satchel. Seed shower items fall at the feet. Butterflies run the bone meal rule on every tile entity in range, so a sapling is hurried too. A gust pushes loose drops straight away from the opener, a quarter tile at a time, and a drop stops where the next step has no block under it. The `buff` kind is built (a modifier for everyone online) though no Bloom 1 pod uses it.
  - **The fine satchel** got its sixth entry through `unseenSeeds { weight, count }` on the `open` use: 4 seeds of a crop or flower not in `seen.harvested`, left out of the pick while there is none. The other weights are now 2 each and the pod 1.
  - **Protocol stays at 6.** `plotLook`, `plotRaise`, `plotOffer`, `plotRaised` and the `pod` event are new, and no client sends or needs them before PR 12. `welcome` does not carry `plots` and `blooms` yet: that is a changed message, so it comes with PR 12 and protocol 7, where the picker needs it.
  - **Not tested here:** a player standing where ground rises is lifted by the settle step every zone change already runs, the same one that handles a block placed under someone.
- **Stage D, PR 11b (rules, part 2: sky and helpers).**
  - **A side is open when the column beside it is empty on every layer.** The four sides are read north, east, south, west, the same order as `weather.current`, so "facing the current" is one lookup. A net with a block on every side cannot be placed (`needs_open_side`). One that is walled in later stays, catches nothing, and looks again each time its wait ends: nothing is lost and nothing has to be watched.
  - **What makes a generator faster is read when a wait starts**, not during it: the weather of the day, an open side toward the current, a tag nearby (3 cells). The factors multiply, so a twine net on a windy day facing the current waits 40 s instead of 90 (test 69). A catch that is already on its way keeps its time when the weather turns.
  - **A net catches one entry of its table each time** and needs one empty slot for it, since it cannot know what will come. `caught` counts when someone takes the things out, like the XP of D-061, and only for a generator with a table: a spring's stone and a moth's silk are not caught.
  - **A helper in a slot and upkeep are two pieces of state**, not the one `helper { id, fedUntilTick }` of the first 3.1. The worm and the dew bug live in a slot and never eat. The moth eats and has no slot. Public state follows: `helper { id }` and `upkeep { napping }`.
  - **The moth arrives hungry.** Feeding takes one item of the food tag from the hand and adds its time, up to the most it holds. Food that would not fit is refused and stays in the bag. When the food runs out a `nap` event (a live one, so banked time and sleep use the food up fairly) sets `napping`, and a silk whose wait ended after the food did is not made.
  - **Helpers at work** are the ones in a slot plus every tile entity tagged `helper`. The cap is `balance.helpers.cap` by the bloom flags a world has (`bloom.1` to `bloom.5`, set in stage E), so it is 4 until the first Blooming. At the cap, the `helper` verb and placing a moth are both refused with `helper_cap`. The `helpers` objective of quest 42 reads the same count.
  - **Taking a helper out** is the `collect` verb with an empty hand when nothing else came out. Breaking its home drops it on the ground. A dew bug adds its water at the morning, before the day's first rain.
  - **`setWeather` can carry the current** (0 to 3) for tests and the host. The morning roll is unchanged.
  - **What waits for PR 12 (client):** the prompts for `helper` and `feed`, the look of a helper in its slot, the "Zzz" of a napping moth and the drift in the sky. The two new refusals already have their lines.
- **Stage D, PR 11 (rules, part 1: farming and orchard).**
  - **PR 11 is three PRs**, as the content was: this one (flowers, bone meal, ripening and picking leaves, pots), 11b (nets, helpers, upkeep) and 11c (pods and plots). Each is small enough to review and leaves the game working.
  - **In it:** a flower blooms after its 5 minutes and is picked with `harvest`, staying as a sprout. Bone meal (`fertilize`) moves a crop one stage whatever the ground, makes a flower bloom and brings a sapling 60 s closer (`balance.growing.fertilizeTreeSec`). Used on anything it cannot help it is refused with `wrong_target` and stays in the bag. Leaves of resource trees ripen (a wait drawn once for each leaf, divided by 1.5 near what the tree likes, looked at when the wait starts) and are picked with `harvest`, which counts `picked`. The bonsai pot grows what is planted in it (`plant`), counts `potted`, and starts again. Acceptance tests 68, 71, 72 and 74.
  - **Protocol 6** has all four verbs of the stage: `plant` and `fertilize` work now, `helper` and `feed` are refused with `not_allowed` until 11b. The messages of 11c (`plotLook`, `plotRaise`, `plotOffer`, `plotRaised`) are added there without another version, since no client sends them before PR 12.
  - **Two new live events:** `ripen` and `planterDone` go on through banked time and sleep, like growth (D-057).
  - **The refresh step after a load** starts what could not grow before: flowers planted since PR 10, leaves of trees grown since PR 10b, and a pot that was growing.
  - **A pot ignores the season and never asks for water.** Its time is the species' own (a crop's stages added up) times 1.5. A tree in a pot gives the first drop of each of its blocks: a Heartwood Tree is 3 logs and 13 leaves, so 2 logs and 7 leaves. A resource tree in a pot gives logs and leaves too, not its material: that stays the reward of growing the real tree. No XP from a pot.
  - **A pot remembers what was planted** (`planter.item`), which the first draft of 3.1 did not have, so emptying it gives the sapling or seed back and nothing is lost.
  - **Not yet:** the client does not show a flower in bloom or a pot at work, and offers none of the new verbs. That is PR 12. The away summary does not list ripened leaves.

- **Stage D, PR 10c (content, part 3: land and surprises).**
  - **In it:** the seven plot features and the four pod outcomes as two new definition families (`plotFeatures`, `podOutcomes`), the Land Seed's use (`plot`) and the mystery pod (`pod`), packed and dense blocks of cobblestone, dirt, gravel, sand and dust with their 20 workbench recipes, the pod in sieved dirt, the drift table (which now adds up to 100) and the fine satchel, a mystery pod as the reward of quest 39, the Growing chapter (quests 31 to 33) and quest 43, `balance.plots`, 29 sprites.
  - **What works already:** packing and unpacking at the workbench, placing and breaking the packed blocks, finding pods, and quests 32 (which counts tiles) and 43.
  - **What waits for PR 11 (rules) and PR 12 (client):** using a Land Seed or a pod does nothing yet (the sim has no rule for the two new uses), so quests 31 and 33 cannot be finished, and the plot picker and the rainbow are not drawn. The seeds "of a kind not yet grown" in the fine satchel are a rule, not a table entry, and come with PR 11 too.
  - **A feature is written before the patch.** `raisePlot` writes the feature into empty cells first and the grass patch around it second, also into empty cells only. That is how a pond can sit in the grass and a hill can have earth inside. Every feature keeps to columns 3 to 8 of its plot, and the patch must always cover those 36 columns, so the "rounded patch of about 36" grows from that middle toward the raised neighbor. The cove names its notch in `open`, which the patch leaves free.
  - **Weights are the builder's:** pond, grove and flower meadow 3, clay bank, hilltop, cove and stone arch 2. Pod outcomes: seed shower 4, butterflies 3, rainbow 2, gust 1. The spec gave none. The seed shower is 2 to 3 turnip, 2 to 3 carrot, 1 to 2 flax and 1 to 2 daisy seeds, which is 6 to 10.
  - **One drawing for all six faces of a packed block** (`faces.front` points at the top), so 10 tiles, as section 12 counted. Packing recipes take 1 second.
  - **The lookup hides unpacking.** "How to get cobblestone" does not list "take a packed block apart", as it already leaves out a block that drops itself. Packing shows as the way to get the packed block.
  - **The validator** checks that an item with the `plot` use has at least `balance.plots.offers` features a new world can be offered, and that a `pod` item has an outcome. Reachability counts what features put in the world and what a pod showers.

- **Stage D, PR 10b (content, part 2: orchard and sky).**
  - **In it:** the grafting bench and its three grafts, claybark, flintthorn and sandwillow with their leaves (plain and ripe), saplings and structures, the twine and silk nets with the drift table, the silk moth and its cocoon, silk, the compost worm and the dew bug with their slots on the two barrels, the bonsai pot, quests 34 to 42, and 36 sprites.
  - **What works already:** everything can be made, placed and picked up again, worms, dew bugs and cocoons drop where 5.6 says (the dew bug in tall grass only on a rainy day: a `requires` on the roll, which the sim already reads), and a grafted sapling grows into its tree, because trees were an engine already. Quests 34, 35, 38, 40 and 41 can be completed.
  - **What waits for PR 11 (rules) and PR 12 (client):** leaves do not ripen and cannot be picked, a net catches nothing (the sim only rolls `loot` so far, a `table` is skipped), the moth makes silk without being fed (upkeep is not read yet), a helper cannot be put into its slot, the bonsai pot is furniture, `likes` and `needsOpenSide` are not read, and the counters `picked`, `potted` and `caught` and the `helpers` objective stay at 0. The grafting bench has no screen yet: the client only opens the workbench's list, so PR 12 makes that screen take any hand-worked station.
  - **A helper is its item** (`ItemDef.helper`), not a definition family of its own as the first draft of section 4 had it. A slot lists item ids. One id less to keep in step, and adding a helper stays pure content.
  - **Resource leaves have the tag `resource_leaves`, not `leaves`**, which is all it takes for them not to fade. A silk moth is placed on `leaves`, so it sits on Heartwood leaves only.
  - **"A random seed" in the drift table** is its weight of 12 shared by seven kinds (turnip, carrot, flax, daisy, clover 2 each, poppy and marigold 1 each). The mystery pod (weight 1) joins in 10c, so the table sums to 99 for now. **Quest 39 gives a common satchel** until the pod exists. The dew bug adds 1,000 mb each morning.
  - **Quest 35 counts `grown:resource_tree`.** A tree species can carry tags, and a grown tree is counted under each, so the quest shows "Grow 1 resource tree" and not three alternatives. This is the one rule this PR adds to the sim (three lines, with a test).
  - **Art:** the three kinds of leaves are the Heartwood leaf drawing, claybark in the leaf ramp, flintthorn and sandwillow in the cooler and the paler ends of the grass ramp, with buds of the material that become lumps when ripe. The marks that show a worm or a dew bug on its barrel come with PR 12, where the client learns to draw them.

- **Stage D, PR 10 (content, part 1: the garden).** Stage D's content is split in three so each part stays reviewable with its art: the garden (this one), orchard and sky, land and surprises.
  - **In it:** carrot, potato, bean and flax, the six wildflowers, their seeds and produce, the `flower` kind of species, the `fertilize` use on bone meal, the garden's seeds in the sieve tables, flax seeds from tall grass, quests 29 and 30, and 45 sprites.
  - **Flowers and bone meal do not work yet.** Their rules are PR 11. Until then a flower can be planted and stays a sprout, a flower broken gives its seeds back, and bone meal does nothing when used. PR 11 must start the timer of flowers planted before it (the `refresh` step).
  - **A flower's tile entity** has the sprite of its sprout and one more look, `bloom`. The validator asks for it. Flower sprites live in the `crop` category (`crop.daisy.sprout`, `crop.daisy.bloom`).
  - **Quest 9 gives carrot seeds now**, as 5.9 says. The two Garden quests count kinds with no tag: any crop or flower.
  - **The common satchel** has turnip, carrot and flax seeds (the old weight of turnip seeds, shared by three) and bone meal. Worms, dew bugs and pods join the tables with their own PRs, and so does the fine satchel's "a kind not grown yet", which is a rule.
  - **Everything grown feeds the compost barrel:** seeds count 1, produce and flowers 2. Flower items carry the tag `flower` for Fern's trade in stage E.
  - **The lookup** shows what a flower gives when picked.

- **Stage C, PR 9c (engine particles).**
  - **In it:** rain on screen with splashes, glints when something is picked up, three small sprites drawn in Dotquill, and a rainy world on the local test server.
  - **No state:** a raindrop's place is worked out from its number and the time, so there is no list of particles to step, and a tab that slept does not have to catch up.
  - **Left for later:** rain does not stop under a roof (it is drawn over the whole view), wind has no look yet, and there is no sound.

- **Stage C, PR 9b (effects trial).**
  - **In it:** `tools/fx-bake`, the Blooming burst baked and packed (`fx.bloom_burst`), the client's one-shot effect player, the lint rule for effects, and the decision (D-064). The table of results is in 11.3.
  - **One of three passed.** pixelfx is kept for set pieces. Rain and the pickup sparkle become engine particles in a small PR of their own, 9c, so rain is finally seen on screen.
  - **The owner installed pixelfx** by cloning it beside the repository. Its code is read and run only by the bake, never shipped. The commit is pinned in `effects.ts`.
  - **Nothing plays the burst yet** outside the dev hook: the Blooming is stage E.

- **Stage C, PR 9 (client): the look.**
  - **In it:** walls that stop light, shadows under characters, drops and standing things, a halo on every flame, the target mark around the whole cell with the layer written beside the prompt, and the fog of depth (11.2, rewritten as built).
  - **Light counts the way it takes.** A first version let light reach every open cell within its reach as the crow flies, which lit the far side of any wall shorter than the pool. Now the path counts, so a two block wall already throws a dark patch behind it.
  - **`BlockDef.clear`** is new: light passes a full block that has it. Glass is the only one. The rules never read it.
  - **The mark `ui.ghost_ok` and `ui.ghost_blocked` are gone**, replaced by `ui.cell_ok` and `ui.cell_blocked`. New art: those two and `ui.shadow.s`, `.m` and `.l`.
  - **A fill into the light map after the pools is added to them**, like the pools were (Phaser keeps the blend mode). The dark patches are stamps of the plain white texture instead.
  - **Left for later:** the marks still dim with the night (they are drawn in the world), shadows do not yet lie across a step down (the oval is drawn whole on the layer it falls on), and villagers get their shadow when they arrive in stage E, as they are drawn like players.

- **Stage C, PR 8 (client).**
  - **In it:** the clock with the season and the weather beside it, the woozy mark, lying down in a bed and the tucked-in look, the bedtime sheet with "Stay up" and its countdown, the new day on screen, the away sheet, the base of light and depth (11.2), the lighting setting, and acceptance test 88.
  - **Light and depth grew** after the owner asked for lighting in the class of Core Keeper, Terraria and Octopath Traveler, and said that the height of a block is hard to read (D-063). Section 11.2 is rewritten. The base is here: the color of the hour, pools of light, the depth shade and thrown shadows. The look (walls that stop light, shadows under things, bloom, a cursor that shows height) is a PR of its own, 9, so the owner can judge the base first. The effects trial moves to 9b.
  - **Light is smooth, not stepped rings.** The first plan drew 3 hard rings. A pool that falls off smoothly, one world pixel at a time, is what the reference games do, and it sits on the pixel grid. The stepped light ring sprites of the art list are not needed.
  - **The light map is a camera filter.** A multiply layer over the whole canvas also lit the open sky beside the island. The world camera's Blend filter only touches what that camera drew. The sky scene has its own multiply rectangle with the color of the hour. The target marks are inside the world camera, so they dim a little at night.
  - **Depth shade follows the ground underfoot**, found by looking down from the feet, so a leap does not flicker it. It retints the strips only when that ground changes.
  - **A thrown shadow is a face of kind `shade`:** drawn, never picked (`faceAt` skips it).
  - **In bed,** the character is drawn in the bed it lies nearest to, cropped to the head as if the blanket were pulled up, with a "Zzz". No sleeping frames were drawn: every hair and outfit works as it is.
  - **The bedtime sheet opens once** for whoever is still up with no other screen open. After that the vote is a line over the hotbar with its own "Stay up" button. With a gamepad the sheet is how to answer.
  - **The smoke test's night:** the local test server (never production) wakes a world whose name starts with "Kit: Night" at 20:00 through `WorldHost.setHour`, and the kit has a bed and two torches.
  - **`WeatherDef` and `SeasonDef` have an `icon`.**
  - **Left for later:** the client still predicts a fall back to the zone's spawn and is corrected to the bed by the host. The clock face of the art list (the clock is text), the table and the stool.

- **Stage C, PR 7 (sim and host).**
  - **In it:** the clock and the calendar, seasons, weather, rain, `catchUp`, banked time, beds, sleeping through the night with its vote, woozy, the lost and found, protocol 5, and acceptance tests 56 to 65. The HUD clock, the sleep prompt and vote, the away sheet and lighting come with PR 8. Until then a bed can be crafted and placed but not lain in from the client.
  - **The calendar lives in the game state now** (`clock`, `weather`, `daily`), not in the part of the save the host only carried. The save shape did not change (still version 3). A v0.1 world was migrated with the weather written as a plain `clear`: it is read as `weather.clear`.
  - **Order within a tick:** the clock, modifiers that ran out, due events, rain, beds, reach, breaking, drops. The morning is part of the clock step.
  - **Rain** is the weather whose definition says `wetsFarmland`. When it starts, and every 5 s while it lasts, farmland with no block anywhere above it turns wet, and a thirsty crop on it grows at once. A crop under open sky in the rain is never thirsty and does not dry its ground. A roof is any block above, at any height.
  - **Season and weather modifiers** are held by the world and by every character while they last. `treeGrowth` and `cropGrowth` divide the time of a growth step when its timer starts, so a sapling planted in spring takes 192 s (the v0.1 tests that said 240 s now say so). A tree's retry when something is in the way is not changed.
  - **Catch-up:** `grow`, `processDone`, `generate` and `accumulatorDone` run inside the window in the order they fall due. Everything else waits: other events, drop fade times, the wait before a dropped thing can be picked up again, the healing of something part-way broken, and for characters who are online (sleep) their modifiers and whatever they are busy with. A timer that starts inside the window starts counting when the window ends. Rain falls through the window in its usual 5 s steps. `ripen`, `planterReady` and `upkeepOut` join the list with stage D. A test runs the same half hour tick by tick and by catch-up and compares the crop, the kiln and the spring.
  - **Test 58 uses the stone spring** for "fills a net until it is full": nets come with stage D, and both are generators.
  - **Banked time** is given before the first player's character enters, so nobody's own timers are touched by it. The cap is `bankedTime.baseCapSec` (one hour). The `away` summary rides in the `welcome` (there is no separate `away` event sent yet, though the event kind exists for the client to use): `awaySec`, `bankedSec`, stages grown by species, trees, items made and caught by item, and mb of rain. A world that restarts while empty still owes the time.
  - **Beds.** `te.bed` is one tile and blocks movement. Lying down does not move the body: the character stays beside the bed with `lying` set, and PR 8 draws it in the bed. `lying` is never saved. Any moving input gets up, and so does `interact wake`. A bed that is broken wakes its sleeper and stays the character's `bed` until they lie in another: the respawn rule checks that it still stands.
  - **The vote.** From 20:00, once a tick: everyone in bed for 3 s skips the night. Otherwise the first sleeper opens a 60 s vote, told to everyone as `sleepVote { secondsLeft: 60, sleepers }`. "Stay up" (the `sleepVote` message, only from someone not in bed) ends it with `sleepVote { secondsLeft: 0, sleepers: [] }`, and so does the last sleeper getting up. No new vote starts until someone lies down again. When the vote runs out the night is skipped. The skip is a catch-up to 6:00 with the calendar, then the morning with nobody woozy. Only those in bed get `hasSlept`, and the world counter `slept` goes up by one (the quest "A good night").
  - **Respawn:** a fall ends on free ground beside the character's bed (south, east, west, then north of it), or at the zone's spawn when the bed is gone or boxed in. The client still predicts the zone's spawn and is corrected by the host. PR 8 tidies that.
  - **Woozy speed:** the host walks a character at `moveSpeed` times its modifiers, and the client predicts with the same number from the modifiers it was told.
  - **The lost and found is `te.azalea_bud`** until stage E renames it: a 27 slot container marked `lostAndFound`, which only gives. An island saved before this gets the slots through the `refresh` step after loading. An island with no bud (a test zone) lets drops fade as before. The chest screen shows it with a line of its own and takes nothing from the bag.
  - **Left for later:** the table and the stool of the stage C art list (no rule needs them yet), the weather and season icons (PR 8), the campfire's nudge (still open, see stage B PR 5).

- **Stage B, PR 6 (client).**
  - **In it:** the machine screen, the quick verbs on the use button, stairs, ladders, fences, doors and water drawn, and acceptance test 87. With this stage B is whole.
  - **One screen for every machine.** `MachineScreen` reads the definition: input slots, a bar from the recipe's time and the tick it is done, output slots when it has any, a tank gauge when it has a tank, and a warm or cold line when it needs heat. Picking a stack sends all of it across, as at a chest. A later machine needs no new screen.
  - **What the use button does at a thing, in this order:** a door opens or closes. A bucket that holds something pours into a tank, an empty one fills from it. A machine takes the thing in hand if any of its recipes uses it, else gives what it made, else opens. A station worked by hand (the sieve) takes a turn when the thing in hand is what one of its recipes sifts, else opens its own slot (the mesh). A stone spring only gives. The client says no before asking when it can know: a cold machine, the wrong fluid, a full or nearly empty tank, a door with someone in it, busy hands. The host still has the last word.
  - **A prompt needs a resting pointer or a facing.** With a mouse or a gamepad the words for the use button show ("Put in", "Take out", "Place, facing east"). A tap aims and presses in one go, so touch sees no prompt before it, the same as in v0.1.
  - **`PLACEABLE_SHAPES` is gone** from content and from the ghost. Every shape can be put down.
  - **How the shapes are drawn.** Stairs are drawn as their low half, like a slab, with the front that shows which way they climb. The high half is not drawn yet, so stairs facing east and west look alike from the front. A ladder is one flat piece against the wall it hangs on, and one on a south wall is behind that wall, where it would be. A fence is a post plus an arm toward each fence or full block beside it. Ladders and fences do not hide the block under them or behind them. Water's top moves.
  - **The ladder sprites for east and west swapped names**, so the rail sits against the wall the ladder hangs on. No pixels changed.
  - **A block change now also rebuilds the row south of it and the next chunk over from an edge**, because a fence there may gain or lose an arm.
  - **The sieve shakes only for whoever works it.** Working a sieve is the player's own activity, and the sieve itself has no state for everyone, so other players do not see it move. Left for the effects work.
  - **The chest screen is named after what was opened**, so the sieve's mesh slot says Sieve.
  - **A bag for the smoke test.** The local test server (`devMemory.ts` with `DEV_AUTH=local`, never the production entry) gives a newcomer to a world whose name starts with "Kit: " a sieve, a kiln and what goes in them. Test 87 uses it. The dev hook `__azalea` gained `entityAt`.
  - **Still open:** filling a bucket from a `block.water` block (stage D brings water to the island), the campfire nudge of 7.4, and the Almanac quests that ask for these machines were not replayed end to end by hand.

- **Stage B, PR 5 (sim and host).**
  - **In it:** machines that run by themselves (kiln, rain barrel, crucible), tanks and buckets, heat, the stone spring, the sieve, the hammer, stairs, ladders, fences, doors and protocol 4. Acceptance tests 47 to 55.
  - **Facing is the way the player looked.** Stairs climb that way, and a ladder hangs on the wall on that side. The host takes it from where the character faces, never from the client. The stair sprites of PR 4c were named by their low side, so they swapped names here (`n` with `s`, `e` with `w`): `front.n` now shows stairs that climb north, with the risers toward the camera.
  - **The rules place every shape, the client still holds back.** `place` in the sim no longer asks `PLACEABLE_SHAPES`. The client's ghost still does, so stairs, ladders and fences cannot be put down from the game until PR 6 can draw them. PR 6 removes the list.
  - **One zone view for host and client:** `zoneViewOf` in the sim says how blocks and tile entities stop, carry and lift a body. The client's mirror now uses it, so prediction cannot drift from the host. Still water stops a body like a wall.
  - **Ladders:** a body in a ladder cell stands at the foot of the ladder's run. Pressed against the wall the ladder leads up, it is carried over the edge onto any floor up to one layer above the top of the run. Walking onto a ladder from above goes down to its foot. Neither way pauses or needs Leap.
  - **A machine takes its inputs when it starts** and keeps room for what it makes, so nothing it holds can be lost. It rests with no timer when it lacks an input, fuel, heat, fluid or room, and looks again whenever something about it changes: a move, a pour, rain, a heat source put down beside it. A heat source that goes away lets the running batch finish.
  - **Quick verbs:** `deposit` puts the held stack into a machine and answers `needs_heat` at a cold one that needs fire (through its screen things can still go in and wait). `collect` empties a machine's output or a generator's buffer. `pour` moves every charge that fits. `fill` at a tank needs a whole bucket's worth (else `tank_empty`) and a bucket that can carry the fluid (else `wrong_fluid`). `fill` at `block.water` is instant.
  - **Skill XP for what a machine made goes to whoever takes it out** (D-061), by the recipe's `xp` for each item. A stone spring gives its XP the same way, and nobody can put items into its buffer by hand.
  - **The sieve:** `work` runs the sieving recipe whose first input is in hand. A mesh sitting in the sieve is used before one in the bag. One shake is the activity `work`, and its loot goes to the bag (or the ground beside a full one). Sieved loot does not count as crafted. What a machine makes does.
  - **The hammer:** a tool kind named in a block's `dropsWith` counts as a right tool for it (speed, tier and wear as usual) and decides the drops.
  - **Rain is a switch until stage C.** The game state has `raining` and the host-only action `setRain`. While it rains, open tanks get their share every 3 s (`balance.machines.rainEverySec`). Nothing sets it yet: the weather of stage C will. It is not saved, so the sky is clear after a load.
  - **After a load the host applies `refresh` once:** tile entities from before a component existed get its state, working machines find their timers again, and whatever can start starts. No save migration was needed.
  - **Messages:** opening a machine uses the verb `open`. The host answers with `machineOpen`, then `machineState` whenever it changes, and `machineClosed`, in place of the container messages. Everyone else only sees `processor { working, hasOutput }`, `tank`, `generator { count }` and `door { open }`.
  - **Left for later:** the campfire's nudge around itself (5.2) is not built: a campfire can be walked through for now. Stage C looks at it with the warmth rules.

- **Stage B, PR 4c (content, part 3: Shapes).**
  - **In it:** cobble and brick slabs, plank and cobble stairs, the ladder, the plank fence, the door (`te.door`), `block.water`, 7 recipes at the workbench, quest 28 (Up and over) and 30 sprites. Schema: `rotates` on a block.
  - **Only cubes and slabs can be placed until PR 5.** Stairs, ladders and fences can be crafted and carried, but `place` answers `not_allowed` for a shape whose walking rules do not exist yet, and the ghost shows the same. The list is `PLACEABLE_SHAPES` in content, and PR 5 grows it. A door can be placed now: it stands closed like a wall and can be broken. Opening it is PR 5.
  - **One function says which sprites a block needs:** `blockSprites(block)`. A cube or slab has a top and a front. A `rotates` block has four fronts, `<sprite>.front.n`, `.e`, `.s` and `.w`, and may not set `faces.front`. A ladder has `<sprite>.n` to `.w` and no top. A fence has `<sprite>.post` and `<sprite>.arm.n` to `.w`, and the client draws the post with an arm toward each neighbor it joins. The validator and the client both read this function.
  - **Ladders and fences live in a new sprite category, `shape`.** A `block.*` sprite is a tile: it must be opaque and its seams are checked. A ladder and a fence are see-through, so they cannot be `block.*`.
  - **Stairs reuse their material's top and have fronts at slab height** (16x8). Facing is the low side: `s` shows two risers, `n` the plain back, `e` and `w` the step in profile. How the high half is drawn is PR 6.
  - **Quest 28 takes either kind of stairs** (4 plank or 4 cobble) and one door. It is the first quest of the Days chapter, so that chapter's name is in the strings now.
  - **Water has no item.** `block.water` is not breakable and drops nothing. It arrives with ponds (stage D), and a bucket fills from it by its `water` tag.
  - **A ladder or a fence may not be both solid and `walkableTop`:** the validator refuses it, since nothing stands on either (6.2).

- **Stage B, PR 4b (content, part 2: Water and fire).**
  - **In it:** fluids as a content family (water and magma), clay, bricks and glass blocks, the rain barrel, kiln, campfire, crucible, stone spring, torch and lantern, brick, charcoal, the clay buckets, the fine satchel, 17 recipes, quests 18 to 25, and 41 sprites. Schemas: `FluidDef`, the `tank`, `heat`, `generator` and `light` components, `auto` and `needsHeat` on a processor, `fluidIn` and `fluidOut` on a recipe, the `pour` use, and `holds`, `fills` and `light` on an item.
  - **None of the machines run yet.** Their rules are PR 5 and their screen is PR 6. Until then they can be built and placed, so quests 18, 20, 22, 24 and 25 can complete by placing, but nothing bakes, melts or fills. `craft` refuses a recipe with a fluid or with a bucket that comes back, a machine offers no station to craft at, and the stone spring recipe is left out of the workbench list. The spring's one slot opens like a chest for now.
  - **`rain` names its fluid:** `rain: { fluid, mbPerMin }`, not only a rate, so a tank that takes two fluids is never ambiguous. Section 4 is updated.
  - **A bucket is described by two fields.** A full one says what it `holds`, an empty one says what it `fills` into for each fluid. That is how a wooden bucket refuses magma. A water bucket keeps `water` as its use (the garden) and pours into a tank because of `holds`. `pour` as a use is for a bucket with nothing else to do (magma). A magma bucket has 4 charges like a water bucket.
  - **A bucket that comes back** is a recipe input marked `emptied`: whatever was used gives its `charges.emptyItem` back. The stone spring takes any item tagged `bucket_water`, so either bucket works.
  - **A light can be lit only `when: "working"`** (the kiln). The generator has `xp` and no `boosts` yet: those arrive with weather and the nets in stage D.
  - **Quest 22** has two objectives, a crucible standing and a campfire standing. "Beside" is said in the text, and the crucible does nothing without it.
  - **Fired clay is orange** (the `warm` ramp), unfired clay is grey like the clay item. The fluid icons are `ui.fluid.water` and `ui.fluid.magma`.
  - **A recipe that takes "any item with a tag" needs words for the tag** (`ui.tag.<tag>`, "something to burn"). The validator checks it, and the craft list, the lookup and quest objectives use it.
  - **New checks in `content:validate`:** a recipe's fluid exists and fits a tank of its station, a machine's recipes fit its slots, a generator has a container, a machine that needs heat has something warm to stand beside, rain is a fluid the tank accepts, a bucket's full and empty forms agree. Reachability follows fluids (rain, a poured bucket, a recipe), buckets filled from tanks, heat and generators.
  - **A tall sheet scrolls from its top.** With 28 workbench recipes the list is taller than a 1080 screen, and a sheet centered with `items-center` cut its title and first rows off. `Sheet` centers with auto margins now. The solo smoke test caught it.
  - **The lookup** shows fluids going in and out, "needs a fire beside it", buckets that come back, the stone spring as a source, how a bucket of magma is filled, and what a full bucket pours into.

- **Stage B, PR 4 (content, part 1: Stone).** Stage B's content is split in three so each part stays reviewable with its art: Stone (this one), Water and fire, Shapes.
  - **In it:** cobblestone, gravel, sand and dust, the sieve, both meshes, pebble, flint, clay and bone meal, the wood pickaxe and the five stone tools, the eight sieve recipes, quests 11 to 17, and 28 sprites. Schemas: the `hammer` tool kind, `BlockDef.dropsWith` and `RecipeDef.loot` (`outputs` may then be empty). The validator and the reachability check follow both.
  - **Nothing works the sieve or the hammer yet.** Their rules are PR 5. Until then a sieve can be built and placed (quest 11 completes), a recipe with loot is refused by `craft`, a sieve offers no screen, and a hammer breaks cobblestone as a wrong tool would. Quests 12 to 17 wait for PR 5.
  - **The sieve's mesh slot is there but nothing reads it yet.** It is the `container(1, mesh)` of 5.2 and opens like a chest. The sieve's rules in PR 5 look in it. The quest text says to keep the mesh in the bag, which 6.5 also allows. (Corrected in the Water and fire PR: this note first said the slot was not there.)
  - **The Land Seed exists from now on** as a plain item, so the one from quest 16 is not lost to a world that claims it before stage D gives it its use. Bone meal is the same: found now, used from stage D.
  - **Sieve tables and the common satchel only name things that exist.** Seeds, worms, dew bugs and pods join the tables in stage D. The satchel gained pebbles and cobblestone.
  - **The lookup reads sieve tables and hammer drops**, with "now and then" on a chance and "not used up" on the mesh.

- **Stage A, PR 1.** The satchel's table and the reward of "First harvest" only name things that exist so far (the satchel holds twigs, fiber, turnip seeds, rope, dirt and a sapling, and the harvest gives turnip seeds). Each grows to what 5.7 and 5.9 say when its stage brings the items. CI kept `--strict-art`, so the satchel and the four skill icons were drawn in the same PR. An `any` objective was added (one of several things is enough), for "have or standing 1 sapling". Counter keys are `crafted`, `harvested`, `grown`, `caught`, `picked`, `potted` and `slept`, alone or with an id after a colon.
- **Stage A, PR 3.** What was settled while building the screens:
  - **The quest graph** places each quest at its `pos` on a tab laid out by hand (D-307), and otherwise lays itself out from what each quest needs and its chapter (D-304), and joins each quest to the quests it needs with straight pieces. It scrolls inside its frame: a finger or a held mouse drags it, the arrows go to the nearest quest in that direction, and a gamepad steps through the quests in order. The quest in focus is always brought into view. A locked quest can be opened and read, and says which quest comes first.
  - **Objectives are worded from their shape** ("Hold 4 Leaves", "1 Workbench standing on the island"), so a new quest needs no objective text of its own.
  - **The claim badge** is on the Almanac button of the HUD. On a phone that is a book button at the top, beside the menu (the bottom right is full, and the prompt line covers the bottom middle).
  - **A pinned quest on the HUD opens its page**, and the heading folds the pins away.
  - **Closing goes back one step:** a quest's page to the graph, a lookup to the screen it was asked from.
  - **The lookup reads recipes, block and tile entity drops, crop harvests, things that turn what they are fed into something (the compost barrel), satchels and Almanac rewards.** A block or thing that only gives itself back is left out. Everything named on it can be pressed to look that up in turn. On a screen, R (or a click of the right stick) asks about the slot or thing in focus, and a slot that is picked in the bag also gets a "Recipes" button, so no input is left to a long press alone.
  - **A locked recipe** shows the quest whose flag opens it, as a button to that quest. The lookup can only judge `flag` and `skill` conditions: the others are the host's. No shipped recipe is locked before stage B.
  - **Satchels open from the bag:** a picked slot that holds one gets an "Open" button, which sends `interact` with `use`.
  - **The art drawn here** is the book icon and two quest marks (reward waiting, done). Quest frames, connectors, the tray and the XP bar are hard-edged CSS in palette colors, as the rest of the UI (D-048), and quests use item icons. The cover, page 9-slice and quest icons of their own listed in section 14 are left until a quest needs one.
  - **Gamepad:** Select opens the Almanac as the table in 12 says, so chat moved to X.
- **Stage A, PR 2.** What was settled while building the rules:
  - **Save version 3 carries every field of 3.1 now.** Only `flags`, `counters`, `seen` and `quests` are run by rules yet. The calendar, weather, blooms, plots, villagers, helpers and daily counts sit at their starting values and the host carries them from load to save, so stages C to E need no migration of their own. `lastActiveAt` is already written when the last player leaves. `doneOnDay` is 1 until stage C brings the calendar.
  - **`te.azalea_bud` keeps its name until stage E**, which brings `te.azalea` and renames it in the same PR as the content.
  - **A v0.1 island and "hold this" quests.** The first Roots quests ask a member to hold leaves and a log, and every later one needs them, so an island with a workbench but no leaves in anyone's bag would have had to pick leaves again. The migration from version 2 sets the flag `almanac.catch_up`. While it is set, `have` objectives count as met, and the first quest check (when the first member joins) clears it. Everything else is checked for real: a quest for a chest still needs a chest standing.
  - **Skills that were never used are not stored.** A missing skill is at level 1 with 0 XP, in the save and in `welcome`.
  - **A passive counts levels above the first:** level 1 is the plain number, level 50 is 49 percent. This keeps every v0.1 number as it was for a new character.
  - **Who gets XP:** everyone who was breaking a block or tile entity when it broke (and only if their tool earned the drop), the one who picked a ripe crop, the one who crafted (once per craft). Tree species XP "for whoever planted it" needs the planter to be remembered, which arrives with planters in stage D.
  - **Counters** are kept under the kind and under the kind with the id (`crafted` and `crafted:item.rope`). `crafted` counts items that came out, not crafts.
  - **Quest progress** is worked out in `packages/sim` at the end of every step that changed an inventory, a block, a tile entity, a counter, a flag or who is online, so the offline worker runs the same code. The host only sends it on. Tiles are counted when a quest first opens and then every 5 s while an open quest asks for them.
  - **`questDelta` also carries `claimed` and `pins`** (whole lists, optional), sent only to the character whose claim or pin just changed. Claiming a quest takes its pin off.
  - **`use` is its own shape of `interact`:** `{ seq, verb: "use", slot }`, with no cell.
  - **Unlock conditions work for the first time:** a recipe whose `requires` does not hold is refused with `locked`, and a loot roll with `requires` is skipped. `flag`, `skill`, `hasItem`, `crafted`, `all`, `any` and `not` are checked. The rest never hold until their systems exist.
  - **Timed modifiers** are held, saved, sent and expire, but nothing gives one until woozy in stage C. `flagDelta` is sent when a quest sets a flag. No shipped quest has a flag reward before stage B, so it is covered by a rules test now and gets its host test then.
  - `balance.skills.repairSkill` names the skill that repairing trains, next to `repairXp`.

## 16. Definition of done

All acceptance tests pass in CI. The solo check and the playtest script succeed on the live site. No new Sentry errors during the playtest. The effects trial has its decision entry. `CHANGELOG.md` and the decisions log are updated. The v0.3 hardening pass is opened.

## 17. Open after this spec

Things this pass leaves for the owner or for the build:

- Names and lines for Fern, Bram, Pip and Wren, and the wording of the 47 quests (the tone is in `CLAUDE.md`, the owner may want to write them).
- Every number in 5.6 to 5.12, after the v0.1 balance pass and the first v0.2 playtest.
- The Fly.io region and the live checks still open from the v0.1 exit checklist do not block v0.2 building.

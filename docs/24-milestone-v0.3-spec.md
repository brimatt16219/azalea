# 24. Milestone v0.3 "Forge and Kitchen": Build-Ready Spec

Prerequisite: v0.2 "Sprout" is merged (`23-milestone-v0.2-spec.md`). This spec follows the same layout and only describes what v0.3 adds or changes. Anything not mentioned works as in v0.2.

Status: **hardened draft, waiting for owner approval.** Nothing in here is built until this document is merged. Section 1 lists the calls the owner should look at first.

All numbers are starting values and live in `packages/content/src/balance.ts` (rules) or in content definitions (per block, item, recipe, quest), never inline.

## Goal

Hearth begins. The self-sustaining island of Sprout learns metal and food: ore from the sieve, a furnace and then the Foundry, tools built from parts, fields that follow the seasons, a kitchen where any mix of ingredients becomes a dish, fishing off the edge of the sky, and Pels for the first time. The game also leaves the browser: phone and desktop builds, and a build mode that makes building comfortable on a touch screen.

**Done when (roadmap):** the game is comfortably playable from the first tree to iron on a phone, and a player has discovered 15 dishes. Target length of what v0.3 adds: 8 to 12 hours alone, less with friends.

v0.3 does not end with a Blooming. The second Blooming, the cafe, villager friendship, combat and the first two dungeon islands arrive in v0.4 (D-070, D-071). The Hearth tab of the Almanac opens here and v0.4 finishes it.

## 1. Calls made in this pass

Places where the design docs were silent, disagreed with each other, or asked for more than one milestone can hold. Each has a recommended answer already written into this spec. Entries marked **owner** change scope or feel and deserve a real look.

| # | Question | Answer in this spec | |
|---|---|---|---|
| 1 | v0.3 is larger than v0.2 | Built in **five stages**, each playable and deployed on its own: Forge, Fields, Kitchen, Waters and Pels, Crafts and Storage. The platform work runs beside them as its own track. About 22 PRs. See section 15 | **owner** (D-074) |
| 2 | Cooking needs health and energy, which wait for combat in the roadmap | **Hearts and energy arrive in v0.3.** 5 hearts (10 HP) and 100 energy. Nothing hurts a player yet, so hearts only grow (variety hearts). Energy is spent by tool use (1 a use, nothing for hands, crafting or walking) and refilled by food and sleep. At 0 energy a character is **tired**: work is 40 percent slower, nothing else. Nobody faints, nothing is lost. **Superseded by D-087:** there is no energy, and food heals hearts | **owner** (D-075) |
| 3 | Do energy costs fit a cozy game | They give food its reason (pillar 7) and are gentle: a full bar is about 100 swings, a simple dish gives 20 to 40, and sleep refills it. The alternative is no energy at all, with food giving only buffs. **Superseded by D-087** | **owner** (D-075) |
| 4 | Modular tools and the wood and stone tools already in the game | **Every tool is a modular tool** (`ToolInstance` on the stack). The workbench recipes for wood and stone tools stay and make a tool with fixed parts. The Tool Bench builds a tool from any parts. One code path for all tools. Worlds before release are wiped (D-073), so the old fixed tools are simply replaced | D-076 |
| 5 | Which tool kinds | Axe, pickaxe, shovel, hoe, hammer as now, plus **sickle** (cuts grass and crops in a 3x3), **watering can** (replaces watering with a bucket, waters 1 tile, 3 in a row at iron) and **fishing rod**. Weapons wait for combat in v0.4 (D-071), and their parts use the same Foundry | |
| 6 | Materials of v0.3 | Wood, stone, flint, copper, bronze and iron. Tin only makes bronze. Steel waits (it is tier 4, Hearth, but nothing in v0.3 needs it). Each material has one trait (5.3) | |
| 7 | Tool levels and modifiers (chapter 06) | Tools gain XP and level up to 10. Every other level (2, 4, 6, 8, 10) gives a modifier slot. **Three modifiers in v0.3:** Haste (an ember crystal), Reach (a glass lens) and Silken (moth silk: leaves and grass come off whole). More arrive with their materials | **owner** |
| 8 | Ore | Sieving gravel, sand and dust with a flint or copper mesh gives **ore pieces** (copper, tin, iron). 4 pieces make an **ore chunk**. The furnace smelts a chunk into 1 ingot. The Foundry melts a chunk into 2 ingots' worth. Iron and bronze need the Foundry | |
| 9 | What heats the Foundry | **Magma from the crucible** (v0.2), poured into the Foundry's drain. It ties the stone chain of Sprout into metal. A Foundry burns 100 mb of magma per minute while it melts, and nothing while idle | **owner** |
| 10 | Multiblocks are a new engine piece | The Foundry is the first: a controller and a `PatternDef`. A ghost shows the missing blocks. It forms and unforms as blocks change, and never breaks a build. The **greenhouse** reuses room detection from v0.2 instead of a pattern (call 12) | D-077 |
| 11 | Per-crop seasons stall crops outdoors (chapter 07). v0.2 promised no crop stalls | A crop in its season grows as now. **Out of season it rests**: it keeps its stage and does not grow, and it never dies or wilts. A seed planted out of season says so before it is planted | **owner** |
| 12 | Resting crops need a way to grow anywhere, and the greenhouse is listed for v0.6 | **Greenhouses in v0.3, as rooms:** a room (v0.2 room detection) whose roof is all glass blocks is a greenhouse, and crops inside grow in every season. No new multiblock. Removed from the v0.6 list in the roadmap | **owner** (D-078) |
| 13 | Crows and scarecrows (chapter 07) | Left out. Crows would take from a player, and v0.3 has enough | **owner** |
| 14 | Crop quality | 0 to 3 stars on produce, rolled at harvest from fertilizer, Farming level and the soil (watered every day of its growth gives a bonus). Stars are stack data: stacks of different stars do not merge. Quality raises sell price and dish stars | |
| 15 | Flower types and mutations | Every flower gets a type (of the 12 in chapter 07) and a rarity. **Mutations** roll at harvest: Golden, Rainbow, Giant, Moonlit, Frozen, Scorched, Wet, Shocked, Windstruck. Weather, season and time of day shift the odds. A mutation is stack data and a ramp swap of the sprite (`variants`), never a new drawing. Essences, crossbreeding and the Floral Codex wait | **owner** |
| 16 | Cooking stations of chapter 07 (nine) | Four in v0.3: **pot, skillet, oven, mixing bowl**. Smoker, grill, steamer, dessert bench and drink bar wait for Cooking v2 (v0.8) | |
| 17 | Freeform cooking has no ingredients for dairy, eggs or meat yet | Ingredients in v0.3: 5 crops from v0.2, 7 new crops, 3 fruits, mushrooms, 6 flowers, 15 fish, flour and sugar (a quern). **26 named recipes** are discoverable from them, and plain dishes (a hearty stew, a mixed salad) take any other mix | |
| 18 | Spoilage and the fridge | Nothing spoils in v0.3. The fridge comes with the cafe in v0.4 | |
| 19 | Feasts, dish mastery, the cafe | Wait for v0.4 (cafe and feasts) and v0.8 (mastery) | |
| 20 | Eating | Using a dish eats it: it heals (D-087) and gives a buff set. One meal buff set at a time (a new meal replaces it), plus one drink. The food journal records every distinct dish eaten, and variety hearts give +1 heart at 10 dishes and +1 heart at 25 | **owner** |
| 21 | Connected kitchen | Counters, a pantry cabinet, a sink and cooking stations touching each other form one kitchen. A station in a kitchen cooks from every container in it and lists what can be made, with what is missing. The sink gives water | |
| 22 | Craft minigames and the authoritative server | The client cannot be trusted with a score (rule 1). **The host judges each tap by the tick it arrives**, against windows widened by that player's measured round trip, and every window is generous. Skipping the minigame gives base quality, and **easy mode** (a setting) widens every window. The same applies to the fishing minigame | **owner** (D-079) |
| 23 | Which minigames | **Forge hammering** (at the anvil, raises a cast or carved tool head's quality), **pottery wheel** (clay pots, plates and a few kitchen pieces), **weaving** (linen cloth, rugs). One input each: hold and release, or tap | |
| 24 | Backpacks are license gated (chapter 05), and licenses arrive in v0.4 | One **backpack** in v0.3, crafted from linen and rope: +9 slots, per character. Licenses gate the larger ones from v0.4 | **owner** |
| 25 | Chest tiers and drawers | Copper (27) and iron (36) chests by an **upgrade kit** used on a chest, in place, without emptying it. **Drawers** hold 32 stacks of one item with its icon on the front. Drawer controllers wait | |
| 26 | Fishing locations | **Ponds** (still water, from the pond plot feature or placed water) and **cloud fishing** off the island's edge. Void fishing waits for v0.8 | |
| 27 | Pels: whose wallet | Per character (chapter 00). The **shipping crate** pays at 6:00 to whoever put each stack in. Villager shops sell for Pels instead of barter (D-065), and buy a few things back | **owner** (D-080) |
| 28 | Automation and the economy (chapter 07: diminishing sell value) | Each item's price falls by 5 percent for every stack of it sold that day in the world, to a floor of 40 percent. It recovers each morning. A player selling a little never notices | |
| 29 | Skills | **Cooking** and **Fishing** join. Six skills gain XP in v0.3. Perks are still counted and not built | |
| 30 | Platforms: which builds | Android and iOS through Capacitor, Windows, macOS and Linux through Tauri. **Test builds only**: an Android APK and a desktop installer from CI artifacts. iOS needs an Apple developer account (owner). Store listings wait for v1.0 | **owner** |
| 31 | Build mode (chapter 11) | In v0.3: grid overlay, ghost preview, a layer indicator, drag to place a line or a rectangle, undo of your own last 20 placements, rotate, and the eyedropper. Blueprints wait | |
| 32 | Control remapping (left out in D-044) | In v0.3, for keyboard and gamepad. Touch keeps its layout with a one-handed option | |
| 33 | Large furniture (footprints larger than 1x1) | Still waits. Every v0.3 piece, the oven and counters included, is 1x1 | |
| 34 | The Sprout dungeon (D-070) | Not in v0.3. It joins the Sprout capstone in v0.4 with combat | |

## 2. Scope

**In:** hearts (energy and tired were removed by D-087), eating, buffs, the food journal and variety hearts. Ore pieces in the sieve tables, ore chunks, the furnace, charcoal and fuel, ingots, the Foundry (the multiblock engine), magma heat, molten metal in mb, alloying bronze, casts and casting, the Tool Bench, modular tools with parts, materials, traits, levels and three modifiers, the anvil (repair and forge hammering), the sickle, the watering can and the fishing rod. Seasons per crop, resting crops, greenhouses as rooms, 7 new crops, mushrooms on a log, 3 fruit trees, sprinklers (copper and iron), fertilizer (speed and quality), crop quality stars, flower types and mutations. Food properties on ingredients, the quern (flour and sugar), four cooking stations, freeform cooking, 26 named recipes, the cookbook, the connected kitchen. Fishing v1 with 15 fish, ponds and cloud fishing, bait. Pels, wallets, the shipping crate, sell prices with the daily dip, villager shops in Pels. Pottery wheel, loom and weaving, linen, copper and iron chests and their upgrade kits, drawers, the backpack. The Hearth tab of the Almanac (five chapters). Cooking and Fishing skills. Capacitor and Tauri test builds, build mode, control remapping, haptics.

**Out (do not build yet):** combat, weapons and creatures (v0.4), the dungeon islands (v0.4), damage of any kind, the cafe, feasts, dish mastery, spoilage and the fridge, friendship, gifts, villager quests, licenses and Merit, the order board and caravans, pebble crabs, animals, eggs, milk, bees, the smoker, grill, steamer, dessert bench and drink bar, crop genetics, essences, crows, steel and higher tiers, accessories, enchanting, reforging, drawer controllers, larger chests, void fishing, the fishing derby, perks, blueprints, store listings, offline local worlds.

## 3. World model

### 3.1 Save version 4

Changes from version 3 only.

```ts
interface CharacterState {          // per member, as in v0.2, plus:
  health: number;                   // HP, 20 per heart (D-087). Food heals it, nothing lowers it in v0.3
  maxHearts: number;                // 5, plus variety hearts
  pels: number;                     // the wallet
  journal: DishId[];                // every distinct dish eaten, in order
  cookbook: RecipeId[];             // named recipes discovered
  backpack: boolean;                // +9 inventory slots once worn
  bindings?: InputBindings;         // remapped keys and buttons (client setting, kept with the character)
}

interface WorldState {              // as in v0.2, plus:
  sold: Record<ItemId, number>;     // stacks sold today, for the daily dip (reset at 6:00)
}

type ItemInstance =                 // `inst` on a stack, generalized (was durability or charges)
  | { durability: number }          // v0.2, kept for simple items
  | { charges: number }             // v0.2
  | { tool: ToolInstance }
  | { stars: 0 | 1 | 2 | 3; mutation?: MutationId }    // produce, fish, flowers
  | { dish: DishInstance };

interface ToolInstance {
  kind: ToolKind;
  parts: { head: MaterialId; handle: MaterialId; binding: MaterialId };
  quality: 0 | 1 | 2 | 3;           // from forge hammering, raises power and durability
  durability: number;               // 0 is "worn": unusable until repaired, never destroyed
  xp: number; level: number;        // 1 to 10
  modifiers: { id: ToolModifierId; level: number }[];
}

interface DishInstance {            // a dish's numbers are worked out once, when it is cooked
  stars: 0 | 1 | 2 | 3;
  heal: number;                     // health it heals (D-087)
  buffs: { modifier: ModifierId; sec: number }[];
}
```

Two stacks merge only if their `inst` is equal. Tools and dishes never merge (max stack 1 for tools, dishes stack when their instance is the same).

Tile entity state gains `foundry` (formed, tank of molten metals in mb, magma left), `drawer` (item and count), `crate` (slots with who put each stack in) and `sprinkler` (nothing, it works off the morning event).

### 3.2 Seasons per crop

A species lists `seasons: SeasonId[]`. A growable outdoors whose species is out of season **rests**: its growth event is not scheduled, and on the morning a season it likes begins, it is scheduled again from where it stopped. A growable inside a greenhouse (6.4) ignores seasons. Catch-up (D-057) gives no growth for days in which a crop was resting.

### 3.3 Kitchens and greenhouses are found, not saved

Both are worked out from what stands in the world (like rooms in v0.2) and cached until a block or tile entity in their area changes. Nothing about them is saved.

## 4. Engine extensions to `packages/content`

- **Item instance data** (engine 2 and 5): `ItemStack.inst` takes the union in 3.1. Content says which kind an item carries: `toolKind` (a modular tool), `quality: true` (produce, fish, flowers), `dish: true`.
- **Materials** (engine 5): `MaterialDef = { id, tier, head: { power, speed, durability }, handle: { durabilityMul }, binding: { durability }, trait: TraitId, repair: ItemId, sprite ramp }`. Traits are modifiers with a condition (`TraitDef = { id, effects, when?: "rain" | "day" | "night" | "lowDurability" }`).
- **Tool parts**: items tagged `part` with `part: { slot: "head" | "handle" | "binding", kind?: ToolKind, material: MaterialId }`.
- **Multiblocks** (engine 1): `PatternDef = { id, controller: TileEntityId, cells: { dx, dy, dz, block?: BlockId, tag?: TagId, tileEntity?: TileEntityId }[], rotates: boolean }`.
- **Food properties** (engine 5): an item may have `food: { group: FoodGroup, flavors: Partial<Record<Flavor, 1 | 2 | 3>>, heal: number }` (D-087).
- **Cooking recipes** (engine 3): `CookRecipeDef = { id, station: StationId, needs: ({ item } | { group } | { tag })[], dish: ItemId, buffs: { modifier, sec }[], healMul }`. A named recipe is matched before the freeform rule (6.7).
- **Fish** (engine 6 data): `FishDef = { id, where: ("pond" | "cloud")[], seasons, weather?, hours?: [from, to], rarity, difficulty: 1 to 5, food }`.
- **Prices**: `sellPrice` on an item (Pels). Recipe inputs and outputs may be `{ pels: n }`, which is how villager shops sell (D-065).
- **Species** gain `seasons`, `quality: true`, and for flowers `type` and `rarity`. `MutationDef = { id, chance, weather?, seasons?, hours?, ramp }`.
- **Minigames**: a recipe may have `minigame: "hammer" | "wheel" | "loom"` and `quality: true`. Without the minigame it gives base quality.
- **Stats** (engine 8) added: `maxHealth`, `workSpeed`, `dishHeal`, `fishingBite`, `fishingSize`, `luck`, `sellPrice`, `breakSpeed.hoe`, `breakSpeed.sickle`, `reach`.
- **Validator**: every material has a repair item and a ramp, every part names a material that exists, every named cook recipe can be cooked from reachable ingredients, every fish can be caught somewhere in some season, every crop has at least one season, the Foundry pattern's blocks are craftable, and the reachability check (acceptance test 84 of v0.2) covers ore, ingots, parts, dishes and fish.

## 5. Content

Ids follow the v0.2 conventions. Every new item and block has a name and a short line in `strings/en.ts` and a sprite (section 10).

### 5.1 Blocks

| Block | From | Notes |
|---|---|---|
| `foundry_brick` | `seared_clay` fired in the kiln | The Foundry's walls and floor. Stair and slab shapes too, for looks |
| `copper_block`, `tin_block`, `bronze_block`, `iron_block` | 9 ingots, or cast in a basin | Storage and decoration |
| `copper_ore_block`, `tin_ore_block`, `iron_ore_block` | Not crafted. The plot feature "ore outcrop" (now offered from `bloom.1`) | Mined with a stone pickaxe or better for 2 to 4 ore pieces |
| `counter` | 4 planks, 1 cobblestone slab | A kitchen piece. A container with 9 slots |
| `mushroom_log` | A spore used on a log | Grows mushrooms in shade (6.6). 4 kinds by spore |
| `apple_log`, `apple_leaves`, and the same for `pear` and `cherry` | Fruit tree templates (5.4) | Fruit hangs on the leaves |

Glass and lanterns exist from v0.2. A roof of glass makes a greenhouse (6.4).

### 5.2 Tile entities

| Tile entity | Components | Notes |
|---|---|---|
| `te.furnace` | processor(`station.furnace`, auto), container(in 1, fuel 1, out 1) | Smelts chunks. Also glass, charcoal and brick, faster than the kiln and campfire. Fuel is any item with `fuel` seconds |
| `te.foundry` | controller(`pattern.foundry`), tank(4000 mb, several fluids), processor(auto), container(in 4) | Melts chunks, ingots and worn metal parts. Works only when formed |
| `te.foundry_drain` | a pattern cell, tank port | Takes magma by bucket. Gives molten metal into an empty bucket |
| `te.foundry_faucet` | a pattern cell | Pours onto the table or basin below its front. `toggle` starts and stops it |
| `te.casting_table` | container(cast 1, out 1) | Ingots, nuggets and parts, by its cast |
| `te.casting_basin` | container(out 1) | Metal blocks |
| `te.tool_bench` | station(`station.tool_bench`), container(head, handle, binding, modifier) | Builds and modifies tools (6.3) |
| `te.anvil` | station(`station.anvil`, minigame `hammer`) | Forges parts from ingots, reworks a head's quality, repairs tools |
| `te.quern` | station(`station.quern`) | Worked by hand: wheat to flour, sugar beet to sugar, 2 s each |
| `te.pot`, `te.skillet`, `te.oven`, `te.mixing_bowl` | processor(cooking station), container(in 5, out 1) | Freeform cooking (6.7). The pot, skillet and oven need heat: a lit campfire or furnace below, or a lit furnace in the same kitchen. The bowl needs nothing |
| `te.pantry` | container 18 | Kitchen piece |
| `te.sink` | none | Kitchen piece. An endless water source for cooking and for filling cans |
| `te.sprinkler_copper`, `te.sprinkler_iron` | none | Waters the 4 tiles beside it (copper) or the 3x3 around it (iron) at 6:00 |
| `te.shipping_crate` | container 27, each stack remembers who put it in | Sells at 6:00 (6.9) |
| `te.pottery_wheel`, `te.loom` | station, minigame `wheel` or `loom` | 6.10 |
| `te.copper_chest`, `te.iron_chest` | container 27, 36 | Made by using an upgrade kit on a chest (6.11) |
| `te.drawer` | one item kind, 32 stacks | Shows the item's icon on its front. Primary takes a stack, secondary puts in what is held, a long press puts in every stack of it from the bag |

### 5.3 Items

- **Ore:** `copper_piece`, `tin_piece`, `iron_piece` (4 make a chunk at the workbench), `copper_chunk`, `tin_chunk`, `iron_chunk`.
- **Metals:** `copper_ingot`, `tin_ingot`, `bronze_ingot`, `iron_ingot`, and a nugget of each (9 make an ingot, an ingot makes 9). Clay buckets of `molten_copper`, `molten_tin`, `molten_bronze`, `molten_iron` (1000 mb, like magma in v0.2).
- **Casts:** a wooden `pattern` for each shape (carved at the tool bench from 2 planks), pressed into clay at the workbench (`cast_unfired`), fired in the kiln to a `cast` that never wears out. Shapes: ingot, nugget, and each part below.
- **Parts:** `<material>_<part>` where part is `pickaxe_head`, `axe_head`, `shovel_head`, `hoe_head`, `hammer_head`, `sickle_blade`, `can_body`, `hook`, `handle`, `binding`. Wood, stone and flint heads, wood handles, and fiber or rope bindings are made at the tool bench. Metal parts are forged or cast.
- **Modifier items:** `ember_crystal` (Haste, from the sieve), `glass_lens` (Reach, glass at the workbench), `moth_silk_wrap` (Silken, silk at the workbench).
- **Upgrade kits:** `copper_chest_kit`, `iron_chest_kit`. **Backpack:** `backpack` (worn on use, then gone from the bag).
- **Farming:** seeds and produce for `wheat`, `tomato`, `onion`, `pepper`, `pumpkin`, `strawberry`, `sugar_beet`. Fruit `apple`, `pear`, `cherry` and their saplings. Mushrooms `button_cap`, `chanterelle`, `glowcap`, `puffball` and a spore for each. `speed_feed` (2 bone meal and a flower) and `rich_loam` (dirt, 2 bone meal and a tin nugget).
- **Kitchen:** `flour`, `sugar`, `water_cup` (from a sink, a water tank or a water block, used up in cooking), 26 named dishes and 4 plain dishes (5.6), `bait` (2 of anything grown, at the workbench).
- **Fish:** 15 in 5.7.
- **Crafts:** `linen` (fiber on the loom), `rug`, `clay_pot`, `plate`, `bowl` (decor. A fired bowl also makes a mixing bowl).

**Materials.** Power is the tier a head can break. Speed and durability are for a head, and a binding adds its own durability. Traits come from every distinct material in a tool (6.3).

| Material | Power | Head speed | Head durability | Binding durability | Handle durability | Trait | Repair item |
|---|---|---|---|---|---|---|---|
| Wood | 1 | 1.0 | 40 | 10 | x1.0 | Gentle: `luck` +1 (D-087) | planks |
| Stone | 1 | 1.3 | 90 | 15 | x0.9 | Rugged: `toolWear` x0.9 | cobblestone |
| Flint | 1 | 1.5 | 70 | 20 | x0.9 | Keen: `breakSpeed` x1.1 while above a quarter durability | flint |
| Copper | 2 | 1.8 | 200 | 40 | x1.1 | Sunlit: `breakSpeed` x1.1 by day | copper ingot |
| Bronze | 2 | 2.0 | 350 | 70 | x1.2 | Steady: `toolWear` x0.75 | bronze ingot |
| Iron | 3 | 2.4 | 500 | 90 | x1.25 | Sturdy: `toolWear` x0.85, `breakSpeed` x1.05 | iron ingot |

Handles and bindings of every material exist (a fiber binding counts as Wood, a rope binding as Wood with 20). Tin makes no parts.

### 5.4 Species

| Crop | Seasons | Days | Regrows | Notes |
|---|---|---|---|---|
| Turnip, potato (v0.2) | spring, autumn | as v0.2 | as v0.2 | Seasons added |
| Carrot (v0.2) | spring, summer, autumn | as v0.2 | as v0.2 | |
| Bean (v0.2) | summer | as v0.2 | as v0.2 | |
| Flax (v0.2) | spring, summer | as v0.2 | as v0.2 | |
| Wheat | summer, autumn | 4 | no | Flour at the quern |
| Tomato | summer | 6 | every 3 days | |
| Onion | spring, autumn | 5 | no | |
| Pepper | summer, autumn | 5 | every 3 days | Spicy |
| Pumpkin | autumn | 9 | no | One per plant, quality odds better by 10 points |
| Strawberry | spring | 6 | every 4 days | Sweet |
| Sugar beet | autumn, winter | 6 | no | The crop that likes winter. Sugar at the quern |

**Fruit trees:** apple (autumn), pear (summer), cherry (spring). 12 days from sapling, then 3 fruit every 3 days in season. Out of season the tree rests and still drops leaves and twigs. Saplings come from Wren and from mystery pods (weight 2).

**Flowers** gain a type and a rarity: daisy (Daisy, common), clover (Clover, common), poppy (Poppy, common), marigold (Marigold, uncommon), bluebell (Bell, uncommon), buttercup (Daisy, common). Rare flowers arrive with later flowers. The other six types of chapter 07 arrive with their flowers later.

**Mutations** (one roll at harvest, at most one mutation; `luck` adds its value in percent points to every chance that is above 0):

| Mutation | Chance | Sell price |
|---|---|---|
| Wet | 8 percent in rain | x1.2 |
| Windstruck | 8 percent on a windy day | x1.2 |
| Moonlit | 6 percent when harvested from 20:00 to 2:00 | x1.5 |
| Frozen | 6 percent in winter | x1.5 |
| Scorched | 6 percent within 2 tiles of a lit furnace or campfire | x1.5 |
| Giant | 2 percent, 4 with `speed_feed` on the tile | x2 |
| Golden | 0.5 percent, doubled on a 3-star harvest | x3 |
| Rainbow | 0.1 percent | x5 |

Shocked waits for thunderstorms. A mutation applies to crops and flowers alike and is drawn as a ramp swap (`variants`). Giant doubles the harvest count and is drawn with the same sprite one size up in its icon frame.

### 5.5 Recipes

| Recipe | Station | In | Out |
|---|---|---|---|
| Ore chunk | workbench | 4 ore pieces | 1 chunk |
| Smelt | furnace, 10 s | 1 copper or tin chunk | 1 ingot |
| Glass, charcoal, brick | furnace, 6 s | as the kiln and campfire | |
| Furnace | workbench | 1 `cobblestone_x2`, 4 cobblestone, 2 brick | `te.furnace` |
| Seared clay | workbench | 2 clay, 1 gravel, 1 sand | 2 `seared_clay` |
| Foundry controller | workbench | 4 `foundry_brick`, 1 furnace, 2 copper ingot | `te.foundry` |
| Drain, faucet | workbench | 3 `foundry_brick` and 1 copper ingot (and 1 clay bucket for the drain) | |
| Casting table, basin | workbench | 6 `foundry_brick`, 1 copper ingot | |
| Melt | Foundry, 20 s an item, 4 at once | chunk 200 mb, ingot 100, nugget 11, worn metal part its cost | molten metal |
| Alloy | Foundry, at once | 75 mb copper, 25 mb tin | 100 mb bronze |
| Cast | table: ingot 5 s, part 10 s. basin: 20 s | ingot 100 mb, nugget 11, head 300, blade or can body 200, hook, handle or binding 100, block 900 | |
| Forge a part | anvil, the hammer minigame | its cost in ingots: head 3, blade or can body 2, others 1 | the part, quality 1 to 3 |
| Wood, stone, flint parts | tool bench | head: 3 of the material. handle: 2 twig. binding: 2 fiber or 1 rope | |
| Build a tool | tool bench | head, handle, binding | the tool |
| Tool Bench | workbench | 4 planks, 2 logs, 1 flint | `te.tool_bench` |
| Anvil | workbench | 3 copper ingot, 2 `cobblestone_x1` | `te.anvil` |
| Meshes | workbench | copper: 4 copper nugget, 2 rope. iron: 4 iron nugget, 2 rope | |
| Sprinklers | workbench | copper: 2 copper ingot, 1 glass. iron: 2 iron ingot, 1 copper sprinkler | |
| Kitchen | workbench | pot: 3 copper ingot. skillet: 2 iron ingot, 1 twig. oven: 8 brick, 1 iron ingot. mixing bowl: 3 planks or 1 fired bowl. pantry: 6 planks, 1 chest. sink: 2 copper ingot, 1 clay bucket, 4 cobblestone | |
| Quern | workbench | 2 `cobblestone_x1`, 1 twig | |
| Shipping crate | workbench | 8 planks, 1 copper ingot | |
| Upgrade kits | workbench | copper: 8 copper ingot. iron: 8 iron ingot | |
| Drawer | workbench | 6 planks, 1 chest, 1 copper nugget | |
| Pottery wheel, loom | workbench | wheel: 4 planks, 2 cobblestone, 1 copper ingot. loom: 6 planks, 4 rope | |
| Linen | loom, minigame | 4 fiber | 1 linen, quality from the loom |
| Rug | loom, minigame | 6 linen, 2 of one flower (its color) | |
| Backpack | workbench | 6 linen, 2 rope, 1 bronze ingot | |
| Pot, plate, bowl | pottery wheel, minigame, then the kiln | 2 clay | |

### 5.6 Cooking

**Food groups:** `veg`, `fruit`, `grain`, `fish`, `fungus`, `flower`, `sweet`, `water`. **Flavors:** sweet, savory, spicy, fresh, earthy. Each ingredient lists its group, its flavors (1 to 3 each) and what it heals raw (D-087: raw produce 6 to 12, fish 10 to 20, flour and sugar 4, water 0).

**Named recipes (26).** A need is an item, or a group ("any veg").

| Station | Dish | Needs | Buff (3 game hours at 0 stars) |
|---|---|---|---|
| Pot | Turnip soup | turnip, water | `breakSpeed` x1.1 |
| | Garden stew | 3 any veg | `workSpeed` x1.1 |
| | Fish chowder | any fish, potato, water | `fishingBite` x0.85 |
| | Mushroom soup | 2 any fungus, onion | `luck` +3 |
| | Tomato soup | 2 tomato, onion | `toolWear` x0.9 |
| | Pumpkin soup | pumpkin, onion, water | `cropYield` +5 percent |
| | Bean chili | bean, pepper, tomato | `breakSpeed.pickaxe` x1.15 |
| | Flower tea | any flower, water | `moveSpeed` x1.1 (a drink) |
| Skillet | Hash browns | potato, onion | `breakSpeed.shovel` x1.15 |
| | Pan-fried fish | any fish | `fishingSize` +10 percent |
| | Fried mushrooms | any fungus | `luck` +2 |
| | Stir fry | pepper, 2 any veg | `workSpeed` x1.1, `moveSpeed` x1.05 |
| | Fish cakes | any fish, potato, flour | `fishingBite` x0.85, `fishingSize` +0.05 |
| | Glazed carrots | carrot, sugar | `breakSpeed.axe` x1.15 |
| Oven | Bread | flour, water | `breakSpeed` x1.1 |
| | Apple pie | apple, flour, sugar | `luck` +4 |
| | Cherry tart | cherry, flour, sugar | `moveSpeed` x1.1 |
| | Pumpkin pie | pumpkin, flour, sugar | `cropYield` +5 percent, `luck` +2 |
| | Roasted roots | turnip, carrot, potato | `toolWear` x0.85 |
| | Baked fish | any fish, onion, any flower | `fishingSize` +15 percent |
| | Garden flatbread | flour, tomato, any veg | `workSpeed` x1.1 |
| Mixing bowl | Garden salad | 3 any veg | `moveSpeed` x1.1 |
| | Fruit salad | 3 any fruit | `luck` +2 |
| | Petal salad | any flower, 2 any veg | `luck` +3 |
| | Berry juice | 2 strawberry or cherry, water | `moveSpeed` x1.05 (a drink) |
| | Pear cooler | pear, sugar, water | `workSpeed` x1.05 (a drink) |

**Plain dishes (4):** `plain_soup` (pot), `plain_fry` (skillet), `plain_bake` (oven), `plain_salad` (bowl). The name on the stack is built from its two ingredients that heal the most ("Carrot and Bean Soup"), so a mix still feels like a dish. Each plain dish counts once in the journal, whatever went in.

### 5.7 Fish

| Fish | Where | Seasons | When | Rarity | Difficulty |
|---|---|---|---|---|---|
| Pond minnow | pond | all | any | common | 1 |
| Reed perch | pond | spring, summer | day | common | 2 |
| Mud loach | pond | autumn, winter | any | common | 2 |
| Bubble carp | pond | all | rain | uncommon | 3 |
| Lantern fish | pond | all | 20:00 to 2:00 | uncommon | 3 |
| Frost char | pond | winter | any | uncommon | 3 |
| Petal koi | pond | spring | day | rare | 4 |
| Cloud sprat | cloud | all | any | common | 1 |
| Mist herring | cloud | spring, autumn | 6:00 to 10:00 | common | 2 |
| Puff trout | cloud | summer | any | common | 2 |
| Drift eel | cloud | autumn, winter | windy | uncommon | 3 |
| Sunfin | cloud | summer | 10:00 to 16:00 | uncommon | 3 |
| Gale pike | cloud | all | windy | rare | 4 |
| Moon ray | cloud | all | 22:00 to 2:00 | rare | 4 |
| Starscale | cloud | winter | night, clear | legendary | 5 |

Every fish is food (group `fish`). A size is rolled on each catch and kept only as the best size in the character's catch log, not on the stack, so fish of one kind still stack. A cast catches junk (twig, leaves, a seed, a pebble) 10 percent of the time, never in a character's first 3 casts of a day.

### 5.8 Skills and modifiers

- `skill.cooking`: 5 XP a dish plus 2 an ingredient, 25 more the first time a character discovers a named recipe. Passive per level above the first (D-060): dishes heal 2 percent more (`dishHeal`).
- `skill.fishing`: `5 * difficulty` XP a catch. Passive per level above the first: `fishingBite` x0.98 and every fishing window +2 percent.
- Smithing gains XP from smelting (4 an ingot, taken out, D-061), casting (2 per 100 mb, taken out), forging (5 a part) and building a tool (3).
- Meal buffs are modifiers named after their dish (`modifier.dish.<id>`), with the stars already applied.

### 5.9 The Hearth tab of the Almanac (first part)

Five chapters, 34 quests, in the style of the Sprout tab. The tab opens with `bloom.1`. v0.4 adds the last chapters and the capstone.

| Chapter | Quests | Covers | Rewards of note |
|---|---|---|---|
| Ore and Fire | 1 to 7 | a flint mesh on gravel, ore pieces, a chunk, the furnace, a first ingot, the Tool Bench, a copper pickaxe | patterns for every part, a fine satchel |
| The Foundry | 8 to 14 | seared clay, foundry bricks, forming the Foundry, magma in, a cast, bronze, an iron tool | the anvil, a glass lens |
| Fields in Season | 15 to 22 | a crop in each of three seasons, a greenhouse, a sprinkler, a 3-star harvest, a fruit tree, a mutation | 4 rich loam, a cherry sapling |
| The Kitchen | 23 to 29 | a pot, the quern, 5 named dishes, a kitchen of 4 pieces, 10 dishes eaten, 15 dishes discovered | a pantry, a recipe card hint |
| Waters and Coin | 30 to 34 | a fishing rod, 5 kinds of fish, a cloud catch, the shipping crate, 500 Pels earned | 10 bait, a drawer |

Quest 29 is the roadmap's done line. The Almanac is shared, so "15 dishes discovered" counts the union of every member's cookbook.

### 5.10 Villagers and trades

The barter trades of v0.2 take Pels instead (D-065). Each villager also buys a few kinds of item at the sell price, with a daily limit and no dip.

| Villager | Sells (Pels) | Buys |
|---|---|---|
| Fern | seeds of crops in season (20 to 60), flower seeds (30), bone meal (10), speed feed (80) | crops, flowers |
| Bram | brick (8), clay (6), glass (12), Land Seed (1500, plot cap as v0.2), seared clay (15) | cobblestone, ore pieces |
| Pip | common satchel (120), fine satchel (400), bait (10) | fish |
| Wren | grafted saplings (250), fruit saplings (400), bonsai pot (200) | fruit, logs |

### 5.11 Balance values (`balance.ts`, new)

```ts
character: { hearts: 5, hpPerHeart: 20, varietyHearts: [{ dishes: 10, hearts: 1 }, { dishes: 25, hearts: 1 }] },
smelting:  { chunkSec: 10, glassSec: 6, fuelSec: { log: 15, planks: 7, twig: 2, charcoal: 80 } },
foundry:   { tankMb: 4000, meltSec: 20, slots: 4, magmaPerMin: 100, mbPerIngot: 100, mbPerChunk: 200,
             mbPerNugget: 11, bronze: { copper: 75, tin: 25 } },
casting:   { ingotSec: 5, partSec: 10, blockSec: 20 },
tools:     { maxLevel: 10, xpToLevel: [30, 80, 160, 280, 450, 680, 980, 1350, 1800],
             modifierLevels: [2, 4, 6, 8, 10], speedPerLevel: 0.03, qualitySpeed: 0.1, qualityDurability: 0.15,
             repairPerItem: 0.25, haste: 0.1, hasteMax: 3, reach: 1, canUses: 40 },
farming:   { speedFeed: 1.25, quality: { base: [70, 22, 7, 1], loam: [40, 35, 20, 5],
             perFarmingLevel: 0.5, everyDayWatered: 5 }, fruitTreeDays: 12, fruitEveryDays: 3, fruitPerPick: 3,
             mushroomEveryDays: 2, mushroomMax: 4 },
cooking:   { slots: 5, potSec: 30, skilletSec: 10, ovenSec: 45, healMul: 1.5, extraIngredientHeal: 0.5, plainHeal: 0.8,
             starsPerCookingLevel: 0.1, healPerStar: 0.15, buffSecPerStar: 0.25 },
fishing:   { castRange: 6, biteSec: [4, 12], hookWindowSec: 0.8, reelHits: 3, reelMisses: 3, junkChance: 0.1,
             zoneByDifficulty: [0.4, 0.32, 0.25, 0.2, 0.15], rarityWeights: [60, 25, 12, 3] },
minigame:  { strikes: 3, windowMs: 180, rttAllowanceMs: 150, easyMul: 2, timeoutSec: 20 },
economy:   { dipPerStack: 0.05, dipFloor: 0.4, payoutHour: 6, starPrice: [1, 1.25, 1.5, 2] },
storage:   { chestWood: 18, chestCopper: 27, chestIron: 36, drawerStacks: 32, backpackSlots: 9 },
buildMode: { maxPerStroke: 64, undoDepth: 20, reachTrailTicks: 40 },
```

Quality odds are percent for 0, 1, 2 and 3 stars. Each Farming level above the first moves `perFarmingLevel` points out of 0 stars into 1, 2 and 3 in the ratio 2 : 1 : 0.5. A tile watered every day of the crop's growth moves `everyDayWatered` points the same way.

Sell prices (starting values): crops 15 to 60 by growth days, fruit 40, flowers 20 (common) to 40 (uncommon), fish 20 (common) to 300 (legendary), ingots 25 (copper) to 60 (iron), dishes the sum of their ingredients times 1.6.

### 5.12 Balance check (so the done line is reachable alone)

- **First copper:** a flint mesh on gravel gives a copper piece 12 percent of the time (5.13). A first ingot takes about 33 gravel, a copper pickaxe about 100. Gravel comes from hammering cobblestone from the stone spring. About 30 to 40 minutes from opening the tab to the first copper tool. An ore outcrop plot gives a head start.
- **To iron:** iron pieces only come through the copper mesh, and iron ingots only from the Foundry, which needs magma from the crucible. An iron pickaxe is about 2.5 hours into the tab.
- **15 dishes:** v0.2 crops, flowers and the sink already make 6 named dishes (turnip soup, garden stew, garden salad, flower tea, petal salad, roasted roots) and the 4 plain ones: 10. The first fish adds pan-fried fish and fish chowder, the first onion hash browns, the first mushrooms fried mushrooms and mushroom soup: 15, all within the first Hearth season and before the Foundry. 30 in all, so the second variety heart at 25 is a real goal.
- **Healing (D-087):** 5 hearts are 100 health. Raw produce heals 6 to 12 (about half a heart), a simple dish 20 to 40 (one or two hearts). Nothing lowers hearts until combat, so in v0.3 a meal is eaten for its buff and the journal.

### 5.13 Sieve tables (additions)

| Block | Flint mesh adds | Copper mesh (everything the flint mesh gives, plus) | Iron mesh (everything the copper mesh gives, plus) |
|---|---|---|---|
| Gravel | 12% copper piece, 6% tin piece | 18% copper, 9% tin, 8% iron | 24% copper, 12% tin, 14% iron |
| Sand | 5% copper piece | 10% tin piece. Seeds of each summer crop at 4% | 4% iron piece |
| Dust | none | 8% iron piece, 1% ember crystal. Each spore at 3% | 14% iron, 2% ember crystal |
| Dirt | Seeds of each spring crop at 4% | Seeds of each autumn crop at 4% | sugar beet seeds 4% |

Where a copper or iron mesh lists a higher chance for the same item, it replaces the lower one.

## 6. Rules (`packages/sim`)

Every rule has a sim test. Numbers come from `balance.ts`.

### 6.1 Eating and hearts (D-087, which removed energy)

- Health counts `hpPerHeart` (20) points a heart. Tools, work and sleep cost nothing and give nothing back.
- Eating (`interact eat` on a dish or raw food) heals up to full hearts, replaces the meal buff (or the drink buff for a drink), and adds the dish to the journal if it is new. Raw food heals and gives no buff, and is refused with every heart full. A character with full hearts can still eat a dish for its buff.
- Variety hearts are checked when the journal grows, and raise `maxHearts` for good. Health rises with max health.

### 6.2 Smelting and the Foundry

- The furnace is an auto processor (D-056). It burns one fuel item when a recipe starts with no heat left, and keeps the rest of that item's seconds for the next recipe.
- **Forming:** after any block change within 2 tiles of a `te.foundry`, the host checks its pattern in all four rotations. The pattern is a 3x3 floor of foundry bricks with a ring of 8 cells on the layer above, the middle left open for the melt. The ring holds the controller, at least one drain, and foundry bricks or faucets in the rest. A Foundry that loses a cell unforms: its tank stays as it is, nothing spills, melting pauses, and it goes on when it forms again.
- Breaking a controller with metal in its tank asks first. Its metal then goes to the lost and found as buckets (D-058). Nothing is lost.
- **Melting:** while formed and holding at least a minute of magma, each input slot melts its item in `meltSec` on the event queue and adds its mb. A full tank pauses melting. Magma burns only while something melts.
- **Alloying:** whenever both copper and tin are in the tank, they become bronze in the 3 : 1 ratio at once, as far as both last.
- **Pouring:** a faucet that is on pours the oldest fluid in the tank onto a table or basin below it, up to what its cast makes. The item is ready after its cooling time and waits in the out slot.
- Cast parts have quality 1. The anvil can rework a cast head with the minigame for a chance at 2 or 3. Reworking never lowers quality.

### 6.3 Modular tools

- **Stats:**
  - `power` = the head material's power.
  - `speed` = head speed × (1 + `qualitySpeed` × (quality − 1)) × (1 + `speedPerLevel` × (level − 1)) × (1 + `haste` × Haste level).
  - `maxDurability` = (head durability + binding durability) × handle `durabilityMul` × (1 + `qualityDurability` × (quality − 1)).
  - Every distinct material in the tool adds its trait once.
- Break time is the v0.2 formula with `speed` in place of the fixed tool speed. Which blocks each kind suits, and the tier needed, are as in v0.2.
- **Tool XP:** 1 for each block broken that the tool suits, each can use, each sickle use that cut something, each catch with a rod. At each `xpToLevel` it levels up (an event the HUD shows). At levels 2, 4, 6, 8 and 10 it gains a modifier slot.
- **Modifiers:** at the Tool Bench, a modifier item and a free slot add a level (Haste up to 3, Reach 1, Silken 1). An item that cannot apply is refused with a reason and not used up.
- **Wear:** each use costs 1 durability (or none, by the `toolWear` chance). At 0 the tool is worn: it does nothing until repaired and keeps its level and modifiers. The anvil repairs `repairPerItem` of max durability per repair item of the head's material.
- **New kinds:** the sickle cuts tall grass, grown flowers and ripe crops in a 3x3 in front, for one use. The watering can holds `canUses`, refills from a water block, tank or sink, and waters 1 tile, or 3 in a row with an iron can body. The fishing rod is 6.8.
- The workbench recipes for wood and stone tools stay, and make a tool with matching parts and quality 1.

### 6.4 Seasons, greenhouses, sprinklers and fertilizer

- Seasons per crop as in 3.2. A seed planted out of season is planted (never refused), and its line says "resting until spring". The plant prompt names its seasons.
- **Greenhouse:** a room (v0.2 room detection, now searching up to 6 layers for a ceiling) whose every ceiling cell is glass is a greenhouse. Crops on farmland inside ignore seasons. Rain does not reach them.
- **Sprinklers** water their tiles at 6:00 in the same pass as the morning dry-out, so a sprinkled tile is never thirsty. Catch-up waters once per morning it passes.
- **Speed feed** on a tile makes the crop's growth `1 / speedFeed` as long and is used up at harvest. **Rich loam** sets the tile's quality odds to `loam` until the season changes.

### 6.5 Quality and mutations at harvest

- One roll for stars per harvest from the odds in 5.11, then one roll for a mutation (5.4). Both come from the world's seeded RNG, so a replay gives the same results.
- Every item of one harvest shares its stars and mutation, so they stack.
- Seeds never carry quality or mutations in v0.3 (genetics come later).

### 6.6 Fruit trees and mushroom logs

- A fruit tree is a v0.1 tree template with fruit-bearing leaves. On each fruiting day in season, fruit appears on leaf blocks with an open face, up to `fruitPerPick`. Picking is the secondary action on the leaf, with no tool.
- A mushroom log grows one mushroom on a free side every `mushroomEveryDays` if a block covers it within 3 layers above, up to `mushroomMax`.

### 6.7 Cooking

- A station with ingredients in its slots starts when a player sends `cook`. Stations are not auto: the player chooses when. The pot, skillet and oven need heat (5.2). A dish finishes on the event queue after its time. The bowl finishes at once.
- **Matching:** the station tries its named recipes in content order. A recipe matches when each need can be filled by a different ingredient in the slots. Of those that match, the one with the most needs wins, and content order breaks a tie. Leftover ingredients are **extras**: each adds `extraIngredientHeal` of its healing. With no match, the station makes its plain dish, healing `plainHeal` of what its ingredients heal, with one buff from the strongest flavor in the mix (sweet: `luck` +1, savory: `breakSpeed` x1.05, spicy: `workSpeed` x1.05, fresh: `moveSpeed` x1.05, earthy: `toolWear` x0.95).
- **Stars:** `min(3, floor(mean ingredient stars + starsPerCookingLevel × (Cooking level − 1)))`. **Healing:** base × (1 + `healPerStar` × stars) × the Cooking passive. **Buff time:** base × (1 + `buffSecPerStar` × stars).
- **Discovery:** cooking a named recipe for the first time adds it to that character's cookbook and shows the dish card. Before that, the cookbook shows its silhouette and station only.
- **Connected kitchen:** kitchen pieces (counter, pantry, sink, the four stations) that touch side to side, with at most one layer between them, form a kitchen. In a kitchen, `kitchenCook` makes a discovered named recipe: the host takes ingredients from the kitchen's containers (lowest stars first, so good ones wait for a hand-made mix), or refuses with `missing` and the list. Freeform mixes are always made by hand in the slots.

### 6.8 Fishing

- With a rod in hand, `cast` aims at a cell within `castRange` tiles: a water block (the pond table) or a cell over the void past the island's edge (the cloud table). Anything else is refused with `no_water`.
- The host draws the bite time from `biteSec`, times `fishingBite`, and the fish from those that fit the place, season, weather and hour, weighted by rarity (`rarityWeights`, with `luck` added to the rare and legendary weights). Bait halves the wait and is used up only on a catch.
- On a **bite**, the player has `hookWindowSec` to send `fishInput hook`, judged as in 6.10. A miss means the fish swims off. Nothing is lost.
- **Reeling:** a marker moves across a bar at a speed set by difficulty, with a zone `zoneByDifficulty` of the bar wide. A `tap` while the marker is in the zone is a hit. `reelHits` hits land the fish, `reelMisses` misses let it go. The marker is a function of ticks since the reel began, so host and client agree on it.
- Easy mode multiplies the zone and the hook window by `easyMul`.

### 6.9 Pels and the shipping crate

- Each stack in a crate remembers who put it in. At `payoutHour` the host sells every crate: each stack pays its sell price × `starPrice` × its mutation × the day's dip to that character's wallet, and the item's dip counter rises by one. The dip is `max(dipFloor, 1 − dipPerStack × stacks sold today)`, counted per world.
- Offline characters are paid the same and see it in the away summary. Catch-up pays once for each 6:00 it passes, with the dip reset each morning.
- Villager trades with `{ pels: n }` take from the wallet. Pels are never an item, never dropped and never in a container.
- Pels cannot be given between players in v0.3 (mail and the market come later).

### 6.10 Craft minigames (D-079)

- A recipe with a minigame starts a **session** on the host: `{ id, kind, startTick, pattern }`. The pattern (marker speed, zone places) comes from the world's seeded RNG and is sent to the player.
- The client draws the marker from `startTick` and sends `minigameInput` with the tick it saw. The host judges each input by **its own arrival tick** against a window of `windowMs` plus half the player's measured round trip (at most `rttAllowanceMs`). A laggy phone is not punished, and a client that lies about its tick gains nothing.
- **Hammer** (anvil): 3 strikes on a moving marker. **Wheel** (pottery): hold while a needle rises, release in a band, 3 times. **Loom**: 6 taps on a beat, counted in pairs. Each gives 0 to 3 good results, and quality is `max(1, good)`: playing is never worse than skipping.
- `minigameSkip` gives quality 1 at once. A session not finished in `timeoutSec`, or left by walking away, is skipped.
- Easy mode (a setting kept with the character) multiplies every window by `easyMul`.

### 6.11 Storage

- An upgrade kit used on a chest of the tier below swaps the tile entity in place for the bigger one. Every stack keeps its slot and nothing drops. On anything else it is refused.
- A drawer takes only its item, set by the first one put in and cleared when it is empty.
- The backpack, used from the bag, sets `backpack` and adds `backpackSlots` inventory slots for good. A second one is refused.

### 6.12 Build mode

- `buildLine` places the held block along a line, or over a rectangle on one layer, up to `maxPerStroke` cells. Each cell is checked as a normal place, with reach measured from any position the player held in the last `reachTrailTicks` ticks (the host keeps them). It places as many as the player holds, in order, and reports what it skipped.
- Each player has an undo list of their last `undoDepth` placements, kept on the player in the sim and never saved (D-091). `undoPlace` breaks the newest one if that cell still holds what they placed, and the item goes to their bag (or drops if full). Undo never touches a cell changed since by anyone.

## 7. Network protocol (`packages/protocol`)

Version 11 with stage A, and one higher with each later stage that changes a message.

### 7.1 Client to server (new)

| Message | Payload | Class |
|---|---|---|
| `interact` | new verbs: `eat` (uses `slot`), `pick` (fruit), `faucet`, `upgrade` (a kit on a chest) | action |
| `cook` | `seq, x, y, z` | action |
| `kitchenCook` | `seq, x, y, z, recipeId` | action |
| `toolBuild`, `toolModify` | `seq, x, y, z` (from the bench's slots) | action |
| `minigameInput` | `session, kind: "press" \| "release" \| "tap", clientTick` | minigame (its own bucket, 20 a second) |
| `minigameSkip` | `session` | minigame |
| `cast` | `seq, x, y, z` | action |
| `fishInput` | `kind: "hook" \| "tap", clientTick` | minigame |
| `reelCancel` | `{}` | action |
| `buildLine` | `seq, from {x, y, z}, to {x, y, z}, shape: "line" \| "rect", slot` | build (2 a second) |
| `undoPlace` | `seq` | action |
| `setBindings` | `bindings` (at most 64 entries, every key a known action) | settings |

### 7.2 Server to client (new)

| Message | Payload |
|---|---|
| `welcome` | gains for the character `health, maxHearts, pels, journal[], cookbook[], backpack, bindings?` |
| `vitalsDelta` | `health?, maxHearts?` |
| `walletDelta` | `pels, gained, reason: "crate" \| "trade"` |
| `minigame` | `session, kind, startTick, pattern` |
| `minigameResult` | `session, good, quality` |
| `fishing` | `state: "waiting" \| "bite" \| "reeling" \| "caught" \| "lost", fish?, size?, startTick?, pattern?` |
| `foundryState` | `formed, tank[{ fluid, mb }], magmaMb, melting[]` to whoever has it open |
| `kitchen` | `x, y, z, can[{ recipeId, missing[] }]` to whoever opens a station in a kitchen |
| `event` | new kinds: `dish { dish, discovered }`, `varietyHeart { hearts }`, `toolLevel { slot, level }`, `formed { x, y, z, formed }`, `payout { pels, lines[] }`, `mutation { item, mutation }` |

### 7.3 Synced state

```
PlayerState adds { hearts: uint8, fishing: uint8 (state), bobberX: float32, bobberY: float32 }
```

Fishing state and the bobber are shared so friends see each other fish. Health numbers and Pels go only to their owner.

### 7.4 Refusal reasons (new)

`not_formed`, `no_magma`, `no_cast`, `wrong_part`, `no_slot`, `cannot_modify`, `worn`, `no_heat`, `missing` (with a list), `no_water`, `kit_tier`, `drawer_other`, `backpack_worn`, `not_yours`, `too_far`, `no_session`. Each has a warm line in `strings/en.ts`.

## 8. Host (`packages/host`)

- **Minigame and fishing sessions** live in host memory, one per player, and end on result, skip, timeout or leaving. The round trip is the average of the last 10 pings.
- **Foundry forming** is checked after block changes near a controller, at most once a tick per Foundry.
- **The 6:00 pass** (sprinklers, payout, dip reset) runs inside the morning rule, after the dry-out and before growth, and once per morning in catch-up.
- **Kitchens and greenhouses** are cached per zone and dropped when a block or tile entity in their area changes.
- **Build mode:** the host keeps each player's last `reachTrailTicks` positions. The undo list is on the sim's player (D-091).
- **Saving:** save version 4. The migration from 3 turns tools into their modular equal and fills the new character fields with defaults (D-073 allows a plain reset where that is simpler).
- **Load script:** the bots also eat, cook, fish and ship, on an island with a formed Foundry, 2 furnaces, a kitchen of 6 pieces, 4 sprinklers and a crate.

## 9. Server and database

- No new tables. Wallet, journal and cookbook ride in the character's saved state.
- **Sign-in in the shells:** Google sign-in in the Capacitor and Tauri builds returns through a deep link (`azalea://auth`). The owner adds that redirect URL in the Supabase project. Guest play needs nothing more.
- A shell build with an old protocol is told to update from its test build link, not to refresh.

## 10. Art checklist

All through Dotquill and the `azalea-pixel-art` skill, on the locked palette (D-040), drawn in the PR that adds the content.

- **Blocks:** foundry brick and its shapes, 4 metal blocks, 3 ore blocks, counter, mushroom log (one log, 4 mushroom overlays), 3 fruit trees' logs and leaves (leaves with holes, D-068), 3 fruit overlays.
- **Tile entities:** furnace (lit, unlit), Foundry controller, drain, faucet (pouring frames), casting table and basin (with a molten fill), tool bench, anvil, quern, pot, skillet, oven, mixing bowl, pantry, sink, 2 sprinklers, shipping crate, pottery wheel and loom (2 frames each), copper and iron chests, drawer (the client draws the held item's icon on its front).
- **Items:** 3 ore pieces, 3 chunks, 4 ingots, 4 nuggets, 4 molten buckets, 12 cast shapes and 12 patterns, 3 modifier items, 2 kits, backpack, 7 crops (seeds, stages, produce), 3 fruits and saplings, 4 mushrooms and spores, 2 fertilizers, flour, sugar, water cup, bait, 15 fish, 30 dishes, linen, rug, clay pot, plate, bowl.
- **Parts and tools:** **one sprite per part shape in a neutral ramp, and each material is a ramp swap** (`variants`), so 10 part shapes cover every material. `art:build` composes each tool's icon and held sprite from its part sprites (handle, then binding, then head), so tools are never drawn per combination.
- **Overlays:** quality stars (a corner badge from 3 tiny sprites), mutation looks as ramp swaps, a sparkle for Golden and Rainbow (engine particles).
- **UI:** hearts (full, half, empty), the Pels coin, minigame bars and markers, the fishing bar, bobber and bite mark, the build mode toolbar (single, line, rectangle, undo, rotate, pick, grid), the cookbook frame.
- **Effects:** molten metal glow (a light source, D-063), furnace and Foundry fire, steam from the pot, splash and ripples for fishing, a sprinkler spray. All engine particles (D-064).

## 11. Client

### 11.1 Screens and HUD

- **HUD:** hearts under the clock, active meal and drink buffs with time left, Pels beside the bag button.
- **Tool Bench:** three part slots and a modifier slot, the tool's stats and traits shown before building, level and XP when a tool is put in.
- **Anvil:** forge, rework and repair tabs, and the hammer minigame.
- **Foundry:** the tank as stacked colored bands with their mb, magma left, and the 4 melting slots with progress. On the controller and the drain.
- **Cooking:** five slots, a Cook button, and what the mix will make: the dish's name once discovered, "Something new..." for an undiscovered named recipe, or the plain dish's name. In a kitchen, a second tab lists discovered recipes and what is missing.
- **Bag:** gains the cookbook (26 cards and 4 plain), the food journal (with the count to the next variety heart), and the catch log.
- **Crate:** its contents and tomorrow's estimate, with the dip shown as "prices are a little lower today".
- **Fishing:** the cast arc, bobber, a "!" on the bite, the reel bar. Haptics on bite and hit where the device has them.
- **Settings:** controls (remapping), easy minigames, haptics, one-handed touch layout.

### 11.2 Build mode

A HUD toggle (touch), `B` on the keyboard and a gamepad button. In build mode: a grid over the current layer, a ghost of the held block where it would go, the layer number by the cursor, and a toolbar: single, line, rectangle, undo, rotate, pick (selects that block in the hotbar if the player holds it, otherwise opens its recipe). On touch, a drag shows a line or rectangle preview and a confirm tick. Breaking is off in build mode, so a slip can only place, and undo takes it back.

### 11.3 Platforms

- **Capacitor (Android, iOS)** in `apps/mobile` and **Tauri** in `apps/desktop`, both wrapping the built client: safe areas, keep-awake while in a world, the Android back button closes the top screen.
- CI builds an Android debug APK and Windows, macOS and Linux desktop bundles as artifacts on `main`. iOS waits for the owner's Apple developer account.

## 12. Input on the three platforms

| Action | Keyboard and mouse | Touch | Gamepad |
|---|---|---|---|
| Eat | use with the dish in hand | tap the hotbar item again | the use button |
| Cast and reel | primary | the action button | the primary button |
| Minigame input | space or left click | tap anywhere on the bar | the primary button |
| Build mode | `B` | the HUD button | hold View or Select (a tap opens the Almanac, D-091) |
| Undo a placement | `Ctrl+Z` | the toolbar button | left shoulder in build mode |
| Rotate | `R` | the toolbar button | right shoulder in build mode |
| Pick block | middle click | the toolbar button | right stick press in build mode |

Remapping covers every keyboard and gamepad action and is saved with the character (D-092): Escape and Start always open the menu, and the mouse, the digits and the sticks stay as they are. Every new screen works with focus movement on a gamepad and has 44 pixel targets on touch. Nothing is hover only.

## 13. Acceptance tests

Numbered after v0.2's 89. S: sim unit test. H: host integration test over the in-memory transport. C: content validation. P: Playwright.

**Stage A, Forge**

90. S: a new character has 5 full hearts, and tools and work cost nothing (D-087).
91. S: eating heals up to full hearts, replaces the meal buff (or drink buff), and adds a new dish to the journal once.
92. S: the 10th and 25th distinct dish raise max hearts once each.
93. S: the furnace burns fuel only when a recipe starts with no heat left, and smelts a chunk to an ingot in 10 s.
94. H: Smithing XP for a furnace's ingot goes to whoever takes it out (D-061).
95. S: the Foundry forms in all four rotations, unforms when a cell is broken, keeps its tank, and forms again when the cell is put back.
96. S: melting needs magma, burns 100 mb a minute only while melting, and pauses on a full tank.
97. S: copper and tin in the tank become bronze 3 : 1, as far as both last.
98. S: a faucet pours the oldest fluid, at most what the cast takes, and the item is ready after its cooling time.
99. H: breaking a controller with metal in its tank asks first, then puts the metal in the lost and found as buckets.
100. S: a tool's power, speed and durability follow 6.3 for every v0.3 material and quality, and each distinct material adds its trait once.
101. S: tool XP and levels, a modifier slot at 2, 4, 6, 8 and 10, and a modifier that cannot apply is refused and kept.
102. S: a worn tool does nothing, keeps its level and modifiers, and is repaired 25 percent per item at the anvil.
103. S: a sickle cuts a 3x3 of ripe crops and grass in one use. A can holds 40 uses and refills from water.
104. S: two stacks merge only when their instance data is equal.
105. H: a version 3 save loads as version 4 with modular tools and default vitals.

**Stage B, Fields**

106. S: an out of season crop rests: no growth, no death, and it goes on from the same stage when its season comes.
107. S: catch-up gives no growth for resting days.
108. S: a room roofed with glass is a greenhouse: its crops grow in every season, and rain does not water them.
109. S: sprinklers water their tiles at 6:00, once a morning in catch-up.
110. S: speed feed shortens growth and is used up at harvest. Rich loam lasts until the season changes.
111. S: harvest stars and mutations come from the seeded RNG and repeat on replay. A whole harvest shares them.
112. S: each mutation's chance follows 5.4, with luck added.
113. S: a fruit tree fruits in season every 3 days, up to 3 fruit, and picking needs no tool.
114. S: a mushroom log grows only when covered, up to 4.
115. C: every crop has a season, and every season has a crop to plant (winter: sugar beet, and anything in a greenhouse).

**Stage C, Kitchen**

116. S: each of the 26 named recipes is matched by its needs, the one with the most needs wins, and extras add half their healing.
117. S: a mix with no named recipe gives the station's plain dish, named after its two strongest ingredients.
118. S: dish stars, healing and buff time follow 6.7 for 0 to 3 star ingredients at Cooking levels 1 and 10.
119. S: the pot, skillet and oven refuse without heat. The bowl needs none.
120. S: kitchen pieces that touch form one kitchen, and breaking one splits it.
121. H: `kitchenCook` takes the lowest-star ingredients from the kitchen's containers, or refuses with the missing list.
122. H: cooking a named recipe for the first time adds it to that character's cookbook and sends the dish event.
123. C: every named recipe can be cooked from ingredients reachable in v0.3.

**Stage D, Waters and Pels**

124. S: a cast onto water fishes the pond table, over the void the cloud table, and anything else is refused.
125. S: the fish drawn fits place, season, weather and hour. Bait halves the wait and is used up only on a catch.
126. H: the hook and every reel tap are judged by arrival tick, within the window plus half the round trip. A client tick that lies changes nothing.
127. S: three hits land the fish, three misses let it go, and nothing is lost either way.
128. S: the crate pays each stack to whoever put it in, at 6:00, with stars, mutation and the dip. The dip resets each morning.
129. H: an offline player is paid and sees it in the away summary. Catch-up pays once per morning passed.
130. S: villager trades take Pels and refuse when there are too few. The daily limit holds.
131. C: every fish can be caught in some place, season and hour.

**Stage E, Crafts and storage**

132. H: the hammer, wheel and loom give quality `max(1, good)`. Skip gives 1, a timeout skips, and easy mode doubles the windows.
133. S: an upgrade kit turns a chest into the next tier with every stack in its slot. A wrong kit is refused.
134. S: a drawer takes only its item, up to 32 stacks, and forgets the item when empty.
135. S: the backpack adds 9 slots once and cannot be used twice.
136. C: the Hearth tab has no cycle, every quest is reachable, and no quest needs an item that only comes after it.

**Platforms and build mode**

137. H: `buildLine` places a line and a rectangle, checks each cell as a normal place, places as many as held, and reports what it skipped.
138. H: undo breaks only the player's own last placements, and only while the cell holds what they placed.
139. H: `setBindings` rejects an unknown action and more than 64 entries.
140. P: build mode places a line of 5 planks by drag on a 360x640 touch viewport, and undo takes back the last one.
141. P: a guest on a phone viewport, touch only, sieves, smelts and builds a copper pickaxe.
142. P: on gamepad only, a player fills a pot, cooks, eats and sees the buff.
143. C: every v0.3 item is reachable from the starter island. Every string and sprite exists.

## 14. Performance checks

- The load script (D-051) with the v0.3 island of section 8, 8 bots and 10 game minutes: worst tick under 10 ms, network under 20 KB/s a client.
- The 6:00 pass with 4 full crates, 30 sprinklers and 200 crops stays under 5 ms.
- A kitchen of 40 pieces and a 12x12 greenhouse are each found in under 1 ms, and cached.
- The Android test build holds 60 fps on a mid-range phone on the load island at 360x640. The client stays under 60 draw calls at 1920x1080.
- The Foundry, furnaces and cooking use the event queue only.

## 15. Build order

One PR each, in this order. Each stage ends with a deploy that is fun on its own. Art is drawn in the PR that adds its content. The platform track (P) can run beside any stage: it touches the shells, input and build mode, not the rules.

| # | Stage | PR | Contains | Passes |
|---|---|---|---|---|
| 1 | A Forge | Content and schemas | Item instance data, materials, parts, patterns, vitals stats, ore, ingots, furnace, the Ore and Fire chapter, sprites | 143 for stage A |
| 2 | | Sim and host: vitals and smelting | Energy, eating, tired, furnace, save version 4, migration, protocol 11 | 90, 91, 93, 94, 104, 105 |
| 3 | | Sim and host: tools | Modular tools, Tool Bench, anvil repair, levels, modifiers, sickle, can | 100 to 103 |
| 4 | | Sim and host: the Foundry | Patterns and forming, melting, alloying, casting, the Foundry chapter | 95 to 99 |
| 5 | | Client | HUD vitals, Tool Bench, anvil, Foundry and furnace screens | 141 |
| 6 | B Fields | Content | Seasons on crops, 7 crops, fruit trees, mushrooms, fertilizers, sprinklers, mutations, the Fields chapter, sprites | 115 |
| 7 | | Sim and host | Resting crops, greenhouses, sprinklers, quality, mutations, fruit, mushrooms | 106 to 114 |
| 8 | | Client | Stars and mutation looks, season lines, sprinkler spray | |
| 9 | C Kitchen | Content | Food properties, quern, 4 stations, kitchen pieces, 26 recipes and 4 plain, the Kitchen chapter, sprites | 123 |
| 10 | | Sim and host | Cooking, matching, stars, discovery, kitchens, variety hearts | 92, 116 to 122 |
| 11 | | Client | Cooking screen, cookbook, journal, kitchen tab, buffs on the HUD | 142 |
| 12 | D Waters and Pels | Content | Rod, bait, 15 fish, prices, Pels trades, crate, the Waters and Coin chapter, sprites | 131 |
| 13 | | Sim and host | Fishing, the minigame session engine, payout, dip, wallet | 124 to 130 |
| 14 | | Client | Fishing, crate screen, wallet, catch log | |
| 15 | E Crafts and storage | Content | Wheel, loom, linen, rugs, pottery, kits, drawers, backpack, sprites | 136 |
| 16 | | Sim, host and client | Hammer, wheel and loom on the session engine, chest upgrades, drawers, backpack | 132 to 135 |
| P1 | Platforms | Shells | Capacitor and Tauri shells, deep link sign-in, CI artifacts | |
| P2 | | Build mode | Toolbar, grid, ghost, line and rectangle, undo, rotate, pick | 137, 138, 140 |
| P3 | | Input | Remapping, one-handed touch, haptics | 139 |
| 17 | Wrap-up | | v0.3 load island, the solo run test extended to iron and 15 dishes, balance pass, changelog | section 14 |

Notes from building:
- **PR 1 (Stage A content and schemas).**
  - **Material tiers follow the code, not the table in 5.2.** A tier is the `minTier` a block asks of a tool, so wood is 1, stone and flint 2, copper 3 and iron 4. A head's speed stands where the table says power (wood 2, stone 3).
  - **The furnace burns one fuel item per recipe,** in its second input slot, as the kiln does. It is an auto processor (D-056) with two inputs and one output, so it needs no new fuel rule.
  - **A quest can open with a flag** (`opensWith`). The Hearth tab opens with `bloom.1`, and a quest on it may only need quests on its own tab, so the Ore and Fire chapter has no needs across tabs. The Almanac shows a tab only once one of its quests has opened.
  - **Parts come in wood, stone, flint and copper for now.** Bronze and iron materials arrive with the Foundry (PR 4). Every head is one sprite per shape, and its materials are ramp swaps named `<sprite>@<material>`.
  - **The last Ore and Fire quest asks for a copper pickaxe head** until the Tool Bench makes whole tools in PR 3.
  - **Ore is gated on the roll, not the recipe.** The sieve's ore rolls carry `requires: bloom.1`, so sieving keeps working the same before the first Blooming.
- **PR 2 (vitals and smelting).**
  - **Eating goes through the `use` verb** (`interact use` with a slot) that already opens satchels, not a new `eat` verb. Food is anything with a `food` definition or a dish on its stack.
  - **Tired is worked out from energy,** not held for a time: a character at 0 energy has `modifier.tired` among their modifiers for every rule, and the synced `tired` flag shows it. It needs no timer and cannot be left behind.
  - **Raw food on a full bar is refused** (`not_hungry`), so nothing is eaten for nothing. A dish can always be eaten, for its buffs.
  - **The v0.2 crops are food now:** turnip and carrot 8 energy, potato 10, bean 6, all `veg`. Eating works before the kitchen arrives.
  - **Rest gives energy at any hour,** a little each tick while lying in a bed. Past 20:00 the night skip fills the bar anyway.
  - **`workSpeed` slows breaking, crafting and work at a station by hand** (the sieve). Walking, eating and machines are never slowed.
  - **Energy is sent in whole points, rounded up,** and `vitalsDelta` goes out only when a number the player would see changes. So 0 means tired, and a rest sends one message a point, not one a tick.
  - **Save version 4 holds every v0.3 field at once:** `sold` on the world and the eight new character fields, so the later stages need no migration of their own. Tools turn modular in PR 3.
  - **A worn or charged stack never merges,** even with an equal one, since it is one of a kind.
- **PR 3 (modular tools).**
  - **The Tool Bench works from the bag.** `toolBuild` names a head, a handle and a binding in the bag, and `toolModify` a tool and a modifier item in the bag, so nothing is ever left lying in the bench. The bench only has to be in reach.
  - **Repair works at the workbench and the anvil,** with the head's material. Each item gives back a quarter of the tool's durability, and only as many are taken as it needs.
  - **Every use of a tool rolls the wear chance,** even when no trait spares it. A rugged tool then changes only whether a use wears it, never the luck of what comes next.
  - **Wood and stone tools are modular tools with fixed parts,** and their numbers come from the materials: a stone tool lasts 225 uses, not 250. A tool made before this reads as a fresh tool with the wear it had.
  - **A worn tool still works, slowly,** at bare-hand speed with no traits, and a worn hoe, sickle or can refuses (`worn`). Nothing breaks.
  - **The sickle cuts on the layer it aims at,** 3x3 around the target: tall grass and other plants tagged `cut`, and ripe crops, all into the bag.
  - **The copper can fills from water blocks only** for now, for free. Filling from a tank and the iron can body that waters three in a row come later.
  - **Silken works on grass only so far** (`block.grass` drops `item.grass`). Other blocks get a `silken` drop when they need one.
  - **The last Ore and Fire quest asks for a copper pickaxe** now that the bench makes whole tools.
  - **Flint and copper tools are ramp swaps of the stone tool sprites,** and the wood hammer and sickle of theirs, so a new material needs no new tool art.
  - **Protocol 12.**
- **PR 4 (the Foundry).**
  - **A pattern is checked when a step settles.** Every block or tile entity that comes or goes is noted, and a controller within 2 cells looks at its pattern again in all four turns. Each forming counts `formed:<pattern>`, so forming it again counts again.
  - **The Foundry keeps its own state beside a processor's input slots:** whether it stands, its turn, its metals oldest first, its magma and what is melting. Coming apart pauses melting where it stood and keeps everything.
  - **One thing from each input slot melts at a time,** for 20 s, and each batch burns a third of a minute's magma (33.333 mb). Only things with `melts` go in. A full tank waits.
  - **The faucet opens with the `toggle` verb,** as a door does. There is no `faucet` verb.
  - **A faucet pours onto a casting machine beside it,** on its layer or one below, outside the ring. It pours the oldest metal the cast can use, exactly what one cast takes. A casting machine that empties asks its open faucets again.
  - **Casting tables and basins are auto machines with a tank.** A table keeps its cast (`consumed: false`), a basin takes no item at all. A cast recipe still needs the first petal.
  - **Breaking a controller that holds anything asks first** (`confirm_break`), and `breakStart` says yes with `confirm`. Everything goes to the lost and found: metal as buckets of 250 mb, what is too little for a charge as nuggets rounded up, magma as buckets rounded up, and the items waiting or melting. What does not fit drops where it stood.
  - **The Foundry's view rides on the machine view** (a `foundry` field), not a message of its own.
  - **Left out for now:** ore outcrop blocks, an anvil reward in the Foundry chapter, bronze and iron can bodies, and melting a whole tool back down.
  - **Bronze is the golden wood and glow tones, iron the dark steel of the metal ramp,** as ramp swaps of every copper drawing. Metal blocks have their own faces, since edges are made from base sprites.
  - **Protocol 13.**
- **PR 5 (client).**
  - **The HUD shows hearts and the energy bar under the clock,** half a heart for each hit point short, and the tired mark while energy is at 0. Active buffs and Pels come with the stages that add them (Kitchen, and Waters and Pels).
  - **The Tool Bench screen lists the bag's heads, handles and bindings** as rows of choices, picks the first of each, and shows what they make (tier, speed, uses, quality, traits) before the Build button. Below, a tool from the bag shows its level, XP to the next level, modifier slots and modifiers, with the bag's modifier items to add. Its own part recipes follow.
  - **The anvil has Forge and Mend tabs.** Reworking a cast head and the hammer minigame wait for the session engine in stage D.
  - **The Foundry screen draws its tank as one bar of stacked bands,** each metal in the color of its `gauge`, a new optional field on a fluid (a step of a palette ramp). **The drain opens its Foundry's screen** (`open` on a drain opens the formed controller it belongs to, `not_formed` otherwise). The furnace uses the common machine screen.
  - **The craft list shows recipes whose condition holds** for the world's flags and the character's skills. Until now it hid every recipe with a `requires`, so nothing that waits for the first petal could be made from a list.
  - **A new screen ignores the pointer for 250 ms.** A tap on a station opens its screen while the finger is still down, and the click of the same tap pressed a button under it.
  - **An item drawn with another sprite** (a part in its material, the copper mesh) now shows in every slot: the UI asks for an item's own sprite when its id is not a frame.
  - **Test 141 runs in a "Kit: Smith" world** that the local test server wakes after the first Blooming, with the stations, a chunk of ore, two ingots, a handle and a binding. `finishQuests` on the host can set world flags for such a prepared island.
- **PR 6 (Fields content).**
  - **A "day" in the crop table of 5.4 is a growth day of 120 seconds** (`balance.farming.growthDaySec`), the turnip's scale: 4 of them make a turnip, as in v0.2. A pumpkin takes 9 (18 minutes), and tomato, pepper and strawberry regrow in 3, 3 and 4 (D-081). Fruit and mushrooms count calendar days, since they wait out seasons.
  - **The six flowers take their type and rarity from chapter 07's twelve types** (daisy and buttercup solar, clover grove, poppy blaze, marigold fairy, bluebell tide), not the names in 5.4 (D-081).
  - **Seasons on the v0.2 crops:** turnip and potato spring and autumn, carrot spring to autumn, bean summer, flax spring and summer. Winter has the sugar beet, and anything in a greenhouse (test 115).
  - **Fruit trees grow 3 fruitwood logs and a crown of their own leaves** in 12 growth days. Leaves ripen into fruited leaves only in the tree's season (apple autumn, pear summer, cherry spring), every 2 to 4 calendar days, and give 3 fruit back to the leaves. A fruitwood log drops a heartwood log. Fruit leaves decay like heartwood leaves when no log is near. **A pod drops a fruit sapling at weight 1 each** after the first Blooming (three outcomes, so 3 in all), and the Fields chapter gives a cherry and a pear sapling.
  - **A spore turns a heartwood log in the world into a mushroom log** (a new `convert` item use). The log is a generator with a 1-slot container: one mushroom every 2 calendar days, at most 4, and only with a block within 3 layers above (new optional `max` and `covered` fields). Breaking it gives the log and the spore back.
  - **Speed feed** (2 bone meal and a flower) and **rich loam** (dirt, 2 bone meal and a tin nugget) are `enrich` uses. **Sprinklers** are a `sprinkler` component, `sides` for copper and `square` for iron. The rules for all of them, the stars and the mutation rolls arrive in PR 7.
  - **Mutations are their own content family** (`mutations`), each with a chance, its conditions (weather, seasons, hours, heat nearby), boosts, a count multiplier, a price multiplier and the name of its look. The looks are ramp swaps drawn with the client in PR 8.
  - **Sieve additions (5.13):** spring seeds through flint on dirt, spring and autumn seeds through copper on dirt, summer seeds through copper on sand, every spore through copper on dust. The iron mesh column waits for the iron mesh.
  - **The three season harvests stand alone** in the Fields chapter, so a world can start it in any season. Three stars follows spring, the mutation follows three stars, the sprinkler follows the first ingot, the fruit tree follows the sprinkler.
  - **Art:** 21 crop stages, 10 produce and fruit, 6 leaf blocks, the fruitwood log, the mushroom log, the sprinkler and the fertilizers are drawn in Dotquill. Seeds are ramp swaps of the turnip pouch, fruit saplings of the sapling, chanterelle, glowcap and puffball of the button cap (and their spores and logs), and the iron sprinkler of the copper one.

- **PR 7 (Fields rules).**
  - **A crop out of season rests on the morning its season ends**: its timer stops and the ticks its stage still needs are kept on it (`rest`). On the morning a season it likes begins it goes on from there. A growth event that comes due out of season rests the crop too, and a seed planted out of season is planted resting. Saplings grow in any season; a fruit tree's season is when it fruits.
  - **The morning pass of the fields** runs inside the 6:00 morning, after the weather is rolled: sprinklers wet their farmland and water a thirsty crop, crops rest or wake, loam from another season lapses, and fruit leaves start or stop ripening. There is no separate morning dry-out to join: farmland dries when a crop grows a stage on it.
  - **A sprinkler counts as water at every growth step**, not only at 6:00. A growth day is 120 seconds, so a calendar day holds ten stages, and watering once a morning would leave a sprinkled crop thirsty most of the day, against "a sprinkled tile is never thirsty" (D-082).
  - **Speed feed and rich loam are kept on the crop**, not the tile (D-082). Speed feed also shortens the stage under way. Rich loam needs a crop to land on, and lasts through regrowth until the season changes. Both are the new `enrich` verb, aimed at the crop or the farmland under it. A spore on a heartwood log is the new `convert` verb. Ripe fruit is picked with `harvest`, as ripe leaves already were, so no `pick` verb was needed.
  - **"Watered every day" means the crop never went thirsty** (`parched` is set the first time it does). A crop that only ever drank from rain, a can or a sprinkler counts.
  - **Greenhouses** use the home room fill from a crop's cell, and are cached by the zone's grid and tile entities, so any block or tile entity change drops the cache (3.3). Glass has a `glass` tag. A crop under open sky skips the fill.
  - **Stars and mutation**: one roll for stars from the odds of 5.11, then one draw for at most one mutation, walking the mutations in their order with each chance as a slice. Luck is a new stat in percent points, which nothing gives yet. Turnip, carrot, bean and the flowers gain `hasQuality`. **The potato does not**, since it is its own seed. Fruit rolls stars on the plain odds with the picker's Farming, and no mutation. A harvest that has 0 stars and no mutation carries no `inst`, so it stacks with older produce.
  - **Mushroom logs** grow on a 2 calendar day timer and hold at most 4. With no block within 3 layers above, a timer comes and goes with nothing grown.
  - **Protocol 14**: the `enrich` and `convert` verbs, the `mutation` event, and the new growable fields. No save version change: the new fields are optional.
- **PR 8 (Fields client).**
  - **Mutation looks are made by art:build from look sets** (D-083). `packages/art/pixel/looks.json` holds the `mutation` set: per look, a list of tones from dark to light and the ramps it keeps (the green stems). A sprite asks for a set with `looks` in `sprites.meta.json`, and art:build writes one ramp-swap variant per look. The darkest tone a sprite uses of a ramp is its outline and always takes the look's darkest tone, so `art:lint` passes on every look. Giant is a look with no tones: the same picture, drawn one size up. 23 quality sprites times 8 looks are 184 sprites with no art of their own.
  - **A sprite that is already a variant takes its look as `<variant>_<look>`** (`item.button_cap@chanterelle_wet`), since a variant of a variant cannot be named. `mutationLook(sprite, variant)` in content names it, and `content:validate --strict-art` now checks every quality item has every mutation's look.
  - **Stars are a badge** in the bottom left of a slot, bronze, silver and gold (`ui.quality.1` to `3`), opposite the count. Golden and Rainbow twinkle with the glint sprite, hard on and off (no fade, D-048), and stand still for anyone who asked for less motion. A stack's name reads with its mutation ("Dewy Turnip"), and a slot's label adds its stars.
  - **The season lines are a note above the prompt**, on its own row so it fits at 360 wide: a resting crop says "Resting until Autumn" whatever is in hand, and a seed that would rest says so before it is planted, only where it could be planted. The plant prompt names the seasons. The client has no greenhouse check: the host's `rest` field is what says a crop rests, so a crop under glass never claims to.
  - **Speed feed and loam use the bone meal prompt** ("Sprinkle speed feed") and show the `not_empty` refusal as the host would. Spores say "Seed the log with button cap spores".
  - **The sprinkler spray** is engine particles (D-064): a drop (`fx.spray_drop`) arcs from the head to the middle of each tile it waters and lands as a rain splash. Every sprinkler in view sprays at 6:00, and once every 9 seconds at a moment of its own, so a field reads as watered. It is drawing only.
  - **A mutation shows a toast** ("What luck: Dewy Turnip!"). A "Kit: Fields" dev world hands out the things to try all of this.

- **PR 9 (Kitchen content).**
  - **22 named recipes, not 26.** The four fish dishes (fish chowder, pan-fried fish, fish cakes, baked fish) wait for the fish in PR 12, so acceptance test 123 holds now: every named recipe can be cooked from what the island gives. They join `cookRecipes` with their fish.
  - **The skillet is 2 copper ingots and a twig, not iron** (5.5). 5.12 puts the done line (15 dishes discovered) before the Foundry, but with an iron skillet and oven the pot and bowl alone make 12. With a copper skillet 16 can be had before the Foundry, and a content test keeps it so. The oven stays iron.
  - **Cooking stations are their own component**, `{ kind: "cooking", station, slots, sec, plain, needsHeat? }`, not a processor: they are worked by a `cook` intent, try their named recipes and fall back on the plain dish they name. A named recipe is a `CookRecipeDef` in its own family (`cook.<dish>`). A need is an item, a food group or a tag: berry juice asks for two of the tag `berry`, which the strawberry and the cherry carry.
  - **A dish's energy is what filled its needs times `energyMul` (1.5)**, a starting value in `balance.cooking`, beside the 3 game hour buff (180 s). Every buff is a modifier named after its dish (`modifier.dish.<dish>`), and the five flavor buffs of the plain dishes are `modifier.flavor.<flavor>`. The `fishingBite` and `fishingSize` stats exist for the fish dishes to come.
  - **Items carry `dish: { drink? }`**, and eating a drink fills the drink slot (one line in `eat`). Every ingredient has `food`: the seven new crops, the fruit, the mushrooms, the six flowers, flour, sugar and the cup of water (group `water`, no flavor, no energy).
  - **The counter is a tile entity**, not a block, since a block cannot hold items. The kitchen pieces carry the tag `kitchen`, so the next PR finds a kitchen by it. The sink is a station whose one recipe makes a cup of water from nothing, and the quern works like the workbench.
  - **The Kitchen chapter's counters:** `cooked`, `eaten` and `discovered` count dishes (discovered is the world's union of cookbooks), and `kitchen` holds the most pieces a kitchen has had. The chapter rewards a mixing bowl, a pantry and two fine satchels. The recipe card hint in 5.9 waits for the cookbook (PR 11). The Cooking skill comes with its XP in PR 10.
  - **Art:** the eight pieces are drawn once each and the item icons reuse them. The 26 dishes are seven shapes (soup bowl, teacup, glass, plate, loaf, pie, salad bowl) and ramp swaps of their food. Flour and sugar are one sack, and the cup of water is the glass in water colors.

- **PR 10 (Kitchen rules).**
  - **One of each stack goes into a dish**, and the dish counts when it starts (D-084): the cookbook, the `dish` event, the Cooking XP and the counters `cooked` and `discovered`. The finished dish lands in the station's own slots, so a cooking station is a 5 slot container with a `cooking` state (the dish and its tick) instead of separate in and out slots. Nothing can be put in while it cooks, and it cannot be broken then.
  - **The cookbook holds dish item ids**, named and plain (`welcome.cookbook` is `ItemId[]` now, not recipe ids). The 4 plain dishes count toward "15 dishes discovered", as 5.12 counts them. A plain dish keeps the two items it is named after in `dish.from`, and the client builds its name.
  - **Generic recipes come last at their station.** With ties going to content order, garden stew (any three vegetables) took every tomato soup and bean chili. The stew and the garden salad are now last, and a test checks that each of the 22 recipes is made from its own needs.
  - **Heat for a station** is a lit campfire or a burning furnace below it or beside it on its layer, or beside or below any piece of its kitchen. The refusal is the existing `needs_heat`, not a new `no_heat`. Kitchen pieces join a layer up or down at most.
  - **Kitchens are found when needed, not cached.** A flood over at most a few dozen pieces costs microseconds, and a cache would need clearing on every change around it. `recordKitchens` keeps the `kitchen` counter at the most pieces a kitchen has had, from the cells that changed in each step.
  - **`kitchenCook` takes from pantries and counters only**, one item per need, needs naming an item first, the fewest stars first. A recipe the cook has not discovered is `locked`. The `missing` refusal carries the list in `reject.missing`, and opening a station of a kitchen of 2 or more pieces sends `kitchen` with each known recipe of that station and what it lacks.
  - **The Cooking skill** (`skill.cooking`): 5 XP a dish, 2 an ingredient, 25 for a named recipe found, and its passive is the new `dishEnergy` stat (+2 percent a level above the first). Eating a dish counts `eaten`. Protocol 15.

- **PR 11 (Kitchen client).**
  - **Protocol 16 adds the `journal` event** (`{ dish }`), sent to the eater when a dish first enters the food journal, so the bag can count toward the next variety heart without a new welcome. A `kitchenCook` also sends `kitchen` again, so the list of what is missing stays true after the larders give up their ingredients.
  - **What the mix will make is worked out on the client with the host's own rules**: `ingredientOf`, `bestRecipe` and `namesOf` are exported from `sim`, so the preview and the host can never disagree. A finished dish waiting in the slots shows "Your dish is ready" instead of a preview, since the host will not cook with it there (PR 10).
  - **The cooking bar runs from the station's time**, the way the machine screen does, not from when the client heard of the dish: a late snapshot would otherwise start it almost full.
  - **An undiscovered card is the dish's own sprite as a silhouette** (a CSS filter to solid shade), with "???" and its station. No new art. The cookbook's total is counted from content (22 named and 4 plain now), so it reaches 30 when the fish dishes arrive in PR 12.
  - **Buffs on the HUD** sit under hearts and energy: the dish's sprite and the game hours left. A plain dish's flavor buff shows the station's plain dish.
  - **A cooking station opens with the use button**, with food in hand or not, like a chest. Eating stays in the bag (stage A).
  - The `Kit: Kitchen` dev world hands out a pot, a campfire, a counter, a pantry and ingredients.

- **PR 12 (Waters and Pels content).**
  - **Pels trades move to PR 13, with the wallet.** Turning the villagers' barter into Pels now would leave their shops unusable until something pays Pels, and nothing does before the crate's payout. Prices, the crate and the chapter that asks for 500 Pels earned are written in now.
  - **Prices come from rules in `defs/prices.ts`**, with every number in `balance.economy.prices`: a crop by the growth days of its first harvest (6 Pels a day, 15 to 60), a flower by rarity, a fruit and a mushroom by group, a fish by rarity (20, 60, 120, 300), a named dish by what its needs are worth times 1.6, a plain dish at 50, and a short table for flour, sugar, ingots, clay, glass and the like. Tools, blocks and stations have no price, so the crate will not take them. A new crop or dish is priced the day it is added.
  - **The rod is a modular tool** (D-076), kind `rod`, tagged `fishing_rod`. Its head is a **hook**, made like the sickle blade: wood, stone and flint at the Tool Bench, metals forged at the anvil or cast. The hook is the twelfth cast shape. Casting with it (`use`) arrives with fishing in PR 13, and so does the Fishing skill (as Cooking did in PR 10).
  - **Fish are definitions of their own** (`FishDef`: places `pond` and `cloud`, seasons, an optional weather and hours, rarity, difficulty). The validator checks that each one's weather comes in one of its seasons, that its hours meet the day a player sees (6:00 to 2:00, D-053), and that every item in the fish group has a fish to catch it (acceptance test 131). Reachability counts a fish as caught once a rod is held, from the clouds always and from a pond where water stands.
  - **Four fish dishes** join the 22: fish chowder (pot), pan-fried fish and fish cakes (skillet) and baked fish (oven), with bite and size buffs on the stats the fishing rules will read (`fishingBite`, `fishingSize`). 26 named and 4 plain dishes make the cookbook's 30.
  - **The shipping crate is a 27-slot container with `sells: true`.** Selling, the 6:00 payout and the dip are rules in PR 13.
  - **The Waters and Coin chapter has five quests**: a rod, five kinds of fish (`fish_found`), a catch from the clouds (`fished_at:cloud`), a crate standing and 500 Pels earned (`earned`). New counters: `fished`, `fish_found`, `fished_at`, `earned`. The drawer in 5.9's reward list is a fine satchel until drawers exist (PR 15).
  - **Art:** 3 fish shapes (round, long, ray) with 12 ramp swaps and the mutation looks, the hook part and cast, the stone rod (other materials are ramp swaps), bait and the shipping crate. The fish dishes are ramp swaps of the soup bowl and the plate. The rod's line is a sky tone so the iron swap keeps its outline.

- **PR 13 (Waters and Pels rules).**
  - **A line lives on the sim's player, not in host memory** (D-085). `Player.fishing` holds the cast cell, the place, what is on the line, the bait, the bite and hook ticks and the reel's zone, hits and misses. It is never saved: a line ends when its angler leaves. Bites, the hook window and the reel timeout are sim rules on the tick, so the offline worker runs them too (D-017). The craft minigames of PR 15 use the same judge.
  - **Judged on the arrival tick, with the slack from the client's round trip.** The client sends `rttMs` on its pings, the host keeps the last `rttSamples`, and each `fishInput` carries `slackTicks` = half the average, capped at half of `rttAllowanceMs` (`slackTicksOf`). The sim caps it again. `clientTick` is accepted and ignored. The host cannot time a round trip itself without a ping it sends, and the cap means a client that claims more lag gains nothing past the allowance.
  - **A tap is a hit when the marker was in the zone at any tick from `windowMs` plus the slack before it arrived up to its arrival.** The marker crosses the bar and comes back once per `reelSec` for the fish's difficulty, from `zoneFrom` drawn at the hook. A hook while it is still waiting lets the fish go, the same as a late one. Junk (`balance.fishing.junk`) comes straight up on the hook, with no reel.
  - **Stars on a catch use the farming quality odds** with the Fishing level in place of Farming. Size is kept only in the catch log (`catches`, the biggest of each fish), from `sizeCm` by rarity times `fishingSize`. The Fishing skill's passive is `fishingSize`, 2 percent a level.
  - **Easy mode waits for the client** (PR 14). It needs a setting message, and nothing else reads it yet.
  - **Away pay is held in the save and given at the next join** (`unpaid`, save version 5), with a `payout` event (`away: true`) right after the welcome, in place of a line in the away summary. The summary is about banked time, and a payout can come from a night someone else slept through. Banked time never passes 6:00 (D-007), so only a night skip pays while someone is away, once for the one morning it brings.
  - **Shipping:** the `ship` verb puts the stack in hand into a crate, and a quick deposit at a crate ships. Moving into an open crate takes only things with a price, a stack stays its owner's, only its owner takes it out, and stacks are not moved inside a crate. New refusals: `no_rod`, `no_pels` and `cannot_sell`, beside 7.4's `no_water`, `no_session` and `not_yours`.
  - **Villagers buy too** (5.10): `sellTo` sells from a bag slot to a villager whose `buys` names it, at full price with no dip, up to their `perDay` for the whole world. Fern buys crops and flowers, Bram cobblestone and ore, Pip fish, Wren fruit and wood.
  - **The Pels trades from PR 12 land here.** Every trade is now Pels for one thing (`recipe.pels`), with its daily limit. Fern sells the seeds of every crop in its seasons at 0.8 of what the crop sells for (20 to 60), flower seeds, bone meal and speed feed. Bram sells bricks, clay, glass, seared clay and the Land Seed (1,500). Pip sells satchels and bait, Wren grafted and fruit saplings and the bonsai pot. Reachability counts a trade once the island can earn: a crate stands, or a villager who has arrived buys something held.
  - **Protocol 17:** `cast`, `fishInput` (its own `minigame` rate bucket), `reelCancel`, `sellTo` and `rttMs` on `ping`; `walletDelta`, `fishing` and the `payout` event; `catches` in the welcome; and `line` on each player, the line's state and its bobber's cell packed into one number (`lineCode`), so friends see a line. Three separate fields put the load script just over its 20 KB a second, since it counts a player's whole state each time anything about them changes.
  - **Not yet:** the load script's fishing and shipping bots wait for the definition of done pass, with its cooking ones.

- **PR 14 (Waters client).**
  - **The client pings every 2 seconds** and keeps the average of the last `rttSamples` round trips (`net/pinger.ts`). PR 13's slack needs it, and so does the reel bar: the marker is drawn where the host will find it when a tap sent now arrives, the tick the news was heard plus the time since plus one whole round trip (the news was half a trip old, and the tap takes the other half).
  - **The line's cell comes only with the cast.** Later news (bite, reeling) carries no `at`, so the mirror keeps the cell it was told. Without it the use button on a bite cast again instead of hooking.
  - **While a line is out, the use button works it**, wherever the aim is: reel in an empty line, hook a bite, tap the reel. A rod in hand casts at a water block aimed at, or at the sky where the whole column is open, and says `too_far` past `castRange` before anything is sent.
  - **Bobbers come from `line` on each player**, so friends see each other's lines: on the top of the water in that column, or at the angler's height over the clouds. A "!" shows on a bite. The bobber bobs, still with reduced motion.
  - **The crate screen** marks our own stacks with a coin and guesses tomorrow's pay with the host's own rules, slot by slot with each stack lowering the next of its kind, from a new `crate` message (`mine` per slot and the day's `sold`) sent when a crate opens or changes. The price helpers moved into pure functions in the sim (`stackUnitPrice`, `dipAfter`, `stackPels`) so the screen and the payout cannot disagree. "Prices are a little lower today" shows when anything of the kind has sold today, or a stack of ours would sell after another of its kind.
  - **Selling to a villager** is a Sell button on their talk screen, beside Trade, listing what in the bag they buy with its price. `talk` now carries `buysLeft`, and a sale asks again for the new count, as a trade does.
  - **Easy minigames** is a setting of the device (11.1) in the world menu. It reaches the host as `setEasy` on joining and when it changes, and a line cast with it on has a wider hook window, tap window and zone (`easyMul`, the zone capped at 0.9).
  - **Haptics** use the browser's vibration API, on a bite and on the hook. The Capacitor shells can swap in their own with the platform track.
  - **Dev world "Kit: Waters"** (memory server with dev sign-in) hands out a rod, bait, a shipping crate, turnips with and without stars, potatoes and a full bucket.
  - **Art:** the Pels coin, the bobber and the bite mark.
  - **Protocol 18:** `setEasy`, `crate`, and `buysLeft` on `talk`.
- **PR 15 (Crafts and storage content).**
  - **Crafts are goods, not furniture** (D-088). Linen, six rugs, pots, plates and bowls are items with prices. Placing them as decor waits for the furniture work. A fired bowl makes a mixing bowl at the workbench, beside the 3 plank recipe.
  - **One rug per flower** (`item.rug_<flower>`, 6 linen and 2 of that flower), the six of v0.3, each a ramp swap of one rug sprite.
  - **Pottery is two items each:** the wheel throws `item.unfired_<piece>` from 2 clay, and the kiln fires it with one fuel, as v0.2's clay is fired. Each carries stars. **The kiln keeps the stars** of a one-input firing whose input and output both have quality: a rule in PR 16, with the session engine.
  - **Recipes gain `minigame` and `quality`** (section 4). The validator refuses quality without a minigame and a quality recipe whose output cannot carry stars. The anvil's forge recipes get `minigame: "hammer"` in PR 16, when the stars have somewhere to go on a tool part.
  - **Crafts never mutate,** so the mutation looks are asked only of quality items that are food (everything grown or caught).
  - **Ids follow the wood chest:** `te.copper_chest` and `te.iron_chest` (5.2 first wrote `te.chest_copper`), with items that place them. A kit is an item `use` of kind `upgrade` (`from`, `into`), checked to grow the slots. Broken, a copper or iron chest gives back itself, never a wooden chest and a kit. Reachability follows a kit used on a chest that can stand.
  - **The drawer is a component** `{ kind: "drawer", stacks }`, breakable only when empty. **The backpack** is a `use` of kind `backpack`, a stack of one. `balance.storage` holds the slots, the drawer's stacks and the backpack's slots, and the wooden chest reads `chestWood` from it.
  - **No skill XP for the wheel and the loom** yet: v0.3 has no crafting skill. Firing pottery gives a little Smithing, as the kiln does.
  - **The Waters and Coin chapter rewards a drawer** for 500 Pels, in place of the fine satchel PR 12 put there.
  - **Acceptance test 136** checks the Hearth tab: no cycle, every quest reachable, needs only on the tab, and a quest that asks for what only a later quest gives is caught.
  - **Dev preset "crafts"** (and the world "Kit: Crafts") hands out the wheel, the loom, a kiln, clay, fiber, linen, a chest, both kits, a drawer and a backpack, ready for PR 16.
  - **Art:** the pottery wheel and the loom (idle and working each), a copper chest (closed and open) with the iron chest as a ramp swap of its straps, the drawer with a dark face for the item's icon, the chest kit (iron as a ramp swap), the backpack, linen, a rug in the petal ramp with a swap per flower, and the pot, plate and bowl in terracotta with the unfired look as a swap to the clay's ramp.
- **PR 16 (Crafts and storage rules and client).**
  - **A craft minigame lives on the player** (`Player.craftGame`, never saved), as a line does (D-085). A recipe with a minigame spends its inputs and starts it in place of the wait. Its session id is the tick it began, and `minigameInput` and `minigameSkip` name it. Leaving, walking out of reach of the station or `timeoutSec` skip it, and what was made always arrives. Inputs are judged on the tick they arrive with the slack of a reel tap (D-079).
  - **The patterns:** the hammer's marker sweeps there and back over `hammerSec` with a zone `hammerZone` wide, and each of 3 taps is good in it. The wheel's needle rises from the press over `wheelRiseSec` and stays at the top, and a release in the band (`wheelBand` wide, placed in the upper 60 percent) is good, 3 times. The loom beats every `loomBeatSec`, and its 6 taps count in pairs. Easy mode doubles the zone and the band (at most 0.9) as well as the window.
  - **One session makes the whole craft** (D-089): "Make 5 linen" plays once and every piece gets its stars.
  - **The hammer is on the anvil's head-slot parts** (heads, sickle blades, hooks, the can body), and only metal ones carry stars (`hasQuality`), which a tool built on them takes as its quality (D-089). Handles and bindings have no quality. **Reworking a cast head** at the anvil is left for later: a cast head is quality 1.
  - **The kiln keeps stars:** a machine recipe whose output has quality takes the stars of its first quality input when it starts and puts them on what it makes.
  - **The upgrade** replaces the chest in place with every stack in its slot and empty slots after. A kit for another chest, or on anything else, is refused with `kit_tier` and kept.
  - **A drawer** (D-089): holding its item (or anything, while empty) puts in that stack and every like stack in the bag, up to `drawerStacks` stacks. An empty hand takes out one stack. Tools and anything else that is one to a slot are refused with `drawer_other`. An empty drawer forgets its item. Everyone sees its item lying on its top.
  - **The backpack** appends `backpackSlots` slots to the inventory for good. The protocol's slot numbers go to 44 (`MAX_INVENTORY_SLOTS`), the welcome's inventory is 36 or 45 long, and a saved character with a backpack loads with 45.
  - **The client:** the bar over the hotbar draws the marker, the needle or the beat, with one big button (Strike, Hold or Tap) and Skip. The button works with a finger, a mouse, Space or Enter, and the gamepad's A, and the wheel wants it held. While a game is up the world rests and the touch controls hide. The bag's Wear it button puts on a backpack.
  - **Protocol 22.** New verbs `upgrade`, `store` and `take`, refusals `kit_tier`, `drawer_other`, `drawer_full` and `backpack_worn`, the `minigame` message (play or done), and a drawer's item and count in its public state.
- **PR P1 (Shells).**
  - **`apps/mobile` is a Capacitor 9 project with the Android platform only.** Its `android/` folder is committed, as Capacitor expects, and `pnpm --filter @azalea/mobile sync` copies the built client in. iOS is added when the owner has an Apple developer account. The app id is `app.azalea.game` in both shells.
  - **`apps/desktop` is a Tauri 2 project** (`src-tauri`) with three official plugins: deep link, opener (the system browser) and single instance, so a sign-in link opening the app reaches the window already open.
  - **The client tells the shells apart in `platform/`** (`shell.ts`, `native.ts`). Plugins load only inside their shell, so the web build fetches none of them.
  - **Sign-in in a shell uses the code flow** (D-090): Supabase's page opens in the system browser with `redirectTo: azalea://auth`, and the code in the link is traded for a session on the device. The game stays usable while the browser is open, and an error in the link says "could not sign in".
  - **Keep-awake:** a small `KeepAwake` plugin in the Android project, and the web's Screen Wake Lock everywhere else, while a world is open.
  - **The Android back button** closes the screen on top. In a world with nothing open it opens the world menu, as Escape does, so a stray press never leaves the world. On the worlds list with no history it puts the app in the background.
  - **Haptics** go through Capacitor's haptics plugin in the phone shell, and the vibration API elsewhere.
  - **An old shell** is told to install the newest test build (`error.pleaseUpdate`) and gets no Refresh button, since a refresh loads the same old bundle.
  - **The live server allows the shells' origins** (`fly.toml`): `https://localhost` (Android), `capacitor://localhost` (iOS), `tauri://localhost` (macOS and Linux) and `http://tauri.localhost` (Windows).
  - **The icon** is drawn in Dotquill (`packages/art/pixel/app/icon.pixel.json`, not an atlas sprite). `pnpm --filter @azalea/desktop icons` makes every size from its 32x export, and the Android launcher icons are copied from the same run. The Android launch screen is plain sky.
  - **CI** (`.github/workflows/shells.yml`) builds an Android debug APK and the Windows, macOS and Linux bundles on `main`, by hand, and on pull requests that touch the shells. Each is an artifact of the run, kept 30 days. Google sign-in in the shell builds waits for the repository variable `SHELL_GOOGLE_SIGN_IN`, set once `azalea://auth` is in Supabase's redirect list.
- **Backlog: food heals (D-087).** Energy, tired, rest and the tool cost are gone, and the notes above about them are history. Health counts 20 a heart, so every food and dish number carries over as healing (`heal`, `healMul`, `dishHeal`). Buffs that used `energyUse` or `maxEnergy` became `breakSpeed`, `toolWear`, `fishingSize`, `luck` and `moveSpeed`, and the wood trait Gentle is `luck` +1. A character saved with energy has its health scaled from 2 a heart. Protocol 20.
- **Backlog: join and leave lines in chat.** When someone joins or leaves, everyone else gets a `chat` line with `about: "join" | "leave"` and no text, written by the host. A takeover by a second tab says nothing, and leaving while others are away has nobody to tell. The lines are of the moment: never kept in the history or saved. They show in the log only, never as a bubble. Protocol 21.
- **PR P2 (Build mode).**
  - **The undo list lives on the sim's `Player`** (`placed`), never saved, like a fishing line (D-085, D-091): the offline worker runs the same rules. Every placement goes on it, a tap or a stroke, up to `undoDepth`. A draft notes every cell it changes, and when it finishes it drops the entries whose cell changed after they were made, so "changed since by anyone" needs no lookups later. Undo passes over entries whose block is gone, refuses `supports_something` when something stands on the block and `not_empty` when a chest no longer matches how it was placed, and keeps the entry when it refuses. It needs no reach.
  - **`buildLine`** walks a line by rounding along its longest axis (in 3D, so a column works) and a rectangle row by row from its first corner, on one layer (`wrong_target` across layers). Over `maxPerStroke` cells is `not_allowed`, an item that places nothing is `wrong_target`. Each cell is a plain `place`, carrying on from another stack of the same item when the slot runs out, and the `built` event lists what was skipped and why. A stroke that placed nothing is refused with the first reason.
  - **Reach trail:** the host keeps the last `reachTrailTicks` bodies of each player and passes them as `reachFrom`, so a stroke drawn while walking still reaches its first cells.
  - **Facing:** `place` and `buildLine` take an optional `facing`, which build mode sends. Pick takes the facing of the block it picks.
  - **Client:** build mode state lives in the input hub. Breaking is off while it is on, and the break button places instead: one block a press with the single tool, a stroke while held with line and rectangle. A stroke starts where the press went down (a finger moves on before the next frame) and ends on the floor under the pointer, on the layer it started on. A mouse or a pad places on release; a finger shows the cells and waits for the tick. A grid of corner marks covers the layer around the aim, and the held block shows faint where a tap would put it. Leap rests in build mode, so a drag cannot carry anyone off an edge.
  - **Input:** `B`, `Ctrl+Z` (or Cmd+Z), `R` to turn in build mode, middle click to pick. On a pad, a tap of View still opens the Almanac and a hold of 400 ms turns build mode on or off (D-091); in build mode LB takes back, RB turns and the right stick picks. On touch, the hammer button sits by the menu, the tools stand in a column on the left edge (the round buttons hold the bottom right), and a drag off the stick draws a stroke.
  - **Art:** the hammer, the six tool icons, the stroke mark and the grid mark are drawn in Dotquill (`packages/art/pixel/ui/build`).
  - **Protocol 23.**

- **PR 17 (Wrap-up).**
  - **The solo run** (`packages/sim/src/game/solo-hearth.test.ts`) plays on from the v0.2 run (`testing/solo.ts`): Water by hand, the Sprout capstone handed over as quests only (none of their rewards claimed), then the Forge to an iron pickaxe and the Kitchen to 15 dishes, on seed 5. It ends on day 20 of spring, about 6.5 hours of game time with no walking, which leaves room for the 8 to 12 hours of the target in a real player's pace. The balance pass changed no numbers.
  - **The load island** adds, beside the v0.2 island, a formed Foundry with magma and copper chunks and its faucet open onto an ingot cast, 2 furnaces, a kitchen of 6 pieces with a stocked pantry, 4 copper sprinklers, a crate, and onions and strawberries among the crops. Bots join as saved characters at their job. Two of each of four jobs: wander (break and place, as before), ship (a stack at a time into the crate), cook (turnip soup from the pantry, taken out and eaten), and fish (off the east edge, hooking and tapping from the line news the host sends, as a client does). A run that does not ship, cook, eat and fish is over budget.
  - **The timed passes** run with the load script: the 6:00 tick with 4 full crates, 30 sprinklers and 200 crops (5 ms), and finding a kitchen of 40 counters and a greenhouse of 12 tiles on a side, walls included (1 ms each, and kept once found). A greenhouse wider than that inside is no room at all: the fill gives up past `rooms.maxTiles`. Each is the median of 5 runs.
  - **Kitchens are cached** per tile entity map, like greenhouses: every piece of a kitchen answers with the same list until a tile entity changes. **A greenhouse check looks up first:** a tile with no glass above it is not in a greenhouse, with no fill, and every tile of an open fill is kept as open.

## 16. Definition of done

All acceptance tests pass in CI. The solo check and the playtest script succeed on the live site and on the Android test build. No new Sentry errors during the playtest. The roadmap's done line holds: on a phone, from the first tree to an iron tool, and 15 dishes discovered. `CHANGELOG.md` and the decisions log are updated. The v0.4 hardening pass is opened.

## 17. Open after this spec

- Names of the dishes, fish and mushrooms, and the wording of the 34 quests (the owner may want to write them).
- Every number in 5.11 to 5.13, after the first v0.3 playtest.
- Owner actions: an Apple developer account for iOS builds, and the deep link redirect URL in Supabase.
- Whether weapons in v0.4 share the tool modifier slots or get their own set.
- The Sprout dungeon island, the first combat and the rest of the Hearth tab belong to the v0.4 hardening pass (D-070, D-071).
- **PR P3 (Input).**
  - **Bindings are one flat record on the character** (D-092): `key.<action>` or `pad.<action>` to a key code (with `Ctrl+` for a chord), a pad button `b0` to `b16`, or `none`. The action lists and the schema live in `packages/protocol` (`bindings.ts`): at most 64 entries, a known action, and never Escape or Start. The sim keeps them on `Player.bindings` without reading them, the host saves them with the character and forgets an entry that is no longer valid when it loads. Protocol 24: `setBindings` (the whole set each time) and `bindings` in the welcome.
  - **The client resolves them** in `input/bindings.ts`: an action with no entry keeps its defaults, less any input another action of an overlapping mode was given. Leap and look up are for play, take back, turn and pick for build mode on a pad, so LB and the right stick keep two jobs (D-091); a mode's own action wins in its mode. A new binding swaps with whatever had the input. On the pad, build mode stays the hold of whichever button opens the Almanac.
  - **The Controls page** (world menu) lists the keyboard's and the pad's actions with their inputs; choose one and press the new key or button, Escape or Start to cancel. Menu navigation with the pad rests while it waits. Back to the defaults resets one device. A character with no bindings takes this device's last ones and tells the host.
  - **One-handed touch** is a device setting (two hands, left hand, right hand). With one hand the stick takes that half, and the round buttons (mirrored for the left hand) and the build tools stand on that side.
  - **Haptics** are a device setting, on by default, and buzz on a bite, a hook, a catch and a harvest.

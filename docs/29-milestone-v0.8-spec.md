# 29. Milestone v0.8 "Living Things": Build-Ready Spec

Prerequisite: v0.7 "First Magic" is merged (`28-milestone-v0.7-spec.md`). This spec follows the same layout and only describes what v0.8 adds or changes. Anything not mentioned works as in v0.7.

Status: **hardened draft, waiting for owner approval.** Nothing in here is built until this document is merged. Section 1 lists the calls the owner should look at first. The ones marked **owner** were answered by the owner in the hardening pass (2026-12-10).

All numbers are starting values. They live in `packages/content/src/balance.ts` (rules) or in content definitions (per crop, cross, bee, animal, artisan good, dish, bug, codex set, villager, island, creature), never inline. Villager names, personalities, likes and lines are drafts for the owner to rewrite, as in v0.4 to v0.7.

## Goal

Living Things opens Canopy's Life side. Seeds carry **genomes**: growth, yield and hardiness from 1 to 10 and up to two traits. **Crop sticks** set between two ripe parents sprout a child that is a little better than both, and the right pair of species crosses into a new one. An **Analyzer** reads what a seed or a bee carries. A base seed infused with a material grows a **resource crop**, so dirt, copper, iron and skysilver can be farmed.

**Bees** come in full: a princess and a drone make a queen, the queen works her apiary while her flowers bloom nearby and leaves a new princess and drones when her time is done, and two species bred together may give a third, up to skysilver bees. Animals gain genes and babies. **Artisan goods** turn the harvest into wine, jam, cheese, oil and smoked fish that age to better stars, and the kitchen gains five stations, a cutting board, mastery and signature dishes. **Rich soil** comes out of the compost heap.

The town grows up. Villagers level in their jobs, and a leveled villager in a proper **workshop** runs a whole production line from town storage with a ledger each morning. A **district banner** gathers a market, a workshop quarter, a farm or a harbor around it, and the cafe gets its staff, its weekly trends and its critics on the road to five stars. A **codex** records everything a character finds, the town builds a **museum** wing by wing, a **bug net** fills terrariums, the void off the island's edge bites at night, and small decor (jars, globes, hanging signs, ropes, cages, item frames) dresses every shelf.

Something new drifts in the Home Skies: **the Overgrown Ark**, the Tender's greenhouse ship, run wild. Hothouse rings of strange crops circle its deck, a bee meadow hums on its upper deck and a bug glade fills its open hold. Below decks run the **Seed Vaults**, the **Hive Halls**, where a seed-keeper dozes in a sealed pod, and the **Royal Comb**, where the Tender's first bee, **the Hive Mother**, has grown huge and wary.

**Done when (roadmap):** a new species has been bred, a workshop runs end to end, and a district has formed. Target length of what v0.8 adds: **40 hours or more alone** (owner), less with friends, about a fifth of it on the Overgrown Ark.

The owner chose (2026-12-10): 40 hours or more with everything on the roadmap's list; a life island with a dungeon, an overgrown sky ark; full Forestry bees; crop genetics as chapter 07 has them; Canopy's villager cap raised; districts planted with a banner; a cafe with staff and stars; the museum as a community project; workshops as rooms with stations; animals bred with a love item and a cooldown; the Alchemy Bench, mutation vials and Heirloom Charms now; resource crops of tiers 1 to 4; no new festival; visual polish part of done; 40 bugs and 16 bee species.

## 1. Calls made in this pass

| # | Question | Answer in this spec | |
|---|---|---|---|
| 1 | Length | **40 hours or more alone**, in seven stages and a wrap-up | **owner**, D-273 |
| 2 | An island | **The Overgrown Ark**, a life island with a dungeon of three floors, a Keeper and a rescued villager, as the Silent Foundry and Wisteria Reach were | **owner**, D-274 |
| 3 | Bee depth | **Full Forestry:** princesses, drones and queens, two alleles per gene with dominance, queens with a lifespan who leave offspring, species mutation by pairing, frames | **owner**, D-275 |
| 4 | Cozy limits on bees | A queen **ages only while she works**: with no flower, in the wrong weather or at night she waits and her lifespan does not run. She **always** leaves one princess and at least one drone, so a line can never die out. No ignoble princesses, no bee sickness | D-275 |
| 5 | Crop genetics | **As chapter 07:** a genome of `growth`, `yield`, `hardiness` (1 to 10) and up to 2 traits; crop sticks between two ripe parents; crosses from a content table; an Analyzer reveals stats | **owner**, D-276 |
| 6 | Weeds on crop sticks | **Left out.** A weed that does nothing but ask to be pulled is a chore, and chapter 07 already made it harmless | D-276 |
| 7 | Villager cap | **Canopy's cap rises to 32** (the Full Bloom cap), so every v0.8 villager arrives when the island uses what they teach. Five arrive: Sorrel, Clover, Brie and the Wandering Archivist from the roster, and Hollis, rescued on the Ark (31 in all) | **owner**, D-277 |
| 8 | Districts | **Planted with a banner.** A district banner of a kind counts the qualifying pieces within its radius; the district forms and levels from that count | **owner**, D-278 |
| 9 | The cafe | **Staff and stars:** villagers staffed as servers and cooks, so it runs alone; weekly menu trends; a critic from rating 4; tables cleared by a tap; the rating stays 1 to 5 (D-129) | **owner**, D-279 |
| 10 | The museum | **A community project** at the notice board, then five wings as further projects. Donating one of each thing fills sets with world rewards | **owner**, D-280 |
| 11 | Workshops | **A closed room with the right stations and a workshop sign** naming its kind, found by the room fill like the cafe and barns | **owner**, D-281 |
| 12 | Animal breeding | **A love item and a cooldown:** two animals of a kind in one barn given their love item on the same day have a baby at the next 6:00 | **owner**, D-282 |
| 13 | Alchemy | **The Alchemy Bench, mutation vials and Heirloom Charms come now** (deferred by v0.7, call 43) | **owner**, D-283 |
| 14 | Resource crops | **Tiers 1 to 4 now.** Tier 4 uses skysilver and the Ark's materials; tier 5 joins with v0.11's materials. The Agronomy chapter's capstone asks for a tier 4 crop, and a tier 5 quest joins after it in v0.11 (amends chapter 05) | **owner**, D-284 |
| 15 | Festivals | **None new in v0.8.** Lantern Night, Hollow Eve, Frostlight and Starfall, and the small events, wait (section 17) | **owner**, D-285 |
| 16 | Visual design | **Polish is part of done**, as D-242: the Ark gets its own drawings and decor, bees and bugs fly as engine motion, and six set pieces are baked from pixelfx (10.3) | **owner**, D-286 |
| 17 | Counts | **40 bugs and 16 bee species** | **owner**, D-287 |
| 18 | What the Analyzer reads | **Seeds and bees.** Animal genes show on the animal's panel without one, since a player lives with their animals and pets them daily | D-288 |
| 19 | Branch independence | Nothing in the Life branch needs Spark or magic (chapter 05). Combs go through a **hand centrifuge** turned with `work`, or the v0.6 centrifuge for those who have it; resource seeds are infused at a **Seed Infuser** that needs no Nectar | D-289 |
| 20 | Where the Ark is | **In the Home Skies, opened by Sorrel** (D-225's `opens`), so a world that has sailed can still reach it (D-229) | D-274 |
| 21 | Its dungeon item | **The Bellows**, from the mini-boss **the Seed Warden** at the bottom of the Seed Vaults. A sling kind (D-184) loaded at a pollen bloom with a species' pollen, or with smoke at a smoker. In the dungeon a load never runs out; at home a shot of pollen pollinates a crop, once a day a crop | |
| 22 | Its Keeper | **The Hive Mother** (1,400 solo, scaling and Assist as D-112). Four comb wards keep her shielded; a smoke shot quiets a ward for 12 s, and with three quiet at once her shield falls (D-224's `shield`). Soothed, she settles on her comb and hums. Not a Keystone Keeper | |
| 23 | The rescued villager | **Hollis**, a seed-keeper, dozing in a sealed seed pod in the Hive Halls, freed by growing the pod room's cross (the room's two parent species set on crop sticks there). Sells rare seeds and charms; services: read a stack for free, keep a seed (an Heirloom Charm on it) | D-152 |
| 24 | What a crop's genome does | `growth`: each stage takes `1 - 0.03 x (g - 1)` as long (27 percent less at 10). `yield`: a `(y - 1) x 6` percent chance of one more of the crop's main produce. `hardiness`: a `(h - 1) x 8` percent chance that a thirsty crop grows its stage anyway | |
| 25 | Stats on a child | **The parents' average, rounded down, then each stat +1 with a 30 percent chance**, up to 10. Never down below the lower parent. An Heirloom Charm on a parent gives the higher parent's stat in place of the average | |
| 26 | Traits | **Eight:** frost-hardy (grows outdoors in winter), twin harvest (10 percent a second harvest), luminous (a light of 2), gilded (+5 points of golden mutation), deep roots (never thirsty), quick regrow (regrow 25 percent sooner), sweet (produce gains a star 15 percent of the time), sturdy (hardiness counts double). Each parent's traits pass at 50 percent each, at most 2; a new one rolls at 2 percent | |
| 27 | Seeds and stacks | A seed is a stack with `inst.genome`. Seeds stack only with seeds of the same genome and the same analyzed state. Every seed sold, found or picked wild has the **plain genome** (1, 1, 1, no traits, known), so nothing about today's seeds changes | |
| 28 | Seeds from a harvest | A crop's harvest gives its seeds with **the plant's genome**, known if the plant's was. A child from crop sticks is unknown until the Analyzer reads it | |
| 29 | Animal genes | `yield`, `speed`, `temperament` (each 1 to 5) and a `coat` (cosmetic). Yield adds a chance of a second product; speed takes a day off for an animal of 2 days or more at 5; temperament multiplies affection gained. A baby takes each stat from one parent or the other, +1 at 20 percent, up to 5 | D-282 |
| 30 | Bee genes | Seven, each a pair of alleles: species, speed, lifespan, flower, tolerance, nocturnal and rainproof. The active allele is the dominant one (or the first when both have the same dominance) | D-275 |
| 31 | Artisan goods | Processors (D-056) with long times that banked time runs: keg, preserves jar, cheese press, oil press, smoker, mill (on Torque, the quern stays), aging cask. Goods keep the stars of what went in; the cask adds a star every 3 game days up to 3 | |
| 32 | Cooking v2 | Five more stations (grill, smoker, steamer, dessert bench, drink bar), about 30 named recipes, **dish mastery** (1 to 3 stars from cooking a recipe 10, 30 and 60 times) and **signature dishes** at 3. A meal, a drink and a dessert are three buff sets held at once | |
| 33 | Prep | The **cutting board** with any knife in the bag (the chef's knife counts) slices or minces one ingredient: `inst.prep` and one more star (up to 3). Named recipes may ask for a prepped ingredient | |
| 34 | Rich soil | The **compost heap** takes 10 compostable things and ripens in 2 game days to 4 rich soil. Rich soil tilled is **rich farmland**: crops on it grow 15 percent faster and miss one watering a day without going thirsty. It stays until broken. Straw is cut from wheat and the Ark's sky rice | |
| 35 | Job levels | A villager's job gains a level from 1 to 5 by its steps (60, 200, 450, 900). Each level works 10 percent faster. Level 4 asks for its kind's tool given once; level 5 asks for a home of comfort 10 inside a district of the job's kind | D-281 |
| 36 | Workshops | Seven kinds (bakery, smithy, weavery, dairy, apothecary, brewery, cannery), each a `WorkshopDef` of stations and production lines. A villager at level 3 or more, assigned to one, pulls inputs from the room's chests and the town's storehouses, works its lines and writes a ledger each 6:00 | D-281 |
| 37 | Districts | Six kinds (market, workshop, arcane, farm, harbor, residential), a banner each with a radius of 12. A level at 10, 25 and 50 points; bonuses of 5, 10 and 15 percent to what lies inside. Two banners of a kind stand at least 24 tiles apart | D-278 |
| 38 | Cafe staff | The cafe job opens (D-123 kept it `locked`): a **server** brings dishes from the room's larders to waiting guests; a **cook** cooks the menu's named recipes at the room's stations from its larders when a dish runs out | D-279 |
| 39 | The codex | **Per character**, eight sections (items, crops and flowers with mutations, fish, bugs, bees, creatures, relics, dishes). An entry opens on first holding or meeting it. Sets of the codex give a character small rewards; the `codex` condition already in the schema reads its percent | |
| 40 | The museum | **The world's.** Five wings (fish, bugs, garden, relics, crafts), each a project; a display piece takes one of each thing. Completing a set gives the world a small permanent modifier, decor or a recipe | D-280 |
| 41 | Bugs | Bugs are short-lived entities a zone spawns around its players by season, hour, weather and where (flower, tree, water, rock, ground, air). The **bug net** catches one in reach with a chance by how skittish it is; a miss sends it hopping | |
| 42 | Void fishing | Casting off the island's edge from 20:00 to 4:00 with a **void lure** fishes the void table: 8 void fish, relic fragments and strange things. Underside void fishing comes with v0.11 | |
| 43 | Small decor | About 24 pieces (jars that show what they hold, globes, hanging signs, ropes, bug cages, item frames, shelves), comfort 1, many dye-able, and a new furniture set, the **ark set** | |
| 44 | Calling hooks promised by v0.7 | The Florist's pollen brush **guides crossbreeds** (a brushed parent adds 20 points to the child's up rolls and multiplies a cross's chance by 1.5). The Rancher's Golden morning **gives a sure trait**: a golden animal's next baby gets +1 to every stat | |
| 45 | The Canopy tab in v0.8 | Three of chapter 05's twelve chapters: **Husbandry and Apiary** (capstone: a perfect-trait animal and a tier 4 bee), **Agronomy** (capstone: a tier 4 resource crop), **Culinary, Artisan and Town** (capstone: a five-star cafe and a district of each kind), plus short **Collections** and **Overgrown Ark** chapters. Seven chapters done in all; the second bud waits for an eighth | |
| 46 | Weapon slots | **No new slot** (D-071). Weapons of the Ark, the signature weapons of the new villagers, and a few made with life materials | |

## 2. Scope

In: the genome engine on crops (crop sticks, crosses, the Analyzer, traits, seeds that keep genomes); resource crops of tiers 1 to 4 and the Seed Infuser; the Alchemy Bench (attunement), mutation vials and Heirloom Charms; bees (wild hives, the scoop, the bee house, the apiary, frames, princesses, drones and queens, 16 species, combs, the hand centrifuge, honey, wax and candles); animal genes, love items, babies and coats, the truffle snuffler; artisan goods (keg, preserves jar, cheese press, oil press, smoker, mill, aging cask); cooking v2 (five stations, about 30 named recipes, mastery, signature dishes, drink and dessert slots); the cutting board; the compost heap, rich soil and straw; job levels and workshops; districts and their banners; the cafe's staff, trends, critics and clearing; the codex; the museum and its wings; bug catching, terrariums and bug cages; void fishing; small decor and the ark set; the Overgrown Ark with its dungeon of three floors, the Seed Warden, the Bellows, Hollis and the Hive Mother; Sorrel, Clover, Brie and the Wandering Archivist; the Husbandry and Apiary, Agronomy, Culinary Artisan and Town, Collections and Overgrown Ark chapters.

Out (and where it goes): tier 5 resource crops (v0.11, with starmetal and realm materials); festivals and small events (section 17); the Underside's void fishing (v0.11); golems tending fields (v0.9); villager pairwise friendships and the slice-of-life scenes (later, with the villager polish); the second bud (an eighth chapter, v0.9).

## 3. World model

### 3.1 Save fields

The world save gains (all optional; worlds are wiped at release anyway, D-073):

```ts
interface WorldStateV0_8 {
  /** Every thing donated to the museum, by item id (call 40). */
  museum?: ItemId[];
  /** The cafe's trend this week: a food group or a station, drawn by a hash of the week (call 9). */
  cafeTrend?: { week: number; trend: string };
  /** Each villager's job level and steps (call 35), and yesterday's ledger per workshop (call 36). */
  jobLevels?: Record<VillagerId, { level: number; steps: number; asked?: ItemId }>;
  ledgers?: Record<string, { made: ItemStack[]; used: ItemStack[]; day: number }>;
}
```

A character gains `codex` (the def ids found, as one set), `mastery` (cooks per named recipe) and `signatures` (a name per mastered recipe, 24 letters, filtered). An `Animal` gains `genes` (`yield`, `speed`, `temperament`, `coat`), `lovedDay`, `bredDay` and `youngUntil`. `GrowableState` gains `genome` and `charmed`. Item instance data gains `genome` (a seed: the stats, traits and whether it is known), `bee` (a princess, a drone or a queen: two alleles per gene, and a queen's mate and cycles left), `prep` (`sliced` or `minced`), `attuned` (a tool's essence type) and `aged` (an artisan good's days in a cask). A tile entity may keep an apiary's queen and frames, a compost heap's fill and ripening day, a district banner's kind, a workshop sign's kind and a display piece's item.

### 3.2 Zones

| Zone kind | New in v0.8 | Lifetime |
|---|---|---|
| `island` | The Overgrown Ark, built from its map with the world seed once Sorrel opens it | Permanent; frozen when empty, caught up on entry (D-110) |

### 3.3 Found, not saved

Districts (worked out from the banners and the pieces around them when a piece within a radius comes, goes or changes, and at load); workshops (the room fill from a workshop sign, as cafes are); bugs (spawned around players, never saved, gone when a zone freezes); a bee's active alleles (from its pairs); the codex percent of a section (counted from the set).

## 4. Engine extensions

- **Growth and genetics (engine 6).** `Genome { growth, yield, hardiness, traits, known }` with a pure `crossGenomes(a, b, rng, charm)` in content, and `BeeGenome` with `breedBees(queen, mate, rng, mutations)` beside it. Both are used by the sim and the validator's reachability (a cross or a bee mutation makes its result reachable once both parents are).
- **Crosses and bee mutations as content.** `CrossDef { a, b, result, chance, condition? }` and `BeeMutationDef { a, b, result, chance, condition? }`. Conditions reuse the quest conditions (a season, a weather, a region, a flag, a block near).
- **Bees (engines 2 and 3).** `BeeSpeciesDef` (id, tier, the alleles it starts with, its comb's product table, a climate, where its wild hive appears). An apiary is a tile entity with a princess slot, a drone slot, three frame slots (none in a bee house) and seven output slots. A queen works on one live event per apiary, every `bees.cycleSec / speed` (D-275).
- **Animals (engine 6).** `AnimalDef` gains `love` (an item ref), `coats` (its coat looks, the last two rare) and `young` sprites. Genes live on the animal in `animals` (D-133).
- **Processors (engine 3).** Artisan machines, the compost heap, the hand centrifuge and the Seed Infuser are auto processors (D-056). A recipe may keep the stars of its first input (`keepStars`) and an aging recipe adds a star per period (`ages: { everyDays, upTo }`).
- **Jobs (engine 10).** `JobKind` gains `workshop`; the `cafe` job opens with roles `server` and `cook`. `WorkshopDef { kind, stations, lines: { inputs, outputs, sec, level }[] }`.
- **Districts (engine 1).** `DistrictDef { kind, tags, bonuses per level }`. A piece counts for a district by its tags (`district_market` and so on); a villager's home counts for residential. One pure `districtsOf(zone)` in the sim, used by the host and the client.
- **Collections (engine 7).** `CodexSetDef` and `MuseumSetDef` (entries, reward). The codex opens entries from events the sim already says (picked up, caught, harvested, cooked, met, soothed).
- **Bugs (engines 9 and 12).** `BugDef { id, item, where, seasons, hours?, weather?, region?, island?, rarity, skittish }`. A zone spawns bugs on a live event every `bugs.spawnSec`; a bug is an entity with a def, a spot and an end tick, synced in the zone's view.
- **Fishing.** `FishPlace` gains `void`. A fish may require a bait item (`bait`).

## 5. Content

### 5.1 Crop genetics

**Crop sticks** (`item.crop_sticks`, 2 sticks and a rope at the workbench) are placed on empty farmland as `te.crop_sticks`. Every `breeding.checkSec` (120 s, one growth day) a live event looks at the ripe crops on its four sides. With two of them it rolls `breeding.sproutChance` (25 percent):

- two of one species: a child of that species;
- two species with a `CrossDef` whose condition holds: the cross's result at its chance, otherwise a child of one parent picked at random;
- two species with no cross: nothing.

With more than two ripe neighbors it prefers a pair with a cross, then the pair with the highest summed stats. The child replaces the sticks as a stage-0 crop with its genome (call 25) and is unknown until analyzed. A crossed species carries its parents' average stats.

**Crosses** (about 20 in v0.8): each new crop and flower of the Ark comes from a cross of two home crops or flowers as well as from the Ark's seed chests, and every flower type has one cross into a rare color look. A few examples: turnip x potato gives the **sky radish**; wheat x flax gives **amber barley**; tomato x pepper gives the **sun pepper** in summer; rimebell x moon lily gives the **frostlace** at night.

**The Analyzer** (`te.analyzer`): `work` with a seed stack or a bee in hand reads it at once and sets it known (D-290). Copper, glass and a lens at the workbench. Sorrel sells it.

**Mutation vials** (`te.mutation_vial`, hung from a block or set on a post): 20 charges of one mutation, made at the Alchemy Bench from an essence of a matching type. A crop harvested within 2 tiles rolls that mutation with `alchemy.vialPoints` (15) more points and spends a charge.

**Heirloom Charms** (`item.heirloom_charm`): used on a crop, it is `charmed`; a child it parents takes the higher stat of the two parents instead of the average. Used up when the child sprouts.

**The Alchemy Bench** (`te.alchemy_bench`): attunes a stack of flowers with a mutation vial (the flowers gain the vial's mutation, a charge a flower), or a tool with an essence (`inst.attuned`, one at a time, a small held effect by type: blaze +5 percent break speed, tide +1 fishing bite, grove +5 percent crop yield on its harvests, and so on for all twelve).

### 5.2 Resource crops

A **base seed** (Sorrel, or the Ark's chests) is infused at the **Seed Infuser** (`te.seed_infuser`) with 8 of a material and, from tier 2, 4 essences of the tier below. A resource crop grows in every season, regrows, and drops 1 or 2 **essences** of its material; 8 essences make the material at the workbench.

| Tier | Materials | Growth days to ripe, regrow | 8 essences make |
|---|---|---|---|
| 1 | dirt, wood, stone | 3, 2 | 16 of the block |
| 2 | copper, tin, clay | 5, 3 | 2 ingots, or 8 clay |
| 3 | iron, honey (with the bees) | 7, 4 | 2 ingots, 4 honey |
| 4 | skysilver, arkwood (with the Ark) | 10, 6 | 1 ingot, 8 arkwood |

Resource crops carry genomes like any crop, so a good line grows faster and gives more.

### 5.3 Bees

**Wild hives** (`te.wild_hive.<species>`) appear by species: a meadow hive at home at 6:00 near 6 flowers once Clover lives on the island, the others on the islands (forest on Mushroom Hollow, rocky on the Ruins, sandy on Dune Atoll, frost on Frost Spire, ember on Ember Crag, tidal on the Ark). The **bee scoop** breaks one for a princess and a drone of its species; it grows back in 7 days.

**A queen.** A princess and a drone in an apiary or a bee house become a queen with the drone as her mate. Each cycle she works when her flower type grows within 5 tiles (a crop or flower tagged `flower_<type>`, a magic flower of the type, or for the `any` allele anything), it is day (or she is nocturnal), it is not raining (or she is rainproof) and home's region suits her climate (or her tolerance reaches it). Working, she adds her comb table times her speed and the frames to the output and counts a cycle; not working, nothing counts. At the end of her lifespan she leaves one princess and `bees.drones` (2, or 3 with a proven frame) drones, each taking one allele per gene from her and one from her mate, and each pair of species alleles may mutate by a `BeeMutationDef`.

| Allele | Values (dominant marked) |
|---|---|
| Speed | slowest, slow, normal (d), fast, fastest: 0.6 to 1.6 |
| Lifespan | short (d, 20 cycles), normal (40), long (70) |
| Flower | the twelve types, `any` (recessive) |
| Tolerance | none (d), one step, two steps, both ways |
| Nocturnal, rainproof | no (d), yes |

A bee cycle is `bees.cycleSec` (30 s): a normal queen works about 20 minutes of play.

**Species (16):** wild meadow, forest, rocky, sandy, frost, ember and tidal; bred common (meadow x forest, 15 percent), cultivated (common x meadow), diligent (cultivated x common), blossom (cultivated x tidal, a petal comb of flowers by type), glow (diligent x ember, glow moss and light), copper (rocky x cultivated), tin (rocky x sandy), iron (copper x diligent), and **skysilver** (iron x frost, only with home in the Storm Belt, 5 percent), the tier 4 bee. Every comb gives honey and wax; a resource species gives flakes, 8 of which make a nugget of its metal.

**Frames** (three slots in an apiary): plain (+50 percent combs, 80 cycles), proven (+25 percent, one more drone, 120), mutation (doubles mutation chances, 40). A worn frame breaks into its wood.

**The hand centrifuge** (`te.hand_centrifuge`): `work` turns it for 4 s and spins one comb into honey, wax and its species product. The v0.6 centrifuge takes combs on Spark. Honey is a sweet ingredient and a bottle; wax makes candles (D-256's stabilizers), and royal jelly (from the Ark's combs) a Life ingredient for tier 4 seeds and the Hive Mother's quest.

### 5.4 Animals

Every animal has genes (call 29). A new animal from a basket has all stats 1 to 2 and a common coat. **Love:** `feed` with the animal's love item (clucker: corn, woolie: clover hay, moo-ffin: apple, truffle snuffler: acorn) marks it loved today. At 6:00, two loved animals of one kind in a barn with room, neither bred in `animals.breedDays` (7), make a baby: genes by call 29, a coat from a parent, a rare coat at 3 percent. A baby is `young` for 3 days (drawn smaller, no product). The **truffle snuffler** (from Clover's friend the caravan, or a basket at Thatch from 4 hearts) makes truffles, a rare ingredient, every 2 days. A **perfect-trait animal** has every stat at 5.

### 5.5 Artisan goods

| Machine | Takes | Makes | Time |
|---|---|---|---|
| Keg | fruit, vegetables, honey | wine (x3 price), juice (x2), mead (x3) | 2 game days, juice 1 |
| Preserves jar | fruit, vegetables | jam, pickles (x2) | 1 game day |
| Cheese press | milk | cheese (x3) | 6 game hours |
| Oil press | sunflower seeds, olives from the Ark, nuts | oil, a cooking ingredient | 3 game hours |
| Smoker | fish | smoked fish (x2) | 4 game hours |
| Mill (Torque) | wheat, sky rice, sugarcane | flour, rice flour, sugar | 20 s at a full share |
| Aging cask | wine, cheese, mead | the same, +1 star each 3 game days, up to 3 | |

Goods keep the stars of what went in (`keepStars`). The keg, jar and cask are made at the workbench from planks, copper and Brie's hoops; Brie sells the rest.

### 5.6 Cooking v2

Five stations join pot, skillet, oven and mixing bowl, each with its plain dish: **grill** (grilled plate, heat), **smoker** (smoked bites, heat, shared with the artisan smoker's look), **steamer** (steamed dumplings, heat), **dessert bench** (a sweet), **drink bar** (a tea). About 30 named recipes use the new stations, the new crops of the Ark (sky rice, tea leaf, cocoa, vanilla), honey, cheese, oil and prepped ingredients. A **drink** and a **dessert** are kinds of dish with their own buff set, so a character holds a meal's, a drink's and a dessert's buffs at once.

**Mastery:** cooking a named recipe 10, 30 and 60 times gives it 1, 2 and 3 mastery stars on that character: each star takes 10 percent off its time and gives a 5 percent chance of a second portion. At 3 the cook may name it (`signature`, 24 letters, filtered while the filter is on); the cafe's menu shows that name for dishes they cooked.

### 5.7 Workshops and job levels

| Workshop | Stations in the room | Lines (examples) |
|---|---|---|
| Bakery | oven, quern or mill, a counter | flour to bread; bread and honey to honey cake (level 4) |
| Smithy | anvil, furnace, tool bench | ingots to tool heads; iron to steel (level 4) |
| Weavery | loom, pottery wheel | wool to linen; clay to plates |
| Dairy | cheese press, churn, fridge | milk to butter and cheese |
| Apothecary | cauldron, essence press | flowers to essences; essences to potions (level 4) |
| Brewery | two kegs, an aging cask | fruit to wine; wine aged |
| Cannery | two preserves jars, a cutting board | vegetables to pickles; fruit to jam |

A line takes from the room's chests and from every **storehouse** (`te.storehouse`, a chest of 36 that counts as town storage) on home, and puts what it makes in the room's chests. It works one step every `jobs.stepSec / workRate` in the villager's work block, at the plain odds, keeping the stars of its first input. Each 6:00 the workshop's ledger is written; the sign opens it.

### 5.8 Districts

| District | Counts (by tag) | Bonus at levels 1, 2, 3, inside its radius |
|---|---|---|
| Market | shops, crates, caravan dock, market stalls | crate prices +2, 4, 6 percent; the caravan brings 1, 1, 2 more offers |
| Workshop | machines, stations, workshops (5 each) | machines and jobs 5, 10, 15 percent faster |
| Arcane | magic pieces, shelves, pedestals | magic flowers make 5, 10, 15 percent more |
| Farm | farmland, barns, apiaries, compost heaps | crops grow 5, 10, 15 percent faster |
| Harbor | docks, the Helm, fishing spots, nets | voyages 5, 10, 15 percent faster (home's Helm inside), fish bite 5, 10, 15 percent sooner |
| Residential | villager homes (5 each), furniture | happiness +5, 10, 15 for homes inside |

A piece counts for the nearest banner of its kind. Furniture adds 1 point to every district it stands in. A banner is chosen from six looks at its screen and can be changed freely.

### 5.9 The cafe v2

Trends change each Monday, drawn by a hash of the week: a food group or a station. A trend dish pays 30 percent more and counts double toward the rating. From rating 4, a **critic** visits once a week on a caravan day and orders the trend; a dish of 2 stars or more served to them raises the rating's next check by a half star, and a five-star rating with a critic served gives a plaque (decor). After a guest eats, the table holds their **plates** until cleared (`clear`, a tap, or a server); a guest does not sit at a table with plates. Visiting guests (D-129) come from rating 3 on caravan days.

### 5.10 The codex and the museum

**Codex sections** and sets: items (by tag groups), crops and flowers (each species and each mutation seen), fish, bugs, bees (species), creatures (soothed), relics, dishes. A set (about 40 in all) gives its character a small reward: a recipe, a wardrobe look, a title or a few Pels. The codex screen is a book with tabs.

**The museum** is proposed at the notice board once a relic has been appraised. Built, it opens the **garden wing**; the fish, bug, relic and craft wings are projects proposed when the codex of their section reaches 25 percent for any member. A wing holds display pieces (pedestals, tanks, cases, frames) that each take one thing of their wing (`donate`); the world's `museum` list keeps what is shown. A **museum set** (about 25) completed gives the world a small modifier (a fish set: bites 5 percent sooner; a bug set: bugs 10 percent less skittish), a piece of decor or a recipe.

### 5.11 Bugs

**40 bugs**: 6 to 9 a season at home on flowers, trees, water, rocks, the ground and in the air, some only at night or in rain; 2 in each region's sky; one or two on each biome island; 6 on the Ark. Rarity common to legendary, skittish 0 to 3. The **bug net** (rope, linen, a stick) catches one in reach (2 tiles) with `1 - 0.15 x skittish + 0.01 x Foraging level`; a miss makes it hop 3 tiles away. A caught bug is an item: sold, donated, given, or kept in a **terrarium** (four bugs, shown alive) or a **bug cage** (one). Catching gives Foraging XP.

### 5.12 Void fishing

The **void lure** (Coral, from 4 hearts) in the bag, casting off the island's edge from 20:00 to 4:00, fishes the void table instead of the sky's: 8 void fish (the hollow eel, the starless carp and others), relic fragments for murals, bottled notes and a rare old trinket.

### 5.13 Small decor

Jars (show the stack inside), snow and star globes, hanging signs (two lines, hung under a block), ropes and chains (hang down from a block), bug cages, item frames (show one item, on a wall), wall shelves (three items), flower boxes, plant pots for any flower, lantern strings. The **ark set**: a bench, a table, a bed, a shelf, a lamp and a rug in arkwood and green glass.

### 5.14 Villagers (drafts)

| Villager | Role | Arrives when | Signature weapon | Sells | Services (3 and 6 hearts) |
|---|---|---|---|---|---|
| Sorrel | Agronomist | The first bud is open and 8 kinds of crop have been harvested | Grafting knife (dagger, `thrust`) | Crop sticks, the Analyzer, base seeds, the Seed Infuser, rich soil from 4 hearts | **Read a crop** (shows a planted crop's genome); **a cross hint** (names one cross the island has not made, once a day) |
| Clover | Beekeeper | A wild hive has been scooped | Hive staff (staff, `summon`, bees) | The scoop, bee houses, apiaries, frames, the hand centrifuge | **Calm a hive** (moves a queen to another apiary keeping her cycles); **read a bee** |
| Brie | Artisan | 10 artisan goods have been made | Rolling pin (sword, `slash`) | Hoops, the cheese press, oil press, smoker, storehouse, workshop signs | **Taste** (names the best aging a good can reach); **set a ledger** (picks the line a workshop works first) |
| The Wandering Archivist | Lore keeper | The museum's first wing has opened | Lantern of pages (staff, `orbit`) | Display pieces, frames, the void lure from 4 hearts, codex hints | **Appraise a set** (says what a museum set still lacks); **restore a relic** (turns three fragments into the relic) |
| Hollis (rescued) | Seed-keeper | Freed on the Ark (call 23) | Seed sling (bow, `shot`) | Rare seeds of the Ark, Heirloom Charms, mutation vials | **Read a stack** (free); **keep a seed** (an Heirloom Charm put on a crop) |

Each has a story chapter (four steps, the last with a scene and a keepsake about the Tender's garden and the Ark, D-101), likes and dislikes, a schedule and a birthday. Canopy's cap is 32 (D-277).

### 5.15 The Overgrown Ark

An island of the Home Skies that Sorrel opens. Its surface (25 areas, the Ark's deck seen from above, about four screens wide as D-181) is in three rings: the **hothouse rings** round the dock (glass beds of strange crops gone wild, a seed library, a watering tower), the **bee meadow** on the upper deck (wild hives, tidal bees, a beekeeper's hut), and the **bug glade** in the open hold (tall grass, a pond, night bugs). Landmarks: the Helm of the Ark, the Great Greenhouse, the Hive Tower, the Hold Garden. Camps of champions: the Thornback Boar, the Wasp Matron, the Mosshorn. Resources: arkwood (a tier 4 wood), green glass, royal jelly, olives, sky rice, tea, cocoa and vanilla growing wild, ark fish at the hold pond.

**Under it**, the Tender's ship holds three floors:

- **The Seed Vaults** (10 rooms): drawers of seeds, cross puzzles, honey doors; the Seed Warden, an old harvester that wakes grumpy, gives **the Bellows**.
- **The Hive Halls** (11 rooms): waxen corridors, bee path rooms, Hollis in a sealed seed pod.
- **The Royal Comb** (9 rooms): the Hive Mother's court, comb wards and drones.

**Pieces (roles, rule 3):** a **cross lock** (`cross_lock`, naming a species) opens to the Bellows shot with that species' pollen, or with its two parents' pollen within 4 s (the compound rule of D-266); a **pollen bloom** (`pollen_source`) loads the Bellows with its species; a **honey door** (`honey_door`) opens to `activate` with a honey bottle in hand and takes nothing, a **honey tap** gives one; **bee path rooms** reuse the beam rule (D-184) with a hive for the window, turning trellises for statues and bloom crystals; the **seed pod room** has crop sticks and parents on its shelves (a `cross` room, solved when the room's cross sprouts in its sticks, growing in seconds on the island); **comb wards** (`comb_ward`) are the Hive Mother's shield pieces, quieted by smoke.

**The Hive Mother** (Keeper, 1,400 solo): `shield` while fewer than 3 of her room's 4 comb wards are quiet; summons drones; a wing gust (`gust`); a honey slow (`zone`, slows). Smoke from the Bellows (loaded at a smoker in her hall) quiets a ward for 12 s. Soothed, she gives her trophy, **the royal comb** (for the Husbandry capstone's last quest), royal jelly and a mural fragment.

### 5.16 Weapons and accessories

Seven Ark weapons (the Thornback's tusk spear, the Wasp Matron's stinger, the Mosshorn's antler bow, the Bellows-born Pollen staff, the Hive Mother's comb shield and two from chests), the five signature weapons of the new villagers, and accessories: the beekeeper's veil (bees and bugs 20 percent less skittish), the gardener's gloves (+1 crop sticks' up roll point), the honey ring (healing from food +10 percent), the bloom charm (Farming XP +10 percent).

### 5.17 The Canopy tab in v0.8

- **Husbandry and Apiary** (about 14 quests): a wild hive scooped, a queen made, combs spun, a bred species, an iron bee, a baby animal, a rare coat, a truffle, ends on the capstone: a perfect-trait animal and a skysilver bee.
- **Agronomy** (about 14): crop sticks, a child, a stat of 5, a cross, the Analyzer, a trait, rich soil, a resource crop of each tier, ends on a tier 4 resource crop.
- **Culinary, Artisan and Town** (about 16): a keg, an aged good, a new station, a mastery star, a signature dish, a job level, a workshop, a ledger, a district, the cafe staffed, a critic, ends on a five-star cafe and a district of each kind.
- **Collections** (short): a codex set, the museum, a wing, a museum set, 20 bugs, a void fish.
- **The Overgrown Ark** (short): the Ark found, its landmarks, Hollis freed, the Hive Mother soothed.

### 5.18 Balance values (`balance.ts`, new)

`breeding` (checkSec 120, sproutChance 25, upChance 30, traitChance 50, newTrait 2, growthStep 0.03, yieldStep 6, hardStep 8), `alchemy` (vialPoints 15, vialCharges 20), `resourceCrops` (per tier), `bees` (cycleSec 30, flowerTiles 5, drones 2, wildEveryDays 7), `animals.breedDays` 7, `animals.youngDays` 3, `animals.rareCoat` 3, `artisan` (per machine), `cooking.mastery` (10, 30, 60), `compost` (fill 10, days 2, makes 4), `jobs.levels` (60, 200, 450, 900), `districts` (radius 12, levels 10, 25, 50, apart 24), `cafe.trendMul` 1.3, `bugs` (spawnSec 10, perPlayer 12, reach 2, missHop 3), `villagers.cap` [4, 12, 20, 32, 32].

### 5.19 Balance check (so the done line is reachable alone)

A new species: crop sticks between two ripe turnips and potatoes sprout a sky radish in about 8 checks (16 minutes) on average. A workshop: Brie arrives after 10 goods (a day of two kegs and a jar), a cannery is two jars, a cutting board and a sign, a villager reaches level 3 after 200 field or machine steps (about two game days of work). A district: a farm banner over the farm plot counts its farmland at once (a 7 by 7 field is 49 points, level 2). The skysilver bee: five generations of queens, about 3 hours of play with a mutation frame, in the Storm Belt.

## 6. Rules (`packages/sim`)

### 6.1 Crops and crossing

`cropSticksTick` is a live event per sticks, so banked time runs breeding. Stage times read the genome when a stage is scheduled (with the hyacinth, D-250, and districts). Harvest rolls yield and traits; a crop's harvest seeds carry its genome. Seeds are given with `inst.genome`; `stackable` compares genomes.

### 6.2 Bees

`apiaryTick` per apiary: check the conditions, add combs, count a cycle, and at the last cycle make the offspring with `breedBees` and the world's dice. A frame's wear counts per cycle. Wild hives appear at 6:00 by their rule.

### 6.3 Animals

At 6:00, after feeding (D-133): babies from loved pairs, young animals growing up, products with gene effects. Breeding counts `animals_bred` and `coats:<coat>`.

### 6.4 Artisan, kitchen and compost

Artisan machines are ordinary auto processors. `prep` is a recipe at the cutting board. Mastery counts on the cook when a dish starts (D-084). The compost heap ripens on its own live event.

### 6.5 Jobs, workshops and districts

Job steps count toward levels; a level that asks for a tool waits until `jobGive` hands it over (the item is kept by the villager, given back if the job is taken away). `workshopTick` runs a line a step. `districtsOf` is worked out on the zone draft and kept until a piece in a radius changes (as the duct graph, D-228).

### 6.6 The cafe

Staffed servers and cooks act on the cafe's live event. Plates are a field of the table's state.

### 6.7 Codex, museum and bugs

The codex listens to the sim's events. `donate` at a display piece. Bugs spawn on a zone's live event while players are in it, from the defs whose conditions hold, on a free cell of their kind near a player; `catch` with the net in hand at a bug in reach.

### 6.8 The Ark

The pieces of 5.15 as rules of their roles, the Bellows as a sling kind with pollen and smoke loads, the cross room's quick growth, the Hive Mother's wards.

## 7. Network protocol (`packages/protocol`)

### 7.1 Client to server (new)

`jobGive` (a villager, a bag slot), `banner` (a cell, a kind), `workshopSign` (a cell, a kind), `signature` (a recipe, a name), `clear` (an interact verb at a table), `catch` (an interact verb at a bug), `love` is `feed` with a love item. Moving bees, frames and seeds uses `machineMove`.

### 7.2 Server to client (new)

`codex` (to its character when an entry opens), `ledger` (a workshop's, on opening its sign), `districts` (the zone's districts with kind, level and radius, when they change).

### 7.3 Synced state

A zone's `bugs` (id, def, spot), an animal's genes and young flag, an apiary's public state (the queen's species and cycles left, whether she works and why not), a table's plates, the world's museum list and cafe trend, a villager's job level.

### 7.4 Refusal reasons (new)

`no_flower`, `banner_close`, `wrong_station`, `young`, `not_loved`, `museum_has`, `bug_gone`, `no_lure`, `level_wait`.

## 8. Host (`packages/host`)

Codex and ledgers sent to their character; districts sent on change; bug spawns per zone; dev presets: `genetics`, `bees`, `artisan`, `town` (a workshop and districts), `museum`, `ark`.

## 9. Server and database

Nothing new: everything is in the world and character saves.

## 10. Visual design and art

### 10.1 The look of life

Life has warm, busy light: honey gold (`warm`), leaf green and petal pink, never the glow blue of magic. Every machine that works breathes a little (a keg's bubble, a jar's steam, a hive's bees).

### 10.2 The Overgrown Ark

New drawings, not ramp swaps (D-286): arkwood deck planks and hull with 3 or 4 top variants, green glass beds, overgrown soil, waxen comb floors and walls for the Hive Halls, seed-drawer walls for the Vaults, and seeded scatter decor per ring (fallen leaves and pots in the hothouses, clover and dandelions in the meadow, reeds and stones in the glade). Rooms below are dimmer and warmer (D-269's `look`).

### 10.3 Set pieces (pixelfx)

Baked with `pnpm fx:bake`, recolored to the palette (D-064): `fx.species_bred` (a new species sprouts), `fx.queen_crowned` (a queen made), `fx.workshop_open` (a workshop's first ledger), `fx.district_formed` (a district forms or levels), `fx.museum_set` (a museum set complete), `fx.hive_mother_calm` (the Hive Mother soothed).

### 10.4 Engine particles and motion

Bees: a few `fx.bee` sprites circle a working hive and fly to its flowers, none when she waits. Bugs: one frame each, moved by the engine (a flutter, a hop, a crawl). Pollen puffs from the Bellows, steam from the steamer, smoke from the smoker. Fewer with less motion asked for.

### 10.5 Checklist

Every new sprite drawn in Dotquill in its PR; the Ark's rings and the six set pieces reviewed by the owner before their rows merge (as D-242).

## 11. Client

### 11.1 Screens and HUD

The Analyzer's and a seed's lines (stats as pips, traits named, `?` unknown); the apiary screen (princess, drone, frames, output, the queen's cycles and why she waits); the animal panel with genes and coat; the cutting board as a station; signature naming; the job board's levels and the tool a level asks for; the workshop sign with its kind and ledger; the banner screen and a district overlay (its radius and level) in build mode; the cafe's plates and staff; the codex book; the museum's displays and sets; the bug net's aim; the void table's line in the fishing panel.

### 11.2 Zones

The Ark like the other islands; its dungeon floors.

## 12. Input on the three platforms

Nothing new beyond the use button: catching, clearing, loving and donating are the use button on their target on every device. The district overlay rides on the network overlay action (D-212) in build mode.

## 13. Acceptance tests

Numbered after v0.7's 334. S: sim unit test. H: host integration test. C: content validation. P: Playwright.

**Stage A, Genetics**

335. S: crop sticks between two ripe crops of one species sprout a child with the parents' average stats, each up by one at the up chance, never below the lower parent.
336. S: a cross whose condition holds sprouts its result at its chance; one whose condition fails does not.
337. S: a seed's genome changes its stage times, its yield and its thirst as call 24 says.
338. S: seeds of different genomes do not stack; every plain seed has the plain genome.
339. S: an Heirloom Charm gives the higher stat; a mutation vial adds its points and spends a charge.
340. S: a resource crop of each tier grows from its infused seed and its essences make the material.
341. C: every cross, resource seed and bee species is reachable from the starter island.

**Stage B, Bees**

342. S: a princess and a drone become a queen who works only while her conditions hold, and her lifespan does not run while she waits.
343. S: a queen at the end of her life leaves one princess and her drones, each with one allele per gene from each parent.
344. S: a bee mutation happens at its chance only where its condition holds; the skysilver bee needs the Storm Belt.
345. S: frames change combs and wear out into their wood.
346. H: an apiary keeps working through banked time, and nothing is lost while the world is empty.

**Stage C, Ranch, artisan and kitchen**

347. S: two loved animals of a kind in a barn with room have a baby at 6:00 with genes from both; the cooldown holds.
348. S: an artisan good keeps the stars of its input and the cask adds a star every 3 days up to 3.
349. S: mastery stars come at 10, 30 and 60 cooks and shorten the time; a signature name is filtered.
350. S: a meal, a drink and a dessert hold their buffs at once.
351. S: rich farmland grows faster and forgives one missed watering a day.

**Stage D, Town**

352. S: a villager's job levels at its steps, and level 4 waits for its tool.
353. S: a workshop with its stations and sign works its lines from the room's chests and the storehouses, and writes a ledger at 6:00.
354. S: a district banner forms a district from the points within its radius, and its bonus applies inside only.
355. S: a staffed server serves guests; a staffed cook cooks a menu dish when it runs out; plates keep a table free until cleared.
356. S: a critic visits from rating 4 and a trend dish pays more.

**Stage E, Collections**

357. S: the codex opens an entry on first holding or meeting, and a set rewards its character once.
358. S: the museum takes one of each thing in its wing; a set complete gives the world its reward.
359. S: bugs spawn by their conditions near players, a catch follows its chance, and a frozen zone has none.
360. S: void fishing gives the void table only at night off the edge with a lure.

**Stage F, The Overgrown Ark**

361. S: a cross lock opens to its species or both parents within 4 s; a honey door opens and takes nothing.
362. S: the Hive Mother's shield falls with three wards quiet; Hollis is freed when the pod room's cross sprouts.
363. C: the Ark walks from its dock to every area and dungeon room with what it and the Blooms before give, with 20 areas, 4 landmarks, 3 camps, 6 puzzles and three floors.

**Stage G, Capstones**

364. S: the three chapter capstones count as 5.17 says.
365. S: the scripted solo run goes on from the first bud: a crossed species, a skysilver bee, a perfect-trait animal, a tier 4 resource crop, a workshop's ledger, a district of each kind, a five-star cafe, a museum set, and the Ark explored with Hollis freed and the Hive Mother soothed with Assist off.
366. C: the Ark's natural blocks have 3 or 4 top variants, its rooms name decor, and every set piece of 10.3 is in the atlas.

## 14. Performance checks

- 40 apiaries with working queens and 100 crop sticks add under 1 ms to a tick and keep a banked hour under budget.
- Bug spawning with 8 players keeps the tick under budget; at most 12 bugs per player near them.
- `districtsOf` over a home with 400 qualifying pieces runs in under 1 ms after a change.
- 10 workshops working keep the tick under budget.
- Building the Ark's zone takes under 10 ms.
- The load island gains an apiary row, a crop stick field, two workshops and a farm district.

## 15. Build order

One PR each, in this order. Each stage ends with a deploy that is fun on its own. Art is drawn in the PR that adds its content.

| # | Stage | PR | Contains | Passes |
|---|---|---|---|---|
| 0 | A Genetics | Content and sim | The genome, crop sticks, crosses, the Analyzer, traits, seeds with genomes, Sorrel, the Canopy cap of 32 (D-277) | 335 to 338 |
| 1 | | Content and sim | Resource crops, the Seed Infuser, the Alchemy Bench, vials, charms | 339 to 341 |
| 2 | | Client | Seed lines, the Analyzer, crop sticks and children on screen, the bench | |
| 3 | B Bees | Content and sim | Bee genomes, species, wild hives, the scoop, apiaries, frames, the hand centrifuge, Clover | 342 to 346 |
| 4 | | Client | The apiary screen, bees in flight, combs | |
| 5 | C Ranch, artisan and kitchen | Content and sim | Animal genes and babies, the truffle snuffler, artisan machines, Brie, cooking v2, prep, mastery, compost and rich soil | 347 to 351 |
| 6 | | Client | The animal panel, artisan screens, the new stations, signatures | |
| 7 | D Town | Content and sim | Job levels, workshops, storehouses, ledgers, districts, the cafe's staff, trends, critics and plates | 352 to 356 |
| 8 | | Client | The job board's levels, signs and ledgers, banners and the district overlay, the cafe | |
| 9 | E Collections | Content and sim | The codex, the museum and wings, bugs and the net, terrariums, void fishing, small decor, the Archivist | 357 to 360 |
| 10 | | Client | The codex book, displays, bugs on screen, decor | |
| 11 | F The Overgrown Ark | Island and dungeon | The surface, the three floors, its pieces, the Seed Warden, the Bellows, Hollis, the Hive Mother, weapons, the chapter | 361 to 363 |
| 12 | | Client | Its pieces, the Bellows' shots, the wards, the Ark's look | |
| 13 | G Capstones | | The three chapter capstones and the Collections chapter | 364 |
| 14 | Wrap-up | | Load checks, the solo run from the first bud, balance pass, changelog, the owner's visual review (14a: the performance checks of section 14 with the load island's life corner, and test 366; 14b: the solo run, which found eight gaps fixed with it, D-313; the balance pass, the changelog and the measurements, D-314) | 365, 366 |

Rows will split when they are built, as in v0.4 to v0.7. About 25 to 30 PRs in all.

All rows are built (PRs #309 to #323). What is left for done (section 16) is the owner's: the visual review of the Ark's rings and the set pieces, the playtests on the live site and the Android build, the load budgets and the phone check of section 14 on a quiet machine (D-314), the drawings and bakes listed in section 17, and opening the v0.9 hardening pass.

## 16. Definition of done

All acceptance tests pass in CI. The owner has reviewed every ring of the Ark and every set piece in preview and in play. The solo check (the scripted run from the first bud) and a playtest succeed on the live site and on the Android test build, solo and with four players. The draw calls stay under 60 at 1920x1080.

## 17. Open after this spec

- Names and lines of Sorrel, Clover, Brie, the Wandering Archivist, Hollis, the Seed Warden and the Hive Mother (drafts for the owner).
- Where the festivals not yet built go: Lantern Night, Hollow Eve, Frostlight and Starfall, and the small events (bake-off, building bee, market day).
- Whether villagers should have pairwise friendships and shared scenes (chapter 10's slice of life) in v0.9 or a later polish milestone.
- The v0.7 art still waiting for Dotquill and pixelfx (v0.7 spec, section 17) is drawn alongside v0.8, in its own PRs.

### Art waiting for pixelfx

pixelfx was not at hand while these rows were built (a bake needs a pixelfx checkout by hand, D-064), so the six set pieces of 10.3 are not baked yet. Each takes its id when it is baked, and the client plays it in place of what stands in today.

| Set piece | What stands in now | What the bake should be |
|---|---|---|
| `fx.species_bred` (not in the atlas yet) | the creature shockwave over the crop sticks with a ring of petal glints, and a toast | a sprout bursting up from the sticks in leaf and petal |
| `fx.queen_crowned` (not in the atlas yet) | the apiary screen shows the queen | a small golden crown rising over the apiary with circling bees |
| `fx.workshop_open` (not in the atlas yet) | the ledger shows on the sign | the sign's ledger opening with warm sparks |
| `fx.district_formed` (not in the atlas yet) | the creature shockwave over the banner with a ring of glow glints, and a toast | a banner unfurling with a ring of light in its district's color |
| `fx.museum_set` (not in the atlas yet) | a toast | a ring of glints rising from the displays of the set |
| `fx.hive_mother_calm` (not in the atlas yet) | the Keeper's soothing, as every Keeper's | honey light settling over the Hive Mother as she calms |

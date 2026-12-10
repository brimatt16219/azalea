# 07. Farming and Island Life

## Farming basics

- Till grass or dirt with a hoe to make farmland. Plant seeds. Crops need water each day (rain counts, sprinklers automate) and grow in stages on the scheduled-event queue.
- Crops are seasonal. Out-of-season crops rest outdoors: they keep their stage and never die. Greenhouses (a room roofed with glass, D-078) and Evergrowth Soil ignore seasons.
- Fertilizers: speed (5 tiers, echoing Chrysanthemum: 1.1x to 2x) and quality.
- Harvest gives produce with **quality** 0 to 3 stars from soil quality, fertilizer, Farming level and seed stats.
- Trees: fruit and nut trees, tappable trees (sap, resin), Heartwood variants per biome.
- Farm gear carried over from Chrysanthemum: sprinklers, scarecrows (crows exist, but only steal from unwatched fields during the day, never offline), composters, lawnmower-style harvesters, garden pins, aqueducts.

## Flowers (the Chrysanthemum crossover)

- Flower species have a **type** (Blaze, Tide, Grove, Frost, Storm, Lunar, Solar, Fairy, Shadow, Arcane, Stellar, Zephyr) and a **rarity** (Common to Prismatic).
- Flowers can roll **mutations** at harvest: Golden, Rainbow, Giant, Moonlit, Frozen, Scorched, Wet, Shocked, Windstruck. Weather, season and nearby gear (fans, vials) shift the odds.
- Flowers are decor, gifts, sell items, cooking and brewing ingredients, and the raw material of **essences** (by type), which feed Florabinding, enchanting and alchemy.
- The Floral Codex is one section of the larger Codex.

## Crossbreeding and seed stats (engine 6)

Inspired by Agricraft and Chrysanthemum's crop sticks.

- Every seed carries a **genome**: `growth`, `yield`, `hardiness` (each 1 to 10) plus up to 2 **trait** genes (for example Frost-hardy, Twin Harvest, Luminous).
- **Crop sticks** placed on empty farmland between two mature parents may sprout a child:
  - Same species: child stats are the parents' average plus a small upward roll.
  - Different species with a defined cross: chance to produce the new species (mutation table is content: `{a, b, result, chance, condition?}`).
- A **Seed Analyzer** reveals stats. Unanalyzed seeds show "?".
- No weeds: crop sticks with no ripe pair simply wait (D-276).

## Resource crops

Inspired by Mystical Agriculture.

- Tiered **essence crops** grown from seeds crafted by infusing a base seed with a material: tier 1 (dirt, wood, stone), tier 2 (copper, tin, clay), tier 3 (iron, sap, honey), tier 4 (skysilver, umbrite), tier 5 (starmetal, realm materials).
- Harvests give essence items, 8 of which craft the material. Slow by design, strong when automated, a Life branch route to materials that the Tech branch gets by ore processing.

## Animals, pets and bees

- **Barn animals:** cluckers (eggs), woolies (wool), moo-ffins (milk), truffle snufflers, cloud koi ponds. Need housing, feed and affection. Product quality follows affection.
- **Pets:** one active pet per player follows them, each with a small helper perk (finds items, carries a few slots, lights the dark).
- **Bees:** hives produce combs by species. Combs centrifuge into honey, wax and a species resource (for example Copper Bee combs give copper flakes). Bees need specific flowers nearby, which ties them to the flower system.
- **Genetics:** animals and bees use the same genome engine as crops.
  - Animal genes: yield, speed, temperament, coat variant (cosmetic, rare colors).
  - Bee genes: productivity, lifespan, flower preference, climate tolerance, and species mutation by pairing (Forestry style, for example Meadow x Stone gives Copper Bee at 12 percent).
- Breeding needs a love item per species and a cooldown. Population caps per building keep tick cost bounded.
- Bees are full Forestry with cozy limits (D-275): a queen ages only while she works and always leaves a princess and drones, so a line never dies out.

## Cooking (a pillar system)

Food is central to Azalea: it powers the player, pleases villagers, anchors festivals and gives every crop, fish and animal product a purpose.

### Freeform ingredient cooking

- Every ingredient has **food properties**: a food group (grain, vegetable, fruit, protein, dairy, sweet, spice, fungus, flower), flavors (savory, sweet, sour, bitter, spicy, fresh) and quality stars.
- Any valid mix of 1 to 5 ingredients in a station produces a dish. The dish's healing, buffs and star rating are computed from the ingredients' properties and the station.
- **Named recipes** are specific combinations (by item or by group) that produce a better, named dish. Cooking a matching mix for the first time discovers the recipe and adds it to the cookbook. Hints come from villagers, festivals and tasting other players' food.
- Mixes that match nothing make a plain but usable "hearty stew" or "mixed salad", never a wasted failure.
- Stations change the result: pot (soups, stews), skillet (fried), oven (baked), mixing bowl (cold dishes), smoker, grill, steamer, dessert bench, drink bar.

### Buffs

- Meals grant 1 to 3 timed modifiers (mine speed, luck, move speed, max health, fishing bite rate, magic regeneration). One meal buff set at a time, plus one drink and one dessert.
- Flavor balance and ingredient quality raise buff strength and duration. Spices shift which buff a dish gives.

### Variety hearts

Inspired by Spice of Life.

- Each distinct dish eaten for the first time is recorded in the character's food journal.
- Milestones at 10, 25, 50, 80, 120, 170 and 230 dishes grant permanent bonus hearts.
- Makes the whole cookbook worth cooking, alone or together, and rewards trading dishes with friends.

### Prep and soil (v0.8, D-202)

Inspired by Farmer's Delight. A **cutting board** and a knife add a prep step (sliced, minced) that some dishes ask for and that adds a star to a dish's ingredients. **Rich soil** comes from a compost heap left to ripen, and crops on it grow faster and never thirst for a day. Straw is cut from wheat and rice.

### Connected kitchen

Inspired by Cooking for Blockheads.

- Counters, pantry cabinets, fridge, sink, spice rack and cooking stations placed adjacent form one **kitchen**.
- Any station in a kitchen shows everything that can be cooked from all connected storage, with missing ingredients listed.
- The sink supplies water. The fridge slows spoilage of prepared dishes kept for the cafe.

### Feasts and shared tables

- Lay a dining table with 3 to 8 different dishes to make a **feast**. Everyone who sits gets a long combined buff, and seated villagers gain friendship.
- Picnic blankets work anywhere, including on other islands.
- Festival potlucks: each player (and villagers) brings a dish, and variety raises the festival score.
- **Dish mastery:** cooking a recipe repeatedly earns mastery stars (faster, chance of a bonus portion). At 3 stars the player may rename their version as a signature dish, shown on cafe menus.
- Every villager has favorite and disliked dishes, discoverable through chat.

### The cafe

- A player-built restaurant, unlocked by the cafe license and the villager Basil. Any room with a counter, tables and a connected kitchen can be registered.
- **Service hours** are started by ringing the bell. Villagers and visiting guests arrive, sit and order from the menu the players set.
- Light time-management play: take orders, cook (pre-cooked dishes in the fridge count), serve, clear. Works on touch with tap-to-do tasks.
- Staff: villagers can be assigned as servers or cooks, so a solo player can run it. Friends can take roles.
- Rewards: Pels, cafe rating (1 to 5 stars), rare ingredients from pleased regulars, friendship, recipe hints.
- Menu trends rotate weekly (a soup week, a dessert craze), and critics visit at higher ratings.
- Demand scales with player count and island rating. Closing early has no penalty.

### Pottery and craft minigames

Short, optional, hands-on minigames that raise the quality of what is made. Skipping them gives base quality.

- **Pottery wheel:** shape clay by holding and releasing along a guide curve. Makes pots, plates and vessels for the kitchen, bonsai pots and storage jars.
- **Forge hammering:** timed taps on glowing spots when forging tool heads.
- **Weaving:** a simple pattern-matching loom for cloth, rugs and banners.
- All work with one input type and have an easy mode.

## Artisan goods

Stardew and Farmer's Delight depth.

- Keg (wine, juice, mead), preserves jar, cheese press, loom, oil press, mill (flour, sugar), drying rack, aging cask (raises quality over days), smoker.
- All are processors in the recipe engine with long durations, so they benefit from banked time.
- Artisan goods are the main Pel income for farmers and inputs to high-tier cooking and brewing.

## Bug catching (v0.8, D-202)

Inspired by Animal Crossing and Stardew Valley. A bug net catches about 40 bugs that come out by season, hour and weather, on flowers, trees, water and rocks. Bugs go to the codex and the museum, sell at the crate, and live in a terrarium a player places at home. Rare bugs come out only in a region's sky or on a biome island.

## Fishing

- Rod, bait, tackle. A short timing minigame that works with one input on every platform.
- Locations: ponds on the island, **cloud fishing** off the island edge (sky fish, drifting debris, bottled notes), **void fishing** at night or in the Underside (strange loot, relic fragments).
- Fish vary by season, weather, time and zone. Crab-pot equivalent: cloud nets.
- Fishing derby is a festival minigame.

## The Codex and the Museum (engine 7)

- **Codex** (per character): pages for items, crops and flowers with mutations, fish, creatures, relics, recipes, villagers. An entry unlocks on first acquisition or encounter.
- **Museum** (shared building on the island): players donate one of each thing. Completing sets grants world rewards (decor, recipes, a villager).
- Set bonuses are small permanent modifiers for the world, so collectors help everyone.

## Economy

- Currency: **Pels**. Earned by selling at the shipping crate (paid each morning), trade orders, festival prizes and the market.
- **Order board:** villagers and passing caravans post requests (items, quality, deadline in days) for Pels, friendship and rare goods.
- **Sky caravans:** visiting merchants arrive on set weekdays and on Windy days with rotating stock. Stock scales with island rating.
- Sinks: villager shops, reforging, respec, island expansions, cosmetics, market tax.
- Prices live in `balance.ts`. Automation output has diminishing sell value per day per item (soft cap) so factories do not flatten the economy, while orders and the market reward variety.

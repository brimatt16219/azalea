# 06. Resources, Tools and Technology

## Something from nothing: the base resource chain

Every material traces back to the Heartwood Tree. The content reachability test enforces this.

| Step | Mechanic | Inspiration |
|---|---|---|
| Tree | Punch leaves for saplings and twigs (and rare silk moth cocoons), chop logs. Saplings regrow in 1 to 2 days. | Skyblock |
| Compost barrel | 8 units of plant matter (leaves, saplings, spoiled crops) become 1 dirt. Bridge dirt out, grow grass. | Ex Nihilo barrel |
| Grass | Breaking tall grass gives seeds and fiber. Fiber makes rope and the string mesh. | |
| Sieve | Place a block in the sieve, work it, receive a loot roll by block and mesh. Dirt gives pebbles, seeds, bone meal. | Ex Nihilo sieve |
| Pebbles | 4 pebbles craft cobblestone. | |
| Hammer | Cobble to gravel to sand to dust. Each sieves into different things. | |
| Rain barrel | Collects water in rain or by hand from clouds (bucket at the island edge). | |
| Crucible | Cobble over a heat source melts into magma. | |
| Stone spring | Magma next to water makes a renewable cobble source block. | Cobble generator |
| Clay, kiln | Dust plus water makes clay. Kiln fires bricks, glass, charcoal. | |
| Ore pieces | Sieving gravel, sand and dust with better meshes gives ore pieces. 4 pieces make an ore chunk. | |

Mesh tiers: string, flint, copper, iron, skysilver, starmetal. Each widens the loot table of each sievable block. Sieve loot tables are plain `LootTable` content with a mesh condition.

Fluids: water, magma, sap, milk, honey, brine, liquid starlight, Nectar tincture. Stored in barrels and tanks, measured in millibuckets (mb).

## Workstations

Hand crafting covers 2x2 simple recipes. Stations are tile entities with a `processor` component. Nearby chests (within 6 tiles) count as ingredient sources for manual crafting.

Core stations by Bloom: workbench, compost barrel, sieve, stone anvil, crucible, kiln, furnace, cooking pot, tool bench, loom, sawbench, foundry (multiblock), mechanical press, mixer, crusher.

## Modular tools (engines 3 and 5)

Inspired by Tinkers' Construct.

- Tools are assembled at the Tool Bench from parts: **head**, **handle**, **binding** (plus a **plate** for heavy tools). Parts are cast in the Foundry or carved at lower tiers.
- Tool kinds: axe, pickaxe, shovel, hoe, hammer, sickle, watering can, fishing rod, sword, spear, bow, staff.
- Each material contributes stats per part slot and one **trait**.

| Material | Head stat focus | Example trait |
|---|---|---|
| Wood | Low power | Regrowth: slowly repairs in sunlight |
| Flint | Cheap sharpness | Jagged: more damage as durability falls |
| Copper | Balanced | Conductive: bonus speed in rain |
| Bronze | Durable | Sturdy: chance not to use durability |
| Iron | Power | Magnetic: pulls drops |
| Skysilver | Speed | Featherweight: no slow when held |
| Livingwood | Arcana | Bloomtouched: repairs from Nectar |
| Starmetal | All-round high | Stellar: stronger at night |

- Tools gain XP with use and level up (max 10). Each level grants a **modifier slot**. Modifiers are applied at the Tool Bench with items: speed (redstone-like spark dust), luck (lapis-like azure shard), auto-smelt (ember core), area 3x3 (expander plate), silk touch (moth silk), reach, soulbound.
- Broken tools are never destroyed. They become "worn" (unusable) until repaired with their head material.
- `ToolInstance = { kind, parts: MaterialId[], xp, level, durability, modifiers: {id, level}[] }`

## Accessories and enchanting

- 5 accessory slots (unlocking over the Blooms): ring, charm, belt, cloak, trinket. Accessories grant modifiers (double hop, magnet range, glide time, fishing luck). Found in dungeons, bought from villagers, crafted in branches.
- **Reforging** at the anvil rerolls an accessory's minor prefix for Pels (Terraria style).
- **Enchanting** (magic branch): the Enchanting Lectern applies essence-based enchantments to armor and weapons using flower essences and Nectar. Enchant ids are modifiers with levels 1 to 3. An item holds up to 3.
- Armor: 3 slots (hat, top, boots) from v0.7. Armor is never drawn on the character: the wardrobe is the cosmetic layer, so looks never fight stats (D-240).

## Networks (engine 4)

One generic solver. A network is a connected set of nodes of one kind. Each tick group (once per second, not per frame) the solver computes supply, demand and storage and gives each consumer a satisfaction ratio from 0 to 1 that scales machine speed.

| Network | Unit | Conduit | Producers | Storage | Notes |
|---|---|---|---|---|---|
| Torque | TU | Shafts, gearboxes, belts | Hand crank, windmill, waterwheel, Perpetual Mill | Flywheel | Gale. Windmill output scales with sail count, height and weather |
| Spark | SP | Cables | Combustion, solar, lightning rod, steam turbine, Storm Engine | Capacitors | Tech branch. Dynamos convert Torque to Spark |
| Items | stacks/s | Belts (visible), ducts | Extractors | Chests | Filters, round robin, priorities |
| Fluids | mb/s | Pipes | Pumps | Tanks | |
| Archive | channels | Archive cable | Archive Core | Drives | See below |
| Nectar | NC | Wireless, via spreaders with line of sight | Generating flowers | Nectar pools | Magic chapter |
| Vitality | VT | Personal, bound to a character's Wellspring | Font | Wellspring | Magic chapter |
| Starlight | SL | Lens beams | Lightwells | Crystals | Magic chapter |

## Wind and kinetic automation (Gale)

- Windmill (multiblock: bearing plus sails), waterwheel (needs flowing water from a stone spring), hand crank.
- Machines: auto-sieve, auto-hammer, mechanical press (plates), mixer, crusher (ore pieces to dust, 1.5x yield), saw, fan (item processing: washing, drying, smelting depending on what it blows through), deployer (uses an item on a tile), harvester arm, mechanical crafter.
- Belts move visible items, with funnels, splitters and filters. Belts carry players too (fun).
- Designed to be watchable: machines animate and items are visible on belts.

## Spark power and processing (Tech branch)

- Generators: stirling (burns fuel), solar panel (day, weather aware), lightning rod (storms), steam turbine (multiblock), Storm Engine (capstone).
- Machines (faster, compact, upgradeable versions): pulverizer (2x ore), electric furnace, alloy smelter, centrifuge, compressor, enricher, fluid processor, charger.
- Multi-step ore processing ladders: 2x (pulverize), 3x (wash then smelt), 4x (chemical bath, needs fluids).
- Upgrade cards: speed, efficiency, capacity. Side configuration UI for input and output faces. Backpacks and chests take cards too: magnet, restock, feeding, compacting, sorting, filter (v0.6, D-208).
- **Cables and wires on poles** (inspired by Immersive Engineering): cables run on the ground inside a build; wires are strung between connectors on poles across the island and over sky, in three tiers joined by transformers (v0.6, D-205).
- Ducts and pipes with filters, plus wireless item and fluid links late.

## The Archive (storage network)

Inspired by Applied Energistics 2 and Refined Storage. Built in v0.10 Grand Works, on the Spark and signals of v0.6 (D-201).

- **Storage.** An Archive Core (uses Spark) and Drives holding Storage Cells (1k, 4k, 16k, 64k, each a number of item kinds and a total count). Terminals search, sort and take from the whole network. Importers and Exporters move items between the network and a machine's side. A Storage Bus exposes a chest or a drawer wall as part of the network.
- **Devices, not channels.** Every device (drive, terminal, bus, importer, exporter, assembler, emitter, access point) counts against its core's cap. Core tiers I, II and III allow 16, 48 and 128 devices, and a core is upgraded in place. Cable needs no routing; a casual player never plans channels (owner, D-201).
- **Autocrafting.** A Pattern Encoder writes a recipe (any station's, by engine 3) onto a blank pattern. Assemblers next to the network run crafting patterns; processing patterns send inputs to a machine and wait for its output. **Crafting cores** (a multiblock of storage and co-processor blocks around a core unit) plan and run jobs; more storage holds bigger jobs, more co-processors run steps at once. Ask the terminal for 64 of anything with a pattern and the network crafts every step, showing what is missing before it starts.
- **Its own resource chain.** **Echo quartz** grows on budding echo quartz blocks, found inside **fallen stars**: rare drifting islands that crash into a region's sky (a drift kind, D-162) and hold the four **inscriber presses**. A growth accelerator on Spark speeds the buds; echo dust in water grows seeds into crystals. The **inscriber** presses echo quartz, Tender's brass and spark dust into the three **circuits** (logic, reckoning and making) that every Archive part needs. Budding blocks never wear out, so the chain is endless and gentle (rule 5).
- **Wireless and emitters.** A wireless access point gives a wireless terminal a range (16 tiles, more with boosters); the terminal is an item that works anywhere in range. A **level emitter** sends a signal (chapter 06's signals) while a stock is above or below a count, and can ask for crafting on demand when it falls.
- Shared by the whole world. An access log shows who withdrew what, to keep co-op friendly.

## Multiblocks (engine 1 patterns)

A controller tile entity plus a `PatternDef` of required blocks by relative position. The engine validates on placement changes, shows a ghost overlay of missing blocks, and forms the structure.

Foundry (smeltery with casting), Great Kiln, Windmill, Steam Turbine, Storm Engine, Vitality Font tiers, Infusion Dais, Stargazing Observatory, the Orrery, Airship Dock, Portal Frames.

## Pocket rooms

- A Pocket Door block opens into its own small zone: 8x8, 12x12 or 16x16 interior by tier. Networks pass through wall ports (items, fluids, Spark, Nectar).
- The pocket ticks while the world is live, as if loaded. Used for hidden factories and for house interiors that are bigger on the inside.
- Limit per world scales with Blooms to protect the tick budget.

## Transmutation

Inspired by ProjectE, tuned to avoid trivializing the game.

- Items have a **Worth** value. Most raw and processed materials do. Unique, quest, living and instanced items do not.
- The **Tome of Worth** (per character) learns an item the first time it is fed one.
- The **Exchange Table** burns items into stored Worth and creates learned items from it at a 20 percent tax (reducible to 5 percent with upgrades).
- Arrives late (Grand Works) and needs Spark and Nectar to run. It is a convenience for decorators and a sink for automation overflow, not a progression skip: an item must be obtained once to be learned.

## Kindred Shrines (creature essence farms)

Cozy take on mob farms.

- Defeating or befriending creatures fills an **Echo Jar** for that species (for example 50 encounters).
- A full jar placed in a Kindred Shrine on the home island manifests a friendly echo of the creature that periodically leaves its drops in the shrine's chest. No grinders.
- Runs on Vitality or Spark. Upgrades raise rate and rare drop chance. Boss echoes exist with very slow rates.

## Sky rails and airships

- **Rope bridge and zipline:** early links between nearby islands.
- **Sky-boat:** Gale, player-steered, carries 2 players and a small chest.
- **Carts and track (v0.5, D-148):** ready-made carts (engine, rider, cargo, hand) on track players lay anywhere on one island, the engine wound on Torque. **Sky rails (v0.6):** track between owned islands, stations with schedules (load until full, wait for time), signals, and villagers riding. Carts are simulated abstractly when no player is near (travel time only).
- **Airship:** Logistics capstone. A buildable multiblock hull with an interior pocket room, parks at an Airship Dock, carries the whole group and cargo to far islands and realms. Routes can be automated for cargo between docks.

## Sprout additions

### Resource orchards

Inspired by SkyFactory 4's resource trees. A planned alternative to random sieving.

- At the Grafting Bench, combine a Heartwood sapling with a material sample to make a **grafted sapling**: claybark, flintthorn, sandwillow, and from Hearth onward copperleaf, tinbirch, ironwood, then higher tiers per Bloom.
- Grafted trees grow slowly and bear **resin fruit** or drop special leaves that process into the material (4 copper resin make 1 ore chunk).
- Each tree species has a soil and neighbor preference (clay near water, iron away from other metal trees), which makes orchard layout a small puzzle.
- Grafting a tier needs one sample of the material first, so sieving or exploration still finds things first and orchards scale them.
- Trees use the growth and genetics engine, so later they can be crossbred for yield.

### Sky nets and drift catching

- Nets placed on the island edge catch **drift**: twigs, seeds, cloth, crates, bottled notes, occasionally a mystery pod. Rate depends on wind and on which edge faces the current.
- A visible stream of small objects floats past the island, so the edge is always worth watching.
- Tiers: twine net, silk net, wind-funnel (Gale), collector arm (Canopy). When the island sails, drift tables change by sky region.

### Tiny helpers

- **Silk moths** live on leaves and spin silk. **Compost worms** in a barrel double its speed. **Pebble crabs** slowly turn gravel into sand. **Dew bugs** fill a rain barrel overnight.
- Helpers are tile-attached creatures with a small upkeep (a leaf, a crumb). Helper slots grow with Blooms and licenses.
- One starter pet arrives at the first Blooming.

### Bonsai pots and compressed blocks

- **Bonsai pots** hold any sapling or small crop as a tiny decorative plant that still grows and can be harvested in place at reduced yield. Hopper-style output for early passive wood and fruit.
- **Compressed blocks:** 9 of cobble, dirt, gravel, sand or dust compress into 1, up to 4 tiers. Used for dense storage, building variety and some recipes (a tier 2 compressed cobble is a furnace core).

### Mystery pods

- Rare pods from drift, satchels and sieving. Opening one rolls a surprise: a shower of seeds, a temporary rainbow, a dancing scarecrow, a picnic that spawns food, a swarm of butterflies that boosts flowers, a harmless gust that scatters loose items.
- Never destructive. Outcomes are content with a weight and a Bloom requirement.

## Hearth additions

### Storage tiers

- Chest tiers: wood (18), copper (27), iron (36), skysilver (54). Upgraded in place without emptying.
- **Drawers** hold a large amount of one item type with a visible icon, ideal for sieve outputs. Drawer controllers link a wall of drawers into one inventory.
- Backpacks (license gated) add inventory rows. Labels and color tags on any container.

## Gale additions

### Moving contraptions

Inspired by Create.

- **Glue** binds a set of blocks into a contraption attached to a **bearing** (rotates), **piston** (slides), **pulley** (raises and lowers). Carts are ready-made, so there is no cart assembler (D-148).
- Uses: elevators, drawbridges, hidden doors, rotating sail towers, drill carts that mine a stone spring wall, harvesters on a sliding gantry over a field.
- Contraptions run on Torque. While moving they are a single entity with a collision shape. Block count limit per contraption protects the tick budget.
- Players and villagers can ride them.

## Canopy additions

### Signals and logic

- **Sensors** (container fullness, time, weather, player near, network supply, crop ready) emit a signal from 0 to 15.
- **Wire**, gates (and, or, not, compare), latches, timers, counters.
- **Actuators:** toggle machines, switch belt directions, open doors, play notes, trigger contraptions.
- **Program cards** for golems and deployers: a short visual list of steps (if signal, then do).
- A wire overlay and an in-world probe make circuits readable. Signals are evaluated once per second on the network tick.

### Void quarry

Inspired by void miners.

- A late Grand Works multiblock built on the underside edge of the island. It draws raw ore from the void using a large Spark supply.
- **Lenses** tint the output toward chosen materials. Tier determines which ores are possible.
- Slow, expensive and endless: the skyblock answer to infinite ore, and the main consumer for big power builds.

### Realm weaving

Inspired by RFTools Dimensions and Mystcraft.

- At the Loom of Realms, combine **trait pages** (biome, weather, dominant resource, creature set, time of day, size) into a woven realm: a small custom zone reached by portal.
- Pages are found in ruins, delves and the Underside, or crafted from samples.
- Each woven realm has an upkeep in Spark or Nectar while anyone is inside. If upkeep lapses, the portal closes and the realm sleeps (nothing is lost).
- Cap of 3 woven realms per world. Good for themed farms, private gardens and build spaces.

## Balance guardrails

- Each automation tier is roughly 3x the throughput of the previous one at 3x the setup cost.
- Manual methods always remain viable for small needs.
- Machines never run on a totally empty world except through capped banked time.

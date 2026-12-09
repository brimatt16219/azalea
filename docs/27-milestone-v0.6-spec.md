# 27. Milestone v0.6 "Spark and Signals": Build-Ready Spec

Prerequisite: v0.5 "Gale" is merged (`26-milestone-v0.5-spec.md`). This spec follows the same layout and only describes what v0.6 adds or changes. Anything not mentioned works as in v0.5.

Status: **hardened draft, waiting for owner approval.** Nothing in here is built until this document is merged. Section 1 lists the calls the owner should look at first. The ones marked **owner** were answered by the owner in the hardening pass (2026-12-08).

All numbers are starting values. They live in `packages/content/src/balance.ts` (rules) or in content definitions (per item, machine, villager, island, creature), never inline. Villager names, personalities, likes and lines are drafts for the owner to rewrite, as in v0.4 and v0.5.

## Goal

Spark and Signals opens Bloom 4, Canopy, on its tech side. The island gets electricity. A dynamo turns a windmill's Torque into Spark, and then come stirling generators, solar panels, a steam turbine and finally the Storm Engine. Spark runs in cables along the floor and on wires strung between poles across the island. Powered machines double, triple and quadruple what an ore chunk gives. Ducts and pipes move items and fluids out of sight, and signals tie it all together: a sensor sees a chest is nearly full, a gate decides, and a belt turns around. Carts learn to run on their own, between stations, on a schedule, and villagers ride them to work.

An old works drifts in the Home Skies: **the Silent Foundry**, the Tender's workshop of machines, dark since the sky broke. Bring Spark to its dead machines, wire its doors, find a machinist asleep in a stalled lift, and calm **the Overseer**, the great automaton still trying to run a line that stopped long ago.

Around it, four small things that make every day kinder: **each friend gets their own roll from every dungeon chest**, a **minimap and an atlas** with pins, **upgrade cards** for backpacks and chests, and **worlds that play with no network at all**.

**Done when (roadmap):** a logic-controlled ore line runs with no player input, and a local world works with no network. Target length of what v0.6 adds: **30 hours or more alone** (owner), less with friends, about a third of it on the Silent Foundry.

The owner chose (2026-12-08): the Archive (the Applied Energistics style storage network) stays in v0.10 and is expanded there (D-201); of the systems researched for the owner, wires on poles, backpack and chest upgrades, the minimap and atlas, and loot for each player come in v0.6, and the rest go to v0.7 and v0.8 (D-202); no rail lines between islands in v0.6; Spark joins Torque through a dynamo; cables and wires both; Volt, Cog and a rescued villager; a new tech island; signals as chapter 06 writes them; blueprints saved, placed and shared; offline worlds kept in v0.6 as a track; a milestone longer than v0.5.

## 1. Calls made in this pass

| # | Question | Answer in this spec | |
|---|---|---|---|
| 1 | Where the Archive (AE2) goes | **It stays in v0.10 Grand Works, expanded**: storage, autocrafting, its own resource chain (echo quartz and the inscriber), wireless terminals and level emitters, and a device cap per core tier, no channels per cable. Chapter 06 is updated now; nothing of it is built in v0.6 | **owner**, D-201 |
| 2 | Systems added from research | **v0.6:** wires on poles, backpack and chest upgrade cards, the minimap and atlas, loot for each player. **v0.7:** rituals with pedestals, gem sockets and loot rarity. **v0.8:** bug catching, the cutting board and rich soil, small decor | **owner**, D-202 |
| 3 | Loot for each player and the dungeons already built | **Every dungeon and island chest, old and new, gives each character their own roll once.** Small keys and the Keeper's key stay the group's. A chest looks open to whoever has opened it and shut to a friend who has not | **owner**, D-203 |
| 4 | Lines between islands (roadmap, D-148) | **None in v0.6.** Stations, schedules, rail signals and villagers riding come on home only. Cargo between far islands waits for the airship (v0.10) | **owner**, D-204 |
| 5 | Spark and Torque | **Spark is its own network on engine 4, and a dynamo turns Torque into Spark.** Torque machines keep working beside it | **owner**, D-205 |
| 6 | How Spark travels | **Both cables and wires.** Cables run on the ground for short runs inside a build; wires are strung between connectors and poles for long runs. Three tiers (copper, iron, skysilver), joined by transformers | **owner**, D-205 |
| 7 | Villagers | **Volt** (Sparkwright) and **Cog** (Logician) from the roster, each arriving when the island uses what they teach, and **Nell**, a machinist rescued from the Silent Foundry (D-152) | **owner**, D-206 |
| 8 | Where the rescue is | **A new tech island, the Silent Foundry**, anchored in the Home Skies, as big as the biome islands with a dungeon of three floors and a Keeper of its own | **owner**, D-206 |
| 9 | Signals | **Chapter 06 as written:** sensors (0 to 15), wire, gates (and, or, not, compare), latches, timers, counters, actuators, a wire overlay and a probe, evaluated once a second | **owner**, D-207 |
| 10 | Blueprints | **Save, place and share:** save a region in build mode, place it as a ghost on home, fill it by hand (blocks put into a ghost cell count), share it by a code | **owner**, D-207 |
| 11 | Offline worlds | **Kept in v0.6, as a track beside the stages** (like the platform track of v0.3). Upload to an online world included | **owner**, D-207 |
| 12 | Length | **30 hours or more alone**, in seven stages | **owner**, D-207 |
| 13 | Spark units and the solver | **SP per second, solved on change like Torque** (D-155): a network's supply, demand and stores give every consumer a share from 0 to 1. A network also has a **throughput cap**, the lowest tier of any cable or wire in it, so a big base needs better wire, never a puzzle of routes | D-205 |
| 14 | Wire tiers | **Copper** 256 SP/s and 12 tiles a span, **iron** 1,024 SP/s and 16 tiles, **skysilver** 4,096 SP/s and 24 tiles. A **transformer** joins two networks of different tiers and passes up to the lower cap | |
| 15 | What a wire may cross | A span may cross anything, open sky included, between two connectors within its length and in view of each other at their height (no solid block on the line). Nothing ever walks into a wire, and breaking a connector drops its spool | |
| 16 | Generators | **Dynamo** (16 TU to 32 SP), **stirling** (burns fuel, 40 SP), **solar panel** (16 SP in clear daylight, 8 in cloud, 0 at night and in rain), **steam turbine** (a multiblock, 256 SP), **Storm Engine** (the capstone multiblock, 1,024 SP, doubled in rain). Capacitors store | |
| 17 | Spark machines | Pulverizer, electric furnace, alloy smelter, washer, chemical bath, centrifuge, compressor, electric sieve, charger. And the four Torque machines left from v0.5: mixer, deployer, harvester arm, mechanical crafter | |
| 18 | The ore ladder | **1x** smelt a chunk; **1.5x** crusher (Torque, v0.5); **2x** pulverizer; **3x** washer (water); **4x** chemical bath (brine). Each step takes a chunk; none needs the one before, so a player picks the step they can afford | |
| 19 | New materials | **Steel** (alloy smelter: an iron ingot and two coal or charcoal), the Hearth tier chapter 05 lists but never built, now the machines' frame metal. **Brine** (the mixer: water and salt; salt from sieving sand with an iron mesh). **Conductive alloy** (alloy smelter: copper and **spark dust**, sieved from dust or spun out of it in the centrifuge) for wires and processors | |
| 20 | Upgrade cards | **Machines:** speed (+50 percent speed, +100 percent Spark), efficiency (-30 percent Spark), capacity (a larger internal buffer of input and output). Up to 3 cards a machine. **Backpacks and chests:** magnet, restock, feeding, compacting, sorting, filter (owner pick, D-202) | |
| 21 | Side configuration | A Spark machine's screen sets each of its four sides to input, output, both or off. A duct or funnel follows it. The default is input on the back and top, output in front | |
| 22 | Ducts and pipes | **Ducts** carry items, **pipes** carry fluids, hidden under nothing (they are tile entities a player can stand on, like track). An **extractor** pulls from a container, a duct carries to the nearest container that accepts, then round robin. **Filters** (an allow or deny list of up to 9 items or tags) and **priorities** (-3 to 3) on any duct end | |
| 23 | Tanks | A tank holds 16,000 mb of one fluid; tanks stacked on each other join, up to 8 high. A pump on a water block draws 500 mb a second on Spark (water is still, D-054, so a pump never empties it) | |
| 24 | Signals and the tick | A **signal network** is evaluated once a second (`balance.signals.everySec`), in one pass in order of distance from the sensors, never by tick. A loop of gates settles on its last value; a latch keeps its state between passes. Nothing in a signal ever destroys a block or an item | D-207 |
| 25 | What signals can move | Actuators: a machine on or off, a belt or duct reversed, a door opened, a note played, a lamp lit, a contraption's handle pulled, a track switch thrown, a station's train sent. Never a break or a place | |
| 26 | Carts on their own | **The Spark engine cart**: charged at a charging station on the Spark network, it runs a **schedule** with nobody aboard. The wound engine of v0.5 still needs a driver | |
| 27 | Schedules | A list of up to 8 stops on an engine cart: go to a station, then wait until full, empty, a time of day, a signal, or a number of seconds. A schedule loops | |
| 28 | Rail signals | A **rail signal** beside a track piece splits track into blocks; a train with a schedule waits at a red signal while the block ahead holds another cart. Hand-driven trains see the light but are not stopped by it | |
| 29 | Villagers riding | A villager whose path from home to work is longer than 24 tiles and passes within 6 tiles of two stations of one line takes the train: they walk to the nearer station, ride and walk on. Riding counts as walking for their schedule. A train full of villagers still runs its schedule | |
| 30 | Multiblocks | **Steam Turbine** (a boiler of 3x3x2 iron plating with a firebox, and a turbine shaft of 5 blocks) and the **Storm Engine** (5x5x4 of stormglass coils, skysilver frame and a heart), both patterns of D-077 with ghost overlays | |
| 31 | Blueprints and rule 5 | A placed blueprint is a ghost; it never replaces anything. Blocks a player places in its cells count toward it, and it shows what is missing. Removing the ghost touches nothing built | |
| 32 | Sharing a blueprint | **By a code.** A saved blueprint is stored on the server (`blueprints` table, chapter 03) and given an 8 letter code; any player can load a code into their own world. Blueprints hold blocks and tile entity kinds only, never items, contents or signs' text | |
| 33 | The Silent Foundry's place | An anchored island in the **Home Skies**, charted once Volt has arrived, reached by sky-boat like Mushroom Hollow. The first tech island; its machines are the Tender's and teach Spark and signals as puzzles | D-206 |
| 34 | How big | **Like the biome islands, with one more floor**: about 25 surface areas, four landmarks, three camps, six puzzles, a relic set, and a dungeon of **three floors** (the Assembly Halls, the Furnace Deep, the Overseer's Gallery) under it. A first full exploration of 3 to 4 hours alone | D-206 |
| 35 | Its new puzzle pieces | **Power sockets** (a door, a lift or a bridge works only while Spark reaches it, carried from a generator by cable the player lays), **logic doors** (open when a set of plates and levers give the right answer through gates the player wires) and **assembly arms** (moving hazards on a timer that a signal can pause) | |
| 36 | Its dungeon item | **The Charge Glove**, from the mini-boss **the Belt Wyrm** halfway: it throws a charge, like the Seed Sling's seed, that powers a socket for 10 s or stuns a mechanical creature. At home it powers a machine for 10 s with no network, once every 30 s | |
| 37 | Its Keeper | **The Overseer** (1,000 solo), a great automaton conducting assembly arms. It draws power through four pylons; a pylon whose cable is cut by the Charge Glove or by flipping its breaker drops its shield for a while. Soothed, it powers down gently, gives its trophy and **the Overseer's Cog**, and stays as a friend who hums in its gallery. It is not a Keystone Keeper: Canopy's Keystone comes with the Canopy capstone in v0.11 | D-206 |
| 38 | The rescued villager | **Nell**, a machinist, asleep in a lift cage stalled between the Furnace Deep and the Gallery; powered, the lift brings her up. A shop of upgrade cards and duct parts; services to overclock a machine for a day and to read a network | D-206 |
| 39 | The Canopy tab in v0.6 | **Two of chapter 05's twelve chapters: Spark, and Logistics and Signals**, plus a short **Silent Foundry** chapter. Their capstones are the Storm Engine and an automated ore line with a logic controller. The buds (at 4, 8 and 12 chapters) begin with v0.7, when chapters four and on can be done | |
| 40 | Villager cap | 28 by Blooms done (D-146's table). Volt, Cog and Nell make 27 with the 24 there are | |
| 41 | Festivals | **None new in v0.6.** The Canopy festivals come with the magic and life milestones | |
| 42 | Combat | **No new weapon slot** (D-071: after the fourth Blooming). Eight new weapons (four from the Foundry, two made with Spark, two from Nell and Volt) and five accessories, and seven new creatures, all on the Foundry | |
| 43 | Loot for each player, in detail | A chest's loot table and its fixed items are rolled and given **per character**, the first time each opens it. Small keys and the Keeper's key are given once, to the group, by the first opener. Items tagged `dungeon_item` or `map` are given per character too (a second map is harmless; D-171 already shares the layout). The world's `looted` count, used by completion, counts a chest once | D-203 |
| 44 | Minimap and atlas | A **minimap** in the HUD's top right (chapter 11), showing the zone around the player with friends, villagers, chests and pins. An **atlas** screen shows home and every island the world has discovered, each as drawn from its blocks, with pins. A pin is a cell, an icon of 12 and a label of 24 letters, either **mine** (up to 32 a character) or **shared** (up to 64 a world, anyone may add or remove) | D-208 |
| 45 | Backpack and chest upgrades | A worn backpack takes **2 upgrade cards**, a copper chest 1, an iron chest 2, a skysilver chest 3, a drawer none. Cards: **magnet** (backpack: drops within 4 tiles fly into the bag), **restock** (backpack: a hotbar stack that runs out is refilled from the backpack), **feeding** (backpack: below half health, eats the best food in the backpack, never a dish with a buff the player turned off), **compacting** (9 nuggets to an ingot, 9 ingots to a block, and the other 3x3 compress recipes), **sorting** (the container sorts itself when closed), **filter** (a chest takes only what its list allows from ducts and funnels) | D-208 |
| 46 | Offline worlds and the market | **An uploaded world is flagged and cannot list on the global market** (v0.12), as open question 2 in the decisions log proposed. Its characters, items and progress otherwise come across whole | D-209 |
| 47 | Where an offline world lives | In the browser's IndexedDB, or the app's storage in the shells. The **host runs in a Web Worker** with an in-memory transport and that storage (chapter 01), the same code as the server. The worker is built with the client, and the PWA caches everything a world needs to start with no network | D-209 |

## 2. Scope

In: the Spark network, its cables, wires on poles, transformers and capacitors; generators (dynamo, stirling, solar, steam turbine, Storm Engine); nine Spark machines and the four Torque machines left from v0.5; the ore ladder to 4x; steel, brine, salt, spark dust and conductive alloy; machine, backpack and chest upgrade cards and side configuration; ducts, pipes, pumps, tanks, extractors, filters and priorities; signals and logic (sensors, wire, gates, latches, timers, counters, actuators, the probe and the overlay); the network overlay for every network; the Steam Turbine and the Storm Engine; blueprints (save, place, fill, share by code); stations, schedules, the Spark engine cart, charging stations, rail signals and villagers riding, on home; the Silent Foundry with its dungeon of three floors, the Belt Wyrm, the Charge Glove and the Overseer; Volt, Cog and Nell; eight weapons, five accessories and seven creatures; loot for each player in every dungeon and island chest; the minimap and the atlas with pins; the Spark, Logistics and Signals, and Silent Foundry chapters of the Canopy tab; offline local worlds and upload.

Out (and where it goes): the Archive and everything AE2 (v0.10, D-201); lines between islands and sky rails (v0.10, with the airship, D-204); the jetpack (late traversal, chapter 09, v0.11); program cards for golems and deployers (v0.9, with golems); the research tree (v0.10); the Canopy buds and Blooming (from v0.7 and v0.11); rituals, gems and rarity (v0.7); bug catching, the cutting board and rich soil, small decor (v0.8).

## 3. World model

### 3.1 Save fields

The world save gains (all optional fields, so the save version moves only if a migration is needed; worlds are wiped at release anyway, D-073):

```ts
interface WorldStateV0_6 {
  /** Pins anyone in the world can see on the minimap and atlas (call 44). */
  pins: { id: string; zone: ZoneId; x: number; y: number; icon: PinIcon; label: string; by: CharacterId }[];
  /** Blueprints placed as ghosts on home: which, where, turned how. */
  ghosts: { id: string; blueprint: BlueprintRef; zone: ZoneId; at: Cell; turn: 0 | 1 | 2 | 3 }[];
  /** Set when an offline world was uploaded (call 46). */
  uploaded?: { at: string };
}
```

A character gains `pins` (their own, up to 32), and their backpack's instance data gains `cards` (up to 2). A tile entity's state may gain `cards` (a machine's or a chest's), `sides` (four sides, each `in`, `out`, `both` or `off`), `filter` (a list and allow or deny), `priority`, `signal` (a gate's or latch's state and inputs), `opened` (the characters who have opened a dungeon chest, call 43) and `schedule` (an engine cart's stops and the stop it is at, on the cart). A zone's carts gain `charge` (a Spark engine's stored SP) and `schedule`.

### 3.2 Zones

| Zone kind | New in v0.6 | Lifetime |
|---|---|---|
| `island` | The Silent Foundry, built from its map with the world seed when charted | Permanent; frozen when empty, caught up on entry (D-110) |

### 3.3 Found, not saved

Spark and fluid networks (rebuilt from their pieces on load and on change, as Torque is); the signal values of wires (gates and latches keep their state on their tile entity; the wire between them is worked out on the next pass); items in transit in a duct (a duct holds what is in it by tile, like a belt); villagers' rides (a villager mid-ride on a save is set down at the station they were heading for).

## 4. Engine extensions

- **Networks (engine 4).** Three new `NetworkDef`s on the same solver and the same `networkNode` component: `network.spark` (SP, with a throughput cap from the lowest tier of its conduits, call 13), `network.fluid` (mb per second, one fluid per network) and `network.signal` (values 0 to 15, its own pass, below). A conduit gains `tier` and, for a wire connector, `span` (the length a wire from it may reach). A transformer is a node that belongs to two networks and moves up to the lower cap from one to the other. Torque's solver is unchanged.
- **Wires.** A **wire** is not a tile entity: it is a pair of connector cells kept on both connectors' state (`wires: Cell[]`), drawn as a sagging line. `wire` is a player action with a spool in hand on two connectors; the host checks the tier, the length and the line (call 15). A connector's wires make it adjacent, for the solver, to the connectors at their other ends.
- **Machines with cards and sides.** A processor (D-056) may take `cards` (count by tier) and `sides`. Cards are modifiers of the machine (engine 8, D-062): `speed`, `efficiency` and `capacity`, read by the processor when a job starts. A duct, funnel or extractor beside a machine uses the side it touches.
- **Ducts.** A duct is a tile entity with a `duct` component (items) or a `pipe` component (fluids), joined by adjacency like a conduit. An `extractor` on a container's side pulls one stack every `extractSec` (2 s; 0.5 s with a speed card) and sends it along the duct network to the nearest container that accepts it by filter and priority, then round robin among equals. What is in transit travels at 4 tiles a second and is scheduled as one event per stack, not per tick. A container that becomes full holds the stack in the duct until there is room or another target appears.
- **Signals (engine 4, its own pass).** Pieces carry a `signal` component: `sensor` (with a `reads` kind), `wire`, `gate` (`and`, `or`, `not`, `compare` with a mode and a threshold, `latch`, `timer` with a period, `counter` with a target, `pulse`) or `actuator` (with an `acts` kind). Once a second the host evaluates every signal network touched by a change or holding a timer or a sensor: sensors read the world, values flow along wire with no loss, gates compute in order of distance from the sensors, actuators act on their target when their input crosses 1 (rising) or 0 (falling). A pure `evaluateSignals(zone, network)` in the sim is used by the host and by the content validator.
- **Multiblocks.** Two new `PatternDef`s (the Steam Turbine and the Storm Engine) on D-077's engine, with a `ghost` the client draws for the missing cells.
- **Blueprints (engine 1).** `BlueprintData` is a box of cells (up to 32 by 32 by 16) with a block or a tile entity kind each, plus the facings. A ghost is a placed blueprint: the sim answers which of its cells match and which are missing, and never changes a cell itself.
- **Stations and schedules.** A `station` is a track shape (D-157) that a train with a schedule stops on. A `rail_signal` is a tile entity beside a track piece that splits the track graph into blocks. `advanceTrain` (D-160) gains a driverless mode that follows the schedule's next stop by the shortest path over the track graph, taking junctions by the path (and throwing their switch as it passes), stopping at red signals and at its stop.
- **Per-character chests.** A dungeon fixture `chest` keeps `opened` (call 43). Opening rolls the chest's table with a seed of the room, the chest and the character, so a character always gets the same roll, and two characters different ones.
- **Minimap and atlas (client only).** The atlas draws each zone from the client's chunks, kept per zone in IndexedDB once seen, at one pixel a cell in each top's color. Nothing new is synced but the pins.
- **The local host.** The worker's transport (`postMessage`) and a `KvStorage` over IndexedDB (one record per chunk, chunk of tile entities and character, written in one transaction) implement chapter 01's `Transport` and `Storage`; `LocalWorkerConnection` implements the client's `GameConnection` over `postMessage`. The worker runs the same `WorldHost`, with dev tools off.

## 5. Content

### 5.1 Villagers (drafts)

| Villager | Role | Arrives when | Signature weapon | Sells | Services (3 and 6 hearts) |
|---|---|---|---|---|---|
| Volt | Sparkwright | A Spark generator has run (`count: spark_runs`) | Arc rod (staff, `chain`) | Cables, connectors, wire spools, capacitors, upgrade cards (speed and efficiency at 2 hearts) | Charge a capacitor full (once a day); tune a generator (+20 percent output for a day) |
| Cog | Logician | A duct has carried 100 items (`count: ducted`) | Gearwheel (dagger, `boomerang`) | Ducts, pipes, filters, signal wire, gates, sensors, stations and rail signals | Read a circuit (the probe's numbers for every piece of a network, once); name a station on a line |

Each has a story chapter for Canopy's tech side (four steps, the last with a scene and a keepsake telling how the Tender built machines to tend the first gardens, D-101), likes and dislikes, a schedule and a birthday.

**Rescued villager** (D-152, D-206):

| Villager | Found | Held by | Freed by | Signature weapon | Sells | Services (3 and 6 hearts) |
|---|---|---|---|---|---|---|
| Nell | A lift cage stalled between the Furnace Deep and the Overseer's Gallery | A lift with no power, for as long as the Foundry has been dark | Spark brought to the lift's power socket (a cable from the floor's generator) | Rivet driver (bow, `shot`, pierces) | Upgrade cards (all of call 20 and call 45), duct parts, steel | Overclock a machine (+50 percent speed for a day, no extra Spark); salvage (turns a machine back into its parts, for when a player built the wrong one) |

### 5.2 Spark pieces

| Piece | Kind | Spark | Made from |
|---|---|---|---|
| Dynamo | Producer | 32 SP from 16 TU of Torque (a Torque sink beside it) | Copper, a gearbox, conductive alloy |
| Stirling generator | Producer | 40 SP while burning: coal 40 s, charcoal 30 s, a log 10 s | Steel, a furnace |
| Solar panel | Producer | 16 SP in clear daylight, 8 in cloud, 0 at night or in rain; the Trade Winds +25 percent | Glass, steel, conductive alloy |
| Steam turbine | Producer (multiblock) | 256 SP with its boiler fed water and heat | Steel plating, a copper coil |
| Storm Engine | Producer (multiblock) | 1,024 SP, 2,048 in rain | Stormglass coils, skysilver frame, the Storm Heart |
| Copper cable | Conduit, tier 1 | 256 SP/s | Copper, linen |
| Iron cable | Conduit, tier 2 | 1,024 SP/s | Iron, conductive alloy |
| Skysilver cable | Conduit, tier 3 | 4,096 SP/s | Skysilver, conductive alloy |
| Connector (copper, iron, skysilver) | Wire end, its tier | Spans 12, 16, 24 tiles | Its metal, glass |
| Wire spool (copper, iron, skysilver) | Item, one span per use | | Its metal |
| Pole (wood, steel) | Holds a connector one or two layers up | | Planks, or steel |
| Transformer (low to mid, mid to high) | Joins two tiers | Passes the lower cap | Steel, both metals |
| Capacitor (copper, iron, skysilver) | Store | 20,000, 80,000, 320,000 SP | Its metal, spark dust |

A **pole** stands one tile and carries a connector at its top, so wires run above heads and over builds. Wires sag by a pixel per 4 tiles, drawn from the connectors' cells; they cast no shadow and stop nothing.

### 5.3 Spark machines and the ore ladder

| Machine | Spark | Does | Made from |
|---|---|---|---|
| Pulverizer | 20 SP | An ore chunk to 2 grit (2x); a cobblestone to gravel, gravel to sand, sand to dust | Steel, a crusher |
| Electric furnace | 16 SP | Smelts as a furnace, 1.5x as fast, no fuel | Steel, a furnace |
| Alloy smelter | 32 SP | Steel (an iron ingot, 2 coal), bronze (3 copper, 1 tin to 4), conductive alloy (a copper ingot, 2 spark dust) | Steel, bricks |
| Washer | 24 SP, 500 mb water a job | An ore chunk to 3 clean grit (3x) | Steel, a fan, a tank |
| Chemical bath | 48 SP, 250 mb brine a job | An ore chunk to 4 ore crystals (4x), each smelting to an ingot | Steel, glass, a washer |
| Centrifuge | 24 SP | Dust to spark dust (10 percent) and sand; honey and milk later | Steel, a press |
| Compressor | 16 SP | The 3x3 compress recipes (compressed cobblestone and the rest) one at a time | Steel, a piston |
| Electric sieve | 24 SP | A sieve that works by itself, 4x as fast as the auto-sieve, with a mesh | Steel, an auto-sieve |
| Charger | 32 SP | Charges what holds Spark (a Spark engine cart's battery item, the Charge Glove at home) | Steel, a capacitor |

Torque machines left from v0.5's call 21, on Torque:

| Machine | Torque | Does |
|---|---|---|
| Mixer | 16 TU | Fluids and items in a basin: brine (1,000 mb water and a salt), clay (dust and water), dough (flour and water) |
| Deployer | 8 TU | Uses the item in its slot on the cell it faces (plants, waters, bone meals, shears, uses a key) |
| Harvester arm | 8 TU | Harvests ripe crops in a line of 5 cells it faces and puts them in the container behind it |
| Mechanical crafter | 16 TU | Crafts one workbench recipe set in its screen, from the containers beside it |

**The ore ladder** in full, for one iron chunk: furnace or Foundry 1 ingot; crusher 1.5 grit (v0.5); pulverizer 2 grit; washer 3 clean grit; chemical bath 4 crystals. Grit, clean grit and crystals all smelt to one ingot each, and iron's still only in the Foundry or the electric furnace (iron grit melts in the Foundry, D-154; the electric furnace smelts it too). Skysilver's chunk takes the ladder the same way.

New items: steel ingot, nugget, block, sheet; salt (sieving sand with an iron mesh, 8 percent); brine (fluid); spark dust (sieving dust with an iron mesh, 5 percent, and the centrifuge); conductive alloy ingot; clean grit and ore crystals of each ore metal; the upgrade cards of call 20 and call 45.

### 5.4 Logistics

| Piece | Kind | Made from |
|---|---|---|
| Item duct | Conduit for items, walked over | Copper, glass |
| Extractor | Pulls a stack every 2 s from the container it is on | Copper, a funnel |
| Filter (allow or deny) | A duct end or an extractor that takes a list of up to 9 items or tags | A duct, paper |
| Fluid pipe | Conduit for fluids, walked over | Copper, glass |
| Pump | Draws 500 mb a second from water on Spark (8 SP) | Steel, a pipe |
| Tank | 16,000 mb of one fluid; up to 8 stacked join | Glass, steel |
| Valve | A pipe that a signal opens or shuts | A pipe, a lever |

A duct or pipe network is shown in the **network overlay** (a key or a button), with every network the island has: Torque in warm, Spark in yellow, items in white, fluids in water blue, signals in petal red, each with its supply, its demand and the share of the piece under the cursor.

### 5.5 Signals and logic

| Piece | Kind | Reads or does | Made from |
|---|---|---|---|
| Signal wire | Wire, walked over | Carries the highest value it touches | Copper, spark dust |
| Lever, button | Sensor | 15 while on (lever) or for 1 s (button) | Planks, stone |
| Container sensor | Sensor | 0 to 15 by how full the container beside it is | Spark dust, a chest |
| Item counter | Sensor | 15 when the container beside it holds at least N of one item (set in its screen), else 0 | Spark dust, a filter |
| Clock sensor | Sensor | 15 between two hours set in its screen | Spark dust, a clock |
| Weather sensor | Sensor | 15 in the weather set in its screen | Spark dust, a weather vane |
| Player sensor | Sensor | 15 while a player stands within 4 tiles | Spark dust, a plate |
| Network sensor | Sensor | 0 to 15 by the share (Torque, Spark) or fill (fluid) of the network it touches | Spark dust, a gauge |
| Crop sensor | Sensor | 15 when the crop it faces is ripe | Spark dust, a seed |
| Cart sensor | Sensor | 15 while a cart stands on the track beside it | Spark dust, track |
| And, or, not | Gate | As named, on 0 and not 0 | Spark dust, stone |
| Compare | Gate | Its front input against its side input: greater, equal, or subtract | Spark dust, glass |
| Latch | Gate | Set by one side, reset by the other, keeps its state | Spark dust, iron |
| Timer | Gate | 15 for one pass every N passes (N from 1 to 60) | Spark dust, a clock |
| Counter | Gate | Counts rising inputs to N, then 15 until reset | Spark dust, iron |
| Pulse | Gate | 15 for one pass when its input rises | Spark dust, copper |
| Machine switch | Actuator | Turns the machine it touches on (input above 0) or off | Spark dust, steel |
| Belt and duct reverser | Actuator | Reverses the belt or the duct direction it touches while its input is above 0 | Spark dust, a gearbox |
| Signal door | Actuator | A door that opens while its input is above 0 | A door, spark dust |
| Lamp | Actuator | Lights (radius 6) while its input is above 0 | Glass, spark dust |
| Note block | Actuator | Plays its note when its input rises | Planks, spark dust |
| Handle driver | Actuator | Pulls the contraption handle it touches when its input rises | Spark dust, a handle |
| Switch driver | Actuator | Throws the track switch it touches to the branch its input picks (0 straight, above 0 branch) | Spark dust, track |
| Station driver | Actuator | Sends the train at its station on when its input rises | Spark dust, a station |
| Probe | Tool | Shows every value on a network and the reason each gate gives what it does | Spark dust, copper |

### 5.6 Big works and blueprints

- **The Steam Turbine.** A boiler of 3 by 3 by 2 steel plating around a firebox (fuel as a stirling, or magma piped in from a crucible), filled with water by pipe; and a turbine shaft of 5 pieces in a line with the controller at its end. Makes 256 SP while the boiler is hot and has water, 1,000 mb water a minute. It steams in cycles of 15 s, each 250 mb of water and 25 mb of magma or a fuel burning, and starts a cycle only while its network wants Spark (D-223).
- **The Storm Engine** (the Spark chapter's capstone). 5 by 5 by 4: a skysilver frame, stormglass coils on its four sides, a lightning rod on top and the **Storm Heart** inside (made from the Overseer's Cog, a skysilver block and stormglass; until the Overseer comes in row 17, from a skysilver block, stormglass and conductive alloy, D-223). 1,024 SP, 2,048 in rain, and in the Storm Belt always 2,048. Its forming is the Spark chapter's last quest.
- **Blueprints.** The blueprint tool in build mode selects a box (two corners and a height), names it and saves it (up to 32 by 32 by 16 cells, 20 a character). Placing one shows a ghost; each cell a player fills with the right block or piece turns solid; the ghost shows a count of what is missing and, with a chest's contents open, what is still needed from it. A blueprint is shared by its code (call 32).

### 5.7 Rails, on home

| Piece | Kind | Made from |
|---|---|---|
| Station | Track shape: a train with a schedule stops on it | Track, planks, a sign |
| Charging station | A station on the Spark network: charges a Spark engine cart standing on it at 64 SP a second | A station, a charger |
| Rail signal | Beside a track piece, splits the track into blocks; green, red | Track, spark dust, a lamp |
| Spark engine cart | Engine cart that runs a schedule with nobody aboard; a battery of 20,000 SP, 10 SP per tile | An engine cart, a capacitor |

A schedule is set in the engine's screen: up to 8 stops, each a station (by name) and a wait (`full`, `empty`, `time` with an hour, `signal` from the station's own input, or `seconds`). A train arriving at a station with a cargo cart and a funnel or duct beside it loads or unloads as the funnel says while it waits. The engine's screen shows where it is in its schedule and why it waits.

### 5.8 The Silent Foundry

A hand-made island in the Home Skies (D-106, D-153, D-206), the Tender's works: the place where machines were built to tend the first gardens, still faintly humming. Theme: **many hands**. Volt's arrival charts it.

- **Surface, about 25 areas**: the Loading Docks (the sky-boat dock), the Rusted Yard, the Cooling Towers, the Smokestack Garden (flowers grow in the old chimneys), the Pattern Library, the Workers' Rows (empty houses of automata), and the Great Gate. A waystone, an outpost, a fishing spot with three fish (the rust carp, the spark eel at night, the gear crab in rain) and a treasure map.
- **Four landmarks:** the Great Gate (opened from inside), the Pattern Library (blueprints of the Tender's machines, readable as lore and loadable as blueprints), the Cooling Towers (a climb by power sockets that raise platforms), the Smokestack Garden.
- **Three camps** led by champions: **the Foreman** (a rust automaton, drops the Foreman's wrench, a sword), **Static Mother** (a great static moth, drops the static shawl accessory), **the Scrap Heap** (a pile that stands up, drops a recipe for the heap plating block set).
- **Six puzzles on the surface** using power sockets, logic doors and assembly arms (call 35), plus the pieces of v0.4 and v0.5 (plates, bells, sockets, vents, statues).
- **Resources:** rust iron (an iron ore block that also sieves to spark dust), old copper wire (salvaged as copper), oil shale (a fuel for the stirling, 60 s), the Bloom's material **Tender's brass** (the Storm Heart and the Overseer's Cog need it), two crops (lamp pear, cog bean) and one flower (the soldering lily), with region Home Skies (D-191).
- **A relic set of four** (the Tender's drafting square, an automaton's first cog, a tin music box, a punch card) and a mural stone.
- **The dungeon, three floors:** the **Assembly Halls** (10 rooms: conveyor rooms where belts carry the player, a sorting puzzle where items must reach the right chute), the **Furnace Deep** (11 rooms: heat vents, steam pipes that a valve turns aside, the Belt Wyrm and the Charge Glove at its center, a rest room), and the **Overseer's Gallery** (9 rooms: logic doors that need gates wired from parts in a chest, Nell's lift, the Overseer). Small keys, shortcuts, two secrets, a challenge room (the Assembly Line trial) and a map, in D-106's grammar.
- **Creatures:** Clockwork Hopper, Spark Sprite (glows, a light source in dark rooms), Rust Beetle (armored unless struck by the Charge Glove), Assembly Arm (stationary, telegraphed sweep), Static Moth, Gear Crab, Scrap Wisp. **The Belt Wyrm** (mini-boss, 380): a serpent of conveyor plates that pulls the arena's belts; standing on a stopped belt is safe.
- **The Overseer** (Keeper of the works, 1,000 solo; scales and has Assist, D-112): conducts four assembly arms that sweep in patterns; shielded while any of its four pylons is powered. A Charge Glove throw at a pylon's breaker cuts it for 12 s; with two cut at once its shield drops and its core opens. Soothed, it powers down to a gentle hum and gives its trophy, **the Overseer's Cog** and a mural fragment.

| Weapons (4) | Accessories (3) |
|---|---|
| The Foreman's wrench (sword, `slash`, staggers machines), Static staff (staff, `chain`), Rivet repeater (bow, `volley`), Punch card shuriken (dagger, `bounce`) | Static shawl (`chain` count +1), Insulated gloves (resist `status.shocked`), Gear charm (machines a player works by hand 10 percent faster) |

New status: `status.shocked` (a creature or player's next attack 50 percent slower, 3 s).

### 5.9 Weapons made with Spark

Two at the Tool Bench once a charger stands: the **Arc caster** (bow, `line`, shocks) and the **Tesla coil** (staff, `zone` that shocks), each taking a capacitor. Volt's Arc rod and Cog's Gearwheel are their signature weapons, as every villager's (D-099). Two accessories at the workbench: **the battery belt** (the Charge Glove throws twice before its wait) and **the copper coil ring** (`status.shocked` on hit, 10 percent).

### 5.10 Loot for each player, minimap and atlas, upgrades

- **Loot for each player** (call 43): applies to every chest of the Hollow Burrow, the Rootcellar, the five biome islands and their dungeons, the Gale Roost and the Silent Foundry. Satchels and chests a player made are untouched. **Buried treasure stays one chest a world** (D-186): its spot is marked by the sky view, which every client shares, so a per-character spot would need a view of its own for a chest dug once.
- **Minimap and atlas** (call 44): the minimap shows a circle of 24 tiles around the player at one pixel a cell, the top block's color, the player's facing as an arrow, friends as their hair color, villagers, open chests faded, and pins; in a dungeon it follows D-171 (nothing before the map is found). The atlas is a screen of the bag and the world menu: home and every discovered island, panned and zoomed by two steps, with pins to add, rename and remove.
- **Upgrade cards for backpacks and chests** (call 45): sold by Nell and made at the workbench from conductive alloy and a part of their kind (a magnet: iron and spark dust; restock: a hopper-like funnel; feeding: a bowl; compacting: a piston; sorting: a comparator gate; filter: a filter). A card is put in through the container's screen.

### 5.11 The Canopy tab in v0.6

Three chapters, about 40 quests:

- **Spark** (14): a dynamo, the first Spark machine, a cable, a wire on poles, a capacitor, a stirling, a solar panel, the pulverizer (2x), the washer (3x), the chemical bath (4x), steel, an upgrade card, the Steam Turbine, and the **Storm Engine** (the chapter's capstone).
- **Logistics and Signals** (16): a duct, an extractor, a filter, a pipe and a tank, a pump, the mixer and brine, a lever on a door, a sensor, a gate, a latch, a timer, a blueprint saved and one filled, a station and a Spark engine on a schedule, a villager who rode, and the capstone: **an automated ore line with a logic controller** (an ore line that has turned 100 chunks into ingots by the chemical bath or the washer, with at least one gate and one sensor in its signal network, and no player within 16 tiles for each of them).
- **The Silent Foundry** (10, Atlas's survey style): the island charted, its landmarks, its camps, the Belt Wyrm, Nell freed, the Overseer soothed.

The Overseer is the Logistics chapter's boss and the Silent Foundry chapter's last quest; the Storm Heart needs the Overseer's Cog, so the two chapters meet at the end.

### 5.12 Balance values (`balance.ts`, new)

`spark` (generator rates, cable and wire caps and spans, transformer rate, capacitor sizes, machine SP), `ladder` (yields per step), `cards` (speed, efficiency and capacity effects, cards per machine, backpack and chest card counts), `ducts` (extract seconds, transit speed, filter size, priorities), `fluids` (pump rate, tank size, stack height), `signals` (pass seconds, timer and counter ranges), `rails` (charge rate, battery, SP per tile, schedule stops, villager ride distance and station reach), `blueprints` (size limit, count per character), `pins` (personal and shared counts, label length), `minimap` (radius), `turbine` and `stormEngine` (output, water use), `foundry` (the island's numbers, the Overseer's and the Belt Wyrm's).

### 5.13 Balance check (so the done line is reachable alone)

- A solo player can run the capstone ore line from one Steam Turbine (256 SP): a pulverizer and a washer at full speed (44 SP), a pump (8 SP), duct extractors and an electric furnace (16 SP), with room to spare.
- 100 chunks through the washer is about 34 game minutes of a chunk source (an electric sieve on iron-mesh gravel, or skysilver chunks from Frost Spire), checked by the solo run.
- The Overseer at 1,000 with Assist off is beatable solo with a skysilver weapon at temper 3 and the Charge Glove.

## 6. Rules (`packages/sim`)

### 6.1 Spark

The Spark network is solved on change, as Torque (D-155): a piece placed or broken, a wire strung or cut, a generator starting or stopping (fuel, daylight, weather at 6:00 and at each hour for solar panels), a machine starting or finishing, a card put in or taken out. `share = min(1, (supply + storeDrain) / demand, cap / demand)` where `cap` is the lowest tier cap of the network's conduits. Surplus fills capacitors, a deficit drains them first. A machine's finish moves with its share. A dynamo is a Torque sink and a Spark source: its Spark is `2 x 16 x torqueShare`. A transformer splits two networks and is a sink on one and a source on the other, up to the lower cap. A frozen zone's Spark pieces wait out the gap like Torque's (D-110).

### 6.2 Wires

`wire` with a spool of a tier in hand, from a connector (the first cell, kept on the player until the second) to a connector of the same tier within its span, with no solid block on the straight line between their tops. Refused `too_far`, `no_line`, `wrong_tier`. A connector holds up to 4 wires. Breaking a connector or a pole under it drops one spool per wire and cuts them. A wire is cut with the spool's use on the connector again.

### 6.3 Machines, cards and sides

A card goes into a machine's or container's card slots through its screen. Speed `x1.5` speed and `x2` Spark, efficiency `x0.7` Spark, capacity: input and output slots `x2` for one card, once more for each card after it (D-213). Cards stack by kind up to 3 in all. Unset, a machine gives out on the side it was placed facing and takes in on the other three (D-213). The ore ladder's machines take one chunk and give their yield in grit, clean grit or crystals. Sides are set in the machine's screen; a duct or funnel on an `off` side does nothing there.

### 6.4 Ducts, pipes and tanks

An extractor pulls the first stack its filter allows every `extractSec`, finds the targets on its duct network that accept it (containers by filter, then highest priority, then nearest by duct distance, then round robin) and sends it; it arrives after the duct distance at `transitSpeed`. A target that fills while a stack is on the way sends it on to the next one, or back to where it came from if none, and if that is full too the stack waits in the duct (never dropped). Pipes move fluid between tanks and machines by the same solver as Spark, one fluid per network: a pipe network holding water refuses to join one holding brine (`wrong_fluid`), and a valve with input 0 splits it.

### 6.5 Signals

Once a second, for each signal network that changed or holds a sensor, timer or latch: read every sensor, set every wire cell to the highest value it touches from a sensor or a gate's output, evaluate gates in order of distance from the sensors (a gate whose inputs come from a later gate reads last pass's value, so a loop settles), then act: an actuator acts on a rising edge (input from 0 to above 0) and, for those that hold (a door, a lamp, a machine switch, a reverser, a valve), on a falling edge too. A signal never breaks, places or destroys anything. The probe returns every piece's inputs and output on its network. A frozen zone runs no signals.

### 6.6 Big works

The Steam Turbine and Storm Engine are D-077 patterns: forming and unforming never break or spill anything. The turbine produces while its boiler has water (it uses 1,000 mb a game minute) and heat (fuel or magma). The Storm Engine produces always, doubled in rain and in the Storm Belt.

### 6.7 Blueprints

`blueprintSave` (two corners and a height, a name) reads the zone and returns `BlueprintData`; the host stores it on the server and returns an 8 letter code. `blueprintPlace` (a code, the cell under the middle of the box's bottom and a `rotation`, D-222) adds a ghost to the world on home, refused `blocked` only if the box crosses home's bounds; a ghost over a build that already matches is filled from the start and counts nothing. A ghost never changes a cell. `blueprintRemove` takes it away. The sim answers, for a ghost, which cells match. Filling is ordinary placing.

### 6.8 Rails

A Spark engine cart with a schedule and charge moves by itself (`advanceTrain`'s driverless mode): it finds the shortest path over the track graph to its next stop's station, throws each junction's switch on the way, stops for a red signal (the next block holds another cart), stops at the station and waits by the stop's rule, then goes on. It uses 10 SP a tile from its battery and charges at a charging station while it waits there. With no charge it stops where it is and waits; nothing breaks. A schedule whose station is gone skips that stop. A rail signal is red while any cart is on a track piece of its block. Home never freezes, so trains run while friends are in a dungeon; banked time moves no train (D-007).

### 6.9 Villagers riding

When a villager's schedule sends them to a place farther than `rails.rideTiles` (24) by path from where they stand, and two stations of one line (stations visited by the same schedule) lie within `rails.stationReach` (6) of their start and end, they walk to the first, board when a train of that schedule stops there with a free seat, get off at the other and walk on. While riding they are a rider like a player (synced on the cart). A villager waits at a station at most 2 game hours, then walks.

### 6.10 Chests for each player

Opening a dungeon chest whose `opened` does not hold the character: roll its table with the seed `room:chest:character`, give its fixed items (all of them, per character) and the roll, add the character to `opened`; give a small key or the Keeper's key only if `opened` was empty. A chest whose `opened` holds the character refuses `not_allowed`. `looted` counts on the first opening only.

### 6.11 The Silent Foundry's pieces

- **Power socket** (a fixture role `socket_power`): its door, lift or bridge works while a Spark network with share above 0 touches it, or for 10 s after a Charge Glove hit. A lift with power carries a player between its two floors on `activate`.
- **Logic door** (role `logic_door`): opens while the signal on its input is above 0; its room's plates and levers are sensors, and the gates a player places in the room's marked cells are ordinary gates. A room of kind `logic` is solved when its door has opened once, and then it stays open (as gust doors, D-195).
- **Assembly arm** (a creature with no movement and a `sweep`): a signal above 0 on the arm's pause input stops it. The Charge Glove stuns it for 4 s.
- **The Charge Glove** (sling kind, D-184, with `charge`): a throw powers the first socket or pylon breaker it meets, stuns a mechanical creature (tag `machine`) for 4 s, and at home powers the machine it hits for 10 s, once every 30 s.
- **The Overseer's pylons** (role `pylon`): each powers the boss's shield while its breaker is on; a glove hit turns it off for 12 s. With two or more off the shield is down.

### 6.12 Skills

Engineering gains XP for Spark pieces placed, machines finished on Spark, ducted stacks (per 50) and signal pieces placed (capped a day, as v0.5's).

## 7. Network protocol (`packages/protocol`)

### 7.1 Client to server (new)

`wire` (two cells), `cards` (through the container move rules: a card slot is a container slot), `sides` (a machine's four sides), `filter` (a list and a mode), `priority`, `signalSet` (a sensor's or gate's settings: threshold, mode, period, target, hours, weather), `schedule` (an engine cart's stops), `blueprintSave`, `blueprintPlace`, `blueprintRemove`, `pin` (add, rename or remove; mine or shared), `probe` (a cell).

### 7.2 Server to client (new)

`network` (the open machine's or the overlay's networks: supply, demand, shares, fills, caps), `probe` (a network's values), `blueprint` (the code and the data after a save), `ghosts` (the world's ghosts and their missing counts, on change).

### 7.3 Synced state

Per zone: tile entities' new state (wires, cards, sides, signal outputs for wire and lamps and doors, a chest's `opened` only as "opened by me" per client), carts' charge and schedule stop, riding villagers. World: `pins` (shared), `ghosts`. A character: their own `pins`.

### 7.4 Refusal reasons (new)

`too_far`, `no_line` (already from the grapple, reused), `wrong_tier`, `wrong_fluid`, `card_full`, `wrong_card`, `no_charge`, `no_station`, `blueprint_too_big`, `blueprint_limit`, `pin_limit`, `unknown_code`.

## 8. Host (`packages/host`)

The Spark, fluid and signal networks on change; the signal pass once a second for networks that need it; ducts' transit events; driverless trains; villagers riding; ghosts' missing counts on change; blueprint save and load through `Storage` (the server's adds `saveBlueprint(data) -> code` and `loadBlueprint(code)`); the Silent Foundry's zone. Dev presets: `spark` (a windmill, a dynamo, cables, a wire on poles, the ladder's machines, chunks), `logistics` (ducts, an extractor, filters, pipes, a pump, tanks), `signals` (a lever, sensors, gates, a door, a lamp), `rails` (a loop with two stations, a charging station, a Spark engine with a schedule, rider carts, a villager's home and work at either end), `turbine` (the turbine's blocks in a chest and a boiler half built), `foundry` (the Silent Foundry charted), `overseer` (its dungeon at the Gallery with the Charge Glove).

The host is also built for the **Web Worker** (the track): `apps/client/src/local/worker.ts` runs `WorldHost` with a `postMessage` transport and `KvStorage` over IndexedDB. Blueprint codes in an offline world are local (kept in IndexedDB) until the world is uploaded.

## 9. Server and database

- **`blueprints` table** (chapter 03's row): `id uuid pk`, `code text unique` (8 letters, no lookalikes), `owner uuid`, `name text`, `data bytea` (the zipped `BlueprintData`, at most 64 KiB), `created_at`. Row Level Security: no client access; the server reads and writes. A code is public to anyone who has it.
- **Upload of an offline world**: `POST /worlds/upload` with the save (at most 8 MiB zipped), checked by the same Zod schema and save migrations as a load, refused for a save version newer than the server's. It makes a new world owned by the uploader, with `uploaded` set. The characters in it are joined to the uploader's profile by the one character the uploader played; others stay unclaimed in the save until their profiles join (a world from one device has one).
- No other new tables. Save version stays 6 unless a migration is needed.

## 10. Art checklist

Drawn in Dotquill in the PR that adds their content: every Spark piece (generators with 2 to 4 frames of the moving part, cables in their joins, connectors, poles, transformers, capacitors with a fill gauge), wire is drawn by the client from the palette's line ramps (no sprite); the nine Spark machines and four Torque machines, each with a working look; ducts and pipes in their joins, extractor, filter, pump, tanks that show their fluid level, valve; every signal piece with on and off looks; stations, the charging station, rail signals in green and red, the Spark engine cart; the Steam Turbine and the Storm Engine (multiblock pieces and their formed looks); the blueprint tool and ghost (ramp swaps of the rectangle icon and the build mark onto the water and petal ramps, D-222); steel, salt, spark dust, conductive alloy, clean grit and crystals of each ore (ramp swaps), upgrade cards (one drawing, ramp swaps per kind); pin icons (12, UI); the Silent Foundry's blocks (rust iron, heap plating, the factory floors and walls as looks where they can be), its crops and flower, three fish, four relics, seven creatures, the Belt Wyrm, the Overseer (up to 48 by 48, D-096), the Charge Glove; Volt, Cog and Nell; eight weapons and five accessories. Set pieces from pixelfx: the Storm Engine forming, the Overseer powering down. Engine particles: sparks at working machines, steam at the turbine, a spark running along a wire when its network changes.

## 11. Client

### 11.1 Screens and HUD

- **Machine screens** gain card slots, the four sides and their settings, and the Spark share with what limits it (supply, a cap, a store running down).
- **The network overlay** (call 22, 5.4) for every network; while it is on, a cursor over a piece shows its network's numbers.
- **The wire spool** shows the span reach as a ring at the first connector and the line as it would be strung.
- **Signal pieces' screens**: one row of settings each; the probe opens a list of the network's pieces with their inputs and outputs.
- **Duct filters and priorities**: a screen of 9 slots, allow or deny, and a priority stepper.
- **The engine's schedule**: a list of up to 8 stops, each a station picked from the line's stations and a wait.
- **Blueprints**: in build mode, a Blueprint tool with Save (two taps or clicks for corners, the stick and A on a pad, then a height stepper), a list of own blueprints and an Enter code box, and the ghost as a petal-tinted outline with its missing count.
- **The minimap** in the top right, and the **atlas** screen (call 44, 5.10).
- **Upgrade card slots** in the backpack and the chest screens.

### 11.2 Zones

The Silent Foundry uses the zone restart of D-116 and the region sky of D-192.

### 11.3 Offline worlds (the track)

The title screen gains **Play offline**: a list of local worlds, New local world, and Upload. A local world plays through `LocalWorkerConnection`; everything works but chat with others, the market and joining by invite. The PWA's service worker caches the client, the worker and the atlas pages, so a world opens with no network once the app has been loaded once. Upload asks to sign in (a guest is fine), sends the save, and opens the new online world.

## 12. Input on the three platforms

| Action | Keyboard and mouse | Touch | Gamepad |
|---|---|---|---|
| String a wire | Spool in hand, click the first connector, then the second | Tap one, then the other | A on one, then A on the other |
| Network overlay | N | The overlay button in the build toolbar | Click the left stick (D-212) |
| Probe a network | Probe in hand, click a piece | Tap a piece | A at the aim |
| Save a blueprint | B in build mode, click two corners, set height with the wheel | Blueprint in the build toolbar, tap two corners, a height stepper | Blueprint in the build menu, A on two corners, D-pad for height |
| Place a ghost | As a kit: the ghost follows the cursor, R turns, click places | As a kit, the toolbar turns | As a kit, RB turns |
| Add a pin | Right click on the atlas or minimap | Long press on the atlas | A on the atlas |

No new bindings beyond the overlay (protocol bump for the bindable `overlay` action).

## 13. Acceptance tests

Numbered after v0.5's 254. S: sim unit test. H: host integration test. C: content validation. P: Playwright.

**Track, quality of life**

255. S: two characters opening the same dungeon chest each get a roll of their own, the same roll if one opens it again in another world with the same seed, and a small key goes to the group once.
256. S: a chest opened by one friend refuses a second opening by them and opens for a friend who has not.
257. S: a shared pin is seen by every member, a personal pin only by its owner; both limits refuse with `pin_limit`.
258. S: a magnet card in a worn backpack takes drops within 4 tiles into it; restock refills a spent hotbar stack; feeding eats the best food below half health.
259. S: a compacting card turns 9 nuggets into an ingot as they arrive; a filter card makes a chest refuse what its list does not allow from a duct.
260. H: a world runs in the local worker with `IndexedDbStorage`, is saved, closed and opened again with the same state.
261. H: an uploaded save becomes an online world flagged `uploaded`, with the uploader's character joined.
262. P: the client opens a local world with the network turned off.

**Stage A, Spark**

263. S: a dynamo on 16 TU gives 32 SP; at a Torque share of 0.5 it gives 16.
264. S: a network's share is capped by its lowest-tier conduit; a transformer passes up to the lower cap between two networks.
265. S: a wire strings between connectors of a tier within its span with a clear line, and is refused at span plus one and through a block.
266. S: a capacitor fills from surplus and keeps a machine at full share until it is empty; a frozen zone counts no gap.
267. S: a solar panel follows the hour and the weather; a stirling burns its fuel by time.
268. S: Volt arrives once a Spark generator has run.

**Stage B, Ore and cards**

269. S: one chunk gives 2 grit in the pulverizer, 3 clean grit in the washer (using water) and 4 crystals in the chemical bath (using brine), and each smelts to an ingot.
270. S: speed, efficiency and capacity cards change a machine's time, Spark and slots as written, and stack to 3 in all.
271. S: a side set to off takes nothing from a duct; output goes only to `out` and `both` sides.
272. S: steel, conductive alloy, brine and spark dust are made as written, and every Spark piece is reachable from the starter island (C).

**Stage C, Logistics**

273. S: an extractor sends stacks to the target its filter and priority choose, then round robin among equals.
274. S: a stack whose target fills on the way goes on to the next, or back, or waits in the duct; nothing is dropped or lost.
275. S: a pipe network refuses to join another fluid; a pump fills a tank from water without ever emptying the water block.
276. S: the mixer, deployer, harvester arm and mechanical crafter do what 5.3 says.
277. S: Cog arrives once a duct has carried 100 items.

**Stage D, Signals**

278. S: a container sensor's value follows how full its container is, and a lamp lit by it turns off when it empties.
279. S: and, or, not, compare, latch, timer, counter and pulse give what their tables say over a run of passes.
280. S: a loop of gates settles and never runs more than one pass a second; a frozen zone runs no signals.
281. S: a machine switch, a reverser, a signal door, a handle driver and a switch driver act on their edges; no actuator ever breaks or places a block.
282. C: every signal piece in content has the inputs and outputs its kind needs.

**Stage E, Rails and blueprints**

283. S: a Spark engine runs a schedule of three stations, waits full and empty with a funnel loading its cargo cart, and loops.
284. S: two scheduled trains on one loop never share a block past a rail signal.
285. S: an engine with no charge stops and waits, and goes on once charged at a charging station.
286. S: a villager whose work is 40 tiles away along a line walks to a station, rides and walks on, and keeps their schedule.
287. S: a blueprint saved and placed as a ghost never changes a cell; filling it turns cells solid; removing it touches nothing.
288. H: a blueprint saved in one world loads by its code in another, without items or contents.

**Stage F, Big works**

289. S: the Steam Turbine forms from its pattern, produces while it has water and heat, and unforming drops nothing.
290. S: the Storm Engine needs the Storm Heart, forms, and doubles in rain and in the Storm Belt.

**Stage G, the Silent Foundry**

291. S: a power socket works while its network has share and for 10 s after a glove hit.
292. S: a logic room is solved when its door first opens through the gates a player wired, and stays open.
293. S: the Overseer's shield drops with two pylons cut at once; soothed, it gives its trophy and the Overseer's Cog once to each character.
294. S: Nell is freed when her lift is powered, is the world's for good and moves in at the next 6:00, or waits while the cap is full.
295. C: the Silent Foundry walks from its dock to every area and dungeon room, Nell's lift included, with only what it and the Blooms before give, and has at least 20 areas, 4 landmarks, 3 camps, 6 puzzles, a relic set and three dungeon floors.
296. S: the Spark chapter's capstone counts the Storm Engine formed, and the Logistics chapter's capstone counts 100 chunks laddered by a line with a sensor and a gate and nobody within 16 tiles.
297. S: the scripted solo run goes on from the third petal: a Spark base from a dynamo, the ladder to 4x, the capstone ore line with a logic controller, a train on a schedule, the Silent Foundry explored with Nell freed and the Overseer soothed with Assist off, and the Storm Engine formed.

## 14. Performance checks

- A Spark network of 300 pieces solves in under 1 ms after a change; a signal network of 200 pieces evaluates in under 1 ms a pass.
- 40 extractors moving stacks on one duct network keep the tick under budget and add no per-tick work between arrivals.
- 4 scheduled trains of 4 carts with riding villagers keep the tick under budget.
- Building the Silent Foundry's zone (about 55 areas and rooms) takes under 10 ms.
- The local worker runs the load island's 8 bots for 10 game minutes in a browser on a mid-range phone with every tick under 16 ms.
- The load island gains a Spark base (a turbine, 20 Spark machines, the ladder, 10 extractors and a signal network of 60 pieces) and two scheduled trains.

## 15. Build order

One PR each, in this order. Each stage ends with a deploy that is fun on its own. Art is drawn in the PR that adds its content.

| # | Stage | PR | Contains | Passes |
|---|---|---|---|---|
| 0 | Track | Loot for each player | Chests per character across every existing dungeon and island, synced as opened by me | 255, 256 |
| 1 | | Minimap and atlas | Pins (sim, protocol, save), the minimap, the atlas screen | 257 |
| 2 | | Offline worlds | The worker host, IndexedDB storage, the local connection, the title screen, PWA caching, upload | 260 to 262 |
| 3 | A Spark | Content | Spark pieces, generators, cables, connectors, poles, transformers, capacitors, Volt, the Spark chapter's first half, sprites | |
| 4 | | Sim and host | The Spark network, wires, generators, capacitors, transformers, Volt's arrival | 263 to 268 |
| 5 | | Client | Wires drawn, the spool ring, Spark shares on screens, the overlay for Torque and Spark | |
| 6 | B Ore and cards | Content and sim | The nine Spark machines, the ladder, steel, salt, brine, spark dust, alloy, machine cards, sides, backpack and chest cards | 258, 259, 269 to 272 |
| 7 | | Client | Card slots, sides, the ladder's machines on screen | |
| 8 | C Logistics | Content and sim | Ducts, extractors, filters, priorities, pipes, pumps, tanks, valves, the four Torque machines, Cog | 273 to 277 |
| 9 | | Client | Ducts and pipes drawn, filter and priority screens, the overlay for items and fluids | |
| 10 | D Signals | Content and sim | Every signal piece, the pass, the probe, the Logistics chapter's signal quests | 278 to 282 |
| 11 | | Client | Signal looks, settings screens, the probe, the signal overlay | |
| 12 | E Rails and blueprints | Sim and host: rails | Stations, charging, the Spark engine, schedules, rail signals, villagers riding | 283 to 286 |
| 13 | | Blueprints | Save, ghosts, codes, the `blueprints` table | 287, 288 |
| 14 | | Client | The schedule screen, station signs, riding villagers, the blueprint tool and ghosts | |
| 15 | F Big works | Content and sim | The Steam Turbine and the Storm Engine, the Spark chapter's end | 289, 290 |
| 16 | G the Silent Foundry | Island | Its surface, landmarks, camps, champions, resources, the Foundry chapter. Built with 17b in one PR (D-225) | 295 for the surface |
| 17 | | Dungeon | The three floors, the new pieces, the Belt Wyrm, the Charge Glove, Nell, the Overseer, weapons and accessories. Built as 17a the pieces and their rules, then 17b the dungeon with the surface of row 16 (D-224, D-225) | 291 to 294, 295 |
| 18 | | Client | The Foundry's pieces and the Overseer on screen, and the ghost of a multiblock's missing cells (D-226) | |
| 19 | | Capstones | The Logistics chapter's capstone, the Spark weapons (D-227) | 296 |
| 20 | Wrap-up | | Load checks, the solo run from the third petal, balance pass, changelog. Built as 20a the load checks, then 20b the solo run, which found three gaps fixed with it (D-228, D-229) | 297, section 14 |

Rows will split when they are built, as in v0.4 and v0.5; the island is likely three or four PRs. About 30 to 35 PRs in all.

## 16. Definition of done

All acceptance tests pass in CI. The solo check (the scripted run from the third petal) and a playtest succeed on the live site and on the Android test build, solo and with four players, one of them in a local world with the network off. `CHANGELOG.md` and the decisions log are updated. The v0.7 hardening pass is opened.

## 17. Open after this spec

- Names and lines of Volt, Cog and Nell and the Overseer (drafts for the owner).
- Whether wires should also carry signals (a signal span), or signals stay on the ground.
- Whether a Spark engine cart should be able to leave a station on a rail signal's command from another island once lines between islands exist (v0.10).
- Whether the Pattern Library's blueprints should be the first public blueprint codes the game ships with.

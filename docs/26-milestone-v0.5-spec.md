# 26. Milestone v0.5 "Gale": Build-Ready Spec

Prerequisite: v0.4 "Town" is merged (`25-milestone-v0.4-spec.md`). This spec follows the same layout and only describes what v0.5 adds or changes. Anything not mentioned works as in v0.4.

Status: **hardened draft, waiting for owner approval.** Nothing in here is built until this document is merged. Section 1 lists the calls the owner should look at first; the ones marked **owner** were answered by the owner in the hardening pass (2026-12-07).

All numbers are starting values and live in `packages/content/src/balance.ts` (rules) or in content definitions (per item, villager, island, creature), never inline. Villager names, personalities, likes and lines are drafts for the owner to rewrite, as in v0.4 (D-093).

## Goal

Gale is the open sky. The island learns to work by itself: windmills and waterwheels turn shafts, shafts turn sieves, hammers and saws, and belts carry what they make. Blocks glued together move as one: drawbridges, lifts, a great windmill's sails. Carts roll on track the players lay wherever they like, pulled by a little Torque engine. Then the sky opens: a sky-boat to five biome islands, each with its own woods, crops, creatures and boss; drifting islands that pass for a few days; a glider and a grappling hook; and finally the whole home island raises sails and travels the sky chart. Combat grows up with two dozen new weapons, a manual mode for players who like to aim, and the roguelike island, and the Bloom ends at Storm Reef, in the Tender's weather tower, with the Squall Matron.

**Done when (roadmap):** a mechanical sieve line runs unattended, the island has been sailed to three regions, and the Squall Matron is beaten solo with Assist off. Target length of what v0.5 adds: 25 to 30 hours alone, less with friends, about half of it exploring the five islands.

The owner chose (2026-12-07) one milestone built in stages, ready-made carts on player-built track in Gale with schedules, stations and signals in v0.6, five biome islands, the roguelike island kept in, and villagers drafted by Claude for the owner to rewrite (D-147 to D-150). After the first draft the owner added a manual combat mode, trapped villagers to rescue and islands big enough to explore for hours (D-151 to D-153).

## 1. Calls made in this pass

| # | Question | Answer in this spec | |
|---|---|---|---|
| 1 | v0.5 is larger than v0.4 | **One milestone in six stages**, each playable and deployed on its own: Torque, Works and Rails, Skyward, Far Islands, Sailing, the Roost and the Blooming. About 30 PRs. See section 15 | **owner**, D-147 |
| 2 | Trains: built from blocks (Create) or ready-made | **Ready-made carts**: an engine cart, a rider cart, a cargo cart and a hand cart, coupled into a short train | **owner**, D-148 |
| 3 | Rails were planned for v0.10 (roadmap) and chapter 06 has sky rails between islands | **Carts and track move to v0.5, inside one island.** Players lay track wherever they like on that island, sky included. Lines between islands, stations, schedules and signals come with v0.6's Signals and logic; the airship stays in v0.10 | **owner**, D-148 |
| 4 | What drives a cart | **An engine cart with a Torque spring**, wound at a winder on the Torque network or by a hand crank, pulls up to five carts until its wind runs down. A hand cart is pushed by walking | **owner**, D-148 |
| 5 | Track pieces | Straight, curve, slope (one layer), junction with a switch, booster and brake (Torque consumers), buffer, and trestle track that spans open sky inside the island's bounds | **owner**, D-148 |
| 6 | Who rides | **Players in v0.5.** Cargo carts carry items. Villagers take lines by themselves once v0.6 brings stations and schedules | **owner**, D-148 |
| 7 | Which biome islands | **Five: Dune Atoll, Frost Spire, Mushroom Hollow, Ember Crag and the Ancient Ruins**, each with a boss. Storm Reef holds the Gale Roost. Meadow Shelf and Mosswood are the dungeon islands already docked | **owner**, D-149 |
| 8 | How islands are made (chapter 04 says generated from the seed) | **Hand-made maps with seeded details** (D-108's map format): shape, landmarks, outpost and boss arena are drawn; ore spots, forage, creature spawns and the drift catch vary by world seed among marked cells | **owner**, D-149 |
| 9 | How many sky regions | **Home Skies plus three**: the Trade Winds, the Shallows of Cloud and the Storm Belt. Aurora Reach, the Quiet Deep and Sunward Shelf come with later Blooms | **owner**, D-149 |
| 10 | Islands in regions | Home Skies: Mushroom Hollow. Trade Winds: Dune Atoll and the Ancient Ruins. Shallows of Cloud: Frost Spire. Storm Belt: Ember Crag and Storm Reef. So four islands are open by sky-boat from the start of stage C, while Ember Crag and the Roost wait for the home island to sail | |
| 11 | The sky-boat | **A short voyage**: board at a dock, pick an island in the current region or a neighboring one (all three outer regions neighbor Home Skies), but **never the Storm Belt, whose storms only a sailing island breaks through**. A 20 to 60 second voyage plays in a sky zone of its own (steer around clouds, catch drift) before landing. Up to 4 riders | **owner**, D-149 |
| 12 | When the Gale villagers arrive (chapter 05: at the third Blooming) | **During Gale, each when the island uses what they teach** (as D-094): Ember after a Torque machine runs, Atlas after the first biome island is discovered, Greta after the first biome boss is soothed, Marlow after the Helm is placed. The third Blooming brings nobody; the Bloom 4 newcomers wait for their systems | **owner**, D-150 |
| 13 | Ember Crag and the Ruins have no boss in chapter 09 | **A boss each**: Old Smolder, a cinder salamander, and the Ruin Sentinel, a mossy golem. Five biome bosses; chapter 09's "any three" stays the choice for later quests | **owner**, D-149 |
| 14 | Roguelike island | **Kept in v0.5**: the Eddy, a run of about 10 minutes, ten waves, a level-up choice on six of them and a small boss on the tenth. Depth tier by Blooms done | **owner**, D-150 |
| 15 | How many weapons | **24 new, six per class**, and three new attack patterns (`chain`, `trail`, `gust`) | **owner**, D-150 |
| 16 | Contraption bases | **Bearing, piston and pulley.** The cart assembler is out (carts are ready-made) | **owner**, D-148 |
| 17 | What moves a contraption | A **handle** (a lever) beside the base: pulled, the base runs one move on the Torque it needs. Signals that pull it by themselves come with v0.6 | |
| 18 | Contraptions and rule 5 | A move that would end inside anything stops before it, and a contraption is never broken by moving. Riders are carried; a player in the way is never crushed (the move waits) | D-148 |
| 19 | Waterwheel (chapter 06 says it needs flowing water, but water does not flow, D-054) | A waterwheel turns when it touches **two water blocks** (a pond or a channel). Its Torque is steady and ignores the weather | |
| 20 | The Torque network and the tick budget | The network is **solved on change**, never per tick: a block or a shaft placed or broken, the day's wind, a sail count, a machine starting or stopping. Machines reschedule their finish time when their share changes | |
| 21 | Which kinetic machines | Auto-sieve, auto-hammer, mechanical press, crusher, saw and fan in v0.5; mixer, deployer, harvester arm and mechanical crafter with v0.6 | |
| 22 | Belts | Belts, funnels and splitters in v0.5. Belts carry players and items. Filters, ducts and pipes come with v0.6 | |
| 23 | Remaining skills | **Engineering, Exploration, Husbandry and Friendship** gain XP in v0.5 (Arcana with magic in v0.7). Perks (a point every 5 levels, chapter 05) open with the callings in v0.7, on the same screen | |
| 24 | Wind as a resource | Each day's weather gives a **wind** (calm, breeze, windy, gale). Windmill output and sailing speed read it. The weather vane shows a 3 day forecast of weather and wind and announces drifting islands | |
| 25 | Where sailing time comes from | The voyage timer runs on **game time only** (play and the night skip), like the calendar (D-007). Banked time never moves the island | |
| 26 | What sails with the island | Everything docked: the Burrow, the Rootcellar and the Eddy sail with home. Anchored islands stay where they are on the chart | |
| 27 | Drifting islands and rule 5 | A drifting island can be **mined and harvested but not built on**. When it drifts off, anyone on it is set down at home and anything left lying there goes to the lost and found | |
| 28 | Anchored islands while nobody is there | Frozen as every non-home zone (D-110), and on entry their growing things and machines **catch up** on the time they were frozen, capped as banked time is. This is the zone catch-up of the roadmap | |
| 29 | Building on biome islands | Only on each island's **outpost**, a marked area of 16x16 columns. The rest of the island stays as drawn, so a world's islands keep their landmarks | |
| 30 | Waystones | Each biome island has one to activate (counts toward discovery and the chart). Fast travel between them comes with the magic branches (v0.7), as chapter 09 places it | |
| 31 | Glider and grappling hook | The **Gust Cloak** (the Roost's dungeon item) glides 4 tiles over a gap. The **glider** (crafted from the cloak's feathers after the Roost) glides while held. The **grappling hook** (Atlas, 3 hearts) pulls the player to a solid block up to 8 tiles away. A rope bridge kit and the zipline join them (chapter 09's Wind tier) | |
| 32 | Gale materials | **Skysilver** (tier 5, from Frost Spire ore spots and from sieving dust with an iron mesh in the Storm Belt) and **stormglass** (sand fused by lightning on Storm Reef's rods during a thunderstorm). Skysilver tools, mesh and chest | |
| 33 | The third Blooming | Opens the third petal, grows home to 96 by 96 (D-143's rule), raises the villager cap to 28 by Blooms, opens the Kite and Cloud Fair, and stands the Calling Stones (asleep until v0.7). No third weapon slot (D-071: after the fourth) | |
| 34 | Festivals | **The Fishing Derby** (summer 10) opens with the second petal; **the Kite and Cloud Fair** (spring 21) with the third. Both use the festival engine of v0.4 | |
| 35 | Auto-attack or aiming | **A combat mode per character, auto or manual, switched any time in the settings** (amends D-071). Auto works as in v0.4. In manual, weapons whose attack has a direction (slash, thrust, shot, volley, line, lob, boomerang, bounce, strike, chain, gust) fire toward the aim only while attack is held, each on its own cooldown; self-centered ones (orbit, aura, zone, trail, heal, shield, summon) keep their own timers in both modes. **The numbers are the same in both.** Companions always fight in auto | **owner**, D-151 |
| 36 | How manual attack fits beside tools | In manual mode a player **draws their weapons** (a bindable `draw` action); while drawn, the primary action attacks toward the aim and the tool in hand rests, and picking a hotbar slot puts them away. A pad aims with the right stick and attacks with the right trigger. On touch a Draw button stands beside Roll where there is something to fight, and the use button attacks toward the finger on the world, or the way the player faces (PR 0: no second stick, since the use button and a finger on the world already aim) | D-151 |
| 37 | Trapped villagers | **Some dungeons hide a trapped villager to free, new villagers outside the roster of 32** (amends D-033), about two a Bloom. In v0.5: Fennick in the Ruins' Sealed Vault and Tansy in Frost Spire's Glacier Halls. Freed for good, they come home and move in like any newcomer | **owner**, D-152 |
| 38 | How big an island is | **Big: 2 to 3 hours to explore fully, alone.** About 25 surface areas with landmarks, champions' camps, puzzles, hidden treasure, a relic set and a material the Bloom needs, and a dungeon of two floors under it ending at the boss. A completion count on the chart shows what is left | **owner**, D-153 |

## 2. Scope

In: the combat mode toggle (auto or manual); the Torque network and its machines, belts, Engineering; contraptions and the Great Windmill; carts and track; the sky-boat, its voyage and its dock; five big anchored biome islands with their dungeons, champions, landmarks and completion counts, two trapped villagers, and drifting islands; zone catch-up; the glider, the grappling hook, the rope bridge kit and the zipline; Exploration, Husbandry and Friendship; the weather vane, forecasts and wind; combat v1 (24 weapons, 3 patterns, accessories, creatures, five biome bosses, the Eddy); sailing the home island (sails, the Helm, the chart, four regions); Storm Reef, the Gale Roost and the Squall Matron; the four Gale villagers; the Fishing Derby, the Kite and Cloud Fair; the Gale tab of the Almanac, the capstone and the third Blooming.

Out (and where it goes): stations, schedules and signals for carts, villagers riding, lines between islands (v0.6); filters, ducts, pipes, the deployer, the mixer, the harvester arm and the mechanical crafter (v0.6); fast travel by waystone (v0.7); perks (v0.7, with callings); the other three sky regions (later Blooms); the airship (v0.10).

## 3. World model

### 3.1 Save version 7

The world save gains (all optional fields, so a v6 world loads; worlds are wiped at release anyway, D-073):

```ts
interface WorldStateV7 extends WorldStateV6 {
  /** Where home is on the sky chart, and a voyage under way. */
  sky: { region: SkyRegionId; voyage: { to: SkyRegionId; arriveTick: number } | null };
  /** The next three days of weather and wind, rolled ahead once a weather vane stands. */
  forecast: { weather: WeatherId; wind: Wind }[];
  wind: Wind; // "calm" | "breeze" | "windy" | "gale"
  /** Islands discovered and waystones touched, by island id. */
  islands: Record<IslandId, { discovered: true; waystone: boolean; bossSoothed: boolean }>;
  /** Drifting islands in the sky now: their seed, kind, region and when they go. */
  drifting: { id: string; kind: DriftKindId; seed: number; region: SkyRegionId; leavesTick: number }[];
}
```

A zone save gains `carts` (each cart: id, kind, track cell, offset along it, direction, speed, wind, coupling, cargo slots) and `contraptions` (each at rest: base cell, the glued cells with their blocks and entities, the base's turn or extension). A contraption is saved where its current move ends, never half-way. A character gains `skills` entries for the four new skills, `gear.glider`, the Eddy's best wave per depth, `combatMode` (`auto` or `manual`, default `auto`) and the champions they have beaten. The world gains the villagers it has freed, and each island's entry gains what has been found there (landmarks, chests, secrets, camps, relics) for its completion count.

### 3.2 Zones

| Zone kind | New in v0.5 | Lifetime |
|---|---|---|
| `island` | The five biome islands, built from their maps with the world seed when first discovered | Permanent; frozen when empty, caught up on entry |
| `drift` | A drifting island, generated from its kind and seed | Until `leavesTick`, then removed |
| `voyage` | A strip of sky for one sky-boat trip | Made when a boat sets off, removed on landing |
| `eddy` | The roguelike arena, one per run | Made when a run starts, removed when it ends |
| `dungeon` | Storm Reef and the Gale Roost (the capstone island, as D-106) | Permanent |

### 3.3 Found, not saved

Torque networks (rebuilt from the blocks on load and on change), belt item positions within a tile (items on belts are saved by tile and order), voyage scenes, Eddy runs (a restart ends a run and pays it for the waves done), cart riders (they rejoin standing beside their cart).

## 4. Engine extensions

- **Networks (engine 4), first network.** A `NetworkDef` (`network.torque`) with a unit, a conduit component and a solver. Torque pieces carry the existing `networkNode` component on `network.torque` (D-154): `producer` with a `rate` in TU and a `drive` (`crank`, `sails` or `water`), `consumer` with a `rate`, `storage` with a `capacity`, and `conduit`. Pieces join the torque pieces on their four sides. The solver finds connected components by adjacency, sums supply and demand, fills stores from surplus and gives each sink a `share` from 0 to 1. Only components touched by a change are solved again.
- **Processing with a share.** An `auto` processor (D-056) with a `torqueSink` runs at its recipe time divided by its share, and stops at share 0. Its next completion is rescheduled on the event queue when the share changes.
- **Belts.** A belt is a tile entity with a direction and up to 4 item slots along it, moved by the network's share. Funnels pull from and push to containers; splitters alternate. Belts move what stands on them (players, drops).
- **Contraptions (engine 1 and 2).** A `contraption` component on a base (`bearing`, `piston`, `pulley`), glue cells marked by the glue tool, a block limit, and a move that lifts the glued cells into one entity, moves it over a set time and lays it down again. Movement checks every destination cell first.
- **Tracks and carts.** Track pieces are tile entities with a `track` component (D-157), not blocks, with a `track` shape (`straight`, `curve`, `slope`, `junction`, `booster`, `brake`, `buffer`, `trestle`) and a facing. Carts are zone entities that move along a track graph made from those shapes. A sim function `advanceCart(state, cart, dt)` is shared by the host and the client's prediction for the driver.
- **Islands.** `IslandDef` reuses the dungeon map format (D-108) with surface rooms only, plus `seeded` cells (ore, forage, spawn and drift spots each with a weight), an `outpost` rectangle, a `waystone` cell, a boss arena room and a region. `DriftKindDef` is a small generator: a blob size range, ground and stone, and loot tables.
- **Rescues and champions.** A dungeon fixture `captive` names a villager and the puzzle that frees them; a creature may be a `champion` with a rare drop given once per character.
- **Sky.** `SkyRegionDef`: name, neighbors on the chart, weather table, drift table, fish table, caravan table, a background look, and its islands.
- **Weapons and the combat mode.** A weapon fires on its cooldown in auto, or in manual only while its player holds attack with weapons drawn, toward the player's aim (a `strike` lands on the nearest creature within 30 degrees of the aim, or at its range along it). Three new patterns: `chain` (hits a creature and jumps to the next nearest up to `count` times), `trail` (leaves a lasting strip behind the player that hurts what walks in it), `gust` (pushes creatures away from the player, or pulls with `pull: true`). The validator learns their needs (`chain` a count, `trail` a time, `gust` a radius).

## 5. Content

### 5.1 Villagers (drafts)

| Villager | Role | Arrives when | Signature weapon | Sells | Services (3 and 6 hearts) |
|---|---|---|---|---|---|
| Ember | Tinkerer | A Torque machine has run (`count: torque_runs`) | Spanner (sword, `boomerang`) | Shafts, gearboxes, belts, glue, track, carts | Tune a windmill (+10 percent for a day); cart repaint |
| Atlas | Cartographer | The first biome island is discovered | Map tube (bow, `volley`) | Charts, the sky-boat dock and boat, the rope bridge kit, the grappling hook (3 hearts) | Mark the nearest unfound seeded spot; name an island on the chart |
| Greta | Guard captain | The first biome boss is soothed | Banner pike (sword, `thrust`) | Gale weapons, accessories, Eddy tokens exchange | Spar (a practice dummy fight that pays Combat XP once a day); temper skysilver weapons |
| Marlow | Sky sailor | The Helm is placed | Signal flare (staff, `lob`) | Sails, mast bearings, cloud bait | Read the wind (tomorrow's wind and a drifting island's region); a sailing song (+15 percent voyage speed for one voyage) |

Each has a story chapter for Gale (four steps, the last with a scene and a keepsake that tells of the Tender's travels, D-101), likes and dislikes, a schedule and a birthday. The villager cap during Gale is 20 (two petals open, D-094's reading).

**Rescued villagers** (new, outside the roster of 32, D-152). Two island dungeons each hide a villager, found behind a secret and held by something of the place. Freed, a rescued villager is the world's for good (D-095): they thank whoever freed them, sail home on their own and are at the plaza at the next 6:00, then take a home like any newcomer (a welcome token works, D-102), or wait at the plaza while the cap is full. The other three islands, the Burrow, the Rootcellar and the Roost hide nobody.

| Villager | Found | Held by | Freed by | Signature weapon | Sells | Services (3 and 6 hearts) |
|---|---|---|---|---|---|---|
| Fennick | The Sealed Vault, Ancient Ruins | A vault door that shut on them long ago (they slept, as the Keepers did) | The vault's turning statues, aimed together | Prospector's pick (dagger, `strike`) | Shovels, treasure maps, relic stands; buys relics | Appraise a relic (its story and a better price); dig here (marks a buried chest on the island the player stands on, once a day) |
| Tansy | The Glacier Halls, Frost Spire | A pillar of ice | The Ember Lantern's flame, or a torch held beside it for 10 s | Glass wand (staff, `chain`) | Colored glass, lanterns, stormglass windows (after the Roost) | Frame a window; blow a glass keepsake from a flower |

Each has a story chapter, likes, a schedule and a birthday like the others. With the four of 5.1 and these two, Gale's cap of 20 is met exactly.

### 5.2 Torque and kinetic machines

| Piece | Kind | Torque | Made from |
|---|---|---|---|
| Hand crank | Source | 4 TU while a player cranks | Planks, a copper shaft |
| Windmill bearing | Source (with sails) | 2 TU per sail block, times wind and height | Iron, planks |
| Sail block | Glued to a bearing | | Linen, planks |
| Waterwheel | Source | 12 TU steady, needs two water blocks beside it | Planks, copper |
| Shaft | Conduit | | Copper ingot |
| Gearbox | Conduit (turns and branches) | | Copper, iron |
| Flywheel | Store, 2,400 TU-seconds | | Iron, stone |
| Auto-sieve | Sink 8 TU | | A sieve, copper, gears |
| Auto-hammer | Sink 8 TU | | A stone hammer head, iron |
| Mechanical press | Sink 16 TU, an ingot to a sheet | | Iron |
| Crusher | Sink 16 TU, an ore chunk to 1.5 grit, which smelts and melts as a chunk | | Iron, cobblestone |
| Saw | Sink 8 TU, a log to 6 planks | | Iron |
| Fan | Sink 4 TU; with water on one of its sides it washes gravel to sand with a chance of an ore piece (D-154) | | Copper, linen |
| Winder | Sink 8 TU, winds an engine cart on the track beside it | | Iron, copper |
| Booster track | Sink 2 TU per piece while a cart is on it | | Track, copper |
| Belt | Moves at 1.5 tiles a second at full share | | Linen, planks |
| Funnel, splitter | | | Copper |

Windmill output: `tu = 2 x sails x windMul[wind] x heightMul(layer)` with `windMul = { calm: 0.5, breeze: 1, windy: 1.5, gale: 2 }` and `heightMul = 1 + 0.05 x (layer - 9)` above layer 9, where a piece on the ground stands (D-155). The wind of a day is drawn from the day and its weather (`balance.torque.wind`), not the world's dice. The Great Windmill (signature structure) is a bearing with 16 sail blocks or more.

### 5.3 Contraptions

- Glue: a reusable tool; aimed at a cell it marks or unmarks it for the nearest base within 8 tiles (glued cells must touch each other or the base). Up to 64 cells per contraption (`balance.contraptions.maxCells`).
- **Bearing:** turns its glued cells 90 degrees around its axis per pull, needs 16 TU for 2 s. Windmill sails glued to a bearing turn continuously while the wind blows and make Torque instead of using it.
- **Piston:** slides its cells 1 to 8 cells (its extension pieces) in its facing, 16 TU for 1 s a cell.
- **Pulley:** lifts or lowers its cells up to 8 layers, 16 TU for 1 s a layer.
- A **handle** beside a base runs one move when pulled, then the reverse move on the next pull.
- Riders: players and drops on top of a moving contraption move with it. A villager waits until it stops.

### 5.4 Carts and track

| Cart | Seats | Holds | Speed | Notes |
|---|---|---|---|---|
| Hand cart | 1 | 9 slots | 3 tiles a second while pushed | Pushed by walking behind it or riding and pushing off |
| Engine cart | 1 (the driver) | | Up to 6 tiles a second | A spring of 600 wind (one wind is one tile at full speed); wound 20 wind a second at a winder at full share, or 2 a second by hand crank |
| Rider cart | 2 | | Pulled | |
| Cargo cart | | 18 slots | Pulled | Opened when stopped; a funnel beside a stopped cargo cart fills or empties it |

- A train is an engine cart and up to five carts coupled behind it (`couple` on two carts that touch). A booster adds 3 tiles a second up to 9; a brake slows to a stop; a buffer stops a cart with no harm.
- On a slope up an engine slows by 1 tile a second per pulled cart; a hand cart needs a running push.
- A junction has a switch any player flips with `activate`; the cart takes the branch the switch shows.
- Trestle track can be placed over open sky when it continues track on its own layer, up to 12 cells from the nearest track standing on a block (`balance.track.trestleSpan`).
- Carts never leave the track, never fall, and stop at another cart. A cart left alone stays where it is. A cart whose track is broken under it stays on the cell as if it were there until it moves off, then the track ends there like a buffer.

### 5.5 The sky-boat and travel

- The **sky-boat dock** (Atlas) is placed at an island's edge facing open sky; the **sky-boat** is an item set at the dock. `board` on the boat (up to 4), then the helmsman picks a destination from the chart: any island in the current region or a neighboring one other than the Storm Belt (call 11), or home. An island not yet discovered shows as a shape in the clouds once Atlas has charted its region.
- A voyage is a `voyage` zone 24 tiles wide and `voyageLen` long (by distance on the chart: 20 to 60 s at the boat's speed). The boat moves forward by itself; the helmsman steers left and right. Clouds slow it a little, drift pockets give their drift table's catch to everyone aboard. A voyage cannot fail: it lands when the strip ends.
- The first voyage to an unknown island discovers it (`islands[id].discovered`, Exploration XP), and every island has a dock spot where the boat lands.
- As built (D-162): the first dock and boat are made at the workbench after the second Blooming, since Atlas comes only once an island is found; Atlas sells spares. Regions (`region.*`) and drift kinds (`drift.*`) are content lists of their own.

### 5.6 Biome islands

Each island is big: a place to spend an afternoon, not a stop on the way (D-153). **A first full exploration takes 2 to 3 hours alone** (about 45 minutes straight to the boss), so the five together are 12 to 15 hours of v0.5.

Every island has:

- **A surface of about 25 areas** (rooms with open sides in the map format, D-108), around 300 by 100 columns, with a dock spot, a waystone and an outpost. Day and night matter: some creatures, forage and fish come out only at night or in some weather.
- **Three or four landmarks**: structures drawn for that island alone, each with something to do or find (table below).
- **Two or three creature camps**, each led by a **champion**: a named, stronger creature with one attack of its own, whose rare drop (a weapon, an accessory or a recipe) comes the first time each character beats it. Camps fill again each morning, without the rare drop.
- **Resources for progression**: the island's two woods and two stones, seeded ore veins, forage, two or three crops and flowers to bring home, a fishing spot with three island fish, and **one material the Bloom needs** (table below).
- **Four to six puzzles** on the surface, with the pieces of v0.4 and one new piece per island.
- **Treasure**: three to five chests in sight and as many hidden (cracked walls, ledges only the grappling hook reaches, under sand, behind falls), a **relic set** of four (bought by Fennick now, shown in the museum in v0.8), a treasure map that leads to a buried chest, and the island's own weapons and accessory among those of 5.9.
- **A dungeon under the island**: two floors of about 10 rooms each in the grammar of D-106 (small keys, a rest room, shortcuts, a secret, a mini-boss), with the island's boss at the bottom. Two of the five also hide a trapped villager (5.1).
- **Atlas's survey**: five quests per island in the Almanac (its landmarks, its champions, its dungeon, its boss, its relic set) that lead a player around it without a guide.
- **A completion count** on the chart: landmarks, chests, secrets, camps, relics and the boss, so a player can see what is left. It is the world's, as the Almanac's counts are.
- A mural stone with a piece of the Tender's journeys.

| Island | Region | Landmarks | Dungeon below | Bloom material | New puzzle piece | Boss | Trapped |
|---|---|---|---|---|---|---|---|
| Mushroom Hollow | Home Skies | The Great Cap (a giant mushroom climbed by its gills), the Glow Grotto, the old Spore Mill (a broken Torque mill Ember can restore), the Fairy Ring | The Rootweb | Spore silk (sail cloth, belts, the glider's canopy) | Bounce caps (a spore pad that throws a player 3 tiles) | The Mycelial Mother | |
| Dune Atoll | Trade Winds | The Sunken Lighthouse, the wreck of a sand ship, the Oasis (a fishing spot), the Singing Dunes | The Buried Observatory | Sunstone (the Helm's compass) | Shifting sand (plates that sink and rise on a timer) | The Dune Warden | |
| Ancient Ruins | Trade Winds | The Clock Tower, the overgrown Library, the Statue Garden, the Aqueduct | The Sealed Vault | Old gears (the Helm's works, second-tier gearboxes) | Turning statues (aim a beam of light at a crystal) | The Ruin Sentinel | Fennick |
| Frost Spire | Shallows of Cloud | The Frozen Falls, the Hot Springs (a warm bath that heals), the Ice Bridge, the Summit | The Glacier Halls | Skysilver (tier 5 tools, mesh and chests) | Ice floors (a player slides until something stops them) | The Rime Stag King | Tansy |
| Ember Crag | Storm Belt | The Basalt Columns, the Tender's Forge, the Lava Falls, the Ash Garden | The Cinder Deep | Ember coal (tempers skysilver weapons to levels 4 and 5) | Cooling vents (a water bucket turns a vent to stone for a while) | Old Smolder | |

Life on the islands:

| Island | Woods and stone | Crops and flowers | Ore | Creatures |
|---|---|---|---|---|
| Mushroom Hollow | Capwood, spore stone | Glowcap, puffball, moon lily | Copper, iron | Sporeling, Cap Crawler, Glowmoth (chapter 09; the Rootcellar's sporeling and glowmoth are looks of these) |
| Dune Atoll | Palmwood, sandstone | Date palm, cactus pear, sun daisy | Copper, iron | Sand Skitter, Mirage Wisp, Cactus Knight |
| Ancient Ruins | Old oak, ruin brick | Ivy melon, temple rose | Iron, relics | Clockwork Sentry, Dust Scholar, Ivy Creeper |
| Frost Spire | Frost pine, rime stone | Snow pea, frost berry, star edelweiss | Iron, skysilver | Snow Puff, Icicle Bat, Rime Stag |
| Ember Crag | Ashwood, basalt | Fire pepper, ember bloom | Iron, skysilver, coal | Cinder Pup, Slag Snail, Ash Moth |

Islands' crops grow at home in their season, and 25 percent faster in their own region (5.11).

**Bosses** (solo health in brackets; all scale and have Assist, as D-112):

- **The Mycelial Mother** (500): spore puffs drift toward the player and burst into slowing clouds; she hides in one of five caps and the others puff; the Ember Lantern burns a cap's spores away.
- **The Dune Warden** (550): a sand cat that dives and surfaces under telegraphed mounds; a cracked mound after a dive leaves her dizzy.
- **The Ruin Sentinel** (600): floor plates light in a pattern before its beam sweeps them; the Seed Sling rings the bells on its shoulders to stop the sweep.
- **The Rime Stag King** (650): charges across ice, where players slide; snow pillars stop a charge and leave him stuck.
- **Old Smolder** (700): lava vents erupt in rings; a water bucket cools a vent into a stepping stone; he is only hurt while standing on a cooled vent.

### 5.7 Drifting islands

Four kinds in v0.5: **grove** (rare saplings and grafting samples), **outcrop** (ore spots of the region's tier), **ruined greenhouse** (seeds and flowers of other regions), **crashed caravan** (crates of the caravan table). One may appear at 6:00 with a chance by wind (`calm 0, breeze 0.1, windy 0.3, gale 0.4`) when none is in the region, and stays 2 to 4 days. The weather vane announces it a day ahead. Reached by sky-boat. A drifting island has no boss and is never built on (call 27).

### 5.8 Traversal

- **Rope bridge kit:** placed at an edge aimed across a gap, lays rope bridge cells over empty sky up to 12 cells to the first solid block, filling only empty cells.
- **Zipline:** two posts up to 24 tiles apart, the second lower; `ride` at the high post carries the player to the low one (a one-segment track for the cart engine).
- **Grappling hook:** used aimed at a solid block up to 8 tiles away with a clear line, it pulls the player onto the nearest standable cell beside it.
- **Gust Cloak** (accessory slot, the Roost's dungeon item): walking off a ledge glides up to 4 tiles before landing; works anywhere.
- **Glider** (after the Roost): held, glides as long as held, 1 layer down per 3 tiles forward. A glide that ends over the void sets the player down at the last ground, no harm (the edge guard, D-009).

### 5.9 Combat v1

- **The combat mode** (call 35 and 36): auto or manual, with the same weapons and numbers.
- **24 new weapons**, six per class, drafted below. Each has a source: crafted from Gale materials, a biome island chest, a boss, a rare creature drop, the Eddy's shop or a villager.

| Class | Weapons (pattern) |
|---|---|
| Sword | Skysilver sabre (slash), Gale cutlass (boomerang, a sword that throws), Stormglass edge (chain), Frost brand (slash, slows), Cinder blade (trail, burns), Ruin greatsword (strike) |
| Dagger | Dune fang (thrust, fast), Twin skysilver knives (volley), Spore shiv (thrust, poisons), Wind kunai (bounce), Ember flask (lob, a flask), Ivy stiletto (trail) |
| Bow | Palm bow (shot), Gale longbow (line), Frost bow (volley, slows), Storm crossbow (chain), Capwood bow (lob of spore arrows), Sentinel bow (shot, pierces) |
| Staff | Book of Breezes (gust, a book), Mycelial rod (summon spore pals), Stormcaller (chain), Healing parasol (heal), Lantern of the Crag (aura, burns), Ruin tome (shield, a book) |

- **12 new accessories** (wind charm: +1 roll; skysilver ring: attack speed; storm feather: chain count +1; desert veil: heat resist; frost amulet: slow resist; spore mask: poison resist; ruin seal: shield size; cinder pin; ranger's quiver; captain's sash; cloud boots: a double hop; Gust Cloak).
- **About 20 new creatures**: three per biome island (chapter 09's roster, one added to the Ruins and the Crag), Static Eel, Thunder Gull and three more on Storm Reef, two from drifting islands.

### 5.10 The Eddy (roguelike island)

- A small island that drifts in and docks once a biome boss has been soothed, with a whirl stone at its heart. Standing in the stone's circle and using it starts a run for everyone in the circle; others can join until the first wave starts.
- A run is ten waves of about 55 s in an `eddy` zone. After waves 1, 2, 3, 5, 7 and 9 each player picks one of three **boons** (run-only modifiers: damage, area, speed, cooldown, a borrowed weapon for the run, a heal). Wave 10 is a small boss: **the Gustling**. All players down ends the run; so does leaving.
- **Depth** is chosen up to the Blooms done (depth 3 in Gale): harder waves, more boons in the offer, better rewards.
- Rewards: **Eddy tokens** for each wave done (more at depth) and a chest at wave 10. Tokens buy accessories, weapons and cosmetics at the Eddy's shrine. Nothing is ever lost on a run that ends early.

### 5.11 Sailing the home island

- **Sails** are sail blocks glued to a mast bearing (a contraption). **The Helm** is a tile entity placed anywhere on home, made with old gears from the Ancient Ruins and a sunstone compass from Dune Atoll; it shows the chart. Sail area is counted from every mast on home.
- Setting a heading picks a neighboring region. Voyage time: `days = distance / (0.6 x (sailArea / 32) ^ 0.5 x windMul[wind])`, clamped to 1 to 3 game days. Life goes on during the voyage; arrival is at the next 6:00 after the time is done.
- A region swaps the weather table, the drift and fish tables, the caravan table and the sky's background. Region-only crops and flowers grow better in their region (+25 percent speed).
- The chart: Home Skies in the middle; Trade Winds, the Shallows of Cloud and the Storm Belt around it, each a neighbor of the other two.

### 5.12 Storm Reef and the Gale Roost (Bloom 3, Gale)

A hand-made capstone island in the Storm Belt (D-106): a surface of 6 rooms around a lightning-struck reef and the tower; three floors (the Lower Gallery, the Weather Rooms, the Crown) of about 9 rooms each, keys, rest rooms, shortcuts, secrets, a challenge room, a map and a five-piece mural. The theme is journeys: the Tender's weather tower, where the winds were sent to carry seeds across the sky. The mini-boss **the Gale Hen**, halfway, gives the **Gust Cloak**. Puzzles with wind vents (from v0.4) and new **gust doors** that open only while a fan blows on them, and **weather vanes** that turn a room's wind. **The Squall Matron** (Keeper, 1,100 solo), a storm bird nesting on the Gale Keystone Seed: her wingbeats push players toward the arena's open edges, cover blocks break the wind, and a glide back from a push brings the player above her nest, where she can be hit. Soothed, she gives the Gale Keystone and stays on the reef's crown.

### 5.13 The Gale tab and the capstone

Six chapters, about 48 quests: **Wind** (a crank, a shaft, the first machine, a windmill, a flywheel, the weather vane), **Works** (belts, a funnel line, glue and a piston, a lift, track and a hand cart, an engine and a train of three, a booster loop), **Skyward** (a dock and a sky-boat, the first voyage, three islands discovered, a waystone, a drifting island, an outpost), **Far Islands** (a Gale weapon, a biome boss, three biome bosses, the Eddy to wave 10, a skysilver tool), **Sailing** (sails, the Helm, a first voyage of home, each of the three regions), **The Roost** (into the Gale Roost, the Gust Cloak, the Squall Matron, Ready to Bloom, the third petal).

The capstone (chapter 05): an unattended kinetic sieve line (an auto-sieve fed by belt, emptied by funnel, that has made 200 things with nobody within 16 tiles), home sailed to 3 regions, 3 biome islands discovered, a contraption moved, and the Squall Matron soothed.

### 5.14 Festivals

- **The Fishing Derby** (summer 10, 9:00 to 17:00, from the second petal): a timed catch at 13:00 (5 minutes), scored by total stars and size of fish caught; Coral judges. Stalls: Coral (bait), Marlow (charts).
- **The Kite and Cloud Fair** (spring 21, from the third petal): a kite course at 14:00 where players glide through floating rings over the plaza (a glider loaned for the day); Atlas judges. Stalls: Ember (kites, decor), Thimble (wind-themed outfits).

### 5.15 Balance values (`balance.ts`, new)

`torque` (source TUs, sink TUs, flywheel capacity, wind and height multipliers), `belts` (speed, slots), `contraptions` (maxCells, move times, Torque per move), `carts` (speeds, spring size, wind rates, slope slow, couple limit 5), `track` (trestle span 12, booster gain 3, max 9), `sky` (voyage lengths, sail formula constants, region growth bonus 0.25), `islands` (catch-up cap = banked cap, outpost size 16), `drift` (chance by wind, stay days 2 to 4), `traversal` (grapple 8, cloak glide 4, glider 3 tiles a layer, bridge 12, zipline 24), `eddy` (waves 10, wave seconds 55, boon waves, token rates by depth), `skills` (XP for Engineering, Exploration, Husbandry, Friendship actions).

### 5.16 Balance check (so the done line is reachable alone)

- A solo player can run the Roost's capstone sieve line with one windmill of 8 sails on a breeze (16 TU) and one auto-sieve (8 TU).
- Sailing to all three regions takes at most 9 game days; a solo player can do it while doing other things.
- The Squall Matron at 1,100 health with Assist off is beatable by a solo player with a skysilver weapon at temper 2 and three accessories (checked by the scripted solo run).

## 6. Rules (`packages/sim`)

### 6.1 Torque

The network is rebuilt for the components a change touched: placing or breaking a source, sink, store or conduit, a sail count change, a weather or wind change at 6:00, a crank started or stopped, a machine starting or finishing. Supply is the sum of sources; demand the sum of running sinks. Surplus fills stores; a deficit drains them before shares fall. `share = min(1, (supply + storeDrain) / demand)`. A sink with share below 1 runs at that speed. The solver never runs on a tick with no change.

### 6.2 Belts and funnels

Each belt tile holds up to 4 items in order; at full share an item moves one tile every `1 / speed` seconds, scheduled as one event per moving belt piece, not per item (D-155). A funnel into a container inserts what reaches it and stops the line when full; a funnel out of a container puts one stack on the belt each time there is room. A player or drop on a belt moves with it.

### 6.3 Contraptions

A pull of a handle checks the base has Torque for the move and that every destination cell is empty or part of the same contraption. If one is not, the move is refused (`blocked`) and nothing moves. A move lifts the glued cells into a moving entity, moves it over its time and lays the cells down at the end. Players standing on it ride; a player standing in a destination cell makes the move wait up to 3 s, then it is refused. The contraption lives in its base's tile entity state, and a handle pulls the nearest base within 8 tiles (D-158).

### 6.4 Carts

As built (D-160): carts are a list on their zone and `advanceTrain` moves a whole train in one step, for the host and the driver's prediction alike; an engine with no wind or no lever brakes. `advanceCart` moves a cart along the track graph by its speed: an engine with wind and a driver holding forward speeds up to its top speed, back slows and reverses, nothing coasts down by `friction`. Wind falls by the tiles moved. A coupled train moves as one at the engine's speed, slowed on slopes. Junctions follow their switch. A cart stops at a buffer, a brake, another cart or the end of track. Riders' bodies follow their seat. `board`, `leave`, `couple`, `uncouple`, `drive` and `push` are player actions; a cart's position syncs as a zone entity.

### 6.5 Sky, voyages and islands

The sky-boat voyage builds a `voyage` zone from the route's seed, moves the boat forward every tick and the helmsman's steer sideways, and on its end moves every rider to the destination's dock spot. Discovering an island builds its zone from its map and the world seed. On entry to a frozen island zone, `catchUp` runs its growables and machines by the frozen time, capped at `banked.capHours`.

### 6.6 Sailing

The Helm's `setHeading` starts a voyage of home: `sky.voyage = { to, arriveTick }`. Game ticks and night skips move toward `arriveTick`; banked time never does. At the first 6:00 at or after it, `sky.region` changes, the forecast is rolled again from the new region, and drifting islands of the old region go.

### 6.7 Drifting islands

At 6:00, a roll by wind may add one drifting island to the current region (none if one is there). At `leavesTick` its zone is removed: players on it are set down at home, its drops go to the lost and found.

### 6.8 The Eddy

A run is a zone with a wave clock. Each wave spawns its creatures by depth and the number of players (scaled as bosses are). Boons are offered from the world RNG and are run-only modifiers. When a run ends for any reason, each player gets tokens for the waves done, and the zone is removed.

### 6.9 Combat

The three new patterns join the fifteen. Biome bosses use the boss phases and Assist of D-112. The Squall Matron's push is a status (`buffeted`) that moves a player toward the arena's edge; the arena's edge is guarded (no fall).

### 6.10 Skills

Engineering: machines built, contraptions moved, carts driven (per tile, capped a day). Exploration: islands discovered, waystones, voyages, drifting islands visited. Husbandry: animal products, pets and helpers cared for. Friendship: talks, gifts, story steps, festivals.

## 7. Network protocol (`packages/protocol`)

### 7.1 Client to server (new)

`combatMode` (auto or manual), `draw` (weapons out or away), the movement input's `attack` flag beside its aim, `crank` (start or stop), `glue` (cell), `pull` (a handle), `trackPlace` (shape and facing, through `place`), `board`, `leave`, `couple`, `uncouple`, `drive` (throttle -1 to 1), `push`, `switch` (through `activate`), `boatBoard`, `boatSet` (destination), `steer` (-1 to 1, in a voyage), `setHeading` (the Helm), `grapple` (cell), `glide` (held), `ride` (zipline), `eddyStart` (depth), `boon` (pick).

### 7.2 Server to client (new)

`torque` (a network's supply, demand and shares for the open machine screen), `voyage` (route, length, progress), `chart` (regions, islands discovered, the home voyage), `forecast`, `eddy` (wave, time, boon offer), `contraption` (moving entity with its cells and path).

### 7.3 Synced state

Per zone: carts (position, speed, riders, coupling), moving contraptions, belt items in view. World: `sky`, `wind`, `forecast` summary, `islands`.

### 7.4 Refusal reasons (new)

`no_torque`, `blocked`, `no_track`, `cart_full`, `not_coupled`, `too_many_cells`, `no_dock`, `not_discovered`, `no_line` (grapple), `run_started`, `not_drawn`.

## 8. Host (`packages/host`)

Zone lifecycle for `island`, `drift`, `voyage` and `eddy` zones (made and removed as above), per-zone interest for carts and contraptions, the network solver on change, and the forecast at 6:00. Dev presets: `torque` (a crank, shafts, machines), `works` (glue, a piston, track and carts), `sky` (a dock and boat, Mushroom Hollow discovered), `islands` (all five discovered), `sail` (sails and the Helm), `roost` (Storm Reef docked by sailing), `galeBloom` (capstone done).

## 9. Server and database

No new tables. The world save grows by `sky`, `forecast`, `wind`, `islands` and `drifting`; island zones are saved like dungeon zones. Save version 7.

## 10. Art checklist

Drawn in Dotquill in the PR that adds their content: Torque pieces (crank, shaft, gearbox, flywheel, bearing, sail, waterwheel, machines with 2 to 4 frames of the moving part), belts (4 frames), funnels, splitter, glue mark, piston and pulley heads, handle; track shapes (8) and carts (4), winder; sky-boat and dock, the Helm, the chart screen; the five islands' blocks (two woods and two stones each), crops and flowers (about 13), forage; about 20 creatures and 5 biome bosses (up to 48x48, D-096), the Squall Matron and the Gale Hen; 24 weapons, 12 accessories; the glider, cloak, hook, rope bridge, zipline posts; Storm Reef's tiles; the four villagers; drifting island grounds; the Eddy's whirl stone; sky backgrounds for four regions. Set pieces from pixelfx: the lightning strike on stormglass, the Squall Matron's wingbeat. Engine particles: wind streaks, spores, embers, snow.

## 11. Client

### 11.1 Screens and HUD

A machine screen shows its Torque share; a network overlay (a key or a button) draws shafts and their supply. Glue mode shows glued cells. The cart HUD shows speed, wind and the next junction's switch. The chart screen (Helm, dock, Atlas) shows regions, islands, the voyage and the forecast. The Eddy HUD: wave, time, boons; the boon pick is three cards. The voyage scene: the boat in a strip of clouds, steer by stick or keys.

### 11.2 Zones

Island, drift, voyage and Eddy zones use the zone restart of D-116. Region backgrounds replace the home sky's look by region.

## 12. Input on the three platforms

| Action | Keyboard and mouse | Touch | Gamepad |
|---|---|---|---|
| Drive a cart | W and S throttle | Stick up and down | Left stick |
| Board or leave | E on the cart | Tap the cart | A |
| Flip a switch, pull a handle | Right click | Tap | A at the aim |
| Glue | Glue tool, click cells | Tap cells | A on cells |
| Glide | Hold Space in the air | Hold the Roll button in the air | Hold B in the air |
| Grapple | Click with the hook | Tap the target | A at the aim |
| Steer the sky-boat | A and D | Stick | Left stick |
| Boon pick | 1, 2, 3 or click | Tap a card | D-pad and A |
| Draw or put away weapons (manual) | F | The Draw button, where there is something to fight | LT (Y is the bag) |
| Attack (manual, drawn) | Hold left click, aims at the cursor | Hold the use button; a finger on the world aims | Hold the right trigger, aim with the right stick |

## 13. Acceptance tests

Numbered after v0.4's 208. S: sim unit test. H: host integration test. C: content validation. P: Playwright.

**Track, combat mode**

209. S: in manual mode an aimed weapon fires only while attack is held, toward the aim, on its own cooldown; in auto it fires by itself at the nearest creature; self-centered patterns run on their timers in both modes.
210. S: the same weapon does the same damage a hit in both modes, and switching mode mid-fight keeps every cooldown.
211. H: the mode is saved with the character, and a companion fights in auto whatever its player's mode.

**Stage A, Torque**

212. S: a crank of 4 TU runs one auto-sieve of 8 TU at half speed, and two cranks at full speed; the finish time is rescheduled when the share changes.
213. S: a windmill's output follows sails, wind and height, and changes only at a weather change or a sail change.
214. S: a flywheel fills from surplus and keeps a machine at full share for its stored time after the source stops.
215. S: the solver runs only on a change: a tick with no change solves nothing.
216. S: a belt carries items into a funnel and a chest, stops when the chest is full, and carries a player standing on it.
217. S: an auto-sieve fed by belt runs through banked time and gives the same as a hand sieve's table.
218. S: Engineering, Exploration, Husbandry and Friendship gain XP from their actions.
219. S: the weather vane gives a 3 day forecast that the next 6:00 follows.

**Stage B, Works and Rails**

220. S: a piston moves its glued cells and back; a move into anything is refused and nothing moves; a player on top rides.
221. S: a contraption over the cell limit is refused with `too_many_cells`; nothing is ever broken by a move.
222. S: a pulley lift carries a player up 6 layers and down.
223. S: a hand cart moves when pushed and stops at a buffer.
224. S: an engine cart wound at a winder pulls three coupled carts, uses wind by distance and stops when it runs out.
225. S: a junction sends a cart down the branch its switch shows; a booster speeds it to at most 9 and a brake stops it.
226. S: trestle track can be placed 12 cells over open sky from standing track, not 13.
227. S: a cargo cart's slots are kept when it moves, saved and loaded; a funnel fills a stopped cargo cart.
228. H: two players ride one train; the driver's prediction and the host agree within a tile over 200 tiles.

**Stage C, Skyward**

229. S: a sky-boat voyage carries 4 riders to an island of its region or a neighboring one and discovers an unknown one; drift caught on the way goes to everyone aboard.
230. S: the sky-boat never reaches the Storm Belt; the home island under sail does.
231. S: an island zone is built from its map and the world seed; two seeds give different ore spots, the same seed the same.
232. S: an island frozen for 5 hours catches up its crops and machines on entry, capped as banked time.
233. S: building is refused on an island outside its outpost and allowed inside it.
234. S: a drifting island appears by its chance at 6:00, leaves after its days, sets players down at home and puts its drops in the lost and found.
235. S: the grappling hook pulls a player across a gap to a block 8 tiles away, not 9; the glider ends over the void at the last ground.
236. S: a trapped villager is freed by their room's puzzle, is the world's for good, is at the plaza at the next 6:00 and takes a free home, or waits while the cap is full.
237. S: an island's completion counts its landmarks, chests, secrets, camps, relics and boss for the world.

**Stage D, Far Islands**

238. S: each of `chain`, `trail` and `gust` hits what it should.
239. S: each biome boss's mechanic works (one test each), and each is soothed for good and thanks every character once.
240. S: a champion's rare item drops once per character; its camp fills again each morning without it.
241. S: an Eddy run spawns ten waves scaled by players and depth, offers boons on its six waves, and pays tokens for the waves done when it ends early.
242. C: every island walks from its dock to every area and dungeon room, a rescue room included, with only what the island and the Blooms before give; every seeded kind has its minimum of cells.
243. C: every island has at least 20 surface areas, 3 landmarks, 2 camps with a champion, 4 puzzles, 3 chests, a relic set of 4 and a dungeon of 2 floors with its boss.
244. C: every new weapon has a source, every boss a trophy, every creature its drops.

**Stage E, Sailing**

245. S: setting a heading starts a voyage of home whose time follows sails and wind; it arrives at the first 6:00 after its time, and banked time does not move it.
246. S: a region swaps weather, drift, fish and caravan tables; docked islands sail along; anchored ones stay.
247. S: region crops grow 25 percent faster in their region.

**Stage F, the Roost and the Blooming**

248. S: gust doors open only while a fan blows on them; the Gust Cloak glides 4 tiles.
249. S: the Squall Matron's push moves a player toward the edge and never off it; a glide back above the nest lets her be hit; soothed, she gives the Gale Keystone.
250. S: the capstone counts an unattended sieve line by things made with nobody within 16 tiles.
251. S: the third Blooming opens the third petal, grows home to 96 by 96 with every plot kept, and opens the Kite and Cloud Fair.
252. S: the Fishing Derby and the Kite and Cloud Fair judge solo and with four players.
253. S: the four Gale villagers arrive when their conditions hold.
254. S: the scripted solo run goes on from the second petal to the third, the Squall Matron fought with Assist off, one island explored fully and both trapped villagers freed.

## 14. Performance checks

- A Torque network of 200 pieces solves in under 1 ms after a change.
- 8 trains of 4 carts with riders keep the tick under budget; carts add under 2 KB/s per client.
- A 64-cell contraption moving keeps the tick under budget.
- Building an island zone (about 45 areas and rooms) takes under 10 ms; a voyage zone under 2 ms.
- An Eddy run with 4 players at depth 3 keeps the tick under 10 ms at its busiest wave.
- The load island gains a Torque line of 40 machines and 2 trains.

## 15. Build order

One PR each, in this order. Each stage ends with a deploy that is fun on its own. Art is drawn in the PR that adds its content. An island's creatures, champions, boss, weapons, accessory, relics and trapped villager come in that island's PR.

| # | Stage | PR | Contains | Passes |
|---|---|---|---|---|
| 0 | Track | Combat mode | The auto and manual toggle: sim, protocol, the attack and draw inputs on three platforms, the setting. Can go in any time; proposed first, so it is in the next playtest | 209 to 211 |
| 1 | A Torque | Content | Torque pieces, machines, belts, the weather vane, the four new skills, Ember, the Wind chapter, sprites | |
| 2 | | Sim and host | Network engine and solver, machines with a share, belts and funnels, wind and forecast, skills, save 7 | 212 to 219 |
| 3 | | Client | Machine shares, network overlay, belts drawn, the forecast | |
| 4 | B Works and Rails | Content | Glue, bearing, piston, pulley, handle, sails, track, carts, winder, rope bridge, zipline, the Works chapter, sprites | |
| 5 | | Sim and host: contraptions | Glue, moves, riders, the Great Windmill | 220 to 222 |
| 6 | | Sim and host: carts | Track graph, `advanceCart`, coupling, winders, boosters, junctions, trestles, cargo, ziplines | 223 to 228 |
| 7 | | Client | Glue mode, moving contraptions, carts, driving on three platforms | |
| 8 | C Skyward | Content | Atlas, the dock and boat, drift kinds, traversal gear, the Skyward chapter, sprites | |
| 9 | | Sim and host | Island zones and seeds, catch-up, outposts, voyages, drifting islands, grappling and gliding, champions, rescues, completion | 229 to 237 |
| 10 | | Client | Chart and completion, voyage scene, island travel, glider and hook | |
| 11 | D Far Islands | Content and sim: combat v1 | The 3 patterns, crafted and Eddy weapons, accessories, Greta, the Eddy, the Far Islands chapter | 238, 241 |
| 12 | | Client | Boon cards, Eddy HUD | |
| 13 | | Island | Mushroom Hollow and the Rootweb, the Mycelial Mother | 239 to 240, 242 to 244 for it |
| 14 | | Island | Dune Atoll and the Buried Observatory, the Dune Warden | the same |
| 15 | | Island | The Ancient Ruins and the Sealed Vault, the Ruin Sentinel, Fennick | the same |
| 16 | | Island | Frost Spire and the Glacier Halls, the Rime Stag King, Tansy | the same |
| 17 | E Sailing | Content and sim | Sails, the Helm, Marlow, regions and their tables, the Sailing chapter | 245 to 247 |
| 18 | | Client | The Helm, region skies, the voyage of home | |
| 19 | | Island | Ember Crag and the Cinder Deep, Old Smolder | the same as 13 |
| 20 | F the Roost and the Blooming | Content | Storm Reef, the Gale Roost map, the Gale Hen, the Squall Matron, the Gust Cloak, the festivals, the Roost chapter, the third Blooming | |
| 21 | | Sim and host | Gust doors, the Matron, the capstone, the third Blooming, festivals | 248 to 253 |
| 22 | | Client | Festival screens, the Blooming 3 look | |
| 23 | Wrap-up | | Load checks, the solo run to the third petal, balance pass, changelog | 254, section 14 |

Rows will split when they are built, as in v0.4; an island is likely two PRs (its surface, then its dungeon). About 30 PRs in all.

## 16. Definition of done

All acceptance tests pass in CI. The solo check (the scripted run to the third petal) and a playtest succeed on the live site and on the Android test build, solo and with four players, one of them on a sailing voyage, and one playing in manual mode. `CHANGELOG.md` and the decisions log are updated. The v0.6 hardening pass is opened.

## 17. Open after this spec

- Names and lines of the four villagers and the bosses (drafts for the owner).
- Names and lines of Fennick and Tansy, and which villagers hide in later Blooms' dungeons.
- Whether the Eddy's depth should also be capped by the Combat skill.
- Whether drifting islands should come in the empty world's banked time (proposed: no, D-007).

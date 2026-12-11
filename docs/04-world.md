# 04. World, Building and Time

## Tile and height model

- The world is a 3D grid of cells `(x, y, z)`: x east, y south, z up. Each cell holds one block id or is empty (void or air).
- 16 height layers per zone (`z` 0 to 15). The home island surface starts at `z = 8`, leaving room to dig down and build up.
- Rendering is 2D pixel art in a 3/4 top-down view. A block draws a 16x16 top face and a 16x12 front (south) face (D-066).
  - Screen position: `sx = x * 16`, `sy = y * 16 - z * 12`. One layer up is 12 pixels up the screen.
  - Draw order: by `y`, then `z`. Entities sort with tiles by their feet `(y, z)`.
  - A top face is drawn only if the cell above is empty. A front face is drawn only if the cell to the south is empty.
  - Where ground ends, its top and front get rounded corners and an outlined edge, picked from the neighbors (D-067). Ground joins ground of any kind, and water, on the same layer. Every full block has one: rough for natural ground, cobblestone and leaves, straight for anything built, foam where water meets the land (D-068).
  - Leaves have holes, so a trunk and the leaves deeper in a canopy show through them, and they sway in the wind. Water is see-through, so a pond shows its bed, and sits a little lower than the ground around it (D-068).
  - Height reads by shade: each layer below the ground underfoot is dimmer and cooler, and each layer above it is lighter, up to full color two layers up (D-067).
  - When the local player is hidden behind taller blocks, those blocks fade to 40 percent opacity within a 2 tile radius.
- Shapes: cube, slab (half height), stairs (directional), ladder, fence, liquid. Tile entities (machines, crops, furniture) occupy the air cell on top of a solid block and may have multi-cell footprints.

## Movement on heights

- Characters have continuous `x, y` and a discrete standing layer `z`.
- The body is 0.6 tiles wide and shallow front to back (0.15 behind the feet, 0.05 in front), so feet meet what they walk into and slip a little behind a chest or a block to the south. A blocked step goes as far as it fits. The Azalea is walked through (D-169).
- Walking onto a cell 1 lower: automatic hop down. Up to 3 lower: hop down with a short landing pause. More than 3: blocked unless gliding.
- Walking up requires stairs, a slab step (half then full), or a ladder.
- **Edge guard:** walking into void is blocked by default. Holding the Leap action allows stepping off. Falling into the void triggers the forgiving respawn (see combat chapter).

## Targeting and building

- Reach: 4 tiles from the character (upgradeable).
- The cursor (mouse, touch point or gamepad reticle) picks the topmost visible cell under it.
- Place rules:
  - Targeting a top face places on top of it.
  - Targeting empty void next to an existing block at the character's foot layer places at that layer (bridge mode). This is how the island grows outward.
  - Layer Up and Layer Down actions shift the target layer explicitly. A ghost preview shows the exact cell and turns red when invalid.
- Blocks need support: a new block must touch an existing block (face adjacent). There is no gravity for terrain, floating builds are fine once anchored, matching the sky theme.
- Breaking takes `hardness / toolPower` seconds. The wrong tool kind takes 3 times as long and still drops (cozy). A tool below the block's minimum tier drops nothing. Broken blocks drop items as entities that drift toward the nearest player. Drops never fall into the void, they hover at the edge.
- Blueprint tool (later milestone): select a region, save, share, and place as a ghost that players fill in or that golems build.

## Zones

A zone is an independent tile space with its own chunks and entities.

| Zone type | Lifetime | Description |
|---|---|---|
| Home island | Permanent | Starts as a 5x5 grass patch (25 tiles) with the Heartwood Tree and the Azalea bud. Buildable area grows with Blooms from 48x48 to 256x256 columns |
| Anchored biome islands | Permanent once discovered | Meadow Shelf, Dune Atoll, Frost Spire, Mushroom Hollow, Storm Reef, Ember Crag, Ancient Ruins. Hand-made maps with details picked by the world seed (D-149). Limited building (outposts) |
| Drifting islands | Temporary, 2 to 4 in-game days | Small procedurally generated resource islands that float past on the wind. Announced by the weather vane. Good for rare saplings, ores, relics |
| Dungeons | Instanced, reset on leaving | One capstone dungeon per age, plus repeatable delves |
| The Underside | Permanent | A dim realm on the underside of the islands. Its own material age |
| Realms | Permanent once opened | Portal destinations: the Gloaming Wood, the Cinder Deep, the Halcyon Heights |
| Pocket rooms | Permanent | Small interiors inside a block (see tech chapter). Building interiors use the same mechanism |
| Visiting | Session | Another world's home island, joined as guest |

Travel: rope bridge and sky-boat (Gale), airship (tech branch), waystones and portals (magic branches), sky rails between owned islands.

### Generation

- Deterministic from `(worldSeed, templateId, index)`. Templates define size, height noise parameters, block palette, feature placement rules (trees, ore nodes, ruins, spawn points) and creature tables.
- `tools/worldgen-preview` renders any template and seed to a PNG for review.

## Rooms and housing validity (engine 1)

A **room** is an enclosed region found by flood fill at floor level:

- Bounded by walls or fences at least 2 high with at least one door, has a roof, floor area between 12 and 120 tiles.
- A valid **home** additionally has a bed, a light source and one comfort item (table, chair or decoration), and is not already claimed.
- Rooms get a computed `comfort` score from furniture variety, light and size. Villager happiness and island rating read it.
- Room detection re-runs only for regions touched by block changes.

## Time and calendar

- 1 in-game day = 20 real minutes by default (world setting 0.5x to 2x). Day runs 6:00 to 4:00 (22 game hours, D-324; it ran 6:00 to 2:00 until v0.9), with night from 18:00. At 4:00 everyone still awake gets the woozy debuff until they sleep.
- If all online players are in bed, the night skips.
- 4 seasons of 14 days: Spring, Summer, Autumn, Winter. A year is 56 days (D-302).
- The world only advances while live. See Banked time in the netcode chapter for the offline rules.

## Seasons

| Season | Effects |
|---|---|
| Spring | Fast sapling growth, rain common, spring crops |
| Summer | Heat boosts Blaze and Solar flowers, strong sun for solar devices, storms on Storm Reef |
| Autumn | Best foraging, harvest festival, strong steady wind (kinetic bonus) |
| Winter | Outdoor crops need a greenhouse or frost-hardy seeds, snow, ice fishing, starlight is strongest |

## Weather

One weather per day per world, rolled each morning from a seasonal table, with a 3 day forecast once the weather vane is built.

| Weather | Gameplay effect |
|---|---|
| Clear | Baseline |
| Rain | Waters crops, fills barrels, Wet mutation chance, better fishing |
| Thunderstorm | Rain effects, lightning rods generate Spark, Shocked mutation chance |
| Windy | Windmills at 150 percent, drifting islands more likely, Windstruck chance |
| Heatwave | Scorched mutation chance, crops need double water, crucibles work faster |
| Cold front | Frozen mutation chance, slower growth |
| Fog | Rare creatures appear, reduced view, Shadow flowers boosted |
| Golden hour | Golden mutation chance, shop prices better |
| Star shower | Night only, starlight collectors at 300 percent, Stellar flowers boosted |
| Prismatic skies | Very rare, Rainbow mutation chance, festival mood for villagers |

Weather effects are modifiers applied to the world for the day. Mutation mechanics are in the farming chapter.

## Light and safety

- Home island is safe by default: no hostile spawns, ever, outside player-started raids.
- Light level matters only in dungeons, the Underside and realms.

## Land plots

Inspired by Forager.

- Besides bridging block by block, the island grows in **plots**: 12x12 regions adjacent to existing land.
- Raising a plot costs a Land Seed (from Almanac quests, Merit and Pels, rising in cost). The player chooses which side to raise.
- Before confirming, three random **feature cards** are offered for that plot and the player picks one: pond, grove, clay bank, ore outcrop, flower meadow, old ruin, hot spring, stone arch, hilltop (higher terrain), cove (lowered edge for nets and fishing).
- The plot rises from the clouds with a short animation, partially filled with terrain and its feature. The rest is void to build into.
- Plot count caps by Bloom: 6, 14, 24, 36, unlimited within the 256x256 area.

## Sailing the home island

Unlocked in Gale. Inspired by Raft.

- Build **sails** (multiblock, more area means more speed) and a **Helm**. The island itself becomes a slow vessel.
- The **sky chart** is a region map: Home Skies, Trade Winds, the Shallows of Cloud, Storm Belt, Aurora Reach, the Quiet Deep, Sunward Shelf. Each region has its own weather table, drift table, cloud fish, drifting island types, caravans and one or more anchored islands nearby.
- Sailing is a decision, not a chore: set a heading at the Helm, travel takes 1 to 3 in-game days depending on sails and wind, and life on the island continues during the trip.
- Anchored islands stay where they are on the chart. Being in the same region makes them a short sky-boat trip. Waystones and later the airship reach them from anywhere.
- Some crops, bees and stars only thrive in certain regions, which gives reasons to move with the seasons.
- Implementation note: the island does not move in tile space. Sailing changes the world's `skyRegion` and a travel timer, and swaps background parallax, weather and tables.

## The Azalea

A unique tile entity at the island's heart with five petals. Each Blooming (see the progression chapter) opens a petal, changes the island's sky palette and ambient music layer, raises caps and brings a villager wave. It is the default respawn point, the fast-travel home anchor and the place where callings are switched.

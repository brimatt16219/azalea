# 09. Combat, Adventure and Lore

## Principles

- Cozy first. Danger is opt-in: it lives on other islands, in dungeons, the Underside and realms. The home island never has hostile spawns except during a raid the group started or accepted.
- Light real-time action, readable on a phone. No combos to memorize.
- One victory unlocks progress for the whole world.

## Combat model (engine 9)

- Stats: health (hearts, 2 HP each, start with 5 hearts), energy (shared with tool use), attack, defense, crit chance, move speed.
- Weapons: sword (arc swing), spear (thrust, reach), hammer (slow, area), bow (aimed, uses arrows), staff (casts its bound spell). Charged attacks by holding.
- Dodge roll with brief invulnerability and a cooldown. Shield accessory enables a timed block.
- Damage: `max(1, attack * weaponMult * crit - defense * 0.5)`. Status effects are modifiers: slowed, soaked, chilled, burning (cozy: "singed"), dazzled, rooted.
- Aim: toward the cursor on desktop, toward the movement or right stick direction on touch and gamepad, with gentle auto-aim to the nearest enemy in a 45 degree cone.
- Creatures use behavior trees: wander, notice, telegraph (always at least 0.5 seconds of visible wind-up), attack, recover, flee.
- Friendly fire is off. Healing food can be used any time.
- Defeated creatures "poof" into petals and drift off. No gore.

## Death and falling (forgiving)

- At 0 health or on falling into the void: the character wakes at their bed (or the Azalea), keeps every item, loses 5 percent of carried Petals (cap 500), and has the **woozy** debuff (minus 20 percent move and work speed) for 2 in-game hours.
- In dungeons, teammates can revive a downed player within 20 seconds.
- World setting "Harsher" changes this to dropping the non-equipped inventory in a recoverable satchel at the island edge or dungeon entrance. Nothing is ever deleted.

## Creatures (sample roster by zone)

| Zone | Creatures | Notes |
|---|---|---|
| Meadow Shelf | Puffbun, Thistle Imp, Gust Sprite | Starter danger |
| Dune Atoll | Sand Skitter, Mirage Wisp, Cactus Knight | |
| Frost Spire | Snow Puff, Icicle Bat, Rime Stag | |
| Mushroom Hollow | Sporeling, Cap Crawler, Glowmoth | |
| Storm Reef | Static Eel, Thunder Gull | |
| Ember Crag | Cinder Pup, Slag Snail | |
| Ancient Ruins | Clockwork Sentry, Dust Scholar | Relics |
| Underside | Gloom Mote, Hollow Lantern, Root Lurker | Light matters |
| Realms | Unique sets per realm | |

Many creatures can be **befriended** with the right food instead of fought, which also counts for Echo Jars and the Codex.

## Dungeons and bosses

- **Capstone dungeons:** one each for Hearth and Gale, and one per Adventure chapter in Canopy. Instanced per party, hand-authored room sets assembled procedurally (entrance, 6 to 10 rooms, puzzle room, treasure room, boss arena). Puzzles use the game's own verbs: place blocks, power a shaft, grow a vine bridge.
- **Repeatable delves:** shorter random dungeons with scaling tiers for materials, accessories and relics. Daily first-clear bonus.
- **Bosses:** each teaches and tests one mechanic and drops the Keystone Seed for its age plus a trophy for the museum.

| Boss | Where | Mechanic |
|---|---|---|
| Old Mossback | Rootcellar (Hearth) | Dodge slams, hit the glowing moss |
| The Squall Matron | Gale Roost (Gale) | Wind pushes players toward edges, use cover blocks |
| Dune Warden, Rime Stag King, Mycelial Mother | Biome islands | One each, need any three for the chapter |
| The Unraveled | Aspectry | Match aspects |
| The Lamplighter | Underside | Keep braziers lit |
| Realm wardens (3) | Realms | Use realm traversal gear |
| The Hollow Sky | Full Bloom | Multi-phase finale that uses every branch, on the home island's sky, cannot damage builds |

- Boss health scales with party size. Assist mode is a world setting.

## Raids and island events

- **Raids are opt-in.** Sources: lighting the Beacon Brazier (player-started), or a forecast "Gust Goblin sighting" that the group accepts or declines at the notice board. Declining has no penalty.
- Raids come in waves at the island edge, announced a full in-game day ahead. Raiders **cannot break blocks, steal from chests or trample crops**. They try to snatch decoy "treasure piles" from the raid plaza. Losing costs only the wager set at the start. Winning gives raid tokens for cosmetics and rare seeds.
- Defenses: villager guards, golems with guard cores, spell turrets, traps (bouncy, sticky, gusty).
- **Gentle bad events** replace attacks for worlds with raids off: storms that scatter loose items, a crop blight curable with a tonic, a mischievous cloud that follows a player. All are forecast and none occur offline.

## Biome islands and exploration

- Anchored islands each hold: a unique wood and stone set, 2 to 3 unique crops and flowers, ores of a tier, creatures, a villager to recruit, a boss, a waystone to activate, and a small buildable outpost area.
- Drifting islands are surprise content: a ruined greenhouse, a crashed caravan, a giant beehive, a meteor (starmetal).
- **Cartography:** a sky map fills in as islands are discovered. Exploration XP for firsts.

## Traversal gear (its own progression)

| Tier | Gear |
|---|---|
| Wind | Rope bridge kit, zipline, sky-boat |
| Far Islands | Glider (hold to glide, lets players leap gaps and descend more than 3 layers), grappling hook, cloud boots (double hop) |
| Mid branches | Mounts (cloud ram, giant moth), waystones (fast travel between activated stones), Bridge Charm |
| Late | Jetpack (Spark), rod of the skies (Nectar), mantle of the Sail (Starlight), airship |
| Endgame | Free flight on owned islands |

## The Underside and realms

- **The Underside:** reached by descending a root shaft from the home island once the Adventure branch opens. A dim, beautiful, upside-down landscape of roots and glowing fungi. Materials: umbrite, gloomshroom, root amber. Light management matters. Spooky-cute tone.
- **Gloaming Wood** (Twilight Forest inspiration): perpetual dusk forest of giant trees, mini-dungeon landmarks, Gloamwood.
- **Cinder Deep** (Nether inspiration): warm cavern realm of magma rivers, friendly forge spirits, Cinderite. Fast travel shortcut network.
- **Halcyon Heights** (Aether inspiration): bright high-sky realm of cloud blocks, floating gardens, Halcyon metal.
- Each realm has a portal frame multiblock with a unique activation, a warden boss, a villager and a set of crops, fish and creatures for the Codex.

## Lore and archaeology

- The slow story: why the world broke into islands, who tended the first Azalea, and what the Hollow Sky is. Told only through found things.
- **Relics** from dig spots, void fishing, ruins and delves: murals (assemble from fragments), journals, songs, broken devices to restore.
- Restored relics go to the museum's Lore Wing. Completing a lore set unlocks a memory scene (a short playable or animated vignette) and sometimes a lost recipe.
- A recurring NPC, the Wandering Archivist, trades for duplicates and gives hints.

## Tempests (Full Bloom)

Inspired by Necesse's incursions. Repeatable, opt-in challenge islands for after the finale.

- A Tempest is a temporary storm-island reached from the Storm Gate. Each has an objective (clear, survive, escort a lantern, gather under pressure, a boss) and a **tier** that scales without limit.
- Before entering, players choose **modifiers** (stronger wind, low light, no healing food, timed) that raise the reward multiplier.
- Rewards: cosmetics, furniture sets, rare seeds and saplings, trophy decor, Seed Points. Never power that is required elsewhere.
- Solo and group brackets on the leaderboard. Scaling starts at one player.

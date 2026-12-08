# 09. Combat, Adventure and Lore

## Principles

- Cozy first. Danger is opt-in: it lives on other islands, in dungeons, the Underside and realms. The home island never has hostile spawns except during a raid the group started or accepted.
- Light real-time action, readable on a phone. No combos to memorize.
- One victory unlocks progress for the whole world.

## Combat model (engine 9)

- Stats: health (hearts, 20 HP each, start with 5 hearts, healed by food, D-087), attack, defense, crit chance, move speed.
- **Auto-attack (D-071), in the manner of Vampire Survivors.** Equipped weapons attack by themselves whenever a creature is in their range. The player walks and dodges. There is no aiming and no attack button, which plays the same on a phone, a gamepad and a keyboard.
- **Manual mode (D-151).** A player who likes to aim turns auto off: they draw their weapons, aim, and hold attack, as in Core Keeper or Terraria. The numbers are the same in both modes.
- **Weapon slots:** one at the start, a second after the second Blooming, a third after the fourth. Weapons sit in their own slots, apart from the hotbar, so tools stay in hand while exploring.
- **Weapons** each have an attack pattern, an effect drawn with engine particles or a baked set piece (D-064), and abilities that trigger by themselves on their own timers. Roles mix freely:

| Role | Examples |
|---|---|
| Damage | Sword (sweeping arc around the player), spear (long thrust at the nearest creature), hammer (slow ring of shockwaves), bow (arrows at the nearest), popgun (fast shots, short range), staff (orbs that seek) |
| Healing | A bloom wand that heals the player and friends nearby every few seconds, a lantern that leaves a healing glow where it is set down |
| Utility | A bell that slows creatures around the player, a fan that pushes them back, a shield charm that blocks the next hit on a timer |
| Summons | A tome that calls sprites to fight alongside, a seed pouch that plants a turret flower for a while |

- Weapons come in four classes, sword, dagger, bow and staff, and every weapon is unique (D-098). Better weapons are new weapons: made from each Bloom's materials, found in dungeons and on bosses and creatures, and from Bloom 4 made through each calling. They can be tempered, reforged and enchanted (chapter 06). Their abilities, ranges and cooldowns are content (engine 3 and 5 data), so a new weapon needs no engine change (rule 3).
- **Dodge roll** with brief invulnerability and a cooldown. It is the one combat button.
- Damage: `max(1, attack * weaponMult * crit - defense * 0.5)`. Status effects are modifiers: slowed, soaked, chilled, burning (cozy: "singed"), dazzled, rooted.
- Creatures use behavior trees: wander, notice, telegraph (always at least 0.5 seconds of visible wind-up), attack, recover, flee. Hordes are capped per zone to protect the tick and network budgets (chapter 01), so a fight feels busy without hundreds of bodies.
- Friendly fire is off. Healing food can be used any time.
- Defeated creatures "poof" into petals and drift off. No gore.

## Gems and rarity (v0.7, D-202)

Inspired by Apotheosis. A weapon or an accessory found in a chest, a camp or on a boss rolls a **rarity** (common, fine, rare, wondrous) that adds one to three small bonuses from its class's list, and may have **gem sockets** (up to 2). **Gems** are found by mining and sieving deep stone and in dungeons; set in a socket, a gem gives a stat (a ruby more power, a sapphire a slower cooldown, an amethyst a little healing). Gems can be taken out again at Odette's anvil for a few Pels, never broken. A weapon stays itself: nothing evolves into another weapon (D-098), and crafted weapons keep their stars instead of a rarity.

## Death and falling (forgiving)

- At 0 health or on falling into the void: the character wakes at their bed (or the Azalea), keeps every item, loses 5 percent of carried Pels (cap 500), and has the **woozy** debuff (minus 20 percent move and work speed) for 2 in-game hours.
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
| Ember Crag | Cinder Pup, Slag Snail, Ash Moth | |
| Ancient Ruins | Clockwork Sentry, Dust Scholar, Ivy Creeper | Relics |
| Underside | Gloom Mote, Hollow Lantern, Root Lurker | Light matters |
| Realms | Unique sets per realm | |

Many creatures can be **befriended** with the right food instead of fought, which also counts for Echo Jars and the Codex.

## Dungeons and bosses

- **Every Bloom ends on a dungeon island (D-070).** When the rest of a Bloom's capstone is done, an island with a biome of its own drifts in and docks at the home island's edge. Its dungeon holds creatures, puzzles and treasure, and the boss at its end opens the way to the Blooming. Eventful, challenging, rewarding and above all fun, and every one of them can be beaten alone.
- **Capstone dungeons (D-106):** one per Bloom, plus one per Adventure chapter in Canopy. One per world, shared by everyone in it (D-095). Each is **a whole island and a dungeon of three floors, made by hand as one map**: the surface to explore, then floors with their own look, creatures and idea, about 27 to 30 rooms in all, a 45 to 75 minute first clear for one player that can be spread over sessions. Every one has small keys, a **dungeon item** won from a mini-boss halfway down (a new verb kept forever and useful at home), the Keeper's key, rest rooms, shortcuts back up, secrets, a challenge room, a map, and a mural in five fragments. Puzzles use the game's own verbs plus the dungeon item. The full shape is in `25-milestone-v0.4-spec.md`, 5.12.
- **Repeatable delves:** shorter random dungeons with scaling tiers for materials, accessories and relics, assembled from room sets by seed. Daily first-clear bonus.
- **The roguelike island (D-072):** a separate mode beside the delves. It summons the player into a run of waves with level-ups chosen during the run, and a run ends without loss. How deep a run can go is capped by the Blooms done, so it grows with the world. Its own rewards.
- **The Keepers (D-107):** before the sky broke, the Tender who tended the first Azalea gave each of its five Keystone Seeds to a creature to keep. Each capstone boss is that Keeper, still guarding its seed and wary of anyone who comes for it. A Keeper teaches and tests one mechanic (often with the dungeon item) and is **soothed, not slain**: it gives up the seed and a trophy, calms, and stays on its island as a friend to visit. In the finale, the five Keepers come to help.
- **Meaning:** each capstone dungeon's theme is the meaning of its Bloom, and its mural tells one piece of the Tender's story.

| Bloom | Meaning | Island, dungeon | Keeper | Dungeon item | Mechanic |
|---|---|---|---|---|---|
| 1 Sprout | Beginnings | Meadow Shelf, the Hollow Burrow: the Tender's seed vault under the Elder Stump | The Great Puffbun, who swallowed the seed to keep it safe | Seed Sling: ring bells, grow leaf pads, plant from afar | Read the landing rings and shadows; a seed in her yawn leaves her dizzy |
| 2 Hearth | Home | Mosswood, the Rootcellar: the cellar of the Tender's own house | Old Mossback, the household tortoise asleep on the hearthstone | Ember Lantern: carry fire, light the dark, wake glowing moss | Dodge slams, lead him onto glowing moss so the weapons hit |
| 3 Gale | Journeys | Storm Reef, the Gale Roost: the Tender's weather tower | The Squall Matron, a storm bird nesting on the seed | Gust Cloak: a short glide over gaps (the first step to the glider) | Wind pushes toward edges, use cover blocks and glide back |
| 4 Canopy | Many hands | Proposed: the Lattice Grove, a tree town woven by many hands | Proposed: the Weaver, a great moth | Proposed: Grapple Vine | To be designed in the Canopy pass |
| 5 Full Bloom | Wholeness | The way to the Hollow Sky | The Hollow Sky, with the five Keepers at the players' side | Every item so far | See below |

Names are to confirm with the owner.

The other bosses:

| Boss | Where | Mechanic |
|---|---|---|
| Dune Warden, Rime Stag King, Mycelial Mother, Old Smolder, Ruin Sentinel | Biome islands | One each (the last two added in D-149), need any three for the chapter |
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

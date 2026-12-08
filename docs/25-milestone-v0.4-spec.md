# 25. Milestone v0.4 "Town": Build-Ready Spec

Prerequisite: v0.3 "Forge and Kitchen" is merged (`24-milestone-v0.3-spec.md`). This spec follows the same layout and only describes what v0.4 adds or changes. Anything not mentioned works as in v0.3.

Status: **hardened draft, waiting for owner approval.** Nothing in here is built until this document is merged. Section 1 lists the calls the owner should look at first.

All numbers are starting values and live in `packages/content/src/balance.ts` (rules) or in content definitions (per item, villager, quest, creature), never inline. Villager names, personalities, likes and lines are placeholders written for the owner to rewrite (open question 4 in the decisions log).

## Goal

Hearth ends. The island becomes a town: neighbors who have lives of their own, remember what you give them and ask for small favors; a notice board where the town proposes buildings and everyone chips in; Merit and licenses for doing a bit of everything; a cafe, feasts and the first animals; furniture to make a house a home; and festivals. Danger arrives too, gently and only off the island: weapons that fight by themselves, a dodge roll, and the first two dungeon islands that drift in and dock at the edge, one to finish Sprout and one to finish Hearth. The milestone ends with the second Blooming.

**Done when (roadmap):** a festival day feels like an event solo and with four players, a villager runs a field alone, and the Hearth capstone is completable. Target length of what v0.4 adds: 12 to 16 hours alone, less with friends.

The owner chose (2026-12-06) one milestone built in stages, with combat early, nothing deferred, and villagers drafted by Claude for the owner to rewrite (D-093).

## 1. Calls made in this pass

Places where the design docs were silent, disagreed with each other, or asked for more than one milestone can hold. Each has a recommended answer already written into this spec. Entries marked **owner** change scope or feel and deserve a real look.

| # | Question | Answer in this spec | |
|---|---|---|---|
| 1 | v0.4 is about twice v0.3 | **One milestone in six stages**, each playable and deployed on its own: Neighbors, Adventure, Town, Hospitality, Home and Ranch, Festivals and the second Blooming. About 30 PRs. See section 15 | D-093 |
| 2 | Where combat goes | **Stage B**, right after villagers. The Sprout dungeon island is finished there, so the new verb is playtested early and the Rootcellar of stage F builds on a tested engine | D-093 |
| 3 | Which villagers arrive when. Chapter 05 has the Hearth Blooming bring the tavern keeper, tailor, rancher, fisher and smith's apprentice. Chapter 10 lists nine Bloom 2 villagers. The capstone wants 8 housed | **Five arrive during Hearth**, each when the island already uses what they teach: Odette (smith, a Foundry formed), Hazel (cook, 5 named dishes), Coral (fisher, 3 kinds of fish), Posy (potter, a wheel or a loom placed) and Linden (carpenter, six villagers living on the island). With the first four that makes 9. **The second Blooming brings four**: Basil (cafe), Thatch (rancher), Mabel (innkeeper) and Thimble (tailor). The villager cap is 12 during Hearth and 20 after its Blooming (chapter 10's caps, read as "during this Bloom") | **owner**, D-094 |
| 4 | The cafe, animals, the tavern and the tailor come with villagers who arrive at the Blooming | Their systems are in v0.4 and open after the second Blooming. None of them is in the Hearth capstone. Dev presets (D-086) reach them for playtests | **owner**, D-094 |
| 5 | Is the dungeon island part of the home zone or a zone of its own | **A zone of its own**, the first second zone. It docks beside the home island's edge with a gangplank, and walking onto the gangplank moves the player to it. One dungeon zone per world at a time, shared by everyone in the world (no per-party instances). This starts per-zone interest management (chapter 02) | D-095 |
| 6 | When a dungeon resets | **Never while it matters.** Rooms cleared, doors opened, puzzles solved and chests looted stay that way. Creatures in rooms not yet cleared come back to full health when the zone empties. A boss beaten is beaten for good (a world flag). After its boss, a dungeon island stays docked as a calm place to visit, its creatures come back each morning and give their drops again, and its chests do not refill | **owner**, D-095 |
| 7 | Death in combat (D-009) | At 0 health a character is **down** for 20 seconds, during which anyone can revive them by standing beside them for 3 seconds. Then they wake at their bed (or the Azalea) with every item, minus 5 percent of carried Pels (at most 500), woozy for 2 game hours. The Harsher world setting waits. Refined by D-170: the wait is longer near a mini-boss or a Keeper, and 5 seconds with nobody left to help | D-170 |
| 8 | Weapons and the tool system | Replaced by call 42 (2026-12-06): weapons are not modular tools. Each is a unique weapon of one of four classes | **owner**, D-098 |
| 9 | Weapon slots (D-071) | One slot from the start of v0.4, a second after the second Blooming. Weapons only attack in a zone where combat is on: never on the home island | |
| 10 | Defense | No armor. **Two accessory slots**, with eight accessories found in dungeon chests and made from creature drops (a charm, a ring, a sash...). Accessories are modifiers (engine 8) | |
| 11 | Creature and boss art. D-050 sends "detailed creatures, bosses and portraits" to local diffusion | v0.4 creatures (16x16 to 32x32) and bosses (48x48) are pixel sprites at the size of the world's other things, so they are **drawn in Dotquill**. Diffusion waits for portraits and the large creatures of later Blooms. | **owner**, D-096 |
| 12 | Villager portraits in dialogue | None in v0.4. The dialogue box shows the villager's own sprite, larger, as an icon | **owner**, D-096 |
| 13 | Heart scenes (chapter 10) | A **scene** is a short script: lines, emotes, and walks to marked cells, played for the one player who triggered it while the world goes on. No camera moves. One scene per villager at 4 hearts in v0.4. The 10 heart scenes come with the full chains in later Blooms | **owner** |
| 14 | Quest chains of 8 to 12 steps across all Blooms | v0.4 writes the **Bloom 1 and Bloom 2 steps**: 3 or 4 per villager, 46 in all. Later steps arrive with their Blooms | |
| 15 | Daily requests, the order board and caravans overlap | **Daily requests** are small favors a villager asks in person (1 to 3 a day for the town). **Orders** are bigger posted jobs on the notice board with a deadline in days. **Caravans** are merchants who dock on set days. Three separate things, each with its own screen | |
| 16 | Merit and licenses | Merit per character, from 3 daily milestones (drawn each morning from a table) and lifetime milestones. Six licenses in v0.4: a larger backpack, the ranch permit, the cafe permit, a second helper slot, shop stock II and the cozy bench (sitting heals a little) | **owner** |
| 17 | Community projects (chapter 10) | **Five projects in v0.4**, the Town Hearth first: Town Hearth, Bakery, Clock Tower, Bathhouse, Fishing Pier. The capstone wants 3. A project is a structure placed with a footprint ghost into **empty cells only** (D-059), donated to at its site, and finished with a small opening. Its blocks are ordinary blocks afterward: break or restyle them freely, the perk lives in one function tile entity | |
| 18 | "Quantities scale down for solo worlds" | A project's amounts are written for one player and multiplied by `1 + 0.25` per world member beyond the first, at most 2. The multiplier is fixed when the project is placed | |
| 19 | Homes and upgrades (chapter 10) | A player **claims a home** by sleeping in a bed in a valid room, which gives a **personal locker**. Linden sells **house kits**: small structures (a cottage, an extra room, a porch) placed like a project, into empty cells only. Cellars and attics (interiors) wait for pocket rooms | **owner** |
| 20 | Spoilage and the fridge | Still nothing spoils. The **fridge** is a kitchen piece that holds dishes, and the cafe serves from it | |
| 21 | The cafe | Any room with a cafe counter, at least 2 tables with seats, and a kitchen touching it can be registered with the cafe permit. Ringing the bell opens service for up to 2 game hours. Guests order from the menu the players set, you cook or take from the fridge and serve by placing the dish on their table. Demand scales with players online and island rating. Closing early costs nothing | |
| 22 | Feasts | A **dining table** is table pieces in a line (1x1 each, joined like a kitchen). Lay 3 to 8 different dishes on it and sit: everyone seated gets the **feast** buff, and villagers sitting there gain friendship. Villagers come and sit in their evening block. The capstone counts the first feast with at least 3 different dishes and one seat taken | |
| 23 | Animals | Three barn animals: **clucker** (eggs), **woolie** (wool), **moo-ffin** (milk), bought from Thatch with the ranch permit. They live in a **barn**: a valid room with a trough and a feeder. Fed daily from the feeder (hay or seeds), petted daily for affection, products quality follows affection. Genetics wait for v0.8 | |
| 24 | Pets | **One active pet per player.** The first pet is a quest reward (kitten, pup or firefly, chosen once). The pup carries 9 slots, the kitten finds one small thing a day, the firefly lights the dark in dungeons. More pets come with later Blooms | **owner** |
| 25 | Furniture | **Four sets of 12 pieces**: Rustic, Garden, Cafe and Cloud, plus paths, fences, lamps and signs. Every piece is 1x1 (large furniture keeps waiting). v0.3's rugs, pots and plates become placeable. Sitting is a verb on chairs and benches. Six dyes from flowers recolor dye-able pieces by ramp swap (D-083) | |
| 26 | Signs | A sign holds 2 lines of 24 characters, written by world members only and seen by everyone in the world. The world owner can blank any sign. The chat profanity filter (D-047) arrives for signs and chat together | |
| 27 | Character customization | A **mirror** opens the creator again: body, 5 skin tones, 3 eye styles, hair and outfit. Thimble adds 4 hairs and 4 outfits and dyes outfits. Wardrobe slots are cosmetic only (there is no armor) | |
| 28 | Photo mode | Hides the HUD, pauses the camera on your character with a free pan, offers 4 frames and 3 palette filters (warm, cool, sepia), and saves a PNG. Filters are palette maps, never blur | |
| 29 | Festivals | **Sprout Day** (spring 7, opens with the first petal: seed hunt race) and the **Harvest Fair** (autumn 14, opens with the second: grange display and cook-off). On a festival day villagers skip work and gather at the Town Hearth, stalls sell festival goods, and a minigame runs at set hours. Villagers fill empty places, so one player has rivals and four have a crowd | |
| 30 | A festival day while nobody is online | The calendar never moves offline (D-007), so a festival is always reached by play. A festival day that is slept through (night skip) still happened: it is missed until next year, and nothing is lost | |
| 31 | The tavern and Petal Draughts | Mabel's **tavern** is a room with a bar counter, registered like the cafe (no permit). **Petal Draughts** is a 6x6 draughts game for two at a game table: against a villager (a simple search in the sim) or another player | |
| 32 | Island rating (chapter 10) | 0 to 5 stars each morning from villagers and their happiness, decor score and variety, greenery, tidiness and projects. Museum and districts join later. It raises caravan stock and cafe demand and gives festival extras. The rating screen lists three suggestions | |
| 33 | Villager jobs (chapter 10) | A **job board** assigns a villager to a job site during their work block: tend a field (water, harvest into a chest, replant), keep a machine (fill from a chest, empty into a chest), care for animals, fish into a chest, or staff the cafe. Haul and guard wait. Work rate follows happiness. Jobs never use what a player is holding | |
| 34 | Daily requests and friendship decay | Requests are always optional, expire at the end of the day with no penalty, and friendship never decays (chapter 10) | |
| 35 | The second Blooming | Opens petal 2. The home zone grows from 48x48 to **72x72** columns, with a 5x5 grid of 12x12 plots (cap 14). Brings the four villagers of call 3, the Harvest Fair, island rating's caravan tiers and the second weapon slot. The sky palette and the music gain a layer | |
| 36 | The Sprout capstone gains its dungeon (D-070) | Worlds before release are wiped (D-073), so the Sprout capstone simply gains "the Hollow Burrow cleared" as its last objective. The island docks when the rest of the capstone is done | |

Calls 37 to 44 were added on 2026-12-06 after the owner asked for a deeper relationship system, villager stories, villagers who fight, a tax collector, a look at Terraria's NPCs and Core Keeper's merchants, and a simpler weapon set where every weapon is unique and weapon making grows through the Blooms.

| # | Question | Answer in this spec | |
|---|---|---|---|
| 37 | What friendship unlocks | **Relationship tiers.** Every villager's hearts open their shop and their services in steps: more stock at 1, 3 and 6 hearts, a first service at 3 and a second at 6, a scene at 4, their companion offer at 4 (call 40). **Finishing a step of their story gives a full heart** (250 points, was 150), so quests are the main road to a friend, and gifts and talk fill in. See 5.2 and 5.17 | **owner**, D-097 |
| 38 | Each villager's own story | A villager's chain is **their story**, told in one chapter per Bloom. Each step ends on a beat (a line, a short scene, a found keepsake) and each chapter ties their past to the shattering of the sky: where they came from, what they lost, what they hope for here. The lore stays slow and found (chapter 09): a story gives pieces, never the whole answer. v0.4 writes the Bloom 1 and 2 chapters | **owner**, D-101 |
| 39 | Services (Terraria's Nurse, Tinkerer, Stylist, Angler, Dye Trader) | Each villager offers one or two **services**, trades at their station (engine 3) that act on something the player brings or on the player. Eleven in v0.4, listed in 5.17: Odette tempers a weapon, Hazel teaches a recipe a day, Coral posts a fish of the day, Posy dyes, Wren grafts, and so on. A service opens with hearts (call 37) | **owner**, D-097 |
| 40 | Villagers who fight (Terraria's town NPCs) | Every villager has **their own signature weapon** and uses it by itself, like a player's, on any creature that comes within its range. Nothing comes to the home island (pillar 5), so this shows in two places: a villager at 4 hearts can **come along as a companion** into a dungeon (one per player, and a solo player's best help, rule 7), and later the opt-in raids of chapter 09 where they defend the town. A villager is never lost: at 0 health they are **worn out**, walk home and are back the next morning, with no cost to anyone | **owner**, D-099 |
| 41 | A tax collector (Terraria's Tax Collector) | **Tally, the Treasurer**, the tenth villager of Hearth. The town's stalls and neighbors chip in a little: Tally keeps **2 Pels per housed villager per game hour for each player**, at most 600 each, and hands it over when talked to. Happiness moves the rate and the cap a third either way. Only hours that pass count (play and the night skip), never time away (D-007). Arrives once 8 villagers are housed. Cozy reskin: it is the town's thanks, not a tax. See 5.18 | **owner**, D-100 |
| 42 | Weapons (supersedes call 8) | **Four classes: sword, dagger, bow and staff.** The class sets the base numbers and what accessories boost. Every weapon is **unique**: a class, an attack pattern from a shared list of fifteen (slash, thrust, shot, volley, line, orbit, aura, zone, lob, boomerang, bounce, strike, summon, heal, shield), its numbers and an effect. A staff can heal, a book is a staff, a sword can throw a wind wave, a poison flask is a dagger that is thrown. **Weapons get better and stranger through the Blooms**: players make them from each Bloom's materials, find them in dungeon chests and on bosses, and get them as rare creature drops. From Bloom 4 each **calling has its own weapon making**, more advanced with its rank. Crafted weapons gain stars from the hammer, levels from Odette's tempering, and the weapon modifiers Keen, Swift and Wide. No weapon turns into another. Twelve weapons in v0.4. See 5.11 | **owner**, D-098 |
| 43 | Core Keeper's merchants (page text from the owner) | Two ideas taken. **A welcome token chooses the home**: when a villager's arrival holds, a token with their name is put in the lost and found basket. Placed in a valid home, it reserves that home for them, so a player decides where each neighbor lives; with no token placed they take the first free home as before (Core Keeper moves a merchant in where their spawning item is placed). **Milestones restock every shop**: shops already restock each morning (daily limits), and a Blooming or a boss beaten also restocks every villager's shop at once. Core Keeper's limit of 64 tiles to a room is close to our 12 to 120 and needs no change; its teleport home is our villagers' pathing home. The Seasonal Merchant, who trades items instead of coins, is like the festival stalls and caravans already | **owner**, D-102 |
| 44 | Ideas from All the Mods 10 | None taken (owner, 2026-12-06) | |

Calls 45 to 49 were added on 2026-12-06 after the owner asked for dungeons and islands that are big, complex, well themed and meaningful, as the heart of the adventure side of the game.

| # | Question | Answer in this spec | |
|---|---|---|---|
| 45 | How big a capstone dungeon is, and how it is made (supersedes the 14 room set and the seeded assembly of 5.12) | **A whole island and a dungeon of three floors, made by hand as one map.** The island surface is open ground to explore; below it, three floors of about nine rooms each, each floor with its own look, creatures and idea, then the Keeper's heart. The Hollow Burrow has 27 rooms. A first clear takes a solo player 45 to 75 minutes and can be spread over sessions, since nothing in it resets (D-095). Seeded assembly from room sets stays for the repeatable delves of chapter 09 | **owner**, D-106 |
| 46 | What makes a dungeon more than a row of fights | **The grammar of a good dungeon**: small keys (never more locks in reach than keys, so nothing can be stuck), a **dungeon item** won from a mini-boss at the midpoint that opens many locks after it and stays useful at home, the **Keeper's key** for the last door, shortcuts that open from below, secrets (cracked walls, places only the item reaches), a challenge room, a map, and a story on the walls. Puzzles use the game's own verbs plus the item. See 5.12 | **owner**, D-106 |
| 47 | Down in a dungeon (refines call 7) | A player who is down in a dungeon and not revived wakes at the **last rest room they touched** in it (or its entrance), not at their bed, with the same small costs. A fall into a chasm puts them back at the door they came in by, with no damage | D-106 |
| 48 | What the bosses are, and what each dungeon means | **Each boss is a Keeper**, a creature the Tender (who tended the first Azalea, chapter 09) trusted with one of the five Keystone Seeds before the sky broke. A Keeper is **soothed, not slain**: at 0 health it gives up the seed, calms and stays on its island as a friend to visit. Each dungeon's theme is the meaning of its Bloom (Sprout: beginnings, Hearth: home, Gale: journeys, Canopy: many hands, Full Bloom: wholeness), and its five mural fragments tell one piece of the Tender's story | **owner**, D-107 |
| 49 | The Meadow Shelf creatures | **Six**, so a big dungeon has room for variety: the puffbun, thistle imp and gust sprite of chapter 09, and the shellbug (armored in front, go around it), the snapdragon (a plant that stays put and snaps) and the pollen puff (drifts close and pops into a dazzling cloud that dazzles creatures too). Two behaviors join the four: `rooted` and `drifter` | |

## 2. Scope

**In:** villagers in full (friendship, gifts, chat, birthdays, schedules, scenes, happiness, reactions, relationship tiers, services, signature weapons and companions), the ten Hearth villagers (Tally the Treasurer included), villager quest chains (Bloom 1 and 2 steps), daily requests, the notice board, orders, sky caravans, Merit, daily and lifetime milestones, licenses, community projects, house kits, claimed homes and personal lockers, room comfort, the job board and five jobs, the cafe, the fridge, menus and service, dining tables and feasts, eggs, milk and wool and their recipes, three barn animals, barns, three pets, four furniture sets, placeable crafts, dyes, signs, the mirror, wardrobe, photo mode, festivals (engine and two festivals), the tavern and Petal Draughts, island rating, combat core (health loss, weapons, the dodge roll, accessories, creatures with behavior trees, status effects, down and revive), the Combat skill, the zone engine for a second zone, per-zone interest management, two dungeon islands with rooms, puzzles, treasure and a boss each, the rest of the Hearth tab and its capstone, the second Blooming, the profanity filter.

**Out (do not build yet):** the Harsher death setting, raids, delves, the roguelike island, biome islands and travel, mounts, a third weapon slot, armor, enchanting and reforging (Odette tempers weapons in v0.4; rerolling modifiers waits, open question 5), calling weapon making (Bloom 4), villagers defending against raids, villager workshops and job levels, districts, the museum and codex, genetics and breeding, bees, truffle snufflers, cloud koi, artisan goods (cheese, kegs), dish mastery, signature dishes, spoilage, mail, the market, visiting, the Kite and Cloud Fair and every other festival, Sprig cards, perks, villager 10 heart scenes and keepsakes, villager portraits, cellars and attics, blueprints, large furniture, the remaining furniture sets.

## 3. World model

### 3.1 Save version 5

Changes from version 4 only. Worlds made before release are wiped (D-073); the migration from 4 fills every new field with its empty value.

```ts
interface CharacterState {          // as in v0.3, plus:
  friendship: Record<VillagerId, { points: number; talkedDay: number; giftsWeek: number;
                                   giftWeek: number; scenes: SceneId[] }>;
  chains: Record<VillagerId, { step: number; progress: Record<string, number> }>;
  merit: number;
  milestones: { day: number; ids: MilestoneId[]; done: MilestoneId[] };   // today's three
  lifetime: MilestoneId[];          // lifetime milestones reached
  licenses: LicenseId[];
  weapons: (ItemStack | null)[];    // one slot, two after the second Blooming
  accessories: (ItemStack | null)[];// two slots
  pet: { species: PetId; name: string } | null;
  wardrobe: { skin: number; eyes: number; hair: string; outfit: string; dye?: DyeId };
  home: Cell | null;                // the bed of the home they claimed
  locker: (ItemStack | null)[];     // 18 slots, reached from any locker block
}

interface WorldState {              // as in v0.3, plus:
  requests: { day: number; list: DailyRequest[] };
  orders: Order[];                  // open orders on the notice board
  projects: Record<ProjectId, ProjectState>;
  rating: { stars: number; parts: Record<RatingPart, number>; day: number };
  festival: FestivalState | null;   // only on a festival day
  dungeons: Record<DungeonId, DungeonState>;
  caravan: { day: number; stock: TradeStock[] } | null;
}

interface VillagerState {           // as in v0.2, plus:
  happiness: number;                // 0 to 100, worked out each morning
  job: { kind: JobKind; site: Cell; chest: Cell } | null;
  fedDay: number;                   // the last day someone shared a favorite meal
}

interface ProjectState { at: Cell; rotation: 0 | 1 | 2 | 3; mul: number;
  given: Record<ItemId, number>; done: boolean }

interface DungeonState { docked: boolean; seed: number; cleared: RoomId[]; opened: string[];
  looted: string[]; bossBeaten: boolean }
```

Tile entity state gains `barn` animals (species, name, affection, fedDay, pettedDay, product), `table` (the dish on a table piece), `seat` (who sits), `sign` (two lines), `cafe` (registered, menu, open until tick, guests), `project` (the site's function piece), `locker` (nothing, it opens the character's locker), `draughts` (a game under way, never saved).

### 3.2 Zones and the dungeon island

The home island stays `zone.home`. A dungeon island is `zone.dungeon.<id>`, made from its template and seed the first time it docks (4.4), kept in the save like any zone, and loaded only while someone is in it. A character has a `zoneId` (as since v0.1). The gangplank tile entity on the home edge and the one on the dungeon's dock move a player between them. Nothing ticks in a zone with no players (chapter 02), and creatures in it are put back as 6 describes when it empties.

### 3.3 Found, not saved

Rooms, homes, barns, the cafe room, dining tables, comfort and kitchens are worked out from what stands in the world and cached as in v0.3. Island rating parts are worked out at 6:00 and kept on the world for the screen.

## 4. Engine extensions to `packages/content`

- **Villagers** (engine 10): `VillagerDef` gains `birthday: { season, day }`, `likes: { loved, liked, disliked }` (items, tags or food groups), `favoriteDishes`, `friends: VillagerId[]`, `schedule` (4.2), `chain` (quest steps, 4.3), `scenes`, `requests` (the kinds of favor they ask), `job` preferences.
- **Schedules**: `ScheduleDef = { blocks: { from: hour, to: hour, at: SpotId, rain?: SpotId, festival?: SpotId }[], weekday?: number[] }`. Spots are named places: `home`, `plaza`, `work`, `cafe`, `tavern`, `friend`, `bed`. A spot that does not exist on the island falls back to `plaza`, then `home`.
- **Scenes**: `SceneDef = { id, villager, hearts, steps: ({ say: StringId } | { emote: EmoteId } | { walk: SpotId } | { wait: sec })[] }`.
- **Quests** gain objective kinds: `friendship` (hearts with a villager), `befriended` (any n villagers at n hearts), `defeat` (a creature or a boss), `cleared` (a dungeon), `project` (done), `feast`, `served` (cafe dishes), `licensed`, `festival` (took part), `rating` (stars). A villager's chain steps are `QuestDef`s with `villager` set and a `hearts` gate, kept per character (5.3).
- **Milestones** (engine 7): `MilestoneDef = { id, kind: "daily" | "lifetime", objective: Objective, merit }`.
- **Licenses**: `LicenseDef = { id, merit, requires?: Objective[], grants: FlagId[] | { stat, value } }`.
- **Projects** (engine 1 and 7): `ProjectDef = { id, structure: StructureId, needs: { item, count }[], pels?: number, requires?: Objective[], function: TileEntityId, perk: ModifierId | FlagId }`. Structures gain `footprint` and `rotates`.
- **Weapons** (engine 5 and 9): tool kinds `sword`, `spear`, `bow`, `wand`, `bell`, `pouch`. A weapon head part names an `attack` (`AttackDef = { pattern: "arc" | "thrust" | "shot" | "ring" | "heal" | "slow" | "summon", range, cooldownSec, power, count?, effect?: StatusId, sprite }`).
- **Creatures** (engine 9): `CreatureDef = { id, health, attack, defense, speed, size, behavior: BehaviorId, attacks: CreatureAttackDef[], drops: DropTable, xp, zoneTags }`. `CreatureAttackDef = { kind: "bump" | "lunge" | "shot" | "slam" | "bounce", windupSec (at least 0.5), range, damage, cooldownSec, effect? }`.
- **Behaviors**: a small fixed set of trees with numbers from content: `wander`, `guard` (stays in its room), `skittish` (keeps distance, shoots), `charger` (wind-up, lunge, rest), and one tree per boss (phases with health thresholds).
- **Statuses** (engine 8): modifiers with a duration and a look: `slowed`, `soaked`, `chilled`, `singed`, `dazzled`, `rooted`.
- **Accessories**: items with `accessory: { effects }`.
- **Dungeons** (engine 12, D-106): zone templates gain `kind: "home" | "dungeon"`. A capstone dungeon is one hand-made map: `DungeonDef = { id, name, theme: StringId, surface: ZoneTemplateId, floors: FloorDef[], keeper: CreatureId, miniBoss: CreatureId, item: ItemId, keystone: ItemId, mural: MuralId }`, `FloorDef = { id, name, rooms: { room: RoomId, at: [col, row] }[] }` (rooms on a grid of screens) and `RoomDef = { id, name, role: "entrance" | "fight" | "puzzle" | "maze" | "lore" | "secret" | "rest" | "drop" | "shortcut" | "challenge" | "treasure" | "gate" | "miniBoss" | "keeper", screens: [w, h], legend, rows, doors: { side, at, lock?: "key" | "keeper" | "clear" | "puzzle" | "item" | "oneWay" }[], spawns: { creature, at }[], chests: { at, loot | item }[], puzzle?: PuzzleDef, mural?: 1..5 }`. A screen is 15 by 11 cells. `rows` are the room's cells written as text with a `legend` from a character to a column of blocks and tile entities, like a zone template's fills: a room is a level, not a sprite, so rule 9 does not apply to it.
- **Puzzles**: `PuzzleDef` of eight kinds, all on the game's own verbs or the dungeon item's: `plates` (stand or put a block on every plate; a plate can hold a door open for a time), `braziers` (light them all with fire), `bridge` (place blocks across a gap, the room gives the blocks), `vine` (plant a vine seed on rich soil and wait for it), `bells` (ring every bellflower, from afar with the dungeon item), `sockets` (grow a leaf pad in a socket to cross a chasm), `vents` (wind that carries a player over a gap; plug the wrong ones), `cracked` (a wall that a pickaxe breaks).
- **Murals**: `MuralDef = { id, name, fragments: 5, lore: StringId[] }`. Fragments are items found in a dungeon; the whole mural is a piece of the lore (chapter 09) and waits for the museum's Lore Wing to be hung.
- **Animals and pets** (engine 6 and 9): `AnimalDef = { id, product: ItemId, everyDays, feed: Ref[], price }`, `PetDef = { id, follows: true, perk: "carry" | "find" | "light" }`.
- **Furniture**: blocks or tile entities tagged `furniture` with `comfort`, `set`, `seat?`, `table?`, `dye?: true`.
- **Festivals** (engine 11): `FestivalDef = { id, season, day, opens: FlagId, minigame: "seedHunt" | "grange" | "cookOff", hours: [from, to], stalls: TradeStock[], prizes }`.
- **Validator**: every villager has lines for each mood, a schedule whose spots exist or fall back, likes that exist, chain quests that can be finished from reachable items; every creature can be defeated with a v0.4 weapon; every dungeon can be finished: a walk from its entrance that picks up keys and the dungeon item as it goes reaches the Keeper, and at every step the keys in reach are at least the locks in reach, so no key can be wasted and nothing can be stuck; every puzzle is solvable with what its room gives; every project's needs are reachable before the Hearth capstone; every license is reachable by Merit in a test week.

## 5. Content

### 5.1 Villagers

Fourteen in all by the end of v0.4 (Tally added with call 41). The four of Bloom 1 gain likes, birthdays, schedules, chains and a scene. Personalities and lines are drafts for the owner.

| Villager | Role | Arrives | Personality (draft) | Loves | Birthday |
|---|---|---|---|---|---|
| Fern | Gardener | first petal | Patient, hums while she works, names her seedlings | strawberries, daisies, rich loam | Spring 12 |
| Bram | Mason | first petal | Gruff, soft-hearted, collects odd pebbles | flint, bricks, turnip soup | Autumn 3 |
| Pip | Courier | first petal | Breathless, curious, always in a hurry | fish of any kind, satchels | Summer 20 |
| Wren | Orchardist | first petal and a resource tree | Dreamy, talks to trees, keeps a seed diary | cherries, apples, saplings | Spring 25 |
| Odette | Smith | a Foundry formed | Exact, proud of clean work, secretly sentimental | iron ingots, bronze, pan-fried fish | Winter 9 |
| Hazel | Cook | 5 named dishes discovered | Warm, bossy in the kitchen, feeds everyone | any 3-star dish, onions, flour | Autumn 21 |
| Coral | Fisher | 3 kinds of fish caught | Easygoing, tells tall tales, early riser | rare fish, bait, fish chowder | Summer 6 |
| Posy | Potter and weaver | a pottery wheel or a loom placed | Shy, artistic, hums patterns | linen, rugs, glazed pots | Spring 18 |
| Tally | Treasurer | 8 villagers housed (stage C) | Neat, cheerful about sums, keeps everyone's accounts with care | glass, pear cooler, any 3-star dish | Autumn 27 |
| Linden | Carpenter | six villagers living on the island | Cheerful planner, always measuring | planks, glass, bread | Winter 22 |
| Basil | Cafe host | second Blooming | Polite, a little dramatic, loves a full room | named dishes, flowers in a vase | Summer 15 |
| Thatch | Rancher | second Blooming | Slow-spoken, kind to every creature | hay, eggs, carrots | Autumn 10 |
| Mabel | Innkeeper | second Blooming | Hearty, competitive at games, knows everyone's news | berry juice, pear cooler, a win at draughts | Winter 2 |
| Thimble | Tailor | second Blooming | Fussy about colors, generous with compliments | wool, dyes, linen | Spring 3 |

Each villager has 3 lines per mood (morning, day, evening, rain, home broken, from v0.2) plus 2 per heart band (0 to 2, 3 to 5, 6 to 8, 9 to 10), a birthday line, a line for each liked group of gift and 3 reactions (a Blooming, a project opened, a feast). That is about 40 strings each.

Villager friendships (for shared lines and feast seating): Fern and Wren, Bram and Odette, Pip and Coral, Hazel and Basil, Posy and Thimble, Linden and Mabel, Thatch and Fern.

### 5.2 Friendship and gifts

- 250 points a heart, 10 hearts. Never decays.
- Talking the first time each day: 20. A gift: loved 80, liked 45, neutral 20, disliked 0 (with a kind "oh... thank you"). On their birthday, times 3. Two gifts a week each (the week starts on day 1, 8, 15 and 22 of a season).
- A favorite dish given counts as loved and also sets `fedDay`, which lifts happiness for 3 days.
- A daily request done: 60. **A step of their story done: 250, a full heart** (call 37). Seated at a feast: 40. Took part in a festival with them: 30.
- **Relationship tiers** (call 37). Hearts are per character, so each player opens these for themself:

| Hearts | What opens |
|---|---|
| 0 | Their shop's first stock, step 1 of their story |
| 1 | Stock II |
| 2 | 5 percent off in their shop |
| 3 | Their first service (5.17) |
| 4 | Their heart scene, and they will come along as a companion (call 40) |
| 6 | Stock III and their second service |
| 8, 10 | Wait for later Blooms (an aura, a keepsake and their last scene) |

### 5.3 Quest chains

Steps are per character. Step 1 of each chain is open when the villager arrives, later steps need hearts. A chain is **the villager's story** (call 38), in one chapter per Bloom. Each step has a beat: a line when it opens, one when it is done, and on the last step of a chapter a short scene or a keepsake that is a piece of the island's lore (where they lived before the sky shattered, what they carried, what they hope for here). The Bloom 1 and 2 chapters are written in v0.4; a few steps are shown here, the full list goes in the content PRs.

| Villager | Steps in v0.4 (hearts needed) | Masterwork (at the end of the full chain, later) |
|---|---|---|
| Fern | Grow 3 kinds of crop (0), a 3-star harvest (2), a crop in a greenhouse in winter (4), give her a mutated flower (6, gives the recipe for a garden bench) | Evergreen soil |
| Bram | Bring 20 bricks (0), raise a plot (2), build a stone spring (4) | |
| Pip | Ship 10 stacks (0), catch a cloud fish (2), deliver a parcel to Coral (4) | |
| Wren | Graft a sapling (0), harvest 10 fruit (2), grow a bonsai (4) | |
| Odette | Cast a copper ingot (0), build a bronze tool (2), a 3-star head from the hammer (4), an iron weapon (6, gives the Keen modifier recipe) | |
| Hazel | Cook 3 named dishes (0), lay a feast (2), 15 dishes in your journal (4), a dish for each villager's favorite (6) | |
| Coral | Catch 5 kinds (0), a fish over 40 cm (2), fish in the rain at night (4) | |
| Posy | Weave 5 linen (0), throw 3 pots with 2 stars (2), a rug in each of three colors (4) | |
| Linden | Donate to the Town Hearth (0), place a house kit (2), furnish a room to comfort 8 (4), finish a second project (6) | |
| Basil, Thatch, Mabel, Thimble | 3 steps each about the cafe, animals, the tavern and the wardrobe | |

### 5.4 Daily requests, orders and caravans

- **Requests**: each morning 1 to 3 (1 per 4 villagers, rounded up, at most 3) are drawn from the villagers on the island, from their `requests` kinds: bring an item (from what is reachable this Bloom), cook a dish of a group, catch a fish, craft a thing, decorate (a piece of a furniture set near their home). Reward: Pels (the item's price times 1.5), friendship 60, Merit 5.
- **Orders**: the notice board shows up to 4. A new one appears each morning when there are fewer than 4. An order asks for 5 to 40 of something, sometimes with a quality, and lasts 3 to 7 days. Reward: Pels at twice the price, Merit 15, and sometimes a rare seed or a furniture piece. Any player fills an order, also in parts.
- **Caravans**: dock on day 3, 10, 17 and 24 of each season and on Windy days, from 9:00 to 18:00, at the caravan dock (a tile entity placed once from a quest reward). Stock: 6 trades drawn from a table with tiers by island rating (seeds of other seasons, rare saplings, dyes, furniture, a pet treat).

### 5.5 Merit and licenses

Three daily milestones each morning, per character, drawn from 20 kinds (harvest 20 crops, cook 3 dishes, talk to 5 villagers, catch 3 fish, place 30 blocks, ship 5 stacks, finish a request...). Each gives 10 Merit. All three give 10 more. Lifetime milestones (24 in v0.4, such as 1,000 blocks placed, 25 kinds of fish, 10 hearts total) give 25 to 100.

| License | Merit | Needs | Grants |
|---|---|---|---|
| Larger backpack | 250 | the backpack | +9 more slots |
| Ranch permit | 300 | second Blooming | buying animals, the barn pieces |
| Cafe permit | 300 | second Blooming | registering a cafe |
| Second helper slot | 200 | | one more tiny helper |
| Shop stock II | 200 | | villager shops stock tier 2 |
| Cozy bench | 150 | | sitting heals 1 health a second |

### 5.6 Community projects and house kits

| Project | Needs (solo) | Function piece | Perk |
|---|---|---|---|
| Town Hearth (first, the signature structure) | 200 cobblestone, 60 bricks, 40 planks, 10 copper ingots, 1 turnip soup | communal oven (cooks like an oven, open to all) | the plaza: festivals and villagers gather here; feasts at the Hearth's long table |
| Bakery | 120 planks, 40 bricks, 20 glass, 30 flour | bread basket | one loaf of bread a day for each character, from the basket |
| Clock Tower | 150 cobblestone, 20 bronze ingots, 10 glass, 1 iron ingot | clock | woozy starts at 3:00 instead of 2:00 |
| Bathhouse | 100 bricks, 40 planks, 2000 mb of water from buckets, 10 linen | warm bath | sitting in it gives "refreshed" (move speed +10 percent, 10 minutes) |
| Fishing Pier | 120 planks, 20 rope, 10 copper ingots | pier post | cloud fishing from the pier bites 25 percent sooner |

A project is proposed at the notice board once its `requires` hold (the Town Hearth once Linden has arrived, the others after the Town Hearth). Placing shows the footprint ghost on empty cells and turns. Donating is a deposit at the site. When all is given, the next morning brings the opening: villagers gather, a short line each, and the structure fills its empty cells.

**House kits** (Linden, Pels and materials): a cottage (5x5 room with a door and a roof), an extra room (4x4), a porch (5x2 with a fence). Same placing rule.

### 5.7 Cafe, fridge and feasts

- Pieces: cafe counter, cafe table, cafe chair (Cafe set), the fridge (a kitchen piece, 18 dish slots), dining table piece, the bell.
- **Menu**: up to 6 dishes the players have cooked. A guest orders one of them, weighted toward dishes the fridge or kitchen can make.
- **Service**: ring the bell. Guests (villagers and, from rating 3, visiting guests drawn as villagers with no home) arrive every `cafe.arriveSec`, up to `seats` at once. A guest waits `cafe.patienceSec` (no penalty if they leave, only no pay). Serve: place the ordered dish on their table piece. Pay: the dish's price times 1.2, plus a tip by stars (0 to 30 percent). Each serving: Cooking XP, friendship 20 for a villager, a cafe point.
- **Cafe rating** 1 to 5 from the last 20 servings (stars of dishes, wait time, variety of the menu).
- **Feast**: dishes on the pieces of one dining table. 3 to 8 different ones. Sitting at a seat beside it gives the feast buff: a combined set made of each dish's buffs at half length, plus `maxHealth` +20, for 2 game hours. Villagers sit during their evening block when a feast is laid within reach of their path.

### 5.8 New food

Eggs, milk and wool from animals; butter (a churn, a new processor) from milk. Food groups: egg (protein), milk and butter (dairy). Eight named recipes join: omelette (skillet), pancakes (skillet), custard (oven), cheese-free quiche (oven), egg salad (bowl), milk pudding (pot), creamy chowder (pot), butter cookies (oven). The cookbook reaches 34 named recipes, so "25 different dishes" in the capstone has room.

### 5.9 Animals and pets

| Animal | Price (Pels) | Product | Every | Feed |
|---|---|---|---|---|
| Clucker | 400 | egg | 1 day | seeds or hay |
| Woolie | 800 | wool | 3 days | hay |
| Moo-ffin | 1200 | milk | 1 day | hay |

- **Barn**: a valid room (v0.2 rooms, no bed) with a trough (water, filled by bucket or sink pipe later) and a feeder (hay or seeds put in). Up to 8 animals a barn. Animals wander inside, sleep at night, and come out on clear days to a fenced pen touching the barn door.
- Each morning, an animal that was fed yesterday has its product ready (pick it up from the animal). Petted yesterday: affection +10 (0 to 100). Product stars follow affection.
- **Hay**: tall grass cut with a sickle, or wheat on a drying rack (a processor, 1 game day).
- **Pets**: follow their player within 3 tiles, hop over steps, wait at the gangplank of a dungeon unless it is the firefly. Pup: carries 9 slots (opens like a chest). Kitten: once a day brings one item from the island's forage table. Firefly: light radius 5 in a dungeon.

### 5.10 Furniture, decor, dyes and the wardrobe

- **Sets** (12 pieces each): Rustic (wood: chair, table, bench, bed, shelf, wardrobe, lamp, stool, crate, plant pot, wall clock, rug), Garden (bench, arch, planter, birdbath, lantern, trellis, stone path, flower pot, table, chair, gnome, fountain), Cafe (counter, table, chair, menu board, bell, display case, stool, pendant lamp, tea set, cake stand, plant, rug), Cloud (puff chair, puff bed, cloud lamp, star mobile, cloud table, cloud shelf, soft rug, cloud stool, dream lamp, moon clock, sky window, cloud plant).
- **Plus**: 4 path blocks, 3 fences and a gate, 2 lamps, a sign, a locker, a mirror, a game table.
- **Comfort** (from v0.2 rooms): each piece gives 1 to 3, with +1 per distinct piece and +2 per set with 4 pieces in the room, capped at 20. Villager happiness and island rating read it.
- **Dyes**: six, from the six v0.3 flowers at the mixing bowl (rose red, daisy white, sunflower yellow, cornflower blue, violet, mint green). A dye-able piece takes a look per dye (D-083 look sets).
- **Wardrobe**: skin tones and dyes are ramp swaps. New hairs and outfits are drawn for every direction of the template.

### 5.11 Combat: weapons, accessories and creatures

**Classes** (call 42). The class gives a weapon its base numbers, and accessories and buffs name a class ("+15 percent dagger speed"), never a single weapon.

| Class | Reach | Cooldown | Power | Patterns it usually has |
|---|---|---|---|---|
| Sword | short (1.5) | middling (0.9 s) | high | slash, thrust, shield, and a projectile now and then |
| Dagger | short to middling | fast (0.5 s) | low | shot in the facing direction, lob, boomerang, bounce, zone |
| Bow | long (6) | slow (1.3 s) | middling | shot at the nearest, volley, line, strike |
| Staff | middling (3) | slow (2 to 10 s) | low to high | orbit, aura, zone, summon, heal, shield (books are staffs) |

**Patterns** are a shared list of fifteen, each with its numbers in the weapon's definition: slash (an arc in front), thrust (a line in front, can pierce), shot (at the nearest, a random or the farthest creature), volley (several shots in a spread or fixed directions), line (a beam that pierces), orbit (things circling the player), aura (around the player), zone (a patch on the ground that lingers), lob (an arc to a spot), boomerang (out and back), bounce (between creatures), strike (from above on a creature), summon (a helper that acts by itself), heal (the player and friends near), shield (a short guard). Any pattern can carry an effect: `slowed`, `poisoned`, `rooted`, `soaked`, `chilled`, knockback.

**The twelve weapons of v0.4**, each unique:

| Weapon | Class | Pattern | Effect, and what makes it its own | Found |
|---|---|---|---|---|
| Twig Blade | sword | slash | the first weapon; a wide arc | Tool Bench, from the start of v0.4 |
| Gale Cutter | sword | slash, and every third swing a wind wave flies out (shot) | knockback | Hollow Burrow chest |
| Brambleguard | sword | slash and shield | a hit on you while it is guarding pricks back | Odette, tier III |
| Thistle Knives | dagger | shot in the facing direction, three in a row | | Tool Bench |
| Poison Flask | dagger | lob, leaves a zone | `poisoned` | Rootcellar chest |
| Leaf Boomerang | dagger | boomerang | hits going out and coming back | Hollow Burrow chest |
| Reed Bow | bow | shot at the nearest | | Tool Bench |
| Seedshot | bow | volley of three | | Pip, tier II |
| Dew Longbow | bow | line, pierces all | `soaked` | Old Mossback |
| Bloom Staff | staff | heal | heals you and friends within 3 | Tool Bench |
| Sprout Staff | staff | summon | a turret flower for 8 s, one at a time | the Great Puffbun |
| Little Almanac | staff (book) | orbit | three pages circle you | Rootcellar chest |

Crafted weapons take stars from the hammer (D-089). Odette's **tempering** (5.17) raises a weapon a level, up to 5, each level +10 percent power, for ingots of its tier. The weapon modifiers Keen (crit +5 percent a level), Swift (cooldown -6 percent a level) and Wide (range +0.25 a level) go on as in v0.3's tool modifiers.

**How weapons grow through the game** (call 42). There is no single upgrade path and no weapon turns into another; better weapons are new weapons.
- **Made:** each Bloom adds weapon recipes from its materials, at the Tool Bench in v0.4 and at stations of their own later (Bloom 1 and 2: wood, stone, flint and the metals; Gale: wind and Torque; later Blooms: Spark, magic and living things).
- **Found:** dungeon chests hold weapons of their island, each boss drops one of its own, and creatures have a rare weapon drop.
- **Callings** (Bloom 4, chapter 05): each calling has its own weapon making, more advanced as its rank rises: an Engineer's clockwork crossbows, a Florist's flower staffs, an Arcanist's spellbooks, a Chef's flasks. Callings switch freely, so a solo player can make every one in time.

**Villagers' signature weapons** (call 40). Each villager has one unique weapon of their own, with the same rules, used only as a companion (and later in raids):

| Villager | Weapon | Class, pattern |
|---|---|---|
| Fern | Trowel | dagger, thrust, `rooted` |
| Bram | Mason's Maul | sword, slash, knockback |
| Pip | Satchel Slingshot | bow, bounce |
| Wren | Orchard Staff | staff, zone of falling blossoms |
| Odette | Forge Hammer | sword, slash, a shock ring every third swing |
| Hazel | Pepper Pot | dagger, lob, a sneezy cloud that `dazzles` |
| Coral | Harpoon | bow, line, pulls a creature close |
| Posy | Shuttle | dagger, boomerang |
| Linden | Plumb Line | bow, strike from above |
| Tally | Ledger | staff (book), orbit of coins |

A companion follows its player within 4 tiles, fights by itself, never takes a drop and never opens a chest. At 0 health it is worn out and walks home. One companion per player; with friends, everyone may bring one.

Accessories (8): Puff charm (+1 heart), Thistle ring (crit +5 percent), Feather sash (move speed +8 percent), Moss brooch (defense +2), Root band (dodge cooldown -20 percent), Ember pin (`singed` immunity), Dew pendant (heal 1 a second out of combat), Glow bead (light radius 3).

| Zone | Creatures |
|---|---|
| Meadow Shelf (Hollow Burrow) | Puffbun (wander, bounce, a small ring where it lands), Thistle Imp (skittish, thrown thistle, `slowed`), Gust Sprite (charger, pushes back), Shellbug (guard, armored in front: half damage from ahead, turns slowly, so go around), Snapdragon (rooted, never moves, snaps at anyone within 1 tile), Pollen Puff (drifter, floats toward a player and pops into a cloud that `dazzles` players and creatures alike, so popping it near creatures helps) |
| Mosswood (Rootcellar) | Moss Mite (wander, many), Root Nibbler (guard, lunge, `rooted`), Sporeling (skittish, spore puff, `dazzled`), Glowmoth (wander, harmless, lights the room) |

Bosses (the Keepers, call 48): **the Great Puffbun** (5.12) and **Old Mossback** (health 900 solo: a slow slam in a line with a 1 s wind-up, a root wave; its moss armor halves damage unless it stands on glowing moss, which it tramples after each slam, so the player leads it there).

Drops: puff fluff, thistle down, gust feather, shell chip, snap seed, pollen dust, moss clump, root knot, spore dust. Bosses drop the Keystone Seed of their Bloom and a trophy (decor).

### 5.12 The dungeon islands

A capstone dungeon is the biggest adventure of its Bloom (calls 45 to 48): a whole island to walk, and under it a dungeon of three floors made by hand as one map, with keys, a dungeon item, a mini-boss, secrets, a story told on its walls and a Keeper at its heart. A first clear takes a solo player 45 to 75 minutes and can be spread over several sessions, since nothing in it resets (D-095).

**What every capstone dungeon has** (D-106):

- **An island surface** around the entrance: open ground with the biome's creatures, things to gather, a landmark, the first mural fragment, and at least one place only the dungeon item reaches, so the player comes back to it with new eyes.
- **Three floors**, each with its own look, creatures and idea, joined by stairs and drops. Rooms are screens of 15 by 11 cells; a big room is 2 by 1 or 2 by 2 screens. Each floor teaches one thing, tests it, then mixes it with what came before.
- **Small keys** open the locked doors of their floor. Wherever the group stands, the keys in reach are at least the locks in reach (the validator walks it), so no key is wasted and nothing is ever stuck. Keys belong to the dungeon, not to a character.
- **The dungeon item**, won from the mini-boss halfway down: a new verb that opens many locks from then on (Mark Brown's "one key for many locks"), kept forever and useful at home.
- **The Keeper's key** in the last floor's vault opens the Keeper's door.
- **Rest rooms**, one a floor, with a bench, a campfire to cook on and a lantern. Touching one makes it where a downed player wakes (call 47).
- **Shortcuts**: each floor opens a one-way way back up (a chute, a root lift) from below, so a return trip never walks it all again. After the Keeper, a lift goes from the heart to the surface.
- **Secrets**: cracked walls a pickaxe breaks, places only the item reaches, a hidden lore room, and a **challenge room** (optional waves for the best accessory).
- **A map** found on the first floor shows every room. A charm found later shows the chests still closed.
- **A mural** in five fragments: one on the surface, three on the floors, one from the Keeper. Together they tell one piece of the Tender's story (call 48, chapter 09).
- **Cozy rules**: a fall into a chasm puts the player back at the door they came in by, with no damage. No door or puzzle needs two players: a plate takes a block as well as a foot (rule 7).

#### The Meadow Shelf and the Hollow Burrow (Bloom 1, Sprout)

*Beginnings.* The Meadow Shelf was the Tender's seed meadow. Under its Elder Stump is the burrow where the puffbuns kept the Tender's seed vault. When the sky broke, the oldest of them, the Great Puffbun, swallowed the Sprout Keystone Seed to keep it safe, and has hidden from the sky ever since. Thistle imps moved into the empty halls and stir up the burrow. The player does not take the seed: the Keeper gives it back once she trusts that the sky is mending.

**The surface** (an island of about 40 by 40 columns):

| Place | What is there |
|---|---|
| The Dock | the gangplank from home, a signpost with the island's name |
| Puffbun Meadow | puffbuns and thistle imps in the open, the first gentle fights |
| The Stone Ring | mural fragment 1 on a fallen standing stone: a figure planting five seeds |
| The Broken Windmill | a loft reached only over leaf pads (the Seed Sling): the Feather Sash |
| The Gusty Edge | gust sprites over vents at the rim, wild flowers and fiber to gather |
| The Elder Stump | the Stump Gate, the way down. After the Keeper, her root lift comes up here |

**Floor 1, the Nursery Warren.** Soft tunnels, nests of fluff, kits' scratch drawings on the walls. Teaches fighting, the dodge, plates and cracked walls.

| # | Room | Role | What happens |
|---|---|---|---|
| 1 | Stump Gate | entrance | the burrow board (the dungeon's name and floors), signs on the dodge |
| 2 | Soft Tunnels | fight | puffbuns; the doors shut until they poof. Learn to read a landing ring |
| 3 | Kit Burrow | lore | drawings of a huge puffbun hiding from a cracked sky. A lone puffbun given a turnip calms and hops to a cracked wall |
| 4 | Plate Hall | puzzle (plates) | three plates and three dirt blocks; a chest with the Burrow Map |
| 5 | Snug Hollow | secret | behind the cracked wall: the Puff Charm |
| 6 | Clover Run | fight | puffbuns and thistle imps together; a small key |
| 7 | Burrow Commons | rest | through the floor's locked door: bench, campfire, lantern |
| 8 | The Long Drop | drop | a hole down to floor 2. Its root chute back up opens from below |

**Floor 2, the Root Archive.** Shelves of seed jars in a hall of roots, where the thistle imps now live. Teaches finding the way, bridges and timed doors, then the Seed Sling.

| # | Room | Role | What happens |
|---|---|---|---|
| 9 | Root Landing | fight | thistle imps behind root screens: close the distance |
| 10 | Jar Shelves | maze | shellbugs patrol a maze of shelves; mural fragment 2 at its heart |
| 11 | Gap Hall | puzzle (bridge) | a chasm and a crate of planks; a small key beyond |
| 12 | Snapdragon Beds | fight | snapdragons in rows with a path between them; a small key |
| 13 | Sorting Room | puzzle (plates) | a plate holds a door open for 10 s, a block holds it for good; a chest with the Puff Nose (shows closed chests) |
| 14 | Archive Rest | rest | |
| 15 | Prickle's Den | mini-boss | Old Prickle, behind the floor's second locked door |
| 16 | Sling Gallery | puzzle (bells, sockets) | the Seed Sling taught: ring a bell across a gap, grow a pad to cross |
| 17 | Root Chute | shortcut | a chute up to the Burrow Commons, opened by a bell from below |
| 18 | Hidden Archive | secret | over leaf pads across a dark gap: mural fragment 3 and the Leaf Boomerang |

**Floor 3, the Wind Vault.** Hollow roots where the island keeps its winds, gusts and drifting pollen. Teaches vents, then mixes everything.

| # | Room | Role | What happens |
|---|---|---|---|
| 19 | Vault Stairs | fight | gust sprites that push toward the chasms (a fall only puts you back at the door) |
| 20 | Vent Crossing | puzzle (vents) | plug the wrong vents with seeds so the right one carries you over |
| 21 | Pollen Hall | fight | pollen puffs drift among shellbugs; pop a puff beside them to dazzle them |
| 22 | The Thicket Trial | challenge | optional, three waves of everything so far: the Thistle Ring and a fine satchel |
| 23 | Vault Rest | rest | the last rest before the Keeper |
| 24 | Keeper's Tale | lore | mural fragment 4: the Tender handing a seed to a small puffbun |
| 25 | Seed Vault | treasure | the Acorn Key (the Keeper's key), the Gale Cutter, copper and bronze tool heads |
| 26 | Acorn Door | gate | the Keeper's door, and the root lift that works once she is soothed |
| 27 | The Hollow Heart | keeper | the Great Puffbun (2 by 2 screens, four root pillars) |

**The Seed Sling** (the dungeon item). A sling in the hotbar that fires a seed up to 7 tiles in the facing direction (or at the cursor). It rings bellflower switches, grows a leaf pad in a socket (a platform over a chasm that stays), pops the puff pods that block tunnels, and plugs wind vents. At home it plants a seed on farmland within its range and knocks ripe fruit from a tree. It is a tool, not a weapon, and does no damage, with one exception below.

**Old Prickle** (mini-boss, health 160 solo). The chief of the thistle imps, who found the sling and will not give it back. He leaps between three stumps behind bramble walls and throws fans of thistles (`slowed`). A bramble wall falls in 3 hits and grows back after 8 s. At half health he calls two imps. Soothed, he drops the Seed Sling and leaves the burrow in a sulk; he turns up later on the surface, friendly, picking thistles.

**The Great Puffbun** (Keeper, health 400 solo):

- **Phase 1** (100 to 60 percent): she hops after the nearest player. Every landing sends a ring along the floor (dodge through it), and every fourth hop is a high leap whose shadow shows 1 s ahead.
- **Phase 2** (60 to 30 percent): she yawns, and six kits tumble out and bounce about (one hit each). A seed from the Seed Sling into her open mouth makes her sneeze and sit dizzy for 4 s, taking double damage.
- **Phase 3** (below 30 percent): gusts roll her across the arena, bouncing off the walls three times. The root pillars stop her, so stand behind one. After each roll she is dizzy for 3 s.
- **Soothed**: she sneezes up the Sprout Keystone Seed, mural fragment 5, the Sprout Staff and her trophy, and settles in the Hollow Heart, where she can be visited and petted. Her kits keep her company, and her creatures come back each morning as D-095 says.

#### Mosswood and the Rootcellar (Bloom 2, Hearth)

*Home.* Mosswood is what is left of the Tender's own house and garden, sunk into moss. Its cellar holds the Hearth Keystone Seed, kept warm on the hearthstone by Old Mossback, the household's old tortoise, who fell asleep there when the sky broke. The murals show the Tender's home life: meals, a full table, a door always open. Same shape as the Hollow Burrow, written in full with stage F's content:

- **Surface**: the mossed cottage and garden, an overgrown orchard, a well, a greenhouse only the Ember Lantern opens.
- **Floors**: the Pantry (moss mites and root nibblers among jars and barrels), the Cellar Halls (dark rooms where light matters: sporelings, glowmoths that light the way), the Hearth Below (glowing moss, the vault and the Keeper).
- **The dungeon item, the Ember Lantern**: carries a flame. It lights braziers, burns brambles, gives light in the dark, and wakes glowing moss, which Old Mossback's fight needs. At home it lights a campfire, a lamp or a furnace from a few tiles away.
- **Mini-boss**: the Pantry Thief, a great root nibbler who has been eating the Tender's preserves for a hundred years.
- **Puzzles**: braziers, vines, plates, the dark, and the Lantern on glowing moss.

Old Mossback (Keeper, health 900 solo): a slow slam in a line with a 1 s wind-up, then a root wave. His moss armor halves damage unless he stands on glowing moss, which he tramples after each slam, so the player wakes moss with the Lantern and leads him onto it. Soothed, he gives the Hearth Keystone Seed and stays by the hearth, where it is always warm.

| Dungeon | Floors and rooms | Dungeon item | Mini-boss | Treasure |
|---|---|---|---|---|
| The Hollow Burrow | surface, 3 floors, 27 rooms | Seed Sling | Old Prickle | the Gale Cutter, the Leaf Boomerang, the Sprout Staff, copper and bronze tool heads, the Puff Charm, the Thistle Ring, the Feather Sash, a fine satchel, the Burrow Map, the Puff Nose |
| The Rootcellar | surface, 3 floors, about 30 rooms | Ember Lantern | the Pantry Thief | the Poison Flask, the Little Almanac, the Dew Longbow, iron heads, four accessories, a rare satchel, the cozy bench recipe |

### 5.13 The Hearth tab (second part) and the capstone

Four chapters, 30 quests, after the five of v0.3.

| Chapter | Quests | Covers | Rewards of note |
|---|---|---|---|
| Neighbors | 35 to 42 | talk to every villager, a gift loved, 2 hearts with one villager, a daily request, a chain step, Merit, a license, a scene | a fine satchel, a pet (call 24) |
| Adventure | 43 to 49 | a sword at the Tool Bench, the dodge roll, a creature defeated, an accessory, the Rootcellar docks, Old Mossback | the caravan dock, a rare satchel |
| The Town | 50 to 57 | the notice board, the Town Hearth, a house kit, a room with comfort 10, a job assigned, a field tended by a villager for a day, 2 more projects, 8 villagers housed | a dining table set |
| Hospitality | 58 to 64 | a feast laid, 20 dishes in a journal, 25 dishes discovered, a fridge, a feast with 3 villagers, a 3-star dish given as a favorite, the Hearth capstone | |

**The Hearth capstone** ("Ready to Bloom"): the Foundry formed, 8 villagers housed, 3 community projects finished, 25 different dishes discovered, a feast hosted, then the Rootcellar docks and Old Mossback is beaten. The Blooming ritual of v0.2 opens petal 2.

The Sprout tab gains, before "Ready to Bloom": "An island drifts in" (the Meadow Shelf docks once the rest of the Sprout capstone holds), "Into the Burrow" (reach the Burrow Commons), "The Seed Sling" (soothe Old Prickle) and "The Great Puffbun".

A third tab, **Life**, opens with the second Blooming with 12 quests on the cafe, animals, the tavern, the wardrobe and the Harvest Fair. It has no capstone in v0.4.

### 5.14 Festivals

- **Sprout Day**, spring 7, from the first petal. 9:00 to 18:00. Stalls: Fern (rare seeds), Pip (satchels), a flower crown. Minigame at 12:00, the **seed hunt**: 30 seed pods hidden in empty cells around the island (never inside rooms, never on crops), 3 minutes, find the most. Villagers hunt too, at a pace set so a casual player often wins solo and a group shares the lead. Prizes: Pels, a Garden set piece, a festival ribbon (decor).
- **Harvest Fair**, autumn 14, from the second petal. 9:00 to 20:00. Stalls: Thatch, Hazel, Thimble. The **grange display** (all day): put up to 9 items in your display box; at 16:00 Mabel judges by quality, variety and kinds. The **cook-off** at 18:00: each player brings one dish, villagers bring theirs, judged by stars, ingredients and how many named recipes the island knows. Prizes: Pels, a Rustic set piece, a trophy.
- On a festival day work blocks are off, the Town Hearth is every villager's spot, and the music changes. Festival scores scale with players online, starting at one.

### 5.15 Balance values (`balance.ts`, new)

```ts
villagers: { capByBloom: [4, 12, 20, 28, 32], pointsPerHeart: 250, hearts: 10,
             gift: { loved: 80, liked: 45, neutral: 20, disliked: 0 }, birthdayMul: 3, giftsPerWeek: 2,
             talk: 20, request: 60, chainStep: 250, feastSeat: 40, festival: 30,
             discountAt2: 0.05, fedDays: 3 },
happiness: { base: 50, comfort: 1.5, friendNear: 10, likedJob: 10, fed: 15, giftThisWeek: 5,
             priceRange: 0.1, workRate: [0.6, 1.2] },
requests:  { perVillagers: 4, max: 3, priceMul: 1.5, merit: 5 },
orders:    { max: 4, count: [5, 40], days: [3, 7], priceMul: 2, merit: 15 },
merit:     { daily: 10, allThree: 10, lifetime: [25, 100] },
projects:  { perMember: 0.25, maxMul: 2 },
combat:    { hpPerHeart: 20, critMul: 1.5, baseCrit: 0.05, defenseMul: 0.5, iframesSec: 0.4,
             dodge: { distance: 2.5, sec: 0.3, cooldownSec: 1.2, invulnSec: 0.3 },
             downSec: 20, reviveSec: 3, deathPelsLoss: 0.05, deathPelsCap: 500, woozyHours: 2,
             telegraphMinSec: 0.5, creaturesPerZone: 24, bossPerExtraPlayer: 0.6,
             assist: { damageMul: 0.5, windupMul: 1.5 } },
weaponMaterial: { wood: 0.6, stone: 0.8, flint: 0.9, copper: 1, bronze: 1.2, iron: 1.4 },
cafe:      { arriveSec: 40, patienceSec: 120, serviceHours: 2, priceMul: 1.2, tipByStars: [0, 0.1, 0.2, 0.3] },
feast:     { minDishes: 3, maxDishes: 8, buffMul: 0.5, maxHealth: 20, hours: 2 },
animals:   { affectionPerPet: 10, barnMax: 8, quality: [60, 25, 12, 3] },
festival:  { seedPods: 30, seedHuntSec: 180, displaySlots: 9 },
rating:    { parts: { villagers: 1, happiness: 1, decor: 1, greenery: 0.5, tidiness: 0.5, projects: 1 } },
home:      { lockerSlots: 18, bloom2Bounds: 72, plotGrid: 5, plotCap: [6, 14] },
relations: { stock: [0, 1, 6], services: [3, 6], scene: 4, companion: 4, discountHearts: 2 },
treasurer: { perVillagerHour: 2, cap: 600, happiness: [0.67, 1.33], arriveAt: 8 },
companion: { follow: 4, perPlayer: 1 },
temper:    { maxLevel: 5, perLevel: 0.1 },
```

### 5.16 Balance check (so the done line is reachable alone)

- 8 villagers housed: 9 arrive during Hearth, each needs a valid home. A house kit costs about 2 game hours of materials, so 5 homes is one long session.
- 3 projects: the Town Hearth plus two others is about 1,000 common items alone, about 4 hours with a stone spring and a few sieves running.
- 25 dishes: 34 named recipes and plain dishes for each station make 25 reachable from the v0.3 crops, fish and the v0.4 eggs and milk (only after the Blooming, so the capstone is checked without them: 26 are reachable before).
- The Rootcellar alone: an iron sword or spear, the Puff charm and one healing dish clear it in about 40 minutes for a careful player, Assist off.
- The scripted solo run (section 14) is extended from iron and 15 dishes to the Hearth capstone, with combat played by a scripted dodge rule.

### 5.17 Services

A service is a trade at the villager's station that acts on something the player brings, or on the player (engine 3 and 5). Each opens with hearts (5.2).

| Villager | Service at 3 hearts | Service at 6 hearts |
|---|---|---|
| Fern | soil reading: tells which crops would grow best on a farmland | seed swap: three seeds of one crop for one of another in season |
| Bram | raise a plot for Pels instead of a land seed | |
| Pip | fetch: one stack from any chest on the island to you | |
| Wren | graft: a resource sapling from her stock of cuttings | |
| Odette | temper a weapon or tool head (+1 level, up to 5) | rework a cast head to 1 to 3 stars with the hammer |
| Hazel | a recipe of the day: learn one named dish | |
| Coral | fish of the day: catch it for a bonus | |
| Posy | dye a rug, a piece of furniture or an outfit | |
| Linden | move a placed house kit or project site (nothing is lost) | |
| Tally | hand over the town's thanks (5.18) | |

### 5.18 Tally, the Treasurer

The tenth Hearth villager, after Terraria's Tax Collector, made cozy. Arrives once 8 villagers are housed (the cap is 12). For each player, Tally keeps `treasurer.perVillagerHour` Pels per housed villager per game hour that passes, Tally included, up to `treasurer.cap`. The rate and the cap are multiplied by 0.67 to 1.33 with Tally's happiness. Each player's share is their own, kept on Tally's state, and handed over in full when they talk to Tally. A full purse stops filling until it is collected. Only game hours that pass count: play and the night skip, never time the world is empty (D-007), and banked time does not fill it.

## 6. Rules (`packages/sim`)

### 6.1 Talk, gifts and hearts

Talking is `interact` with verb `talk` on a villager in reach. The first talk each day adds `talk` points. A gift is `interact` with verb `gift` (the dialogue's Give button, D-104): the villager takes one of what is in hand, the reaction is from their likes, and the weekly count rises. A plain talk never gives anything away. A gift past the weekly count is refused with `gift_week`. A heart band reached fires a `hearts` event, and at 4 hearts the scene is offered (6.3).

### 6.2 Schedules and happiness

Each villager has 4 blocks a day. At the start of a block they pick their spot from the schedule (rain and festival variants first), and path there with the v0.2 pathing. Happiness is worked out at 6:00: `base + comfort * homeComfort + friendNear (a friend's home within 12 tiles) + likedJob + fed + giftThisWeek`, clamped to 0 to 100. Shop prices move by `priceRange` around 50, and job work rate goes from `workRate[0]` at 0 to `workRate[1]` at 100.

### 6.3 Scenes

A scene is offered with a "!" over the villager. Talking plays it for that player only: the client shows the lines, the host moves the villager along the scene's walks and holds them still meanwhile. The world goes on. Leaving or walking away ends it, and it can be played again from the start later. A scene seen is recorded on the character.

### 6.4 Chains, requests and orders

A chain step is a quest kept per character, whose objectives count only that character's actions (or world facts, where it says so). Claiming it gives its rewards and `chainStep` points. Requests are drawn at 6:00 from the villagers on the island; any member fulfils one by handing the thing over in a talk. Orders take deposits at the notice board in any amount; the order closes when full or at the end of its last day (what was given is paid for).

### 6.4a Relationship tiers, services and Tally

A trade or a service whose definition names `hearts` is offered only to a character with that many hearts with its villager. Stock tiers are trades with `hearts` 1 or 6. Tally's purse is per character on Tally's villager state, filled by the hour rule of 5.18 inside the calendar tick, so it runs in the night skip and never in banked time.

### 6.5 Merit and licenses

Milestones count from the same counters as the Almanac (events of each character). Daily ones are drawn at 6:00 for each character online, or when they first join that day. A license is bought at Pip's station for Merit and grants its flags or stats for that character.

### 6.6 Projects and kits

`projectPlace` puts a project's site: every cell of the footprint must be empty or the cell is skipped (the ghost shows which), and nothing is replaced (D-059). The site holds the function piece as scaffolding. Donations are deposits counted against `needs * mul`. Finished, the next 6:00 runs the opening and fills the structure's cells that are still empty. A kit places at once, also into empty cells only.

### 6.7 Jobs

A villager with a job, in their work block, walks to the site and does one step every `jobStepSec / workRate`: **field** (for each farmland in the site's room or within 4 tiles: water if thirsty, harvest if ripe into the chest, replant from seeds in the chest), **machine** (move inputs from the chest, outputs into it), **animals** (fill the feeder from the chest, collect products into it, pet), **fish** (a catch every 90 s from the cloud or pond table into the chest, no stars above 1), **cafe** (takes orders and serves from the fridge while service is open). A job with an empty or full chest says so and waits. Jobs are machines in spirit: each step is a scheduled event (no polling), and banked time runs them only up to the end of their work block.

### 6.8 Combat

- **Where**: only in a zone of kind `dungeon`. Weapons do nothing elsewhere, and nothing lowers health elsewhere except falling into the void (as since v0.1, no damage, the forgiving respawn).
- **Weapons**: each equipped weapon has a cooldown; when it is ready and its pattern finds a target in range, it fires on that tick. Targets are the nearest creature for thrust and shot, every creature in range for arc and ring. Hits are resolved on the host at once (no projectiles in flight on the host: a shot is a hit with a travel delay the client draws).
- **Damage**: `max(1, round(power * material * quality * (crit ? critMul : 1) - defense * defenseMul))`. Crit chance is `baseCrit` plus modifiers.
- **Dodge**: the one combat button. Moves `distance` over `sec`, invulnerable for `invulnSec`, cooldown `cooldownSec`. It is a movement input flag, predicted by the client with the same rule from `sim`.
- **Creatures**: run their behavior every tick while a player is in their zone. Every attack has a wind-up of at least `telegraphMinSec`, sent as an event so the client can show it. A hit on a player gives `iframesSec` of safety.
- **Statuses** are modifiers with durations (engine 8).
- **Down and revive**: at 0 health a player is down for `downSec`. Another player standing within 1.5 tiles for `reviveSec` brings them back at 1 heart. A solo player down wakes at once.
- **Boss scaling**: health `* (1 + bossPerExtraPlayer * (players in the zone - 1))`. Assist (a world setting, off by default) multiplies boss damage and wind-ups.
- **Creature cap**: at most `creaturesPerZone` active at once; a room's spawns wait if the zone is at the cap.
- **Companions** (call 40): `companionInvite` at a villager with 4 hearts, standing at the gangplank, brings them into the dungeon with that player. They follow, fight with their signature weapon by the same weapon rules, and are worn out at 0 health (they walk home and come back at 6:00). They leave with their player. Creatures target players and companions alike.
- **XP**: Combat XP to whoever landed the last hit and anyone within 8 tiles, each the full amount (cozy co-op). Drops are per player (chapter 10): each player in range gets their own roll, picked up only by them.

### 6.9 Dungeons

When a capstone's other objectives hold, the next 6:00 docks the island: its zone is built from the dungeon's surface template and its floors' rooms, all from the map (D-106), and the gangplank appears at a fixed edge spot of the home zone, on a cell the island never builds on (the dock is placed beyond the last plot, into void). Every world gets the same map. Floors lie side by side in the zone; stairs, drops, chutes and lifts are paired tile entities that move a player between their two cells, as the gangplank does between zones. Room state (cleared, doors, keys held, puzzle parts, pads grown, chests, shortcuts, rest rooms touched) is in `DungeonState`, survives leaving, and never resets. Small keys belong to the dungeon, not to a character: a key picked up is the group's, so a friend who logs off never takes one away. A zone that empties puts its creatures back as call 6 says. A fall into a chasm puts the player at the door they came in by with no damage; a player down and not revived wakes at the last rest room they touched (call 47). The dungeon item works by the same rules everywhere: in the dungeon it rings bells, grows pads in sockets, pops puff pods and plugs vents; at home it plants a seed on farmland within its range and knocks ripe fruit from a tree.

### 6.10 The cafe, feasts and seats

`sit` on a seat piece puts the character on it until they move. Feast detection: a dining table is found like a kitchen, its dishes are read from its pieces, and a seat beside it counts. The cafe runs as a service with guests as villager-like walkers that do not live on the island. Serving is `interact` `serve` on a guest's table with the dish in hand.

### 6.11 Animals and pets

Animals are entities of the zone (like villagers, not tile entities) with a barn. Their product, affection and feeding are checked at 6:00. A pet is an entity owned by a character that follows them and is removed when they leave.

### 6.12 Festivals

At 6:00 on a festival day the world's `festival` state is made. Villager schedules take their festival spots. The minigame runs as a session at its hour (like the craft sessions, D-085, but world-wide): the seed hunt places pods as drops only that festival's players can pick up; the grange and the cook-off take deposits and judge at their hour. Results are sent as an event and prizes go to bags (or the lost and found).

### 6.13 Petal Draughts

A game at a game table: two seats. 6x6, 6 pieces each on dark squares, diagonal moves forward, captures by jumping (a capture must be taken), a piece reaching the far row blooms and moves both ways. Ten moves without a capture is a draw. A villager opponent searches 2 moves ahead with a seeded tie-break. The game lives on the table's tile entity and is never saved.

### 6.14 Island rating

Each part is 0 to 1: villagers (housed out of the cap), happiness (average / 100), decor (sum of room comfort, capped), greenery (trees, flowers and crops per 100 tiles, capped), tidiness (1 minus loose drops and lost-and-found items, scaled), projects (finished out of 5). Stars are the weighted sum scaled to 5 and rounded down to half stars.

## 7. Network protocol (`packages/protocol`)

Protocol 25 at the first stage, rising with each stage that changes messages.

### 7.1 Client to server (new)

| Message | Payload |
|---|---|
| `dodge` | as a flag on `input`: `dodge: boolean` |
| `equip` | `{ seq, from: SlotRef, to: { c: "weapon" | "accessory", slot } }` and back |
| `revive` | none: standing beside a downed player is enough |
| `projectPlace` | `{ seq, project, x, y, z, rotation }` |
| `kitPlace` | `{ seq, slot, x, y, z, rotation }` |
| `licenseBuy` | `{ seq, license }` |
| `jobAssign` | `{ seq, villager, kind, site: Cell, chest: Cell } | { seq, villager, kind: null }` |
| `menuSet` | `{ seq, cafe: Cell, dishes: ItemId[] }` |
| `signWrite` | `{ seq, x, y, z, lines: [string, string] }` |
| `wardrobe` | `{ seq, skin, eyes, hair, outfit, dye? }` at a mirror in reach |
| `petName` | `{ seq, name }` |
| `companionInvite` | `{ seq, villager }` and `{ seq, villager: null }` to send them home |
| `draughtsMove` | `{ seq, x, y, z, from: number, to: number }` |
| `festivalEnter` | `{ seq, entry: "seedHunt" | "grange" | "cookOff" }` |

New interact verbs: `talk`, `serve`, `sit`, `pet`, `feed`, `donate`, `fill_order`, `ring`, `travel` (a gangplank), `light` (a brazier).

### 7.2 Server to client (new)

`dialogue` (a villager's line, mood and hearts), `scene` (steps for the one player), `friendship` (private: points per villager), `requests`, `orders`, `merit` (private), `hit` (who, how much, crit, from where: for numbers and flashes), `telegraph` (a creature's wind-up, its shape and time), `down` and `revived`, `zoneEnter` (the new zone's metadata, before its chunks), `festival` (state and results), `rating` (stars and parts), `draughts` (board for the two players and onlookers).

### 7.3 Synced state

Creatures (`id, def, x, y, h, facing, action, health fraction, statuses`), animals, pets and cafe guests join players, drops and villagers in the shared state. **Per-zone filtering starts** (chapter 02): each client gets only the entities of its own zone, through Colyseus `StateView`.

### 7.4 Refusal reasons (new)

`gift_week`, `few_hearts` (a trade or a story step that needs more hearts), `not_here` (a villager in another spot or zone), `no_merit`, `licensed`, `no_license`, `project_blocked`, `not_member` (signs), `seat_taken`, `no_service`, `wrong_dish`, `busy_game`, `not_your_turn`, `illegal_move`, `in_combat` (some screens), `downed`.

## 8. Host (`packages/host`)

- **Zones**: the host keeps a set of live zones; a zone is loaded from storage when the first player enters it and saved and dropped when the last leaves and the world saves. Every per-zone message (chunks, deltas, entities) goes only to players in that zone.
- **Rate classes**: `dodge` in the movement class; `talk`, `serve`, `sit` in the interact class; `draughtsMove` 4 a second.
- Creature ticks run inside the zone's tick, in the same budget.
- Festival sessions and the cafe service live in the sim (D-085), not the host.
- The welcome gains the character's friendship, chains, Merit, licenses, weapons, accessories, pet and wardrobe.

## 9. Server and database

No new tables: zones are already in the schema (`zones`, `chunks`, `tile_entities` keyed by zone). The world save grows by the new world and character fields. The profanity filter is a word list in `packages/content` and a world setting (on by default), applied by the host to chat and signs.

## 10. Art checklist

Everything through its tool (D-050), from the locked palette. Dotquill unless noted.

- Nine villagers on the character template (new hairs and outfits where they need them), and the four new outfits and hairs of Thimble.
- Six weapon kinds: head part sprites per kind (recolored per material by ramp swap, D-076), weapon icons composed by `art:build`. Attack effects: arc, thrust, arrow, heal glow, bell ring, turret flower (engine particles and small Dotquill sprites, D-064).
- Eight accessories. Ten creatures (16x16 to 32x32, 4 to 6 frames each: idle, move, wind-up, attack, hit, poof), two mini-bosses (32x32) and two Keepers (48x48, phases, and a calm pose for after). The poof into petals is engine particles. The Seed Sling and the Ember Lantern, mural fragments and a mural sheet for each dungeon.
- Two island and dungeon tile sets, one look per floor: Meadow Shelf (meadow grass, standing stones, the windmill; burrow earth and kit drawings, root shelves and seed jars, the hollow wind roots) and Mosswood (moss stone, the cottage, pantry shelves, the dark cellar, the hearth). Plates, braziers, bellflowers, sockets and leaf pads, vents, cracked walls, locked doors and the Keeper's door, stairs, chutes and lifts, chests, the rest bench, gangplank, dock.
- Four furniture sets (48), paths, fences, lamps, sign, locker, mirror, game table, Petal Draughts board and pieces, dining table, fridge, churn, drying rack, cafe pieces, bell.
- Three animals and three pets (walk, idle, sleep), eggs, milk, wool, butter, hay, eight dishes.
- Five project structures (blocks and one function piece each) and three house kits (from existing blocks).
- UI: heart bands, gift reactions, Merit and license icons, festival icons, rating stars, the down and revive ring, telegraph shapes.

## 11. Client

### 11.1 Screens and HUD

- **Dialogue**: the villager's sprite at 4x, their name, hearts, the line; buttons Talk, Gift (with the held item), Requests, Shop, Chain. A scene plays in the same box with a Next button.
- **Villagers screen** (bag tab): each villager you met with hearts, birthday, loved things you found out, and their chain.
- **Notice board**: requests of the day, orders with progress, projects (proposed, placed, opening), and the caravan's next day.
- **Merit**: today's three, lifetime list, licenses to buy.
- **Job board**: villagers with their job, assign by picking a site on the map.
- **Combat HUD**: weapon cooldown rings by the hotbar, the dodge button (touch), damage numbers, a boss bar, telegraph shapes on the ground, the down ring.
- **Cafe**: menu picker, service bar, guests' orders as bubbles.
- **Mirror**, **sign**, **photo mode**, **Petal Draughts**, **festival** screens (entry, timer, results), **rating** screen.

### 11.2 Zones

Walking onto the gangplank fades out, shows the island's name, and fades into the new zone. The minimap and chunks are per zone.

## 12. Input on the three platforms

| Action | Keyboard and mouse | Touch | Gamepad |
|---|---|---|---|
| Dodge | Space | the dodge button (right side), or a swipe on the right half | B (D-091) |
| Talk, gift, serve, sit | E or right click | tap the villager or piece | A |
| Weapons screen | in the bag | in the bag | in the bag |
| Photo mode | P | in the menu | in the menu |

Dodge joins the remap list (D-092). Weapons fire on their own, so no other combat input exists (D-071).

## 13. Acceptance tests

Numbered after v0.3's 143. S: sim unit test. H: host integration test over the in-memory transport. C: content validation. P: Playwright.

**Stage A, Neighbors**

144. S: the first talk of a day gives friendship once; a loved gift gives 80, on their birthday 240; a third gift in a week is refused with `gift_week`.
145. S: friendship never goes down, whatever is given.
146. S: a villager's schedule moves them to its spot at each block, the rain spot on a rainy day, and a missing spot falls back to the plaza then home.
147. S: happiness at 6:00 follows its formula, and prices and work rate move with it.
148. S: a scene is offered at 4 hearts, plays for one player, and can be replayed; the villager stands still while it plays.
149. S: chain steps are per character: one player's step does not open another's.
150. S: daily requests are drawn at 6:00 by the number of villagers, are optional, and expire with no penalty.
151. S: a Hearth villager arrives the morning after their condition holds and a free valid home exists, up to the cap.
152. C: every villager has every line, a schedule, likes that exist and a chain that can be finished.

**Stage B, Adventure**

153. S: weapons never fire and nothing loses health in the home zone.
154. S: a weapon fires when its cooldown is ready and a target is in its pattern, with the damage formula.
155. S: the dodge moves, gives invulnerability for its window, and waits for its cooldown; prediction and host agree.
156. S: every creature attack has a wind-up of at least 0.5 s, sent before it lands.
157. S: a downed player is revived by a friend within 20 s, and otherwise wakes at their bed with every item, 5 percent of carried Pels gone (at most 500) and woozy.
158. S: drops are rolled per player and only that player can pick theirs up.
159. S: every world gets the same dungeon map, and the lock and key walk finishes each dungeon from its entrance with no way to strand a key.
160. S: cleared rooms, opened doors, solved puzzles and looted chests survive leaving; creatures in uncleared rooms come back when the zone empties.
161. S: boss health scales by players in the zone; Assist halves its damage and stretches its wind-ups.
162. H: a player who walks onto the gangplank is in the dungeon zone, gets its chunks and only its entities; the home zone's players no longer get theirs.
163. H: two players in a dungeon, one downed, the other revives them.
164. S: the Hollow Burrow docks when the rest of the Sprout capstone holds, and the Blooming waits for the Great Puffbun.
165. C: every puzzle is solvable with what its room gives, every creature can be beaten with a copper weapon.

**Stage C, Town**

166. S: Merit milestones are drawn each morning per character, give Merit once each and 10 more for all three.
167. S: a license costs Merit, grants its flags, and is refused twice with `licensed`.
168. S: a project's site and structure fill only empty cells; nothing built is replaced.
169. S: project amounts are multiplied by members when placed and fixed after.
170. S: the opening the morning after a project is done fills the structure and grants its perk.
171. S: a claimed home gives a locker that opens from any locker block, the same items everywhere.
172. S: a villager on a field job waters, harvests into the chest and replants during the work block only, at the happiness rate; with an empty seed chest they wait.
173. S: orders take deposits in parts and pay for what was given when they close.
174. H: a job's steps run through banked time up to the end of the work block and no further.

**Stage D, Hospitality**

175. S: a registered cafe opens on the bell, guests arrive and order from the menu, a served dish pays with its tip, a guest who waits too long leaves with no penalty.
176. S: a feast needs 3 different dishes on one table and a seat taken; seated players get the feast buff, seated villagers friendship once a day.
177. S: the fridge holds dishes and counts as kitchen storage for kitchenCook and the cafe.
178. S: 34 named recipes are each cooked from their needs.

**Stage E, Home and Ranch**

179. S: an animal fed yesterday has its product at 6:00, its stars follow affection, and petting raises affection once a day.
180. S: a barn needs a trough and a feeder in a valid room; up to 8 animals.
181. S: a pet follows its player, is removed when they leave, and the pup's slots keep their items across sessions.
182. S: comfort counts pieces, distinct pieces and sets, capped at 20.
183. S: a sign is written by members only, filtered when the filter is on, and blanked by the owner.
184. S: the wardrobe changes only at a mirror in reach.
185. C: every dye-able piece has a look for each dye.

**Stage F, Festivals and the second Blooming**

186. S: on Sprout Day villagers gather at the Town Hearth, the seed hunt places 30 pods only on empty outdoor cells, and the winner gets the prize.
187. S: the grange judges by quality, variety and kinds; the cook-off by stars, ingredients and known recipes; scores scale with players online.
188. S: a slept-through festival day is missed with nothing lost.
189. S: Petal Draughts: legal moves, forced captures, blooming, the ten-move draw, and the villager answers in under 5 ms.
190. S: island rating parts and stars at 6:00.
191. S: the Rootcellar docks when the rest of the Hearth capstone holds, and beating Old Mossback opens the way to the Blooming.
192. S: the second Blooming opens petal 2, grows the home zone to 72x72 with 25 plots, brings Basil, Thatch, Mabel and Thimble, opens the second weapon slot and the Harvest Fair.
193. H: the caravan docks on its days and its stock follows the rating tier.
194. P: on a phone, talk to a villager, give a gift and see the hearts move; on a desktop, a sword clears a fight room in the Hollow Burrow with a dodge by keyboard.
195. P: two browsers in a dungeon: one is downed and revived by the other.
196. P: a feast laid and sat at, by gamepad.
197. P: the seed hunt by touch.
198. C: reachability covers weapons, accessories, project needs, the 25 dishes of the capstone and every license.

Added with calls 37 to 42:

199. S: a trade or service with `hearts` is refused below them and offered at them, per character; a story step done gives 250 points.
200. S: Tally fills each player's purse by housed villagers per game hour, scaled by happiness, stops at the cap, pays it all on a talk, and gains nothing in banked time.
201. S: a companion at 4 hearts follows its player into a dungeon, fights with its signature weapon, is worn out at 0 health and is home by the next 6:00.
202. S: each of the fifteen patterns hits what it should (one test per pattern), and a class bonus from an accessory applies to every weapon of the class and to no other.
203. S: tempering raises a weapon one level for its ingots, up to 5.
204. C: every weapon has a class, a known pattern and its numbers; every villager has a signature weapon and their services exist as trades.
205. S: a player down in a dungeon and not revived wakes at the last rest room they touched there, and a fall into a chasm puts them back at the door they came in by with no damage.
206. S: the Seed Sling rings a bell across a gap, grows a pad in a socket that stays, and at home plants a seed on farmland within its range.
207. S: a shortcut opens only from its far side and stays open for everyone; a small key picked up by one player opens a door for any player.
208. S: a seed in the Great Puffbun's mouth while she yawns leaves her dizzy, taking double damage; soothed, she gives the Keystone Seed and stays in the Hollow Heart.

## 14. Performance checks

- The load island gains a dungeon zone with 24 creatures fighting 4 bots, while 4 bots stay home: worst tick under 10 ms, network under 20 KB/s per client.
- A field job on 40 crops, a cafe service with 8 guests and a festival with 8 players and 12 villagers each keep the tick under the budget.
- A dungeon of 10 rooms assembles in under 5 ms.
- The villager search of Petal Draughts answers in under 5 ms.

## 15. Build order

One PR each, in this order. Each stage ends with a deploy that is fun on its own. Art is drawn in the PR that adds its content.

| # | Stage | PR | Contains | Passes |
|---|---|---|---|---|
| 1 | A Neighbors | Content | VillagerDef extensions, the nine villagers (drafts), likes, schedules, chains, scenes, requests, the Neighbors chapter, sprites | 152 |
| 2 | | Sim and host | Talk, gifts, hearts, relationship tiers on trades, schedules, happiness, scenes, chains, requests, arrivals, save version 5, protocol 25 | 144 to 151, 199 |
| 3 | | Client | Dialogue, villagers screen, gift reactions, scenes, shop tiers by hearts | |
| 4 | B Adventure | Content | Weapon classes and patterns, the twelve weapons, the villagers' signature weapons, accessories, creatures, behaviors, the dungeon map format, the Meadow Shelf and the Hollow Burrow map, the Seed Sling, the Adventure chapter, sprites | 165, 204 |
| 5 | | Zone engine | Second zones, the gangplank, per-zone interest management, load and drop of zones | 162 |
| 6 | | Sim and host: combat | Health, the fifteen patterns, dodge, creatures, statuses, down and revive, companions, Combat skill | 153 to 158, 163, 201, 202 |
| 7 | | Sim and host: dungeons | Building the zone from the map, floors and stairs, rooms, keys and locks, puzzles, the Seed Sling, shortcuts, rest rooms, treasure, Old Prickle and the Great Puffbun, docking, the Sprout capstone | 159 to 161, 164, 205 to 208 |
| 8 | | Client | Combat HUD, telegraphs, zone travel, boss bar | 194 |
| 9 | C Town | Content | Milestones, licenses, the notice board, projects, kits, locker, the services of 5.17, Tally, the Town chapter, sprites | |
| 10 | | Sim and host | Merit, licenses, projects and openings, kits, homes and lockers, orders, jobs, services, Tally, tempering | 166 to 174, 200, 203 |
| 11 | | Client | Notice board, Merit, job board, project ghost | |
| 12 | D Hospitality | Content | Fridge, cafe pieces, dining table, 8 recipes (with stage E's ingredients behind the Blooming), the Hospitality chapter, sprites | |
| 13 | | Sim, host and client | Cafe, feasts, seats | 175 to 178, 196 |
| 14 | E Home and Ranch | Content | Four furniture sets, paths, fences, lamps, signs, mirror, dyes, animals, pets, churn, drying rack, sprites | 185 |
| 15 | | Sim and host | Comfort, signs and the filter, wardrobe, animals, barns, pets | 179 to 184 |
| 16 | | Client | Furniture placing and sitting, sign and mirror screens, photo mode, animals and pets | |
| 17 | F Festivals and the Blooming | Content | Festivals, stalls, Petal Draughts, the Rootcellar room set, Old Mossback, the Life tab, the second Blooming, sprites | |
| 18 | | Sim and host: festivals | Festival engine, seed hunt, grange, cook-off, Petal Draughts, rating, caravans | 186 to 190, 193, 197 |
| 19 | | Sim and host: the Hearth capstone | The Rootcellar, the capstone, the second Blooming | 191, 192 |
| 20 | | Client | Festival screens, draughts, rating, caravan, Blooming 2 look | 195 |
| 21 | Wrap-up | | The load island with a dungeon, the solo run to the Hearth capstone, balance pass, changelog | section 14 |

Some rows will split in two when they are built, as in v0.3. The order of stages D and E can swap if a playtest asks for it.

### Notes from the build

- **PR 1 (Neighbors content).** Linden arrives once six villagers live on the island, not when the Town Hearth starts: the Town Hearth is proposed after he comes, so the first rule could never hold. Basil, Thatch, Mabel and Thimble, and their trades, likes and lines, are added in stage F with the second Blooming that brings them; until then nothing could ever reach them. Their outfits (linen, hay, wine, lilac) are drawn now and can already be worn by players. The Neighbors chapter has seven quests: the Merit and license quests of 5.13 join it in stage C, and its pet reward in stage E. Scenes have lines, walks and waits; emotes come with the client PR that draws them. A villager's chain steps are kept apart from the Almanac (`chainSteps`), since they are per character. Each of the nine has three steps (27), at 0, 2 and 4 hearts; the later steps of 5.3 that need feasts, projects or the hammer's stars come with those systems. Until the stage A rules, no one has any hearts. New outfits are ramp swaps of the shared outfit drawing, the outline kept on the darkest tone of each ramp.
- **PR 2 (Neighbors sim and host).** Save version 6 (version 5 was taken by v0.3's crate payouts): the world gains `requests`, villagers gain `happiness`, `fedDay` and `giftedWeek`, characters gain `friendship` and `chains`. The rest of 3.1 (Merit, licenses, weapons, pets, the wardrobe, homes and lockers) joins the save with the stage that uses it, filled with empty values on load. A story step's objectives are measured like the Almanac's, against the world's counts, with "hold this" looking in the character's own bag and hearts their own (D-103); claiming it gives its items and 250 points. Talking with something in hand fills an open request of that villager when it can, and is a gift otherwise; tools and things with charges are never given. The first talk ever is the world's `met` count. A scene runs on the host, a line every `scenes.saySec`, a walk until arrival or `scenes.walkMaxSec`; it ends unseen when its player is more than `scenes.leaveTiles` from both where it began and the villager. A scene offered and unseen plays on a talk that gives nothing; `playScene` replays it. Work, the cafe and the tavern are not built yet, so those spots are the plaza; a friend's spot is beside the first friend's bed. Comfort is the number of seats and comfort pieces in the home until stage E gives furniture its own. Stock tiers in v0.4 are one trade per villager at 1 heart and Pip's fine satchel at 6. The welcome token of D-102 needs its item and comes with homes in stage C; the restock on a Blooming is here. New refusal `few_hearts`. Protocol 25.
- **PR 3 (Neighbors client).** Gifting moved to its own verb, `gift`, so a plain talk gives nothing (D-104, protocol 26); a request is filled the same way. The dialogue shows the villager's sprite at 4x, their hearts, the line, the reaction to a gift, the open story step with its objectives and Claim, their open requests, the scenes already seen (to play again), Give (only with something givable in hand), Trade and Sell. Scenes play in the same box: the client steps through the scene's lines with Next, and the host's "left" closes it. The Villagers tab lists everyone met, with hearts, birthday, loved things (one more found out for each heart, favorite dishes first) and the story's progress. The shop shows each trade's price for this character, and a trade above their hearts shows locked with the hearts it needs. Hearts and reactions use the HUD's heart marks; drawn heart bands and gift reaction art wait for the art pass of this milestone.
- **PR 5 (zone engine).** A zone other than home freezes when its last player leaves it and wakes when one walks in, its timers waiting out the gap; home never freezes, and zones stay loaded while the world is (D-110, `pausedAt` in the zone's save). A link is a tile entity whose state says where it leads (`link.to`: a zone and a spot); every link fixture starts leading nowhere, and docking and the map set it in row 7. `travel` on a link in reach moves the player, refused with `busy` while they are crafting, fishing, in a minigame or in bed, and closes an open chest. The host sends the new zone's bounds in a new message, `zone`, drops the player's chunk subscriptions of the old one and serves only the new one's chunks. The synced state is a roster of everyone (name, guest, zone) and one state per zone (players, drops, villagers); each client's `StateView` holds only the zone its player is in, so test 162 passes over the in-memory transport and over a real Colyseus room. `openZone` makes an island from its template once, frozen. The client asks for the new zone's chunks after a `zone` message; the fade, the island's name and redrawing the scene are row 8. Protocol 27.
- **PR 6a (combat core).** Row 6 is built in two PRs (D-111): 6a is the combat core (tests 153 to 158, 163, 202), 6b is companions (test 201), the boss phases of 5.12 (yawn, dizzy, summon, roll), boss scaling by players and Assist mode. In 6a, weapons in their own slots (one open, a second after the second Blooming, a third after the fourth) fire by themselves in a zone of kind `dungeon` and nowhere else; each of the fifteen patterns is geometry in `packages/sim/src/game/combat.ts` (a slash is an arc of 60 degrees either side of the way the player last walked, a thrust and a shot a line 0.6 tiles wide, a zone, an orbit, a summon and a shield last and hit every 0.5 s). Power is the attack's times its class's, times temper, stars and every `attackPower` (also `attackPower.<class>`) a character holds from skills, modifiers, accessories and statuses. A hit on a creature is `max(1, round(power x crit - defense x 0.5))`, softened by a shellbug's front armor unless it is a strike. Creatures go for the nearest player within 6 tiles by their behavior (a guard keeps to 3 tiles of where it was put, a skittish one keeps its distance, a rooted one never moves), wind every attack up for at least 0.5 s with a `telegraph` first, and land on whoever is still where it aimed; a roll, the 0.4 s after a hit and a shield keep a player safe. A creature at 0 health is soothed: Combat XP and its own roll of the drops for the last hitter and everyone within 8 tiles, each drop marked for its player. A player at 0 health is down: a friend within 1.5 tiles for 3 s brings them back at 1 heart; alone, or after 20 s, they wake at the zone's spawn with full hearts and every item, 5 percent of their Pels gone (500 at most) and woozy for 2 game hours. Rest rooms as the place to wake are row 7. Creatures and what weapons leave are never saved; when a zone freezes its creatures heal and go back to where they were put. Nothing puts creatures in a dungeon yet (row 7 spawns them from its rooms): the dev tools gain `creature`, which puts one a step ahead of the player or at a spot. The client keeps the weapon slots, the dodge flag and the new messages; drawing creatures, hits and the dodge is row 8. Protocol 28.
- **PR 6b (companions and bosses).** A villager at 4 hearts (`balance.villagers.companionHearts`) is asked along with `companionInvite` by any player standing within reach of a gangplank, and comes into a dungeon beside them: a companion in that zone's fight (D-112), 100 health, following within 4 tiles at 5 tiles a second and catching up at once past 8, firing their signature weapon by the player's rules with the plain numbers of its class. Creatures go for the nearest player or companion. At 0 health a companion is worn out and walks home, back from the next 6:00; they also go home with their player. While away the villager is not at home and is synced as a villager in the dungeon with `health`. Bosses: health scaled every tick by the players in the zone; `setAssist` (any member, saved) halves boss damage and makes boss wind-ups 1.5 times as long; a yawn leaves an opening from its wind-up until 1 s after it lands, and the item it is weak to thrown in (`throwInto`, the Seed Sling's hook for row 7) leaves it dizzy for its `dizzySec` taking `dizzyDamageMul` times damage; a dizzy creature does nothing; a roll goes `count` legs, bouncing off walls, hitting each foe once, then `thenDizzySec` dizzy; a summon or a yawn starts at any distance. New messages: `companionInvite`, `setAssist`, `companion`, `dizzy`, `assist`; `fired` names a companion, a hit can land on one, the welcome has `assist`, creatures have a `dizzy` action. Tests 161 and 201. Protocol 29.
- **PR 7a (dungeon rooms).** Row 7 splits in two (D-113): 7a holds the island and its rooms, 7b the puzzles, the Seed Sling, Old Prickle, the Great Puffbun, the keystone, docking and the Sprout capstone (tests 164, 206, 208). `openDungeon` builds a dungeon's zone from its map (floors 60 columns apart, ground at layer 8, walls two high, chasms open, every legend piece placed, links pointing at their pair, the gangplank at the home end it is given) and leaves it frozen. `DungeonState` on the zone holds the rooms cleared and puzzles solved, small keys by floor, the Keeper's key, shortcuts opened, mural fragments found, and each player's last rest and room entry; it is saved with the zone. A room brings out its spawns when a player stands in it, unless it is clear or its creatures are already out; when its last creature is soothed it is clear for good (`roomCleared`) and its `clear` doors open. The interact verb `activate` opens a `key` door with a key of its floor, a `keeper` door with the Keeper's key, a chest (its items and loot to the opener, a small key or the Keeper's key to the group: `chestOpened`, counted as `looted`), touches a rest bench (`rested`) and a mural stone (`mural`); anything else shut refuses with `shut`. A down player wakes at their last rest in the zone, a fall puts them where they came into the room, unhurt. A shortcut's far end opens on first use once its room is clear and its puzzle solved (`shortcutOpened`), then for everyone; its near end refuses with `shut` until then and never leads back. Messages: `dungeon` (the group's progress, on arrival and on change) and `dungeonEvent` (the moments), a tile entity's `fixture.look`, the reason `shut`. The server's save rows now keep fields they do not name, which also fixes links, `pausedAt`, drawers, helpers, the Foundry, cooking and planters being dropped on load. Tests 159, 160, 205 and 207. Protocol 30.
- **PR 7b (puzzles and the Seed Sling).** Row 7 splits again (D-114): 7b holds the puzzles and the Sling, and a row 7c holds Old Prickle and his bramble walls, the Great Puffbun's phases and her yawn taking a sling seed (test 208), the keystone and fragment 5, the soothed Keeper staying, the trial totem, the heart lift waiting for the Keeper, docking and the Sprout capstone quests (test 164). A room's puzzle is checked when one of its pieces changes and each tick while someone is in it, and is solved for good (`puzzleSolved`, `DungeonView.solved`) when every plate is pressed, bell rung, socket grown, all vents but one plugged and every cracked wall gone; its `puzzle` doors and gates then open and its `afterPuzzle` chests unlock. A plate is pressed by a player's or a companion's foot, held `holdSec` after the foot leaves where the room says so, or for good by `activate` while holding a full block (the block is spent, `fixture.block`). A room's `gives` go once to the first player in (`DungeonState.given`). The Seed Sling (`use.kind` `sling`, range 7) shoots along the player's last move in quarter-tile steps; walls and standing things stop it, gaps do not. It rings bells, grows `block.leaf_pad` from a socket over the gap beyond it, pops pods, toggles vents, opens `item` gates and is offered to a creature in its way (`throwInto`); at home it knocks ripe fruit from leaves over its path and plants the first seed in the bag on empty farmland. Every shot is sent to the zone as `slung`. The one vent left open in a room carries a player standing on it to the ground across its gap (`carried`). Test 206 and the puzzle half of 160. Protocol 31.
- **PR 7c (Keepers, the trial and docking).** Old Prickle's bramble walls are `creature.bramble` (brittle, 3 health, rooted, no attacks) standing in a door; soothed, the wall is cut for `balance.dungeon.brambleRegrowSec` (8 s) and grows back once nobody stands in it. Soothing a boss records it in `DungeonState.soothed` (sent in `DungeonView.soothed`) and thanks everyone in the zone with its `gives` (`dungeonEvent` `gave`), once per character (`thanked`), and anyone who enters its room later. The Great Puffbun also gives mural fragment 5, stays soothed for good, opens the heart lift (a shortcut in a room with a `keeper` door is `shut` until then) and starts the daily restock of rooms with ordinary spawns (`restockDay`). Her yawn takes a sling seed and leaves her dizzy (test 208). The Thicket Trial's totem (`puzzle.kind` `trial`, `waves` on the room) lights on `activate` and runs three waves (`trialWave`); after the last its chests open; leaving puts it out. Docking runs in `morning()`: once `docksAfter` is done, the island's zone is added (`draft.addZone`), a pier of `dock.pier` is laid at home from `dock.at` toward the spawn, filling only empty cells, with gangplanks linking both ways (`docked`, broadcast to everyone, test 164). The Sprout capstone is a chain of five quests (island drifts, into the burrow, the Seed Sling, the Great Puffbun, ready to bloom) with the counter kinds `entered` and `soothed`, checked by the reachability walk. Dev kit `burrow` finishes the island quest and runs to dawn. Protocol 32.
- **PR 8a (zone travel and the dungeon world).** Row 8 splits (D-116): 8a is zone travel and the dungeon world, 8b is combat on screen (telegraphs, hits, hearts, weapon slots, the dodge, the boss bar, companions, Assist; test 194). On a `zone` message the scene fades out and starts again on the new zone. The mirror keeps the `dungeon` view of the zone it is in (cleared when it changes) and passes on `dungeonEvent`, `docked` and `slung`. The aim sends `travel` on a link and `activate` on a dungeon piece by its fixture role, with a prompt only where a hand does something. The HUD names the place we come into (`placeAt`: home, or the floor under our feet from x), and dungeon news is a toast (`dungeonNote`). A sling's seed flies to where it stopped and puffs there, and a vent's gust puffs where it sets a player down. No protocol change.
- **PR 8b (combat on screen).** Row 8 splits again (D-117): 8b draws the fight, 8c is weapon slots, the companion ask at the gangplank, the Assist switch, keys and the map. The snapshot carries the zone's creatures (`ZoneSyncState.creatures`) and the mirror passes on every fight message as one `fight` change. `CreatureLayer` draws each creature at its track with an engine pose from its action (`creaturePose`), a shadow and a bar once hurt, a ring for each `telegraph` that fills toward `landsAtTick`, a rising number for each `hit` (`hitText`, `hitColor`) and a puff and glint on `soothed`. A soothed boss stands calm at its spawn (`calmSpots`). The roll is the `dodge` action (Space, B, and a touch Roll in a dungeon), taken on the next input step the way the player moves or faces; prediction keeps sending while a roll or its cooldown runs and keeps both through a correction. The HUD shows the boss's name and bar (`world:boss`). Protocol 33 (the `dodge` binding).
- **PR 8c (weapons, friends along, Assist, keys and the map).** The bag has a Fight tab (D-118): weapon and accessory slots with `equip`, friends at 4 hearts with `companionInvite`, and the Assist switch with `setAssist`. The mirror keeps `companion` and `assist` and the store follows them, with a toast when Assist changes or a companion is worn out. The store keeps the dungeon view, the floor underfoot (`world:floor` from the scene), when each of our weapons last fired (`weaponReady`, from `fired`) and our own down time (`down`, from `down` and `revived`, counting `combat.downSec`). The HUD shows the floor's keys, the Keeper's key, a Map button, a cooldown bar per equipped weapon and the down countdown; the scene rings everyone who is down. The map (`floorMap`) draws the floor's rooms from `layoutOf`, every room with the dungeon's map item (`dungeonMapItems`), else the cleared, solved and current ones. Checked on a local server: the twig blade equipped from the Fight tab soothed a puffbun by itself. No protocol change. Row 8 is done.
- **PR 9 (Town content).** Stage C begins with content only (D-119). New families: 44 milestones (20 daily, 24 lifetime), 6 licenses, 5 community projects and 12 villager services, each validated (a daily milestone is a count, a license costs at most a week of Merit, a project's piece is one of its structure's pieces, one service per villager and kind). Structures gain `pieces` and `rotates`; house kits (cottage, extra room, porch) are items with `use: kit`, sold by Linden for planks, glass, a door and Pels. Projects are the Town Hearth (with a communal oven), the Bakery (a bread basket), the Clock Tower, the Bathhouse (a warm bath that gives Refreshed, 2,000 mb of water) and the Fishing Pier. New tile entities: notice board, locker, communal oven, bread basket, town clock, warm bath, pier post, all drawn in Dotquill, with a house kit icon, a license icon in six colors and a Merit icon. Tally the Treasurer arrives at 8 villagers (D-100) with the Ledger, a staff that orbits coins, and sells a locker. The Almanac gains a Town chapter and two Neighbors quests (first Merit, first license). New counters for milestones (placed, broken, shipped, talked, gifted, donated, orders, kits). Reachability follows kits and projects (`unreachableProjects`). The rules for all of it are row 10.
- **PR 10a (Merit, licenses, kits and the locker).** Row 10 is three PRs (D-120). The character gains `merit`, `meritEarned`, `milestones` (`day`, `ids`, `base`, `done`), `lifetime`, `licenses` and an 18 slot `locker`, all saved (a character from before gets the empty values). `settleMerit` runs before the Almanac at the end of every step that changed a count: it draws a character's three daily milestones on a new day, marks each done when the world's counter has gone up by its amount since the draw, and checks the lifetime ones for that character with `holdsFor` (the Almanac's measure, as a story step counts). The rules now count `placed`, `broken`, `shipped`, `talked` (a first talk of the day) and `gifted`, and a request filled gives 5 Merit. `licenseBuy` (protocol 34) and `kitPlace` are new messages; the welcome gains `merit` and `locker`, and the host sends `merit` (with the milestones just reached) and `locker` to their character alone. Structures go up through `raiseStructure`, which turns a structure a quarter at a time and fills only empty cells (projects reuse it in 10b). New refusals: `no_merit`, `licensed`, `no_home`. Acceptance 166, 167 and 171 are in `packages/sim/src/game/town.test.ts`, the messages in `packages/host/src/town.test.ts`.
- **PR 10b (community projects and orders).** The world gains `projects` (by id: origin, turn, multiplier, what was given, full, done), `orders` and `nextOrder`, saved as optional fields (D-121). `projectPlace` (protocol 35) places a scaffold, `te.project_site`, on the cell of the project's function piece; `interact donate` gives to it and `interact fill_order` gives to the oldest order that still wants the held item, at a notice board. The morning (after the helpers) opens full projects through `raiseStructure` and sets their flags, then closes orders that ran out and posts a new one. The welcome gains `projects` and `orders`, and both go to everyone as they change (`projects` names a project that just opened). The wallet's reason gains `order`, and `unpaid` can now hold Merit. New refusal: `project_blocked`. The rules count `donated` and `orders`. Acceptance 168, 169, 170 and 173 are in `packages/sim/src/game/projects.test.ts`, the messages in `packages/host/src/town.test.ts`.
- **PR 10c (services, Tally and tempering).** Row 10 is four PRs now (D-122): jobs are 10d. `service` (protocol 36) names a service and what it works on (a bag or weapon slot, a cell, an item, a plot, a project, a turn). `useService` in `packages/sim/src/game/services.ts` checks the villager, reach, hearts, the day's uses (`daily` key `service:<id>:<profile>`) and the Pels, runs the kind's rule, then charges with the wallet reason `service`; seeds, a dish or a fish it names go back to its character as a `service` message. Bram's plot goes through `plotRaiseWith`, Linden's move through `moveProject`. Tempering reads `balance.temper.ingots`; a weapon with no instance data counts as 0 stars, temper 0. Villagers gain `purse` (saved only when not empty): `fillPurses` runs in `advanceClock` on each hour and in a calendar catch-up for the hours it passes, and a talk to Tally pays (reason `thanks`). Coral's bonus is paid from the catch in `fishing.ts`. Acceptance 200 and 203 are in `packages/sim/src/game/services.test.ts`, the message in `packages/host/src/town.test.ts`.
- **PR 10d (villager jobs).** `jobAssign` (protocol 37) gives a villager `job` (`kind`, `site`, `chest`, `waiting`), saved with the villager (D-123). `packages/sim/src/game/jobs.ts` schedules a `job` event (key `job:<villager>`, a live event, with a new `villager` field on scheduled events); `jobEvent` reads the work block from the schedule at the job's own hour (the draft's `catchUpFrom` gives the start of a catch-up), does a step when the villager is within `nearSite` of the site (any distance during a catch-up), and schedules the next. Crops are taken with `harvestCropInto`, machines read `machineTakes`, fish come from `drawFishWith` with no luck. The `work` spot of a villager with a job is beside the site. The welcome gains `jobs` and the host sends `jobs` to everyone when one changes. Acceptance 172 and 174 are in `packages/sim/src/game/jobs.test.ts`, the messages in `packages/host/src/town.test.ts`. Row 10 is done.
- **PR 11a (notice board, Merit and the locker on screen).** Row 11 splits in two (D-124). 11a reads the `merit`, `locker`, `projects`, `orders`, `jobs` and `service` messages and their welcome fields into the client mirror and the `play` store. Aiming at a notice board opens it (a new use action, `board`) on four tabs: the day's requests, the orders with a Give button for a held stack that matches (`interact fill_order` at the board), the projects with what each still asks (`projectNeed`, now exported from `sim`), and Merit. Merit is also a tab of the bag: the three of today, the lifetime list and the licenses with a Buy button (`licenseBuy`). A project site takes the held stack (`interact donate`), and a locker block opens the character's own slots in the chest screen; the mirror shows the `locker` slots for any locker block. Found while playing it: the tick closed anything open that held no container of its own, so a locker shut the moment it opened; a locker now stays open (`tick.ts`). The dev tools gain a "Hearth: the town" preset. 11b adds placing kits and project sites with a ghost, the job board, the services in the dialogue and Tally.
- **PR 11b (placing kits and sites, and the job board).** Row 11 splits again (D-125): the services in the dialogue and Tally's screen move to 11c. A house kit in hand, or a project chosen with "Choose its spot" on the board's Projects tab, shows its footprint on the ground aimed at, tinted green where it fills and red where something stands; build mode's turn (R, RB) turns it. Using it sends `kitPlace` or `projectPlace` (a new use action, `structure`), and a HUD line with "Not now" stays while a site is being placed. The board gains a Jobs tab: each villager we know with their job and whether it waits on its chest, and a button per job kind. Choosing one closes the board, and the next two uses in the world pick the site (farmland, a machine that runs by itself, water or open sky) and the chest, at any distance (a new use action, `jobPick`); then `jobAssign` goes out. "Day off" sends it with `kind` null. Tally's share shows as a line when it is paid. Found while playing it: a kit could put a wall into the player standing in its footprint; `raiseStructure` now skips any cell a player stands in, for kits and openings alike.
- **PR 11c (services in the dialogue, and Tally).** A villager with services has a Services button in the dialogue. The screen lists each with its hearts, its Pels and its uses a day, locked below the hearts it asks. Ask-only services (Hazel, Coral, Tally) are one button. Fern's soil reading and Pip's fetch close the screen and pick a cell in the world, at any distance; Fern's seed swap picks a bag stack of three and a seed in season; Wren lists the resource saplings and the host refuses one the island never grew; Odette lists weapons below level 5 with the next level's ingots, and tools and weapons below three stars; Bram opens the plot screen, paid in Pels; Linden lists the sites not yet opened and moves one with the placing ghost. Seeds, a dish or a fish come back as a line. Pip looks first and the player picks what to bring (D-126, protocol 38). Dyes wait for the wardrobe. The temper text now says weapons only (D-122).
- **PR 12 (Hospitality content).** The fridge (a kitchen piece of 18 dish slots), the dining table (two dishes a piece), and the cafe counter, table, chair (a seat) and bell, drawn in Dotquill. Eggs, milk and butter join as ingredients with two new food groups, protein and dairy, and the eight recipes of 5.8 bring the cookbook to 34; their dishes are ramp swaps of the dish shapes. Hazel sells eggs and dairy from the second Blooming until the ranch (D-127), and the cafe pieces are made only from then. The Hospitality chapter of the Hearth tab has its six quests (a feast, 20 dishes in a journal, 25 discovered, a fridge, a feast with three neighbors, a three-star favorite); their counters (`feasts`, `feast_guests`, `journal`, `favorite_dish`) are counted by the rules of row 13. The Town chapter's last quest gives the dining table set.
- **PR 13a (seats and feasts).** Row 13 splits in two (D-128): 13a is seats and feasts, 13b the cafe. `sit` (protocol 39, with the `sit` player action and the refusal `seat_taken`) holds a character on a seat until they move; the seat's own modifier comes with it, and the cozy bench heals while sitting. Nothing at a feast is eaten: its buff comes once a day per character, and the friendship of a villager seated there once a day per pair. Villagers walk to a feast's free seats from 17:00 to 21:00 and stand beside them. The fridge is part of the kitchen it touches (177); the cafe reads it in 13b. The client draws a sitter on the seat and says when a feast was had.
- **PR 13b (the cafe).** The cafe of 5.7 (D-129): a bell in a closed room with a counter, two tables with seats and a cooking station. Protocol 40 adds `ring` and `serve`, the refusals `cafe_incomplete` and `wrong_dish`, the bell's public state (open, and each guest's table and order), and the `cafeOpened` and `served` events. The menu is what the room's kitchens hold. Guests are the island's villagers; visiting guests from rating 3 come with the caravans of row 20. The client draws each order over its table and has Ring and Serve prompts. The counters `served` and `cafe_rating` are ready for Basil's story and the Life tab.
- **PR 14a (Home content).** The furniture of 5.10 (D-130): four sets of twelve, four paths, three fences and a gate, two lamps, a sign, a mirror and a game table, each with its comfort and recipe, all drawn in Dotquill. Six dyes from the six v0.3 flowers, made at the workbench, and a look per dye for the nine dye-able pieces (acceptance 185). Nothing places differently yet: comfort, signs, the wardrobe and dyeing are rules of row 15.
- **PR 14b (Ranch content).** The animals and pets of 5.9 (D-131): the Clucker, the Woolie and the Moo-ffin in baskets (Fern sells them after the second Blooming until the rancher comes), the pup, the kitten and the firefly in a pet basket from the Neighbors heart scene quest, hay, wool, the churn (butter from milk), the drying rack (hay from wheat in a game day), the trough and the feeder, each with its sprites, an asleep one for every animal and pet. Barns, feeding, petting, products and pets following are the rules of row 15.
- **PR 15a (Home rules).** Comfort counts each piece, distinct pieces and sets of four, capped at 20, and happiness reads it (acceptance 182). A sign is written by a member in reach, two lines of 24, filtered while the filter is on; only the owner blanks one or turns the filter, refused `not_owner` (183). The filter also covers chat. The wardrobe changes only at a mirror in reach (184) and the look (skin, eyes, hair, outfit, a dye) is kept and synced. A dye in hand goes onto a dye-able piece with `dye`. The v0.3 crafts are placeable and keep their stars (D-132). Protocol 41: `signWrite`, `signClear`, `setFilter`, `wardrobe`, the `filter` and `appearance` messages, the welcome's `filter` and `owner`. The screens for them come with row 16.
- **PR 15b (animals and barns).** A basket set down in a barn moves its animal in, 8 a barn (acceptance 180). At 6:00 an animal fed the day before has its product, stars follow affection, and petting once a day raises it (179). Feeding comes from the feeder with a drink from the trough, or from the hand with `feed`. Animals wander their barn, sleep from 20:00 and on clear days go out to a fenced pen touching the door (D-133). The animals job tends a barn from its feeder. Animals are synced in each zone's state (`animals`). Protocol 42: the `pet` verb, `no_barn`, `barn_full`. Pets are row 15c.
- **PR 15c (pets).** The pet basket gives a pup, a kitten or a firefly, once a character (call 24). A pet follows within 3 tiles, hops with its character and appears beside them after a jump; it leaves with them and stays out of dungeons, the firefly excepted (acceptance 181). The pup's 9 slots open like a chest and are saved with the character; the kitten brings a small find each morning. Pets are named, filtered like signs (D-134). Protocol 43: `petAdopt`, `petName`, `petOpen`, the `pet` message, the `petFound` event and the pet fields of each player. The screens for stage E are row 16.
- **PR 16a (home screens).** A sign opens to be read and written, two lines of 24, and the owner can blank it. The mirror changes skin (5), eyes (3), hair, outfit and a dye, previewed before it is worn (acceptance 184 on screen). A dye in hand dyes a piece, and a dyed piece is drawn in its look. The word filter is in the world's menu (D-135). Posy's dye service dyes an outfit or a piece. Fixed: the owner flag, the filter, the pet and the fight settings were only read from a welcome that came after the store attached.
- **PR 16b (photo mode).** P or the world's menu hides the HUD and lets the camera pan while the player stands. Four filters (none, warm, cool, sepia) map each pixel onto the palette and four frames go around the picture; the photo is shown before it is saved as a PNG (call 28, D-136). Escape or Start ends it.
- **PR 16c (animals and pets on screen).** Barn animals and pets are drawn by one layer with engine motion: a hop, a sleeping look, and the waiting product over an animal. The aim pets or feeds an animal before the floor under it, and a basket is set down on the floor aimed at, the barn checked by the host. The pet basket opens a choice of pet, then a name; the bag shows the pet, and the pup's bag opens in the chest screen. A firefly lights the way (D-137).
- **PR 21b (the solo run to the Hearth capstone and the balance pass).** `solo-hearth.test.ts` plays on from iron and 15 dishes: eight cottages and the villagers who come to them, everyone met, a notice board, three projects at solo amounts, 25 dishes and a feast, the twig blade, the Rootcellar docked at dawn and cleared room by room by `testing/delver.ts` with its dodge rule, home by the gangplank, and the second petal (D-146). On seed 5 the v0.4 part takes 6 game days after the v0.3 part's 24; the delve sees all 36 rooms, rolls 82 times and never needs more than the soups it carries. The run found that the villager cap was a Bloom behind, that a first talk did not count `met:<villager>` for the Town Hearth, and that the Lantern could not open the Rootcellar's root gates; all three are fixed. The balance pass changes only the cap: the other numbers of this spec held in the run (no fight ran long, no puzzle needed a second try, the solo project amounts were met from one bag), so they stay starting values for the playtest. The content walker is stricter about `clear` doors, and the Pantry rest's door into the thief's den has no lock now.
- **PR 21a (the performance checks of section 14).** `pnpm load` docks the Hollow Burrow on the load island (`openDungeon`); bots take the jobs wander, ship, cook, fish and then fight, so eight bots are four at home and four in the Burrow's four busiest fight rooms with the twig blade, rolling from wind-ups. The fighters keep 24 creatures awake with the host's dev `creature` message. The counting transport charges each synced record (players, drops, villagers, creatures, animals) to its zone's clients and reports the busiest client, and measures after the tick. `tools/load/src/v04.ts` times the other four lines of section 14: a field job on 40 crops, a cafe with 8 guests, Sprout Day's hunt with 8 players and 12 villagers, building the Burrow (33 rooms, against the 10 room budget) and the draughts villager over a whole game. Runs repeat with one seed and each tick is taken at its fastest; the first second is not budgeted (D-145). `setBlocks` keeps the last chunk at hand and scans only chunks where air was written, which took the Burrow from about 6 ms to 2.
- **PR 20 (the festival, the rating, the caravan and draughts on screen).** The play store follows the festival, the rating and the caravan; a `FestivalBar` under the clock shows the next game or the hunt's pods and seconds, and a game judged toasts our place. `IslandScreen` lists the six parts from the world menu. The caravan dock aims as `station.caravan` and its list is today's stock from `caravan.trades`. A game table aims as `draughts` and `DraughtsScreen` sits, plays (tap a piece, then where it ends, `targetsFrom`) and gets up. `skyBands` lays a band per Blooming from the second. Protocol 48 syncs a player's `statuses`, and `paceOf` gives prediction the speed and the roll's cooldown from modifiers, season, weather, accessories and statuses. The test rig now parses every message it sends, which found a dev label too long for the welcome (fixed in 19b). Acceptance 197 is the seed hunt on this screen (D-144).
- **PR 19b (the Hearth capstone and the second Blooming).** A Bloom may name the bounds `home` grows to; the second Blooming makes home 72 by 72, and `growHome` rekeys plots and offers so they keep their ground. The grid of plots is read from the bounds (`plotGridSize`, `balance.plots.margin`), and the plot cap is 14 after the second Blooming. Protocol 47 adds `zoneGrew`; the mirror moves its plots and the picker draws 5 by 5. The Rootcellar docks east of the island by the Burrow's rule. Dev presets `rootcellar` and `hearthBloom`. Tests 191 and 192 (D-143).
- **PR 19a (the Rootcellar's rules).** `sim/game/lantern.ts`: the Ember Lantern's flame lights braziers, wakes glowing moss and burns brambles, then checks the room's puzzle. `sim/game/light.ts`: a character's light and who can see a creature in a dark room; weapons and companions only reach creatures someone sees. Moss armor and trampling for Old Mossback, the vine root and its seed, the Root band, Ember pin and Dew pendant, and the `dodged` counter. Braziers and moss are pieces only of their own puzzle kinds. The vine room's root moved beside its south door, which used to open onto the chasm. Protocol 46: `slung` says which tool (D-142).
- **PR 18b (Petal Draughts).** `sim/game/draughts.ts`: the board, legal moves with forced and chained captures, blooming, the ten-move draw and a loss with no move; a villager who searches two moves ahead (well under 5 ms) and answers at once. The game is the table's `draughts` state, sent in its view and stripped from saves. Protocol 45 adds the `draughts` message (sit, move, leave) and the table view (D-141).
- **PR 18a (festivals, the rating and the caravan).** `sim/game/festivals.ts`: the festival is made at 6:00 on its day and moved on with each hour of play (whoever is there joins, each game at its hour, friendship at the end), the seed hunt lays 30 pods on open ground and judges the finders when its 180 seconds end, the grange judges each player's display box (new `owner` on the box) and the cook-off the best dish in each bag, against villager scores that scale with players online. A day passed in a catch-up plays nothing (acceptance 188). Villagers go to the plaza and jobs rest during a festival. The rating is worked out at 6:00 and opens the caravan's tiers through the `islandRating` condition; the caravan docks at 6:00 and trades at its dock in its hours. Protocol 44 adds `festival`, `festivalResult`, `rating` and `caravan`, the three in the welcome, and the wallet reason `festival` (D-140).
- **PR 17b (the Bloom 2 neighbors, festivals and the caravan).** Basil, Thatch, Mabel and Thimble with their likes, days, requests, scenes, signature weapons (serving tray, shepherd's crook, keg mallet, pin cushion), shops and three-step stories. `defs/festivals.ts` holds Sprout Day and the Harvest Fair (new list `festivals`), the sky caravan (new list `caravans`, station `station.caravan`), the prizes (festival ribbon, harvest trophy), the hunt pod, the flower crown and the glow bead, the caravan dock and the display box, the stalls (trades with the new `festival` condition) and the caravan's eleven trades in four rating tiers. The caravan dock is now the reward of "Old Mossback" in the Adventure chapter. The Life tab has 12 quests in five chapters (cafe, ranch, tavern, wardrobe, fair). The sim checks the `festival` condition and counts pats, looks and dyes; the counters of draughts, festivals and the seed hunt get their rules in row 18 (D-139). The pet treat of 5.4 is left out until something uses it.
- **PR 17a (the Rootcellar and the Hearth capstone).** Mosswood and its 36 rooms in `defs/mosswood.ts`: the creatures, the Ember Lantern (a new item use, `lantern`, range 5), the accessories and weapons of 5.11, the mural and the zone `zone.mosswood`. The schema gains the Rootcellar's stats (`dodgeCooldown`, `regen`, `light`, `resist.singed`), a creature's `armor` and `light`, a slam that `tramples`, dark rooms and the `moss` puzzle; their rules are row 19. The Hearth capstone, the Adventure chapter and `bloom.hearth` are content now, so the second Blooming is reachable once row 19 builds its rules. Three things differ from 5.12: the tool heads are bronze (iron heads do not exist yet), the rare satchel holds copper, fuel and seeds (iron and bronze come only from the Foundry), and the cozy bench recipe is a license already (D-120). The caravan dock reward of the Adventure chapter comes with the caravan in 17b (D-138).
- **PR 4c (the Hollow Burrow).** The Meadow Shelf's seven creatures, Old Prickle and the Great Puffbun with the numbers of 5.11 and 5.12, their six drops (priced in `balance.economy.prices.items`), the Seed Sling (a new item use, `sling`, range 7, no damage), the Burrow Map, the Puff Nose, the Sprout Keystone Seed and the trophy, the three accessories (a new item field, `accessory`, a list of stat effects held while worn), the Gale Cutter, Leaf Boomerang and Sprout Staff, the map of the surface and its 27 rooms in `defs/meadowShelf.ts`, the mural and the zone `zone.meadow_shelf` (kind `dungeon`). The map walks clean from the dock (two tests pin the order: the sling before every place only it reaches, the Acorn Key before the Keeper). Four things differ from the plan: (1) the gangplank is a link with one end, the one that meets home, and the walker asks for exactly one, in the dock room; (2) the Combat skill (`skill.combat`, +1 percent attack power a level) is added now, since creatures name the skill their XP goes to; (3) the zone lays its four floors side by side, 240 by 48 columns, so the protocol's cell limits (the widest zone) grow with it, while the sim still refuses a cell outside the zone it is in (D-109); (4) the Sprout quests that lead to the dock and the weapon recipes before the first Blooming wait for row 7, where docking is built, so `docksAfter` names `ready_to_bloom` for now. The surface has a puffbun meadow of 2 by 2 screens and the Hollow Heart is 2 by 2 with four root pillars; every rest room has a bench, a campfire and a lantern.
- **PR 4b (dungeon map format).** Row 4b splits again, as the dungeon pass expected. 4b holds what every capstone dungeon is built from and what checks it: the content kinds `creature`, `room`, `dungeon` and `mural` (`schema.ts`), the map walker (`dungeonMap.ts`), its checks in `content:validate` and in reachability, the Meadow Shelf's blocks (turf, standing stones and the walls and floors of the three floors, none of which break) and the nineteen fixtures with their looks: doors, the Keeper's door, the root gate, plates, bellflowers, seed sockets, wind vents, puff pods, bramble walls, the trial totem, the old chest, the rest bench, the burrow board, the mural stone and the five links (stairs, a long drop, the root chute, the root lift, the gangplank). A room is drawn as rows of characters: `.` ground, `#` the floor's wall, `_` a chasm, and a legend for the rest. The surface is a floor too, made of rooms with `open` sides, so one walker reads the whole island. Doors match across a boundary with the same lock (key, keeper, clear, puzzle or item), links pair by name, and a shortcut is never needed to finish. The walker starts at the dock, opens what it can, spends small keys one floor at a time and fails the content check if a key could be wasted, the way is stuck or a room cannot be reached (test 205, D-108). A mural fragment is a stone the player touches, not an item: fragments 1 to 4 sit in rooms and the Keeper gives the fifth. A dungeon docks once its `docksAfter` quests are done, so what its chests hold counts as reachable from then; what its creatures drop counts only once a weapon can be held. A cracked wall takes any pickaxe (minTier 0: a better tool is faster, never required, 5.1). 4c brings the creatures of the Meadow Shelf, Old Prickle and the Great Puffbun, the Seed Sling and the dungeon's other items, the Hollow Burrow's map and its mural, and the Sprout quests that lead there.
- **The dungeon pass (2026-12-06).** Before PR 4b the owner asked for dungeons and islands that are big, complex, well themed and meaningful. Calls 45 to 49 and the new 5.12 replace the 14-room seeded room sets with hand-made maps of an island and three floors, add the dungeon item, the Keepers and the murals (D-106, D-107), and add tests 205 to 208. Row 4b will likely split again: creatures, items and sprites, then the maps.
- **PR 4a (Adventure content, weapons).** Row 4 splits in two. 4a holds what a player can have now: the four weapon classes, the fifteen attack patterns, the combat numbers in `balance.combat`, `balance.weaponClass`, `balance.temper` and `balance.companion`, seven statuses with their HUD marks, six weapons (twig blade, thistle knives, reed bow and bloom staff at the Tool Bench after the first Blooming, the seedshot in Pip's shop at 1 heart and the brambleguard in Odette's at 6) and the nine signature weapons of the villagers who live on the island now. Weapons are a content list of their own, `weapon.*`, and an item points at one; a signature weapon has no item, since nobody but its villager holds it (D-105). Every item must be reachable, so a weapon joins with what gives it: the Gale Cutter, Leaf Boomerang, Sprout Staff and the accessories come in 4b with the Meadow Shelf loot and creature drops, the Poison Flask, Little Almanac and Dew Longbow in stage F, Tally's Ledger with Tally in stage C. 4b holds the creatures, behaviors, the two dungeon templates, the Meadow Shelf room set, the Adventure chapter and test 165. Test 204 is checked for weapons here; its services part waits for stage C.

## 16. Definition of done

All acceptance tests pass in CI. The solo check (the scripted run to the Hearth capstone) and a playtest succeed on the live site and on the Android test build, solo and with four players on a festival day. No new Sentry errors during the playtest. `CHANGELOG.md` and the decisions log are updated. The v0.5 hardening pass is opened.

## 17. Open after this spec

- Names, personalities, likes and every line of the fourteen villagers (the owner rewrites the drafts).
- Names of the bosses, creatures, dungeons and islands, all marked "to confirm" in chapter 09.
- Every number in 5.15, after the first playtest of each stage.
- Which villagers offer services (open question 5) now that weapons have modifiers.
- When local diffusion is set up for portraits and later bosses (call 11).

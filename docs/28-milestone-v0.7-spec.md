# 28. Milestone v0.7 "First Magic": Build-Ready Spec

Prerequisite: v0.6 "Spark and Signals" is merged (`27-milestone-v0.6-spec.md`). This spec follows the same layout and only describes what v0.7 adds or changes. Anything not mentioned works as in v0.6.

Status: **hardened draft, waiting for owner approval.** Nothing in here is built until this document is merged. Section 1 lists the calls the owner should look at first. The ones marked **owner** were answered by the owner in the hardening pass (2026-12-09).

All numbers are starting values. They live in `packages/content/src/balance.ts` (rules) or in content definitions (per item, flower, brew, aspect, enchant, calling, villager, island, creature), never inline. Villager names, personalities, likes and lines are drafts for the owner to rewrite, as in v0.4 to v0.6.

## Goal

First Magic opens Canopy's magic side. The island's flowers learn to work: a Dayblossom drinks the sun and a Nightshade Lily the dark, spreaders fling glowing bursts of **Nectar** across the garden to pools, and Nectar feeds flowers that till, water, grow and harvest by themselves. A cauldron bubbles over a campfire, and a brew that goes wrong says which reagent was right. A lens shows the **aspects** hidden in every leaf and stone; a desk of hexes turns them into research; and on a circle of pedestals, items and aspects come together in an **infusion**, wobbling a little and never failing. A lectern ringed with shelves enchants tools, weapons and the new **armor**. The **Calling Stones** wake, and each player picks one of eight callings, with its own tool, perks, weapons and a capstone once a day, switched freely.

A garden of the Tender's drifts in the Home Skies: **Wisteria Reach**, where the Tender studied the magic of growing things. A library garden of greenhouses and star-glass domes sits around the dock, a fairy wood of glowing flowers rings it, and a crystal spire rises at the far end. Under the spire, the Tender's study runs three floors deep: the **Archive of Petals**, the **Distillery** where a bookbinder dozes in a bell jar, and **the Knot**, where escaped aspects tangled into **the Unraveled**.

**Done when (roadmap):** a flower-powered farm runs without Torque or Spark, a player has completed an infusion, and a solo player has switched between three callings. Target length of what v0.7 adds: **40 hours or more alone** (owner), less with friends, about a fifth of it on Wisteria Reach.

The owner chose (2026-12-09): all eight callings in v0.7, calling XP to the active calling with a catch-up for the rest, each calling's capstone once a day while it is active, two weapons per calling; passive flowers that crowd instead of withering, Nectar carried by aimed spreaders, a cauldron of ordered slots with hints, aspects learned by scanning and a link puzzle; an enchanting lectern whose shelves shape the roll, loot rarity as flavor rather than power, armor in three slots now, no Whimsy; a magic island with a dungeon, its three looks as three rings of one island; a milestone of 40 hours or more.

## 1. Calls made in this pass

| # | Question | Answer in this spec | |
|---|---|---|---|
| 1 | Which callings | **All eight now** (Engineer, Florist, Arcanist, Heartwright, Rancher, Chef, Wayfarer, Mason). The three whose home systems come later (Heartwright on Heartcraft in v0.9, Rancher on bees in v0.8, Arcanist on spells in v0.9) work in v0.7 on what exists (Heartwright on rituals and friendship, Rancher on animals and pets, Arcanist on Aspectry and enchanting) and grow when their systems arrive | **owner**, D-231 |
| 2 | Calling XP | **Only the active calling earns, with a catch-up:** a calling below the character's highest calling rank earns twice as fast, so switching late never feels like lost time | **owner**, D-231 |
| 3 | Capstone limits | **Each calling's capstone once a day, only while that calling is active.** Switching is free, so a player who walks to the stones can use several in a day | **owner**, D-231 |
| 4 | Calling weapons (D-098) | **Two per calling, 16 in all**, opened at rank 3 and rank 7, made at a station of the calling's trade. Sidegrades with a flavor, never the top tier | **owner**, D-232 |
| 5 | Length | **40 hours or more alone**, in seven stages | **owner**, D-230 |
| 6 | Where the Unraveled is | **On a magic island with a dungeon**, as the Silent Foundry was for tech | **owner**, D-233 |
| 7 | The island's feel | **One island, three rings:** the Tender's library garden at the dock and the middle, a fairy wood around it, and a crystal spire at the far end, the dungeon under the spire | **owner**, D-233 |
| 8 | Passive flowers decaying (chapter 08) | **Crowding instead of decay.** A passive generating flower never withers; it shares its output with every flower of its kind within 2 tiles, so a field of them makes no more than a few spaced out. Supersedes chapter 08's "passive generators decay after a few days" | **owner**, D-234 |
| 9 | How Nectar travels | **Spreaders, aimed.** A spreader is bound to one target (a pool, another spreader or a flower that uses Nectar) with a wand, within 12 tiles in a clear line, and the client draws the bursts. Nectar is solved on change like Spark, never by burst | **owner**, D-234 |
| 10 | Brewing recipe discovery | **Ordered slots with hints:** a cauldron takes a base and up to 4 reagents in order, then stirs. A brew that matches nothing says, slot by slot, whether its reagent was right, right but in another slot, or in no brew of that base | **owner**, D-235 |
| 11 | Learning aspects | **Scan plus a link puzzle:** the Lens of Inquiry gives research points per aspect the first time a character scans a thing; the Research Desk spends them on a small hex puzzle per entry, the same puzzle every time for that entry and character | **owner**, D-236 |
| 12 | Enchanting | **Shelves shape a roll.** The lectern offers three enchants drawn from a seed of the character, the item and the shelves around it; more shelves allow higher levels, and essence shelves lean the roll toward their family. Reopening shows the same three, so there is nothing to farm | **owner**, D-238 |
| 13 | Loot rarity | **Flavor, not power.** A found weapon or accessory rolls common, fine, rare or wondrous; each step adds a **quirk** (a small utility or a look, never attack, cooldown, crit or defense) and gem sockets. Crafted gear keeps its stars instead (chapter 09) | **owner**, D-239 |
| 14 | Armor | **Three slots now** (hat, top, boots), with defense and the enchants of the lectern. Armor is never drawn on the character: the wardrobe is the look, so looks never fight stats (chapter 06's cosmetic layer) | **owner**, D-240 |
| 15 | Whimsy (chapter 08) | **Left out.** Heavy Aspectry use builds nothing on the character | **owner**, D-236 |
| 16 | Infusion and rituals | **Infusion is Aspectry's ritual on the shared ritual circle** (chapter 08, D-202): an altar and up to 8 pedestals. Every school's rituals use the same circle. A ritual never fails and never loses an item; what is missing is shown before it starts | D-237 |
| 17 | Instability | An infusion has an **instability** of 0 to 10, lowered by mirrored pedestals, candles and Arcana. During it, each second may bring a harmless **wobble** (bubbles, items swap pedestals, a wisp borrows a hat, a flower pops up on bare grass nearby, the infusion takes 2 s longer). Nothing is lost or broken | D-237 |
| 18 | Aspects on items | **12 aspects, six primal and six compound** (5.6). An item's aspects come from its tags and, failing that, from its recipe's inputs, so a new item needs no aspects written (rule 3). A def may override | D-236 |
| 19 | Aspects as a resource | **Phials are items**, one per aspect point, kept in jars (a container that holds one aspect). The Alembic breaks items into phials; infusions take phials from jars within 6 tiles of the altar. Ducts and funnels move phials like any item | D-236 |
| 20 | Where callings are chosen | **At any of the three Calling Stones** the third Blooming stood (D-198), which wake in v0.7. Chapter 05 said "at the Azalea"; the stones stand beside it | D-231 |
| 21 | What calling XP is | **The XP of the calling's skills while it is active** (Engineering for the Engineer, Cooking for the Chef, and so on, 5.1), and for the Mason blocks placed at home. No calling has a counting rule of its own (rule 4) | D-231 |
| 22 | Ranks and perks | Ranks 1 to 10. The signature tool at rank 1, a perk at ranks 2, 4 and 6, the first weapon at 3, the capstone at 8, the second weapon at 7, a title and a mantle (a wardrobe look) at 10. Perks count only while the calling is active | D-231 |
| 23 | The Arcana skill | **The twelfth skill.** XP from every magic action: a brew, a scan, an entry researched, a ritual, an enchant, a magic flower placed. Passive: instability -1 percent per level (`instability`, multiplied) | |
| 24 | New villagers | **Juniper** (Apothecary) and **Quill** (Scholar) from the roster, each arriving when the island uses what they teach, and **Wick**, a chandler and bookbinder rescued from the Distillery (D-152). 26 villagers with the 23 there are, under Canopy's cap of 28 | D-233 |
| 25 | When Wisteria Reach is found | An island in the **Home Skies** that **Quill opens** (D-225's `opens`): reachable once Quill lives on the island, wherever home has sailed (D-229) | D-233 |
| 26 | Its dungeon item | **The Phial Sling**, from the mini-boss **the Bookwyrm** at the bottom of the Archive of Petals. It is loaded with an aspect at a jar and shoots it: in a dungeon a loaded aspect never runs out, at home each shot spends a phial | |
| 27 | Its Keeper | **The Unraveled** (1,200 solo, scaling and Assist as D-112), a tangle of escaped aspects. Its three strands each show an aspect; a Phial Sling shot of that aspect, or of its two parents within 4 s, unravels a strand, and with all three unravelled it opens. Soothed, it becomes a calm knot of light that hums in its room, and gives its trophy, **the Loose Thread** (for the Thaum Core) and a mural fragment. Not a Keystone Keeper (as the Overseer, D-206) | |
| 28 | The Canopy tab in v0.7 | Two more of chapter 05's twelve chapters: **Florabinding and Brewing** (capstone: the Verdant Conclave) and **Aspectry and Golemcraft** (capstone in v0.7: the Thaum Core and the Unraveled; the golem quests join in v0.9 after it), plus short **Callings** and **Wisteria Reach** chapters | |
| 29 | The first bud | **Canopy's first bud opens in v0.7**, when four of its twelve chapters are done (Spark, Logistics and Signals, and the two magic chapters): a small Blooming at the Azalea, a radiant satchel for each member, the plot cap +4 and a bud on the Azalea's sprite | D-241 |
| 30 | Magic flowers are not crops | A magic flower is a **tile entity** made at the Petal Apothecary and placed like a machine, not planted. It never grows, rests or dies, and banked time runs it like any machine (D-057) | D-234 |
| 31 | Nectar units | Nectar per second. A pool holds a number of Nectar; flowers make and use it per second or per job | |
| 32 | Generating flowers | **Dayblossom** (2/s from 7:00 to 19:00 out of rain), **Nightshade Lily** (2/s from 19:00 to 7:00 out of rain), **Raindrinker** (3/s in rain), **Windchime Iris** (2/s times the day's wind), all four crowded; **Emberpetal** (8/s while a fuel burns in it), **Sweet Tooth** (eats a dish: 300 Nectar a star, a fifth for a dish among its last 10), **Thunderbell** (400 at each game hour of rain, twice in the Storm Belt), not crowded | |
| 33 | Functional flowers | **Tiller Tulip** (keeps farmland from drying and tills farmland that dried back to dirt, radius 3), **Watering Lotus** (waters like a sprinkler, radius 3), **Growth Hyacinth** (crops in radius 3 grow 25 percent faster), **Harvest Daisy** (harvests ripe crops in radius 3 into a chest beside it), **Magnet Marigold** (pulls drops in radius 5 into a chest beside it), **Feeding Fern** (feeds the animals of a barn it stands in at 6:00), **Lantern Lily** (a light of 5, counts as light in dark rooms, D-142), and the **Purifying Daisy** (turns a log or stone beside it into livingwood or livingstone, no Nectar) | |
| 34 | Mutated flowers | Petals carrying a mutation make a magic flower that keeps it: golden makes 50 percent more, moonlit lets a Dayblossom work at half by night, frozen lets a Raindrinker drink snow (any weather but clear), giant doubles a functional flower's radius. Other mutations are looks | |
| 35 | Brews | Potions (timed modifiers), splash tonics (an area of 3), elixirs (a permanent small bonus, each kind once per character, six kinds), transmutations (one material to another of the same tier, at a loss), and the **Eclipse Tonic** (every growing thing at home grows one growth day, once a week for the world). About 30 recipes | D-235 |
| 36 | The brew book | **The world's, not the character's.** A recipe anyone has brewed is known to all, and a hint is kept for the friend who tries next (pillar 1) | D-235 |
| 37 | A brew that matches nothing | Takes its ingredients and gives a **cloudy brew** (drinkable, heals one heart, sells for a little) and the hint. Never nothing | D-235 |
| 38 | Research entries | About 24 entries in the **Field Journal**, per character. A finished entry can be copied into a **Shared Note** (an item) that teaches it to whoever reads it, so a friend never has to solve a puzzle twice to share it | D-236 |
| 39 | Enchants | 18, levels 1 to 3, three on an item at most (chapter 06). Families by essence type. A full item refuses a fourth (`enchant_full`); **Wick lifts an enchant off onto a page** that the lectern puts on another item, so an enchant is never lost | D-238 |
| 40 | Gems | Six (ruby, sapphire, amethyst, emerald, topaz, opal), one grade in v0.7, each a small stat. Set from the bag for free, taken out at Odette's anvil for a few Pels and given back, never broken (chapter 09) | D-239 |
| 41 | Weapon slots | **No new slot** (D-071: after the fourth Blooming). 16 calling weapons, five from Wisteria Reach, three made with magic, and the signature weapons of Juniper, Quill and Wick | |
| 42 | Festivals | **None new in v0.7.** Lantern Night, Hollow Eve, Frostlight and Starfall wait for later milestones (section 17) | |
| 43 | What waits | Golemcraft and familiars (v0.9), Heartcraft, Stargazing and Spellweaving (v0.9), the Alchemy Bench's attunement and mutation vials (v0.8, with genetics), Thaumium wands and foci (v0.9, Spellweaving), the Nectar Dynamo (v0.9) | |
| 44 | Visual design | **Polish is part of done for this milestone.** Each school has its color, magic carries light (with the `petal`, `sky` and `water` ramps too), Wisteria Reach's three rings get new drawings with 3 or 4 top variants and seeded scatter decor, and eleven set pieces are baked from pixelfx (section 10) | D-242 |

## 2. Scope

In: callings (all eight, ranks, tools, perks, capstones, 16 weapons); the Arcana skill; Florabinding (magic flowers, the Petal Apothecary, spreaders, pools, the wand, the Runic Table, the Purifying Daisy, livingwood and livingstone, bloomsteel, the Verdant Conclave); Brewing (the Essence Press, essences, the cauldron, potions, tonics, elixirs, transmutations, the Eclipse Tonic, the brew book); Aspectry (aspects, the Lens of Inquiry, the Research Desk and its puzzle, the Field Journal, Shared Notes, the Alembic, phials and jars, infusion, thaumium, its tools and armor, travel boots, the hungry chest, the warded door, the Thaum Core); the ritual circle and its rituals; the Enchanting Lectern, shelves and 18 enchants; armor in three slots; loot rarity, quirks, gem sockets and six gems; Wisteria Reach with its dungeon of three floors, the Bookwyrm, the Phial Sling, Wick and the Unraveled; Juniper, Quill and Wick; the Callings, Florabinding and Brewing, Aspectry, and Wisteria Reach chapters of the Canopy tab; Canopy's first bud.

Out (and where it goes): golems and familiars, Heartcraft, Stargazing, Spellweaving (v0.9); the Alchemy Bench, mutation vials and Heirloom Charms (v0.8, beside genetics); the Nectar Dynamo and converting Nectar to Spark (v0.9); Whimsy (left out, D-236); armor looks on the character (never, D-240); festivals (section 17); gem grades and gem cutting (later combat pass); the research tree (v0.10).

## 3. World model

### 3.1 Save fields

The world save gains (all optional, so the save version moves only if a migration is needed; worlds are wiped at release anyway, D-073):

```ts
interface WorldStateV0_7 {
  /** Brew recipes anyone has made, and the best hint kept for each base (call 36). */
  brewBook: { known: BrewId[]; hints: { base: ItemId; slots: ItemId[]; marks: ("right" | "moved" | "none")[] }[] };
  /** The day the Eclipse Tonic was last drunk (once a week, call 35). */
  eclipseDay?: number;
  /** Canopy buds opened (call 29). */
  buds?: number;
}
```

A character gains `callings` (the active calling, a rank and XP per calling, the day each capstone was last used), `research` (points per aspect, the entries known, the things scanned as a set of def ids), `elixirs` (kinds drunk), `enchantSeed` (a counter that moves on with every enchant, D-238) and `armor` (three slots: hat, top, boots). Item instance data may gain `enchants` (up to 3 `{ id, level }`), `rarity` and `quirks` (found gear), `gems` (one per socket, or null) and, on a magic flower item, `mutation`. A tile entity's state may gain `nectar` (a pool's, a spreader's or a flower's store), `bound` (a spreader's target cell), `brew` (a cauldron's base, reagents, stirs and heat), `ritual` (an altar's ritual under way: its id, start tick and wobbles), `aspect` (a jar's) and `eaten` (a Sweet Tooth's last 10 dishes).

### 3.2 Zones

| Zone kind | New in v0.7 | Lifetime |
|---|---|---|
| `island` | Wisteria Reach, built from its map with the world seed once Quill opens it | Permanent; frozen when empty, caught up on entry (D-110) |

### 3.3 Found, not saved

Nectar networks (rebuilt from their pieces and bindings on load and on change, as Spark); crowding (counted from the placed flowers); an item's aspects (worked out from content at build time); the research puzzle of an entry (made from its seed); the lectern's three offers (made from their seed); an infusion's instability (worked out from the circle when it starts).

## 4. Engine extensions

- **Networks (engine 4): Nectar.** `network.nectar` on the same solver and `networkNode` component as Spark (D-154, D-211), with one difference: pieces do not join by touching. A **generating flower binds** to the nearest spreader or pool within `nectar.bindTiles` (6) on placing (and again when that one is broken), and a **spreader binds** to one target chosen with the wand. A binding is a conduit with the spreader's rate cap. `share = min(1, (supply + drain) / demand, cap / demand)` as Spark. A network holds pools (stores), generating flowers (sources, each with a small store of its own of 1,000 so a sunset does not stop a farm at once), spreaders (conduits) and functional flowers (consumers, by second or by job).
- **Functional flowers as arms.** A functional flower that acts by job (the Harvest Daisy, Magnet Marigold, Tiller Tulip, Feeding Fern) has one live event like a Torque arm (D-217), every `flowerSec` (4 s) at a full share, spending its Nectar per job done. One that acts over time (the Watering Lotus, Growth Hyacinth, Lantern Lily) draws its Nectar per second while its share is above 0 and is read where its effect applies (a sprinkler's watering, a crop's stage time at scheduling, a light).
- **Aspects (engine 5).** `AspectDef` (id, its two parents or none, a color ramp, an icon). `ItemDef.aspects?: { aspect, amount }[]`. At build time each item without aspects gets them from `aspectsByTag` (a table in content: `wood` gives Growth 2 and Stone 1, `metal` Stone 2 and Order 1, and so on), then from its first recipe's inputs (their sum times 0.75, the three largest kept, each at least 1). `content:validate` fails an item that ends with none and is used anywhere an aspect is read. Creatures and blocks get aspects the same way from their tags.
- **The ritual circle (engine 3).** A recipe kind `ritual`: a catalyst on the altar, up to 8 inputs on the pedestals (order does not matter), a cost in Nectar (from pools bound within `ritual.poolTiles`, 6) and in phials (from jars within 6), an optional `instability`, a duration and outputs on the altar (or an effect, 5.5). The altar works out which rituals its catalyst fits and what each still lacks.
- **Enchants and armor (engines 5 and 8).** `EnchantDef` (id, family, the item tags it applies to, three levels of effects) and an `armor` component on items (`slot`, `defense`, `effects`), held while worn like an accessory. Enchants are effects held while the item is worn or held (D-197's `held`).
- **Rarity and gems (engine 5).** `QuirkDef` (id, kinds of item it fits, effects or a look) and `GemDef` (id, effects). A loot roll that gives a weapon or an accessory rolls its rarity, quirks and sockets (5.11) into its instance data. Crafted and bought gear is never rolled.
- **Callings (engine 8).** `CallingDef` (id, the skills whose XP it takes, its tool, three perks with their ranks and effects, its capstone, its two weapons, its title and mantle). Perks are modifiers held while the calling is active.
- **The research puzzle (pure).** `makePuzzle(entry, character)` in content gives a hex grid of radius 3 with its end aspects and blocked hexes; `checkPuzzle(puzzle, placements, aspects)` says whether the placements join every end through linked aspects. The validator, the sim and the client use the same two functions, as `traceBeam` (D-184).
- **The lectern's roll (pure).** `lecternOffers(seed, item, shelves)` in content gives the three offers; the sim and the client use it.

## 5. Content

### 5.1 Callings

A calling is chosen with `calling` at a Calling Stone (any of the three); the first choice gives its signature tool, and every switch after it is free and keeps each calling's rank. XP is the XP of the calling's skills earned while it is active (Mason: 1 per 4 blocks placed at home, up to 400 a day), twice as fast while the calling's rank is below the character's highest calling rank. `xpToRank(r) = round(150 x r ^ 1.4)` for rank r to r + 1.

| Calling | XP from | Signature tool (rank 1) | Perks (ranks 2, 4, 6) | Capstone (rank 8, once a day while active) | Weapons (rank 3, rank 7) and where made |
|---|---|---|---|---|---|
| Engineer | Engineering | **Wrench:** turns a machine or piece a quarter; picks a machine up whole, its slots, cards and sides kept in the item (as placed crafts, D-132) | Hand cranks give 50 percent more; a job you load takes 10 percent less time; carts you drive speed up 20 percent faster | **Overdrive:** the machines of a Torque or Spark network you touch run 50 percent faster for 2 game hours at no extra cost (D-244) | Spanner blade (sword, `slash`, staggers machines), Arc hammer (sword, `strike`, shocks); the Tool Bench, the charger |
| Florist | Farming from flowers, Arcana from Florabinding | **Pollen brush:** a flower brushed today has +10 percent points of mutation at its next growth step (in v0.8 it guides crossbreeds) | Harvested flowers give a second 25 percent of the time; magic flowers you place make 10 percent more (kept on the flower); the Essence Press gives one more essence for flowers you put in | **Bloom shower:** every crop and flower at home grows one stage | Thorn rapier (sword, `thrust`, slows), Bouquet staff (staff, `summon` a flower that heals); the Petal Apothecary |
| Arcanist | Arcana from Aspectry and enchanting | **Scrying lens:** shows the aspects of what you aim at and an infusion's instability live; scans at twice the reach | Entries cost 20 percent fewer points; the Alembic gives one more phial a quarter of the time for items you put in; the lectern offers you four | **Steady hands:** one infusion you start has instability 0 | Ink dagger (dagger, `line`), Prism orb (staff, `chain`); the Research Desk, an infusion |
| Heartwright | Friendship, Arcana from rituals | **Font key:** start a ritual at a circle you have stood at from anywhere in its zone (in v0.9 it also links the Wellspring) | Gifts give 10 percent more friendship; your rituals cost 25 percent less Nectar; a companion with you heals 1 a second out of a fight | **Shared heart:** everyone in your zone heals to full and gets +1 heart (`maxHealth` +20) for 2 game hours (in v0.9, Vitality too) | Hearth mace (sword, `aura` that heals friends), Kindred bow (bow, `shot` that heals the friends it passes); the ritual circle |
| Rancher | Husbandry | **Shepherd's bell:** rung in a barn, takes every product waiting in it into the bag | Petting gives 5 more affection; products you pick up gain a star 20 percent of the time; pets find a little more | **Golden morning:** every animal at home makes its product with three stars at the next 6:00 (in v0.8, a sure trait) | Rancher's crook (staff, `gust`), Herding sling (bow, `bounce`); the Tool Bench (D-245) |
| Chef | Cooking | **Chef's knife:** works any station of the kitchen you stand in, from anywhere in it | Dishes you cook gain a star 10 percent of the time; your dishes' buffs last 15 percent longer; cafe tips are 20 percent larger when you serve | **Island feast:** every player at home gets `modifier.feast` and the best dish buff in your bag for 8 game hours (D-244) | Cleaver (sword, `slash`), Pepper flask (staff, `lob`, singes); the cooking pot, the mixing bowl |
| Wayfarer | Exploration, Combat | **Compass:** points to the nearest thing on the island you stand on that you have not found (a landmark, a relic, a camp, a chest you have not opened, a marked treasure) | Voyages 10 percent faster; the roll back 10 percent sooner; a glide reaches one tile further | **Homeward:** you and every friend in your zone go to the Azalea at once (not from a voyage) | Wayfarer's saber (sword, `slash`), Compass bow (bow, `shot`, pierces); the Tool Bench |
| Mason | Blocks placed at home, comfort added | **Trowel:** carried, a build stroke (a line or a fill, D-245) of up to 32 of the held block whose first cell is in reach lays every cell however far, into empty cells only, and `swap` lays the held block in place of the one in a cell in reach (the old one to the bag) | Build mode reach +2; breaking blocks you placed is 50 percent faster; a house kit you set down adds 1 comfort to its room | **Raise:** fills one blueprint ghost's missing cells from your bag and the chests within 16 tiles, into empty cells only | Mason's mallet (sword, `strike`), Chisel (dagger, `thrust`, pierces); the workbench, the stonecutter |

What lands when (D-243, D-244): row 0a builds the callings, ranks, XP and the perks whose stat a rule already reads (hand cranks, the roll, build reach, the glide, gifts, pats, a second flower); row 0b the capstones and the perks of the kitchen, the cafe and the barn (plating, slow simmer, warm service, fine products); row 0c the tools' uses (the wrench, the shepherd's bell, the chef's knife, the compass, the trowel), the other perks on systems that exist (loading, carts, keen noses, fair winds, light work, cozy kits), and the calling weapons whose stations stand (the Engineer's, Wayfarer's and Rancher's at the Tool Bench and the loom, the Mason's mallet at the workbench). The Florist's, Arcanist's and Heartwright's weapons, the Chef's (the kitchen stations take only cook recipes) and the Mason's chisel (the stonecutter) come with row 9 (Gear). The pollen brush, the scrying lens and the Font key are items now; their uses land with Florabinding (row 3), Aspectry (row 7) and rituals (row 5), and so do the perks on those systems. Steady hands waits for infusion (row 7).

Row 0c as built (D-245): the wrench turns a piece that faces or a block that rotates with the interact verb `turn` (picking a machine up whole waits for row 9, beside placed gear that keeps its state); the bell is rung with `useItem` inside a barn; the knife, carried, reaches any station in the closed room its character stands in; the trowel lengthens build strokes and swaps with `swap` (protocol 85). Fair winds shorten a voyage (the quickest rider sets the pace, the Exploration passive with it) and keen noses add one to a kitten's find. The compass needs the host to name its target and lands with the HUD in row 1 (built in 1b, D-247: protocol 87, a dial on the HUD). Loading, carts, light work and cozy kits wait: a machine does not keep who loaded it, a block who placed it or a room which kit raised it, and a cart's speed-up must be read by the driver's prediction (row 1; carts built in 1b, D-247). The Spanner blade does not stagger machines (no creature reads it yet). Seven calling weapons are made now, from the calling's rank (`{ calling, rank }`, a new condition), active or not. The wrench's pick-up came with row 9d (D-262): the interact verb `lift` (protocol 99) with the wrench in hand picks up an auto machine in reach into the bag, its slots, cards, sides, tank and facing kept on the item (`inst.machine`), refused `busy` while a job is under way, and the machine set down from that item takes them back.

At rank 10 a calling gives a title (shown under the name tag, chosen in the wardrobe) and a mantle (a wardrobe outfit look, a ramp swap). Calling weapons need the rank, never the calling to be active (nothing is locked for good).

### 5.2 Villagers (drafts)

| Villager | Role | Arrives when | Signature weapon | Sells | Services (3 and 6 hearts) |
|---|---|---|---|---|---|
| Juniper | Apothecary | A magic flower has made Nectar (`count: nectar_made`) | Herb flask (staff, `lob`, poisons) | The seeds of the four new wildflowers (rimebell, stormwort, duskpetal, windwisp) from the first day, the Tending Wand; flower seeds of every other type at 4 hearts; bottles, reagents (salt, sugar, ash, glow moss), cauldron and essence shelves with Brewing (D-248) | **Read a brew** (tells one slot of the nearest unknown recipe of a base, once a day); **press anything** (turns up to 8 flowers into essences at the counter, no press needed) |
| Quill | Scholar | A character has scanned 10 different things (`count: scanned`) | Inkquill (dagger, `line`) | Paper, ink, the Research Desk, bookshelves, jars, a Lens upgrade at 4 hearts | **A hint** (places one correct hex of a research puzzle, once a day); **trade points** (two research points of one aspect for one of another) |

Each has a story chapter for Canopy's magic side (four steps, the last with a scene and a keepsake telling how the Tender studied flowers and aspects in Wisteria Reach, D-101), likes and dislikes, a schedule and a birthday. Quill's arrival opens Wisteria Reach (D-225's `opens`).

**Rescued villager** (D-152):

| Villager | Found | Held by | Freed by | Signature weapon | Sells | Services (3 and 6 hearts) |
|---|---|---|---|---|---|---|
| Wick | A bell jar in the Distillery, the second floor under the spire | A sleeping draught spilled when the aspects escaped | Brewing the **waking draught** at the Distillery's cauldron (the room's recipe, its reagents in the room) | Candle staff (staff, `zone`, singes) | Candles (stabilizers), bookshelves, paper, ink, Shared Notes | **Copy an entry** (makes a Shared Note of an entry you know, 40 Pels); **lift an enchant** (moves one enchant onto an enchanted page, 80 Pels) |

### 5.3 Florabinding

**Magic flowers** are tile entities made at the **Petal Apothecary** (a basin with a bucket of water in it) from flowers by type and a seed:

| Flower | Made from | Kind | Does |
|---|---|---|---|
| Dayblossom | 2 solar, 1 grove, a seed | Generating, crowded | 2/s from 7:00 to 19:00 out of rain |
| Nightshade Lily | 2 lunar, 1 shadow, a seed | Generating, crowded | 2/s from 19:00 to 7:00 out of rain |
| Raindrinker | 2 tide, 1 storm, a seed | Generating, crowded | 3/s in rain |
| Windchime Iris | 2 zephyr, 1 storm, a seed | Generating, crowded | 2/s times the day's wind (D-155) |
| Emberpetal | 2 blaze, 1 grove, a seed | Generating | 8/s while a fuel burns in its slot, by the stirling's burn times (D-210) |
| Sweet Tooth | 2 fairy, 1 grove, a dish | Generating | Eats a dish from its slot over 20 s: 300 a star, a fifth for a dish among its last 10 |
| Thunderbell | 2 storm, 1 stellar, a seed | Generating | 400 at each game hour of rain, twice in the Storm Belt |
| Tiller Tulip | 2 grove, 1 blaze | Functional, job | Keeps farmland in radius 3 from drying and tills farmland that dried back to dirt, 10 a tile |
| Watering Lotus | 2 tide, 1 grove | Functional, per second | 1/s; waters farmland in radius 3 like a sprinkler (D-082) while its share is above 0 |
| Growth Hyacinth | 2 grove, 1 arcane | Functional, per second | 3/s; crops in radius 3 grow 25 percent faster while it works, read when a stage is scheduled |
| Harvest Daisy | 2 solar, 1 fairy | Functional, job | Harvests ripe crops in radius 3 at the plain odds (as a villager's field job, D-123) into a chest beside it, 40 a crop; a crop whose loot does not fit stays ripe |
| Magnet Marigold | 2 arcane, 1 zephyr | Functional, job | Pulls drops in radius 5 into a chest beside it, 2 a drop |
| Feeding Fern | 2 grove, 1 fairy | Functional, job | At 6:00, feeds every animal of the barn it stands in (as `feed`, D-133), 30 an animal |
| Lantern Lily | 2 stellar, 1 lunar | Functional, per second | 0.5/s; a light of 5, which counts as light in dark rooms (D-142) |
| Purifying Daisy | 1 of each of grove, tide, solar | No Nectar | Turns one log or stone block on its layer beside it into livingwood or livingstone every 30 s |

"2 solar" is two flowers of the solar type (any species of it), asked for by the tag `flower_solar` that every flower of the type carries. No flower had the frost, storm, shadow or zephyr type, so four wildflowers come with Florabinding: **rimebell** (frost), **stormwort** (storm), **duskpetal** (shadow) and **windwisp** (zephyr), grown like the six of v0.2 from Juniper's seeds (D-248). A flower made from petals that all carry one mutation keeps it (call 34). **Crowding:** a crowded flower's output is divided by the number of flowers of its kind within 2 tiles, itself included. **Spreaders** (copper: 40/s, 12 tiles; bloomsteel: 160/s, 16 tiles) are bound with the **Tending Wand** (use on the spreader, then on the target), in a clear line between them at their height (the rule of wires, D-205 call 15). **Pools:** the stone pool (10,000) and the living pool (livingstone, 100,000). An item crafted at a pool turns if a **pool recipe** fits (the pool is the station, and its network pays; D-249): an iron ingot to a **bloomsteel ingot** (3,000), glass to **nectar glass** (500), a copper ingot to **nectar copper** (1,000, for the copper spreader).

**The Runic Table** makes 8 runes (spring, summer, autumn, winter, flame, water, air, stone) from their materials and 5,000 Nectar from a pool bound to it; runes are inputs of rituals and of the lectern's high enchants.

**Livingwood and livingstone** are tier 6 materials (chapter 05): livingwood a handle and a block set, livingstone the living pool and a block set. **Bloomsteel** (tier 6) is a tool and armor material whose tools mend 1 durability a second from a pool within 12 tiles of the player at 5 Nectar each.

**The Verdant Conclave** (the chapter's capstone) is a ritual (5.5) on a circle whose altar stands on a 3 by 3 of livingstone with a living pool bound to it: a bloomsteel ingot, a skysilver ingot and one essence of each of the 12 types on the pedestals, 200,000 Nectar, makes a **verdant ingot**, the school's capstone product (a Full Bloom ingredient).

### 5.4 Brewing

**The Essence Press** (an auto processor, D-056): one flower to 2 essences of its type in 6 s, 3 with a mutation. Essences of all 12 types; types with no home flower yet come from Wisteria Reach's flowers and creatures, so the content check finds each.

**The cauldron** stands over heat (a `heat` beside or under it: a campfire, a lit furnace, magma). Its screen has a base slot (a bucket of water, milk or a flower tea) and four reagent slots in order; `work` stirs (the spoon in hand). A brew is `{ base, reagents (1 to 4, in order), stirs (1 to 5) }`; finishing takes the ingredients and gives the brew's bottles (3) into the cauldron's output. A brew that matches no recipe gives 3 cloudy brews and marks, for the recipe of that base whose reagents share the most with it, each slot `right`, `moved` or `none` (call 10). The marks are kept in the brew book with the base, so the next try by anyone starts from them.

| Kind | Examples (about 30 in all) |
|---|---|
| Potion (timed modifier, drunk) | Swiftness (`moveSpeed` +15 percent, 3 min), Delving (`breakSpeed` +25 percent), Glow (`light` +3), Lucky (`luck` +2), Featherstep (`stepUp` +1), Fireward (`resist.singed`), Warmth (`resist.chilled`), Green Thumb (`cropYield` +10 percent), Angler's (`fishingBite` +20 percent), Calm (creatures within 6 attack 20 percent slower) |
| Splash tonic (thrown, an area of 3) | Mending splash (heals 2 hearts to everyone in it), Growth splash (crops in it grow a stage, a crop once a day), Clearing splash (ends `status.poisoned`, `slowed`, `chilled`, `singed`) |
| Elixir (permanent, each kind once a character) | Hearty (`maxHealth` +10), Nimble (`moveSpeed` +2 percent), Keen (`critChance` +2 percent), Steady (`instability` -5 percent), Green (`cropGrowth` +2 percent), Deep (`reach` +0.25) |
| Transmutation | 8 copper nuggets to 1 iron nugget, 4 sand to 1 clay, 2 flowers of a type to 1 flower of another of its own type, 4 gravel to 1 flint, 3 cobblestone to 1 livingstone (late) |
| Eclipse Tonic | Drunk at the Azalea: every growing thing at home grows one growth day (D-081). Once a week for the world (`eclipseDay`) |

### 5.5 Rituals

**The ritual circle:** a **ritual altar** and up to 8 **pedestals** (one slot each) within 3 tiles of it on its layer. The altar's screen lists every ritual its catalyst fits, each with what it lacks (a pedestal item, Nectar in the bound pools, phials in the jars within 6); **Begin** starts one that lacks nothing. A ritual takes its inputs as it starts, plays for its duration (light and sound) and leaves its output on the altar, or does its effect. Breaking a piece of the circle mid-ritual pauses it with nothing lost; putting it back resumes.

| School | Rituals in v0.7 |
|---|---|
| Florabinding | Rite of Blossoming (every flower within 8 blooms a stage, 20,000), Rite of Gentle Rain (rain at home until 18:00 today, 30,000, once a day), Rite of Seasons (an area of 9 by 9 round the altar counts as every season for crops for 3 days, 40,000), the Verdant Conclave (5.3) |
| Aspectry | Every infusion (5.6) |
| Shared | Rite of Mending (every tool in the bag back to full, 8,000 Nectar and 8 Order phials) |

### 5.6 Aspectry

**Aspects:**

| Primal | Compound (parents) |
|---|---|
| Stone, Water, Flame, Air, Light, Shade | Growth (Stone, Water), Life (Growth, Light), Order (Stone, Light), Change (Flame, Air), Craft (Order, Flame), Dream (Shade, Air) |

Two aspects are **linked** when one is a parent of the other. The **Lens of Inquiry** (workbench, from the third Blooming) scans with `scan` at reach 5 (10 with the scrying lens): the first scan by a character of a block, a creature or an item kind gives 2 research points per aspect point it carries, and counts `scanned`. The **Research Desk** (Quill sells it; also made) lists the Field Journal's entries; each has a point cost by aspect and a puzzle (`makePuzzle`): a hex grid of radius 3 with two or three end aspects on its rim and a few blocked hexes. Placing an aspect on a hex costs one of its points; the puzzle is solved when every end is joined to every other through placed aspects, each next to an aspect it is linked with. `research` sends the placements; a wrong layout is refused with nothing spent.

How the rules read (row 7a, D-255): a thing's aspects come from its own `aspects`, else the sum of what its tags give (`aspectsByTag`, the four largest), else a short table by id (`aspectsById`), else three quarters of its first recipe's inputs (the three largest, each at least 1); a block falls back to what it drops, a piece to the item that places it, and a creature with nothing else carries Life 2. A scan reads, nearest first, a creature standing in the cell aimed at, a drop lying there, a piece, then the block, measured from the body to the cell's middle as the grappling hook is (the lens reaches past the hand). An entry costs its own points (times `researchCost`, at least 1 an aspect) plus one point of each placed hex's aspect; it opens once its `needs` are known and its condition holds (every entry waits for the third Blooming). A desk is any piece tagged `research_desk`. **Paper is made from linen** (one linen, three paper), since the island makes no other paper, and **ink from ash and a bottle**. A Shared Note copied at the desk takes one paper and one ink, and a note read is kept, so it can be handed on. The condition `{ research }` holds for a character who knows the entry. Quill's hint names one hex of a layout that solves the puzzle, sent with the puzzle; the trade takes `tradeFrom` (2) points of one aspect for one of another. The Alembic, jars, phials and infusion are row 7b.

| Entries (about 24) | Unlock |
|---|---|
| First steps | The Alembic, jars, the ritual altar and pedestals |
| Infusion | Infusion recipes, candles' use as stabilizers |
| Thaumium | Thaumium ingot (infusion: an iron ingot, Craft 4, Change 4) |
| Thaumium tools and armor | Tool parts and armor of thaumium (tier 7) |
| Travel boots | Thaumium boots with `moveSpeed` +10 percent |
| The hungry chest | A chest that takes drops within 2 tiles into itself |
| The warded door | A door that opens by itself for a player walking up and never for a creature |
| Enchanting | The Enchanting Lectern, bookshelves, essence shelves |
| Lens upgrades | Scan reach +2, the Lens shows what a thing gives when distilled |
| The Thaum Core | Its infusion (5.9) |
| And more | Aspect lamps, a phial belt (an accessory: the Phial Sling draws from it), nectar glass windows, a jar label, the scrying lens's mantle |

**The Alembic** (an auto processor with `heat`): one item to its aspects as phials in 4 s, into its output; phials stack to 64. A **jar** holds 256 phials of one aspect (set by the first phial in). **Infusion** is a ritual with `instability`: `instability = recipe - mirrored pairs (each pair of pedestals opposite each other across the altar both holding something, -1) - candles within 4 (-1 each, up to 3)`, then times `(1 - 0.01 x Arcana level)`, at least 0. Each second of the infusion, with chance `instability x 4` percent, a wobble from the list (call 17) happens, drawn with the world's dice.

How the rules read (row 7b, D-256): the Alembic is a processor that `distills`. It takes the first thing in its input that carries aspects and is not a phial, one at a time, under its station's one recipe (`recipe.distill`), and gives a phial per aspect point once there is room for them all; a funnel or a hand puts in only what it can distill. A phial is the item tagged `phial` whose own aspect is its one aspect. A jar (`jar` component, `store` and `take` as a drawer) keeps up to 256 phials of the aspect it was given first, forgets it when empty, gives back a stack of 64 at most, refuses another aspect with `drawer_other` and cannot be broken while it holds any. An infusion's phials are counted in the jars within `jarTiles` (6) on the altar's layer, and a phial short is listed as a lack by its item. Instability is set as it begins: the recipe's, less each mirrored pair and each candle within `candleTiles` (4, at most `candlesMost` 3), times `1 + instability` (Arcana's passive, an added stat) and the product of what multiplies it (the Steady elixir), at least 0. **Steady hands** makes it 0 and is used up only by an infusion that would have had some. A wobble is drawn with the world's dice from five kinds (sparks, swap, hat, flower, longer): a swap trades the things on two pedestals of the circle, a flower is a daisy planted on bare grass within `flowerTiles` (6) one layer under the altar's, and longer adds `wobbleSec` (2 s); sparks and the hat are drawn by the client. Every wobble goes to the zone as an `event` of kind `wobble` and counts `wobbles`. A finished infusion counts `infusions` and gives its recipe's Arcana XP (30) plus `perInstabilityXp` (5) a point. **The Rite of Mending mends every tool in the bag of whoever began it**: weapons have no wear, so the "and weapon" of 5.5 has nothing to act on. Thaumium is the infusion `recipe.ritual_thaumium` (an iron ingot on the altar, 4 Craft and 4 Change, instability 2). The chapter gains the Alembic, a jar of 16 phials, an infusion and thaumium. Ducts and funnels into a jar, the Arcanist's extra phial, thaumium tools and armor, travel boots, the hungry chest, the warded door and the Thaum Core come with later rows.

The hungry chest and the warded door as built (row 9d, D-262): the hungry chest (a wooden chest and a thaumium ingot at the workbench, once its entry is known) is a chest of 18 slots that, every `gear.hungryEverySec` (0.25 s), takes in a drop no player is pulling whose spot lies within `gear.hungryTiles` (2) of its middle on its layer, as much as fits and its filter card allows; a drop rolled for one player stays theirs, and one just thrown waits out its thrower's hold. The warded door (a door, a thaumium ingot and ink) opens by itself when a player on its layer comes within `gear.wardTiles` (1.5) of its middle, looks again every `gear.wardSec` (1 s), and shuts once no player is near and nobody, player or creature, stands in it. A creature never opens it, and a hand can still open and close it.

### 5.7 Enchanting

**The Enchanting Lectern** counts the **shelves** within 2 tiles of it (up to 15): a bookshelf adds 1 power, an **essence shelf** (an essence in its one slot) adds 1 power and 3 weight to its family. Power 0 to 4 offers level I, 5 to 9 up to II, 10 to 15 up to III. With an item that takes enchants resting in its one slot, the lectern offers three (`lecternOffers` with the seed `character:item id:enchantSeed:shelves`), each an enchant the item does not hold and a level, at a cost of essences of its family (2 a level), 1,000 Nectar a level from the pools within 6 of it, added up as a ritual's are, and from level III a rune. `enchant` takes one offer; the seed moves on. An item with three enchants refuses (`enchant_full`).

| Family (essence) | Enchants |
|---|---|
| Grove | Swift (`breakSpeed` +10 percent a level), Plenty (a 5 percent a level chance of one more drop), Green (`cropYield` +4 percent a level on hoes and sickles) |
| Tide | Lure (`fishingBite` +10 percent a level on rods), Mending (`regen` 0.2 a level on armor), Sturdy (`toolWear` -20 percent a level) |
| Blaze | Mighty (`attackPower` +5 percent a level on weapons), Fireproof (`resist.singed` on armor) |
| Frost | Warm (`resist.chilled` on armor), Keen (`critChance` +3 percent a level on weapons) |
| Zephyr | Light-footed (`dodgeCooldown` -8 percent a level on boots), Quick (`attackCooldown` -4 percent a level on weapons) |
| Solar and Lunar | Lantern (`light` +1 a level on hats) |
| Stellar | Far (`attackRange` +6 percent a level on weapons), Reach (`reach` +0.25 a level on tools) |
| Arcane, Fairy, Shadow, Storm | Guarded (`defense` +1 a level on armor), Lucky (`luck` +1 a level), Thrifty (shots and throws at home spend nothing 10 percent a level of the time), Shocking (`shockOnHit` +0.05 a level on weapons) |

### 5.8 Armor

Three slots in the bag's Fight tab, beside the weapon and accessory slots: hat, top, boots. A piece has `defense` and may carry effects. Pieces are made at the Tool Bench (wool at the loom); their item sprites are one drawing per slot recolored per material by ramp swap (D-076). Never drawn on the character (D-240).

| Material | Defense a piece (hat, top, boots) | Set note |
|---|---|---|
| Wool | 1, 1, 1 | Made at the loom |
| Copper | 1, 2, 1 | |
| Iron | 2, 3, 2 | |
| Skysilver | 2, 4, 2 | Airy: `moveSpeed` +2 percent a piece |
| Bloomsteel | 2, 4, 2 | Mends nothing (armor has no durability); `regen` 0.1 a piece in a fight zone |
| Thaumium | 3, 5, 3 | Travel boots are its boots |

Armor has no durability and never wears out.

### 5.9 Wisteria Reach

A hand-made island in the Home Skies (D-106, D-153), the Tender's study garden: where the Tender learned the magic of flowers, kept aspects in jars and wrote it all down. Theme: **learning**. Quill's arrival opens it (D-225's `opens`).

- **Surface, about 25 areas in three rings.** The **library garden** at the dock and the middle: the Arrival Lawn (the sky-boat dock), the Greenhouse Row, the Floating Library, the Star-glass Domes, the Hedge Maze, the Reading Pond. The **fairy wood** round it: the Lantern Grove (giant glowing flowers), the Mushroom Rings, the Witch's Hollow, the Bramble Walk, the Moss Steps. The **crystal spire** at the far end: the Shard Fields, the Floating Rocks, the Geode Cut, the Spire Stair, the Spire Crown. A waystone, an outpost, a fishing spot (the lilac koi, the ink eel at night, the prism trout in rain; the petal koi is already a fish of home, D-265) and a treasure map.
- **Five landmarks:** the Floating Library (a stair of floating shelves, readable lore), the Star-glass Domes, the Hedge Maze (fairy rings that link in pairs), the Witch's Hollow (a cauldron whose riddle is the island's first brew), the Spire Crown (the way down).
- **Three camps** led by champions: **the Inkmother** (a great paper moth, drops the Inkmother's quill, a dagger), **the Thornking** (a bramble sprite grown huge, drops the briar band accessory), **the Shardback** (a crystal tortoise, drops the geode staff).
- **Six puzzles on the surface:** two **Nectar beam** rooms in the domes (the beam rule of D-184 with new looks: a well flower throws Nectar, turning spreaders send it on, bloom doors take it), the hedge maze of fairy rings (links), an **aspect lock** at the Geode Cut (5.10), the Witch's Hollow's brew (a room of kind `brew`, 5.10), a bell crystal room in the Shard Fields (the bells of v0.4).
- **Resources:** wisteria wood (a livingwood look before the Purifying Daisy, giving a head start), geode blocks (seeded in the spire, an iron pickaxe, they drop gems), glow moss, three flowers for the types the home island lacks (the moonbell, lunar and stellar; the shadowcap, shadow; the arcanum, arcane), two crops (the ink berry, the prism pea) with region Home Skies (D-191), and the Bloom's material **the Tender's ink** (the Thaum Core needs it).
- **A relic set of four** (the Tender's pressed flower, a cracked lens, a seed catalogue, a jar with no lid) and a mural stone.
- **The dungeon, three floors under the spire:** the **Archive of Petals** (10 rooms: shelves that slide on plates, a reading room where creatures sleep until a bell, Nectar beam rooms, and the Bookwyrm at its deepest room), the **Distillery** (11 rooms: aspect locks, brew rooms, cooling vents over its stills (D-193), Wick's bell jar, a rest room), and **the Knot** (9 rooms: aspect locks that need compounds, a trial room, the Unraveled). Small keys, shortcuts, two secrets, a challenge room (the Proofreading trial) and a map, in D-106's grammar.
- **Creatures:** Paper Moth, Inkling (dark, glows), Bramble Sprite, Toadstool Hopper, Crystal Mite (armored unless hit by a Phial Sling shot), Thread Wisp (shows an aspect; a shot of it soothes it at once), Mirror Owl (a sweep), Lantern Fox (glows, a light source). **The Bookwyrm** (mini-boss, 420): a dragon of loose pages that hides in its shelves (a `hides`, D-182) and comes out where a bell is rung.
- **The Unraveled** (call 27).

| Weapons (5) | Accessories (3) |
|---|---|
| The Inkmother's quill (dagger, `volley`), the Thornking's briar (sword, `slash`, slows), the geode staff (staff, `chain`), the Book of Petals (staff, `orbit`, from the Bookwyrm), the Loose-thread whip (sword, `chain`, from the Unraveled's chests) | Briar band (`attackRange.sword` +10 percent), Moonmoth brooch (`light` +2), Spire shard (`critChance` +5 percent) |

### 5.10 Wisteria Reach's pieces

- **Aspect lock** (role `aspect_lock`, names an aspect): opens when hit by a Phial Sling shot of its aspect, or when `activate`d with a phial of it in hand (the phial is used at home only; a dungeon's locks take nothing). A lock of a compound also opens to its two parents shot within 4 s. A room of kind `aspect` is solved when all its locks are open.
- **Aspect well** (role `jar_source`, names an aspect): `activate` with the Phial Sling in hand loads it; with an empty hand gives one phial (dungeon only, once per character a room). Every room with an aspect lock has the wells its locks need (checked by the validator).
- **Brew room** (kind `brew`, a `te.cauldron` fixture and a recipe): solved when its recipe is brewed in its cauldron; its reagents lie in the room (fixtures that give one each, endless), and its mural lines are its hint. Wick's bell jar is in a brew room.
- **Nectar beam** pieces: roles `beam`, `statue` and `crystal` (D-184) with the looks `well_flower`, `turn_spreader` and `bloom_door`.
- **The Phial Sling** (sling kind, D-184, with `phial`): loaded at a well or, at home, from a jar or a phial in the bag; shoots its aspect. At home a shot spends a phial: Growth on a crop grows it a stage (a crop once a day), Water waters farmland in radius 1, Light leaves a light of 4 until 6:00 where it lands; other aspects do nothing at home. As built (row 11b, D-266): a shot of Water lands on the first farmland it passes. As built (row 12a, D-268): a shot of Light that meets nothing sets a `te.phial_lamp` (a `glow` light of 4, broken at a touch for nothing) in the last open cell it passed, and every lamp goes out at 6:00; the phial belt (`phialDraw` 8) lets a home shot take its phial from the nearest jar of its aspect before the bag, and gives `thrifty` no more.
- **The Unraveled's strands** (role `strand` on the boss, three): each shows an aspect, drawn with the world's dice from the aspects of the arena's wells and their compounds; a shot unravels it (call 27). With all three unravelled it is dizzy 6 s with hits counting 1.5 times, then weaves three new strands.

### 5.11 Rarity, quirks and gems

A weapon or an accessory given by a loot roll (a chest, a champion, a boss, a creature) rolls its rarity: common 55, fine 30, rare 12, wondrous 3 (each point of `luck` moves 1 from common to wondrous). Fine gives one quirk and no socket, rare one quirk and one socket, wondrous two quirks and two sockets. Quirks are drawn from the item's kind:

| Quirk | Effect |
|---|---|
| Glowing | `light` +1 |
| Homebody | `moveSpeed` +4 percent at home |
| Petal trail | A trail of petals behind the player (a look) |
| Fond | Villagers you talk to give 5 percent more friendship while it is worn |
| Hoarder | Drops within 3 tiles come to you (a magnet of 3) |
| Lucky find | `luck` +1 |
| Light step | `stepUp` +0.25 |
| Chiming | The weapon chimes a note when it fires (a look and a sound) |

**Gems** (each one stat): ruby (`attackPower` +4 percent), sapphire (`attackCooldown` -4 percent), amethyst (`regen` 0.3 in a fight zone), emerald (`luck` +1), topaz (`light` +1), opal (`moveSpeed` +3 percent). From geode blocks, sieving gravel with an iron or skysilver mesh (0.5 or 1 percent), and dungeon chests on Wisteria Reach. `socket` sets a gem from the bag into a free socket. Odette's service **unset** (20 Pels) gives every gem of a piece back (D-260). A rarity is rolled from a seed of the loot's source and the character, never the world's dice, and a common roll is kept on the stack so nothing rolls twice.

### 5.12 Weapons made with magic

Three: the **Bloomsteel blade** (sword, `slash`, at the Tool Bench), the **Nectar bow** (bow, `line`, made at the Runic Table with an air rune) and the **Thaumium focus** (staff, `zone`, an infusion). Juniper's Herb flask, Quill's Inkquill and Wick's Candle staff are their signature weapons (D-099). Two accessories: the **phial belt** (research) and the **ring of the garden** (`cropGrowth` +5 percent for crops within 4 tiles of the wearer, read when a stage is scheduled; an infusion).

As built (row 9c, D-261): the blade takes 3 bloomsteel ingots and a livingwood handle; the bow 3 livingwood planks, 3 silk, an air rune and 5,000 Nectar; the focus is an infusion on a thaumium ingot (Dream 6, Light 6, instability 4) once thaumium is known. The ring is the stat `gardenGrowth` (+0.05), and a crop stage scheduled within `gear.gardenTiles` (4) of a player wearing it in the zone is divided by one plus the most any one wearer has; it is an infusion on a thaumium ingot (Growth 6, Life 4, instability 3). Until the Phial Sling (row 11) draws from it, the phial belt gives `thrifty` +0.1 (from row 12a it gives `phialDraw` instead, D-268). Thaumium is `material.thaumium`, tier 7 (speed 8.5, durability 2,000, trait Attuned: breaking 5 percent faster and `luck` +1): its heads, sickle blade, hook and binding are hammered at the anvil once its tools are researched, and its seven tools take a livingwood handle, as bloomsteel's do. The chapter gains "A thaumium tool". The calling weapons left are made where their callings work: the Florist's at the Petal Apothecary from flowers by type, the Arcanist's ink dagger at the Tool Bench (the Research Desk is a piece, not a station) and prism orb as an infusion, the Heartwright's two as rituals of Nectar at the circle, the Chef's at the Tool Bench (the kitchen stations take only cook recipes, D-245) and the Mason's chisel at the workbench (there is no stonecutter). Each needs its rank, never the calling active (D-232).

### 5.13 The Canopy tab in v0.7

Four chapters, about 46 quests:

- **Callings** (6): wake a Calling Stone, a first calling, rank 3, a second calling, a third calling (the done line), a capstone used.
- **Florabinding and Brewing** (18): a magic flower, Nectar made, a spreader bound, a pool, a functional flower, the Purifying Daisy, bloomsteel, the Runic Table, a rune, the Essence Press, a first brew, a hint followed to a brew, an elixir, a splash tonic, the Eclipse Tonic, a ritual, **a flower-powered farm** (50 crops harvested by Harvest Daisies with no Torque or Spark piece within 16 tiles of them, counted `daisy_harvests`), and the **Verdant Conclave** (the chapter's capstone).
- **Aspectry and Golemcraft** (13 in v0.7): the Lens of Inquiry, 10 things scanned, an entry researched, the Alembic, a jar, **an infusion completed** (the done line), thaumium, a thaumium tool, travel boots, the Enchanting Lectern, an enchant, a Shared Note read, and the capstone: **the Thaum Core** (an infusion of the Loose Thread, the Tender's ink, a thaumium ingot, a verdant ingot and one phial of each of the 12 aspects, instability 8) **and the Unraveled soothed**.
- **Wisteria Reach** (9, Atlas's survey style): the island found, its landmarks, its camps, the Bookwyrm, Wick freed, the Unraveled soothed.

The bud (call 29) opens at 6:00 after the fourth chapter capstone is claimed.

### 5.14 Balance values (`balance.ts`, new)

`callings` (XP shares, catch-up, rank curve, Mason's XP and cap, perk numbers, capstone numbers), `arcana` (XP per action, the passive), `nectar` (flower rates, crowding radius, bind range, spreader caps and spans, pool sizes, flower stores, functional flower costs and radii, `flowerSec`), `pool` (pool recipes' costs), `runes`, `brewing` (bottles a brew, stirs, cloudy brew heal, the Eclipse Tonic's wait), `press`, `research` (points a scan, puzzle radius, blocked hexes, hint), `ritual` (circle radius, pool and jar reach, wobble chance), `lectern` (shelf reach, power bands, costs, offers), `rarity` (odds, luck shift, quirks and sockets per rarity), `gems` (drop chances, unset price), `armor`, `wisteria` (the island's numbers, the Bookwyrm's and the Unraveled's), `buds` (chapters per bud, plot cap added).

### 5.15 Balance check (so the done line is reachable alone)

- A solo player can run a flower farm of 30 crops from 4 Dayblossoms, 4 Nightshade Lilies and an Emberpetal on charcoal (about 26 Nectar a second by day, 18 by night) feeding a Watering Lotus, a Tiller Tulip and a Harvest Daisy (about 4 a second and 40 a harvest), with a stone pool to carry the gaps; the solo run checks 50 harvests in a game day.
- The first infusion (thaumium) needs Craft 4 and Change 4, about 20 scanned or distilled items' worth of phials, and one entry, about 2 hours from the third petal for a player who goes straight to it.
- A calling reaches rank 3 in about 2 hours of its own work and rank 8 in about 6, so three callings switched and one capstone used fit in the milestone (checked by the solo run).
- The Unraveled at 1,200 with Assist off is beatable solo with a skysilver weapon at temper 3, the Phial Sling and iron armor.

## 6. Rules (`packages/sim`)

### 6.1 Callings

`calling` with a calling id at a Calling Stone in reach: the first time each calling is chosen it gives that calling's signature tool (to the bag, or the lost and found if full), and every choice sets it active, refused `same` when it already is (D-243). The first choice made at a stone wakes it (`stones_woken`). Skill XP earned while a calling is active adds as much calling XP (Mason's by blocks placed, capped by day), doubled while that calling's rank is below the character's highest. A rank up is announced and opens what the rank gives. `capstone` uses the active calling's capstone if its rank is 8 or more and it was not used today (`capstone_used`, `locked`); the day turns at 6:00. A capstone that acts on the world (overdrive, bloom shower, golden morning, island feast, raise) follows every rule its effect already has: nothing is replaced, raise fills empty cells only, a bloom shower grows what is not resting. A capstone with nothing to work on (no machine on the network touched, nothing growing, no animal at home, no ghost at the cell or nothing in reach to fill it with, a steady hand already waiting) is refused and not used up (D-244). Homeward is refused on a voyage and leaves behind anyone down or riding; raise fills blocks only, lowest first, from the bag and then the chests within 16 tiles of the ghost, never a crate or the lost and found, and only cells with something beside them.

### 6.2 Nectar

The Nectar network is solved on change, as Spark (D-211): a flower or spreader placed or broken, a binding set, a generating flower starting or stopping (the hour, the weather at 6:00 and at each hour, a fuel lit or out, a dish eaten), a functional flower starting or finishing a job, a pool's item turned. Every magic flower, generating or functional, binds to the nearest spreader or pool within 6, found again each time the network is solved (D-249); a spreader binds with `bind` (the wand, a spreader then a target within its span with a clear line, refused `too_far`, `no_line`). Crowding is counted when the network is solved. A frozen zone's Nectar waits out the gap (D-110), and banked time runs it by event times as machines (D-057).

### 6.3 Functional flowers

A job flower's event fires every `flowerSec / share`: the Harvest Daisy takes the nearest ripe crop in range whose loot fits its chest; the Magnet Marigold takes the drops in range that fit; the Tiller Tulip tills the first dried farmland in range; the Feeding Fern runs at 6:00 only. A job costs its Nectar from the flower's store, which the network fills. A per-second flower's effect holds while its share is above 0: the Watering Lotus counts as a sprinkler for the crops in range, the Growth Hyacinth divides a stage's time by 1.25 when the stage is scheduled with it working, the Lantern Lily is a light. A job flower's chest is a chest beside it on one of its four sides, never a crate, the lost and found or another flower. The Tiller Tulip pays its 10 when it keeps a farmland from settling, and notes a tile that settled while it could not pay, to till it again later; it never tills dirt that was never farmland. Bloomsteel tools in the bag mend once a second from the nearest pool within 12 of their character. A magic flower crafted from petals that all carry one mutation keeps it, and gives it back when lifted (D-250). The Purifying Daisy needs nothing and has one live event every 30 s that turns the first log or stone beside it, in order north, east, south, west; it never turns a block a player is standing on.

### 6.4 Brewing

The cauldron starts when its base slot is full, it has heat, and a player stirs (`work`): each stir adds one, and after the last stir 2 s with no stir finishes it. The brew is matched against the recipes of its base; a match gives its output and adds it to `brewBook.known`, a miss gives cloudy brews and the marks against the recipe of that base sharing the most reagents with it (ties by id). Elixirs refuse a kind already drunk (`already_known`). The Eclipse Tonic refuses before 7 days since `eclipseDay` (`not_ready`) and otherwise runs `catchUp` on home's growing things only (D-057) by one growth day.

### 6.5 Aspectry

`scan` (an interact verb) with the Lens in hand on a block, creature or item kind in reach: the first scan of its def by the character adds its points and counts `scanned`; again, it answers `already_known` and shows the aspects. `research` with an entry and placements: refused `locked` before its needs, `no_points` short of points, `wrong` for a layout `checkPuzzle` rejects (nothing spent); otherwise spends the points and adds the entry. A Shared Note is made from a known entry (Wick, or the desk with paper and ink) and read with `use` to add its entry. The Alembic is an auto processor (D-056) whose output is the item's aspects as phials.

### 6.6 Rituals and infusion

`ritual` at an altar in reach (or anywhere in its zone with the Font key) with a ritual id: refused `missing` (with the list) if anything lacks; otherwise the inputs, phials and Nectar are taken, and one live event per second runs it to its end, rolling wobbles for an infusion. Wobbles are effects of the client except "items swap pedestals" (the pedestals' things are moved in the sim; the ritual does not care where they are), "a flower pops up" (an empty grass cell within 6 gets a common flower, the world's dice) and "2 s longer". A missing piece pauses the event and a returned one resumes it. The altar's output goes into its slot; an effect ritual acts at its end. With no ritual named, `ritual` only asks: the host answers with the `rituals` list, from an altar in reach or anywhere in the zone with the Font key, and opens and takes nothing (D-254). For a character carrying the scrying lens, each infusion in the list carries its `instability` as it would begin, read before anything is taken (protocol 96, D-258).

### 6.7 Enchanting, armor, rarity and gems

`enchant` with an offer index at a lectern in reach, with the item resting on it (D-259); with no offer it asks for the lectern's offers: refused `enchant_full`, `no_nectar`, `missing`; the offers are worked out again in the sim from the seed, so the client cannot choose its own. Armor is equipped through the same moves as accessories, into `armor` slots by its `slot`. A loot roll that gives a weapon or an accessory rolls rarity, quirks and sockets with the loot's own seed (per character, D-203), so the same chest gives a character the same rarity every time. `socket` with a gem and a worn or carried item with a free socket sets it; `unset` is Odette's service.

### 6.8 Wisteria Reach

As 5.10. A shot of the Phial Sling is a `slung` event with `tool: "phial"` and the aspect. Wick is freed by the brew room's solve (D-176's captive). The Unraveled's strands are kept on its creature state and drawn with the world's dice when it weaves.

### 6.9 Skills

Arcana gains XP for a brew finished (12, 4 for a cloudy one), a first scan (5), an entry (40), a ritual finished (20, an infusion 30 plus its instability times 5), an enchant (25 a level), a magic flower placed (8). Farming gains XP for magic flowers' first Nectar (10, once a flower) and the Harvest Daisy's harvests count for nobody (as a villager's job).

### 6.10 The bud

At 6:00, when the world holds as many claimed Canopy chapter capstones as `buds.chapters[buds]` (4, 8, 12), the next bud opens: `buds` rises, every member gets a radiant satchel through the claim tray, the plot cap rises by `buds.plotCap` (4), and the Azalea's look gains a bud.

How it reads (row 13, D-270): a chapter's capstone is a quest marked `capstone`, and the bud counts the Canopy tab's that the world has done, whoever claimed them. The radiant satchel is the reward of the quest `quest.canopy.the_first_bud`, which needs the four capstones and asks for one bud (`buds`, a counter kind), so each member claims it once from the Almanac. The plot cap is the Blooms' cap plus `buds x buds.plotCap`. `buds` is saved with the world, sent in the welcome, and a `bud` event (protocol 103) tells everyone it opened. The Azalea shows the bud (`bud1`) while the world works toward its fourth petal.

## 7. Network protocol (`packages/protocol`)

### 7.1 Client to server (new)

`calling` (a calling id), `capstone` (no fields, or a target cell for overdrive and raise), `bind` (two cells), `research` (an entry and placements), `ritual` (an altar cell and a ritual id), `enchant` (a lectern cell and an offer index), `socket` (a bag slot of a gem and an item's place), `swap` (a bag slot and a cell, with the trowel). `scan` and `turn` (the wrench) are interact verbs. Brewing uses the container moves and `work`.

### 7.2 Server to client (new)

`research` (the puzzle of an entry on opening, made on the host from its seed so the client never needs another character's seed), `ritual` (the altar's list of rituals and what each lacks, on opening, with an infusion's instability for a character carrying the scrying lens, D-258), `lectern` (the three offers), `bud` (a bud opened). The brew book's marks ride on the cauldron's view.

### 7.3 Synced state

A character: their callings (active and ranks), research points, armor, title. Per zone: tile entities' new state (a pool's fill with the tick it was read at, so the client counts it on between solves (D-251), a spreader's binding, a cauldron's brew, an altar's ritual under way), the Unraveled's strands. World: the brew book, `buds`.

### 7.4 Refusal reasons (new)

`same`, `capstone_used`, `no_points`, `wrong`, `missing`, `enchant_full`, `no_nectar`, `no_socket`, `already_known` (reused), `not_ready` (reused), `too_far` and `no_line` (reused).

## 8. Host (`packages/host`)

The Nectar network on change; functional flowers' and rituals' events; the cauldron; research puzzles made and checked; lectern offers; loot rolls with rarity; the bud at 6:00; Wisteria Reach's zone. Dev presets: `flowers` (an apothecary, flowers of every type, magic flowers, spreaders, a pool, a farm plot), `brewing` (a cauldron on a campfire, bases and reagents, the press), `aspectry` (the Lens, the desk, a few entries, an alembic, jars, phials), `infusion` (a circle with candles, pedestals and the thaumium inputs), `lectern` (a lectern with 15 shelves, essences, items to enchant), `callings` (the stones awake, three callings at rank 8), `wisteria` (Wisteria Reach opened), `unraveled` (its dungeon at the Knot with the Phial Sling).

## 9. Server and database

No new tables. Save version stays 6 unless a migration is needed. The brew book, buds, callings and research are optional fields of the world and the character.

## 10. Visual design and art

v0.7 is the milestone where the game turns magical, and it has to look it. Magic is the reward for everything before it, so every school, every ritual and the whole of Wisteria Reach should read at a glance as something new: light that glows where nothing glowed before, surfaces with names you can point at, and moments that make a player stop and watch. Visual polish is part of done for this milestone, not a pass after it (call 44, D-242). Every rule below stays drawing only: nothing in the rules reads a light, a particle or a set piece (rule 2), and the palette stays locked (D-040).

### 10.1 The look of magic

- **Each school has a color of its own, drawn from the ramps that exist**, so a player can tell what kind of magic is at work from across the island: Florabinding is `petal` and `leaf` with a `glow` heart, brewing is `water` and `sky` with `glow` bubbles, Aspectry is each aspect's own ramp on an `ink` ground (the six primals: `warm` fire, `water`, `stone` earth, `sky` air, `glow` order, `ink` and `petal` flux), and enchanting is `glow` and `sky`. Rituals take the color of the school of their recipe.
- **Magic glows, so it carries light.** Every magic flower, spreader, pool, cauldron, altar, lectern, essence shelf, phial jar and calling tool declares a light (D-063). Magic light may take the `petal`, `sky` and `water` ramps as well as `glow` and `warm` (D-242), so a Nightshade Lily lights the night violet and a pool lights it a cool blue. A working piece breathes: its light radius swells and settles by a tile over about 3 s, out of step with its neighbors (a hash of its cell), so a field of flowers shimmers rather than blinks.
- **Glow is drawn, not only lit.** Glowing parts of a sprite (flower hearts, runes, phial liquid, gems, the Calling Stones awake) are drawn in the top two tones of their ramp and stay that bright under the night tint, so they read on a phone with lighting turned down.
- **Every working thing shows that it works.** A flower that gives Nectar, a cauldron that is brewing, an altar mid-ritual and a lectern with offers each have a second look or frames, particles and a light change, never a number alone.

### 10.2 Texture and variety

The art direction's rule that a surface has texture you can name (chapter 12) is held to more strictly here, because Wisteria Reach is a whole island of new ground.

- **Every natural block has 3 or 4 top variants** (`topVariants`), not 2: wisteria grass, moonmoss, petal litter, geode floor, crystal floor, glow moss. Built blocks of the library and the spire have 2, with one rare look (a cracked tile, a carved rune) at 1 in 12.
- **Each of the island's three rings has its own textures, ground, light and particles**, so walking in from the dock is a walk from the familiar to the strange:

| Ring | Ground and walls | Decor (scatter) | Light | Air |
|---|---|---|---|---|
| The library garden (dock and middle) | Mossy flagstone, clipped hedge, wisteria grass, bookshelf walls with spines in 4 looks | Fallen pages, reading benches, stone lamps, trellis of hanging wisteria, potted herbs | Warm lamps (`warm`), soft gold | Drifting wisteria petals, a page that turns in a gust |
| The fairy wood | Moonmoss, petal litter, twisted wisteria trunks, toadstool rings | Glowcaps in 3 sizes, ferns, hollow logs, lantern flowers, ring stones | Cool violet and blue pools under the canopy (`petal`, `sky`), dim by day | Fireflies, motes that rise, spores |
| The crystal spire | Geode floor, crystal floor, faceted walls in `sky` and `petal`, runed bands | Crystal clusters in 4 looks, floating shards, star charts, broken orreries | Bright cold light from crystals (`glow`, `sky`), sharp | Glints that wink on facets, slow orbiting shards |

- **The dungeon's floors differ too**: the Archive of Petals is pressed flowers and parchment, warm and dusty; the Distillery is copper, glass and colored liquids behind glass, lit from below; the Knot is ink-dark with threads of every aspect color running through its walls, its rooms brighter the nearer the Unraveled.
- **Scatter decor is placed by the map's seed**, never by hand on every cell: a map names each room's decor set and density, and the zone builder picks cells and looks by a hash, so a room never shows the same tuft twice in a row. Decor never blocks a cell a player needs (the validator walks the map with the decor placed).
- **New drawings come before ramp swaps here.** D-138 and D-181 built islands mostly from ramp swaps, which was right for islands that echo home. Wisteria Reach is the game's first magical place, so its ground, trees, crystals, landmarks, creatures and set dressing are new Dotquill drawings, and ramp swaps are kept for the variants inside a family (the crystal colors, the bookshelf spines, the glowcap sizes).

As built (row 12b, D-269): a room may lay its own `ground` and carry a `look` (`dim`, `air`, `decor`), drawing only. The fairy wood is moonmoss and the spire geode floor, three looks each as ramp swaps of the grass tops (a look of a ramp-swapped top is `a.top.2@b`); the library garden keeps the Reach's turf. The wood is dimmed 0.35 by day, the Archive 0.25, the Distillery 0.35 and the Knot 0.5 (0.4 and 0.3 nearing the Unraveled). Air: petals in the garden, fireflies in the wood, glints in the spire and the Distillery, pages in the Archive, threads in the Knot. Decor is existing sprites until the rings are drawn (section 17). Magic light blooms half a tile wider. The Reach's sky is `petal`. The library and spire's built blocks with a rare look, the bookshelf spines and the creatures' trails wait for Dotquill.

### 10.3 Set pieces (pixelfx)

Baked by hand with `pnpm fx:bake` from the pinned pixelfx commit, onto the locked palette, and committed (D-064). Each is chosen from pixelfx's catalog in the row that adds its content and recolored to its school; where nothing in the catalog fits, it is drawn in Dotquill frame by frame instead. Each is listed in `tools/fx-bake/src/effects.ts` and in `assets/CREDITS.md`.

| Set piece | When it plays | Color |
|---|---|---|
| `fx.calling_awaken` | A Calling Stone takes a first calling, and a calling reaches rank 10 (with its mantle) | the calling's own |
| `fx.capstone_burst` | A calling's capstone is used | the calling's own, one recolor per calling of one bake |
| `fx.nectar_bloom` | A pool fills for the first time, and the Verdant Conclave makes an ingot | `petal`, `leaf`, `glow` |
| `fx.brew_done` | A cauldron brew completes (a matched brew; a cloudy one is a puff of particles) | `water`, `sky`, `glow` |
| `fx.ritual_rise` | A ritual begins: a ring of light rises from the circle | its school's |
| `fx.infusion_done` | An infusion completes | `glow`, `ink`, the aspects' |
| `fx.enchant_take` | An enchant goes onto an item at the lectern | `glow`, `sky` |
| `fx.research_solved` | A Research Desk entry is solved | the entry's aspects |
| `fx.bookwyrm_rise` | The Bookwyrm's entrance, out of a storm of pages | `wood`, `warm`, `ink` |
| `fx.unravel` | The Unraveled unravelling into threads, then calming | every aspect's |
| `fx.bud_open` | Canopy's first bud opening at the Azalea | `petal`, `glow`, `leaf` |

A set piece is at most 96 by 96 (the bud and the Unraveled up to 128 by 128) and 12 frames a second. Set pieces sit on the effects atlas page (10.6). A set piece that plays for one player plays for everyone in view of it.

### 10.4 Engine particles and motion

Small effects stay engine particles of 1 to 4 pixel Dotquill sprites from the palette (D-064), driven by what the client already knows, with no rule or protocol change beyond what 7 lists.

- **Nectar** flows along each binding as a stream of petal motes, more and faster with the flow, from the binding and its share (D-234); a spreader puffs a ring as it sends, a pool ripples as it fills, and a binding at no share shows a few slow grey motes.
- **Flowers** at work each have their own small effect: sun sparks over a Dayblossom, dew drops falling from a Raindrinker, chimes of light on a Windchime Iris in wind, a moth or two round a Nightshade Lily, seeds hopping into the chest from a Harvest Daisy, a water arc from a Watering Lotus.
- **Brewing**: bubbles in the brew's color that rise faster with each stir, steam, a swirl on each stir, and on a miss a grey puff with the slot marks.
- **Aspects**: scanning sends the thing's aspects up as their icons, one by one; phials glint; a jar's fill sloshes when it changes.
- **Rituals and infusion**: motes drift from each pedestal to the altar while a ritual runs, in the colors of their items; the wobbles of instability are small harmless sparks, a pedestal that rattles a pixel and a flicker of the light, more of them as instability rises.
- **Enchanted items** carry a slow glint across their icon in the bag and in hand, in the color of their strongest enchant's family; rarity borders shimmer for wondrous only.
- **Calling tools** each leave a trail of their color when used, and the active calling's icon glows softly on the HUD when its capstone is ready.
- **Wisteria Reach** has ambient particles per ring (10.2), and its creatures carry a light or a trail of their own where they are magical (the wisps, the ink sprites).

### 10.5 Lighting

- Wisteria Reach's fairy wood and its dungeon are the first places where the dark is part of the look, not a puzzle: the light map is darker there by day (a zone `ambient`, drawing only, like the region sky of D-192), so glowing flowers, glowcaps and crystals carry the scene.
- Bloom (D-063) is turned up a step for magic light, so a crystal or a pool has a soft halo on the pixel grid.
- A ritual or an infusion lights its whole circle while it runs; a set piece lights what is round it for its length.

### 10.6 Budgets and comfort

- **Reduced motion** (D-117): set pieces play their first, middle and last frames only, particles stop drifting and light stops breathing. Lighting on low keeps the glow drawn into sprites (10.1), so nothing magical turns flat.
- **Effects take a second atlas page if they need it**, which art:build splits by category (`fx` on its own page). The world must stay under 60 draw calls at 1920x1080 with a ritual, a flower farm and the Unraveled's fight on screen, and at 60 fps on a mid-range phone (section 14).
- **Particles are capped** at 400 on screen, the oldest going first, and a phone takes half.

### 10.7 Checklist

Drawn in Dotquill in the PR that adds their content: the 15 magic flowers (each with a working look of 2 frames and a glowing heart; ramp swaps only between colors of one kind), the Petal Apothecary, spreaders (copper and bloomsteel as ramp swaps), pools with a fill look of 3 frames, the Tending Wand, the Runic Table and 8 runes (one drawing, ramp swaps), livingwood and livingstone block sets with 3 top variants each, bloomsteel and thaumium ingots, nuggets and blocks (ramp swaps), the Essence Press, 12 essences (one drawing, ramp swaps), the cauldron with a bubbling look, bottles for potions, tonics and elixirs (two drawings, ramp swaps), the Lens of Inquiry and the scrying lens, the Research Desk, 12 aspect icons (UI), phials (one drawing, ramp swaps per aspect), jars with a fill look, the Alembic, the ritual altar and pedestals with an awake look, candles with a flame of 3 frames, the Enchanting Lectern with an open book of 2 frames, bookshelves and essence shelves, the enchanted page, armor (one drawing per slot, ramp swaps per material, travel boots drawn), six gems (one drawing, ramp swaps), the rarity borders (UI), 8 calling tools, 16 calling weapons (as ramp swaps and moved parts of existing weapons where they can be), 8 mantles (ramp swaps of outfits), the Calling Stones' awake looks; Wisteria Reach (new drawings, 10.2): the three rings' ground, walls and decor sets, wisteria trees in 3 shapes, crystal clusters, its crops and three flowers, three fish, four relics, eight creatures, the Bookwyrm, the Unraveled (up to 48 by 48, D-096), the Phial Sling, the aspect lock and well, the beam looks, the landmarks; Juniper, Quill and Wick; five weapons and three accessories of the island and three made with magic. Particle sprites: petal mote, sun spark, dew drop, bubble, steam wisp, glint, ink thread, page, shard (each 1 to 4 pixels, a few frames). Set pieces: section 10.3.

Every new sprite goes through the `azalea-pixel-art` skill and its self-review, and the owner reviews each ring of Wisteria Reach and each set piece in a preview (`pnpm art:preview`) before its row is merged.

## 11. Client

### 11.1 Screens and HUD

- **The Calling Stone screen:** the eight callings with their rank, XP bar, tool, perks, capstone and weapons; Choose. The HUD shows the active calling's icon beside the skills, and the capstone as a button (and a binding) once it is ready.
- **The Tending Wand:** a spreader picked, then its target, with the span as a ring and the line as it would be bound, pink when refused (the wire spool's flow, D-212). The network overlay gains Nectar. Aimed at, a flower says what it gives and how many of its kind crowd it, a pool how full its network is (D-251).
- **The pollen brush:** the use button on a flower brushes it (`brush`); a brushed flower glints until it is next picked.
- **The Petal Apothecary and the Runic Table:** recipe screens (D-166). A recipe that costs Nectar says what its pool holds (a pool's own network, the Runic Table's nearest pool within 6).
- **The cauldron:** the base and four slots in order, the stir count, and the brew book's marks for the base in the slots (green right, amber moved, grey none).
- **The Research Desk:** the Field Journal's entries, and the puzzle as a hex grid: pick an aspect from the points, then a hex (works with a finger, a mouse and a pad's focus); links shown between linked neighbors.
- **The ritual altar:** the list of rituals for its catalyst with what each lacks, and Begin. While it runs, the instability as a small dial (with the scrying lens, always).
- **The Enchanting Lectern:** the item, the shelves' power, three offers with their costs.
- **The bag's Fight tab** gains the armor slots and shows rarity borders, quirks and sockets on gear; a gem in hand on a socket sets it.
- **The atlas and minimap** show Wisteria Reach (D-306).

### 11.2 Zones

Wisteria Reach uses the zone restart of D-116 and the region sky of D-192.

## 12. Input on the three platforms

| Action | Keyboard and mouse | Touch | Gamepad |
|---|---|---|---|
| Bind a spreader | Wand in hand, click the spreader, then the target | Tap one, then the other | A on one, then A on the other |
| Scan | Lens in hand, click | Tap | A at the aim |
| Research puzzle | Click an aspect, then a hex | Tap an aspect, then a hex | D-pad to move, A to place, B to take back |
| Use a capstone | C, or the HUD button | The capstone button | Y held 400 ms (a tap still opens the bag, as View for build mode, D-091) |
| Load the Phial Sling | Use on a well | Tap a well | A on a well |

One new bindable action, `capstone` (protocol 86), in play mode only: C on a keyboard; on a pad the bag's button held, unless the player gives it a button of its own (D-246).

## 13. Acceptance tests

Numbered after v0.6's 297. S: sim unit test. H: host integration test. C: content validation. P: Playwright.

**Stage A, Callings**

298. S: choosing a first calling at a Calling Stone gives its tool and sets it active; switching keeps each calling's rank.
299. S: skill XP while a calling is active adds calling XP; a calling below the highest rank earns twice; an inactive calling earns nothing.
300. S: a capstone is refused below rank 8 and a second time in a day, and works again after 6:00; switching does not reset another calling's use.
301. S: a perk counts only while its calling is active.
302. S: the Mason's trowel fills only empty cells; raise fills a ghost only from the bag and chests within 16 tiles, into empty cells.
303. C: every calling has its tool, three perks, a capstone and two reachable weapons.

**Stage B, Florabinding**

304. S: a Dayblossom gives 2 a second by day and nothing by night or in rain; four within 2 tiles give 2 a second together.
305. S: a spreader binds within its span with a clear line and is refused past it and through a block; its cap limits the share.
306. S: a Harvest Daisy harvests ripe crops into its chest at the plain odds and stops when the chest is full, the crop staying ripe.
307. S: a Watering Lotus waters at each growth step while its share is above 0; a Growth Hyacinth shortens a stage scheduled while it works.
308. S: banked time runs a flower farm by event times, and a frozen zone counts no gap.
309. S: a pool turns an iron ingot into bloomsteel for 3,000; the Purifying Daisy turns a log beside it every 30 s and never one under a player.
310. S: the Verdant Conclave makes a verdant ingot and takes exactly its inputs.

**Stage C, Brewing and rituals**

311. S: a cauldron brew that matches gives its bottles and joins the world's brew book; a miss gives cloudy brews and the right marks.
312. S: an elixir is refused a second time for the same character; the Eclipse Tonic grows home's growing things one day and waits a week.
313. S: a ritual with something missing is refused with the list; with all there it takes its inputs and gives its output; a piece taken away pauses it and nothing is lost.
314. S: Juniper arrives once a magic flower has made Nectar.

**Stage D, Aspectry**

315. C: every item read by the Alembic, a scan or an infusion has aspects, every compound's parents exist, and every entry's puzzle is solvable.
316. S: a first scan gives its points once per character; a second answers `already_known`.
317. S: a research layout that joins the ends is accepted and spends its points; a wrong one spends nothing.
318. S: an infusion's instability follows mirrored pairs, candles and Arcana; a wobble never takes or breaks anything; the Arcanist's capstone sets it to 0.
319. S: a Shared Note teaches its entry to whoever reads it.
320. S: Quill arrives once 10 things have been scanned, and Wisteria Reach can then be sailed to.

**Stage E, Enchanting, armor, rarity and gems**

321. S: the lectern's offers are the same for the same item, character and shelves until an enchant is taken; essence shelves lean the family; power bands cap the level.
322. S: a fourth enchant is refused; Wick lifts an enchant onto a page that the lectern puts on another item.
323. S: armor in its slot adds its defense and effects; the character's look does not change.
324. S: a found weapon rolls the same rarity for the same character and chest, crafted gear never rolls, and quirks never touch attack, cooldown, crit or defense.
325. S: a gem sets into a free socket and Odette's service gives it back.

**Stage F, Wisteria Reach**

326. S: an aspect lock opens to its aspect, or a compound's to both parents within 4 s; a room of locks is solved when all are open.
327. S: a brew room is solved by its recipe brewed in its cauldron, and Wick is freed by it, moves in at the next 6:00, or waits while the cap is full.
328. S: the Unraveled's strands unravel to their aspects; with three unravelled it is dizzy; soothed, it gives its trophy and the Loose Thread once to each character.
329. C: Wisteria Reach walks from its dock to every area and dungeon room, Wick's room included, with only what it and the Blooms before give, and has at least 20 areas, 4 landmarks, 3 camps, 6 puzzles, a relic set and three dungeon floors.

**Stage G, Capstones and the bud**

330. S: the flower-powered farm counts Harvest Daisy harvests with no Torque or Spark piece within 16 tiles.
331. S: the Thaum Core's infusion needs the Loose Thread and the verdant ingot, and the Aspectry chapter's capstone counts it with the Unraveled soothed.
332. S: the first bud opens at the 6:00 after four Canopy chapter capstones are claimed, once.
333. S: the scripted solo run goes on from both v0.6 capstones: a flower farm of 50 Harvest Daisy harvests, a brew from a hint, the Verdant Conclave, thaumium by infusion, an enchant, three callings switched and a capstone used, Wisteria Reach explored with Wick freed and the Unraveled soothed with Assist off, the Thaum Core and the first bud.
334. C: every magic piece, calling tool and glowing block of Wisteria Reach declares a light; every natural block of the island has 3 or 4 top variants; every room of the island names a decor set, and its map can still be finished with the decor placed; every set piece of 10.3 is in the atlas.

## 14. Performance checks

- A Nectar network of 100 flowers and 20 spreaders solves in under 1 ms after a change.
- 60 functional flowers working keep the tick under budget and add no per-tick work between their events.
- `checkPuzzle` on a full grid and `lecternOffers` each run in under 0.2 ms.
- An infusion with the most wobbles adds under 0.5 ms to its tick.
- The draw calls stay under 60 at 1920x1080 and a mid-range phone holds 60 fps with a ritual, a flower farm and the Unraveled's fight on screen (10.6).
- Building Wisteria Reach's zone (about 55 areas and rooms) takes under 10 ms.
- The load island gains a flower farm (40 magic flowers, 8 spreaders, a pool, 6 functional flowers over a field of 40 crops) and a ritual circle that runs an infusion every game hour.

## 15. Build order

One PR each, in this order. Each stage ends with a deploy that is fun on its own. Art is drawn in the PR that adds its content.

| # | Stage | PR | Contains | Passes |
|---|---|---|---|---|
| 0 | A Callings | Content and sim | `CallingDef`, the eight callings, ranks, XP, perks, capstones, tools, the stones awake, the Callings chapter, the Arcana skill | 298 to 303 |
| 1 | | Client | The Calling Stone screen, the HUD's calling and capstone, the tools' uses on screen (1a: the screen, the HUD, the `capstone` action and the moments; 1b: the tools, the compass and the carts perk, D-246, D-247) | |
| 2 | B Florabinding | Content | Magic flowers, the apothecary, spreaders, pools, the wand, runes, livingwood, livingstone, bloomsteel, Juniper, the four wildflowers, the chapter's Florabinding quests, sprites (D-248) | |
| 3 | | Sim and host | The Nectar network, bindings, crowding, functional flowers, pool recipes, the Purifying Daisy, Juniper's arrival (3a: the network, generating flowers, spreaders, pools, the daisy, Juniper, D-249; 3b: functional flowers, mutations, mending, the pollen brush, D-250) | 304 to 309, 314 |
| 4 | | Client | Bursts drawn, the wand, the Nectar overlay, the flowers' screens, the pollen brush (D-251) | |
| 5 | C Brewing and rituals | Content and sim | The press, essences, the cauldron, brews, the brew book, the ritual circle and its rituals, the Verdant Conclave (5a: the press, essences, reagents, the cauldron, brews, the brew book, Juniper's services and the chapter's Brewing quests, D-252; 5b: the ritual circle, its rituals, the Verdant Conclave, the Font key and the ritual quests, D-253; the Rite of Mending waits for Order phials in row 7) | 310 to 313 |
| 6 | | Client | The cauldron screen with marks, the altar screen, ritual and wobble effects (one PR, D-254: the cauldron and its brew book tab, the altar and the Font key's list, drinking and throwing, the brewing and ritual moments as engine particles; the wobbles come with infusion's client, row 8) | |
| 7 | D Aspectry | Content and sim | Aspects, item aspects, the Lens, the desk and the puzzle, entries, Shared Notes, the Alembic, jars, infusion, thaumium, its tools, travel boots, the hungry chest, the warded door, Quill | 315 to 320 |
| 8 | | Client | The scan, the puzzle screen, the scrying lens, jars and the alembic on screen (8a: the scan and its prompt, the Research Desk and its puzzle, the Field Journal, Shared Notes and Quill's services, D-257; 8b: jars, the Alembic, infusion on the altar screen with its instability, the wobbles and a brew used from the bag) | |
| 9 | E Gear | Content and sim | The lectern, shelves, enchants, armor, rarity, quirks, gems, sockets, the weapons made with magic, the calling weapons (9a: the lectern, shelves, the 18 enchants, armor, travel boots and the chapter's lectern quests, D-259; 9b: rarity, quirks, gems, sockets and Odette's unset; 9c: the calling weapons left, the weapons made with magic, the phial belt, the ring of the garden and thaumium tools, D-261; 9d: the hungry chest, the warded door and the wrench's pick-up; Wick's page waits for Wick in row 11) | 321 to 325 |
| 10 | | Client | The lectern screen, the armor slots, rarity borders, sockets (10a: the armor slots and defense, rarity frames, the lines of enchants, quirks and sockets, setting a gem from the bag and Odette's unset naming its gems, D-263; 10b: the lectern screen, the wrench's lift on the break button, the hungry chest and the warded door on screen, D-264) | |
| 11 | F Wisteria Reach | Island and dungeon | The surface, landmarks, camps, champions, resources, the three floors, its pieces, the Bookwyrm, the Phial Sling, Wick, the Unraveled, weapons and accessories, the Wisteria chapter (11a: the island, its dungeon, creatures, items, crops, fish, Wick and the chapter as content, the walker's aspect and brew checks, aspect wells, locks by hand, reagent shelves and the brew room that frees Wick, D-265; 11b: the Phial Sling's shots and loading, compound locks to two parents, the Bookwyrm's bells, the crystal mite and thread wisp and the Unraveled's strands, D-266; 11c: Wick's services and the enchanted page, D-267) | 326 to 329 |
| 12 | | Client | Its pieces, the strands and the boss bar, the sling's shots (12a: the pieces' marks and prompts, the sling's loaded aspect and shots, the strands, the bells, Wick's jar, the Light shot's lamp and the phial belt, D-268; 12b: the Reach's look, its top variants, dim rings and dungeon, ambient air, scatter decor and sky, D-269) | |
| 13 | G Capstones | Capstones and the bud | The Florabinding and Aspectry chapters' capstones, the Thaum Core, the bud (one PR, D-270: the `capstone` mark on quests, the Thaum Core's infusion and the Aspectry capstone, the flower-powered farm's count with no machine near, the bud at 6:00 with its quest, satchel, plot cap, Azalea look and moment, and the `thaumcore` and `bud` dev presets; ducts into jars and the loading perks wait, D-245) | 330 to 332 |
| 14 | Wrap-up | | Load checks, the solo run from both v0.6 capstones, balance pass, changelog, the owner's visual review of each ring and set piece (14a: the performance checks of section 14 with the load island's farm and circle, and test 334, D-271; 14b: the solo run, which found two gaps fixed with it, the balance pass and the changelog, D-272) | 333, 334, section 14 |

Rows will split when they are built, as in v0.4 to v0.6; the island is likely two or three PRs and Aspectry two. About 25 to 30 PRs in all.

All rows are built (PRs #273 to #306). What is left for done (section 16) is the owner's: the visual review of each ring and set piece, the playtests on the live site and the Android build, the phone check of section 14, the drawings and bakes listed in section 17, and opening the v0.8 hardening pass.

## 16. Definition of done

All acceptance tests pass in CI. The owner has reviewed every ring of Wisteria Reach and every set piece in preview and in play (10.7). The solo check (the scripted run from both v0.6 capstones) and a playtest succeed on the live site and on the Android test build, solo and with four players, one of them in a local world with the network off. `CHANGELOG.md` and the decisions log are updated. The v0.8 hardening pass is opened.

## 17. Open after this spec

- Names and lines of Juniper, Quill, Wick, the Bookwyrm and the Unraveled (drafts for the owner).
- Where the festivals not yet built go: Lantern Night (summer 12), Hollow Eve (autumn 14), Frostlight (winter 6) and Starfall (winter 13). Hollow Eve would suit v0.8 or v0.9 (Deep Magic); Starfall belongs with Stargazing (v0.9).
- Whether the Bloom shower should be able to wake a crop that is resting out of season (it does not, as written: rule 5 holds either way, but it would be generous).
- Whether gems get grades (chipped, plain, flawless) and cutting in a later combat pass.
- Whether calling titles should show on the minimap and in the players list.

### Art waiting for Dotquill and pixelfx

Dotquill and pixelfx were not at hand while these rows were built, so each sprite below is a ramp swap of an existing sprite standing in for the drawing section 10 asks for. Each is replaced by its drawing, under the same id, when the tools are back.

| Sprite | Stands in for | What the drawing should be |
|---|---|---|
| `item.stone_hammer@wrench` | the Wrench | a small steel wrench with a warm grip, glowing faintly at the jaw |
| `item.wood_shovel@pollen_brush` | the Pollen brush | a soft round brush on a short handle, petal bristles dusted with glow pollen |
| `item.glass_lens@scrying` | the Scrying lens | a monocle lens in a thin gold rim, its glass tinted petal with a glint |
| `item.lantern@font_key` | the Font key | a long key whose bow is a little font of petal light |
| `item.lantern@bell` | the Shepherd's bell | a brass bell on a wooden handle with a warm ribbon |
| `item.stone_sickle@knife` | the Chef's knife | a broad kitchen knife, steel blade and a wooden handle |
| `item.glass_lens@compass` | the Compass | a round brass compass with a sky-blue needle |
| `item.stone_shovel@trowel` | the Trowel | a pointed steel trowel with a wooden handle |
| `ui.skill.engineering@calling` and the seven other `ui.skill.*@<calling>` icons | the eight calling icons | one icon per calling in its school color: a gear, a flower, an eye, a heart, a bell, a pot, a compass rose, a brick |
| `ui.skill.friendship@arcana` | the Arcana skill icon | a small open book with a glowing rune |
| `te.waystone.awake@calling` | the Calling Stones awake | the stone's carving lit in the top tones of `glow`, three looks for the three stones |
| `item.gale_cutlass@spanner` | the Spanner blade | a short blade with a spanner's open jaw at the tip, steel with a copper grip |
| `item.stone_hammer@arc` | the Arc hammer | a heavy steel hammer whose head crackles with glow sparks |
| `item.gale_cutlass@saber` | the Wayfarer's saber | a curved traveller's saber, sky-blue cord on the hilt |
| `item.gale_longbow@compass` | the Compass bow | a skysilver-tipped bow with a small compass set in the grip |
| `item.bloom_staff@crook` | the Rancher's crook | a shepherd's crook of pale wood, wool wound under the hook |
| `item.reed_bow@herding` | the Herding sling | a wool and linen sling with a bell on its cord |
| `fx.calling_awaken` (not in the atlas yet) | the creature shockwave at our feet, scaled up, with two rings of engine glints (row 1a, D-246) | the set piece of 10.3, baked from pixelfx in the calling's own color |
| `fx.capstone_burst` (not in the atlas yet) | the same shockwave and glint rings (row 1a, D-246) | the set piece of 10.3, one bake recolored per calling |
| `item.stone_hammer@mallet` | the Mason's mallet | a squat wooden mallet banded with stone |
| (none yet) `fx.calling_awaken` | the set piece when a stone takes a first calling | pixelfx bake, recolored per calling (10.3) |
| `crop.<flower>.bloom@<name>` for the 15 magic flowers (`@dayblossom`, `@nightshadelily`, `@raindrinker`, `@windchimeiris`, `@emberpetal`, `@sweettooth`, `@thunderbell`, `@tillertulip`, `@wateringlotus`, `@growthhyacinth`, `@harvestdaisy`, `@magnetmarigold`, `@feedingfern`, `@lanternlily`, `@purifyingdaisy`) | the 15 magic flowers, as items and pieces | each its own flower with a glowing heart in the top tones of its ramp and a working look of 2 frames (10.1) |
| `item.<flower>@<name>`, `item.<flower>_seeds@<name>` and `crop.<flower>.bloom@<name>` for rimebell, stormwort, duskpetal and windwisp | the four new wildflowers (D-248) | a frost-pale bell, a grey storm cup, a dark dusk poppy and a sky-blue windblown daisy, each with its seeds |
| `te.birdbath.idle@apothecary` | the Petal Apothecary | a stone basin brimming with petal-pink water, a few petals floating |
| `te.garden_lantern.idle@spreader` and `@bloomspreader` | the copper and bloomsteel spreaders | a small flower-cup on a stand that sends bursts, copper and bloomsteel as ramp swaps of one drawing |
| `te.fountain.idle@pool` and `@livingpool` | the stone and living pools | a round pool of Nectar with a fill look of 3 frames, in cobblestone and in livingstone |
| `item.bloom_staff@wand` | the Tending Wand | a slim livingwood wand with a petal bud at the tip |
| `te.grafting_bench.idle@runic` | the Runic Table | a livingwood table with a carved livingstone slab and a glowing chisel |
| `item.ember_crystal@rune<rune>` for the eight runes | the eight runes | one carved livingstone rune drawing, ramp swapped per rune |
| `block.heartwood_log.top@livingwood` (and `.front`), `block.heartwood_planks.top@livingwood`, `block.cobblestone.top@livingstone`, `block.bricks.top@livingstone` and their items | livingwood and livingstone block sets | pale green-grained wood and smooth pale stone, each with 3 top variants (10.2), with slabs and stairs |
| `item.ingot@bloomsteel`, `item.nugget@bloomsteel`, `item.metal_block@bloomsteel`, `block.iron_block.top@bloomsteel`, the `@bloomsteel` parts and `item.stone_<tool>@bloomsteel`, `item.part.handle@livingwood` | bloomsteel and its tools | ramp swaps are what the spec asks for here; the block may want a vine worked into its face |
| `item.glass@nectar`, `item.ingot@nectarcopper` | nectar glass and nectar copper | ramp swaps, with a glint in the top tone |
| `item.chart@herbarium` | the Tender's herbarium | a thick book of pressed flowers tied with ribbon |
| `char.outfit.*@juniper` | Juniper | the apothecary's own outfit: an apron of pockets with sprigs in them |
| `fx.glint@nectar`, `@ash`, `@sun`, `@dew`, `@chime` (row 4) | the petal mote, grey mote, sun spark, dew drop and wind chime of 10.4 | each its own 1 to 4 pixel particle of a few frames: a petal, a grey fleck, a spark, a falling drop, a ringing chime |
| `item.poison_flask@essence<type>` for the twelve essences | the essences (row 5a) | a small stoppered vial per flower type, its liquid in the type's own ramp, one drawing ramp swapped |
| `fx.brew_done` (not in the atlas yet) | the creature shockwave over the cauldron with rings of `fx.glint` and `fx.glint@dew` (row 6, D-254) | the set piece of 10.3, a bloom of the brew's own color out of the cauldron |
| `fx.ritual_rise` (not in the atlas yet) | the shockwave scaled to the circle with two rings of `fx.glint@nectar`, and motes from each pedestal to the altar (row 6, D-254) | the set piece of 10.3, a column of petal light rising from the altar |
| `fx.glint@dew` and `fx.glint@ash` as brew bubbles and steam (row 6) | the bubbles of a stirred brew and its steam | a round bubble that pops and a soft curl of steam, each a few frames |
| `item.poison_flask@<brew>` for the twenty brews, `@bottle` and `@cloudy` | potions, splash tonics, elixirs, the Eclipse Tonic, the empty bottle and the cloudy brew (row 5a) | a round potion bottle, a squat splash flask with a wick and a tall elixir phial, each recolored per brew; a clear empty bottle; a murky grey brew |
| `te.press.idle@essence` and `.working@essence` | the essence press (row 5a) | a small wooden screw press with a glass dish under its spout, dripping essence when working |
| `te.pot.idle@cauldron` | the cauldron (row 5a) | an iron cauldron on three feet, a glowing brew and a stirring paddle, with a stirring look of 2 frames |
| `item.dust@ash`, `item.dust@glowmoss` | ash and glow moss (row 5a) | a grey heap of ash and a tuft of moss with glowing tips |
| `te.birdbath.idle@altar` | the ritual altar and its item (row 5b) | a livingstone altar with a petal-lit bowl and runes round its foot, with a working look of 2 frames while a ritual runs |
| `te.birdbath.idle@pedestal` | the pedestal and its item (row 5b) | a slim livingstone pillar with a livingwood dish on top that shows what lies on it |
| `item.poison_flask@verdant` | the verdant blend (row 5b) | a round flask swirling with all twelve essences' colors |
| `item.ingot@verdant` | the verdant ingot (row 5b) | a green-gold ingot with a vine pattern and a glint, the school's capstone product |
| `fx.nectar_bloom` (not in the atlas yet) | the creature shockwave and a ring of petal glints when a pool brims over (row 4, D-251) | the set piece of 10.3, baked from pixelfx in `petal`, `leaf`, `glow` |
| the magic flowers' working looks (row 4) | a working flower is shown by its light, its breath and its particles alone | the second look of 2 frames each flower has in 10.7, its heart lit |
| the pools' fill looks (row 4) | a pool's fill is told when it is aimed at, and its light goes out when it is empty | the 3 frame fill look of 10.7 |
| `item.plank_slab@livingwood`, `item.plank_stairs@livingwood`, `block.plank_slab.front@livingwood`, `item.cobble_slab@livingstone`, `item.cobble_stairs@livingstone`, `block.cobble_slab.front@livingstone` | livingwood and livingstone slabs and stairs (row 3a) | ramp swaps of the livingwood and livingstone drawings once those are drawn |
| `item.glass_lens@inquiry` | the Lens of Inquiry (row 7a) | a brass-rimmed lens on a short handle, its glass tinted in `petal`, with a glint |
| `te.grafting_bench.idle@desk` and its item | the Research Desk (row 7a) | a writing desk with an open journal of hexes, an inkpot and a lens on a stand |
| `item.linen@paper` | paper (row 7a) | a small stack of cream sheets |
| `item.poison_flask@ink` | ink (row 7a) | a squat inkpot with a quill in it |
| `item.chart@note` | the Shared Note (row 7a) | a folded page with a few hexes sketched on it, tied with string |
| `item.chart@notebook` | the Tender's notebook (row 7a) | a worn notebook with hexes in its margins and a pressed flower between the pages |
| `char.outfit.*@quill` | Quill | the scholar's own outfit: an ink-stained coat with a pocket of quills |
| `fx.research_solved` (not in the atlas yet) | the creature shockwave at the desk with a ring of `fx.glint` (row 8a, D-257) | the set piece of 10.3, in the entry's aspects |
| `te.kiln.idle@alembic`, `te.kiln.working@alembic` and its item | the Alembic (row 7b) | a copper still on a little stand, a bulb and a coiled glass neck dripping into a phial |
| `te.crucible.empty@jar` and its item | the aspect jar (row 7b) | a stout glass jar with a cork, its fill shown in the aspect's ramp |
| `te.torch.idle@candle` and its item | the candle (row 7b) | a short cream candle in a brass dish |
| `item.poison_flask@phial<aspect>` (12) | the phials (row 7b; Craft's stand-in is in `skin`, since its own `wood` is the cork's) | a small stoppered phial per aspect, its liquid in the aspect's ramp |
| `item.ingot@thaumium` | the thaumium ingot (row 7b) | an ingot with a faint violet sheen and a rune scratched in it |
| `ui.aspect.<aspect>` (not in the atlas yet) | each aspect's phial, `item.poison_flask@phial<aspect>`, on the puzzle, the scan, the journal and a jar's lid (rows 8a and 8b, D-257, D-258) | a 10 by 10 icon per aspect in its ramp: a stone, a drop, a flame, a feather, a spark, a shadow, a leaf, a sprout, a gear, a grain, a hand tool, a heart |
| `fx.wobble` (not in the atlas yet) | a ring of `fx.glint`, `fx.glint@nectar` or `fx.glint@ash` at the altar, motes round the pedestals for a swap, `fx.puff` and a rising mote over our head for a hat, `fx.puff` for a daisy (row 8b, D-258) | sparks, a floating hat and a puff for a daisy, as engine particles |
| `te.menu_board.idle@lectern` | the Enchanting Lectern (row 9a) | a livingwood lectern with an open book whose pages glow in `glow` and `sky`, with a working look while it has offers |
| `te.rustic_shelf.idle@books` | the bookshelf (row 9a) | a heartwood shelf packed with books of mixed spines |
| `te.cloud_shelf.idle@essence` | the essence shelf (row 9a) | a livingwood shelf of small essence vials that shows the essence it holds |
| `item.flower_crown@<material>` for wool, copper, iron, skysilver, bloomsteel and thaumium | the six hats (row 9a) | one cap drawing, recolored per material by ramp swap (5.8) |
| `item.moth_silk_wrap@<material>` for the six materials | the six coats (row 9a) | one coat drawing, recolored per material by ramp swap |
| `item.cloud_boots@<material>` for the six materials (thaumium's is the travel boots) | the six pairs of boots (row 9a) | one boots drawing, recolored per material; the travel boots with a little wing at the heel |
| `item.ember_crystal@<gem>` for ruby, sapphire, amethyst, emerald, topaz and opal | the six gems (row 9b) | one faceted gem drawing with a glint in the top tone, recolored per gem by ramp swap |
| `item.gale_cutlass@thorn`, `item.bloom_staff@bouquet`, `item.ivy_stiletto@ink`, `item.bloom_staff@prism`, `item.stone_hammer@mace`, `item.gale_longbow@kindred`, `item.gale_cutlass@cleaver`, `item.poison_flask@pepper`, `item.ivy_stiletto@chisel` | the nine calling weapons left (row 9c) | the thorn rapier, bouquet staff, ink dagger, prism orb, hearth mace, kindred bow, cleaver, pepper flask and Mason's chisel, each its own drawing or a moved part of a weapon |
| `item.gale_cutlass@bloomsteel`, `item.gale_longbow@nectar`, `item.bloom_staff@thaumium` | the weapons made with magic (row 9c) | a bloomsteel sword on a livingwood grip, a livingwood bow strung with Nectar, a thaumium focus with a violet heart |
| `item.feather_sash@phial`, `item.thistle_ring@garden` | the phial belt and the ring of the garden (row 9c) | a belt of little phials, a ring of woven leaves round a seed |
| `item.part.<part>@thaumium`, `item.stone_<tool>@thaumium` | thaumium parts and tools (row 9c) | the tool parts and tools recolored to thaumium's violet ramp |
| `te.wood_chest.closed@hungry`, `te.wood_chest.open@hungry`, `item.wood_chest@hungry` | the hungry chest (row 9d) | a chest with a little mouth of a lid and a violet glow inside |
| `te.door.closed@warded`, `te.door.open@warded`, `item.door@warded` | the warded door (row 9d) | a stone door carved with a ward that glows when it opens |
| `ui.hotbar_highlight@fine`, `@rare`, `@wondrous` | the rarity borders (row 10a, D-263) | a frame per rarity drawn for the slot, with a little flourish at the corners that grows with the rarity, wondrous with a shimmer of 2 frames |
| `fx.glint` over an enchanted icon (row 10a) | the slow glint across an enchanted thing (10.4) | a diagonal glint of a few frames, recolored to the strongest enchant's family |
| `fx.enchant_take` stand-in (row 10b, D-264) | the creature shockwave and a ring of `fx.glint` at the lectern | baked from pixelfx, recolored to the enchant's family |
| hungry chest and warded door moments (row 10b) | a mote of `fx.glint` into the chest, the shockwave at a door that opens | a small gulp of the chest's lid and a ward rune drawn in Dotquill |
| `block.meadow_turf.top@reach`, `block.grass.front@reach`, `block.standing_stone.*@reach` and `@hedge`, `block.heartwood_log.*@wisteria`, `block.meadow_turf.top@glowmoss`, `block.grass.front@glowmoss`, `block.cracked_burrow.*@shelf`, `block.copper_ore.*@geode` and `@tendersink` (row 11a) | Wisteria Reach's ground, spire rock, hedges, wisteria logs, glow moss, cracked shelves, geodes and ink stone | the three rings' own ground, walls and decor sets (10.2): petal-dusted turf with 3 to 4 top variants, pale crystal rock, clipped wisteria hedges, twisting violet-barked logs with hanging blooms, glowing moss, a split bookshelf, a geode with crystal faces, a vein of deep blue ink stone |
| `block.vault_floor.top@archive`, `@distillery`, `@knot`, `block.vault_wall.*@<floor>` and `block.heartwood_planks.front@<floor>` (row 11a) | the floors and walls of the Archive of Petals, the Distillery and the Knot | parquet and shelved walls of books, copper-tiled floors with stills set in the walls, a floor of woven thread with knotted walls |
| `creature.firefly@papermoth` and `@inkmother`, `creature.pollen_puff@inkling`, `creature.thistle_imp@bramble` and `@thornking`, `creature.puffbun@toadstool`, `creature.shellbug@crystal` and `@shardback`, `creature.gust_sprite@thread`, `creature.snapdragon@owl`, `creature.kitten@fox` (row 11a) | the eight creatures of the Reach and its three champions | a folded paper moth, a blot of ink with eyes, a bramble sprite, a hopping toadstool, a crystal mite, a wisp of loose thread, an owl with mirror eyes, a fox with a lantern tail; the Inkmother, the Thornking and the Shardback larger and crowned |
| `creature.old_prickle@bookwyrm`, `creature.mycelial_mother@unraveled` (row 11a) | the Bookwyrm and the Unraveled | a long book-scaled wyrm that hides in the shelves; a great knot of aspect threads in six colors, up to 48 by 48 (D-096) |
| `crop.strawberry.stage4@inkberry`, `crop.bean.stage4@prismpea`, `crop.bluebell.bloom@moonbell`, `crop.poppy.bloom@shadowcap`, `crop.daisy.bloom@arcanum` and their items and seeds (row 11a) | the Reach's two crops and three flowers | ink berries on a low bush, prism peas in shimmering pods, a moon-white bell, a dusky cap of a poppy, a violet rare daisy |
| `item.fish@lilackoi`, `item.fish@prismtrout`, `item.fish_long@inkeel` (row 11a) | the three fish | a lilac koi, a trout with scales of every color, a dark eel |
| `item.chart@catalogue`, `item.clay_pot@lidless`, `item.daisy@pressed`, `item.glass_lens@cracked` (row 11a) | the four relics | the Tender's seed catalogue, a lidless jar, a pressed flower, a cracked lens |
| `item.seed_sling@phial`, `item.burrow_map@wisteria`, `item.poison_flask@tendersink` and `@waking`, `item.silk@loose`, `item.great_puffbun_trophy@unraveled` (row 11a) | the Phial Sling, the map, the Tender's ink, the waking draught, the loose thread and the Unraveled's spool | a sling with a phial pouch, a map of the study, an inkpot of deep blue, a pale gold draught, a shining thread, a wound spool |
| `item.thistle_knives@quill`, `item.twig_blade@briar`, `item.sprout_staff@geode`, `item.book_of_breezes@petals`, `item.gale_cutlass@whip`, `item.puff_charm@moonmoth`, `item.thistle_ring@briar`, `item.ember_crystal@spire` (row 11a) | the island's five weapons and three accessories | the Inkmother's quill, the Thornking's briar, the geode staff, the book of petals, the loose thread whip; the moonmoth brooch, the briar band, the spire shard |
| `te.gust_door.*@aspectlock`, `te.birdbath.idle@aspectwell`, `te.pantry.idle@reagent`, `te.sun_window.idle@wellflower`, `te.turning_statue.*@spreader`, `te.light_crystal.idle@bloomdoor` and `@bloomdoorlit`, `te.bellflower.*@crystal` and `@shelf`, `te.burrow_hole.idle@fairyring` (row 11a) | the aspect lock and well, the reagent shelf, the Nectar beam pieces, the crystal and shelf bells and the fairy ring | a door of woven light in its aspect's ramp, a stone well of glowing phial liquid, a shelf of jars, a flower that throws a beam, a turning spreader on a stand, a door of petals that blooms open, a ringing crystal, a bell on a bookshelf, a ring of glowing mushrooms |
| `ui.mural.rootcellar@reach` (row 11a) | the Tender's Study mural | five panels of the Tender's garden of books, the threads coming loose and wound again |
| `char.outfit.*@wick` (row 11a) | Wick | the chandler's own outfit: a wax-spotted apron over a warm coat, a candle stub behind the ear |
| the Reach's landmarks and scatter decor (row 11a) | the plain blocks and pieces of the map | the Floating Library, the star-glass domes, the hedge maze, the Witch's Hollow and the Spire's Crown drawn as set dressing, and decor placed by the map's seed (D-242) |
| `item.chart@page` (row 11c) | the enchanted page | a single page with a gold-lit enchant written across it |
| `te.light_crystal.idle@phiallamp` (row 12a) | the lamp a shot of Light leaves at home | a small floating bulb of `glow` light with a petal flicker, a few frames |
| Wick's bell jar (row 12a, D-268) | an outline and a pane in the sky ramp drawn by the engine over the dozing captive | a glass bell jar with a wooden base and a knob, light catching its curve |
| the aspect, reagent and strand marks (row 12a) | each aspect's phial and each reagent's item sprite over its piece, and round the Unraveled | the 10 by 10 aspect icons of `ui.aspect.<aspect>` once drawn; the strands as glowing threads in each aspect's ramp |
| `fx.bookwyrm_rise`, `fx.unravel` (not in the atlas yet, row 12a) | the creature shockwave with a ring of `fx.glint@ash` pages, and with rings of `fx.glint` and `fx.glint@nectar` | the set pieces of 10.3 |
| page particle (row 12a) | `fx.glint@ash` rising from the shelf bells near a hiding Bookwyrm | a page of 3 or 4 pixels that flutters, a few frames |
| `block.grass.top@moonmoss` and `.2`, `.3` (row 12b) | the fairy wood's moonmoss, three looks | moonmoss with petal litter and toadstool rings, 3 or 4 looks (10.2) |
| `block.grass.top@geode` and `.2`, `.3` (row 12b) | the spire's geode floor, three looks | a faceted geode floor in `sky` and `petal`, 3 or 4 looks |
| the Reach's decor (row 12b) | `item.linen@paper`, `crop.bluebell.bloom@moonbell` and `@lanternlily`, `crop.clover.bloom@feedingfern`, `crop.poppy.bloom@shadowcap`, `item.ember_crystal@spire`, `@amethyst`, `@sapphire`, `@opal` scattered on the ground | each ring's decor set of 10.2: fallen pages, potted herbs, glowcaps in 3 sizes, ferns, crystal clusters in 4 looks |
| the Reach's air (row 12b) | `fx.glint` and its `@sun`, `@chime`, `@nectar`, `@dew`, `@ash` looks as petals, fireflies, glints, pages and threads | the particle sprites of 10.7: petal mote, glint, page, ink thread |
| `item.ember_crystal@thaumcore` | the Thaum Core (row 13) | a small violet core of every aspect's light, caged in thaumium bands |
| `item.satchel_fine@radiant` | the radiant satchel (row 13) | the satchel stitched in gold thread, glowing at its seams |
| `te.azalea.petal3@bud` | the Azalea with Canopy's first bud (row 13) | the three-petal Azalea with one new closed bud beside the petals, its tip lit in `glow` |
| `fx.bud_open` (not in the atlas yet) | the creature shockwave at the Azalea, scaled up, with a ring of `fx.glint` and a ring of `fx.glint@nectar` and a soft flash (row 13, D-270) | the set piece of 10.3, baked from pixelfx in `petal`, `glow`, `leaf` |
| `fx.infusion_done` (not in the atlas yet) | an infusion ends with the ritual's done moment, the creature shockwave and rings of `fx.glint` at the altar (row 6, D-254) | the set piece of 10.3, in `glow`, `ink` and the aspects' colors |
| `block.grass.top@reach` and `.2`, `.3` (row 14a) | the garden's soft lawn, three looks (test 334) | a petal-flecked lawn with fallen wisteria, 3 or 4 looks (10.2) |
| the Distillery's and the Knot's decor (row 14a) | `item.poison_flask@bottle`, `@cloudy` and `@essencesolar` in the Distillery, `item.silk@loose` in the Knot | spilt bottles and drips of brew, and loose colored threads (10.2) |

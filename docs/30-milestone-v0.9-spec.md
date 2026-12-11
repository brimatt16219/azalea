# 30. Milestone v0.9 "Deep Magic": Build-Ready Spec

Prerequisite: v0.8 "Living Things" is merged (`29-milestone-v0.8-spec.md`). This spec follows the same layout and only describes what v0.9 adds or changes. Anything not mentioned works as in v0.8.

Status: **hardened draft, waiting for owner approval.** Nothing in here is built until this document is merged. Section 1 lists the calls the owner should look at first. The ones marked **owner** were answered by the owner in the hardening pass (2026-12-10).

All numbers are starting values. They live in `packages/content/src/balance.ts` (rules) or in content definitions (per glyph, constellation, perk, charm, rune, ritual, golem body, familiar, effect, villager, island, creature), never inline. Villager names, personalities, likes and lines are drafts for the owner to rewrite, as in v0.4 to v0.8.

## Goal

Deep Magic finishes Canopy's Magic side and makes the whole game beautiful.

It opens with **Light and Life**, a stage of its own that goes back over everything built since v0.1. Every weapon, attack, creature, boss, block, festival, event and sky gets effects baked from **pixelfx** at Azalea's own scale and locked to the palette. Blocks glint, drip, smoke and sparkle, kick up dust underfoot and burst in their own colors when broken. Rain splashes on tops and snow settles in winter. The night sky becomes a showpiece. Every drawing still standing in as a ramp swap from v0.7 and v0.8 is drawn for real.

Then come four schools:

- **Heartcraft** gives of yourself, gently. Vitality comes from a heart given at the Font (it grows back), sap tapped from the Heartwood Tree, and barn animals resting by a Hearth Totem. The **Vitality Font** grows in rings of runes from tier 1 to tier 5, makes the sapstone tablets the school crafts with, and fills each character's own **Wellspring** through a bound orb. **Charms** draw on it while active. **Lasting rituals** laid in stone patterns grow crops, call fair weather or open the sky for days. **Sapsteel** armor learns from what its wearer does.
- **Stargazing** happens at night, and nights are longer now. With a Looking Glass a player **traces constellations** among the stars. Seven bright ones can be **attuned**, each with its own small perk web fed by everything its character does. **Starlight** gathers in collector crystals and lightwells and travels in lens beams to altars, pedestals and the iron ore it turns to starmetal. Rock crystals have stats a player grows and cuts. Mantles carry a constellation on their wearer's back.
- **Spellweaving** composes spells from **glyphs** at the Scribe's Table: a form, effects, and augments for each effect. A spell is paid from each character's own **Aether**. A combat spell goes in a **focus** that fights from a weapon slot like any weapon. A utility spell goes in a **spellbook** that the use button casts like a tool. **Spell turrets** cast by signal or timer.
- **Golems** are built from a body and a core, powered by Nectar, Vitality or Starlight. They live at a bench and walk the island to work the areas their marker flags show: harvesting, planting, watering, chopping, feeding, carrying, crafting, building blueprints, or guarding in a dungeon. **Familiars**, echoes of creatures a player has soothed many times, follow beside a pet with a perk and a small trick.

**Starwatch** drifts in the Home Skies once Astra lives on the island. A ruined golem workshop stands by its dock, a heartwood grove fills its middle and a stargazer's observatory crowns its height. Under the observatory lie three floors:

- **the Clockwork Halls**, where the clockmaker **Otis** is stuck in a stopped clock tower;
- **the Root Galleries**, where sap runs through the grove's roots;
- **the Star Vault**, where **the Fallen Star** waits, a homesick star that crashed long ago and grew crystals around itself.

**Done when (roadmap):** a player has an attunement and a custom spell they use daily, and a golem crew maintains a farm. Target length of what v0.9 adds: **40 hours or more alone** (owner), less with friends. About a sixth of it is on Starwatch, and the Light and Life stage adds no play time but touches every hour of it.

The owner chose (2026-12-10):

- **Scope:** 40 hours or more; a night-sky observatory island with a dungeon, a fallen star Keeper and a rescued clockmaker; rescued villagers outside the cap; Starfall, Hollow Eve, the Nectar Dynamo and golem program cards also in v0.9.
- **Heartcraft:** all three Vitality sources; five Font tiers; every kind of charm; capped sapsteel armor; Heartcraft rituals on both the shared circle and stone patterns, pausing and never harming when dry.
- **Stargazing:** strict night with a longer night; tracing on a star chart; a small perk web per constellation; lens beams; constellations by season and moon; crystals with visible stats; 7 bright, 6 dim and 3 faint.
- **Spellweaving and familiars:** combat spells as auto weapons and utility spells in a held spellbook; a personal reserve named Aether; chapter 08's 30 glyphs; slots with augments per effect; glyphs crafted from many systems; turrets driven by signals; familiars bound from soothed creatures.
- **Golems:** markers in the world; 8 to 24 walking golems; any magic resource powers them; farm, carry, craft, blueprint and guard jobs.
- **Visuals and art:** pixelfx effects on everything old and new as a first stage of its own, baked small from our own effect files, up to four atlas pages, every owed drawing drawn.
- **The second bud:** it also grows home, raises weapon levels and opens Starfall.

## 1. Calls made in this pass

| # | Question | Answer in this spec | |
|---|---|---|---|
| 1 | Length | **40 hours or more alone**, in eight stages and a wrap-up | **owner**, D-315 |
| 2 | Stage order | **Light and Life first.** Every later system is built onto finished effects, and the first deploy of v0.9 already looks better | **owner**, D-316 |
| 3 | Effects on what | **Everything, old and new**: every weapon and attack pattern, every creature and boss, every status, every block (ambient, on touch, under weather), footsteps, festivals, Bloomings and events, skies and backgrounds. They scale down on low lighting and are off or still with less motion asked for | **owner**, D-316 |
| 4 | Small effects from pixelfx | **Baked small from our own effect files** written in pixelfx's style and run against its core at bake time. Supersedes the "set pieces only" half of D-064: pixelfx is for everything, and engine particles are kept only where an effect must follow something live (a beam of any length, a status on a moving creature) | **owner**, D-317 |
| 5 | Where effect files live | **`tools/fx-bake/effects/`**, importing the pinned pixelfx core (`D:\Projects\pixelfx` beside the repo, commit `5294518`). pixelfx itself is never edited and never ships; the baked sprites are committed | **owner**, D-317 |
| 6 | Atlas budget | **Up to 4 pages of 2048 x 2048** (world, effects, magic and islands, sky), still under 60 draw calls at 1920 x 1080 and 60 fps on a mid-range phone. Low lighting loads fewer effect frames | **owner**, D-318 |
| 7 | Owed drawings | **All of them**: every stand-in listed in section 17 of the v0.7 and v0.8 specs is drawn in Dotquill, and every set piece owed since v0.2 is baked | **owner**, D-318 |
| 8 | Villager cap | **Rescued villagers sit outside the cap** (`rescued: true` on the def): Fennick, Tansy, Nell, Wick, Hollis and Otis. The cap of 32 stays the roster's 32. Rowan, Astra and Sable arrive in Canopy as their systems are used | **owner**, D-319 |
| 9 | The island | **Starwatch**, in the Home Skies, opened by Astra (D-225's `opens`). Three rings: a ruined golem workshop by the dock, a heartwood grove in the middle, a stargazer's observatory at the top | **owner**, D-320 |
| 10 | Its Keeper | **The Fallen Star** (1,600 solo). It shifts between four constellations, each with its own attacks. Between shifts it opens a constellation in the sky, and tracing it (the Stargazing minigame, quick and forgiving) leaves the star dizzy. Not a Keystone Keeper | **owner**, D-320 |
| 11 | The rescued villager | **Otis**, a clockmaker who tinkers with orreries and golem cores, stuck in a stopped clock tower in the Clockwork Halls. Sells golem parts | **owner**, D-320 |
| 12 | Vitality sources | **All three.** A heart given at the Font (it grows back), sap taps on the Heartwood Tree, and barn animals and pets resting by a Hearth Totem. A player can ignore the hearts entirely | **owner**, D-321 |
| 13 | Font tiers | **Five, and the capstone asks for tier 5.** Rings grow from 8 runes to 28 plus four pillars, inside 9 x 9 | **owner**, D-321 |
| 14 | Charms | **Every kind**: utility (water, ember, magnet), movement (drift, swiftness, bridge), growth and home (growth, homecoming), combat (ward, thorns, mending). Up to 4 are carried in a charm pouch and turned on from the bag | **owner**, D-322 |
| 15 | Heartcraft rituals | **Both kinds.** One-off rituals (crafts, bindings, bursts) use the shared circle (D-237). Lasting rituals that hold an area for days use stone patterns around a Master Stone, shown as a ghost | **owner**, D-322 |
| 16 | When the Wellspring runs dry | **Pause, never harm.** Upkeep is paid only while the world runs. With nothing left, a ritual or charm pauses and resumes when refilled. Nothing drains while the world is empty, and nothing ever costs health | **owner**, D-322 |
| 17 | Living armor | **Sapsteel armor, slow and capped.** Six trait tracks rise by doing, within a budget of 30 points a piece. Rowan resets one for free | **owner**, D-323 |
| 18 | Night | **Strict night, and night is longer.** The day stays about 20 real minutes but runs 6:00 to 4:00 (22 game hours of 1,100 ticks), and night is 18:00 to 4:00: about 9 real minutes of dark. Night skip is unchanged (from 20:00, or everyone in bed). Tracing, Starlight and night rituals work only at night | **owner**, D-324 |
| 19 | Discovery | **Trace on a star chart.** At night a Looking Glass shows a patch of sky; dragging or stepping from star to star traces the shape. Near misses snap, a wrong line comes back off, and there is no timer. Discoveries are per character and copied with a star chart | **owner**, D-325 |
| 20 | Sky schedule | **By season and moon.** Each bright constellation is up most nights of two seasons, each dim one on four of the moon's eight phases, and the faint ones only in a star shower. Several are always up. The sky chart lists what is up tonight | **owner**, D-325 |
| 21 | Constellations | **7 bright** (attunable), **6 dim** (night rituals), **3 faint** (mantles and the strongest crystals) | **owner**, D-325 |
| 22 | Attunement | **One bright constellation per character, a web of 12 perks and a keystone each**, fed by every XP its character earns while attuned. Re-attuning takes a shifting star and refunds every point | **owner**, D-325 |
| 23 | Starlight | **Lens beams.** Collector crystals and lightwells catch it, and lenses aim straight visible beams to altars, pedestals and ore. A collector higher on the island gathers more | **owner**, D-326 |
| 24 | Crystals | **Visible stats you can grow.** Size, purity and collectivity, 1 to 10, shown on the item. Size grows in liquid starlight, purity comes from cutting, and two crystals merge. Crystals never shatter and never lose a roll for good | **owner**, D-326 |
| 25 | Spells in combat | **A combat spell is an auto weapon.** It is inscribed in a focus that sits in a weapon slot and casts by itself, by D-071's rules, in auto and in manual mode alike | **owner**, D-327 |
| 26 | Utility spells | **A held spellbook is a tool.** It holds one utility spell, and the use button casts it at the aim with the same checks a tool has (reach, tier, rule 5) | **owner**, D-327 |
| 27 | Spell cost | **Aether**, each character's own reserve. It refills by itself, faster near a Nectar pool or outdoors at night, and grows with each glyph learned, gear and Arcana | **owner**, D-327 |
| 28 | Glyphs | **Chapter 08's 30**: 6 forms, 15 effects and 9 augments. A focus or book caps a spell at 3, 6 or 10 glyphs by tier | **owner**, D-328 |
| 29 | Composing | **Slots with augments per effect.** Pick a form, then effects, then up to the length cap of augments, each listed under the effect it changes, never by position. The cost shows as a sum, and a free test cast on a dummy shows the area | **owner**, D-328 |
| 30 | Learning glyphs | **Each glyph is crafted at the Scribe's Table** from items of different systems (no XP cost), and learning one adds 10 to the Aether reserve | **owner**, D-328 |
| 31 | Turrets | **Spell turrets cast by signal or timer**, from a Nectar pool within 6 tiles. They are a magic island's automation for farming and building | **owner**, D-328 |
| 32 | Golem work | **Markers in the world.** Marker flags are set like blocks: a field flag marks an area of the golem's reach around it, and take and put ribbons tag chests. The golem's screen picks its job, its flags and its chests. Areas show as a tinted box while a marker or a golem is in hand | **owner**, D-329 |
| 33 | Golem caps and motion | **8 in Canopy, 16 after the second bud, 24 after the third**, walking. A golem walks the path the villager planner finds, but its work is a chain of timed events (D-123), and a golem that finds no path walks home and says why | **owner**, D-329 |
| 34 | Golem power | **Its core picks Nectar, Vitality or Starlight.** A Nectar core draws from the pool its bench is bound to, a Vitality core from its builder's Wellspring, a Starlight core from a beam aimed at its bench. With nothing to draw it rests at its bench, and nothing is lost | **owner**, D-329 |
| 35 | Golem jobs | **Farm jobs** (harvest, plant, water, chop, feed animals), **carry and craft**, **build from a blueprint** (D-220 ghosts, from tagged chests) and **guard** (a companion in a dungeon, one per player beside a villager companion) | **owner**, D-329 |
| 36 | Golem bodies | **Clay, wood, copper, iron, livingstone, thaumium.** A body sets speed, carry, reach and the jobs it can take (a blueprint needs iron or better, a guard copper or better). Each is drawn | **owner**, D-329 |
| 37 | Program cards | **A golem or a deployer may hold a program card**: up to 6 steps (go to a flag, take, put, do the job, wait, and "if a signal or a count" ahead of any step). A golem with no card does its job's plain loop | **owner**, D-329 |
| 38 | Familiars | **Separate from pets, one active per character.** A familiar is the echo of a creature kind its character has soothed 25 times, bound in a ritual on the circle (the creature is never used up) and swapped freely at a Calling Stone. Each gives a passive and a small trick | **owner**, D-330 |
| 39 | Festivals | **Starfall** (winter 13): a trace contest under a star shower, a lantern release and a scroll of the world's year. **Hollow Eve** (autumn 14): a lantern trail of carved gourds, treats from villagers to costumed visitors, and a gentle haunted maze at night with a prize. Halloween-level spooky at most | **owner**, D-331 |
| 40 | The Nectar Dynamo | **Turns Nectar into Spark and back at a loss** (100 Nectar to 60 SP, 100 SP to 60 Nectar), a bridge between magic and tech | **owner**, D-331 |
| 41 | The second bud | **At 8 Canopy capstones**: a radiant satchel each, the plot cap +4, a second bud on the Azalea, **home grows a plot ring** from 96 to 120 by D-143's rule (a 9 by 9 grid), **every weapon slot attacks as one temper level higher** (up to 6), and **Starfall opens** | **owner**, D-332 |
| 42 | Callings | **Filled in as promised.** Heartwright: the Font key links the Wellspring from anywhere, Shared heart also shares Vitality, and its perks move to Vitality. Arcanist: perks on spells (glyphs 15 percent cheaper, Aether 25 percent quicker), and the scrying lens shows a spell's area and cost. The other six get one perk touched by a school each (5.12) | **owner**, D-333 |
| 43 | Golems in the Almanac | **In the Aspectry and Golemcraft chapter, after its capstone**, as D-241 promised. The Thaum Core stays its capstone, so nothing done comes undone | **owner**, D-333 |
| 44 | Weapons and accessories | **About 12 and 8**: starmetal and sapsteel weapons, three tiers of spell focus, Starwatch's drops and champions, and an accessory tied to each school | **owner**, D-334 |
| 45 | Visual aims | **Effects of pixelfx quality everywhere**, a night sky that is a showpiece (drawn starfield, the constellations, shooting stars, moon phases, star showers, an aurora in winter), beams and glows (Starlight beams, Vitality pulsing through the Font's rings, spell trails in the caster's color), golems with character (each body drawn, walk and work cycles, a bubble when stuck), and every set piece baked | **owner**, D-316 |
| 46 | Weather on blocks | **Drawing only.** Rain splashes on tops and leaves puddles; in winter the rain is drawn as snow that settles on tops; clear nights in autumn and winter leave frost. The weather rules and rolls do not change (D-197 kept to three weathers) | D-335 |
| 47 | The Wellspring | **Each character's own**, as chapter 00 lists. It is filled at the Font through a bound orb, and its cap rises with the orb's tier | |
| 48 | Health given | A heart given at the Font **grows back by itself**, one heart a game minute, never below 2 hearts, and never in a zone that fights. Food still heals as D-087 says | D-321 |
| 49 | Starmetal | **Iron ore under a Starlight beam at night for 60 s turns to starmetal ore** (tier 7), smelted in the Foundry like iron | |
| 50 | Kindred Shrines | **Still v0.10**, with the Rite of Echoes. The Hearth Totem is not a shrine | |
| 51 | Weapon slots | **No new slot** (D-071). The second bud's temper level is a boost to the slots that exist | D-332 |

## 2. Scope

In:
- **Light and Life:** the effect library and its baking; effects on every weapon pattern and class, creature, boss, status, block (ambient, on touch, under weather), footstep, festival, Blooming, bud, voyage, Eddy wave, minigame and machine; skies, parallax clouds and the night sky; every owed drawing and set piece.
- **Heartcraft:** Vitality, the Font and its runes, tablets, orbs and the Wellspring, the Thorn Charm, sap taps, the Hearth Totem, charms, the charm pouch, lasting rituals and Heartcraft circle rituals, sapsteel and living armor, Rowan.
- **Stargazing:** the longer night, the Looking Glass and the observatory, tracing, the sky schedule, star showers, attunement and the perk webs, Starlight and its collectors, lightwells, lenses and liquid starlight, rock and celestial crystals, night rituals, mantles, starmetal, Astra.
- **Spellweaving:** Aether, glyphs, the Scribe's Table, foci and spellbooks, spell turrets and rune traps, Sable.
- **Golems and familiars:** golems, their bodies, cores, benches, markers and program cards (deployers too); familiars and their binding.
- **The rest:** the Nectar Dynamo; Starwatch with its dungeon of three floors, the Head Golem, the Star Lens, Otis and the Fallen Star; Starfall and Hollow Eve; the second bud; the calling hooks; the Heartcraft and Stargazing and Spellweaving chapters and the golem quests.

Out (and where it goes): Kindred Shrines and the Rite of Echoes (v0.10); the Orrery (v0.10, the Archive's capstone); the third Canopy bud (v0.10 and v0.11); villager pairwise friendships and slice-of-life scenes (later, with the villager polish); Lantern Night and Frostlight (section 17); sapsteel tier 8 and the Wellspring's tier 6 orb (Full Bloom).

## 3. World model

### 3.1 Save fields

The world save gains (all optional; worlds are wiped at release anyway, D-073):

```ts
interface WorldStateV0_9 {
  /** Lasting rituals running at home: their Master Stone cell, kind, starter and paused flag (call 15). */
  rites?: { at: Cell; kind: RiteId; by: CharacterId; paused?: boolean; until?: number }[];
  /** Golems of the world (call 33). Never more than the cap. */
  golems?: Golem[];
  /** Tonight's star shower, drawn by a hash of the day, kept so a reload agrees (call 20). */
  shower?: { day: number };
}

interface Golem {
  id: string;
  body: GolemBodyId;
  core: GolemCoreId;
  bench: Cell;
  job: GolemJob | null;
  flags: Cell[];
  take: Cell[];
  put: Cell[];
  program?: ProgramStep[];
  carry: ItemStack[];
  /** Where it stands; its walk between events is drawn by the client. */
  at: Point;
  why?: "no_path" | "no_power" | "full" | "empty" | "nothing";
}
```

A character gains:
- `vitality` (the Wellspring: `stored`, `orb` tier) and `heartsGiven` (hearts that grow back);
- `charms` (the pouch, 4 slots, and which are on);
- `stars` (constellations traced, the attuned one, star XP, perks chosen);
- `aether` (`stored`), `glyphs` (learned) and `spells` (up to 8 composed);
- `familiar` (the active one) and `familiars` (bound kinds).

Item instance data gains:
- `spell` (a `SpellInstance` on a focus, book or parchment);
- `crystal` (size, purity, collectivity, and an attuned constellation);
- `living` (a sapsteel piece's trait levels and the points earned toward each);
- `orb` (a bound orb's character).

A tile entity may keep:
- a Font's tier and tank;
- a rune's kind;
- a collector's gathered Starlight;
- a lens's target;
- a pedestal's crystal;
- a turret's parchment and timer;
- a golem bench's golem;
- a marker's kind.

### 3.2 Zones

| Zone kind | New in v0.9 | Lifetime |
|---|---|---|
| `island` | Starwatch, built from its map with the world seed once Astra opens it | Permanent; frozen when empty, caught up on entry (D-110) |

### 3.3 Found, not saved

- A Font's tier (from its rings), and a lasting ritual's pattern (from its stones), checked when a block near them changes.
- Starlight networks and beams, worked out on the zone draft as Nectar's are (D-249).
- The sky tonight: which constellations are up, the moon phase and whether there is a shower, worked out from the day.
- A golem's path, found again at each step.
- Ambient block effects, chosen per visible cell by a hash on the client.

## 4. Engine extensions

- **Effects (client and tools).**
  - `EffectDef` in content: id, sprite, kind (`once`, `loop`, `follow`, `beam`), anchor, layer (`back`, `front`), and the ramp looks it may take.
  - Effects are hooked to what they show by content: a weapon pattern, a creature attack, a status, a block family, a ground family, an event kind.
  - `tools/fx-bake` gains our own effect files and ramp-swap looks for effects (D-083's look sets).
  - The client gains one effect player with pooling and a cap on effects alive, `fx.max` (48, or 24 on low lighting).
- **Networks (engine 4).** `network.vitality` is not a network: Vitality lives in the Font's tank and each Wellspring. `network.starlight` is a network of collectors and lightwells (producers), lenses (conduits with a span and a straight line) and altars, pedestals and crystals (consumers), solved on change and at dusk, dawn and each game hour of night.
- **Multiblocks (engine 1).**
  - The Font's tiers are `PatternDef`s with a controller (D-077), checked as they are today, and so are the attunement altar and the observatory.
  - A lasting ritual's pattern is a `PatternDef` around a Master Stone.
  - The ghost of D-226 shows what a tier or a pattern lacks.
- **Modifiers (engine 8).** Charms, perks, mantles, familiars and living armor traits are effects that `statOf` counts from their sources. Movement prediction counts the ones that change movement.
- **Combat (engine 9).** A focus's attack is derived from its spell by one pure `spellAttack(spell)` in content: the form gives the pattern, the effects give damage, status and push, and the cost sets the cooldown. A golem guard is a companion (D-112) with its body's numbers.
- **NPCs (engine 10).** A golem uses the villager planner for paths and the job engine's step rule (D-123) for work. A familiar follows its character as a pet does (D-134).
- **Quests (engine 7).** New counter kinds: `traced`, `attuned`, `perks`, `glyphs`, `spells_cast:<form>`, `font_tier`, `vitality_given`, `rites`, `golems`, `golem_jobs:<job>`, `familiars`, `starmetal`, `crystal:<stat>`.
- **Calendar (engine 11).** The day runs 6:00 to 4:00. A moon of 8 phases, one a day, so a season of 14 days holds one and three quarters moons. A star shower is drawn per night by a hash of the day: one night in 9 in clear weather, one in 5 in winter.

## 5. Content

### 5.1 Light and Life

**How an effect is made.**
1. Write a file in `tools/fx-bake/effects/<category>/<name>.ts` in pixelfx's form (simulated or pure, handed the pinned core by `make(core)`), drawn for a 16 x 24 character on 16 pixel tiles. Most hit effects fit 24 to 32 pixels, block effects 16 to 24, set pieces 64 to 128.
2. Bake it at 10 to 12 fps. Every pixel is snapped to the locked palette, alpha is cut to solid (D-048), and the anchor is written to `sprites.meta.json`.
3. Hit and status effects are drawn in one neutral ramp and recolored per element by look sets, so one drawing serves every material.
4. The owner reviews effects in the gallery (`/dev/sprites`) and in play before a row merges.

**Coverage.**

| Group | Effects |
|---|---|
| Weapons | A cast or trail for each of the 18 patterns, a hit spark per class (sword, dagger, bow, staff), a crit, a heal and a shield, recolored by element (plain, ember, frost, storm, nature, star, heart, arcane) |
| Statuses | A loop for each status (slowed, singed, poisoned, shocked, dizzy, updraft and v0.9's new ones), played as `follow` on whoever has it |
| Creatures | A wind-up per attack kind (ring, fan, line, sweep, charge, wingbeat), a hurt flinch, a soothe burst, a spawn and a leave, and a phase change for bosses |
| Bosses | A set piece for each Keeper and mini-boss soothed or shifting (Old Prickle, the Great Puffbun, Old Mossback, the Mycelial Mother, the Dune Warden, the Ruin Sentinel, the Rime Stag King, Old Smolder, the Squall Matron, the Overseer, the Unraveled, the Hive Mother, the Fallen Star) |
| Player | Roll dust, footsteps per ground family (grass, dirt, sand, stone, wood, snow, shallow water), a level up, a quest done, a pickup glint, a heal, going down and waking |
| Blocks, on touch | A break burst per material family (earth, sand, stone, ore, wood, leaves, glass, metal, crystal, magic) in the block's own ramp, and a place puff |
| Blocks, ambient | Ore glints, water ripples and drips at edges, leaves and petals drifting, magic blocks sparkling, chimney and furnace smoke, magma bubbles, crystal shimmer, glow moss pulse |
| Weather on blocks | Rain splashes on tops and puddles, snow drawn falling and settling in winter rain, frost on clear autumn and winter nights (call 46) |
| Machines and stations | A finish puff per machine family, steam, sparks, bubbles and spins on working pieces |
| Events | Each festival's games and its end, the Blooming and buds, the Eddy's waves and boons, voyages setting off and arriving, crafting minigames finishing, a dish done, a ritual begun and done |
| Skies | Parallax cloud layers per region, sunrise and dusk bands, the night sky (5.3), the aurora in winter |
| Set pieces owed | The 11 of v0.7 (section 17 there), the 6 of v0.8 (10.3 there), and every stand-in left from v0.2 to v0.6 |

**Drawings owed.** Every ramp-swap stand-in listed in section 17 of the v0.7 and v0.8 specs is drawn in Dotquill: Wisteria Reach's ground, decor and creatures, the Overgrown Ark's crops, machines and creatures, the magic flowers, the artisan machines, the stations and the island bosses.

### 5.2 Heartcraft

**Vitality (VT).**

| Source | Gives | Notes |
|---|---|---|
| Thorn Charm | 1 heart for 200 VT into a Font within 4 tiles | Never below 2 hearts; the heart grows back, one a game minute (call 48); never in a zone that fights |
| Sap tap | 20 VT a game hour into its own tank, up to 1,000 (a bucket, D-350) | Beside the Heartwood Tree, up to 4 taps; a bucket carries sap to the Font |
| Hearth Totem | 1 VT a game hour per barn animal within 8 tiles, times its affection over 100, and 2 for each pet resting by it | Into the Font it stands beside |

The **sacrifice rune** adds 10 percent to hearts given, the **gratitude rune** 10 percent to the totem.

**The Vitality Font.**

| Tier | Pattern | Tank | Makes |
|---|---|---|---|
| 1 | The Font alone | 10,000 | Blank tablets, the weak orb |
| 2 | A ring of 8 runes one layer down (3 x 3) | 25,000 | Reinforced tablets, the apprentice orb, tier 2 runes |
| 3 | 8 more runes on the 5 x 5 ring, and 4 sapwood pillars | 60,000 | Imbued tablets, the adept orb, ritual stones, the Master Stone |
| 4 | 8 more on the 7 x 7 ring, and the pillars capped with heartglass | 150,000 | Enchanted tablets, the master orb |
| 5 | 4 more at the 9 x 9 corners, and the pillars capped with star lanterns | 400,000 | Radiant tablets, the radiant orb (the capstone) |

**Runes** (heart runes, `item.heart_rune_<kind>`, apart from Florabinding's runes, D-350):
- **speed:** crafts 20 percent faster;
- **capacity:** the tank holds 20 percent more;
- **efficiency:** crafts ask 10 percent less;
- **sacrifice:** see above;
- **gratitude:** see above;
- **charging:** banks 10 VT a second while idle, up to 1,000 a rune, spent at the next craft;
- **orb:** the orb in the Font holds 5 percent more;
- **flow:** the orb in the Font pours 20 VT a second more (D-350).

Unmarked runes count toward the tier only.

**Tablets** are made in the Font from stone, tier by tier: blank 1,000 VT, reinforced 2,500, imbued 6,000, enchanted 15,000, radiant 30,000. They are the school's crafting currency.

**Orbs** set the Wellspring's cap: weak 5,000, apprentice 25,000, adept 150,000, master 1,000,000, radiant 5,000,000. An orb is bound to its maker. While it sits in a Font, the tank pours into its Wellspring at 100 VT a second.

**Charms** are carried in a **charm pouch** of 4 slots and turned on from the bag. They drain the Wellspring while on, or per use (D-351: a charm that toggles holds a modifier `from: "charm"`; the water, ember and homecoming charms are used from the pouch at a cell; the ember charm sparks an ember mote of fuel into the machine):

| Charm | Kind | Effect | Drain |
|---|---|---|---|
| Water charm | Utility | Fills a bucket, tank or watering can in hand, waters farmland | 50 a use |
| Ember charm | Utility | Lights a furnace, kiln or campfire with no fuel for a job, fills a crucible's magma | 200 a use |
| Magnet charm | Utility | Pulls drops from 6 tiles | 5 a second |
| Drift charm | Movement | `glide` 3 off any edge, as the Gust Cloak | 10 a second while gliding |
| Swiftness charm | Movement | Walking 20 percent faster | 4 a second |
| Bridge charm | Movement | Phantom planks under the feet over the void, gone 10 s after leaving them | 20 a plank |
| Growth charm | Growth and home | Crops and flowers within 4 (the ring of the garden's reach, D-351) grow 25 percent faster | 6 a second |
| Homecoming charm | Growth and home | Home's spawn, once a day | 500 |
| Ward charm | Combat | A shield of 20 that refills 10 s after the last hit | 8 a second in a fight |
| Thorns charm | Combat | 20 percent of a melee hit back at the hitter | 6 a second in a fight |
| Mending charm | Combat | 2 health a second out of a hit for 5 s, in a zone that fights | 10 a second while healing |

**Lasting rituals** stand as a pattern of ritual stones (water, fire, earth, air, dusk) around a Master Stone. They start with an activation crystal and draw upkeep from their starter's Wellspring each game hour while the world runs:

| Rite | Effect | Start | Upkeep an hour |
|---|---|---|---|
| Rite of Plenty | Crops within 7 grow 20 percent faster | 5,000 | 100 |
| Rite of the Deep Well | Its stone counts as water for pumps and buckets, endless | 2,000 | 20 |
| Rite of Kiln-heart | Its stone counts as magma for the crucible and the turbine | 10,000 | 150 |
| Rite of Gathering | Drops within 8 go into the chest on the stone | 3,000 | 40 |
| Rite of Mending | Tools and armor in chests within 6 mend 1 a minute | 8,000 | 120 |
| Rite of Fair Weather | Tomorrow's weather is rolled again at 6:00 until it is clear, once a day | 20,000 | 400 a day |
| Rite of the Open Sky | `glide` 4 and `glideDrop` 3 for everyone at home within 12 | 50,000 | 600 |

A rite pauses when its starter's Wellspring is dry, or its starter is away, and resumes when refilled (call 16). The patterns grow with the rite: 4 stones up to 24. The activation crystal is carried, never used up; the Deep Well and Kiln-heart fill the tanks on the stone's four sides; Gathering fills the chest standing on the stone; Fair Weather makes the day clear at 6:00; Open Sky lends its glide as a modifier that lasts while its player stays near (D-352).

**Circle rituals** (D-237) use Vitality as their resource:
- binding an orb anew (one ritual per orb tier, bound to whoever begins it);
- binding a familiar (5.5);
- infusing sapsteel;
- the ward stones, which are the ritual stones of the rites (D-352).

**Sapsteel** (tier 7, speed 8, durability 1,800, trait Lively: heals 1 a second out of a fight in a zone that fights) is made by infusing iron with imbued tablets.

**Living armor** is sapsteel hat, top and boots. Each piece gains trait points by what its wearer does:

| Trait | Earned by | Effect per level |
|---|---|---|
| Quick feet | Tiles walked | +2 percent move |
| Green thumb | Crops harvested | +2 percent crop yield chance |
| Steady hands | Things crafted | +3 percent craft speed |
| Deep pockets | Things picked up | +1 drop magnet tile at 3 and 5 |
| Tough hide | Hits taken | +1 defense |
| Keen edge | Hits landed | +2 percent attack |

Levels 1 to 5 cost 2, 4, 6, 8 and 10 points. A piece holds 30 points, so one trait can reach 5 and another 3, or the points can be spread. Points come slowly (about one a play hour of the matching verb). Rowan resets a piece's traits for free once a day, worn or in the bag. What a character has done toward the next point is kept on the character and never saved; each whole point goes to every living piece they wear (D-353).

### 5.3 Stargazing

**The night sky** is drawn, not rolled: a starfield in two parallax layers, the constellations of tonight, a moon in its phase, shooting stars, a star shower's streaks and the winter aurora. It fades in at dusk (18:00) and out by 4:00.

**Constellations:**

| Class | Constellation | Seasons up or phases | Attuned perk web leans to |
|---|---|---|---|
| Bright | The Plough | Spring, summer | Farming, growth |
| Bright | The Anvil | Autumn, winter | Smithing, mining |
| Bright | The Sail | Summer, autumn | Movement, gliding, sailing |
| Bright | The Lantern | Winter, spring | Light, discovery, the codex |
| Bright | The Hearth | Autumn, winter | Cooking, friendship |
| Bright | The Shield | Spring, autumn | Defense, the roll |
| Bright | The Loom | Summer, winter | Crafting, building |
| Dim | The Herd | Phases 1 to 4 | Night ritual: animals' products gain a star chance |
| Dim | The Kiln | Phases 3 to 6 | Furnaces and kilns within range 25 percent faster |
| Dim | The Tide | Phases 5 to 8 | Bites 20 percent sooner within range |
| Dim | The Lode | Phases 7, 8, 1, 2 | A stone spring within range gives an ore piece 5 percent of the time |
| Dim | The Hourglass | Phases 2 to 5 | Machines within range 10 percent faster |
| Dim | The Bloom | Phases 6 to 1 | Flowers within range grow 25 percent faster |
| Faint | The Wisp, the Echo, the Crown | Only in a star shower | Mantles, celestial crystals |

Each bright constellation is up on 12 of the 14 nights of its seasons, by a hash of the day, so most nights show three or more.

**Tracing.** A Looking Glass (made after Astra arrives) or the observatory shows a patch of sky with the constellation's stars among 20 to 40 others.
- Drag from star to star, or step a snapping cursor with the stick and press to join.
- A line is right when it joins two of the shape's stars that are joined in the shape. A wrong line can be taken back, and there is no timer.
- The host judges a finished trace with one pure `checkTrace` in content (`trace`, protocol 114), shared by the client.
- The Looking Glass sees bright constellations only. The observatory (a multiblock of starstone round a brass telescope, 5 x 5) sees dim ones, and faint ones in a shower.

**Attunement.** At the **attunement altar** (a multiblock of starstone and four lens pillars), at night under a traced bright constellation that is up, a character attunes to it.
- Star XP is a tenth of all XP the character earns while attuned. A level every 1,000 star XP, up to 13, gives a point for the constellation's web.
- A web has 12 perks and a keystone. A perk needs a neighbor taken first, and the keystone needs 6 perks.
- Perks are small effects read by `statOf`: 2 to 5 percent, a tile of reach, a minute longer on a buff. Keystones are one big idea each:
  - Plough: crops you plant start one stage in;
  - Anvil: forging gives a star more 20 percent of the time;
  - Sail: a second roll;
  - Lantern: a light of 4 around you always;
  - Hearth: dishes you cook heal 25 percent more;
  - Shield: the first hit in a fight is ignored;
  - Loom: build strokes 50 percent longer.
- A **shifting star** (a faint constellation's gift at the observatory, or Astra's at 6 hearts) re-attunes and refunds every point.

**Starlight (SL).**

| Piece | Gives |
|---|---|
| Collector crystal | Its crystal's collectivity x 2 SL a second at night, times its height bonus (1 + 0.1 a layer above 9, up to 1.6), times 2 in winter and 3 in a shower; collectors within 3 tiles of each other share |
| Lightwell | Turns a crystal catalyst (used up over 4 nights) and Starlight into liquid starlight, 100 mb a game hour of night |
| Lens | A conduit: takes from any beams aimed at it and sends to one target within 16 tiles in a clear straight line; its crystal's purity sets the loss (10 percent at 1, none at 10) |

Altars, pedestals, the observatory and iron ore under a beam are consumers. Lenses are aimed with the **linking wand** through `bind` (D-249's verb). A beam that hits iron ore at night for 60 s turns it to starmetal ore.

**Crystals.** Rock crystal ore is seeded on Starwatch and in Wisteria Reach's geodes, and sieved from gravel with an iron mesh (0.5 percent). A crystal has size, purity and collectivity, 1 to 10, rolled 1 to 4 when found:
- **Grow:** a crystal dropped in a lightwell's pool gains a size a night, up to 10.
- **Cut:** at the grindstone, purity +1 for size -1.
- **Merge:** two crystals at the starlight altar give the higher of each stat, and one stat of the lower crystal rises by one.
- **Celestial crystals** (stats to 12) grow from a rock crystal and stardust in liquid starlight on starmetal ore.

Nothing shatters.

**Night rituals.** A **ritual pedestal** holds a crystal attuned to a dim constellation at the attunement altar. While that constellation is up and the night lasts, it projects its effect over a radius of 4 plus the crystal's collectivity, fed by a beam.

**Mantles** are cloaks (an accessory) infused at the starlight altar with a traced constellation, one big effect each:
- Plough: crops within 2 never go thirsty;
- Anvil: ore sight within 12;
- Sail: `glide` 5;
- Lantern: chests and relics within 16 on the compass;
- Hearth: food heals 20 percent more;
- Shield: 3 charges that each stop a hit, back over a minute;
- Loom: build reach +3;
- Wisp: a light of 6;
- Echo: a soothed creature's drop is rolled twice once a day;
- Crown: every perk counts one level higher.

**Starmetal** (tier 7, speed 8.8, durability 2,200, trait Starborn: 10 percent more at night) makes tools, weapons and the mantle clasp.

**Stations:** the Looking Glass, the starlight altar (crafting with Starlight, the merge and mantles), the grindstone, the lightwell, the collector crystal, the lens, the linking wand, the ritual pedestal, the attunement altar, the observatory.

### 5.4 Spellweaving

**Aether** starts at 100 and grows:
- +10 a glyph learned (call 30);
- +20 per tier of focus or book carried;
- gear and Arcana: +2 percent a level.

It refills 2 a second, 4 within 6 tiles of a Nectar pool or outdoors at night, and never while a spell's cast is under way.

**Glyphs** (cost in Aether):

| Kind | Glyph | Cost | Does |
|---|---|---|---|
| Form | Touch | 5 | The cell or creature aimed at, in reach |
| Form | Projectile | 10 | A shot to the first thing it meets, 8 tiles |
| Form | Self | 5 | The caster |
| Form | Underfoot | 5 | The cell under the caster |
| Form | Orbit | 40 | Three motes circle the caster for 8 s and cast on what they touch |
| Form | Rune trap | 30 | A rune on the cell aimed at that casts on what steps on it, for a game hour |
| Effect | Break | 10 | Breaks a block as a pickaxe of the focus's tier |
| Effect | Place | 10 | Places the first block in the bag |
| Effect | Harvest | 10 | Picks a ripe crop and keeps the plant |
| Effect | Grow | 60 | A crop or flower grows a stage (once a day each) |
| Effect | Ignite | 15 | Singes a creature, lights a furnace or campfire |
| Effect | Freeze | 15 | Slows a creature, turns water to slippery ice for 30 s |
| Effect | Pull | 15 | Pulls a creature or drops toward the caster |
| Effect | Push | 15 | Pushes a creature away |
| Effect | Light | 20 | A light of 4 for a game hour (a lamp piece, as D-268's) |
| Effect | Heal | 40 | Heals 20 |
| Effect | Harm | 15 | 12 damage |
| Effect | Blink | 50 | The caster to the target cell, 8 tiles, onto ground only |
| Effect | Leap | 25 | A hop of 3 tiles the way the caster faces, onto ground only |
| Effect | Gust | 30 | A `gust` push in a fan |
| Effect | Exchange | 40 | Swaps the block aimed at for the first block in the bag, as the trowel's swap |
| Augment | Amplify | 20 | The effect stronger by half (Break: a tier higher) |
| Augment | Dampen | 0 | The effect weaker by half |
| Augment | Area | 35 | The effect on the 3 x 3 around the target (5 x 5 twice) |
| Augment | Pierce | 40 | A projectile goes through one more |
| Augment | Extend | 10 | Lasts twice as long |
| Augment | Split | 20 | Three projectiles in a fan |
| Augment | Delay | 0 | The effect lands 1 s later |
| Augment | Fortune | 80 | Harvest and Break roll their loot with +2 luck |
| Augment | Sensitive | 10 | A form may target grass, water and air |

**Composing.** The Scribe's Table lists the glyphs learned.
1. Pick a form, then effects (each with its own augments listed under it).
2. The cost sums as each is added, and the length counts every glyph.
3. A test cast on a dummy beside the table shows the area and costs nothing.
4. A spell gets a name (24 letters, filtered) and a color from 8.

A character keeps up to 8 spells, inscribed on:
- a **focus**, apprentice, adept or archmage (3, 6 or 10 glyphs), class staff, which fights from a weapon slot: `spellAttack` makes Projectile a `shot` (`volley` with Split), Touch a `thrust`, Self a `heal` or `shield`, Underfoot an `aura`, Orbit an `orbit` and Rune trap a `zone`. Its effects give damage, status and push, and its cooldown is 1 s plus its cost / 20. It casts only while its holder has the Aether, and otherwise rests;
- a **spellbook** of the same tiers, held as a tool: the use button casts its spell at the aim with every check a tool has (reach, tier, nothing replaced, nothing broken that a tool could not break);
- a **spell parchment** for a turret.

**Learning glyphs.** Each glyph is a recipe at the Scribe's Table that makes a glyph scroll, learned by use. The recipes draw on many systems: Ignite on ember coal and an ember essence, Freeze on frost crystal, Grow on bone meal and a Growth phial, Blink on a shifting star shard, Fortune on a four-leaf clover and royal jelly. Sable sells the first five scrolls (Touch, Projectile, Self, Harvest, Light).

**Spell turrets** hold a parchment and cast at the cell they face:
- when a signal beside them rises, or every 2 to 60 s on a timer (`turretSet`);
- paying in Nectar from a pool within 6, at 2 Nectar an Aether.

A turret may use any glyph but Blink and Leap. **Rune traps** cast by a spell stay a game hour, at home as well (a Grow rune over a field).

### 5.5 Golems and familiars

**Bodies:**

| Body | Speed (tiles/s) | Carry (stacks) | Reach | Jobs it can take |
|---|---|---|---|---|
| Clay | 2.0 | 1 | 6 | Farm jobs, carry |
| Wood | 2.4 | 1 | 6 | Farm jobs, carry |
| Copper | 2.6 | 2 | 8 | + craft, guard |
| Iron | 2.8 | 3 | 10 | + build |
| Livingstone | 3.0 | 3 | 12 | all |
| Thaumium | 3.4 | 4 | 14 | all |

**Cores** set the job and the power:
- a harvest, plant, water, chop, feed, carry, craft, build or guard core;
- each made at the Scribe's Table, the Font or the starlight altar in a Nectar, Vitality or Starlight kind.

A golem draws 2 of its power a step of work and nothing at rest.

**Benches** are a golem's home. A golem is made by setting its body and core on a bench (`golemBuild`). It sleeps there from 22:00 to 6:00 and returns there when it cannot work.

**Markers:**
- a **field flag** marks the area of its golem's reach around it;
- a **take ribbon** and a **put ribbon** tag a chest;
- a **build flag** names a home ghost (D-220).

Flags are blocks walked through. While a marker or a golem is in hand, every flag's area shows as a tinted box in its golem's color.

**Jobs:**
- **harvest:** ripe crops in the area into a put chest;
- **plant:** seeds from a take chest on empty farmland;
- **water:** dry farmland under crops;
- **chop:** grown trees, leaving a sapling;
- **feed:** fills feeders from a take chest;
- **carry:** take to put by the take ribbon's filter;
- **craft:** a workbench recipe from take chests into a put chest, as the mechanical crafter's rules (D-217);
- **build:** fills a ghost's missing blocks from take chests, lowest first, as Raise does (D-244);
- **guard:** follows its builder into a dungeon as a companion (D-112) with the body's numbers, beside a villager companion.

A step takes the walk time plus 1 s, divided by the job level its golem has earned (1 to 3, as villager job levels, D-297).

**Program cards** (call 37) are written at a Scribe's Table or a logic bench as up to 6 steps: `go <flag>`, `take <item> <count>`, `put`, `job`, `wait <s>`, each with an optional `if <signal or count>`. A golem or a deployer with a card runs it in a loop.

**Familiars:**
- A creature kind with a `familiar` in its def can be bound once its character has soothed 25 of it. Binding is a ritual on the circle with a familiar charm and 5,000 VT or 2,000 Nectar, and the creature is never used up.
- A character's familiars are swapped at a Calling Stone.
- Ten in v0.9, each a small spirit look of its creature (a ramp swap to `glow` and `petal` with a softer outline, drawn in Dotquill):

| Familiar | From | Passive | Trick |
|---|---|---|---|
| Puffbun | Puffbuns of the Burrow | Rolls 10 percent sooner | Bounces once on a fall, landing back where it began |
| Glowmoth | Mosswood | A light of 3 | Shows the way to the nearest open chest on the floor |
| Sporeling | Mushroom Hollow | Crops 3 percent faster within 6 | Finds one mushroom a day |
| Scarab | Dune Atoll | Treasure X marks show on the minimap | Digs a buried chest one tile closer |
| Owl | the Ruins' night birds | The dungeon map shows from the start | Hoots near a secret |
| Frost hare | Frost Spire | Ice does not slide you | A snowball that dizzies for 1 s |
| Ember newt | Ember Crag | Singed does not stick | Lights a campfire |
| Static eel | the Gale Roost | Shocked creatures stay shocked longer | Charges a capacitor by 50 |
| Thread wisp | Wisteria Reach | Aether 10 percent quicker | Reads one aspect of a thing |
| Bumble | the Overgrown Ark | Bees work 5 percent faster near you | Finds a pollen bloom |

### 5.6 The Nectar Dynamo

A piece on both networks. It turns 100 Nectar into 60 SP or, set the other way with the wrench, 100 SP into 60 Nectar, at up to 64 a second, by the transformer's rule (D-211): only from a network with some to spare to one short of it.

### 5.7 Villagers (drafts)

| Villager | Role | Arrives when | Signature weapon | Sells | Services (3 and 6 hearts) |
|---|---|---|---|---|---|
| Rowan | Heartwright | A Font stands and 1,000 VT has been given | Heartwood staff (staff, `heal` and `aura`) | Runes, ritual stones, charms, the charm pouch, the Hearth Totem, sap taps | **Read the Font** (says what the next tier lacks); **reset a living piece** (free, once a day) |
| Astra | Astronomer | Bloom 3 and a night spent outdoors with a Looking Glass in the bag (the glass is made at the workbench) | Star chart bow (bow, `volley`) | The linking wand, lenses, collectors, star charts, the ritual pedestal; a shifting star at 6 hearts | **Tonight's sky** (names what is up and when the next shower falls); **copy a constellation** onto a star chart for a friend |
| Sable | Spellwright | A Scribe's Table stands and 3 glyphs are learned | Ink quill (dagger, `line`) | The first five glyph scrolls, parchments, foci and books of the first tier | **Read a spell** (its cost and length, what each augment does); **reinscribe** (moves a spell to a new focus or book) |
| Otis (rescued) | Clockmaker | Freed on Starwatch (5.8) | Clockwork mallet (sword, `slash` and `summon`) | Golem bodies, cores, benches, markers, program cards, the logic bench | **Wind a golem** (a golem works twice as fast for a game hour); **tune a core** (moves a core to another body) |

Each has a story chapter (four steps, the last with a scene and a keepsake about the Tender and the night sky, D-101), likes and dislikes, a schedule (Astra keeps night hours) and a birthday. Otis is rescued and outside the cap (call 8).

### 5.8 Starwatch

An island of the Home Skies that Astra opens. Its surface is 25 areas, about four screens wide (D-181), in three rings:
- **the golem workshop** round the dock: rusted benches, a crane, stalled golems, gear piles;
- **the heartwood grove** in the middle: sap springs, a giant fallen branch, glowing roots, the old Font;
- **the observatory** at the top: telescope terraces, star mosaics, a domed hall.

Landmarks: the Old Crane, the Great Branch, the Sap Spring, the Dome. Camps of champions: the Scrap Golem, the Barkback, the Night Heron. Resources:
- rock crystal ore, starstone (a tier 5 stone) and heartwood (a tier 5 wood);
- sap springs (endless sap for taps);
- night-blooming starflowers;
- two night fish at the spring pool.

**Under the observatory** lie three floors:

- **The Clockwork Halls** (10 rooms): gear rooms, stalled golems to wind, a clock tower where Otis is stuck between gears. The **Head Golem**, the workshop's old foreman, gives **the Star Lens**.
- **The Root Galleries** (11 rooms): sap channels, root bridges that grow when sap reaches them, hanging lanterns.
- **The Star Vault** (9 rooms): crystal halls, trace plates, the Fallen Star's dome.

**Pieces (roles, rule 3):**
- **The Star Lens** is the dungeon item, a sling kind (D-184). It shoots a short beam that turns the first turning mirror it meets toward the way the player faces, or charges a **star socket** for 12 s. At home it grows a crystal in a lightwell a size, once a night.
- **Star sockets** (`star_socket`) are solved when every socket of a room is charged at once.
- **Beam rooms** reuse D-184's trace with a lightwell for the window and the Star Lens turning the mirrors.
- **Stalled golems** (`wind_golem`) walk a fixed path when wound with `activate`, carrying a block onto a plate.
- **Sap valves** (`sap_valve`) toggle as vents do (D-114). A root bridge grows over a gap while sap reaches it.
- **Trace plates** (`trace_plate`, naming a constellation) open their door when the constellation is traced at them, by day as well, since the vault's ceiling is painted.
- **The clock tower room** frees Otis when its four gears are turned to the time painted on its face (`gear` pieces, turned a quarter with `activate`).

**The Fallen Star** (Keeper, 1,600 solo, scaling and Assist as D-112) shifts every 25 s between four constellations:
- the Shield: a reflecting shell that sends back shots;
- the Kiln: rings of fire;
- the Sail: charges across the dome;
- the Lantern: flashes that leave blinding zones.

At each shift it opens a constellation in the dome for 8 s. Tracing it (`trace` with the boss as its target; Assist shows fewer stars and snaps wider) leaves the star dizzy for 6 s with hits counting 1.5 times. Any player may trace. Soothed, it rises back to the sky and leaves its heart (the trophy), a celestial crystal and a mural fragment.

### 5.9 Weapons and accessories

**Weapons:**
- the starmetal sabre (slash);
- the starmetal longbow (volley);
- the sapsteel greatblade (sword, slash and heal);
- the heartwood staff, Rowan's;
- the three spell foci (apprentice, adept, archmage);
- the Head Golem's gear hammer (strike);
- the Scrap Golem's bolt thrower (shot);
- the Barkback's thorn whip (sweep);
- the Night Heron's feather knives (volley of 3);
- the Fallen Star's starfall bow (chain);
- the signature weapons of the four new villagers.

**Accessories:**
- the aether locket (+50 Aether);
- the heartstring band (hearts given grow back twice as fast);
- the star pendant (star XP +10 percent);
- the golemancer's gloves (golems you built work 10 percent faster);
- the sap charm ring (charms drain 15 percent less);
- the moon earring (+1 light at night);
- the clockwork brooch (rolls 10 percent sooner);
- stardust (luck +1 at night).

### 5.10 Festivals

**Starfall** (winter 13, from the second bud, Astra judges):
- From 21:00, a star shower and a trace contest at the plaza: each player has 150 s to trace as many of a list of 8 constellations as they can, 25 points a trace and 5 a second left. The villagers' scores (140, 100, 70) grow by a quarter per player online past the first.
- A lantern release at midnight.
- A scroll of the world's year for every member, written from the world's counters: crops harvested, fish caught, villagers met, festivals, Bloomings, the best dish.

**Hollow Eve** (autumn 14, from the third petal, Mabel judges):
- A lantern trail: players carve gourds (`work` at a carving stand) and set them along the plaza.
- Villagers hand a treat to each player in a costume (any wardrobe look other than the plain outfit, D-139) once.
- From 20:00, a gentle maze of hay and gourds on open ground near the plaza, laid by the seed hunt's rule and taken away at its end. Its centre holds a prize chest per player, and the first three through win the festival's prizes.
- Nothing in it can hurt or scare anyone past a friendly wisp that says boo.

Both are `FestivalDef`s (D-139) with games of new kinds, `trace` and `maze`.

### 5.11 The Canopy tab in v0.9

- **Heartcraft** (about 13 quests): a heart given, a sap tap, the Font, an orb bound, tiers 2 to 4, a charm, a lasting rite, a Hearth Totem, a living armor trait at 3, ends on the capstone: the Font at tier 5.
- **Stargazing and Spellweaving** (about 15): a constellation traced, a collector, a lens beam, a crystal grown, a night ritual, starmetal, a mantle, the Scribe's Table, 5 glyphs, a spell cast, a focus fighting, a turret, a familiar, ends on the capstone: an attunement with 6 perks and a tier 3 focus with a spell of 10 glyphs.
- **Aspectry and Golemcraft**, after the Thaum Core (call 43, 7 quests): a golem built, a field tended for a day, a carry line, a craft job, a ghost built by golems, a program card, a crew of 6 golems.
- **Starwatch** (short): the island found, its landmarks, Otis freed, the Fallen Star soothed.

Nine Canopy capstones stand at the end of v0.9, so the second bud opens (call 41).

### 5.12 Calling hooks

| Calling | v0.9 change |
|---|---|
| Heartwright | The Font key links the Wellspring: an orb's tank pours from any Font in the zone. Shared heart also gives everyone in the zone 2,000 VT. Perks: rituals and rites cost 25 percent less Vitality as well as Nectar |
| Arcanist | Perks: glyphs 15 percent cheaper, Aether refills 25 percent quicker, and Arcanist XP from spells cast. The scrying lens shows a spell's area and cost when a focus or book is aimed |
| Florist | Starlight on a flower field at night counts as a Growth Hyacinth |
| Engineer | The Nectar Dynamo loses half as much |
| Rancher | A Hearth Totem gives 25 percent more |
| Chef | A dish adds 20 Aether |
| Wayfarer | The Sail's constellation counts as attuned for gliding only |
| Mason | Golems on build jobs work 25 percent faster |

### 5.13 Balance values (`balance.ts`, new)

- `time`: ticksPerHour 1100, hoursPerDay 22, nightStartHour 18, nightEndHour 4;
- `vitality`: heart 200, heartBack 60 s, minHearts 2, tap 20, tapMax 1000, taps 4, totem 1, pourRate 100;
- `font`: tanks [10k, 25k, 60k, 150k, 400k], runes;
- `orbs`: [5k, 25k, 150k, 1M, 5M];
- `charms`: pouch 4, per charm;
- `rites`: per rite;
- `living`: perPiece 30, costs [2, 4, 6, 8, 10];
- `stars`: xpShare 0.1, levelXp 1000, maxLevel 13, keystoneAfter 6, showerChance 1/9, winterShower 1/5, moonPhases 8;
- `starlight`: collect 2, heightStep 0.1, heightMax 1.6, winter 2, shower 3, share 3, lensSpan 16, starmetalSec 60;
- `crystals`: found [1, 4], max 10, celestialMax 12;
- `aether`: base 100, perGlyph 10, perTier 20, regen 2, regenNear 4;
- `spells`: lengths [3, 6, 10], cooldownBase 1, cooldownPerCost 0.05, saved 8, turretNectar 2;
- `golems`: caps [8, 16, 24], drawPerStep 2, sleep [22, 6];
- `familiars`: soothed 25;
- `dynamo`: ratio 0.6, rate 64;
- `buds`: home [-58, 61];
- `fx`: max 48, maxLow 24.

### 5.14 Balance check (so the done line is reachable alone)

- **An attunement:** Astra arrives with Bloom 3 and a Looking Glass (a workbench recipe). Tracing the Plough takes a minute. The altar needs starstone from Starwatch or 64 cobblestone and 8 rock crystals sieved from gravel: about two play hours from Astra.
- **A custom spell used daily:** the Scribe's Table, three glyphs (Sable sells the first five) and an apprentice book with "Touch, Harvest, Area" make a spell that picks a 3 x 3 of crops for 55 Aether, used every check-in.
- **A golem crew maintaining a farm:** a clay golem with a harvest core and a wood golem with a plant core on two benches beside a 7 x 7 field, a put chest and a take chest of seeds, keep it harvested and replanted through banked time. That is one evening's crafting after Otis or the Scribe's Table.

## 6. Rules (`packages/sim`)

### 6.1 Time

`hoursPerDay` 22 and `ticksPerHour` 1100; the clock runs 6:00 to 4:00 and the woozy hour of D-053 moves to 4:00. Every rule that names an hour keeps its hour. Rules measured in game hours (the cafe's 2 hours, a ritual's day) take about 8 percent less real time, which the balance pass checks.

### 6.2 Heartcraft

- The Font is a processor (D-056) at its own station, with a VT tank and recipes that cost VT.
- `thorn` with the charm in hand at a Font within 4 tiles gives a heart, counted in `heartsGiven`, which grows back on the character's own event.
- Taps and the totem fill tanks on hourly live events, so banked time runs them.
- Charms are effects held while on. Their drain is taken on the character's own 1 s event while the world runs.
- Rites draw upkeep at each game hour of play and pause at 0.
- Living armor counts points from the events the sim already says (walked, harvested, crafted, picked up, hit, hits).

### 6.3 Stargazing

- `skyTonight(day)` is pure in content: the constellations up, the phase and the shower.
- `trace` is judged by `checkTrace`. A discovery joins the character's `stars`.
- `attune` and `perk` need the altar and a level.
- Starlight is a network solved on change and at every night hour. Its events wait out a frozen zone (D-110).
- A beam on iron ore keeps a start tick on the ore's cell (on the lens's state) and swaps the block after 60 s of night.

### 6.4 Spellweaving

- `castSpell(spell, caster, target, ctx)` applies a spell's effects through the same actions tools and weapons use. Utility effects go through `place`, `break` and `harvest` with the caster's reach and the spell's tier. Combat effects go through the combat engine.
- A focus fires on the weapon timer from `spellAttack`.
- A turret casts on its signal's rising edge or its timer event.
- A rune trap is a piece with a spell and an end tick.
- Aether is taken at the cast and refills on the character's 1 s event.

### 6.5 Golems and familiars

- `golemTick` is one live event per golem: plan a path to the next task with the villager planner, schedule the task for when the walk ends, and do it then.
- A golem with no task, no path or no power goes to its bench and says why (`why`, synced).
- Program cards run step by step.
- A guard golem enters a dungeon as a companion.
- Familiars follow as pets do and add their effects. Their tricks are rules where each one lands.

### 6.6 Starwatch

The pieces of 5.8 as rules of their roles, the Star Lens as a sling kind, the clock tower's gears, and the Fallen Star's shifts, opened traces and dizziness.

### 6.7 Festivals and the bud

- The `trace` and `maze` games follow the seed hunt's placing and scoring rules (D-140, D-198).
- The year scroll is worked out from the counters when Starfall ends.
- The second bud grows home by D-143's rule, gives each slot a temper level (a world flag read by the weapon rules), and sets the flag Starfall opens on.

## 7. Network protocol (`packages/protocol`)

PROTOCOL_VERSION goes from 113 to 114 with the first row that changes a synced field, and up with each later one.

### 7.1 Client to server (new)

- Heartcraft: `thorn`, `charm` (pouch slot, on or off), `rite` (a Master Stone cell: start or stop).
- Stargazing: `trace` (a constellation, the pairs of stars joined, and a target: a glass, the observatory, a plate, a boss, a contest), `attune`, `perk`, `crystal` (cut or merge).
- Spellweaving: `spellSave` (a spell), `spellInscribe` (a spell onto a focus, book or parchment in the bag), `glyphLearn` (a scroll), `turretSet`.
- Golems and familiars: `golemBuild`, `golemSet` (job, flags, chests, program), `golemRecall`, `familiarBind`, `familiarPick`.

### 7.2 Server to client (new)

- `sky` gains tonight's constellations, the moon phase and the shower.
- `stars`, `vitality`, `aether` and `spells` go to their character when they change.
- `golems` goes to the zone.

### 7.3 Synced state

- A golem (body, core, job, spot, carry, why).
- A familiar beside its character.
- A Font's tier and tank.
- A collector's and lens's state and beams.
- A rite's running or paused state.
- A rune trap.
- A turret's state.
- A player's active charms (for their looks).

### 7.4 Refusal reasons (new)

`not_night`, `not_up`, `wrong_trace`, `no_vitality`, `no_aether`, `too_long`, `glyph_unknown`, `golem_cap`, `wrong_body`, `not_bound`, `min_hearts`.

## 8. Host (`packages/host`)

- The character records of 7.2 are sent to their character.
- Golems are sent per zone, by their zone's view (D-110).
- Dev presets:
  - `lightlife` (one of every effect kind in a gallery yard);
  - `heartcraft` (a Font at tier 3 and sap);
  - `stargazing` (night, the altar, crystals);
  - `spells` (the table and every glyph);
  - `golems` (a bench, bodies, cores, flags);
  - `starwatch` (the island opened);
  - `starfall`, `hollow_eve` (the festival days);
  - `bud2` (8 capstones).

## 9. Server and database

Nothing new: everything is in the world and character saves.

## 10. Visual design and art

### 10.1 The look of deep magic

- Each school has its light:
  - Heartcraft warm rose (`petal` and `warm`), a pulse that runs out through the Font's rings each second while it works;
  - Stargazing silver blue (`sky` and `glow`), beams that shimmer along their length;
  - Spellweaving the caster's chosen color from 8, its trail drawn after every cast;
  - golems the light of their core.
- Magic lights keep D-242's breathing.
- The night is darker than before, so lit pieces, beams and the sky carry the scene. A lit home island at night should be the most beautiful view in the game.

### 10.2 Light and Life

- Effects at pixelfx's quality bar, at our scale, on the palette.
- Every effect is reviewed beside its neighbors in the gallery at 1x and 4x.
- On low lighting, ambient block effects are halved and weather on blocks is dropped. With less motion asked for, loops hold their first frame and one-shots play as a single still for 0.3 s.
- The client keeps one pool per effect sprite, so effects add no draw call past their atlas page.

### 10.3 Starwatch

New drawings, not ramp swaps (D-286), each with 3 or 4 top variants and seeded scatter decor per ring:
- the workshop's iron deck, gears and scrap;
- the grove's heartwood ground, roots and sap pools;
- the observatory's starstone mosaics and brass.

The floors below have the Clockwork Halls' brass, the Root Galleries' living walls and the Star Vault's crystal. Rooms below are dim (D-269's `look`), and the Star Vault holds the darkest night in the game, lit by crystals and the Fallen Star.

### 10.4 Set pieces (pixelfx)

New in v0.9, baked as 5.1 says:
- `fx.attune` (a constellation drawing itself around its character);
- `fx.font_tier` (a ring of runes lighting);
- `fx.vitality_give` (a heart rising into the Font);
- `fx.rite_begin`;
- `fx.trace_done`;
- `fx.starmetal` (ore turning under a beam);
- `fx.glyph_learn`;
- `fx.spell_burst` (per form, in the spell's color);
- `fx.golem_wake`;
- `fx.familiar_bind`;
- `fx.fallen_star_rise`;
- `fx.bud_open_2`;
- `fx.starfall` (the shower over the plaza);
- `fx.hollow_lantern`.

### 10.5 Checklist

- Every new sprite and effect is drawn or baked in its PR.
- The owner reviews:
  - the Light and Life rows, each by group, in the gallery and in play;
  - Starwatch's rings;
  - the night sky;
  - every set piece, before its row merges (as D-242).

## 11. Client

### 11.1 Screens and HUD

- **Heartcraft:** the Font's screen (tank, tier, what the next tier lacks, recipes); the Wellspring bar beside hearts while an orb is bound; the charm pouch in the bag; a rite's stone ghost and its panel.
- **Stargazing:** the Looking Glass and observatory tracing screen; the sky chart's "tonight"; the attunement web; a crystal's lines; lens linking (as the Nectar wand, D-251).
- **Spellweaving:** the Scribe's Table composer (form, effects, augments per effect, cost, length, name, color, test cast); the Aether bar; the turret screen.
- **Golems:** the bench screen (job, flags, chests, card, why); the program card editor (a list of picker rows).
- **Familiars:** the familiar picker at a Calling Stone.
- **Festivals:** the festival HUD for the trace contest and the maze.
- **Effects:** an effects setting (full, reduced, off) beside lighting in the world menu.

### 11.2 Zones

Starwatch like the other islands, and its dungeon floors.

## 12. Input on the three platforms

- **Tracing:**
  - Mouse: drag between stars or click one then another.
  - Touch: drag.
  - Pad: the stick moves a cursor that snaps to the nearest star, A joins, B takes back the last line.
- **Composing:** picker rows, as the services screen (D-126).
- **Casting a spellbook:** the use button.
- **Turning a charm on:** from the bag on every device.
- **Placing markers:** like blocks.
- **Linking a lens:** the use button with the linking wand, as D-251.

Nothing else is new.

## 13. Acceptance tests

Numbered after v0.8's 366. S: sim unit test. H: host integration test. C: content validation. P: Playwright. T: tool test.

**Stage A, Light and Life**

367. T: every effect file bakes to palette-only frames with an anchor, and the bake is pinned to pixelfx `5294518`.
368. C: every attack pattern, weapon class, creature attack kind, status, block material family, ground family, festival and set piece named in 5.1 has its effect in the atlas.
369. C: no sprite listed as owed in the v0.7 and v0.8 specs is still a ramp swap of a stand-in.
370. C: the atlas holds at most 4 pages of 2048 x 2048.
371. P: the effects gallery and a busy fight stay under 60 draw calls at 1920 x 1080.

**Stage B, Heartcraft**

372. S: a heart given gives its VT and grows back, never below 2 hearts and never in a zone that fights.
373. S: the Font's tier follows its rings, and its runes change speed, capacity and cost as 5.2 says.
374. S: an orb in the Font fills its binder's Wellspring up to the orb's cap.
375. S: a charm drains while on and turns off at 0 with nothing else lost.
376. S: a lasting rite pauses with a dry Wellspring and draws nothing while the world is empty.
377. S: living armor gains points by its verbs, levels within its budget and resets at Rowan.
378. H: taps and the totem fill through banked time.

**Stage C, Stargazing**

379. S: `skyTonight` gives every bright constellation on 12 of 14 nights of its seasons, dim ones on their phases and faint ones only in a shower.
380. S: `checkTrace` accepts a right trace in any order and refuses a shape with a wrong line; tracing is refused by day outside the Star Vault.
381. S: attuning gives a web whose perks need a neighbor; the keystone needs 6; a shifting star refunds.
382. S: collectors gather by crystal, height, night, season and shower, and lenses lose by purity.
383. S: iron ore under a beam for 60 s of night becomes starmetal ore.
384. S: growing, cutting and merging crystals follow 5.3, and nothing shatters.

**Stage D, Spellweaving**

385. S: a spell's cost is the sum of its glyphs, its length is capped by its focus, and an augment only changes the effect it is listed under.
386. S: `spellAttack` gives the pattern, damage and cooldown 5.4 lists, and a focus rests with no Aether.
387. S: a spellbook's Break, Place and Exchange obey reach, tier and nothing replaced, as tools do.
388. S: a turret casts on a rising signal and on its timer, from a pool's Nectar.
389. S: learning a glyph raises the reserve by 10.

**Stage E, Golems and familiars**

390. S: a golem harvests, plants, waters, chops, feeds, carries, crafts and builds inside its flags' area, at its body's speed and carry.
391. S: a golem with no path, no power or nothing to do goes to its bench and says why; nothing it carries is lost.
392. S: the golem cap follows the buds; a body refuses a job above it.
393. S: a program card runs its steps with their conditions.
394. S: a familiar binds after 25 soothed, without using the creature up, and gives its passive.
395. S: the Nectar Dynamo converts at 0.6 from a network with spare to one short of it.
396. H: a golem crew keeps a field harvested and replanted through banked time.

**Stage F, Starwatch**

397. S: star sockets, stalled golems, sap valves, root bridges and trace plates work as 5.8 says.
398. S: the Fallen Star shifts, opens a trace and sits dizzy when it is traced; Otis is freed when the gears show the painted time.
399. C: Starwatch walks from its dock to every area and dungeon room with what it and the Blooms before give, with 20 areas, 4 landmarks, 3 camps and three floors.

**Stage G, Capstones and festivals**

400. S: the Heartcraft and the Stargazing and Spellweaving capstones count as 5.11 says, and the golem quests follow the Thaum Core.
401. S: the second bud opens at 8 capstones: home grows to 120, the plot cap rises, each slot attacks a temper level higher and Starfall opens.
402. S: Starfall's trace contest and Hollow Eve's maze place, score and prize as 5.10 says, and a slept-through festival plays nothing.
403. S: the scripted solo run goes on from the Life capstones: the Font at tier 5, an attunement with 6 perks, a tier 3 focus fighting, a spellbook cast daily, a golem crew keeping a farm, Starwatch explored with Otis freed and the Fallen Star soothed with Assist off, and the second bud.
404. C: Starwatch's natural blocks have 3 or 4 top variants, its rooms name decor, and every set piece of 10.4 is in the atlas.

## 14. Performance checks

- 48 effects alive with a fight and weather on screen keep 60 fps on a mid-range phone and under 60 draw calls.
- 24 golems working with paths add under 1 ms to a tick and keep a banked hour under budget.
- A Starlight network of 40 collectors and 20 lenses solves in under 1 ms.
- `checkTrace` and `skyTonight` run in under 0.1 ms.
- 8 players with foci casting spells keep the tick under budget.
- Building Starwatch's zone takes under 10 ms.
- The load island gains a Font at tier 3, a Starlight field, a golem crew and turrets.

## 15. Build order

One PR each, in this order. Each stage ends with a deploy that is fun or beautiful on its own. Art is drawn or baked in the PR that adds its content.

| # | Stage | PR | Contains | Passes |
|---|---|---|---|---|
| 0 | A Light and Life | Tools and client | The effect library in `tools/fx-bake/effects`, effect looks, `EffectDef`, the client's effect player and pool, the effects setting, the atlas's pages | 367, 370 |
| 1 | | Effects | Weapons, statuses and hits, every pattern and class | |
| 2 | | Effects | Creatures, telegraphs, soothing, bosses' set pieces | |
| 3 | | Effects | Blocks on touch, footsteps, ambient blocks, weather on blocks | |
| 4 | | Effects | Machines, events, festivals, Bloomings, the Eddy, voyages | |
| 5 | | Art | Skies, parallax clouds, the night sky | |
| 6 | | Art | The owed drawings of v0.7 and v0.8 and the owed set pieces | 368, 369, 371 |
| 7 | B Heartcraft | Content and sim | Vitality, the Font, runes, tablets, orbs, the Wellspring, taps, the totem, charms, rites, circle rituals, sapsteel, living armor, Rowan, the longer night (6.1) | 372 to 378 |
| 8 | | Client | The Font, the Wellspring, the pouch, rites' ghosts, living armor lines | |
| 9 | C Stargazing | Content and sim | The sky, tracing, attunement and webs, Starlight, collectors, lenses, lightwells, crystals, night rituals, mantles, starmetal, Astra | 379 to 384 |
| 10 | | Client | Tracing, the web, beams, crystals, the sky chart's tonight | |
| 11 | D Spellweaving | Content and sim | Aether, glyphs, the Scribe's Table, foci, spellbooks, turrets, rune traps, Sable | 385 to 389 |
| 12 | | Client | The composer, the Aether bar, casting looks, turrets | |
| 13 | E Golems and familiars | Content and sim | Bodies, cores, benches, markers, jobs, program cards, familiars, the Nectar Dynamo | 390 to 396 |
| 14 | | Client | Golems walking and working, the bench screen, the card editor, familiars | |
| 15 | F Starwatch | Island and dungeon | The surface, three floors, its pieces, the Head Golem, the Star Lens, Otis, the Fallen Star, weapons, the chapter | 397 to 399 |
| 16 | | Client | Its pieces, the Star Lens, the boss traces, Starwatch's look | |
| 17 | G Capstones and festivals | | The two chapter capstones, the golem quests, Starfall, Hollow Eve, the second bud, the calling hooks | 400 to 402 |
| 18 | Wrap-up | | Load checks, the solo run from the Life capstones, balance pass, changelog, the owner's visual review | 403, 404 |

Rows will split when they are built, as in v0.4 to v0.8. About 30 to 40 PRs in all, the Light and Life stage about a third of them.

## 16. Definition of done

- All acceptance tests pass in CI.
- The owner has reviewed every Light and Life group, every ring of Starwatch, the night sky and every set piece in preview and in play.
- The solo check (the scripted run from the Life capstones) and a playtest succeed on the live site and on the Android test build, solo and with four players.
- The draw calls stay under 60 at 1920 x 1080, and a mid-range phone holds 60 fps with effects on full.

## 17. Open after this spec

- Names and lines of Rowan, Astra, Sable, Otis, the Head Golem and the Fallen Star (drafts for the owner).
- Where Lantern Night and Frostlight and the small events go.
- Whether villagers should have pairwise friendships and shared scenes in a later polish milestone.
- Sapsteel's tier 8 and the tier 6 orb wait for Full Bloom.

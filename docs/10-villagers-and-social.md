# 10. Villagers, Community and Social Systems

## Villagers (engine 10)

Villagers combine Terraria housing, Stardew friendship, colony jobs, daily schedules and quest chains. They are the heart of the slice-of-life side of the game and the teachers of every system.

### Arrival

- Each villager has an **arrival condition** (a list of Almanac objectives, all of which must hold) and needs a free valid home (see rooms in the world chapter).
- When the condition is met and a home exists, the villager arrives the next morning. Each Blooming brings a wave.
- Villager cap by Bloom: 4, 12, 20, 32, 32 (Canopy's rose from 28 to 32, D-277).

### Roster (32 at v1.0, one or more for every system)

Names and personalities are placeholders for the owner to rewrite.

| Villager | Role | Bloom | Teaches and sells |
|---|---|---|---|
| Fern | Gardener | 1 | Crops, seeds, hoes |
| Bram | Mason | 1 | Stone, kiln, blocks, land plots |
| Pip | Courier | 1 | Mail, licenses and Merit, order board, later the market |
| Wren | Orchardist | 1 | Resource orchards, grafting, bonsai pots |
| Odette | Smith | 2 | Metals, tool parts, reforging |
| Hazel | Cook | 2 | Cooking, kitchen, feasts |
| Basil | Cafe host | 2 | The cafe, serving, menus |
| Thatch | Rancher | 2 | Animals, feed, pets |
| Coral | Fisher | 2 | Fishing, sky nets, cloud fish |
| Posy | Potter and weaver | 2 | Pottery, loom, craft minigames |
| Linden | Carpenter | 2 | Furniture, storage tiers, home upgrades, community projects |
| Mabel | Innkeeper | 2 | Tavern, tavern games, festivals |
| Thimble | Tailor | 2 | Outfits, dyes, wardrobe |
| Marlow | Sky sailor | 3 | Sky-boat, sailing the island, sky chart |
| Ember | Tinkerer | 3 | Torque machines, contraptions |
| Atlas | Cartographer | 3 | Islands, waystones, traversal gear |
| Greta | Guard captain | 3 | Combat, weapons, dungeons, raids |
| Volt | Sparkwright | 4 | Spark power, processing, research tree |
| Cog | Logician | 4 | Ducts, signals and logic, sky rails |
| Vesper | Archivist-engineer | 4 | The Archive, pocket rooms, void quarry, Exchange Table |
| Juniper | Apothecary | 4 | Florabinding, brewing |
| Quill | Scholar | 4 | Aspectry, research, golems |
| Rowan | Heartwright | 4 | Heartcraft, rituals, Kindred Shrines |
| Astra | Astronomer | 4 | Stargazing, attunement |
| Sable | Spellwright | 4 | Spellweaving, familiars |
| Clover | Beekeeper | 4 | Bees, genetics |
| Sorrel | Agronomist | 4 | Crossbreeding, resource crops, greenhouse |
| Brie | Artisan | 4 | Kegs, jars, cheese, aging, workshops |
| The Wandering Archivist | Lore keeper | 4 | Relics, lore, museum |
| Murk | Underside native | 4 | Underside materials, light craft |
| Loom | Realm weaver | 4 | Realms, realm weaving |
| Sage | Elder | 5 | Worldseed, Tempests, Reseed |

### Quest chains

- Every villager has a chain of 8 to 12 steps across the Blooms, unlocked by hearts and by Bloom. The chain teaches their system step by step and ends with a masterwork recipe.
- Daily requests come from villagers who are currently on the island (1 to 3 per day in total).
- See the progression chapter for how villager quests relate to the Almanac.

### Friendship

- Per character, 0 to 10 hearts per villager (250 points per heart).
- Gains: daily chat, gifts (loved, liked, neutral, disliked lists, 2 gifts per week, birthday bonus), favorite meals cooked for them, completing their requests, festival moments.
- Heart thresholds: shop discounts and stock (2), a personal quest (4), a recipe or blueprint (6), a perk aura near their home (8), a keepsake accessory and a heart scene (10).
- No romance or marriage in v1.0. Friendship never decays.

### Slice of life

- **Schedules:** weekly waypoints by time block, with variants for season, weather and festivals: work spot, tavern, plaza, cafe, a friend's home, bed.
- **Villager friendships:** villagers have relationships with each other that evolve. Housing two friends near each other, seating them together at a feast or sending one with a gift for another advances small shared scenes.
- **Reactions:** villagers comment on recent world events (a Blooming, a player's milestone, weather, new decor near their home, what the cafe is serving).
- **Small moments:** birthdays, seasonal outfits, hobbies (one paints, one plays music in the plaza at dusk, one stargazes), letters in the mail, visiting players' houses.
- Pathfinding on the walkable grid with stairs, doors and bridges. If a path breaks, the villager walks as far as possible then hops there with a puff, never stuck.

### Jobs and workshops

- At the Job Board, assign a villager to a job site: tend a field, run a station, care for animals, haul between containers, fish, staff the cafe or a market stall, guard during raids.
- **Workshops chain (Canopy):** villagers gain job levels (1 to 5). Higher levels request better tools, housing and a proper workshop building (bakery, smithy, weaver, dairy, apothecary). A leveled villager in a complete workshop runs a whole production line end to end, pulling inputs from town storage and delivering outputs, with a daily ledger.
- Work rate depends on happiness. Villagers work only during work blocks.
- Jobs are the cozy route to automation and stay useful beside machines. A solo player can run a full town economy with them.

### Happiness

Per villager, from home comfort, preferred neighbors and district, a job they like, favorite meals and recent gifts. Affects prices, work rate and island rating.

## Community projects

- The town proposes buildings and improvements at the notice board: Town Hearth, bakery, bathhouse, clock tower, bridge, lighthouse, greenhouse, museum wings, cafe expansion, festival stage, observatory.
- Each project has a material list and sometimes a skill or dish requirement. Anyone donates at the construction site. Progress is visible as scaffolding fills in.
- When complete, villagers hold a small opening ceremony and the building grants a town-wide perk (bakery: daily bread in every mailbox, clock tower: longer evenings before woozy, bathhouse: energy restore).
- Players choose where each project goes with a footprint ghost, and may restyle it afterward.
- All quantities scale down for solo worlds.

## Town districts (Canopy)

- Grouping related buildings and villager homes forms a **district**: market, workshop, arcane, farm, harbor, residential.
- A district is planted with a **district banner** of its kind (D-278): it forms when enough qualifying buildings and decor sit within the banner's radius. It gains a level (1 to 3) from size and decor.
- Bonuses: market (prices, caravan stock), workshop (machine and job speed), arcane (magic resource regeneration), farm (growth, quality), harbor (sailing speed, fishing), residential (happiness).
- Districts get their own ambient sound and banner style, so the island reads like a town.

## Island rating

- 0 to 5 stars, recalculated each morning from villager count and happiness, decor score and variety, greenery, tidiness, museum completion, community projects and districts.
- Unlocks more caravan stock, festival extras, visiting merchants, cosmetic island themes.
- The rating screen lists specific suggestions.

## Festivals and events

Two festivals per season plus smaller rotating events, so most real-life weeks include something.

| Festival | Season | Minigames and features |
|---|---|---|
| Sprout Day | Spring 4 | Seed hunt race |
| Kite and Cloud Fair | Spring 11 | Kite flying course |
| Fishing Derby | Summer 5 | Timed catch contest |
| Lantern Night | Summer 12 | Co-op lantern release, fireworks crafting |
| Harvest Fair | Autumn 7 | Grange display judging, cook-off |
| Hollow Eve | Autumn 14 | Spooky-cute maze, costume parade |
| Frostlight | Winter 6 | Snowball match, gift exchange |
| Starfall | Winter 13 | Constellation tracing contest, year recap |

- **Small events:** market day, bake-off, building bee (speed-build a small project together), stargazing night, villager birthdays, cafe critic visit.
- Minigames support 1 to 8 players. Villagers fill empty seats.
- **Tavern games:** Petal Draughts (board game) and Sprig (collectible card game, cards from villagers and festivals).

## Homes and storage

- Each player can claim a house. Houses upgrade through the carpenter: more rooms, a cellar (aging casks), an attic, themed room kits (kitchen, study, workshop, greenhouse nook).
- Storage progression: chest tiers (wood, copper, iron, skysilver), labeled drawers for bulk single items, backpacks, personal lockers accessible from any locker block.

## Co-op rules

- Building and breaking: all members by default. The owner can enable **plots** for groups that want them.
- Containers are shared. Each character has a personal locker.
- Sleeping needs all online players in bed, or one player after a 60 second vote with no objection.
- Loot from creatures and bosses is instanced per player.
- Trading through a trade window or by dropping items.
- Roles: owner, member, guest. Kick and mute are owner tools.

## Chat and expression

- Text chat channels: world, party, whisper. Chat bubbles above heads. History persists per world (last 200 lines).
- Quick chat wheel and emotes for touch players. Signs and notice boards.
- Map pings. No built-in voice chat in v1.0.

## Character customization

- Creator at world join, editable at a mirror: body, skin tone, hair, eyes, outfit.
- Wardrobe with cosmetic slots separate from armor. Dyes from flowers.
- Outfits from the tailor, festivals, achievements, codex sets, Tempests.

## Decor, furniture and building variety

- **Small decor** (v0.8, D-202, inspired by Supplementaries and Quark): jars that hold an item or a bug, globes, hanging signs, ropes, cages, and item frames that show a held item on a wall.

- Content target for v1.0: 600 or more building blocks and decor pieces. 12 furniture sets (rustic, cloud, mushroom, clockwork, starry, seaside, cafe, garden, and realm sets) of 12 to 20 pieces each, many dye-able.
- Paths, fences, lamps, bridges, fountains, wall and floor patterns, windows, roofs, signs, banners.
- Furniture contributes to room comfort, districts and island rating by variety and set bonuses.
- **Blueprints:** save a region, place as a ghost, share by code.
- Photo mode with frames and filters.

## Cross-world features

- **Visiting:** open the island by invite code or friends list. Visitors are guests: no building or containers unless granted a visit pass. They can shop, eat at the cafe, fish, play minigames and sign the guest book.
- **Player market:** list item stacks for Pels, 5 percent tax, 72 hour expiry, server escrow. Accessed through Pip.
- **Mail:** letters and limited attachments to friends.
- **Friends list and profiles:** codex completion, achievements, island rating, featured builds.
- World-bound progress items are not tradable.

## Achievements, titles and leaderboards

- Achievements per profile across worlds, with titles and cosmetic rewards.
- Leaderboards (friends and global): island rating, codex completion, largest fish, festival scores, Tempest tier, cafe rating. Seasonal resets where it makes sense.
- No leaderboard ranks raw wealth.

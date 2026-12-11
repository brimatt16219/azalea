# 08. Magic

Seven schools. Each is a branch chapter (some paired) with its own resource, structures and Almanac tab. All use the shared engines: recipes (3), networks (4), item properties (5), quests and research (7), modifiers (8). All darker inspirations use the cozy reskin.

| School | Inspiration | Resource | Core idea |
|---|---|---|---|
| Florabinding | Botania | Nectar | Flowers that make and spend mana |
| Brewing | Witchery, Chrysanthemum alchemy | Essences | Cauldron potions, tonics, transmuting |
| Aspectry | Thaumcraft | Aspects | Research the hidden properties of things, infuse them |
| Golemcraft | Thaumcraft golems, Ars familiars | Cores | Helpers that do chores |
| Heartcraft | Blood Magic | Vitality | Give of yourself to power tablets, charms and rituals |
| Stargazing | Astral Sorcery | Starlight | Constellations, attunement, night rituals |
| Spellweaving | Ars Nouveau | Nectar or Starlight | Compose your own spells from glyphs |

## Florabinding

- **Nectar** is a wireless network. **Spreaders** fire visible Nectar bursts along a line of sight to pools and consumers.
- **Generating flowers** (each a puzzle about its environment):
  - Dayblossom: Nectar in sunlight. Nightshade Lily: at night. Raindrinker: in rain.
  - Emberpetal: consumes fuel. Sweet Tooth: eats cooked food, more for variety.
  - Thunderbell: bursts during storms. Windchime Iris: scales with wind.
  - Passive generators never decay: they **crowd**, sharing their output with every flower of their kind within 2 tiles, so spaced designs beat idle fields (D-234).
- **Functional flowers** spend Nectar: Tiller Tulip (hoes), Harvest Daisy (collects ripe crops), Magnet Marigold (pulls items), Growth Hyacinth (speeds crops), Watering Lotus, Lantern Lily (light and ward in dark zones), Feeding Fern (feeds animals).
- **Petal Apothecary** crafts magic flowers from flower petals by type. **Runic Table** crafts runes (seasons, elements) from Nectar.
- **Livingwood and Livingstone:** made by a Purifying Daisy from logs and stone. Tier 6 material.
- **Nectar tools and trinkets:** Bloomsteel tools repair from Nectar, rod of the skies (short flight), ring of the garden (aura growth).
- Capstone: the Verdant Conclave, a multiblock ritual plate that makes Terra-grade ingots from multiple inputs under a large Nectar draw.
- Flower types and mutations from farming matter: a Golden Dayblossom generates more, a Frozen one works at night.

## Brewing and alchemy

- **Essences** come from sacrificing flowers at the Essence Press (by type) and from creature drops.
- **Cauldron** over heat: base (water, sap, milk), reagents in order, stir count and timing. Results are potions (timed modifiers), splash tonics (area), elixirs (permanent small bonuses, limited per character), and transmutation brews (convert one material to another).
- **Attunement:** fuse a mutation or essence onto a bloom or a tool at the Alchemy Bench (Chrysanthemum feature).
- **Mutation vials**, Heirloom Charms, Eclipse Tonic (advance all growables on the island by 1 day, long cooldown, world-scoped) carry over as content.
- Recipe discovery by experimentation with a hint system: failed brews say which reagent was right.

## Aspectry

- Every item can carry **aspects** (data on `ItemDef.aspects`). Starter set of 12 primal and compound aspects: Growth, Stone, Water, Flame, Air, Light, Shade, Order, Change, Life, Craft, Dream.
- **Lens of Inquiry:** scan blocks, creatures and items to record their aspects and earn research points per aspect.
- **Research:** at the Research Desk, spend points and solve a small node-linking minigame (connect two aspects through valid intermediate aspects on a hex grid) to unlock entries in the Field Journal. Research is per character, but a finished entry can be copied into a Shared Note for other members.
- **Distilling:** the Alembic breaks items into aspect phials. Jars store them.
- **Infusion** is Aspectry's ritual on the shared ritual circle (D-237): the altar plus ring pedestals for items plus aspect jars nearby. Each recipe has an **instability** rating. Stabilizers (candles, symmetric layout, Arcana perks) lower it. Instability events are mischievous, never destructive: items hop between pedestals, the room fills with bubbles, a harmless wisp steals a hat for a minute.
- Products: Thaumium (tier 7), wands and foci for Spellweaving, travel boots, the hungry chest, warded doors, Thaum Core.
- Whimsy (a reskinned warp) was left out (D-236).
- Boss: the Unraveled, a tangle of escaped aspects, fought by dragging matching aspects to it.

## Golemcraft and familiars

- **Golems** are built from a body material (clay, wood, copper, iron, livingstone, thaumium) and a **Core** that sets the job: carry (move items between marked containers), harvest, plant, chop, mine a stone spring, feed animals, craft at a station, guard (dungeons and raids only), build from a blueprint.
- Markers define work areas and filters. Golems are visible little workers with simple pathing and a home point (a bench). Their core picks Nectar, Vitality or Starlight to run on, and with none they rest (D-329). Caps per world: 8 in Canopy, 16 after the second bud, 24 after the third.
- **Familiars** are echoes of a creature kind a character has soothed many times, bound in a ritual on the circle (D-330): one active per character, each granting a passive modifier and a small trick (owl reveals map, fox finds buried items, moth lights the dark, otter improves fishing).
- Golems and familiars use the same AI engine as creatures and pets.

## Heartcraft (cozy reskin of Blood Magic)

- **Vitality (VT)** is energy freely given. Sources: your own hearts through a Thorn Charm (costs health, which regenerates, never lethal, stops at 2 hearts), the Heartwood Tree through sap taps, befriended creatures who rest at a Hearth Totem, and Kindred Shrines.
- **Vitality Font** (altar) tiers 1 to 6, each a larger multiblock ring with runes: speed, capacity, efficiency, sacrifice bonus, displacement.
- **Sapstone tablets** (slates) are made in the Font, tier by tier, and are the school's crafting currency.
- **Wellspring:** each character's personal Vitality store, filled by a bound orb sitting in the Font. Tiered orbs raise the cap.
- **Charms** (sigils) drain the Wellspring while active: Water Charm, Ember Charm (place magma), Growth Charm, Featherfall, Swiftness, Bridge Charm (phantom blocks underfoot over the void), Magnet, Homecoming.
- **Rituals:** place ritual stones in a pattern around a Master Stone and activate with a keyed crystal. Upkeep is paid from the activator's Wellspring. Rituals: Rite of Plenty (crop growth), Rite of the Deep Well (water), Rite of Kiln-heart (magma source), Rite of Gathering (pulls drops), Rite of Mending, Rite of Fair Weather (reroll tomorrow's weather), Rite of the Open Sky (flight in a radius), Rite of Echoes (boosts Kindred Shrines).
- **Arcane array crafting** for bound gear: Sapsteel (tier 7), living armor that levels up traits by what you do while wearing it (walk for speed, farm for yield).
- Fiction: the island's life flows through you and back. Villagers treat it as old folk craft.

## Stargazing

- **Constellations** are discovered at night with a Looking Glass or the Observatory by tracing star patterns (a draw-the-lines minigame that works on touch). Which are visible depends on season and day. 12 bright (attunable), 6 dim, 3 faint.
- **Starlight** is gathered by Lightwells and Collector Crystals placed high on the island (height matters, so sky towers are useful), strongest in winter and during star showers. Lens beams route it. Liquid starlight is the fluid form.
- **Attunement:** at the Attunement Altar a character attunes to one bright constellation and gains its **perk tree** (a second, constellation-specific perk web fed by all XP earned): the Plough (farming area), the Anvil (smithing and mining), the Sail (movement and gliding), the Lantern (light and discovery), the Hearth (cooking and friendship), the Shield (defense), and others. Re-attuning is possible with a rare item.
- **Crystal tools and mantles:** grown rock crystals with size, purity and collectivity stats (item properties engine). Constellation mantles are cloaks with a signature effect.
- **Night rituals:** a Ritual Pedestal with an attuned crystal projects a constellation's effect over an area (growth, mob calm, ore regeneration in a stone spring).
- Starmetal (tier 7) forms when starlight strikes iron ore at night.

## Spellweaving

- Spells are composed at the Scribe's Table from **glyphs**: one **form** (Touch, Projectile, Self, Underfoot, Orbit, Rune trap), then **effects** (Break, Place, Harvest, Grow, Ignite, Freeze, Pull, Push, Light, Heal, Harm, Blink, Leap, Gust, Exchange), each followed by optional **augments** (Amplify, Dampen, Area, Pierce, Extend, Split, Delay, Fortune, Sensitive).
- Glyphs are unlocked by crafting them (each needs items from different systems) and by research.
- Cost is the sum of glyph costs, paid from the caster's own reserve, **Aether** (refills by itself, raised by each glyph learned, gear and Arcana, D-327). Foci and spellbooks cap spell length at 3, 6 and 10 glyphs. A combat spell fights from a weapon slot in a focus; a utility spell is cast from a held spellbook (D-327).
- `SpellInstance = { name, color, form, steps: {effect, augments[]}[] }` stored on spellbooks, staffs and enchanted tools (Spell Turrets and runes cast them automatically).
- All world-changing effects go through the same action validation as tools (reach, permissions, tier).
- Utility first: most glyphs are for farming, building and movement. Combat glyphs are a subset.

## Rituals (v0.7, D-202)

Inspired by the ritual circles of Mana and Artifice and Blood Magic. A **ritual circle** is a center altar and up to 8 pedestals around it, each holding one item. A ritual is a recipe (engine 3) whose inputs sit on the pedestals and whose catalyst goes on the altar; it plays out over a few seconds with light and sound, and needs the school's resource (Nectar, Vitality or Starlight). Every school has its own rituals, so the circle is shared furniture for all of them. A ritual never fails and never loses its items: missing pieces are shown before it starts (rule 5).

## Cross-school synergy (design intent)

- Nectar can be converted to Spark and back at a loss (Nectar Dynamo). Vitality can fuel Infusion stability. Starlight speeds Nectar flower growth at night. Aspect phials flavor potions.
- Each school offers one alternative route to automation, so a magic-only island is viable: functional flowers, golems, rituals, spell turrets.
- Full Bloom recipes need one capstone product from each school.

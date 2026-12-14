import { defineChainStep } from "../define";
import type { Objective } from "../schema";

interface Step {
  hearts: number;
  objectives: Objective[];
  items?: Record<string, number>;
}

/** A villager's chain, steps in order. Each step's name and text follow its id. */
function chain<const Name extends string>(name: Name, steps: Step[]) {
  return steps.map((step, i) =>
    defineChainStep({
      id: `chain.${name}.${i + 1}`,
      villager: `villager.${name}`,
      step: i + 1,
      hearts: step.hearts,
      name: `chain.${name}.${i + 1}.name`,
      text: `chain.${name}.${i + 1}.text`,
      objectives: step.objectives,
      rewards: {
        items: Object.entries(step.items ?? {}).map(([item, count]) => ({ item, count })),
      },
    }),
  );
}

const have = (item: string, count = 1): Objective => ({ have: { item }, count });
const haveTag = (tag: string, count = 1): Objective => ({ have: { tag }, count });
const counted = (count: string, atLeast = 1): Objective => ({ count, atLeast });
const standing = (id: string, atLeast = 1): Objective => ({ standing: id, atLeast });

/**
 * The villagers' quest chains (docs/25-milestone-v0.4-spec.md, 5.3): the
 * Bloom 1 and Bloom 2 steps of the nine who live on the island during Hearth.
 * Steps are per character. The four who come with the second Blooming get
 * theirs with the systems they teach (the cafe, animals, the tavern and the
 * wardrobe), and later Blooms add steps to every chain.
 */
export const chainSteps = [
  ...chain("fern", [
    {
      hearts: 0,
      objectives: [{ distinct: "harvested", tag: "crop", atLeast: 3 }],
      items: { "item.rich_loam": 2 },
    },
    { hearts: 2, objectives: [counted("stars:3")], items: { "item.speed_feed": 2 } },
    {
      hearts: 4,
      objectives: [counted("harvested_in:season.winter")],
      items: { "item.satchel_fine": 1 },
    },
  ]),
  ...chain("bram", [
    { hearts: 0, objectives: [have("item.brick", 20)], items: { "item.glass": 8 } },
    { hearts: 2, objectives: [{ plots: 2 }], items: { "item.bricks": 16 } },
    { hearts: 4, objectives: [standing("te.stone_spring")], items: { "item.land_seed": 1 } },
  ]),
  ...chain("pip", [
    { hearts: 0, objectives: [counted("earned", 200)], items: { "item.satchel_common": 1 } },
    { hearts: 2, objectives: [counted("fished_at:cloud")], items: { "item.bait": 10 } },
    { hearts: 4, objectives: [counted("requests", 3)], items: { "item.satchel_fine": 1 } },
  ]),
  ...chain("wren", [
    {
      hearts: 0,
      objectives: [
        {
          any: [
            counted("crafted:item.sapling_claybark"),
            counted("crafted:item.sapling_flintthorn"),
            counted("crafted:item.sapling_sandwillow"),
          ],
        },
      ],
      items: { "item.bone_meal": 6 },
    },
    { hearts: 2, objectives: [counted("picked", 10)], items: { "item.sapling_apple": 1 } },
    { hearts: 4, objectives: [counted("potted")], items: { "item.satchel_fine": 1 } },
  ]),
  ...chain("odette", [
    { hearts: 0, objectives: [have("item.copper_ingot", 5)], items: { "item.charcoal": 10 } },
    { hearts: 2, objectives: [haveTag("tool_bronze")], items: { "item.tin_ingot": 4 } },
    { hearts: 4, objectives: [have("item.iron_ingot", 5)], items: { "item.satchel_fine": 1 } },
  ]),
  ...chain("hazel", [
    { hearts: 0, objectives: [counted("cooked", 3)], items: { "item.flour": 6 } },
    { hearts: 2, objectives: [counted("discovered", 10)], items: { "item.sugar": 6 } },
    { hearts: 4, objectives: [counted("eaten", 10)], items: { "item.satchel_fine": 1 } },
  ]),
  ...chain("coral", [
    { hearts: 0, objectives: [counted("fish_found", 5)], items: { "item.bait": 10 } },
    { hearts: 2, objectives: [counted("fished", 20)], items: { "item.copper_hook": 1 } },
    { hearts: 4, objectives: [counted("fish_found", 10)], items: { "item.satchel_fine": 1 } },
  ]),
  ...chain("posy", [
    { hearts: 0, objectives: [counted("crafted:item.linen", 5)], items: { "item.clay": 16 } },
    { hearts: 2, objectives: [haveTag("pottery", 3)], items: { "item.flax_seeds": 6 } },
    { hearts: 4, objectives: [haveTag("rug", 3)], items: { "item.satchel_fine": 1 } },
  ]),
  ...chain("linden", [
    {
      hearts: 0,
      objectives: [have("item.heartwood_planks", 40)],
      items: { "item.glass": 8 },
    },
    { hearts: 2, objectives: [standing("te.door", 4)], items: { "item.stool": 2 } },
    { hearts: 4, objectives: [{ villagers: 8 }], items: { "item.satchel_fine": 1 } },
  ]),
  // Tally (5.18): a treasurer's story is about the town's accounts, and its people.
  ...chain("tally", [
    { hearts: 0, objectives: [counted("earned", 1000)], items: { "item.glass": 8 } },
    { hearts: 2, objectives: [counted("requests", 5)], items: { "item.satchel_common": 2 } },
    { hearts: 4, objectives: [{ projects: 2 }], items: { "item.satchel_fine": 1 } },
  ]),
  // The four of the second Blooming (5.3): the cafe, animals, the tavern and the wardrobe.
  ...chain("basil", [
    { hearts: 0, objectives: [counted("served", 5)], items: { "item.sugar": 6 } },
    { hearts: 2, objectives: [counted("cafe_rating", 3)], items: { "item.cafe_table": 1 } },
    { hearts: 4, objectives: [counted("served", 30)], items: { "item.satchel_fine": 1 } },
  ]),
  ...chain("thatch", [
    { hearts: 0, objectives: [counted("animals", 2)], items: { "item.hay": 20 } },
    { hearts: 2, objectives: [counted("animal_products", 10)], items: { "item.speed_feed": 2 } },
    { hearts: 4, objectives: [counted("petted", 30)], items: { "item.satchel_fine": 1 } },
  ]),
  ...chain("mabel", [
    { hearts: 0, objectives: [counted("draughts", 1)], items: { "item.berry_juice": 2 } },
    { hearts: 2, objectives: [counted("draughts_won", 3)], items: { "item.pear_cooler": 2 } },
    {
      hearts: 4,
      objectives: [counted("festival:festival.harvest_fair")],
      items: { "item.satchel_fine": 1 },
    },
  ]),
  ...chain("thimble", [
    { hearts: 0, objectives: [counted("wardrobe", 1)], items: { "item.linen": 4 } },
    { hearts: 2, objectives: [counted("dyed", 3)], items: { "item.dye_white": 2 } },
    { hearts: 4, objectives: [have("item.wool", 10)], items: { "item.satchel_fine": 1 } },
  ]),
  // v0.5 Gale (5.1): Ember's chapter is the Wind, four steps.
  ...chain("ember", [
    { hearts: 0, objectives: [counted("torque_runs", 10)], items: { "item.copper_gear": 4 } },
    { hearts: 2, objectives: [standing("te.flywheel")], items: { "item.belt": 8 } },
    { hearts: 3, objectives: [standing("te.sail", 8)], items: { "item.iron_sheet": 4 } },
    { hearts: 4, objectives: [counted("torque_runs", 200)], items: { "item.satchel_fine": 1 } },
  ]),
  // Atlas's chapter is Skyward (5.1): the voyages that fill in a chart.
  ...chain("atlas", [
    { hearts: 0, objectives: [counted("voyages", 3)], items: { "item.rope": 8 } },
    { hearts: 2, objectives: [counted("islands_found", 2)], items: { "item.rope_bridge_kit": 2 } },
    { hearts: 3, objectives: [counted("waystones", 2)], items: { "item.chart_shallows": 1 } },
    { hearts: 4, objectives: [counted("islands_found", 4)], items: { "item.satchel_fine": 1 } },
  ]),
  // Greta's chapter is the Far Islands (5.1): the fights out there, and keeping friends safe.
  ...chain("greta", [
    { hearts: 0, objectives: [counted("soothed", 25)], items: { "item.satchel_common": 2 } },
    { hearts: 2, objectives: [counted("dodged", 50)], items: { "item.wind_charm": 1 } },
    { hearts: 3, objectives: [counted("biome_bosses", 2)], items: { "item.satchel_fine": 1 } },
    { hearts: 4, objectives: [counted("biome_bosses", 3)], items: { "item.captains_sash": 1 } },
  ]),
  // Fennick's chapter is the Far Islands (5.1): the old things the islands keep.
  ...chain("fennick", [
    { hearts: 0, objectives: [counted("relic", 3)], items: { "item.stone_shovel": 1 } },
    { hearts: 2, objectives: [counted("appraised", 2)], items: { "item.satchel_common": 2 } },
    { hearts: 3, objectives: [counted("relic", 8)], items: { "item.satchel_fine": 1 } },
    { hearts: 4, objectives: [counted("appraised", 8)], items: { "item.satchel_fine": 1 } },
  ]),
  // Marlow's chapter is Sailing (5.1): the home island under sail.
  ...chain("marlow", [
    { hearts: 0, objectives: [standing("te.sail", 8)], items: { "item.cloud_bait": 8 } },
    { hearts: 2, objectives: [counted("sailed", 1)], items: { "item.satchel_common": 2 } },
    { hearts: 3, objectives: [counted("sailed", 3)], items: { "item.satchel_fine": 1 } },
    {
      hearts: 4,
      objectives: [counted("sailed:region.storm_belt", 1)],
      items: { "item.satchel_fine": 1 },
    },
  ]),
  // Tansy's chapter is the Far Islands too (5.1): light caught and kept.
  ...chain("tansy", [
    { hearts: 0, objectives: [counted("framed", 4)], items: { "item.glass_rose": 8 } },
    { hearts: 2, objectives: [counted("keepsakes", 1)], items: { "item.satchel_common": 2 } },
    { hearts: 3, objectives: [counted("framed", 16)], items: { "item.satchel_fine": 1 } },
    { hearts: 4, objectives: [counted("keepsakes", 4)], items: { "item.satchel_fine": 1 } },
  ]),
  // Volt's chapter is Canopy's tech side (v0.6, 5.1): Spark from a dynamo to a stored night.
  ...chain("volt", [
    { hearts: 0, objectives: [standing("te.dynamo")], items: { "item.copper_cable": 8 } },
    { hearts: 2, objectives: [counted("wires", 3)], items: { "item.copper_spool": 2 } },
    { hearts: 3, objectives: [standing("te.solar_panel", 4)], items: { "item.satchel_fine": 1 } },
    // The last step ends on the Tender's schematic, a keepsake of how the first gardens were tended.
    {
      hearts: 4,
      objectives: [counted("spark_stored", 20000)],
      items: { "item.tender_schematic": 1 },
    },
  ]),
  // Nell's chapter is the machines (v0.6, 5.8): the works running again, at home.
  ...chain("nell", [
    {
      hearts: 0,
      objectives: [standing("te.electric_furnace")],
      items: { "item.tenders_brass": 2 },
    },
    { hearts: 2, objectives: [standing("te.alloy_smelter")], items: { "item.satchel_common": 2 } },
    { hearts: 3, objectives: [counted("spark_runs", 10)], items: { "item.satchel_fine": 1 } },
    {
      hearts: 4,
      objectives: [counted("formed:pattern.storm_engine", 1)],
      items: { "item.satchel_fine": 2 },
    },
  ]),
  // Cog's chapter is the ducts (v0.6, 5.1): things finding their own way home.
  ...chain("cog", [
    { hearts: 0, objectives: [standing("te.extractor", 2)], items: { "item.item_duct": 16 } },
    { hearts: 2, objectives: [counted("ducted", 500)], items: { "item.filter_duct": 4 } },
    { hearts: 3, objectives: [standing("te.filter_duct", 4)], items: { "item.satchel_fine": 1 } },
    { hearts: 4, objectives: [counted("ducted", 5000)], items: { "item.satchel_fine": 2 } },
  ]),
  // Juniper's chapter is Canopy's magic side (v0.7, 5.2): a garden that tends itself.
  ...chain("juniper", [
    { hearts: 0, objectives: [standing("te.dayblossom", 2)], items: { "item.rimebell_seeds": 4 } },
    { hearts: 2, objectives: [counted("nectar_made", 5000)], items: { "item.satchel_common": 2 } },
    { hearts: 3, objectives: [standing("te.harvest_daisy")], items: { "item.satchel_fine": 1 } },
    // The last step ends on the Tender's herbarium, the flowers the Tender pressed in Wisteria Reach.
    {
      hearts: 4,
      objectives: [counted("purified", 16)],
      items: { "item.tender_herbarium": 1 },
    },
  ]),
  // Sorrel's chapter is Canopy's farming side (v0.8, 5.14): seeds that get better.
  ...chain("sorrel", [
    { hearts: 0, objectives: [standing("te.crop_sticks", 2)], items: { "item.crop_sticks": 4 } },
    { hearts: 2, objectives: [counted("bred", 5)], items: { "item.satchel_common": 2 } },
    { hearts: 3, objectives: [counted("crossed", 1)], items: { "item.satchel_fine": 1 } },
    // The last step ends on the Tender's seed book: what the first gardener kept, line by line.
    { hearts: 4, objectives: [counted("analyzed", 10)], items: { "item.tender_seedbook": 1 } },
  ]),
  // Clover's chapter is the apiary (v0.8, 5.14): bees that breed true.
  ...chain("clover", [
    { hearts: 0, objectives: [counted("queens", 1)], items: { "item.frame_plain": 2 } },
    { hearts: 2, objectives: [counted("bee_cycles", 60)], items: { "item.satchel_common": 2 } },
    { hearts: 3, objectives: [counted("bee_mutations", 1)], items: { "item.satchel_fine": 1 } },
    // The last step ends on the Tender's hive journal, the bees the Tender kept on the Ark.
    { hearts: 4, objectives: [counted("bees_bred", 20)], items: { "item.tender_hive_journal": 1 } },
  ]),
  // The Archivist's chapter is the museum (v0.8, 5.14): the island's story, set out to be seen.
  ...chain("archivist", [
    { hearts: 0, objectives: [counted("exhibited", 10)], items: { "item.paper": 8 } },
    { hearts: 2, objectives: [counted("fished_at:void", 3)], items: { "item.satchel_common": 2 } },
    { hearts: 3, objectives: [counted("relics_restored", 1)], items: { "item.satchel_fine": 1 } },
    // The last step ends on the Tender's catalogue, the list of what the Ark carried.
    { hearts: 4, objectives: [counted("museum_sets", 3)], items: { "item.tender_catalogue": 1 } },
  ]),
  // Hollis's chapter is the Tender's seeds (v0.8, 5.14): lines kept, crossed and handed on.
  ...chain("hollis", [
    { hearts: 0, objectives: [counted("analyzed", 3)], items: { "item.heirloom_charm": 1 } },
    { hearts: 2, objectives: [counted("bred", 5)], items: { "item.satchel_common": 2 } },
    { hearts: 3, objectives: [counted("crossed", 2)], items: { "item.satchel_fine": 1 } },
    // The last step ends on the Tender's seed packet, the last seeds the Ark carried.
    { hearts: 4, objectives: [counted("bred", 20)], items: { "item.tenders_seed_packet": 1 } },
  ]),
  // Otis's chapter is the Tender's clock (v0.9, 5.7): golems built, wound and set to work.
  ...chain("otis", [
    { hearts: 0, objectives: [counted("golems", 1)], items: { "item.golem_bench": 1 } },
    { hearts: 2, objectives: [counted("golems", 4)], items: { "item.satchel_common": 2 } },
    { hearts: 3, objectives: [counted("golem_jobs", 50)], items: { "item.satchel_fine": 1 } },
    // The last step ends on the key that wound the Tender's clock.
    { hearts: 4, objectives: [counted("golem_jobs", 300)], items: { "item.tenders_clock_key": 1 } },
  ]),
  // Rowan's chapter is the Heartwood Tree (v0.9, 5.7): what the island gives back.
  ...chain("rowan", [
    {
      hearts: 0,
      objectives: [counted("vitality_given", 2000)],
      items: { "item.heart_rune_blank": 4 },
    },
    { hearts: 2, objectives: [counted("font_tier", 2)], items: { "item.satchel_common": 2 } },
    {
      hearts: 3,
      objectives: [counted("vitality_given", 10000)],
      items: { "item.satchel_fine": 1 },
    },
    // The last step ends on the Tender's letter, left in the Heartwood Tree's roots.
    {
      hearts: 4,
      objectives: [counted("font_tier", 3)],
      items: { "item.tender_heart_letter": 1 },
    },
  ]),
  // Astra's chapter is the night sky (v0.9, 5.7): what the Tender watched for.
  ...chain("astra", [
    { hearts: 0, objectives: [counted("traced", 3)], items: { "item.star_chart": 2 } },
    { hearts: 2, objectives: [counted("beams", 2)], items: { "item.satchel_common": 2 } },
    { hearts: 3, objectives: [counted("crystal", 5)], items: { "item.satchel_fine": 1 } },
    // The last step ends on the Tender's star map, the sky as it was before it broke.
    { hearts: 4, objectives: [counted("night_rituals", 1)], items: { "item.tender_star_map": 1 } },
  ]),
  // Sable's chapter is the craft of spells (v0.9, 5.7): what the Tender wrote down.
  ...chain("sable", [
    { hearts: 0, objectives: [counted("glyphs", 6)], items: { "item.spell_parchment": 2 } },
    { hearts: 2, objectives: [counted("spells_cast", 20)], items: { "item.satchel_common": 2 } },
    { hearts: 3, objectives: [counted("glyphs", 15)], items: { "item.satchel_fine": 1 } },
    // The last step ends on the Tender's grimoire page, the spell that held the sky.
    { hearts: 4, objectives: [counted("glyphs", 24)], items: { "item.tender_grimoire": 1 } },
  ]),
  // Brie's chapter is the cellar (v0.8, 5.14): good things made slowly.
  ...chain("brie", [
    { hearts: 0, objectives: [counted("artisan_goods", 15)], items: { "item.hoop": 4 } },
    { hearts: 2, objectives: [counted("artisan_goods", 40)], items: { "item.satchel_common": 2 } },
    { hearts: 3, objectives: [counted("aged", 3)], items: { "item.satchel_fine": 1 } },
    // The last step ends on the Tender's recipe card, the cheese the Tender made on the Ark.
    {
      hearts: 4,
      objectives: [counted("artisan_goods", 100)],
      items: { "item.tender_recipe_card": 1 },
    },
  ]),
  // Quill's chapter is Aspectry (v0.7, 5.2): what a thing is made of, written down.
  ...chain("quill", [
    { hearts: 0, objectives: [counted("scanned", 20)], items: { "item.paper": 8 } },
    { hearts: 2, objectives: [counted("researched", 2)], items: { "item.ink": 4 } },
    { hearts: 3, objectives: [counted("notes_read", 1)], items: { "item.satchel_fine": 1 } },
    // The last step ends on the Tender's notebook, how the Tender read aspects in Wisteria Reach.
    {
      hearts: 4,
      objectives: [counted("researched", 6)],
      items: { "item.tender_notebook": 1 },
    },
  ]),
  // Wick's chapter is the Reach's books (v0.7, 5.2): what was written, kept and passed on.
  ...chain("wick", [
    { hearts: 0, objectives: [counted("notes_read", 1)], items: { "item.candle": 4 } },
    { hearts: 2, objectives: [counted("brewed", 3)], items: { "item.satchel_common": 2 } },
    { hearts: 3, objectives: [counted("enchants", 2)], items: { "item.satchel_fine": 1 } },
    { hearts: 4, objectives: [counted("researched", 8)], items: { "item.satchel_fine": 2 } },
  ]),
] as const;

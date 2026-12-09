import { balance, content } from "@azalea/content";
import type { ItemStack } from "@azalea/sim";

/**
 * Dev tools (D-086): one preset per stage of the build, to playtest it
 * without playing up to it. The same presets give the local "Kit: " worlds
 * their bags. A preset finishes quests (with everything they need) and sets
 * world flags, may set the hour and the weather, and puts its things in the
 * bag of whoever asked. Nothing is taken away and nothing a player built is
 * touched (rule 5).
 */
export interface DevKit {
  readonly id: string;
  /** Shown on the button. Dev text, not in the i18n table. */
  readonly label: string;
  readonly items: readonly ItemStack[];
  readonly quests?: readonly string[];
  readonly flags?: readonly string[];
  readonly hour?: number;
  readonly weather?: string;
  /** Runs the clock to the next 6:00, for what happens at dawn (an island docking). */
  readonly dawn?: true;
  /** Home arrives in this region at once (the Storm Belt, which only sailing reaches). */
  readonly region?: string;
  /** Callings straight to a rank, with their tools; the Calling Stones stand and wake (v0.7). */
  readonly callings?: { readonly callings: readonly string[]; readonly rank: number };
}

const sproutCapstone = content.blooms.find((bloom) => bloom.index === 1)?.capstone;
const hearthCapstone = content.blooms.find((bloom) => bloom.index === 2)?.capstone;
/** After the first Blooming: the Hearth recipes are open. */
const BLOOMED = ["bloom.1"];

export const DEV_KITS: readonly DevKit[] = [
  {
    id: "machines",
    label: "Sprout: sieve, kiln, bed",
    items: [
      { item: "item.sieve", count: 1 },
      { item: "item.dirt", count: 4 },
      { item: "item.string_mesh", count: 1 },
      { item: "item.kiln", count: 1 },
      { item: "item.clay", count: 1 },
      { item: "item.twig", count: 1 },
      { item: "item.bed", count: 1 },
      { item: "item.torch", count: 2 },
    ],
  },
  {
    id: "garden",
    label: "Sprout: garden and sky",
    items: [
      { item: "item.bonsai_pot", count: 1 },
      { item: "item.sapling", count: 1 },
      { item: "item.bone_meal", count: 4 },
      { item: "item.daisy_seeds", count: 2 },
      { item: "item.compost_barrel", count: 1 },
      { item: "item.compost_worm", count: 1 },
      { item: "item.silk_moth_cocoon", count: 1 },
      { item: "item.leaves", count: 4 },
      { item: "item.mystery_pod", count: 2 },
      { item: "item.dirt", count: 4 },
      { item: "item.land_seed", count: 3 },
    ],
  },
  {
    id: "build",
    label: "Blocks to build with",
    items: [
      "item.heartwood_planks",
      "item.cobblestone",
      "item.dirt",
      "item.bricks",
      "item.glass",
      "item.plank_slab",
      "item.plank_stairs",
      "item.ladder",
      "item.plank_fence",
      "item.sand",
      "item.gravel",
      "item.heartwood_log",
      "item.cobble_slab",
      "item.cobble_stairs",
      "item.brick_slab",
      "item.clay_block",
    ].map((item) => ({ item, count: 64 })),
  },
  {
    id: "bloom",
    label: "Sprout capstone done",
    items: [],
    quests: sproutCapstone ? [sproutCapstone] : [],
  },
  {
    id: "burrow",
    label: "Sprout: the Hollow Burrow docks",
    // The island the first Bloom asks for, then dawn: the Meadow Shelf drifts in (6.9).
    quests: ["quest.sprout.island_drifts"],
    dawn: true,
    items: [
      { item: "item.twig_blade", count: 1 },
      { item: "item.thistle_knives", count: 1 },
      { item: "item.reed_bow", count: 1 },
      { item: "item.bloom_staff", count: 1 },
      { item: "item.turnip", count: 10 },
      { item: "item.dirt", count: 6 },
      { item: "item.torch", count: 4 },
    ],
  },
  {
    id: "smith",
    label: "Hearth: smelt and smith",
    flags: BLOOMED,
    items: [
      { item: "item.sieve", count: 1 },
      { item: "item.gravel", count: 4 },
      { item: "item.furnace", count: 1 },
      { item: "item.copper_chunk", count: 1 },
      { item: "item.charcoal", count: 2 },
      { item: "item.anvil", count: 1 },
      { item: "item.tool_bench", count: 1 },
      { item: "item.copper_ingot", count: 2 },
      { item: "item.wood_handle", count: 1 },
      { item: "item.wood_binding", count: 1 },
      { item: "item.flint_mesh", count: 1 },
    ],
  },
  {
    id: "forge",
    label: "Hearth: axe and food",
    flags: BLOOMED,
    items: [
      { item: "item.wood_axe", count: 1, inst: { durability: 120 } },
      { item: "item.turnip", count: 4 },
      { item: "item.carrot", count: 4 },
      { item: "item.potato", count: 4 },
      { item: "item.bean", count: 4 },
    ],
  },
  {
    id: "fields",
    label: "Hearth: fields and mutations",
    flags: BLOOMED,
    items: [
      { item: "item.wood_hoe", count: 1, inst: { durability: 120 } },
      { item: "item.turnip_seeds", count: 8 },
      { item: "item.pumpkin_seeds", count: 4 },
      { item: "item.sprinkler_copper", count: 1 },
      { item: "item.speed_feed", count: 4 },
      { item: "item.rich_loam", count: 4 },
      { item: "item.button_cap_spore", count: 2 },
      { item: "item.turnip", count: 3, inst: { stars: 3, mutation: "mutation.golden" } },
      { item: "item.turnip", count: 2, inst: { stars: 2, mutation: "mutation.giant" } },
      { item: "item.apple", count: 1, inst: { stars: 1, mutation: "mutation.wet" } },
      { item: "item.daisy", count: 1, inst: { stars: 0, mutation: "mutation.rainbow" } },
      { item: "item.turnip", count: 5, inst: { stars: 1 } },
      { item: "item.cherry", count: 2, inst: { stars: 2, mutation: "mutation.moonlit" } },
      { item: "item.heartwood_log", count: 2 },
    ],
  },
  {
    id: "kitchen",
    label: "Hearth: a kitchen",
    flags: BLOOMED,
    items: [
      { item: "item.pot", count: 1 },
      { item: "item.campfire", count: 1 },
      { item: "item.counter", count: 1 },
      { item: "item.pantry", count: 1 },
      { item: "item.turnip", count: 6, inst: { stars: 1 } },
      { item: "item.water_cup", count: 6 },
      { item: "item.potato", count: 4 },
      { item: "item.bean", count: 4 },
      { item: "item.carrot", count: 4 },
      { item: "item.wood_axe", count: 1, inst: { durability: 120 } },
    ],
  },
  {
    id: "waters",
    label: "Hearth: fishing and the crate",
    flags: BLOOMED,
    items: [
      { item: "item.wood_rod", count: 1 },
      { item: "item.bait", count: 8 },
      { item: "item.shipping_crate", count: 1 },
      { item: "item.turnip", count: 12 },
      { item: "item.turnip", count: 4, inst: { stars: 2 } },
      { item: "item.potato", count: 8 },
      { item: "item.wood_bucket_water", count: 1, inst: { charges: 4 } },
    ],
  },
  {
    id: "crafts",
    label: "Hearth: crafts and storage",
    flags: BLOOMED,
    items: [
      { item: "item.pottery_wheel", count: 1 },
      { item: "item.loom", count: 1 },
      { item: "item.kiln", count: 1 },
      { item: "item.clay", count: 12 },
      { item: "item.charcoal", count: 6 },
      { item: "item.fiber", count: 24 },
      { item: "item.linen", count: 6, inst: { stars: 1 } },
      { item: "item.poppy", count: 2 },
      { item: "item.wood_chest", count: 1 },
      { item: "item.copper_chest_kit", count: 1 },
      { item: "item.iron_chest_kit", count: 1 },
      { item: "item.drawer", count: 1 },
      { item: "item.backpack", count: 1 },
      { item: "item.cobblestone", count: 64 },
    ],
  },
  {
    id: "town",
    label: "Hearth: the town",
    flags: BLOOMED,
    // A board for orders and projects, and a locker that opens once its owner has slept in a bed.
    items: [
      { item: "item.notice_board", count: 1 },
      { item: "item.kit_cottage", count: 1 },
      { item: "item.locker", count: 1 },
      { item: "item.bed", count: 1 },
      { item: "item.brick", count: 60 },
      { item: "item.cobblestone", count: 64 },
      { item: "item.heartwood_planks", count: 40 },
    ],
  },
  {
    id: "ranch",
    label: "Hearth: a barn and a pet",
    flags: BLOOMED,
    // A cottage kit stands up a closed room: with a trough and a feeder and no bed it is a barn.
    items: [
      { item: "item.kit_cottage", count: 1 },
      { item: "item.trough", count: 1 },
      { item: "item.feeder", count: 1 },
      { item: "item.clucker_basket", count: 1 },
      { item: "item.woolie_basket", count: 1 },
      { item: "item.pet_basket", count: 1 },
      { item: "item.hay", count: 20 },
      { item: "item.clay_bucket_water", count: 1 },
    ],
  },
  {
    id: "rootcellar",
    label: "Hearth: the Rootcellar docks",
    flags: BLOOMED,
    // The town holds, then dawn: Mosswood drifts in east of the island (D-142).
    quests: ["quest.hearth.island_drifts"],
    dawn: true,
    items: [
      { item: "item.twig_blade", count: 1 },
      { item: "item.reed_bow", count: 1 },
      { item: "item.turnip", count: 10 },
      { item: "item.torch", count: 4 },
    ],
  },
  {
    id: "hearthBloom",
    label: "Hearth capstone done (bloom at the Azalea)",
    items: [],
    quests: hearthCapstone ? [hearthCapstone] : [],
  },
  {
    id: "works",
    label: "Gale: glue, a piston, track and carts",
    flags: ["bloom.1", "bloom.2"],
    // Enough track for a loop with a junction, a train of three and a lift (acceptance 223 to 228).
    items: [
      { item: "item.hand_crank", count: 1 },
      { item: "item.shaft", count: 8 },
      { item: "item.piston", count: 1 },
      { item: "item.piston_pole", count: 2 },
      { item: "item.handle", count: 2 },
      { item: "item.glue", count: 1 },
      { item: "item.track_straight", count: 48 },
      { item: "item.track_curve", count: 8 },
      { item: "item.track_junction", count: 1 },
      { item: "item.track_booster", count: 2 },
      { item: "item.track_buffer", count: 2 },
      { item: "item.engine_cart", count: 1 },
      { item: "item.rider_cart", count: 1 },
      { item: "item.cargo_cart", count: 1 },
      { item: "item.hand_cart", count: 1 },
      { item: "item.winder", count: 1 },
      { item: "item.zipline_post", count: 2 },
    ],
  },
  {
    id: "spark",
    label: "Canopy: a dynamo, cables, poles and wires",
    flags: ["bloom.1", "bloom.2", "bloom.3"],
    // A windmill's Torque into a dynamo, a stored night and a wire over a roof (v0.6, 8).
    items: [
      { item: "item.windmill_bearing", count: 1 },
      { item: "item.sail", count: 8 },
      { item: "item.dynamo", count: 1 },
      { item: "item.stirling", count: 1 },
      { item: "item.charcoal", count: 16 },
      { item: "item.solar_panel", count: 2 },
      { item: "item.copper_cable", count: 16 },
      { item: "item.iron_cable", count: 8 },
      { item: "item.copper_connector", count: 4 },
      { item: "item.wood_pole", count: 4 },
      { item: "item.copper_spool", count: 4 },
      { item: "item.transformer_low", count: 1 },
      { item: "item.copper_capacitor", count: 1 },
    ],
  },
  {
    id: "ladder",
    label: "Canopy: the ore ladder, cards and sides",
    flags: ["bloom.1", "bloom.2", "bloom.3"],
    // Spark machines, their cards, funnels and chests with cards (v0.6, 6.3 and call 45).
    items: [
      { item: "item.solar_panel", count: 4 },
      { item: "item.copper_cable", count: 8 },
      { item: "item.pulverizer", count: 1 },
      { item: "item.washer", count: 1 },
      { item: "item.electric_furnace", count: 1 },
      { item: "item.copper_chunk", count: 16 },
      { item: "item.speed_card", count: 2 },
      { item: "item.efficiency_card", count: 1 },
      { item: "item.capacity_card", count: 1 },
      { item: "item.funnel", count: 2 },
      { item: "item.iron_chest", count: 2 },
      { item: "item.backpack", count: 1 },
      { item: "item.magnet_card", count: 1 },
      { item: "item.compacting_card", count: 1 },
      { item: "item.filter_card", count: 1 },
      { item: "item.sorting_card", count: 1 },
    ],
  },
  {
    id: "lines",
    label: "Canopy: ducts, pipes, pumps and arms",
    flags: ["bloom.1", "bloom.2", "bloom.3"],
    // Item ducts, fluid lines and the Torque arms (v0.6, 5.3, 5.4).
    items: [
      { item: "item.item_duct", count: 32 },
      { item: "item.filter_duct", count: 4 },
      { item: "item.extractor", count: 2 },
      { item: "item.wood_chest", count: 4 },
      { item: "item.fluid_pipe", count: 16 },
      { item: "item.valve", count: 2 },
      { item: "item.fluid_tank", count: 3 },
      { item: "item.pump", count: 1 },
      { item: "item.solar_panel", count: 2 },
      { item: "item.waterwheel", count: 1 },
      { item: "item.shaft", count: 8 },
      { item: "item.deployer", count: 1 },
      { item: "item.harvester_arm", count: 1 },
      { item: "item.mech_crafter", count: 1 },
      { item: "item.turnip_seeds", count: 16 },
      { item: "item.bone_meal", count: 16 },
    ],
  },
  {
    id: "signals",
    label: "Canopy: signals and logic",
    flags: ["bloom.1", "bloom.2", "bloom.3"],
    // Sensors, wire, gates and actuators, with the probe (v0.6, 5.5).
    items: [
      { item: "item.probe", count: 1 },
      { item: "item.lever", count: 4 },
      { item: "item.button", count: 2 },
      { item: "item.signal_wire", count: 64 },
      { item: "item.lamp", count: 4 },
      { item: "item.signal_door", count: 2 },
      { item: "item.and_gate", count: 2 },
      { item: "item.or_gate", count: 2 },
      { item: "item.not_gate", count: 2 },
      { item: "item.latch_gate", count: 2 },
      { item: "item.timer_gate", count: 2 },
      { item: "item.counter_gate", count: 2 },
      { item: "item.compare_gate", count: 1 },
      { item: "item.player_sensor", count: 2 },
      { item: "item.clock_sensor", count: 1 },
      { item: "item.container_sensor", count: 1 },
      { item: "item.wood_chest", count: 2 },
      { item: "item.note_block", count: 2 },
    ],
  },
  {
    id: "rails",
    label: "Canopy: stations and Spark engines",
    flags: ["bloom.1", "bloom.2", "bloom.3"],
    // A loop's worth of track, stations, a charging station on solar, a Spark engine and riders (v0.6, 5.7).
    items: [
      { item: "item.track_straight", count: 64 },
      { item: "item.track_curve", count: 8 },
      { item: "item.track_junction", count: 2 },
      { item: "item.station", count: 3 },
      { item: "item.charging_station", count: 1 },
      { item: "item.solar_panel", count: 4 },
      { item: "item.rail_signal", count: 4 },
      { item: "item.station_driver", count: 1 },
      { item: "item.spark_engine_cart", count: 1 },
      { item: "item.rider_cart", count: 2 },
      { item: "item.cargo_cart", count: 1 },
      { item: "item.funnel", count: 2 },
      { item: "item.wood_chest", count: 2 },
    ],
  },
  {
    id: "turbine",
    label: "Canopy: the Steam Turbine and the Storm Engine",
    flags: ["bloom.1", "bloom.2", "bloom.3"],
    // Every piece of both big works, water for the boiler and fuel (v0.6, 5.6).
    items: [
      { item: "item.steam_turbine", count: 1 },
      { item: "item.turbine_shaft", count: 4 },
      { item: "item.steel_plating", count: 16 },
      { item: "item.turbine_firebox", count: 1 },
      { item: "item.boiler_inlet", count: 1 },
      { item: "item.charcoal", count: 32 },
      { item: "item.pump", count: 1 },
      { item: "item.fluid_pipe", count: 16 },
      { item: "item.storm_engine", count: 1 },
      { item: "item.skysilver_frame", count: 64 },
      { item: "item.stormglass_coil", count: 12 },
      { item: "item.storm_heart", count: 1 },
      { item: "item.storm_rod", count: 1 },
      { item: "item.iron_cable", count: 16 },
      { item: "item.iron_capacitor", count: 1 },
    ],
  },
  {
    id: "eddy",
    label: "Gale: the Eddy docks",
    flags: ["bloom.1", "bloom.2"],
    // A Keeper far away soothed, then dawn: the islet drifts in west of the island (D-179).
    quests: content.eddies.flatMap((eddy) => eddy.docksAfter),
    dawn: true,
    items: [
      { item: "item.gale_cutlass", count: 1 },
      { item: "item.turnip", count: 10 },
    ],
  },
  {
    id: "hollow",
    label: "Gale: a boat for Mushroom Hollow",
    flags: ["bloom.1", "bloom.2"],
    // A dock and a boat to set on it, and what the Hollow's puzzles and fights want (5.6).
    quests: [],
    items: [
      { item: "item.sky_dock", count: 1 },
      { item: "item.sky_boat", count: 1 },
      { item: "item.gale_cutlass", count: 1 },
      { item: "item.seed_sling", count: 1 },
      { item: "item.stone_pickaxe", count: 1 },
      { item: "item.turnip", count: 10 },
    ],
  },
  {
    id: "dune",
    label: "Gale: a boat for Dune Atoll",
    flags: ["bloom.1", "bloom.2"],
    // A dock and a boat for the Trade Winds, and what the Atoll's puzzles and fights want (5.6).
    quests: [],
    items: [
      { item: "item.sky_dock", count: 1 },
      { item: "item.sky_boat", count: 1 },
      { item: "item.gale_cutlass", count: 1 },
      { item: "item.seed_sling", count: 1 },
      { item: "item.ember_lantern", count: 1 },
      { item: "item.stone_pickaxe", count: 1 },
      { item: "item.turnip", count: 10 },
    ],
  },
  {
    id: "ruins",
    label: "Gale: a boat for the Ancient Ruins",
    flags: ["bloom.1", "bloom.2"],
    // A dock and a boat for the Trade Winds, and what the Ruins' bells and fights want (5.6).
    quests: [],
    items: [
      { item: "item.sky_dock", count: 1 },
      { item: "item.sky_boat", count: 1 },
      { item: "item.gale_cutlass", count: 1 },
      { item: "item.seed_sling", count: 1 },
      { item: "item.stone_pickaxe", count: 1 },
      { item: "item.turnip", count: 10 },
    ],
  },
  {
    id: "frost",
    label: "Gale: a boat for Frost Spire",
    flags: ["bloom.1", "bloom.2"],
    // A dock and a boat for the Shallows, a torch and the lantern for the thaw pillars (D-187).
    quests: [],
    items: [
      { item: "item.sky_dock", count: 1 },
      { item: "item.sky_boat", count: 1 },
      { item: "item.gale_cutlass", count: 1 },
      { item: "item.seed_sling", count: 1 },
      { item: "item.ember_lantern", count: 1 },
      { item: "item.torch", count: 4 },
      { item: "item.iron_pickaxe", count: 1 },
      { item: "item.turnip", count: 10 },
    ],
  },
  {
    id: "ember",
    label: "Gale: home in the Storm Belt, a boat for Ember Crag",
    flags: ["bloom.1", "bloom.2"],
    // Home sails into the Storm Belt at once; a dock, a boat and water for the vents (D-193).
    region: "region.storm_belt",
    quests: [],
    items: [
      { item: "item.sky_dock", count: 1 },
      { item: "item.sky_boat", count: 1 },
      { item: "item.gale_cutlass", count: 1 },
      { item: "item.seed_sling", count: 1 },
      { item: "item.ember_lantern", count: 1 },
      { item: "item.wood_bucket_water", count: 1 },
      { item: "item.iron_pickaxe", count: 1 },
      { item: "item.turnip", count: 10 },
    ],
  },
  {
    id: "foundry",
    label: "Canopy: a boat for the Silent Foundry",
    flags: ["bloom.1", "bloom.2", "bloom.3", "opened.island.silent_foundry"],
    // The Silent Foundry charted as if Volt had come, a dock, a boat and cable for its power rooms (D-224).
    quests: [],
    items: [
      { item: "item.sky_dock", count: 1 },
      { item: "item.sky_boat", count: 1 },
      { item: "item.gale_cutlass", count: 1 },
      { item: "item.gale_longbow", count: 1 },
      { item: "item.ember_lantern", count: 1 },
      { item: "item.copper_cable", count: 32 },
      { item: "item.signal_wire", count: 16 },
      { item: "item.and_gate", count: 2 },
      { item: "item.iron_pickaxe", count: 1 },
      { item: "item.turnip", count: 10 },
    ],
  },
  {
    id: "roost",
    label: "Gale: the Gale Roost docks",
    flags: ["bloom.1", "bloom.2"],
    // A voyage to every region done, then dawn: the Storm Reef drifts in north of the island (D-196).
    quests: ["quest.gale.the_roost_drifts"],
    dawn: true,
    items: [
      { item: "item.gale_cutlass", count: 1 },
      { item: "item.gale_longbow", count: 1 },
      { item: "item.seed_sling", count: 1 },
      { item: "item.turnip", count: 10 },
      { item: "item.torch", count: 4 },
    ],
  },
  {
    id: "sail",
    label: "Gale: sails and the Helm",
    flags: ["bloom.1", "bloom.2"],
    // A mast with sails to join to it and the Helm, to sail home to a neighboring region (5.11).
    quests: [],
    items: [
      { item: "item.helm", count: 1 },
      { item: "item.mast_bearing", count: 1 },
      { item: "item.sail", count: 16 },
      { item: "item.stone_rod", count: 1 },
    ],
  },
  {
    id: "callings",
    label: "Canopy: three callings at rank 8",
    flags: ["bloom.1", "bloom.2", "bloom.3"],
    // The stones awake and three callings ready for their capstones (v0.7, section 8).
    callings: {
      callings: ["calling.engineer", "calling.mason", "calling.wayfarer"],
      rank: balance.callings.capstoneRank,
    },
    items: [{ item: "item.dirt", count: 64 }],
  },
  {
    id: "flowers",
    label: "Canopy: magic flowers, spreaders and a pool",
    flags: ["bloom.1", "bloom.2", "bloom.3"],
    // A flower farm's pieces, the wand to bind them and what the pool and daisy turn (v0.7, 8).
    items: [
      { item: "item.tending_wand", count: 1 },
      { item: "item.petal_apothecary", count: 1 },
      { item: "item.dayblossom", count: 4 },
      { item: "item.nightshade_lily", count: 4 },
      { item: "item.emberpetal", count: 1 },
      { item: "item.charcoal", count: 16 },
      { item: "item.thunderbell", count: 1 },
      { item: "item.watering_lotus", count: 1 },
      { item: "item.harvest_daisy", count: 1 },
      { item: "item.purifying_daisy", count: 1 },
      { item: "item.copper_spreader", count: 2 },
      { item: "item.stone_pool", count: 1 },
      { item: "item.iron_ingot", count: 4 },
      { item: "item.heartwood_log", count: 8 },
      { item: "item.cobblestone", count: 16 },
      { item: "item.daisy", count: 8 },
      { item: "item.clover", count: 8 },
      { item: "item.bluebell", count: 8 },
      { item: "item.rimebell", count: 4 },
      { item: "item.stormwort", count: 4 },
      { item: "item.duskpetal", count: 4 },
      { item: "item.windwisp", count: 4 },
      { item: "item.turnip_seeds", count: 16 },
    ],
  },
  {
    id: "brewing",
    label: "Canopy: a cauldron, a press and reagents",
    flags: ["bloom.1", "bloom.2", "bloom.3"],
    // Juniper's pieces and enough to try a few brews (v0.7, 5.4, D-252).
    items: [
      { item: "item.cauldron", count: 1 },
      { item: "item.essence_press", count: 1 },
      { item: "item.campfire", count: 1 },
      { item: "item.bottle", count: 24 },
      { item: "item.wood_bucket_water", count: 2 },
      { item: "item.milk", count: 4 },
      { item: "item.sugar", count: 8 },
      { item: "item.salt", count: 8 },
      { item: "item.ash", count: 8 },
      { item: "item.glow_moss", count: 8 },
      { item: "item.essence_zephyr", count: 6 },
      { item: "item.essence_fairy", count: 6 },
      { item: "item.essence_stellar", count: 6 },
      { item: "item.essence_lunar", count: 6 },
      { item: "item.essence_solar", count: 6 },
      { item: "item.essence_shadow", count: 6 },
      { item: "item.windwisp", count: 8 },
      { item: "item.eclipse_tonic", count: 1 },
    ],
  },
  {
    id: "rituals",
    label: "Canopy: a ritual circle and its inputs",
    flags: ["bloom.1", "bloom.2", "bloom.3"],
    // A circle, its pools and the Conclave's inputs (v0.7, 5.5, D-253).
    items: [
      { item: "item.ritual_altar", count: 1 },
      { item: "item.pedestal", count: 8 },
      { item: "item.living_pool", count: 2 },
      { item: "item.livingstone", count: 9 },
      { item: "item.font_key", count: 1 },
      { item: "item.bloomsteel_ingot", count: 1 },
      { item: "item.skysilver_ingot", count: 1 },
      { item: "item.verdant_blend", count: 1 },
      { item: "item.bone_meal", count: 8 },
      { item: "item.essence_grove", count: 2 },
      { item: "item.essence_solar", count: 2 },
      { item: "item.essence_fairy", count: 2 },
      { item: "item.essence_tide", count: 2 },
      { item: "item.essence_storm", count: 4 },
      { item: "item.rune_water", count: 2 },
    ],
  },
  {
    id: "night",
    label: "Night (20:00)",
    // A bed to sleep through it and torches to light it (acceptance test 88).
    items: [
      { item: "item.bed", count: 1 },
      { item: "item.torch", count: 2 },
    ],
    hour: balance.sleep.fromHour,
  },
  { id: "rain", label: "Rain", items: [], weather: "weather.rain" },
];

export function devKit(id: string): DevKit | undefined {
  return DEV_KITS.find((kit) => kit.id === id);
}

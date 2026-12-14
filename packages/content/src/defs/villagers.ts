import { defineBloom, defineVillager } from "../define";
import type { ItemRef, Objective, VillagerDef, VillagerMood } from "../schema";

/** Each villager's lines follow their id: three for each time and for rain, two for a home to fix. */
const SAYS: Record<VillagerMood, number> = {
  morning: 3,
  day: 3,
  evening: 3,
  rain: 3,
  home_broken: 2,
};

/** Lines a key's list has, named `villager.<name>.<key>.<n>`. */
const keys = (name: string, key: string, count: number): string[] =>
  Array.from({ length: count }, (_, i) => `villager.${name}.${key}.${i + 1}`);

type Schedule = VillagerDef["schedule"];

/**
 * The day most villagers keep (docs/25-milestone-v0.4-spec.md, 6.2): home at
 * waking, out at their work spot, the plaza in the afternoon, home for the
 * evening and bed at night. A villager with a day of their own passes it in.
 */
const DAY: Schedule = [
  { from: 6, to: 8, at: "home" },
  { from: 8, to: 13, at: "work", rain: "home" },
  { from: 13, to: 18, at: "plaza", rain: "friend" },
  { from: 18, to: 21, at: "home" },
  { from: 21, to: 28, at: "bed" },
];

interface Person {
  look: { hair: string; outfit: string };
  arrival: Objective[];
  buys: VillagerDef["buys"];
  birthday: [season: "spring" | "summer" | "autumn" | "winter", day: number];
  loved: ItemRef[];
  liked: ItemRef[];
  disliked?: ItemRef[];
  favoriteDishes: string[];
  friends: string[];
  schedule?: Schedule;
  requests: VillagerDef["requests"];
  /** Jobs they like (6.2). */
  jobs?: VillagerDef["jobs"];
  /** Lines of their 4 heart scene, and where it walks to before the last one. */
  scene: { lines: number; walk: "work" | "plaza" | "home" | "friend" };
  /** Rescued from a dungeon (D-152): outside the villager cap (D-319). */
  rescued?: true;
}

/** Each villager's signature weapon (5.11, D-099), defined in `defs/combat.ts`. */
const SIGNATURE: Readonly<Record<string, string>> = {
  fern: "trowel",
  bram: "masons_maul",
  pip: "satchel_slingshot",
  wren: "orchard_staff",
  odette: "forge_hammer",
  hazel: "pepper_pot",
  coral: "harpoon",
  posy: "shuttle",
  linden: "plumb_line",
  tally: "ledger",
  basil: "serving_tray",
  thatch: "shepherds_crook",
  mabel: "keg_mallet",
  thimble: "pin_cushion",
  ember: "spanner",
  atlas: "map_tube",
  greta: "banner_pike",
  marlow: "signal_flare",
  fennick: "prospectors_pick",
  tansy: "glass_wand",
  volt: "arc_rod",
  cog: "gearwheel",
  nell: "rivet_driver",
  juniper: "herb_flask",
  quill: "inkquill",
  wick: "candle_staff",
  sorrel: "grafting_knife",
  clover: "hive_staff",
  brie: "rolling_pin",
  archivist: "lantern_of_pages",
  hollis: "seedkeepers_sling",
  rowan: "heartwood_staff",
  astra: "star_chart_bow",
  sable: "ink_quill",
  otis: "clockwork_mallet",
};

function villager<const Name extends string>(name: Name, person: Person) {
  const lines = Object.fromEntries(
    Object.entries(SAYS).map(([mood, count]) => [mood, keys(name, mood, count)]),
  ) as Record<VillagerMood, string[]>;
  const says = keys(name, "scene", person.scene.lines).map((say) => ({ say }));
  return defineVillager({
    id: `villager.${name}`,
    name: `villager.${name}.name`,
    role: `villager.${name}.role`,
    arrival: person.arrival,
    ...(person.rescued ? { rescued: true as const } : {}),
    look: person.look,
    lines,
    station: `station.villager.${name}`,
    buys: person.buys,
    birthday: { season: `season.${person.birthday[0]}`, day: person.birthday[1] },
    likes: { loved: person.loved, liked: person.liked, disliked: person.disliked ?? [] },
    favoriteDishes: person.favoriteDishes,
    friends: person.friends,
    schedule: person.schedule ?? DAY,
    requests: person.requests,
    ...(person.jobs ? { jobs: person.jobs } : {}),
    scenes: [
      {
        id: `scene.${name}.4`,
        hearts: 4,
        steps: [...says.slice(0, -1), { walk: person.scene.walk }, ...says.slice(-1)],
      },
    ],
    weapon: `weapon.${SIGNATURE[name] ?? name}`,
    talk: {
      hearts: [
        keys(name, "hearts_0", 2),
        keys(name, "hearts_3", 2),
        keys(name, "hearts_6", 2),
        keys(name, "hearts_9", 2),
      ],
      birthday: keys(name, "birthday", 1),
      gift: {
        loved: keys(name, "gift_loved", 1),
        liked: keys(name, "gift_liked", 1),
        neutral: keys(name, "gift_neutral", 1),
        disliked: keys(name, "gift_disliked", 1),
      },
      react: {
        blooming: keys(name, "react_blooming", 1),
        project: keys(name, "react_project", 1),
        feast: keys(name, "react_feast", 1),
      },
    },
  });
}

const FIRST_PETAL: Objective = { flag: "bloom.1" };
const SECOND_PETAL: Objective = { flag: "bloom.2" };
const item = (id: string): ItemRef => ({ item: `item.${id}` });
const tag = (name: string): ItemRef => ({ tag: name });

/**
 * The neighbors. The first four come after the first Blooming (D-055). Five
 * more come during Hearth, each once the island uses what they know (D-094).
 * The four of the second Blooming arrive with it (stage F). Each buys a few
 * kinds of thing (v0.3, 5.10). Names, likes and lines are drafts for the owner to rewrite (open
 * question 4 in the decisions log, D-093).
 */
export const villagers = [
  villager("fern", {
    jobs: ["field"],
    look: { hair: "bun", outfit: "sprout" },
    arrival: [FIRST_PETAL],
    buys: { refs: [{ tag: "crop" }, { tag: "flower" }], perDay: 40 },
    birthday: ["spring", 6],
    loved: [item("strawberry"), item("daisy"), item("rich_loam")],
    liked: [tag("crop"), tag("flower"), tag("seed")],
    disliked: [tag("ore")],
    favoriteDishes: ["item.garden_salad"],
    friends: ["villager.wren", "villager.thatch"],
    requests: [
      { kind: "bring", refs: [tag("crop")], count: [3, 6] },
      { kind: "bring", refs: [tag("flower")], count: [1, 3] },
    ],
    scene: { lines: 5, walk: "work" },
  }),
  villager("bram", {
    jobs: ["machine"],
    look: { hair: "crop", outfit: "slate" },
    arrival: [FIRST_PETAL],
    buys: { refs: [{ item: "item.cobblestone" }, { tag: "ore" }], perDay: 64 },
    birthday: ["autumn", 2],
    loved: [item("flint"), item("brick"), item("turnip_soup")],
    liked: [tag("stone"), tag("ore"), item("pebble")],
    disliked: [tag("flower")],
    favoriteDishes: ["item.turnip_soup"],
    friends: ["villager.odette"],
    requests: [
      { kind: "bring", refs: [item("cobblestone")], count: [10, 30] },
      { kind: "bring", refs: [item("brick")], count: [5, 15] },
    ],
    scene: { lines: 5, walk: "plaza" },
  }),
  villager("pip", {
    jobs: ["fish"],
    look: { hair: "cap", outfit: "sunny" },
    arrival: [FIRST_PETAL],
    buys: { refs: [{ tag: "fish" }], perDay: 20 },
    birthday: ["summer", 10],
    loved: [tag("fish"), item("satchel_fine")],
    liked: [tag("satchel"), item("rope"), item("silk")],
    disliked: [item("dust")],
    favoriteDishes: ["item.fish_cakes"],
    friends: ["villager.coral"],
    requests: [
      { kind: "catch", refs: [tag("fish")], count: [1, 2] },
      { kind: "bring", refs: [item("fiber")], count: [10, 20] },
    ],
    scene: { lines: 5, walk: "friend" },
  }),
  villager("wren", {
    jobs: ["field"],
    look: { hair: "braid", outfit: "russet" },
    arrival: [FIRST_PETAL, { count: "grown:resource_tree", atLeast: 1 }],
    buys: { refs: [{ tag: "fruit" }, { tag: "wood" }], perDay: 40 },
    birthday: ["spring", 13],
    loved: [item("cherry"), item("apple"), item("sapling")],
    liked: [tag("fruit"), tag("wood"), item("bonsai_pot")],
    disliked: [item("charcoal")],
    favoriteDishes: ["item.cherry_tart"],
    friends: ["villager.fern"],
    requests: [
      { kind: "bring", refs: [tag("fruit")], count: [2, 5] },
      { kind: "bring", refs: [item("sapling")], count: [1, 2] },
    ],
    scene: { lines: 5, walk: "work" },
  }),
  villager("odette", {
    jobs: ["machine"],
    look: { hair: "tail", outfit: "anvil" },
    arrival: [FIRST_PETAL, { count: "formed:pattern.foundry", atLeast: 1 }],
    buys: { refs: [{ tag: "ingot" }, { tag: "ore" }], perDay: 32 },
    birthday: ["winter", 5],
    loved: [item("iron_ingot"), item("bronze_ingot"), item("pan_fried_fish")],
    liked: [tag("ingot"), tag("ore"), item("charcoal")],
    disliked: [tag("rug")],
    favoriteDishes: ["item.pan_fried_fish"],
    friends: ["villager.bram"],
    requests: [
      { kind: "bring", refs: [tag("ingot")], count: [2, 5] },
      { kind: "bring", refs: [item("charcoal")], count: [5, 10] },
    ],
    scene: { lines: 5, walk: "work" },
  }),
  villager("hazel", {
    jobs: ["cafe", "field"],
    look: { hair: "bob", outfit: "berry" },
    arrival: [FIRST_PETAL, { count: "discovered", atLeast: 5 }],
    buys: { refs: [{ tag: "dish" }, { tag: "ingredient" }], perDay: 20 },
    birthday: ["autumn", 11],
    loved: [item("onion"), item("flour"), item("garden_stew")],
    liked: [tag("dish"), tag("crop"), tag("mushroom")],
    disliked: [item("dust")],
    favoriteDishes: ["item.garden_stew"],
    friends: ["villager.basil"],
    requests: [
      { kind: "cook", refs: [tag("dish")], count: [1, 1] },
      { kind: "bring", refs: [item("flour")], count: [3, 6] },
    ],
    scene: { lines: 5, walk: "work" },
  }),
  villager("coral", {
    jobs: ["fish"],
    look: { hair: "tuft", outfit: "reef" },
    arrival: [FIRST_PETAL, { count: "fish_found", atLeast: 3 }],
    buys: { refs: [{ tag: "fish" }], perDay: 20 },
    birthday: ["summer", 3],
    loved: [item("moon_ray"), item("starscale"), item("fish_chowder")],
    liked: [tag("fish"), tag("bait"), tag("fishing_rod")],
    disliked: [tag("ore")],
    favoriteDishes: ["item.fish_chowder"],
    friends: ["villager.pip"],
    schedule: [
      { from: 6, to: 12, at: "work", rain: "work" },
      { from: 12, to: 17, at: "plaza", rain: "home" },
      { from: 17, to: 21, at: "friend" },
      { from: 21, to: 28, at: "bed" },
    ],
    requests: [
      { kind: "catch", refs: [tag("fish")], count: [1, 3] },
      { kind: "bring", refs: [item("bait")], count: [5, 10] },
    ],
    scene: { lines: 5, walk: "work" },
  }),
  villager("posy", {
    jobs: ["machine"],
    look: { hair: "bun", outfit: "clay" },
    arrival: [
      FIRST_PETAL,
      {
        any: [
          { standing: "te.pottery_wheel", atLeast: 1 },
          { standing: "te.loom", atLeast: 1 },
        ],
      },
    ],
    buys: { refs: [{ tag: "cloth" }, { tag: "pottery" }, { tag: "rug" }], perDay: 20 },
    birthday: ["spring", 9],
    loved: [item("linen"), item("rug_bluebell"), item("clay_pot")],
    liked: [tag("pottery"), tag("rug"), tag("flower")],
    disliked: [item("charcoal")],
    favoriteDishes: ["item.flower_tea"],
    friends: ["villager.thimble"],
    requests: [
      { kind: "bring", refs: [item("clay")], count: [10, 20] },
      { kind: "craft", refs: [item("linen")], count: [1, 3] },
    ],
    scene: { lines: 5, walk: "home" },
  }),
  villager("linden", {
    jobs: ["machine"],
    look: { hair: "cap", outfit: "pine" },
    // The town needs a carpenter once it has outgrown a handful of houses.
    arrival: [FIRST_PETAL, { villagers: 6 }],
    buys: { refs: [{ tag: "wood" }, { item: "item.glass" }], perDay: 64 },
    birthday: ["winter", 11],
    loved: [item("heartwood_planks"), item("glass"), item("bread")],
    liked: [tag("wood"), item("glass"), item("rope")],
    disliked: [item("dust")],
    favoriteDishes: ["item.bread"],
    friends: ["villager.mabel"],
    requests: [
      { kind: "bring", refs: [item("heartwood_planks")], count: [20, 40] },
      { kind: "bring", refs: [item("glass")], count: [5, 10] },
    ],
    scene: { lines: 5, walk: "plaza" },
  }),
  // The tenth Hearth villager (5.18, D-100): comes once 8 villagers live here.
  villager("tally", {
    look: { hair: "bob", outfit: "ledger" },
    arrival: [FIRST_PETAL, { villagers: 8 }],
    buys: { refs: [{ tag: "dish" }], perDay: 10 },
    birthday: ["autumn", 13],
    loved: [item("glass"), item("pear_cooler"), tag("dish")],
    liked: [item("brick"), item("copper_ingot"), tag("pottery")],
    disliked: [item("dust")],
    favoriteDishes: ["item.pear_cooler"],
    friends: ["villager.pip"],
    requests: [
      { kind: "bring", refs: [item("glass")], count: [3, 6] },
      { kind: "bring", refs: [item("copper_ingot")], count: [2, 4] },
    ],
    scene: { lines: 5, walk: "plaza" },
  }),
  // The four of the second Blooming (D-094): the cafe, the ranch, the tavern and the tailor.
  villager("basil", {
    jobs: ["cafe"],
    look: { hair: "tail", outfit: "linen" },
    arrival: [SECOND_PETAL],
    buys: { refs: [{ tag: "dish" }], perDay: 20 },
    birthday: ["summer", 8],
    loved: [tag("dish"), item("flower_tea"), item("bluebell")],
    liked: [tag("flower"), tag("pottery"), item("sugar")],
    disliked: [item("dust")],
    favoriteDishes: ["item.flower_tea"],
    friends: ["villager.hazel"],
    schedule: [
      { from: 6, to: 9, at: "home" },
      { from: 9, to: 18, at: "cafe", rain: "cafe", festival: "plaza" },
      { from: 18, to: 21, at: "friend" },
      { from: 21, to: 28, at: "bed" },
    ],
    requests: [
      { kind: "cook", refs: [tag("dish")], count: [1, 2] },
      { kind: "bring", refs: [tag("flower")], count: [3, 6] },
    ],
    scene: { lines: 5, walk: "work" },
  }),
  villager("thatch", {
    jobs: ["animals", "field"],
    look: { hair: "crop", outfit: "hay" },
    arrival: [SECOND_PETAL],
    buys: { refs: [{ tag: "ranch" }, { tag: "feed" }], perDay: 20 },
    birthday: ["autumn", 6],
    loved: [item("hay"), item("egg"), item("carrot")],
    liked: [tag("feed"), tag("crop"), tag("ranch")],
    disliked: [tag("ore")],
    favoriteDishes: ["item.garden_stew"],
    friends: ["villager.fern"],
    schedule: [
      { from: 6, to: 12, at: "work", rain: "work" },
      { from: 12, to: 17, at: "plaza", rain: "home", festival: "plaza" },
      { from: 17, to: 20, at: "work" },
      { from: 20, to: 28, at: "bed" },
    ],
    requests: [
      { kind: "bring", refs: [item("hay")], count: [10, 20] },
      { kind: "bring", refs: [item("carrot")], count: [3, 6] },
    ],
    scene: { lines: 5, walk: "work" },
  }),
  villager("mabel", {
    jobs: ["cafe"],
    look: { hair: "braid", outfit: "wine" },
    arrival: [SECOND_PETAL],
    buys: { refs: [{ tag: "dish" }, { tag: "fruit" }], perDay: 20 },
    birthday: ["winter", 1],
    loved: [item("berry_juice"), item("pear_cooler"), item("festival_ribbon")],
    liked: [tag("fruit"), tag("dish"), item("game_table")],
    disliked: [item("dust")],
    favoriteDishes: ["item.berry_juice"],
    friends: ["villager.linden"],
    schedule: [
      { from: 6, to: 10, at: "home" },
      { from: 10, to: 14, at: "plaza", rain: "tavern", festival: "plaza" },
      { from: 14, to: 24, at: "tavern" },
      { from: 24, to: 28, at: "bed" },
    ],
    requests: [
      { kind: "bring", refs: [tag("fruit")], count: [3, 6] },
      { kind: "cook", refs: [tag("dish")], count: [1, 1] },
    ],
    scene: { lines: 5, walk: "plaza" },
  }),
  villager("thimble", {
    jobs: ["machine"],
    look: { hair: "tuft", outfit: "lilac" },
    arrival: [SECOND_PETAL],
    buys: { refs: [{ tag: "cloth" }, { tag: "ranch" }, { tag: "rug" }], perDay: 20 },
    birthday: ["spring", 2],
    loved: [item("wool"), item("linen"), tag("dye")],
    liked: [tag("cloth"), tag("rug"), tag("flower")],
    disliked: [item("charcoal")],
    favoriteDishes: ["item.flower_tea"],
    friends: ["villager.posy"],
    requests: [
      { kind: "bring", refs: [item("wool")], count: [3, 6] },
      { kind: "craft", refs: [item("linen")], count: [2, 4] },
    ],
    scene: { lines: 5, walk: "home" },
  }),
  // v0.5 Gale (5.1, D-150): each arrives once the island uses what they teach.
  villager("ember", {
    jobs: ["machine"],
    look: { hair: "cap", outfit: "soot" },
    arrival: [SECOND_PETAL, { count: "torque_runs", atLeast: 1 }],
    buys: { refs: [{ tag: "ingot" }, { tag: "sheet" }, { tag: "gear" }], perDay: 20 },
    birthday: ["summer", 4],
    loved: [item("copper_gear"), item("iron_sheet"), item("bronze_ingot")],
    liked: [tag("ingot"), tag("torque"), tag("ore")],
    disliked: [tag("flower")],
    favoriteDishes: ["item.garden_stew"],
    friends: ["villager.odette", "villager.bram"],
    schedule: [
      { from: 6, to: 9, at: "home" },
      { from: 9, to: 13, at: "work", rain: "work" },
      { from: 13, to: 17, at: "plaza", rain: "friend", festival: "plaza" },
      { from: 17, to: 21, at: "work" },
      { from: 21, to: 28, at: "bed" },
    ],
    requests: [
      { kind: "bring", refs: [item("copper_ingot")], count: [4, 8] },
      { kind: "craft", refs: [item("copper_gear")], count: [2, 4] },
    ],
    scene: { lines: 5, walk: "work" },
  }),
  villager("atlas", {
    look: { hair: "braid", outfit: "chart" },
    arrival: [SECOND_PETAL, { count: "islands_found", atLeast: 1 }],
    buys: { refs: [{ tag: "fish" }, { tag: "ore" }, { tag: "ingot" }], perDay: 20 },
    birthday: ["autumn", 8],
    loved: [item("chart_storm_belt"), item("moon_ray"), item("flower_tea")],
    liked: [tag("fish"), tag("ore"), item("rope")],
    disliked: [item("hay")],
    favoriteDishes: ["item.fish_chowder"],
    friends: ["villager.coral", "villager.pip"],
    schedule: [
      { from: 6, to: 8, at: "home" },
      { from: 8, to: 12, at: "work", rain: "home" },
      { from: 12, to: 18, at: "plaza", rain: "friend", festival: "plaza" },
      { from: 18, to: 22, at: "work" },
      { from: 22, to: 28, at: "bed" },
    ],
    requests: [
      { kind: "bring", refs: [item("rope")], count: [4, 8] },
      { kind: "bring", refs: [tag("fish")], count: [1, 3] },
    ],
    scene: { lines: 5, walk: "plaza" },
  }),
  villager("greta", {
    look: { hair: "crop", outfit: "guard" },
    arrival: [SECOND_PETAL, { count: "biome_bosses", atLeast: 1 }],
    buys: { refs: [{ tag: "ingot" }, { tag: "ore" }], perDay: 20 },
    birthday: ["winter", 9],
    loved: [item("captains_sash"), item("iron_ingot"), item("garden_stew")],
    liked: [tag("weapon"), tag("ingot"), tag("dish")],
    disliked: [tag("flower")],
    favoriteDishes: ["item.garden_stew"],
    friends: ["villager.odette", "villager.atlas"],
    schedule: [
      { from: 6, to: 8, at: "home" },
      { from: 8, to: 12, at: "work", rain: "work" },
      { from: 12, to: 17, at: "plaza", rain: "friend", festival: "plaza" },
      { from: 17, to: 21, at: "work" },
      { from: 21, to: 28, at: "bed" },
    ],
    requests: [
      { kind: "bring", refs: [item("iron_ingot")], count: [3, 6] },
      { kind: "cook", refs: [tag("dish")], count: [1, 2] },
    ],
    scene: { lines: 5, walk: "plaza" },
  }),
  villager("marlow", {
    look: { hair: "tail", outfit: "sail" },
    arrival: [SECOND_PETAL, { standing: "te.helm", atLeast: 1 }],
    buys: { refs: [{ tag: "fish" }, item("linen")], perDay: 20 },
    birthday: ["spring", 12],
    loved: [item("chart_shallows"), item("sunstone"), item("fish_chowder")],
    liked: [tag("fish"), item("rope"), item("linen")],
    disliked: [item("clay")],
    favoriteDishes: ["item.fish_chowder"],
    friends: ["villager.atlas", "villager.coral"],
    schedule: [
      { from: 6, to: 9, at: "home" },
      { from: 9, to: 13, at: "work", rain: "work" },
      { from: 13, to: 18, at: "plaza", rain: "friend", festival: "plaza" },
      { from: 18, to: 22, at: "work" },
      { from: 22, to: 28, at: "bed" },
    ],
    requests: [
      { kind: "bring", refs: [item("linen")], count: [3, 6] },
      { kind: "bring", refs: [tag("fish")], count: [2, 4] },
    ],
    scene: { lines: 5, walk: "plaza" },
  }),
  // A rescued villager (5.1, D-152): Fennick slept in the Sealed Vault until
  // its turning statues were aimed together, and comes home on that flag.
  villager("fennick", {
    look: { hair: "cap", outfit: "dig" },
    arrival: [{ flag: "freed.villager.fennick" }],
    rescued: true,
    buys: { refs: [{ tag: "relic" }, { tag: "ore" }], perDay: 20 },
    birthday: ["summer", 6],
    loved: [item("relic_clock_hand"), item("old_gear"), item("pear_cooler")],
    liked: [tag("relic"), tag("ore"), item("rope")],
    disliked: [tag("fish")],
    favoriteDishes: ["item.pear_cooler"],
    friends: ["villager.atlas", "villager.wren"],
    schedule: [
      { from: 6, to: 9, at: "home" },
      { from: 9, to: 13, at: "work", rain: "home" },
      { from: 13, to: 18, at: "plaza", rain: "friend", festival: "plaza" },
      { from: 18, to: 22, at: "work" },
      { from: 22, to: 28, at: "bed" },
    ],
    requests: [
      { kind: "bring", refs: [item("old_gear")], count: [3, 6] },
      { kind: "bring", refs: [tag("ore")], count: [4, 8] },
    ],
    scene: { lines: 5, walk: "plaza" },
  }),
  // A rescued villager (5.1, D-152): Tansy waited in a pillar of ice in the
  // Glacier Halls until it thawed, and comes home on that flag.
  villager("tansy", {
    look: { hair: "bun", outfit: "glass" },
    arrival: [{ flag: "freed.villager.tansy" }],
    rescued: true,
    buys: { refs: [{ tag: "glass" }, { tag: "keepsake" }], perDay: 30 },
    birthday: ["winter", 7],
    loved: [item("frost_crystal"), item("glass_keepsake"), item("cherry_tart")],
    liked: [tag("glass"), tag("flower"), item("sand")],
    disliked: [item("gravel")],
    favoriteDishes: ["item.cherry_tart"],
    friends: ["villager.ember", "villager.posy"],
    schedule: [
      { from: 6, to: 10, at: "home" },
      { from: 10, to: 14, at: "work", rain: "home" },
      { from: 14, to: 18, at: "plaza", rain: "friend", festival: "plaza" },
      { from: 18, to: 21, at: "work" },
      { from: 21, to: 28, at: "bed" },
    ],
    requests: [
      { kind: "bring", refs: [item("sand")], count: [8, 16] },
      { kind: "bring", refs: [tag("flower")], count: [2, 4] },
    ],
    scene: { lines: 5, walk: "plaza" },
  }),
  // v0.6 (5.1): Volt arrives once a Spark generator has run, after the third Blooming.
  villager("volt", {
    jobs: ["machine"],
    look: { hair: "tuft", outfit: "volt" },
    arrival: [{ flag: "bloom.3" }, { count: "spark_runs", atLeast: 1 }],
    buys: { refs: [{ tag: "ingot" }, item("spark_dust"), item("copper_cable")], perDay: 20 },
    birthday: ["summer", 12],
    loved: [item("conductive_alloy"), item("skysilver_ingot"), item("pear_cooler")],
    liked: [tag("ingot"), tag("spark"), item("glass")],
    disliked: [item("hay")],
    favoriteDishes: ["item.pear_cooler"],
    friends: ["villager.ember", "villager.tansy"],
    schedule: [
      { from: 6, to: 9, at: "home" },
      { from: 9, to: 13, at: "work", rain: "home" },
      { from: 13, to: 17, at: "plaza", rain: "friend", festival: "plaza" },
      { from: 17, to: 22, at: "work" },
      { from: 22, to: 28, at: "bed" },
    ],
    requests: [
      { kind: "bring", refs: [item("copper_ingot")], count: [4, 8] },
      { kind: "bring", refs: [item("spark_dust")], count: [2, 4] },
    ],
    scene: { lines: 5, walk: "work" },
  }),
  // v0.6 (5.1): Cog arrives once a duct has carried 100 items, after the third Blooming.
  villager("cog", {
    jobs: ["machine"],
    look: { hair: "bob", outfit: "cog" },
    arrival: [{ flag: "bloom.3" }, { count: "ducted", atLeast: 100 }],
    buys: { refs: [item("copper_ingot"), item("glass"), item("copper_gear")], perDay: 20 },
    birthday: ["autumn", 5],
    loved: [item("conductive_alloy"), item("copper_gear"), item("cherry_tart")],
    liked: [tag("ingot"), tag("logistics"), item("linen")],
    disliked: [item("gravel")],
    favoriteDishes: ["item.cherry_tart"],
    friends: ["villager.volt", "villager.pip"],
    schedule: [
      { from: 6, to: 9, at: "home" },
      { from: 9, to: 13, at: "work", rain: "home" },
      { from: 13, to: 17, at: "plaza", rain: "friend", festival: "plaza" },
      { from: 17, to: 21, at: "work" },
      { from: 21, to: 28, at: "bed" },
    ],
    requests: [
      { kind: "bring", refs: [item("glass")], count: [4, 8] },
      { kind: "bring", refs: [item("copper_ingot")], count: [4, 8] },
    ],
    scene: { lines: 5, walk: "work" },
  }),
  // A rescued villager (5.8, D-152): Nell slept in a stalled lift in the
  // Overseer's Gallery until its sockets had power, and comes home on that flag.
  villager("nell", {
    jobs: ["machine"],
    look: { hair: "braid", outfit: "nell" },
    arrival: [{ flag: "freed.villager.nell" }],
    rescued: true,
    buys: { refs: [{ tag: "ingot" }, item("copper_gear"), item("tenders_brass")], perDay: 20 },
    birthday: ["spring", 9],
    loved: [item("tenders_brass"), item("copper_gear"), item("cherry_tart")],
    liked: [tag("ingot"), tag("card"), item("oil_shale")],
    disliked: [item("hay")],
    favoriteDishes: ["item.cherry_tart"],
    friends: ["villager.volt", "villager.cog"],
    schedule: [
      { from: 6, to: 9, at: "home" },
      { from: 9, to: 13, at: "work", rain: "home" },
      { from: 13, to: 17, at: "plaza", rain: "friend", festival: "plaza" },
      { from: 17, to: 21, at: "work" },
      { from: 21, to: 28, at: "bed" },
    ],
    requests: [
      { kind: "bring", refs: [item("copper_gear")], count: [3, 6] },
      { kind: "bring", refs: [item("tenders_brass")], count: [1, 3] },
    ],
    scene: { lines: 5, walk: "work" },
  }),
  // v0.7 stage B (5.2): Juniper the apothecary arrives once a magic flower has made Nectar.
  villager("juniper", {
    jobs: ["field"],
    look: { hair: "bun", outfit: "juniper" },
    arrival: [{ flag: "bloom.3" }, { count: "nectar_made", atLeast: 1 }],
    buys: { refs: [{ tag: "flower" }, item("livingwood"), item("nectar_glass")], perDay: 20 },
    birthday: ["spring", 6],
    loved: [item("nightshade_lily"), item("rimebell"), item("flower_tea")],
    liked: [tag("flower"), tag("magic_flower"), item("clover")],
    disliked: [item("gravel")],
    favoriteDishes: ["item.flower_tea"],
    friends: ["villager.fern", "villager.wren"],
    schedule: [
      { from: 6, to: 9, at: "home" },
      { from: 9, to: 13, at: "work", rain: "home" },
      { from: 13, to: 17, at: "plaza", rain: "friend", festival: "plaza" },
      { from: 17, to: 21, at: "work" },
      { from: 21, to: 28, at: "bed" },
    ],
    requests: [
      { kind: "bring", refs: [tag("flower")], count: [4, 8] },
      { kind: "bring", refs: [item("livingwood")], count: [2, 4] },
    ],
    scene: { lines: 5, walk: "work" },
  }),
  // v0.7 stage D (5.2): Quill the scholar arrives once 10 things have been scanned.
  villager("quill", {
    jobs: ["machine"],
    look: { hair: "crop", outfit: "quill" },
    arrival: [{ flag: "bloom.3" }, { count: "scanned", atLeast: 10 }],
    buys: { refs: [tag("relic"), tag("keepsake")], perDay: 20 },
    birthday: ["autumn", 4],
    loved: [item("shared_note"), item("glow_moss"), item("cherry_tart")],
    liked: [tag("relic"), item("paper"), item("ink")],
    disliked: [item("dirt")],
    favoriteDishes: ["item.cherry_tart"],
    friends: ["villager.juniper", "villager.atlas"],
    schedule: [
      { from: 6, to: 9, at: "home" },
      { from: 9, to: 13, at: "work", rain: "home" },
      { from: 13, to: 17, at: "plaza", rain: "friend", festival: "plaza" },
      { from: 17, to: 21, at: "work" },
      { from: 21, to: 28, at: "bed" },
    ],
    requests: [
      { kind: "bring", refs: [item("paper")], count: [4, 8] },
      { kind: "bring", refs: [item("glow_moss")], count: [2, 4] },
    ],
    scene: { lines: 5, walk: "work" },
  }),
  // A rescued villager (v0.7, 5.2, D-152): Wick dozed in a bell jar in Wisteria
  // Reach's Distillery until the waking draught was brewed, and comes home on that flag.
  villager("wick", {
    jobs: ["machine"],
    look: { hair: "tail", outfit: "wick" },
    arrival: [{ flag: "freed.villager.wick" }],
    rescued: true,
    buys: { refs: [tag("relic"), item("tenders_ink")], perDay: 20 },
    birthday: ["winter", 3],
    loved: [item("candle"), item("tenders_ink"), item("flower_tea")],
    liked: [item("paper"), item("ink"), tag("magic_flower")],
    disliked: [item("gravel")],
    favoriteDishes: ["item.flower_tea"],
    friends: ["villager.quill", "villager.juniper"],
    schedule: [
      { from: 6, to: 9, at: "home" },
      { from: 9, to: 13, at: "work", rain: "home" },
      { from: 13, to: 17, at: "plaza", rain: "friend", festival: "plaza" },
      { from: 17, to: 22, at: "work" },
      { from: 22, to: 28, at: "bed" },
    ],
    requests: [
      { kind: "bring", refs: [item("paper")], count: [4, 8] },
      { kind: "bring", refs: [item("glow_moss")], count: [2, 4] },
    ],
    scene: { lines: 5, walk: "work" },
  }),
  // v0.8 stage A (5.14, D-277): Sorrel the agronomist arrives once the first
  // bud is open and the island has harvested eight kinds of crop.
  villager("sorrel", {
    jobs: ["field"],
    look: { hair: "braid", outfit: "sorrel" },
    arrival: [
      { flag: "bloom.3" },
      { count: "buds", atLeast: 1 },
      { distinct: "harvested", atLeast: 8 },
    ],
    buys: { refs: [tag("crop"), tag("flower")], perDay: 30 },
    birthday: ["summer", 9],
    loved: [item("honey_carrot"), item("sky_radish"), item("pumpkin_pie")],
    liked: [tag("seed"), tag("crop"), item("bone_meal")],
    disliked: [item("cobblestone")],
    favoriteDishes: ["item.pumpkin_pie"],
    friends: ["villager.fern", "villager.juniper"],
    schedule: [
      { from: 6, to: 9, at: "work" },
      { from: 9, to: 13, at: "work", rain: "home" },
      { from: 13, to: 17, at: "plaza", rain: "friend", festival: "plaza" },
      { from: 17, to: 20, at: "work" },
      { from: 20, to: 28, at: "bed" },
    ],
    requests: [
      { kind: "bring", refs: [tag("seed")], count: [6, 12] },
      { kind: "bring", refs: [item("bone_meal")], count: [4, 8] },
    ],
    scene: { lines: 5, walk: "work" },
  }),
  // Clover the beekeeper arrives once a wild hive has been scooped (5.14).
  villager("clover", {
    jobs: ["field"],
    look: { hair: "bob", outfit: "clover" },
    arrival: [{ flag: "bloom.3" }, { count: "hives_scooped", atLeast: 1 }],
    buys: { refs: [tag("comb"), tag("flower")], perDay: 30 },
    birthday: ["spring", 6],
    loved: [item("honey"), item("dawn_poppy"), item("pumpkin_pie")],
    liked: [tag("flower"), tag("comb"), item("beeswax")],
    disliked: [item("charcoal")],
    favoriteDishes: ["item.pumpkin_pie"],
    friends: ["villager.sorrel", "villager.fern"],
    schedule: [
      { from: 6, to: 10, at: "work" },
      { from: 10, to: 13, at: "work", rain: "home" },
      { from: 13, to: 17, at: "plaza", rain: "friend", festival: "plaza" },
      { from: 17, to: 20, at: "work" },
      { from: 20, to: 28, at: "bed" },
    ],
    requests: [
      { kind: "bring", refs: [tag("flower")], count: [6, 12] },
      { kind: "bring", refs: [item("heartwood_planks")], count: [8, 16] },
    ],
    scene: { lines: 5, walk: "work" },
  }),
  // A rescued villager (v0.8, 5.14, D-152): Hollis, the Tender's seed-keeper,
  // slept in a sealed seed pod in the Ark's Hive Halls until its cross sprouted.
  villager("hollis", {
    jobs: ["field"],
    look: { hair: "braid", outfit: "hollis" },
    arrival: [{ flag: "freed.villager.hollis" }],
    rescued: true,
    buys: { refs: [tag("crop"), item("honey")], perDay: 30 },
    birthday: ["autumn", 4],
    loved: [item("royal_jelly"), item("honey_carrot"), item("tea_leaf")],
    liked: [tag("seed"), tag("flower"), item("honey")],
    disliked: [item("gravel")],
    favoriteDishes: ["item.pumpkin_pie"],
    friends: ["villager.sorrel", "villager.clover"],
    schedule: [
      { from: 6, to: 10, at: "work" },
      { from: 10, to: 13, at: "work", rain: "home" },
      { from: 13, to: 17, at: "plaza", rain: "friend", festival: "plaza" },
      { from: 17, to: 20, at: "work" },
      { from: 20, to: 28, at: "bed" },
    ],
    requests: [
      { kind: "bring", refs: [tag("seed")], count: [6, 12] },
      { kind: "bring", refs: [item("honey")], count: [2, 4] },
    ],
    scene: { lines: 5, walk: "work" },
  }),
  // v0.9 stage B (5.7): Rowan the heartwright arrives once a Font stands and
  // 1,000 Vitality has been given at it.
  villager("archivist", {
    jobs: ["machine"],
    look: { hair: "bob", outfit: "archivist" },
    arrival: [{ flag: "project.museum" }],
    buys: { refs: [tag("relic"), tag("void_find")], perDay: 20 },
    birthday: ["winter", 11],
    loved: [item("old_trinket"), item("bottled_note"), item("paper")],
    liked: [tag("relic"), tag("keepsake"), item("ink")],
    disliked: [item("gravel")],
    favoriteDishes: ["item.flower_tea"],
    friends: ["villager.fennick", "villager.quill"],
    schedule: [
      { from: 6, to: 9, at: "home" },
      { from: 9, to: 13, at: "work", rain: "home" },
      { from: 13, to: 17, at: "plaza", rain: "friend", festival: "plaza" },
      { from: 17, to: 22, at: "work" },
      { from: 22, to: 28, at: "bed" },
    ],
    requests: [
      { kind: "bring", refs: [item("paper")], count: [4, 8] },
      { kind: "bring", refs: [tag("relic")], count: [1, 1] },
    ],
    scene: { lines: 5, walk: "work" },
  }),
  villager("brie", {
    jobs: ["machine"],
    look: { hair: "tail", outfit: "brie" },
    arrival: [{ flag: "bloom.3" }, { count: "artisan_goods", atLeast: 10 }],
    buys: { refs: [tag("artisan"), tag("fruit")], perDay: 20 },
    birthday: ["autumn", 9],
    loved: [item("cheese"), item("wine"), item("apple_pie")],
    liked: [tag("artisan"), tag("fruit"), item("honey")],
    disliked: [item("gravel")],
    favoriteDishes: ["item.apple_pie"],
    friends: ["villager.basil", "villager.clover"],
    schedule: [
      { from: 6, to: 9, at: "home" },
      { from: 9, to: 13, at: "work", rain: "home" },
      { from: 13, to: 17, at: "plaza", rain: "friend", festival: "plaza" },
      { from: 17, to: 21, at: "work" },
      { from: 21, to: 28, at: "bed" },
    ],
    requests: [
      { kind: "bring", refs: [tag("fruit")], count: [4, 8] },
      { kind: "bring", refs: [item("milk")], count: [2, 4] },
    ],
    scene: { lines: 5, walk: "work" },
  }),
  villager("rowan", {
    jobs: ["field"],
    look: { hair: "tuft", outfit: "rowan" },
    arrival: [{ flag: "bloom.3" }, { count: "vitality_given", atLeast: 1000 }],
    buys: { refs: [tag("heart_rune"), tag("tablet"), item("heartwood_log")], perDay: 20 },
    birthday: ["summer", 12],
    loved: [item("heartwood_log"), item("honey"), item("pumpkin_pie")],
    liked: [tag("heart_rune"), tag("flower"), item("cherry")],
    disliked: [item("gravel")],
    favoriteDishes: ["item.pumpkin_pie"],
    friends: ["villager.fern", "villager.thatch"],
    schedule: [
      { from: 6, to: 9, at: "home" },
      { from: 9, to: 13, at: "work", rain: "home" },
      { from: 13, to: 17, at: "plaza", rain: "friend", festival: "plaza" },
      { from: 17, to: 21, at: "work" },
      { from: 21, to: 28, at: "bed" },
    ],
    requests: [
      { kind: "bring", refs: [item("heartwood_log")], count: [4, 8] },
      { kind: "bring", refs: [tag("flower")], count: [3, 6] },
    ],
    scene: { lines: 5, walk: "work" },
  }),
  // Astra the astronomer arrives with the third petal and a constellation traced (v0.9, 5.7).
  villager("astra", {
    jobs: ["field"],
    look: { hair: "bun", outfit: "astra" },
    arrival: [{ flag: "bloom.3" }, { count: "traced", atLeast: 1 }],
    buys: { refs: [tag("crystal"), item("stardust"), item("starstone")], perDay: 20 },
    birthday: ["winter", 6],
    loved: [item("stardust"), item("honey"), item("cocoa")],
    liked: [tag("crystal"), item("glass"), item("tea_leaf")],
    disliked: [item("gravel")],
    favoriteDishes: ["item.honey_cake"],
    friends: ["villager.quill", "villager.atlas"],
    // Astra keeps night hours (5.7).
    schedule: [
      { from: 6, to: 8, at: "home" },
      { from: 8, to: 13, at: "bed" },
      { from: 13, to: 17, at: "plaza", rain: "friend", festival: "plaza" },
      { from: 17, to: 25, at: "work" },
      { from: 25, to: 28, at: "bed" },
    ],
    requests: [
      { kind: "bring", refs: [tag("crystal")], count: [1, 3] },
      { kind: "bring", refs: [item("glass")], count: [4, 8] },
    ],
    scene: { lines: 5, walk: "work" },
  }),
  // Sable the spellwright arrives once three glyphs are learned (v0.9, 5.7).
  villager("sable", {
    jobs: ["machine"],
    look: { hair: "braid", outfit: "sable" },
    arrival: [{ flag: "bloom.3" }, { count: "glyphs", atLeast: 3 }],
    buys: { refs: [tag("glyph_scroll"), item("stardust"), tag("crystal")], perDay: 20 },
    birthday: ["autumn", 9],
    loved: [item("ink"), item("tea_leaf"), item("stardust")],
    liked: [tag("glyph_scroll"), item("paper"), item("honey")],
    disliked: [item("gravel")],
    favoriteDishes: ["item.honey_cake"],
    friends: ["villager.quill", "villager.wick"],
    schedule: [
      { from: 6, to: 9, at: "home" },
      { from: 9, to: 13, at: "work", rain: "home" },
      { from: 13, to: 17, at: "plaza", rain: "friend", festival: "plaza" },
      { from: 17, to: 22, at: "work" },
      { from: 22, to: 28, at: "bed" },
    ],
    requests: [
      { kind: "bring", refs: [item("paper")], count: [4, 8] },
      { kind: "bring", refs: [item("ink")], count: [2, 4] },
    ],
    scene: { lines: 5, walk: "work" },
  }),
  // A rescued villager (v0.9, 5.7, D-319): Otis the clockmaker was stuck between the gears of
  // Starwatch's clock tower until they were turned to the painted hour.
  villager("otis", {
    jobs: ["machine"],
    look: { hair: "tuft", outfit: "otis" },
    arrival: [{ flag: "freed.villager.otis" }],
    rescued: true,
    buys: { refs: [tag("ore"), item("rock_crystal"), item("starstone")], perDay: 30 },
    birthday: ["winter", 8],
    loved: [item("starmetal_ingot"), item("rock_crystal"), item("flower_tea")],
    liked: [tag("ore"), item("iron_ingot"), item("copper_ingot")],
    disliked: [item("gravel")],
    favoriteDishes: ["item.flower_tea"],
    friends: ["villager.astra", "villager.cog"],
    schedule: [
      { from: 6, to: 9, at: "home" },
      { from: 9, to: 13, at: "work", rain: "home" },
      { from: 13, to: 17, at: "plaza", rain: "friend", festival: "plaza" },
      { from: 17, to: 22, at: "work" },
      { from: 22, to: 28, at: "bed" },
    ],
    requests: [
      { kind: "bring", refs: [item("iron_ingot")], count: [3, 6] },
      { kind: "bring", refs: [item("rock_crystal")], count: [1, 2] },
    ],
    scene: { lines: 5, walk: "work" },
  }),
  // Brie the artisan arrives once 10 artisan goods have been made (5.14).
  // The Wandering Archivist, keeper of lore, arrives once the museum's first wing opens (5.14).
] as const;

/**
 * The five Blooms (D-022), one per petal of the Azalea. v0.2 has the first.
 */
export const blooms = [
  defineBloom({
    id: "bloom.sprout",
    index: 1,
    name: "bloom.sprout.name",
    capstone: "quest.sprout.ready_to_bloom",
    flags: ["bloom.1"],
  }),
  // The second Blooming (5.13, call 35): what it opens is the host's (row 19).
  defineBloom({
    id: "bloom.hearth",
    index: 2,
    name: "bloom.hearth.name",
    capstone: "quest.hearth.ready_to_bloom",
    flags: ["bloom.2"],
    // The home zone grows from 48 by 48 to 72 by 72: a 5 by 5 grid of plots.
    home: { minX: -34, minY: -34, maxX: 37, maxY: 37 },
  }),
  // The third Blooming (call 33): home grows to 96 by 96 (a 7 by 7 grid), the
  // Kite and Cloud Fair opens, and the Calling Stones stand asleep until v0.7.
  defineBloom({
    id: "bloom.gale",
    index: 3,
    name: "bloom.gale.name",
    capstone: "quest.gale.ready_to_bloom",
    flags: ["bloom.3"],
    home: { minX: -46, minY: -46, maxX: 49, maxY: 49 },
    stands: [
      { te: "te.calling_stone", at: [-1, 6] },
      { te: "te.calling_stone", at: [2, 7] },
      { te: "te.calling_stone", at: [5, 6] },
    ],
  }),
] as const;

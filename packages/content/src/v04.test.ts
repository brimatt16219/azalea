import { describe, expect, test } from "vitest";
import { checkReachability } from "./reachability";
import { chainSteps, content, quests, recipes, villagers } from "./registry";
import { balance } from "./balance";
import {
  ATTACK_PATTERNS,
  VILLAGER_MOODS,
  WEAPON_CLASSES,
  type ChainStepDef,
  type ItemDef,
  type QuestDef,
  type RecipeDef,
  type StructureDef,
  type TileEntityDef,
  type VillagerDef,
} from "./schema";
import { en } from "./strings/en";
import { validateContent, type RawContent } from "./validate";

const issuesOf = (raw: RawContent): string[] =>
  validateContent(raw).issues.map((issue) => `${issue.code} ${issue.path}`);

const byId = (id: string): VillagerDef => {
  const found = villagers.find((villager) => villager.id === id);
  if (!found) throw new Error(`no ${id}`);
  return found;
};

const allSteps: readonly ChainStepDef[] = chainSteps;

/** Every key a villager says, in every list. */
const sayings = (villager: VillagerDef): string[] => [
  ...VILLAGER_MOODS.flatMap((mood) => villager.lines[mood]),
  ...villager.talk.hearts.flat(),
  ...villager.talk.birthday,
  ...Object.values(villager.talk.gift).flat(),
  ...Object.values(villager.talk.react).flat(),
  ...villager.scenes.flatMap((scene) =>
    scene.steps.flatMap((step) => ("say" in step ? [step.say] : [])),
  ),
];

describe("v0.4 stage A content, the neighbors (docs/25-milestone-v0.4-spec.md, 5.1 to 5.4)", () => {
  test("ten neighbors live on the island during Hearth, six of them new (Tally in stage C)", () => {
    expect(villagers.map((villager) => villager.id)).toEqual([
      "villager.fern",
      "villager.bram",
      "villager.pip",
      "villager.wren",
      "villager.odette",
      "villager.hazel",
      "villager.coral",
      "villager.posy",
      "villager.linden",
      "villager.tally",
      // The four of the second Blooming (D-094).
      "villager.basil",
      "villager.thatch",
      "villager.mabel",
      "villager.thimble",
      // v0.5 Gale (D-150).
      "villager.ember",
      "villager.atlas",
      "villager.greta",
      "villager.marlow",
      // Rescued from the Sealed Vault and the Glacier Halls (D-152).
      "villager.fennick",
      "villager.tansy",
      // v0.6 Spark (5.1).
      "villager.volt",
      "villager.cog",
      // Rescued from the Overseer's Gallery (5.8).
      "villager.nell",
      // v0.7 Florabinding (5.2) and Aspectry (5.6).
      "villager.juniper",
      "villager.quill",
      // Rescued from Wisteria Reach's Distillery (v0.7, 5.2).
      "villager.wick",
      // v0.8 Genetics, Bees and the Ranch (5.14).
      "villager.sorrel",
      "villager.clover",
      // Rescued from the Overgrown Ark's Hive Halls (v0.8, 5.15).
      "villager.hollis",
      // The Archivist comes with the museum (v0.8, 5.14).
      "villager.archivist",
      "villager.brie",
      // v0.9 Heartcraft (5.7).
      "villager.rowan",
      // v0.9 Stargazing (5.7).
      "villager.astra",
      // v0.9 Spellweaving (5.7).
      "villager.sable",
      // Rescued from Starwatch's clock tower (v0.9, 5.7).
      "villager.otis",
    ]);
    // Each new one comes when the island already uses what they know (D-094).
    expect(byId("villager.odette").arrival).toContainEqual({
      count: "formed:pattern.foundry",
      atLeast: 1,
    });
    expect(byId("villager.hazel").arrival).toContainEqual({ count: "discovered", atLeast: 5 });
    expect(byId("villager.coral").arrival).toContainEqual({ count: "fish_found", atLeast: 3 });
    expect(byId("villager.linden").arrival).toContainEqual({ villagers: 6 });
    for (const villager of villagers.slice(0, 10)) {
      expect(villager.arrival).toContainEqual({ flag: "bloom.1" });
    }
    for (const villager of villagers.slice(10, 14)) {
      expect(villager.arrival).toEqual([{ flag: "bloom.2" }]);
    }
    // Every outfit is its own; hairs are shared out.
    expect(new Set(villagers.map((v) => v.look.outfit)).size).toBe(villagers.length);
  });

  test("152: every villager has every line, a schedule, likes and a chain", () => {
    for (const villager of villagers) {
      for (const key of sayings(villager)) expect(en, key).toHaveProperty([key]);
      // About 40 things to say each (5.1).
      expect(sayings(villager).length, villager.id).toBeGreaterThanOrEqual(34);
      expect(villager.talk.hearts.every((band) => band.length === 2)).toBe(true);
      // A day from 6:00 to 2:00, bed at the end.
      expect(villager.schedule[0]?.from).toBe(6);
      expect(villager.schedule.at(-1)).toMatchObject({ to: 28, at: "bed" });
      expect(villager.likes.loved.length).toBeGreaterThan(0);
      expect(villager.favoriteDishes.length).toBeGreaterThan(0);
      expect(villager.requests.length).toBeGreaterThan(0);
      // One scene, at 4 hearts (call 13).
      expect(villager.scenes.map((scene) => scene.hearts)).toEqual([4]);
      // Three steps of their chain, the first at 0 hearts, then 2 and 4. A Gale villager's
      // chapter has four (v0.5, 5.1).
      const steps = allSteps.filter((step) => step.villager === villager.id);
      const gale =
        villager.arrival.some(
          (o) =>
            "count" in o &&
            typeof o.count === "string" &&
            [
              "torque_runs",
              "islands_found",
              "biome_bosses",
              "spark_runs",
              "ducted",
              "nectar_made",
              "scanned",
              "buds",
              "hives_scooped",
              "artisan_goods",
              "vitality_given",
              "traced",
              "glyphs",
            ].includes(o.count),
        ) ||
        villager.arrival.some((o) => "flag" in o && o.flag.startsWith("freed.")) ||
        // The Archivist comes with the museum (v0.8, 5.14).
        villager.arrival.some((o) => "flag" in o && o.flag === "project.museum") ||
        villager.arrival.some((o) => "standing" in o && o.standing === "te.helm");
      expect(
        steps.map((step) => step.hearts),
        villager.id,
      ).toEqual(gale ? [0, 2, 3, 4] : [0, 2, 4]);
      // And they trade.
      expect(recipes.some((recipe) => recipe.station === villager.station)).toBe(true);
    }
  });

  test("the Neighbors chapter opens the second part of the Hearth tab", () => {
    const neighbors = (quests as readonly QuestDef[]).filter(
      (quest) => quest.chapter === "neighbors" && quest.tab === "hearth",
    );
    expect(neighbors.map((quest) => quest.id)).toEqual([
      "quest.hearth.meet_everyone",
      "quest.hearth.loved_gift",
      "quest.hearth.two_hearts",
      "quest.hearth.daily_request",
      "quest.hearth.chain_step",
      "quest.hearth.heart_scene",
      "quest.hearth.six_neighbors",
      "quest.hearth.first_merit",
      "quest.hearth.license",
    ]);
    expect(neighbors.every((quest) => quest.opensWith === "bloom.1")).toBe(true);
  });

  test("every Neighbors quest can be finished, and Linden comes after six", () => {
    expect(issuesOf(content)).toEqual([]);
    const reach = checkReachability(content);
    expect(reach.unreachableQuests).toEqual([]);
    // Linden waits on how many have come. Without the others there is no sixth.
    const alone = checkReachability({
      ...content,
      villagers: villagers.filter((v) => v.id === "villager.linden" || v.id === "villager.fern"),
    });
    expect(alone.unreachableRecipes).toContain("recipe.trade.linden.glass");
  });

  test("the validator checks birthdays, friends, schedules, scenes and chains", () => {
    const fern = byId("villager.fern");
    const others = villagers.filter((villager) => villager !== fern);
    const withFern = (changed: VillagerDef) =>
      issuesOf({ ...content, villagers: [changed, ...others] });

    expect(withFern({ ...fern, birthday: { season: "season.spring", day: 29 } })).toContain(
      "schema villagers[villager.fern].birthday.day",
    );
    expect(withFern({ ...fern, friends: ["villager.fern"] })).toContain(
      "dangling_ref villagers[villager.fern].friends[0]",
    );
    expect(withFern({ ...fern, favoriteDishes: ["item.turnip"] })).toContain(
      "dangling_ref villagers[villager.fern].favoriteDishes[0]",
    );
    // A gap in the day, and a day that stops before 2:00.
    expect(
      withFern({
        ...fern,
        schedule: [
          { from: 6, to: 8, at: "home" },
          { from: 9, to: 28, at: "bed" },
        ],
      }),
    ).toContain("schema villagers[villager.fern].schedule[1]");
    expect(withFern({ ...fern, schedule: [{ from: 6, to: 20, at: "home" }] })).toContain(
      "schema villagers[villager.fern].schedule",
    );
    expect(
      withFern({ ...fern, scenes: [{ id: "scene.fern.4", hearts: 4, steps: [{ say: "nope" }] }] }),
    ).toContain("missing_string villagers[villager.fern].scenes[0].steps[0]");
    expect(
      withFern({ ...fern, requests: [{ kind: "bring", refs: [{ tag: "crop" }], count: [6, 3] }] }),
    ).toContain("schema villagers[villager.fern].requests[0].count");

    // Steps run 1, 2, 3, the first at 0 hearts, never fewer hearts than before.
    const [one, two, three] = allSteps.filter((step) => step.villager === "villager.fern");
    if (!one || !two || !three) throw new Error("no chain");
    const rest = allSteps.filter((step) => step.villager !== "villager.fern");
    const withChain = (steps: ChainStepDef[]) =>
      issuesOf({ ...content, chainSteps: [...steps, ...rest] });
    expect(withChain([one, three])).toContain("schema chainSteps[chain.fern.3].step");
    expect(withChain([{ ...one, hearts: 2 }, two, three])).toContain(
      "schema chainSteps[chain.fern.1].hearts",
    );
    expect(withChain([one, { ...two, hearts: 6 }, three])).toContain(
      "schema chainSteps[chain.fern.3].hearts",
    );
    expect(withChain([{ ...one, villager: "villager.nobody" }, two, three])).toContain(
      "dangling_ref chainSteps[chain.fern.1].villager",
    );
    expect(
      withChain([
        { ...one, objectives: [{ friendship: "villager.nobody", hearts: 2 }] },
        two,
        three,
      ]),
    ).toContain("dangling_ref chainSteps[chain.fern.1].objectives[0].friendship");
  });
});

describe("v0.4 stage B content, weapons (docs/25-milestone-v0.4-spec.md, 5.11)", () => {
  const { weapons, statuses } = content;
  const items: readonly ItemDef[] = content.items;

  test("204: every weapon has a class, known patterns and their numbers", () => {
    expect(weapons.length).toBeGreaterThan(0);
    for (const weapon of weapons) {
      expect(WEAPON_CLASSES).toContain(weapon.class);
      for (const attack of weapon.attacks) {
        expect(ATTACK_PATTERNS).toContain(attack.pattern);
        expect(attack.power).toBeGreaterThanOrEqual(0);
      }
    }
    // Every class has its base numbers.
    for (const kind of WEAPON_CLASSES) {
      const base = balance.weaponClass[kind];
      expect(base.range).toBeGreaterThan(0);
      expect(base.cooldownSec).toBeGreaterThan(0);
      expect(base.power).toBeGreaterThan(0);
    }
  });

  test("204: every villager has a signature weapon of their own, and no item holds one", () => {
    for (const villager of villagers) {
      const weapon = weapons.find((one) => one.id === villager.weapon);
      expect(weapon?.villager).toBe(villager.id);
      expect(items.some((item) => item.weapon === villager.weapon)).toBe(false);
    }
    expect(new Set(villagers.map((villager) => villager.weapon)).size).toBe(villagers.length);
  });

  test("the first weapons: four at the Tool Bench, Seedshot from Pip at 1 heart, Brambleguard from Odette at 6", () => {
    const made = recipes
      .filter((recipe) => recipe.station === "station.tool_bench")
      .flatMap((recipe) => recipe.outputs.map((output) => output.item))
      .filter((item) => item.startsWith("item.") && items.find((one) => one.id === item)?.weapon)
      // The Gale weapons of v0.5 (5.9) are made there too, from the second Blooming.
      .filter((item) => !items.find((one) => one.id === item)?.tags.includes("gale_weapon"))
      // So are the Spark weapons of v0.6 (D-227), once a charger stands.
      .filter((item) => !items.find((one) => one.id === item)?.tags.includes("spark"))
      // And the calling weapons of v0.7, from a calling's rank (D-245).
      .filter((item) => !items.find((one) => one.id === item)?.tags.includes("calling_weapon"))
      // And the weapons made with magic (v0.7, D-261).
      .filter((item) => !items.find((one) => one.id === item)?.tags.includes("magic"))
      // And Starwatch's, from the third Blooming (v0.9, 5.9).
      .filter((item) => !items.find((one) => one.id === item)?.tags.includes("starwatch"));
    expect(made.sort()).toEqual([
      "item.bloom_staff",
      "item.reed_bow",
      "item.thistle_knives",
      "item.twig_blade",
    ]);
    const seedshot = recipes.find((recipe) => recipe.id === "recipe.trade.pip.seedshot");
    expect(seedshot?.hearts).toBe(1);
    const bramble = recipes.find((recipe) => recipe.id === "recipe.trade.odette.brambleguard");
    expect(bramble?.hearts).toBe(6);
    // One of each class to start with.
    const first = ["twig_blade", "thistle_knives", "reed_bow", "bloom_staff"].map(
      (name) => weapons.find((weapon) => weapon.id === `weapon.${name}`)?.class,
    );
    expect(first).toEqual(["sword", "dagger", "bow", "staff"]);
  });

  test("seven statuses, each a change or a loss each second", () => {
    expect(statuses.slice(0, 7).map((status) => status.id)).toEqual([
      "status.slowed",
      "status.poisoned",
      "status.rooted",
      "status.soaked",
      "status.chilled",
      "status.singed",
      "status.dazzled",
    ]);
  });

  test("the validator catches a weapon with no every-time attack, a pattern missing its numbers, and a shared signature", () => {
    const twig = weapons.find((weapon) => weapon.id === "weapon.twig_blade");
    if (!twig) throw new Error("no twig blade");
    const withWeapon = (weapon: object) => ({
      ...content,
      weapons: [...weapons.filter((one) => one.id !== twig.id), weapon],
    });
    expect(
      issuesOf(withWeapon({ ...twig, attacks: [{ pattern: "slash", power: 1, every: 3 }] })),
    ).toContain("schema weapons[weapon.twig_blade].attacks");
    expect(issuesOf(withWeapon({ ...twig, attacks: [{ pattern: "zone", power: 1 }] }))).toEqual(
      expect.arrayContaining([
        "schema weapons[weapon.twig_blade].attacks[0].sec",
        "schema weapons[weapon.twig_blade].attacks[0].radius",
      ]),
    );
    expect(
      issuesOf(
        withWeapon({ ...twig, attacks: [{ pattern: "slash", power: 1, effect: "status.nope" }] }),
      ),
    ).toContain("dangling_ref weapons[weapon.twig_blade].attacks[0].effect");
    expect(issuesOf(withWeapon({ ...twig, villager: "villager.fern" }))).toEqual(
      expect.arrayContaining([
        "schema weapons[weapon.twig_blade].villager",
        "schema weapons[weapon.twig_blade]",
      ]),
    );
  });
});

describe("v0.4 stage C content, the Town (docs/25-milestone-v0.4-spec.md, 5.4 to 5.6, 5.17, 5.18)", () => {
  test("twenty daily milestones and twenty-four lifetime ones, with Merit from the balance", () => {
    const daily = content.milestones.filter((one) => one.kind === "daily");
    const lifetime = content.milestones.filter((one) => one.kind === "lifetime");
    expect(daily).toHaveLength(20);
    expect(lifetime).toHaveLength(24);
    expect(daily.every((one) => one.merit === balance.merit.daily)).toBe(true);
    const [least, most] = balance.merit.lifetime;
    expect(lifetime.every((one) => one.merit >= least && one.merit <= most)).toBe(true);
    // A day's milestone counts what was done that day.
    expect(daily.every((one) => "count" in one.objective)).toBe(true);
  });

  test("six licenses, each within a week of Merit, two waiting for the second Blooming", () => {
    expect(content.licenses.map((one) => [one.id, one.merit])).toEqual([
      ["license.backpack_plus", 250],
      ["license.ranch", 300],
      ["license.cafe", 300],
      ["license.helper_slot", 200],
      ["license.shop_stock", 200],
      ["license.cozy_bench", 150],
    ]);
    const second = content.licenses.filter((one) =>
      one.requires.some((o) => "flag" in o && o.flag === "bloom.2"),
    );
    expect(second.map((one) => one.id)).toEqual(["license.ranch", "license.cafe"]);
  });

  test("five projects, the Town Hearth first, each a structure with its function piece", () => {
    // The museum and its wings follow in v0.8 (5.10).
    const town = content.projects.filter((one) => !one.id.startsWith("project.museum"));
    expect(town.map((one) => one.id)).toEqual([
      "project.town_hearth",
      "project.bakery",
      "project.clock_tower",
      "project.bathhouse",
      "project.fishing_pier",
    ]);
    const [hearth, ...rest] = town;
    expect(hearth?.needs).toEqual([
      { item: "item.cobblestone", count: 200 },
      { item: "item.brick", count: 60 },
      { item: "item.heartwood_planks", count: 40 },
      { item: "item.copper_ingot", count: 10 },
      { item: "item.turnip_soup", count: 1 },
    ]);
    for (const project of rest) {
      expect(project.requires).toEqual([{ project: "project.town_hearth" }]);
    }
    for (const project of content.projects) {
      const built: StructureDef | undefined = content.structures.find(
        (one) => one.id === project.structure,
      );
      expect(built?.rotates).toBe(true);
      expect(built?.pieces?.map((piece) => piece.te)).toContain(project.piece);
    }
    expect(content.projects.find((one) => one.id === "project.bathhouse")?.fluids).toEqual([
      { fluid: "fluid.water", mb: 2000 },
    ]);
  });

  test("house kits are rooms that a bed, a light and a seat make a home", () => {
    const shape = (id: string) => {
      const built: StructureDef | undefined = content.structures.find((one) => one.id === id);
      if (!built) throw new Error(`no ${id}`);
      return built;
    };
    for (const [id, inside] of [
      ["structure.kit_cottage", 25],
      ["structure.kit_room", 16],
    ] as const) {
      const built = shape(id);
      // Walls two high around the floor, a roof over it and a door in the front wall.
      const walls = built.cells.filter((cell) => cell.dz === 1);
      const roof = built.cells.filter((cell) => cell.dz === 3);
      const floor = built.cells.filter((cell) => cell.dz === 0);
      expect(floor.length - walls.length - 1).toBe(inside);
      expect(roof).toHaveLength(floor.length);
      expect(built.pieces).toEqual([expect.objectContaining({ dz: 1, te: "te.door" })]);
      expect(inside).toBeGreaterThanOrEqual(balance.rooms.minTiles);
    }
    const kits = (content.items as readonly ItemDef[]).filter((item) => item.use?.kind === "kit");
    expect(kits.map((item) => item.id)).toEqual([
      "item.kit_cottage",
      "item.kit_room",
      "item.kit_porch",
    ]);
  });

  test("every project can be finished from the starter island, and its quests completed", () => {
    const reach = checkReachability(content);
    expect(reach.unreachableProjects).toEqual([]);
    expect(reach.unreachableQuests).not.toContain("quest.hearth.three_projects");
  });

  test("a service for each villager of 5.17 at 3 hearts, Fern's and Odette's second at 6, Tally's thanks for anyone", () => {
    const at = (hearts: number) =>
      content.services.filter((one) => one.hearts === hearts).map((one) => one.villager);
    // Marlow's song, Fennick's dig and Tansy's keepsake join them in Gale (D-186, D-189, D-190).
    expect(at(6)).toEqual([
      "villager.fern",
      "villager.odette",
      "villager.tansy",
      "villager.marlow",
      // Juniper presses by hand in Canopy (v0.7, 5.2).
      "villager.juniper",
      // Sorrel names a cross and Clover calms a hive in Canopy (v0.8, 5.14).
      "villager.sorrel",
      "villager.clover",
      // Brie sets a workshop's ledger (v0.8, 5.7).
      "villager.brie",
      // Quill trades research points in Canopy (v0.7, 5.6).
      "villager.quill",
      // The Archivist restores relics (v0.8, 5.14).
      "villager.archivist",
      "villager.fennick",
    ]);
    // Hollis reads seeds for anyone (v0.8, 5.14).
    // Astra reads tonight's sky for anyone, and Sable a spell (v0.9, 5.7).
    expect(at(0)).toEqual([
      "villager.tally",
      "villager.hollis",
      "villager.astra",
      "villager.sable",
    ]);
    // Fennick's appraisal, Tansy's windows and Marlow's reading of the wind join them in Gale (5.1).
    // And Juniper's reading of a brew, Quill's hint and Wick's note in Canopy (v0.7, 5.2, 5.6, D-267).
    // Sorrel's reading of a crop and the Archivist's appraisal in v0.8 (5.14).
    // And Hollis's keeping of a seed (v0.8, 5.14), Rowan's reading of a Font and Astra's
    // copy of a constellation, and Sable's reinscribing (v0.9, 5.7).
    expect(new Set(at(3)).size).toBe(23);
  });

  test("Tally comes once 8 villagers live on the island and fights with a ledger of coins", () => {
    const tally = byId("villager.tally");
    expect(tally.arrival).toContainEqual({ villagers: balance.treasurer.arriveAt });
    expect(tally.birthday).toEqual({ season: "season.autumn", day: 13 });
    const ledger = content.weapons.find((one) => one.id === tally.weapon);
    expect(ledger?.class).toBe("staff");
    expect(ledger?.attacks[0]?.pattern).toBe("orbit");
    expect(sayings(tally).every((key) => key in en)).toBe(true);
  });

  test("the validator catches a project piece outside its structure and a license too dear for a week", () => {
    const [hearth, ...rest] = content.projects;
    if (!hearth) throw new Error("no projects");
    expect(issuesOf({ ...content, projects: [{ ...hearth, piece: "te.bed" }, ...rest] })).toContain(
      "schema projects[project.town_hearth].piece",
    );
    const [first, ...others] = content.licenses;
    if (!first) throw new Error("no licenses");
    expect(issuesOf({ ...content, licenses: [{ ...first, merit: 5000 }, ...others] })).toContain(
      "schema licenses[license.backpack_plus].merit",
    );
  });
});

describe("v0.4 stage D content, Hospitality (docs/25-milestone-v0.4-spec.md, 5.7, 5.8, 5.13)", () => {
  test("the cookbook reaches 34 named recipes, the eight new ones made of eggs and dairy", () => {
    // And the thirty of v0.8 (5.6).
    expect(content.cookRecipes).toHaveLength(69);
    const dairy = new Set(["item.egg", "item.milk", "item.butter"]);
    const fresh = [
      "omelette",
      "pancakes",
      "custard",
      "quiche",
      "egg_salad",
      "milk_pudding",
      "creamy_chowder",
      "butter_cookies",
    ];
    for (const dish of fresh) {
      const recipe = content.cookRecipes.find((one) => one.dish === `item.${dish}`);
      expect(recipe?.needs.some((need) => "item" in need && dairy.has(need.item))).toBe(true);
    }
  });

  test("no two named recipes of one station ask for the same things", () => {
    const seen = new Set<string>();
    for (const recipe of content.cookRecipes) {
      const key = `${recipe.station}:${recipe.needs
        .map((need) => JSON.stringify(need))
        .sort()
        .join(",")}`;
      expect(seen.has(key)).toBe(false);
      seen.add(key);
    }
  });

  test("the fridge joins the kitchen and holds only dishes, and the cafe waits for the second petal", () => {
    const fridge = content.tileEntities.find((one) => one.id === "te.fridge");
    expect(fridge?.tags).toContain("kitchen");
    expect(fridge?.components).toContainEqual({ kind: "container", slots: 18, filter: ["dish"] });
    const chair = content.tileEntities.find((one) => one.id === "te.cafe_chair");
    expect(chair?.components.some((one) => one.kind === "seat")).toBe(true);
    for (const id of ["cafe_counter", "cafe_table", "cafe_chair", "cafe_bell"]) {
      const recipe = recipes.find((one) => one.id === `recipe.${id}`);
      expect(recipe && "requires" in recipe ? recipe.requires : undefined).toEqual({
        flag: "bloom.2",
      });
    }
  });

  test("the Hospitality chapter has six quests before the capstone", () => {
    const chapter = quests.filter((one) => one.tab === "hearth" && one.chapter === "hospitality");
    // Then the capstone of 5.13: the island drifts in, Ready to Bloom and the petal.
    const capstone = ["island_drifts", "ready_to_bloom", "second_petal"];
    expect(
      chapter.filter((one) => !capstone.some((key) => one.id.endsWith(`.${key}`))),
    ).toHaveLength(6);
    expect(chapter).toHaveLength(9);
  });
});

describe("v0.4 stage E content, Home (docs/25-milestone-v0.4-spec.md, 5.10)", () => {
  type Furniture = { kind: string; comfort?: number; set?: string; dye?: true };
  const furnitureOf = (te: (typeof content.tileEntities)[number]) =>
    (te.components as readonly Furniture[]).find((one) => one.kind === "furniture");
  const items = content.items as readonly ItemDef[];

  test("four furniture sets of twelve pieces, each placed from an item made at the workbench", () => {
    for (const set of ["rustic", "garden", "cafe", "cloud"] as const) {
      const pieces = content.tileEntities.filter((te) => furnitureOf(te)?.set === set);
      expect(pieces, set).toHaveLength(12);
      for (const te of pieces) {
        expect(te.tags).toContain(`set.${set}`);
        const item = items.find((one) => one.places === te.id);
        expect(item, te.id).toBeDefined();
        expect(recipes.some((one) => one.outputs.some((out) => out.item === item?.id))).toBe(true);
      }
    }
    // Every piece gives 0 to 3 comfort; seats and beds keep their own components.
    for (const te of content.tileEntities) {
      const comfort = furnitureOf(te)?.comfort;
      if (comfort !== undefined) expect(comfort).toBeLessThanOrEqual(3);
    }
    const bed = content.tileEntities.find((te) => te.id === "te.puff_bed");
    expect(bed && furnitureOf(bed)).toBeDefined();
  });

  test("plus four paths, three fences and a gate, two lamps, a sign, a mirror and a game table", () => {
    const blocks = content.blocks.map((one) => one.id);
    for (const path of ["flagstone_path", "brick_path", "plank_path", "pebble_path"]) {
      expect(blocks).toContain(`block.${path}`);
    }
    const kinds = (id: string) =>
      content.tileEntities.find((te) => te.id === id)?.components.map((one) => one.kind) ?? [];
    expect(kinds("te.wood_gate")).toContain("door");
    expect(kinds("te.lamp_post")).toContain("light");
    expect(kinds("te.stone_lamp")).toContain("light");
    expect(kinds("te.sign")).toContain("sign");
    expect(kinds("te.mirror")).toContain("mirror");
    expect(kinds("te.game_table")).toContain("gameTable");
    for (const fence of ["wood_fence", "picket_fence", "iron_fence"]) {
      expect(kinds(`te.${fence}`)).toContain("furniture");
    }
  });

  test("185: six dyes from the six flowers, and every dye-able piece has a look for each", () => {
    const dyes = items.filter((one) => one.dye !== undefined);
    expect(dyes.map((one) => one.dye).sort()).toEqual([
      "blue",
      "green",
      "orange",
      "red",
      "white",
      "yellow",
    ]);
    for (const dye of dyes) {
      // Made at the workbench from flowers; Thimble also sells them.
      const made = recipes.find(
        (one) => one.inputs.length > 0 && one.outputs.some((out) => out.item === dye.id),
      );
      const input = made?.inputs[0]?.ref;
      expect(
        input && "item" in input ? items.find((i) => i.id === input.item)?.tags : [],
      ).toContain("flower");
    }
    const dyeable = content.tileEntities.filter((te) => furnitureOf(te)?.dye);
    expect(dyeable.length).toBeGreaterThanOrEqual(9);
    // Without the art, the validator asks for each dye-able piece in each dye's look.
    const drawn = new Set(content.tileEntities.map((te) => te.sprite));
    const missing = validateContent(content as RawContent, { spriteIds: drawn }).issues.filter(
      (issue) => issue.path.endsWith(".dye"),
    );
    expect(missing).toHaveLength(dyeable.length * dyes.length);
    expect(missing[0]?.code).toBe("missing_sprite");
  });
});

describe("v0.4 stage E content, the Ranch (docs/25-milestone-v0.4-spec.md, 5.9)", () => {
  const items = content.items as readonly ItemDef[];
  const allRecipes = recipes as readonly RecipeDef[];
  const kindsOf = (id: string) =>
    content.tileEntities.find((te) => te.id === id)?.components.map((one) => one.kind) ?? [];

  test("three barn animals with the spec's prices, products and days, each sold in a basket", () => {
    const table = content.animals.map((one) => [one.id, one.price, one.product, one.everyDays]);
    expect(table).toEqual([
      ["animal.clucker", 400, "item.egg", 1],
      ["animal.woolie", 800, "item.wool", 3],
      ["animal.moo_ffin", 1200, "item.milk", 1],
      // v0.8 (5.4): the truffle snuffler.
      ["animal.truffle_snuffler", 1500, "item.truffle", 2],
    ]);
    for (const animal of content.animals) {
      const basket = items.find(
        (one) => one.use?.kind === "animal" && one.use.animal === animal.id,
      );
      expect(basket, animal.id).toBeDefined();
      const sold = allRecipes.find((one) => one.outputs.some((out) => out.item === basket?.id));
      expect(sold?.pels).toBe(animal.price);
      // Every animal eats hay; the clucker eats seeds too.
      expect(animal.feed).toContainEqual({ item: "item.hay" });
      // What it gives carries the stars of its affection.
      expect(items.find((one) => one.id === animal.product)?.hasQuality).toBe(true);
    }
    expect(content.animals[0]?.feed).toContainEqual({ tag: "seed" });
  });

  test("a barn's trough holds water and its feeder takes feed; hay is cut or dried", () => {
    expect(kindsOf("te.trough")).toContain("tank");
    expect(kindsOf("te.feeder")).toContain("container");
    const hay = recipes.find((one) => one.id === "recipe.hay");
    expect(hay?.station).toBe("station.drying_rack");
    expect(hay?.timeSec).toBe(balance.animals.drySec);
    const grass = (content.tileEntities as readonly TileEntityDef[]).find(
      (te) => te.id === "te.tall_grass",
    );
    expect(grass?.breakable?.drops.rolls.map((roll) => roll.item)).toContain("item.hay");
    // The churn makes butter from milk, by itself.
    const butter = recipes.find((one) => one.id === "recipe.butter");
    expect(butter?.station).toBe("station.churn");
    expect(kindsOf("te.churn")).toContain("processor");
  });

  test("three pets, chosen once from a basket that a Neighbors quest gives", () => {
    expect(content.pets.map((pet) => [pet.id, pet.perk, pet.intoDungeon])).toEqual([
      ["pet.pup", "carry", false],
      ["pet.kitten", "find", false],
      ["pet.firefly", "light", true],
    ]);
    expect(content.pets[0]?.slots).toBe(9);
    expect(content.pets[2]?.light).toBe(5);
    const basket = items.find((one) => one.id === "item.pet_basket");
    expect(basket?.use).toEqual({ kind: "pet", pets: ["pet.pup", "pet.kitten", "pet.firefly"] });
    expect(
      quests.some((quest) => quest.rewards.items?.some((one) => one.item === "item.pet_basket")),
    ).toBe(true);
  });
});

describe("v0.4 stage F content, festivals and the second Blooming's neighbors (5.1, 5.4, 5.13, 5.14)", () => {
  const tradeList = recipes as readonly RecipeDef[];
  const questList = quests as readonly QuestDef[];
  test("two festivals, each with its stalls, games and three prizes", () => {
    // v0.5 adds the Fishing Derby and the Kite and Cloud Fair (D-198).
    const festivals = [content.festivals[0], content.festivals[1]] as const;
    expect(festivals.map((one) => [one.id, one.season, one.day, one.opensWith])).toEqual([
      ["festival.sprout_day", "season.spring", 4, "bloom.1"],
      ["festival.harvest_fair", "season.autumn", 7, "bloom.2"],
    ]);
    expect(festivals[0]?.games.map((game) => [game.kind, game.at])).toEqual([["seed_hunt", 12]]);
    expect(festivals[1]?.games.map((game) => [game.kind, game.at, game.judge])).toEqual([
      ["grange", 16, "villager.mabel"],
      ["cookoff", 18, "villager.mabel"],
    ]);
    // A stall is a trade that holds only while its festival is on.
    for (const festival of festivals) {
      for (const who of festival.stalls) {
        const station = villagers.find((one) => one.id === who)?.station;
        expect(
          tradeList.some(
            (r) =>
              r.station === station &&
              r.requires !== undefined &&
              "festival" in r.requires &&
              r.requires.festival === festival.id,
          ),
        ).toBe(true);
      }
    }
  });

  test("the caravan docks on its days with six trades in tiers by the island rating", () => {
    const [caravan] = content.caravans;
    expect(caravan?.days).toEqual([3, 10]);
    expect(caravan?.weather).toBe("weather.windy");
    expect(caravan?.stock).toBe(6);
    const wares = tradeList.filter((r) => r.station === caravan?.station);
    expect(wares.length).toBeGreaterThanOrEqual(6);
    const tiers = new Set(
      wares.map((r) => (r.requires && "islandRating" in r.requires ? r.requires.islandRating : 0)),
    );
    expect([...tiers].sort()).toEqual([0, 2, 3, 4]);
    // The glow bead is in the stock, and the dock is the Adventure chapter's reward.
    expect(wares.some((r) => r.outputs[0]?.item === "item.glow_bead")).toBe(true);
    expect(
      questList
        .find((q) => q.id === "quest.hearth.old_mossback")
        ?.rewards.items?.some((one) => one.item === "item.caravan_dock"),
    ).toBe(true);
  });

  test("Thatch sells the baskets now, and each new neighbor has a story of three steps", () => {
    const basket = (who: string) =>
      tradeList.filter(
        (r) => r.station === `station.villager.${who}` && r.outputs[0]?.item.endsWith("_basket"),
      );
    expect(basket("fern")).toEqual([]);
    // With the truffle snuffler's from v0.8 (5.4).
    expect(basket("thatch")).toHaveLength(4);
    for (const who of ["basil", "thatch", "mabel", "thimble"]) {
      expect(chainSteps.filter((step) => step.villager === `villager.${who}`)).toHaveLength(3);
    }
    expect(balance.wardrobe.tailor).toEqual({ hairs: 7, outfits: 7 });
  });

  test("the Life tab opens with the second Blooming, twelve quests and no capstone", () => {
    const life = questList.filter((quest) => quest.tab === "life");
    expect(life).toHaveLength(12);
    expect(life.every((quest) => quest.opensWith === "bloom.2")).toBe(true);
    expect(new Set(life.map((quest) => quest.chapter))).toEqual(
      new Set(["cafe", "ranch", "tavern", "wardrobe", "fair"]),
    );
    expect(content.blooms.some((bloom) => bloom.capstone.startsWith("quest.life."))).toBe(false);
  });
});

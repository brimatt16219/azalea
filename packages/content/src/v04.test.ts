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
  test("nine neighbors live on the island during Hearth, five of them new", () => {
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
    ]);
    // Each new one comes when the island already uses what they know (D-094).
    expect(byId("villager.odette").arrival).toContainEqual({
      count: "formed:pattern.foundry",
      atLeast: 1,
    });
    expect(byId("villager.hazel").arrival).toContainEqual({ count: "discovered", atLeast: 5 });
    expect(byId("villager.coral").arrival).toContainEqual({ count: "fish_found", atLeast: 3 });
    expect(byId("villager.linden").arrival).toContainEqual({ villagers: 6 });
    for (const villager of villagers) expect(villager.arrival).toContainEqual({ flag: "bloom.1" });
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
      expect(villager.schedule.at(-1)).toMatchObject({ to: 26, at: "bed" });
      expect(villager.likes.loved.length).toBeGreaterThan(0);
      expect(villager.favoriteDishes.length).toBeGreaterThan(0);
      expect(villager.requests.length).toBeGreaterThan(0);
      // One scene, at 4 hearts (call 13).
      expect(villager.scenes.map((scene) => scene.hearts)).toEqual([4]);
      // Three steps of their chain, the first at 0 hearts, then 2 and 4.
      const steps = allSteps.filter((step) => step.villager === villager.id);
      expect(
        steps.map((step) => step.hearts),
        villager.id,
      ).toEqual([0, 2, 4]);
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
          { from: 9, to: 26, at: "bed" },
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
      .filter((item) => item.startsWith("item.") && items.find((one) => one.id === item)?.weapon);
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
    expect(statuses.map((status) => status.id)).toEqual([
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

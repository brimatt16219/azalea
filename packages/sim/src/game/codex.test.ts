import { balance, codex, museum } from "@azalea/content";
import { describe, expect, test } from "vitest";
import { BIG_LAWN, HOME, World } from "../testing/game";
import type { ItemStack } from "../world/tileEntities";
import { codexPercent, settleCodex } from "./codex";
import { conditionHolds, worldStat } from "./skills";
import { Draft } from "./draft";

/**
 * The codex and the museum (docs/29-milestone-v0.8-spec.md, 5.10, calls 39
 * and 40), acceptance 357 and 358.
 */

const Z = 9;
const PEDESTAL = { x: 3, y: 3, z: Z } as const;
const OTHER = { x: 5, y: 3, z: Z } as const;
const CASE = { x: 7, y: 3, z: Z } as const;
const stack = (item: string, count = 1): ItemStack => ({ item, count });
const setOf = (id: string) => {
  const found = codex.sets.find((one) => one.id === id);
  if (!found) throw new Error(`no set ${id}`);
  return found;
};
const museumSet = (id: string) => {
  const found = museum.sets.find((one) => one.id === id);
  if (!found) throw new Error(`no museum set ${id}`);
  return found;
};
const donate = (cell: { x: number; y: number; z: number }) =>
  ({ type: "interact", verb: "donate", ...cell }) as const;

describe("the codex (acceptance 357)", () => {
  test("357: holding a thing opens its entry, once, for that character alone", () => {
    const world = World.of([BIG_LAWN], [], { hour: 12 });
    world.join("ada", 4.5, 4.5, [stack("item.pond_minnow")]);
    world.join("bo", 6.5, 4.5, []);
    world.tick(1);
    expect(world.player("ada").codex).toContain("item.pond_minnow");
    expect(world.player("bo").codex ?? []).not.toContain("item.pond_minnow");
    const events = world.events.filter((one) => one.type === "codex");
    expect(events.filter((one) => one.type === "codex" && one.profileId === "ada")).toHaveLength(1);
    world.tick(1);
    expect(world.player("ada").codex?.filter((one) => one === "item.pond_minnow")).toHaveLength(1);
  });

  test("357: a mutation on a held crop and a soothed creature open their entries", () => {
    const world = World.of([BIG_LAWN], [], { hour: 12 });
    world.join("ada", 4.5, 4.5, [
      { item: "item.turnip", count: 1, inst: { stars: 1, mutation: "mutation.golden" } },
    ]);
    world.tick(1);
    expect(world.player("ada").codex).toEqual(
      expect.arrayContaining(["item.turnip", "mutation.golden"]),
    );
    const draft = new Draft(world.state, world.ctx, world.state.tick);
    draft.out.push({
      type: "soothed",
      zoneId: HOME,
      creature: 1,
      def: "creature.puffbun",
      x: 4,
      y: 4,
    });
    settleCodex(draft);
    expect(draft.player("ada")?.codex).toContain("creature.puffbun");
  });

  test("357: a set found whole pays its character once, and a section a quarter found is counted", () => {
    const pond = setOf("fish.pond");
    const world = World.of([BIG_LAWN], [], { hour: 12 });
    world.join("ada", 4.5, 4.5, []);
    world.patch("ada", { pels: 0 });
    hold(
      world,
      pond.entries.map((item) => stack(item)),
    );
    expect(world.player("ada").pels).toBe(pond.pels);
    expect(world.state.counters[`codex_sets:${pond.id}`]).toBe(1);
    // Holding them again pays nothing more.
    hold(world, pond.entries.map((item) => stack(item)).reverse());
    expect(world.player("ada").pels).toBe(pond.pels);
    // Pond fish are a fifth of the fish: under a quarter.
    expect(codexPercent(world.player("ada"), "fish")).toBeLessThan(25);
    expect(world.state.counters["codex25:fish"]).toBeUndefined();
    hold(
      world,
      setOf("fish.sky").entries.map((item) => stack(item)),
    );
    expect(codexPercent(world.player("ada"), "fish")).toBeGreaterThanOrEqual(25);
    expect(world.state.counters["codex25:fish"]).toBe(1);
    const draft = new Draft(world.state, world.ctx, world.state.tick);
    expect(conditionHolds(draft, { codex: "fish", percent: 25 }, world.player("ada"))).toBe(true);
    expect(conditionHolds(draft, { codex: "fish", percent: 90 }, world.player("ada"))).toBe(false);
  });
});

/** Ada's bag becomes these stacks during a step, as a pickup would make it. */
function hold(world: World, stacks: ItemStack[]): void {
  const draft = new Draft(world.state, world.ctx, world.state.tick);
  const ada = draft.player("ada");
  if (!ada) throw new Error("no ada");
  draft.setPlayer({ ...ada, inventory: stacks });
  settleCodex(draft);
  world.state = draft.finish();
}

/** A home lawn with the Azalea's basket, two garden pedestals and a bug case. */
function museumWorld(flags: Record<string, true> = { "project.museum": true }) {
  const world = World.of(
    [BIG_LAWN],
    [
      { def: "te.azalea", at: [0, 0, Z] },
      { def: "te.museum_pedestal", at: [PEDESTAL.x, PEDESTAL.y, Z] },
      { def: "te.museum_pedestal", at: [OTHER.x, OTHER.y, Z] },
      { def: "te.museum_case", at: [CASE.x, CASE.y, Z] },
    ],
    { hour: 12 },
  );
  world.state = { ...world.state, flags: { ...world.state.flags, ...flags } };
  return world;
}

describe("the museum (acceptance 358)", () => {
  test("358: a display of an open wing takes one of each thing, and gives it back", () => {
    const locked = museumWorld({});
    locked.join("ada", 4.5, 4.5, [stack("item.turnip", 2)]);
    expect(locked.act("ada", donate(PEDESTAL))).toBe("locked");

    const world = museumWorld();
    world.join("ada", 4.5, 4.5, [stack("item.turnip", 2), stack("item.pond_minnow")]);
    expect(world.act("ada", donate(PEDESTAL))).toBeUndefined();
    expect(world.state.museum).toEqual(["item.turnip"]);
    expect(world.entity(PEDESTAL.x, PEDESTAL.y, Z)?.state.display?.item).toBe("item.turnip");
    expect(world.has("ada", "item.turnip")).toBe(1);
    expect(world.state.counters["exhibited:garden"]).toBe(1);
    expect(world.state.counters["donated"]).toBeUndefined();
    // One of each thing: a second turnip is refused, and a fish is not the garden's.
    expect(world.act("ada", donate(OTHER))).toBe("museum_has");
    world.patch("ada", { selected: 1 });
    expect(world.act("ada", donate(OTHER))).toBe("wrong_target");
    // A display showing something is not broken; an empty hand takes it back.
    world.patch("ada", { selected: 2 });
    expect(world.act("ada", { type: "interact", verb: "take", ...PEDESTAL })).toBeUndefined();
    expect(world.state.museum ?? []).toEqual([]);
    expect(world.has("ada", "item.turnip")).toBe(2);
  });

  test("358: a set shown whole gives the world its modifier, once", () => {
    const winter = museumSet("garden.winter");
    const world = museumWorld();
    const [last, ...rest] = winter.items;
    world.state = { ...world.state, museum: rest };
    world.join("ada", 4.5, 4.5, [stack(last ?? "")]);
    const draft = new Draft(world.state, world.ctx, world.state.tick);
    const before = worldStat(draft, "cropGrowth");
    expect(world.act("ada", donate(PEDESTAL))).toBeUndefined();
    expect(world.state.counters[`museum_sets:${winter.id}`]).toBe(1);
    const after = worldStat(new Draft(world.state, world.ctx, world.state.tick), "cropGrowth");
    expect(after).toBeCloseTo(before + 0.02);
    const event = world.events.find((one) => one.type === "museum");
    expect(event).toMatchObject({ sets: [winter.id] });
  });

  test("358: a relic set puts its decor in the lost and found basket", () => {
    const relics = museumSet("relics.mushroom_hollow");
    const world = World.of(
      [BIG_LAWN],
      [
        { def: "te.azalea", at: [0, 0, Z] },
        { def: "te.museum_relic_case", at: [PEDESTAL.x, PEDESTAL.y, Z] },
      ],
      { hour: 12 },
    );
    world.state = {
      ...world.state,
      flags: { ...world.state.flags, "project.museum": true, "project.museum_relics": true },
      museum: relics.items.slice(1),
    };
    world.join("ada", 4.5, 4.5, [stack(relics.items[0] ?? "")]);
    expect(world.act("ada", donate(PEDESTAL))).toBeUndefined();
    const basket = world.entity(0, 0, Z)?.state.container?.slots ?? [];
    const kept = basket.find((one) => one?.item === relics.reward?.item);
    expect(kept?.count).toBe(relics.reward?.count);
    expect(balance).toBeDefined();
  });
});

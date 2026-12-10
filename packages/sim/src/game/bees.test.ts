import { balance, beeSpecies, breedBees, pureBee, type BeeGenes } from "@azalea/content";
import { describe, expect, test } from "vitest";
import type { Rng } from "../rng";
import { World, defs, stacks } from "../testing/game";
import type { ItemStack } from "../world/tileEntities";
import { beeOf, beeStack, hiveWait, hivesMorning } from "./bees";
import { Draft } from "./draft";
import { islandZone } from "./sky";
import type { Villager } from "./state";
import { VILLAGER_MOOD } from "./villagers";

/**
 * Bees (docs/29-milestone-v0.8-spec.md, 5.3, 6.2, acceptance 342 to 346).
 */

const GROUND = { block: "block.grass", from: [0, 0, 8], to: [9, 6, 8] } as const;
const APIARY = { x: 2, y: 2, z: 9 };
const DAISY = { def: "te.flower_daisy", at: [4, 2, 9] } as const;

/** Every chance fails but a sure one; each pick takes the second allele. */
const unlucky: Rng = {
  next: () => 0.999999,
  int: (min) => min,
  chance: (p) => p >= 1,
  pick: (items) => items[0] as never,
  state: 0,
};

/** Every roll comes up: each pick takes the first allele, each mutation happens. */
const lucky: Rng = {
  next: () => 0,
  int: (min) => min,
  chance: (p) => p > 0,
  pick: (items) => items[0] as never,
  state: 0,
};

/** Quick cycles, so a short-lived queen lives a few seconds. */
const quick = { ...balance, bees: { ...balance.bees, cycleSec: 1 } };

const pure = (name: string): BeeGenes => {
  const species = beeSpecies(`bee.${name}`);
  if (!species) throw new Error(name);
  return pureBee(species);
};

const bee = (name: string, role: "princess" | "drone"): ItemStack => {
  const stack = beeStack(`bee.${name}`, role);
  if (!stack) throw new Error(name);
  return stack;
};

function world(
  options: { flower?: boolean; rng?: Rng; extra?: ItemStack[]; region?: string } = {},
) {
  const w = World.of(
    [GROUND],
    [
      { def: "te.apiary", at: [APIARY.x, APIARY.y, APIARY.z] },
      ...(options.flower === false ? [] : [DAISY]),
    ],
    { balance: quick, hour: 7, ...(options.rng ? { rng: options.rng } : {}) },
  );
  w.join("a", 2.5, 4.5, [
    bee("meadow", "princess"),
    bee("forest", "drone"),
    ...(options.extra ?? []),
  ]);
  return w;
}

/** Opens the apiary and moves a bag slot into one of its slots. */
function put(w: World, item: string, slot: number): void {
  w.act("a", { type: "interact", verb: "open", ...APIARY });
  const from = w.player("a").inventory.findIndex((stack) => stack?.item === item);
  expect(
    w.act("a", {
      type: "moveItem",
      from: { c: "inv", slot: from },
      to: { c: "container", slot },
      count: 1,
    }),
  ).toBeUndefined();
}

const slots = (w: World) => w.entity(APIARY.x, APIARY.y, APIARY.z)?.state.container?.slots ?? [];
const queen = (w: World) => beeOf(slots(w)[0]);

describe("an apiary wakes on refresh (v0.8, 5.3)", () => {
  test("a queen whose cycle is not on the queue takes up her work when the world refreshes", () => {
    const w = world();
    put(w, "item.princess", 0);
    put(w, "item.drone", 1);
    expect(queen(w)?.role).toBe("queen");
    // As if the world were loaded from a save that kept no events.
    const zone = w.state.zones["home"];
    if (!zone) throw new Error("no home");
    w.state = { ...w.state, zones: { ...w.state.zones, home: { ...zone, events: [] } } };
    const cycles = queen(w)?.cycles ?? 0;
    w.step({ type: "refresh" });
    w.tick(balance.bees.cycleSec * 20 * 4);
    expect(queen(w)?.cycles ?? 0).toBeLessThan(cycles);
  });
});

describe("queens (342)", () => {
  test("a princess and a drone become a queen who works only while her flower grows near", () => {
    const w = world({ flower: false });
    put(w, "item.princess", 0);
    put(w, "item.drone", 1);
    expect(queen(w)?.role).toBe("queen");
    expect(queen(w)?.cycles).toBe(20);
    // No solar flower near: she waits, and her life does not run.
    w.tick(20 * 10);
    expect(queen(w)?.cycles).toBe(20);
    expect(w.entity(APIARY.x, APIARY.y, APIARY.z)?.state.hive?.why).toBe("no_flower");
    // With a daisy within five tiles, she works.
    const near = world();
    put(near, "item.princess", 0);
    put(near, "item.drone", 1);
    near.tick(20 * 5);
    expect(queen(near)?.cycles).toBeLessThan(20);
    expect(near.entity(APIARY.x, APIARY.y, APIARY.z)?.state.hive?.working).toBe(true);
  });

  test("she waits out the night and the rain, and a working queen is not lifted by hand", () => {
    const w = world();
    put(w, "item.princess", 0);
    put(w, "item.drone", 1);
    w.state = { ...w.state, weather: { ...w.state.weather, today: "weather.rain" } };
    w.tick(20 * 5);
    expect(queen(w)?.cycles).toBe(20);
    expect(w.entity(APIARY.x, APIARY.y, APIARY.z)?.state.hive?.why).toBe("rain");
    expect(
      w.act("a", {
        type: "moveItem",
        from: { c: "container", slot: 0 },
        to: { c: "inv", slot: -1 },
        count: 1,
      }),
    ).toBe("busy");
  });
});

describe("offspring (343, 344)", () => {
  test("at the end of her life she leaves a princess and two drones, an allele from each parent per gene", () => {
    const w = world({ rng: unlucky });
    put(w, "item.princess", 0);
    put(w, "item.drone", 1);
    w.ticksUntil(() => queen(w) === undefined, 20 * 60 * 5);
    const born = slots(w)
      .slice(5)
      .flatMap((stack) => (beeOf(stack) ? [stack] : []));
    expect(born.map((stack) => stack?.item)).toEqual(["item.princess", "item.drone"]);
    // Two drones of one genome stack.
    expect(born[1]?.count).toBe(2);
    const genes = beeOf(born[0])?.genes;
    expect(genes?.species).toEqual(["bee.meadow", "bee.forest"]);
    expect(genes?.flower).toEqual(["solar", "grove"]);
    // A slow queen with no frame makes 0.8 combs a cycle, and these dice gave none.
    expect(slots(w).some((stack) => stack?.item === "item.comb_meadow")).toBe(false);
  });

  test("a mutation happens at its chance, and the skysilver bee needs the Storm Belt", () => {
    const sure = { next: () => 0 };
    expect(breedBees(pure("meadow"), pure("forest"), sure).genes.species).toEqual([
      "bee.common",
      "bee.common",
    ]);
    const never = { next: () => 0.99 };
    expect(breedBees(pure("meadow"), pure("forest"), never).mutated).toBe(false);
    expect(breedBees(pure("iron"), pure("frost"), sure).mutated).toBe(false);
    const storm = breedBees(pure("iron"), pure("frost"), sure, { region: "region.storm_belt" });
    expect(storm.genes.species).toEqual(["bee.skysilver", "bee.skysilver"]);
    // A mutation frame doubles the chance: 0.15 becomes 0.3.
    const at = { next: () => 0.2 };
    expect(breedBees(pure("meadow"), pure("forest"), at).mutated).toBe(false);
    expect(breedBees(pure("meadow"), pure("forest"), at, { mutationMul: 2 }).mutated).toBe(true);
  });

  test("an apiary breeds a common bee from meadow and forest when the dice say so", () => {
    const w = world({ rng: lucky });
    put(w, "item.princess", 0);
    put(w, "item.drone", 1);
    w.ticksUntil(() => queen(w) === undefined, 20 * 60 * 5);
    const princess = slots(w).find((stack) => stack?.item === "item.princess");
    expect(beeOf(princess)?.genes.species).toEqual(["bee.common", "bee.common"]);
    expect(w.state.counters["bee_mutations:bee.common"] ?? 0).toBeGreaterThan(0);
  });
});

describe("frames (345)", () => {
  test("a plain frame adds combs, and a worn frame breaks into its planks", () => {
    const worn: ItemStack = { item: "item.frame_plain", count: 1, inst: { charges: 1 } };
    const w = world({ rng: unlucky, extra: [worn] });
    put(w, "item.frame_plain", 2);
    put(w, "item.princess", 0);
    put(w, "item.drone", 1);
    // Meadow bees are slow (0.8): with the frame, 1.2 combs a cycle, so one each time.
    w.ticksUntil(() => queen(w)?.cycles === 19);
    expect(slots(w).find((stack) => stack?.item === "item.comb_meadow")?.count).toBe(1);
    expect(slots(w)[2]).toBeNull();
    expect(w.onGround("item.heartwood_planks")).toBe(1);
    // Without a frame, 0.8 a cycle: the dice say none this time.
    w.ticksUntil(() => queen(w)?.cycles === 18);
    expect(slots(w).find((stack) => stack?.item === "item.comb_meadow")?.count).toBe(1);
  });
});

describe("banked time (346)", () => {
  test("an apiary keeps working through banked time, and its queen's cycles wait out the dry spells", () => {
    const w = world({ rng: lucky });
    put(w, "item.princess", 0);
    put(w, "item.drone", 1);
    w.catchUp(20 * 60);
    // A queen of 20 cycles of a second and a quarter lives about 25 seconds; she is gone.
    expect(queen(w)).toBeUndefined();
    expect(slots(w).some((stack) => stack?.item === "item.princess")).toBe(true);
    expect(slots(w).some((stack) => stack?.item === "item.comb_meadow")).toBe(true);
  });
});

function ticksToBreak(w: World, who: string, x: number, y: number, z: number): number {
  w.act(who, { type: "breakStart", x, y, z });
  return w.ticksUntil(() => w.entity(x, y, z) === undefined, 400);
}

describe("wild hives (5.3)", () => {
  test("a scoop breaks a wild hive for its princess and drone, and it grows back in 7 days", () => {
    const w = World.of([GROUND], [{ def: "te.wild_hive_forest", at: [3, 2, 9] }]);
    w.join("a", 2.5, 2.5, stacks("item.bee_scoop"));
    ticksToBreak(w, "a", 3, 2, 9);
    expect(w.has("a", "item.princess")).toBe(1);
    expect(w.has("a", "item.drone")).toBe(1);
    expect(
      beeOf(w.player("a").inventory.find((s) => s?.item === "item.drone"))?.genes.species,
    ).toEqual(["bee.forest", "bee.forest"]);
    expect(w.state.wildHives?.["bee.forest"]).toBe(w.state.clock.day);
    expect(w.state.counters["hives_scooped"]).toBe(1);
  });

  test("broken by hand it gives nothing", () => {
    const w = World.of([GROUND], [{ def: "te.wild_hive_forest", at: [3, 2, 9] }]);
    w.join("a", 2.5, 2.5);
    ticksToBreak(w, "a", 3, 2, 9);
    expect(w.has("a", "item.princess")).toBe(0);
    expect(w.onGround("item.princess")).toBe(0);
  });
});

describe("wild hives on the islands (5.3)", () => {
  test("an island's hive appears at 6:00 on its own turf by the outpost, though its ground is no soil", () => {
    for (const [island, zoneId, hive] of [
      ["island.ancient_ruins", "zone.ancient_ruins", "te.wild_hive_rocky"],
      ["island.frost_spire", "zone.frost_spire", "te.wild_hive_frost"],
      ["island.mushroom_hollow", "zone.mushroom_hollow", "te.wild_hive_forest"],
    ] as const) {
      const w = World.of([GROUND], []);
      const draft = new Draft(w.state, w.ctx, w.state.tick);
      expect(islandZone(draft, island)).toBeDefined();
      hivesMorning(draft);
      const zone = draft.zone(zoneId);
      const found = [...(zone?.tileEntities.values() ?? [])].filter((one) => one.def === hive);
      expect(found, island).toHaveLength(1);
      const outpost = defs.island(island)?.outpost;
      const at = found[0];
      if (!outpost || !at) throw new Error(island);
      // Within 8 tiles of the outpost, never inside it.
      expect(at.x).toBeGreaterThanOrEqual(outpost.from[0] - 8);
      expect(at.x).toBeLessThanOrEqual(outpost.to[0] + 8);
      const inside =
        at.x >= outpost.from[0] &&
        at.x <= outpost.to[0] &&
        at.y >= outpost.from[1] &&
        at.y <= outpost.to[1];
      expect(inside).toBe(false);
    }
  });
});

describe("the meadow hive at home (5.3, D-313)", () => {
  test("it comes at 6:00 beside six garden flowers once Clover lives on the island", () => {
    // Six daisies in a row on a dirt bed; a garden flower's piece is tagged decor, not flower.
    const bed = { block: "block.dirt", from: [0, 0, 8], to: [9, 6, 8] } as const;
    const daisies = [1, 2, 3, 4, 5, 6].map(
      (x) => ({ def: "te.flower_daisy", at: [x, 3, 9] }) as const,
    );
    const w = World.of([bed], daisies);
    const clover: Villager = {
      arrivedOnDay: 1,
      home: { x: 0, y: 0, z: 9 },
      pos: { x: 0.5, y: 0.5, h: 18 },
      goal: "home",
      facing: "down",
      path: null,
      asleep: false,
      ...VILLAGER_MOOD,
    };
    const hive = (world: World) =>
      [...(world.state.zones["home"]?.tileEntities.values() ?? [])].filter(
        (one) => one.def === "te.wild_hive_meadow",
      );
    // Not before Clover.
    let draft = new Draft(w.state, w.ctx, w.state.tick);
    hivesMorning(draft);
    expect(
      [...(draft.zone("home")?.tileEntities.values() ?? [])].some(
        (one) => one.def === "te.wild_hive_meadow",
      ),
    ).toBe(false);
    w.state = { ...w.state, villagers: { ...w.state.villagers, "villager.clover": clover } };
    draft = new Draft(w.state, w.ctx, w.state.tick);
    hivesMorning(draft);
    w.state = draft.finish();
    const found = hive(w);
    expect(found).toHaveLength(1);
    const at = found[0];
    if (!at) throw new Error("no hive");
    expect(Math.abs(at.y - 3)).toBeLessThanOrEqual(4);
  });
});

describe("the skysilver bee can be bred (D-313)", () => {
  test("a mutation brings its species' tolerance, so an iron queen bred at home works in the Storm Belt", () => {
    // Copper and diligent bees carry no tolerance and one; the iron child takes iron's own two.
    const sure = { next: () => 0 };
    const iron = breedBees(pure("copper"), pure("diligent"), sure);
    expect(iron.mutated).toBe(true);
    expect(iron.genes.species).toEqual(["bee.iron", "bee.iron"]);
    expect(iron.genes.tolerance).toEqual(["two", "two"]);
    // Her queen works with home in the Storm Belt, where her mate's frost blood is turned.
    const w = World.of(
      [GROUND],
      [{ def: "te.apiary", at: [APIARY.x, APIARY.y, APIARY.z] }, DAISY],
      {
        hour: 9,
      },
    );
    w.state = { ...w.state, sky: { ...w.state.sky, region: "region.storm_belt" } };
    const draft = new Draft(w.state, w.ctx, w.state.tick);
    const zone = draft.zone("home");
    if (!zone) throw new Error("no home");
    const queen = { role: "queen" as const, genes: iron.genes, mate: pure("frost"), cycles: 40 };
    expect(hiveWait(draft, zone, APIARY, queen)).toBeUndefined();
    // A frost queen does not: the skysilver bee comes from an iron queen there.
    expect(hiveWait(draft, zone, APIARY, { ...queen, genes: pure("frost") })).toBe("climate");
    const sky = breedBees(iron.genes, pure("frost"), sure, { region: "region.storm_belt" });
    expect(sky.genes.species).toEqual(["bee.skysilver", "bee.skysilver"]);
  });

  test("the first bee of a mutated kind is sure by the mutationPity-th child of its pair (D-313)", () => {
    // An iron princess is one brood: frost is dominant, so her own princess is a frost bee and
    // cannot work in the Storm Belt. Bad luck there must not cost brood after brood.
    const never = { next: () => 0.99 };
    const missed = breedBees(pure("iron"), pure("frost"), never, { region: "region.storm_belt" });
    expect(missed.mutated).toBe(false);
    expect(missed.tried).toBe("bee.skysilver");
    const sure = breedBees(pure("iron"), pure("frost"), never, {
      region: "region.storm_belt",
      sure: (result) => result === "bee.skysilver",
    });
    expect(sure.genes.species).toEqual(["bee.skysilver", "bee.skysilver"]);
    expect(sure.tried).toBeUndefined();
    // A pair that cannot turn here tries nothing.
    expect(breedBees(pure("iron"), pure("frost"), never).tried).toBeUndefined();

    // In an apiary with unlucky dice: two broods of three bring the sixth child.
    const brood = balance.bees.drones + 1;
    expect(2 * brood).toBe(balance.bees.mutationPity);
    const w = World.of(
      [GROUND],
      [{ def: "te.apiary", at: [APIARY.x, APIARY.y, APIARY.z] }, DAISY],
      { balance: quick, hour: 7, rng: unlucky },
    );
    w.state = {
      ...w.state,
      sky: { ...w.state.sky, region: "region.storm_belt" },
      weather: { ...w.state.weather, today: "weather.clear" },
    };
    const iron = pure("iron");
    w.join("a", 2.5, 4.5, [
      { item: "item.princess", count: 1, inst: { bee: { role: "princess", genes: iron } } },
      { item: "item.drone", count: 1, inst: { bee: { role: "drone", genes: pure("frost") } } },
      { item: "item.princess", count: 1, inst: { bee: { role: "princess", genes: iron } } },
      { item: "item.drone", count: 1, inst: { bee: { role: "drone", genes: pure("frost") } } },
    ]);
    // Her brood stays in the apiary, so the bag's next princess is the second iron one.
    for (let n = 0; n < 2; n++) {
      put(w, "item.princess", 0);
      put(w, "item.drone", 1);
      w.ticksUntil(() => queen(w) === undefined, 20 * 60 * 20);
      if (n === 0) {
        expect(w.state.counters["bee_tries:bee.skysilver"]).toBe(brood);
        expect(w.state.counters["bees_bred:bee.skysilver"]).toBeUndefined();
      }
    }
    expect(w.state.counters["bees_bred:bee.skysilver"]).toBe(1);
    expect(w.state.counters["bee_tries:bee.skysilver"]).toBe(2 * brood - 1);
  });
});

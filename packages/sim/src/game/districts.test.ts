import { balance } from "@azalea/content";
import { describe, expect, test } from "vitest";
import { BIG_LAWN, house, stacks, World } from "../testing/game";
import { districtBonus, districtsOf } from "./districts";
import { Draft } from "./draft";
import { jobLevel, toolAsked } from "./jobs";
import type { Villager } from "./state";
import { VILLAGER_MOOD } from "./villagers";

/** Districts and job levels (docs/29-milestone-v0.8-spec.md, 5.8, call 35; acceptance 352 and 354). */

const LAWN = 8;
const FERN = "villager.fern";
const HOE = balance.jobs.tools["field"] ?? "item.copper_hoe";
const BANNER = { x: 0, y: 0, z: LAWN + 1 };

const draftOf = (world: World) => new Draft(world.state, world.ctx, world.state.tick);

/** A lawn with a banner in the middle and a farm of `side` by `side` farmland round it. */
function field(side: number, apart = 0): World {
  const half = Math.floor(side / 2);
  const world = World.of(
    [
      BIG_LAWN,
      {
        block: "block.farmland",
        from: [apart - half, -half, LAWN],
        to: [apart - half + side - 1, -half + side - 1, LAWN],
      },
    ],
    [{ def: "te.district_banner", at: [BANNER.x, BANNER.y, BANNER.z] }],
    { hour: 9 },
  );
  world.join("ada", 1.5, 1.5);
  return world;
}

describe("districts (acceptance 354)", () => {
  test("the districts kept in a step follow a banner's kind, not a machine's work", () => {
    const world = field(5);
    world.act("ada", { type: "banner", ...BANNER, kind: "farm" });
    const draft = draftOf(world);
    const home = draft.zone("home");
    if (!home) throw new Error("no home");
    expect(districtsOf(draft, home).map((one) => one.kind)).toEqual(["farm"]);
    const banner = home.entity(BANNER.x, BANNER.y, BANNER.z);
    if (!banner) throw new Error("no banner");
    home.putEntity({ ...banner, state: { ...banner.state, banner: "market" } });
    expect(districtsOf(draft, home).map((one) => one.kind)).toEqual(["market"]);
  });

  test("354: a banner forms a district from the points within its radius", () => {
    const world = field(5);
    expect(world.act("ada", { type: "banner", ...BANNER, kind: "unknown" })).toBe("wrong_target");
    expect(world.act("ada", { type: "banner", ...BANNER, kind: "farm" })).toBeUndefined();
    expect(world.entity(BANNER.x, BANNER.y, BANNER.z)?.state.banner).toBe("farm");
    const draft = draftOf(world);
    const home = draft.zone("home");
    if (!home) throw new Error("no home");
    const [farm] = districtsOf(draft, home);
    // 25 farmland, the one under the banner too.
    expect(farm).toMatchObject({ kind: "farm", points: 25, level: 2 });
    // 5x5 is 25 points: level 2, a 10 percent bonus inside, nothing outside.
    expect(districtBonus(draft, home, "farm", { x: 3, y: 3 })).toBeCloseTo(0.1);
    expect(districtBonus(draft, home, "farm", { x: balance.districts.radius + 2, y: 0 })).toBe(0);
    expect(districtBonus(draft, home, "workshop", { x: 0, y: 0 })).toBe(0);
    // The Almanac reads the highest level a kind reached, and a banner planted (5.17).
    expect(world.state.counters["district:farm"]).toBe(2);
    expect(world.state.counters["banners:farm"]).toBe(1);
  });

  test("354: too few points forms nothing, and a banner of a kind keeps its distance", () => {
    const world = field(3);
    world.act("ada", { type: "banner", ...BANNER, kind: "farm" });
    const draft = draftOf(world);
    const home = draft.zone("home");
    if (!home) throw new Error("no home");
    expect(districtsOf(draft, home)[0]).toMatchObject({ points: 9, level: 0 });
    expect(districtBonus(draft, home, "farm", { x: 0, y: 0 })).toBe(0);
    // A second banner within `apart` tiles may not plant the same kind.
    world.state = {
      ...world.state,
      zones: (() => {
        const zone = world.state.zones["home"];
        if (!zone) throw new Error("no home");
        const tileEntities = new Map(zone.tileEntities);
        tileEntities.set(`3,0,${LAWN + 1}`, {
          def: "te.district_banner",
          x: 3,
          y: 0,
          z: LAWN + 1,
          state: {},
        });
        return { ...world.state.zones, home: { ...zone, tileEntities } };
      })(),
    };
    expect(world.act("ada", { type: "banner", x: 3, y: 0, z: LAWN + 1, kind: "farm" })).toBe(
      "blocked",
    );
    expect(
      world.act("ada", { type: "banner", x: 3, y: 0, z: LAWN + 1, kind: "market" }),
    ).toBeUndefined();
  });

  test("354: a farm district grows crops faster inside it", () => {
    const world = field(7);
    world.act("ada", { type: "banner", ...BANNER, kind: "farm" });
    const draft = draftOf(world);
    const home = draft.zone("home");
    if (!home) throw new Error("no home");
    // 49 points: level 2 (one short of 50).
    expect(districtsOf(draft, home)[0]?.level).toBe(2);
    expect(districtBonus(draft, home, "farm", { x: 1, y: 1 })).toBeCloseTo(0.1);
  });
});

describe("job levels (acceptance 352)", () => {
  function working(steps: number, tool?: string): World {
    const home = house({ at: [10, 0] });
    const world = World.of(
      [BIG_LAWN, { block: "block.farmland", from: [4, 4, LAWN], to: [6, 6, LAWN] }, ...home.boxes],
      [...home.entities, { def: "te.wood_chest", at: [3, 5, LAWN + 1] }],
      { hour: 9 },
    );
    const fern: Villager = {
      arrivedOnDay: 1,
      home: { x: home.bed[0], y: home.bed[1], z: home.bed[2] },
      pos: { x: 5.5, y: 3.5, h: 18 },
      goal: "work",
      facing: "down",
      path: null,
      asleep: false,
      ...VILLAGER_MOOD,
      job: {
        kind: "field",
        site: { x: 5, y: 5, z: LAWN },
        chest: { x: 3, y: 5, z: LAWN + 1 },
        waiting: null,
      },
      work: { steps, ...(tool ? { tool: { item: tool, count: 1 } } : {}) },
    };
    world.state = {
      ...world.state,
      blooms: 1,
      flags: { "bloom.1": true },
      villagers: { [FERN]: fern },
    };
    world.join("ada", 2.5, 3.5);
    return world;
  }

  test("352: a job levels at its steps", () => {
    const [two, three] = balance.jobs.levels;
    expect(jobLevel(draftOf(working(0)), FERN)).toBe(1);
    expect(jobLevel(draftOf(working(two ?? 0)), FERN)).toBe(2);
    expect(jobLevel(draftOf(working(three ?? 0)), FERN)).toBe(3);
  });

  test("352: level 4 waits for its tool, given from the bag", () => {
    const four = balance.jobs.levels[2] ?? 0;
    const world = working(four);
    expect(jobLevel(draftOf(world), FERN)).toBe(3);
    const tool = HOE;
    expect(toolAsked(draftOf(world), FERN)).toBe(tool);
    expect(world.act("ada", { type: "jobGive", villager: FERN, slot: 0 })).toBe("wrong_target");
    world.patch("ada", {
      inventory: [...stacks(tool, 1), ...world.player("ada").inventory.slice(1)],
    });
    const slot = 0;
    expect(world.act("ada", { type: "jobGive", villager: FERN, slot })).toBeUndefined();
    expect(world.player("ada").inventory.some((stack) => stack?.item === tool)).toBe(false);
    expect(jobLevel(draftOf(world), FERN)).toBe(4);
    expect(toolAsked(draftOf(world), FERN)).toBeUndefined();
  });

  test("352: level 5 waits for a comfortable home in a district of its kind", () => {
    const five = balance.jobs.levels[3] ?? 0;
    const world = working(five, HOE);
    expect(jobLevel(draftOf(world), FERN)).toBe(4);
  });

  test("352: the tool goes to the lost and found when the job changes kind", () => {
    const world = working(10, HOE);
    expect(world.act("ada", { type: "jobAssign", villager: FERN, kind: null })).toBeUndefined();
    expect(world.state.villagers[FERN]?.work?.tool).toBeUndefined();
  });
});

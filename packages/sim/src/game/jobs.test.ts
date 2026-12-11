import { balance, content } from "@azalea/content";
import { describe, expect, test } from "vitest";
import { BIG_LAWN, house, stacks, World, type House } from "../testing/game";
import type { ItemStack, TileEntity } from "../world/tileEntities";
import type { Villager } from "./state";
import { VILLAGER_MOOD } from "./villagers";

/** Villager jobs (docs/25-milestone-v0.4-spec.md, 6.7; acceptance 172 and 174). */

const FERN = "villager.fern";
const LAWN = 8;
const PER_HOUR = balance.time.ticksPerHour;
/** A 3x3 field of dry farmland, its site in the middle, and a chest beside it. */
const SITE = { x: 5, y: 5, z: LAWN };
const CHEST = { x: 3, y: 5, z: LAWN + 1 };
const TURNIP = content.species.find((one) => one.id === "species.turnip");
const STAGES = TURNIP?.kind === "crop" ? TURNIP.stages : 4;

/** Fern lives by the field, standing on it; it is the hour given. */
function farm(hour: number, chest: (ItemStack | null)[] = []): { world: World; home: House } {
  const home = house({ at: [10, 0] });
  const world = World.of(
    [BIG_LAWN, { block: "block.farmland", from: [4, 4, LAWN], to: [6, 6, LAWN] }, ...home.boxes],
    [...home.entities, { def: "te.wood_chest", at: [CHEST.x, CHEST.y, CHEST.z] }],
    { hour },
  );
  world.state = { ...world.state, blooms: 1, flags: { "bloom.1": true } };
  const fern: Villager = {
    arrivedOnDay: 1,
    home: { x: home.bed[0], y: home.bed[1], z: home.bed[2] },
    pos: { x: 5.5, y: 3.5, h: 18 },
    goal: "work",
    facing: "down",
    path: null,
    asleep: false,
    ...VILLAGER_MOOD,
  };
  world.state = { ...world.state, villagers: { [FERN]: fern } };
  world.join("ada", 2.5, 3.5);
  setState(world, CHEST, { container: { slots: padded(chest, 27) } });
  return { world, home };
}

function padded(slots: (ItemStack | null)[], size: number): (ItemStack | null)[] {
  return [...slots, ...Array<null>(Math.max(0, size - slots.length)).fill(null)];
}

function setState(
  world: World,
  cell: { x: number; y: number; z: number },
  state: TileEntity["state"],
) {
  const zone = world.state.zones["home"];
  const entity = world.entity(cell.x, cell.y, cell.z);
  if (!zone || !entity) throw new Error("nothing there");
  const tileEntities = new Map(zone.tileEntities);
  tileEntities.set(`${cell.x},${cell.y},${cell.z}`, {
    ...entity,
    state: { ...entity.state, ...state },
  });
  world.state = {
    ...world.state,
    zones: { ...world.state.zones, home: { ...zone, tileEntities } },
  };
}

/** A ripe turnip on a cell of the field. */
function ripe(world: World, x: number, y: number): void {
  world.state = {
    ...world.state,
    zones: (() => {
      const zone = world.state.zones["home"];
      const te = content.tileEntities.find((one) => one.id === "te.crop_turnip");
      if (!zone || !te) throw new Error("no crop");
      const tileEntities = new Map(zone.tileEntities);
      tileEntities.set(`${x},${y},${LAWN + 1}`, {
        def: te.id,
        x,
        y,
        z: LAWN + 1,
        state: { growable: { stage: STAGES, thirsty: false } },
      });
      return { ...world.state.zones, home: { ...zone, tileEntities } };
    })(),
  };
}

const chestSlots = (world: World) =>
  world.entity(CHEST.x, CHEST.y, CHEST.z)?.state.container?.slots ?? [];
const inChest = (world: World, item: string) =>
  chestSlots(world).reduce((sum, stack) => sum + (stack?.item === item ? stack.count : 0), 0);

const assign = (world: World, change: Record<string, unknown> = {}) =>
  world.act("ada", {
    type: "jobAssign",
    villager: FERN,
    kind: "field",
    site: SITE,
    chest: CHEST,
    ...change,
  });

/** Fern's next job event, as the zone has it. */
const jobAt = (world: World) => world.zone.events.find((event) => event.key === `job:${FERN}`);

describe("the job board (6.7)", () => {
  test("a job is given with a fitting site and a chest nearby, one villager to a site", () => {
    const { world } = farm(9);
    expect(assign(world, { site: { x: 0, y: 0, z: LAWN } })).toBe("wrong_target");
    expect(assign(world, { chest: { x: 5, y: 5, z: LAWN + 1 } })).toBe("wrong_target");
    // A cafe job works from a cafe's bell (v0.8, call 38), and farmland is not one.
    expect(assign(world, { kind: "cafe" })).toBe("wrong_target");
    // An animals job works from a barn's feeder (5.9), and farmland is not one.
    expect(assign(world, { kind: "animals" })).toBe("wrong_target");
    expect(assign(world)).toBeUndefined();
    expect(world.state.villagers[FERN]?.job).toMatchObject({ kind: "field", site: SITE });
    expect(jobAt(world)).toBeDefined();
    expect(assign(world, { kind: null })).toBeUndefined();
    expect(world.state.villagers[FERN]?.job).toBeNull();
    expect(jobAt(world)).toBeUndefined();
  });

  test("a liked job lifts happiness the next morning", () => {
    const { world } = farm(9);
    assign(world);
    world.step({ type: "setClock", day: 1, tickOfDay: balance.time.hoursPerDay * PER_HOUR - 1 });
    world.tick();
    expect(world.state.villagers[FERN]?.happiness).toBeGreaterThanOrEqual(
      balance.happiness.base + balance.happiness.likedJob,
    );
  });
});

describe("a field job (acceptance 172)", () => {
  test("172: in the work block Fern harvests into the chest, waters and replants from it", () => {
    const { world } = farm(9, stacks("item.turnip_seeds", 2));
    ripe(world, 5, 5);
    expect(assign(world)).toBeUndefined();
    // The first step: the ripe turnip in the middle goes into the chest.
    world.ticksUntil(() => inChest(world, "item.turnip") > 0, 2000);
    expect(world.entity(5, 5, LAWN + 1)).toBeUndefined();
    // Then empty farmland is sown from the chest's seeds, and dry farmland under a crop is watered.
    world.ticksUntil(() => inChest(world, "item.turnip_seeds") < 2 + 0, 2000);
    world.ticksUntil(
      () => [4, 5, 6].some((x) => world.block(x, 5, LAWN) === "block.farmland_wet"),
      4000,
    );
    expect(world.state.counters["planted"] ?? 0).toBeGreaterThan(0);
  });

  test("172: with no seeds in the chest Fern waits, and says so", () => {
    const { world } = farm(9);
    expect(assign(world)).toBeUndefined();
    world.ticksUntil(() => world.state.villagers[FERN]?.job?.waiting === "empty", 2000);
    expect(world.state.counters["planted"]).toBeUndefined();
  });

  test("172: outside the work block nothing is done", () => {
    const { world } = farm(19, stacks("item.turnip_seeds", 2));
    ripe(world, 5, 5);
    assign(world);
    world.tick(PER_HOUR / 2);
    expect(inChest(world, "item.turnip")).toBe(0);
    expect(world.entity(5, 5, LAWN + 1)).toBeDefined();
  });

  test("a full chest leaves the crop where it is", () => {
    const full = Array.from({ length: 27 }, () => stacks("item.dirt", 99)[0] ?? null);
    const { world } = farm(9, full);
    ripe(world, 5, 5);
    assign(world);
    world.ticksUntil(() => world.state.villagers[FERN]?.job?.waiting === "full", 2000);
    expect(world.entity(5, 5, LAWN + 1)).toBeDefined();
  });
});

describe("jobs in banked time (acceptance 174)", () => {
  test("174: banked time works only to the end of the work block", () => {
    // 12:00, an hour before Fern's work block ends at 13:00.
    const { world } = farm(12, stacks("item.turnip_seeds", 20));
    assign(world);
    world.tick();
    const day = world.state.clock.tickOfDay;
    world.catchUp(5 * PER_HOUR);
    // The calendar stood still, and the next step waits for the real work block.
    expect(world.state.clock.tickOfDay).toBe(day);
    const planted = world.state.counters["planted"] ?? 0;
    expect(planted).toBeGreaterThan(0);
    // An hour of steps at most: the field has 9 cells, so all were sown, and no more.
    expect(planted).toBeLessThanOrEqual(9);
    // Past the block, the next step waits for the catch-up to be over.
    expect(jobAt(world)?.atTick).toBe(world.state.tick + 1);
  });

  test("174: banked time from before the work block starts it when the block begins", () => {
    // 7:00: the work block starts at 8:00, and banked time runs past it.
    const { world } = farm(7, stacks("item.turnip_seeds", 20));
    assign(world);
    world.catchUp(PER_HOUR / 2);
    expect(world.state.counters["planted"]).toBeUndefined();
    world.catchUp(2 * PER_HOUR);
    expect(world.state.counters["planted"] ?? 0).toBeGreaterThan(0);
  });
});

describe("machine and fish jobs (6.7)", () => {
  test("a machine job feeds the kiln from the chest and empties what it made into it", () => {
    const { world } = farm(9, [...stacks("item.clay", 4), ...stacks("item.twig", 4)]);
    const zone = world.state.zones["home"];
    const kiln = content.tileEntities.find((one) => one.id === "te.kiln");
    if (!zone || !kiln) throw new Error("no kiln");
    world.state = {
      ...world.state,
      zones: (() => {
        const tileEntities = new Map(zone.tileEntities);
        tileEntities.set(`5,2,${LAWN + 1}`, {
          def: kiln.id,
          x: 5,
          y: 2,
          z: LAWN + 1,
          state: {
            processor: { in: [null, null, null], out: [null], recipe: null, doneAtTick: null },
          },
        });
        return { ...world.state.zones, home: { ...zone, tileEntities } };
      })(),
    };
    expect(
      world.act("ada", {
        type: "jobAssign",
        villager: FERN,
        kind: "machine",
        site: { x: 5, y: 2, z: LAWN + 1 },
        chest: CHEST,
      }),
    ).toBeUndefined();
    world.ticksUntil(() => inChest(world, "item.brick") > 0, 6000);
  });

  test("a fish job brings plain fish from the sky into the chest", () => {
    const { world } = farm(9);
    const sky = { x: 21, y: 5, z: LAWN };
    expect(
      world.act("ada", {
        type: "jobAssign",
        villager: FERN,
        kind: "fish",
        site: sky,
        chest: CHEST,
      }),
    ).toBe("too_far");
    const zone = world.state.zones["home"];
    const chest = world.entity(CHEST.x, CHEST.y, CHEST.z);
    if (!zone || !chest) throw new Error("no chest");
    const tileEntities = new Map(zone.tileEntities);
    tileEntities.delete(`${CHEST.x},${CHEST.y},${CHEST.z}`);
    tileEntities.set(`19,5,${LAWN + 1}`, { ...chest, x: 19, y: 5 });
    const fern = world.state.villagers[FERN];
    if (!fern) throw new Error("no Fern");
    world.state = {
      ...world.state,
      zones: { ...world.state.zones, home: { ...zone, tileEntities } },
      villagers: { [FERN]: { ...fern, pos: { x: 19.5, y: 4.5, h: 18 } } },
    };
    const at = { x: 19, y: 5, z: LAWN + 1 };
    expect(
      world.act("ada", { type: "jobAssign", villager: FERN, kind: "fish", site: sky, chest: at }),
    ).toBeUndefined();
    const fishOf = () =>
      (world.entity(19, 5, LAWN + 1)?.state.container?.slots ?? []).filter(Boolean);
    world.ticksUntil(() => fishOf().length > 0, 8000);
    const [caught] = fishOf();
    expect(content.fish.some((one) => one.item === caught?.item)).toBe(true);
    expect(caught?.inst).toBeUndefined();
  });
});

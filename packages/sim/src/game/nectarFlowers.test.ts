import { balance, content } from "@azalea/content";
import { describe, expect, test } from "vitest";
import { HOME, World, defs, stacks, type WorldOptions } from "../testing/game";
import type { Box } from "../testing/zones";
import { makeZone } from "../testing/zones";
import type { ItemStack, LinkEnd, TileEntity } from "../world/tileEntities";
import type { ZoneState } from "./state";
import { Draft } from "./draft";
import { nectarHeld } from "./nectar";

/**
 * v0.7 stage B, functional flowers (docs/28-milestone-v0.7-spec.md, 5.3,
 * 6.3, D-250): acceptance 306 to 308, a mutation kept by a magic flower,
 * bloomsteel mending and the pollen brush. Farmland at layer 8 along y 0 to
 * 6, pieces and crops on layer 9.
 */

const Z = 9;
const SEC = 20;
const N = balance.nectar;
const FIELD: Box = { block: "block.farmland", from: [0, 0, 8], to: [16, 6, 8] };
const TURNIP = content.species.find((one) => one.id === "species.turnip");
const STAGES = TURNIP?.kind === "crop" ? TURNIP.stages : 4;
const STAGE_SEC = TURNIP?.kind === "crop" ? TURNIP.stageSec : 120;

function farm(pieces: [string, number, number][], options: WorldOptions = {}, boxes: Box[] = []) {
  const world = World.of(
    [FIELD, ...boxes],
    pieces.map(([def, x, y]) => ({ def, at: [x, y, Z] as const })),
    { hour: 12, ...options },
  );
  world.state = {
    ...world.state,
    blooms: 3,
    flags: { "bloom.1": true, "bloom.2": true, "bloom.3": true },
  };
  world.step({ type: "refresh" });
  return world;
}

function setState(world: World, x: number, y: number, change: Partial<TileEntity["state"]>): void {
  const entity = world.entity(x, y, Z);
  if (!entity) throw new Error(`nothing at ${x},${y}`);
  const tileEntities = new Map(world.zone.tileEntities);
  tileEntities.set(`${x},${y},${Z}`, { ...entity, state: { ...entity.state, ...change } });
  world.state = {
    ...world.state,
    zones: { ...world.state.zones, [HOME]: { ...world.zone, tileEntities } },
  };
  world.step({ type: "refresh" });
}

/** Fills a pool with Nectar, at rest. */
const fill = (world: World, x: number, y: number, stored = 10_000) =>
  setState(world, x, y, { store: { stored, rate: 0 } });

function put(world: World, entity: TileEntity): void {
  const tileEntities = new Map(world.zone.tileEntities);
  tileEntities.set(`${entity.x},${entity.y},${entity.z}`, entity);
  world.state = {
    ...world.state,
    zones: { ...world.state.zones, [HOME]: { ...world.zone, tileEntities } },
  };
}

const ripe = (world: World, x: number, y: number) =>
  put(world, {
    def: "te.crop_turnip",
    x,
    y,
    z: Z,
    state: { growable: { stage: STAGES, thirsty: false } },
  });

/** Runs the clock to the next 6:00 (the morning pass runs). */
function nextMorning(world: World): void {
  // A clear morning, so only the flower waters.
  world.state = {
    ...world.state,
    weather: { ...world.state.weather, forecast: [{ weather: "weather.clear", wind: "calm" }] },
  };
  const day = world.state.clock.day;
  const ticksPerDay = balance.time.hoursPerDay * balance.time.ticksPerHour;
  world.step({ type: "setClock", day, tickOfDay: ticksPerDay - 1 });
  world.tick(1);
}

function held(world: World, x: number, y: number): number {
  const draft = new Draft(world.state, world.ctx, world.state.tick);
  const zone = draft.zone(HOME);
  if (!zone) throw new Error("no home");
  return nectarHeld(draft, zone, { x, y, z: Z });
}

const slotsOf = (world: World, x: number, y: number) =>
  world.entity(x, y, Z)?.state.container?.slots ?? [];
const countIn = (world: World, x: number, y: number, item: string) =>
  slotsOf(world, x, y).reduce((sum, stack) => sum + (stack?.item === item ? stack.count : 0), 0);

describe("the Harvest Daisy (test 306)", () => {
  test("306: harvests the nearest ripe crop into its chest at the plain odds, 40 a crop", () => {
    const world = farm([
      ["te.stone_pool", 0, 2],
      ["te.harvest_daisy", 3, 2],
      ["te.wood_chest", 4, 2],
    ]);
    fill(world, 0, 2);
    ripe(world, 2, 2);
    ripe(world, 5, 4);
    world.step({ type: "refresh" });
    world.tick(SEC * N.flowerSec + 1);
    expect(world.entity(2, 2, Z)).toBeUndefined();
    expect(world.entity(5, 4, Z)?.state.growable?.stage).toBe(STAGES);
    expect(countIn(world, 4, 2, "item.turnip")).toBeGreaterThan(0);
    // Plain odds: no stars on what it takes.
    expect(slotsOf(world, 4, 2).every((stack) => !stack?.inst)).toBe(true);
    expect(held(world, 0, 2)).toBeCloseTo(10_000 - N.harvester.cost, 5);
    world.tick(SEC * N.flowerSec);
    expect(world.entity(5, 4, Z)).toBeUndefined();
    expect(world.state.counters["daisy_harvests"]).toBe(2);
  });

  test("306: with its chest full it stops, the crop staying ripe and the pool untouched", () => {
    const world = farm([
      ["te.stone_pool", 0, 2],
      ["te.harvest_daisy", 3, 2],
      ["te.wood_chest", 4, 2],
    ]);
    fill(world, 0, 2);
    const max = defs.item("item.cobblestone")?.maxStack ?? 99;
    const full: ItemStack[] = slotsOf(world, 4, 2).map(() => ({
      item: "item.cobblestone",
      count: max,
    }));
    setState(world, 4, 2, { container: { slots: full } });
    ripe(world, 2, 2);
    world.step({ type: "refresh" });
    world.tick(SEC * N.flowerSec * 3);
    expect(world.entity(2, 2, Z)?.state.growable?.stage).toBe(STAGES);
    expect(held(world, 0, 2)).toBeCloseTo(10_000, 5);
    expect(world.state.counters["daisy_harvests"]).toBeUndefined();
  });

  test("306: with no Nectar in its network it waits", () => {
    const world = farm([
      ["te.stone_pool", 0, 2],
      ["te.harvest_daisy", 3, 2],
      ["te.wood_chest", 4, 2],
    ]);
    ripe(world, 2, 2);
    world.step({ type: "refresh" });
    world.tick(SEC * N.flowerSec * 3);
    expect(world.entity(2, 2, Z)?.state.growable?.stage).toBe(STAGES);
  });
});

describe("the Watering Lotus and the Growth Hyacinth (test 307)", () => {
  const plant = (world: World, x: number, y: number) => {
    world.join("a", x + 0.5, y + 1.5, stacks("item.turnip_seeds", 4), 2 * Z);
    expect(world.act("a", { type: "place", slot: 0, x, y, z: Z })).toBeUndefined();
  };

  test("307: a Watering Lotus at work waters at each growth step; without Nectar a crop goes thirsty", () => {
    const world = farm([
      ["te.stone_pool", 0, 2],
      ["te.watering_lotus", 3, 2],
    ]);
    fill(world, 0, 2);
    expect(world.entity(3, 2, Z)?.state.nectar?.share).toBe(1);
    plant(world, 5, 3);
    world.tick(SEC * STAGE_SEC + 2);
    const crop = world.entity(5, 3, Z)?.state.growable;
    expect(crop?.stage).toBe(2);
    expect(crop?.thirsty).toBe(false);

    const dry = farm([
      ["te.stone_pool", 0, 2],
      ["te.watering_lotus", 3, 2],
    ]);
    expect(dry.entity(3, 2, Z)?.state.nectar?.share).toBe(0);
    plant(dry, 5, 3);
    dry.tick(SEC * STAGE_SEC + 2);
    expect(dry.entity(5, 3, Z)?.state.growable?.thirsty).toBe(true);
  });

  test("307: a Watering Lotus wets the farmland in its reach at 6:00, as a sprinkler", () => {
    const world = farm([
      ["te.stone_pool", 0, 2],
      ["te.watering_lotus", 3, 2],
    ]);
    fill(world, 0, 2);
    nextMorning(world);
    expect(world.block(5, 4, 8)).toBe("block.farmland_wet");
    expect(world.block(10, 4, 8)).toBe("block.farmland");
  });

  test("307: a Growth Hyacinth at work divides a stage scheduled near it by 1.25", () => {
    const world = farm(
      [
        ["te.stone_pool", 0, 2],
        ["te.growth_hyacinth", 3, 2],
      ],
      {},
      [{ block: "block.farmland_wet", from: [0, 0, 8], to: [16, 6, 8] }],
    );
    fill(world, 0, 2);
    plant(world, 5, 3);
    const quick = Math.ceil((SEC * STAGE_SEC) / N.hyacinth.growthMul) + 2;
    world.tick(quick);
    expect(world.entity(5, 3, Z)?.state.growable?.stage).toBe(2);

    // Out of its reach, the plain time.
    const far = farm(
      [
        ["te.stone_pool", 0, 2],
        ["te.growth_hyacinth", 3, 2],
      ],
      {},
      [{ block: "block.farmland_wet", from: [0, 0, 8], to: [16, 6, 8] }],
    );
    fill(far, 0, 2);
    plant(far, 10, 3);
    far.tick(quick);
    expect(far.entity(10, 3, Z)?.state.growable?.stage).toBe(1);
  });
});

describe("the flower-powered farm (test 330)", () => {
  test("330: a Harvest Daisy's harvests count only with no Torque or Spark piece within 16 tiles", () => {
    const run = (shaftX: number) => {
      const world = farm([
        ["te.stone_pool", 0, 2],
        ["te.harvest_daisy", 3, 2],
        ["te.wood_chest", 4, 2],
        ["te.copper_cable", shaftX, 2],
      ]);
      fill(world, 0, 2);
      ripe(world, 2, 2);
      world.step({ type: "refresh" });
      world.tick(SEC * N.flowerSec + 1);
      // The crop is taken either way: only the count waits for a farm with no machines.
      expect(world.entity(2, 2, Z)).toBeUndefined();
      return world.state.counters["daisy_harvests"];
    };
    expect(run(3 + N.harvester.farmTiles)).toBeUndefined();
    expect(run(4 + N.harvester.farmTiles)).toBe(1);
  });
});

describe("a flower farm by event times (test 308)", () => {
  test("308: banked time runs a Harvest Daisy by its events, and a frozen zone counts no gap", () => {
    const world = farm([
      ["te.dayblossom", 0, 4],
      ["te.stone_pool", 0, 2],
      ["te.harvest_daisy", 3, 2],
      ["te.wood_chest", 4, 2],
    ]);
    fill(world, 0, 2, 2_000);
    ripe(world, 2, 2);
    ripe(world, 2, 3);
    world.step({ type: "refresh" });
    // A minute of banked time: two harvests, and the Dayblossom's Nectar.
    world.catchUp(SEC * 60);
    expect(world.state.counters["daisy_harvests"]).toBe(2);
    const after = held(world, 0, 2);
    expect(after).toBeCloseTo(2_000 - 2 * N.harvester.cost + 60 * N.rate.dayblossom, 0);
  });

  test("308: a frozen zone's flowers wait out the gap, and go on when someone comes back", () => {
    const ISLAND = "zone.t_island";
    const world = farm([["te.gangplank", 12, 5]]);
    const tileEntities = new Map(
      makeZone(
        [FIELD],
        [
          { def: "te.gangplank", at: [1, 5, Z] },
          { def: "te.dayblossom", at: [0, 4, Z] },
          { def: "te.stone_pool", at: [0, 2, Z] },
          { def: "te.harvest_daisy", at: [3, 2, Z] },
          { def: "te.wood_chest", at: [4, 2, Z] },
        ],
      ).tileEntities,
    );
    const pool = tileEntities.get(`0,2,${Z}`);
    if (!pool) throw new Error("no pool");
    tileEntities.set(`0,2,${Z}`, {
      ...pool,
      state: { ...pool.state, store: { stored: 1_000, rate: 0 } },
    });
    tileEntities.set(`2,2,${Z}`, {
      def: "te.crop_turnip",
      x: 2,
      y: 2,
      z: Z,
      state: { growable: { stage: STAGES, thirsty: false } },
    });
    const zone: ZoneState = {
      template: "zone.home_start",
      ...makeZone([FIELD]),
      tileEntities,
      events: [],
      drops: [],
      nextDropId: 1,
      breaking: new Map(),
      pausedAt: 0,
    };
    world.state = { ...world.state, zones: { ...world.state.zones, [ISLAND]: zone } };
    const link = (zoneId: string, x: number, y: number, to: LinkEnd) => {
      const at = world.state.zones[zoneId];
      const key = `${x},${y},${Z}`;
      const plank = at?.tileEntities.get(key);
      if (!at || !plank) throw new Error("no plank");
      const next = new Map(at.tileEntities);
      next.set(key, { ...plank, state: { ...plank.state, link: { to } } });
      world.state = {
        ...world.state,
        zones: { ...world.state.zones, [zoneId]: { ...at, tileEntities: next } },
      };
    };
    link(HOME, 12, 5, { zoneId: ISLAND, x: 1.5, y: 6.5, h: 2 * Z });
    link(ISLAND, 1, 5, { zoneId: HOME, x: 12.5, y: 6.5, h: 2 * Z });
    const travel = (x: number, y: number) =>
      world.act("a", { type: "interact", verb: "travel", x, y, z: Z });
    const heldThere = () => {
      const draft = new Draft(world.state, world.ctx, world.state.tick);
      const there = draft.zone(ISLAND);
      if (!there) throw new Error("no island");
      return nectarHeld(draft, there, { x: 0, y: 2, z: Z });
    };
    world.join("a", 12.5, 6.5, [], 2 * Z);
    expect(travel(12, 5)).toBeUndefined();
    world.tick(10);
    const before = heldThere();
    expect(travel(1, 5)).toBeUndefined();
    world.tick(SEC * 600);
    // Frozen: nothing harvested and no Nectar made while away.
    expect(world.state.zones[ISLAND]?.tileEntities.get(`2,2,${Z}`)).toBeDefined();
    expect(travel(12, 5)).toBeUndefined();
    expect(heldThere()).toBeCloseTo(before, 0);
    world.tick(SEC * N.flowerSec + 1);
    expect(world.state.zones[ISLAND]?.tileEntities.get(`2,2,${Z}`)).toBeUndefined();
  });
});

describe("Lantern Lily, Magnet Marigold, Tiller Tulip (6.3)", () => {
  test("a Magnet Marigold pulls the drops in reach into its chest, 2 a drop", () => {
    const world = farm([
      ["te.stone_pool", 0, 2],
      ["te.magnet_marigold", 3, 2],
      ["te.wood_chest", 4, 2],
    ]);
    fill(world, 0, 2);
    const zone = world.zone;
    world.state = {
      ...world.state,
      zones: {
        ...world.state.zones,
        [HOME]: {
          ...zone,
          drops: [
            {
              id: 1,
              stack: { item: "item.dirt", count: 3 },
              x: 5.5,
              y: 3.5,
              h: 2 * Z,
              despawnAtTick: 1e9,
            },
            {
              id: 2,
              stack: { item: "item.dirt", count: 1 },
              x: 14.5,
              y: 3.5,
              h: 2 * Z,
              despawnAtTick: 1e9,
            },
          ],
        },
      },
    };
    world.tick(SEC * N.flowerSec + 1);
    expect(countIn(world, 4, 2, "item.dirt")).toBe(3);
    expect(world.zone.drops.map((drop) => drop.id)).toEqual([2]);
    expect(held(world, 0, 2)).toBeCloseTo(10_000 - N.magnet.cost, 5);
  });

  test("a Tiller Tulip keeps its farmland, and tills again what settled while it was dry", () => {
    const world = farm(
      [
        ["te.stone_pool", 0, 2],
        ["te.tiller_tulip", 3, 2],
      ],
      {},
      [{ block: "block.dirt", from: [4, 3, 8], to: [12, 3, 8] }],
    );
    world.join("a", 8.5, 4.5, stacks("item.wood_hoe"), 2 * Z);
    const till = (x: number) =>
      expect(world.act("a", { type: "interact", verb: "till", x, y: 3, z: 8 })).toBeUndefined();
    till(4);
    till(12);
    // With nothing in the pool, the farmland near it settles, and the tulip notes it.
    world.tick(SEC * 301);
    expect(world.block(4, 3, 8)).toBe("block.dirt");
    expect(world.entity(3, 2, Z)?.state.settled).toEqual([{ x: 4, y: 3, z: 8 }]);
    fill(world, 0, 2);
    world.tick(SEC * N.flowerSec * 2);
    expect(world.block(4, 3, 8)).toBe("block.farmland");
    expect(held(world, 0, 2)).toBeCloseTo(10_000 - N.tiller.cost, 5);
    // Now it can pay, farmland in its reach never settles; farther off it does.
    till(12);
    world.tick(SEC * 400);
    expect(world.block(4, 3, 8)).toBe("block.farmland");
    expect(world.block(12, 3, 8)).toBe("block.dirt");
  });
});

describe("mutations kept by magic flowers (5.3)", () => {
  const golden = (count: number): ItemStack => ({
    item: "item.sunflower",
    count,
    inst: { stars: 0, mutation: "mutation.golden" },
  });

  test("petals that all carry one mutation make a flower that keeps it; a golden Dayblossom makes half again", () => {
    const solar = content.items.find(
      (one) => one.tags.includes("flower_solar") && !one.tags.includes("magic_flower"),
    );
    const grove = content.items.find(
      (one) => one.tags.includes("flower_grove") && !one.tags.includes("magic_flower"),
    );
    if (!solar || !grove) throw new Error("no petals");
    const world = farm([["te.petal_apothecary", 3, 2]]);
    world.join("a", 3.5, 3.5, [
      { ...golden(2), item: solar.id },
      { ...golden(1), item: grove.id },
      ...stacks("item.turnip_seeds", 1),
    ]);
    expect(
      world.act("a", {
        type: "craft",
        recipeId: "recipe.dayblossom",
        count: 1,
        station: { x: 3, y: 2, z: Z },
      }),
    ).toBeUndefined();
    world.tick(SEC * 5);
    const made = world.player("a").inventory.find((stack) => stack?.item === "item.dayblossom");
    expect(made?.inst).toEqual({ stars: 0, mutation: "mutation.golden" });

    // Placed, it keeps it and makes 3 a second.
    const slot = world
      .player("a")
      .inventory.findIndex((stack) => stack?.item === "item.dayblossom");
    expect(world.act("a", { type: "place", slot, x: 6, y: 2, z: Z })).toBeUndefined();
    expect(world.entity(6, 2, Z)?.state.nectar?.gives).toBeCloseTo(
      N.rate.dayblossom * N.mutation.goldenMul,
      5,
    );
  });

  test("a moonlit Dayblossom works at half by night; a giant Lotus reaches twice as far", () => {
    const night = farm([["te.dayblossom", 2, 2]], { hour: 22 });
    setState(night, 2, 2, { kept: { stars: 0, mutation: "mutation.moonlit" } });
    expect(night.entity(2, 2, Z)?.state.nectar?.gives).toBeCloseTo(
      N.rate.dayblossom * N.mutation.moonlitMul,
      5,
    );
    const frozen = farm([["te.raindrinker", 2, 2]], { weather: "weather.windy" });
    setState(frozen, 2, 2, { kept: { stars: 0, mutation: "mutation.frozen" } });
    expect(frozen.entity(2, 2, Z)?.state.nectar?.gives).toBe(N.rate.raindrinker);

    const giant = farm([
      ["te.stone_pool", 0, 2],
      ["te.watering_lotus", 3, 2],
    ]);
    fill(giant, 0, 2);
    setState(giant, 3, 2, { kept: { stars: 0, mutation: "mutation.giant" } });
    nextMorning(giant);
    expect(giant.block(9, 4, 8)).toBe("block.farmland_wet");
  });
});

describe("bloomsteel mending and the pollen brush (5.1, 5.3)", () => {
  test("a worn bloomsteel tool mends 1 a second from a pool within 12, at 5 Nectar", () => {
    const world = farm([["te.stone_pool", 0, 2]]);
    fill(world, 0, 2, 100);
    const tool = content.items.find(
      (one) => "tool" in one && one.id.includes("bloomsteel") && one.id.includes("axe"),
    );
    if (!tool) throw new Error("no bloomsteel axe");
    const [fresh] = stacks(tool.id);
    if (!fresh?.inst || !("tool" in fresh.inst)) throw new Error("not a tool");
    const worn: ItemStack = {
      ...fresh,
      inst: { tool: { ...fresh.inst.tool, durability: fresh.inst.tool.durability - 10 } },
    };
    world.join("a", 3.5, 3.5, [worn]);
    world.tick(SEC * 4);
    const now = world.player("a").inventory[0]?.inst;
    expect(now && "tool" in now ? now.tool.durability : 0).toBe(
      fresh.inst.tool.durability - 10 + 4 * N.mend.perSec,
    );
    expect(held(world, 0, 2)).toBeCloseTo(100 - 4 * N.mend.cost, 5);
    // Far from any pool, nothing.
    world.patch("a", { body: { ...world.player("a").body, x: 15.5 } });
    world.tick(SEC * 2);
    const later = world.player("a").inventory[0]?.inst;
    expect(later && "tool" in later ? later.tool.durability : 0).toBe(
      fresh.inst.tool.durability - 6,
    );
  });

  test("a flower brushed with the pollen brush rolls its mutation with 10 more points", () => {
    const world = farm([], {}, [{ block: "block.grass", from: [0, 0, 8], to: [6, 6, 8] }]);
    world.join("a", 3.5, 3.5, [...stacks("item.pollen_brush"), ...stacks("item.daisy_seeds")]);
    expect(world.act("a", { type: "place", slot: 1, x: 3, y: 2, z: Z })).toBeUndefined();
    expect(world.act("a", { type: "interact", verb: "brush", x: 3, y: 2, z: Z })).toBeUndefined();
    expect(world.entity(3, 2, Z)?.state.growable?.brushed).toBe(true);
    expect(world.act("a", { type: "interact", verb: "brush", x: 3, y: 2, z: Z })).toBe(
      "already_claimed",
    );
    world.act("a", { type: "selectSlot", slot: 1 });
    expect(world.act("a", { type: "interact", verb: "brush", x: 3, y: 2, z: Z })).toBe("missing");
    // Its bloom keeps the mark, and picking it clears it.
    world.ticksUntil(() => world.entity(3, 2, Z)?.state.growable?.stage === 2);
    expect(world.entity(3, 2, Z)?.state.growable?.brushed).toBe(true);
    expect(world.act("a", { type: "interact", verb: "harvest", x: 3, y: 2, z: Z })).toBeUndefined();
    expect(world.entity(3, 2, Z)?.state.growable?.brushed).toBeUndefined();
  });
});

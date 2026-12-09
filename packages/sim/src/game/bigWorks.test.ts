import { balance } from "@azalea/content";
import { describe, expect, test } from "vitest";
import { HOME, World, stacks, type WorldOptions } from "../testing/game";
import type { Box } from "../testing/zones";
import type { TileEntity } from "../world/tileEntities";

/**
 * v0.6 stage F, big works (docs/27-milestone-v0.6-spec.md, 5.6, D-223):
 * acceptance 289 and 290. Both stand on a field of grass at layer 8, with
 * their controller at 10, 10, 9 in the pattern's first turn.
 */

const Z = 9;
const FIELD: Box = { block: "block.grass", from: [0, 0, 8], to: [20, 20, 8] };
const C = { x: 10, y: 10, z: Z };
const T = balance.turbine;
const CYCLE = T.cycleSec * 20;
const WATER = Math.round((T.waterPerMin * T.cycleSec) / 60);

type Piece = { def: string; at: readonly [number, number, number] };

function setState(
  world: World,
  x: number,
  y: number,
  z: number,
  change: Partial<TileEntity["state"]>,
) {
  const entity = world.entity(x, y, z);
  if (!entity) throw new Error(`nothing at ${x},${y},${z}`);
  const tileEntities = new Map(world.zone.tileEntities);
  tileEntities.set(`${x},${y},${z}`, { ...entity, state: { ...entity.state, ...change } });
  world.state = {
    ...world.state,
    zones: { ...world.state.zones, [HOME]: { ...world.zone, tileEntities } },
  };
}

const store = (world: World) => world.entity(C.x + 1, C.y, Z)?.state.store;

/** A world after the third Blooming, a player standing at `at` with what is given. */
function build(
  boxes: Box[],
  pieces: Piece[],
  at: readonly [number, number],
  items: ReturnType<typeof stacks>,
  options: WorldOptions = {},
): World {
  const world = World.of([FIELD, ...boxes], pieces, { hour: 12, ...options });
  world.state = {
    ...world.state,
    blooms: 3,
    flags: { "bloom.1": true, "bloom.2": true, "bloom.3": true },
  };
  return world.join("a", at[0] + 0.5, at[1] + 0.5, items);
}

// The Steam Turbine: shaft north of the controller, then the boiler at y 3 to 5.
const LEFT_OUT = { x: 11, y: 5, z: Z };
const FIREBOX = { x: 11, y: 4, z: Z };
const INLET = { x: 9, y: 4, z: Z };

function turbine(): World {
  const boxes: Box[] = [];
  for (const x of [9, 10, 11]) {
    for (const y of [3, 4, 5]) {
      for (const z of [Z, Z + 1]) {
        const cell = { x, y, z };
        const same = (o: { x: number; y: number; z: number }) =>
          o.x === cell.x && o.y === cell.y && o.z === cell.z;
        if (same(FIREBOX) || same(INLET) || same(LEFT_OUT)) continue;
        boxes.push({ block: "block.steel_plating", from: [x, y, z] });
      }
    }
  }
  const world = build(
    boxes,
    [
      { def: "te.steam_turbine", at: [C.x, C.y, Z] },
      ...[9, 8, 7, 6].map((y) => ({ def: "te.turbine_shaft", at: [10, y, Z] as const })),
      { def: "te.turbine_firebox", at: [FIREBOX.x, FIREBOX.y, Z] },
      { def: "te.boiler_inlet", at: [INLET.x, INLET.y, Z] },
      // Something that wants Spark beside the controller.
      { def: "te.copper_capacitor", at: [C.x + 1, C.y, Z] },
    ],
    [12, 6],
    stacks("item.steel_plating", 2),
  );
  return world;
}

const fill = (world: World, water: number, fuel: number, magma = 0) => {
  setState(world, INLET.x, INLET.y, Z, {
    tank: { fluid: water > 0 ? "fluid.water" : null, mb: water },
  });
  setState(world, FIREBOX.x, FIREBOX.y, Z, {
    container: { slots: [fuel > 0 ? { item: "item.charcoal", count: fuel } : null] },
    tank: { fluid: magma > 0 ? "fluid.magma" : null, mb: magma },
  });
};

describe("the Steam Turbine (test 289)", () => {
  test("289: forms from its pattern, steams while it has water and heat, and unforming drops nothing", () => {
    const world = turbine();
    fill(world, 4000, 2);
    expect(world.entity(C.x, C.y, Z)?.state.formed).toBeUndefined();
    expect(world.act("a", { type: "place", slot: 0, ...LEFT_OUT })).toBeUndefined();
    expect(world.entity(C.x, C.y, Z)?.state.formed).toEqual({ rotation: 0 });
    expect(world.state.counters["formed:pattern.steam_turbine"]).toBe(1);
    expect(world.events).toContainEqual(expect.objectContaining({ type: "formed", formed: true }));
    // A cycle's water and one charcoal lit: 256 SP into the capacitor.
    expect(world.entity(INLET.x, INLET.y, Z)?.state.tank?.mb).toBe(4000 - WATER);
    expect(world.entity(FIREBOX.x, FIREBOX.y, Z)?.state.container?.slots[0]?.count).toBe(1);
    expect(store(world)?.rate).toBe(T.sp);
    // The next cycle takes more water; the charcoal still burns, so no new one is lit.
    world.tick(CYCLE);
    expect(world.entity(INLET.x, INLET.y, Z)?.state.tank?.mb).toBe(4000 - 2 * WATER);
    expect(world.entity(FIREBOX.x, FIREBOX.y, Z)?.state.container?.slots[0]?.count).toBe(1);
    expect(store(world)?.rate).toBe(T.sp);

    // Taking a plating away stops it, and nothing else moves or spills.
    const before = world.state.zones[HOME]?.drops ?? [];
    world.act("a", { type: "breakStart", ...LEFT_OUT });
    world.ticksUntil(() => world.block(LEFT_OUT.x, LEFT_OUT.y, LEFT_OUT.z) === undefined, 400);
    expect(world.entity(C.x, C.y, Z)?.state.formed).toBeUndefined();
    expect(store(world)?.rate ?? 0).toBe(0);
    expect((world.state.zones[HOME]?.drops ?? []).length).toBeLessThanOrEqual(before.length + 1);
    expect(world.entity(FIREBOX.x, FIREBOX.y, Z)?.state.container?.slots[0]?.count).toBe(1);
    expect(world.entity(INLET.x, INLET.y, Z)).toBeDefined();
  });

  test("with no water it does not steam, and magma heats it with no fuel", () => {
    const dry = turbine();
    fill(dry, 0, 2);
    dry.act("a", { type: "place", slot: 0, ...LEFT_OUT });
    expect(dry.entity(C.x, C.y, Z)?.state.formed).toEqual({ rotation: 0 });
    expect(store(dry)?.rate ?? 0).toBe(0);
    // Nothing burns for nothing.
    expect(dry.entity(FIREBOX.x, FIREBOX.y, Z)?.state.container?.slots[0]?.count).toBe(2);

    const molten = turbine();
    fill(molten, 4000, 0, 100);
    molten.act("a", { type: "place", slot: 0, ...LEFT_OUT });
    expect(store(molten)?.rate).toBe(T.sp);
    expect(molten.entity(FIREBOX.x, FIREBOX.y, Z)?.state.tank?.mb).toBe(100 - T.magmaPerCycle);
  });
});

// The Storm Engine: x 8 to 12, y 6 to 10, layers 9 to 12, a rod on layer 13.
const COIL = { x: 9, y: 10, z: Z + 1 };

function stormEngine(heart: boolean, options: WorldOptions = {}): World {
  const boxes: Box[] = [];
  const pieces: Piece[] = [
    { def: "te.storm_engine", at: [C.x, C.y, Z] },
    { def: "te.storm_rod", at: [10, 8, Z + 4] },
    { def: "te.copper_capacitor", at: [C.x + 1, C.y + 1, Z] },
    // Joined to the controller by a cable.
    { def: "te.skysilver_cable", at: [C.x, C.y + 1, Z] },
  ];
  for (let dz = 0; dz <= 3; dz++) {
    for (let x = 8; x <= 12; x++) {
      for (let y = 6; y <= 10; y++) {
        const z = Z + dz;
        if (x === C.x && y === C.y && z === Z) continue;
        if (x === COIL.x && y === COIL.y && z === COIL.z) continue;
        const edgeX = x === 8 || x === 12;
        const edgeY = y === 6 || y === 10;
        if (dz === 0 || dz === 3 || (edgeX && edgeY)) {
          boxes.push({ block: "block.skysilver_frame", from: [x, y, z] });
        } else if (edgeX || edgeY) {
          boxes.push({ block: "block.stormglass_coil", from: [x, y, z] });
        } else if (heart && x === 10 && y === 8 && dz === 1) {
          boxes.push({ block: "block.storm_heart", from: [x, y, z] });
        }
      }
    }
  }
  return build(boxes, pieces, [9, 12], stacks("item.stormglass_coil", 1), options);
}

const stormStore = (world: World) => world.entity(C.x + 1, C.y + 1, Z)?.state.store;

describe("the Storm Engine (test 290)", () => {
  test("290: needs the Storm Heart, forms, and doubles in rain and in the Storm Belt", () => {
    const hollow = stormEngine(false);
    expect(hollow.act("a", { type: "place", slot: 0, ...COIL })).toBeUndefined();
    expect(hollow.entity(C.x, C.y, Z)?.state.formed).toBeUndefined();

    const world = stormEngine(true);
    expect(world.act("a", { type: "place", slot: 0, ...COIL })).toBeUndefined();
    expect(world.entity(C.x, C.y, Z)?.state.formed).toEqual({ rotation: 0 });
    expect(world.state.counters["formed:pattern.storm_engine"]).toBe(1);
    expect(stormStore(world)?.rate).toBe(balance.stormEngine.sp);

    const rainy = stormEngine(true, { weather: "weather.rain" });
    rainy.act("a", { type: "place", slot: 0, ...COIL });
    expect(stormStore(rainy)?.rate).toBe(balance.stormEngine.sp * 2);

    const belt = stormEngine(true);
    belt.state = { ...belt.state, sky: { ...belt.state.sky, region: "region.storm_belt" } };
    belt.act("a", { type: "place", slot: 0, ...COIL });
    expect(stormStore(belt)?.rate).toBe(balance.stormEngine.sp * 2);
  });
});

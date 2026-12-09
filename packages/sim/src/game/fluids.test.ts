import { balance, content, type TileEntityDef } from "@azalea/content";
import { describe, expect, test } from "vitest";
import { HOME, World, defs } from "../testing/game";
import type { Box } from "../testing/zones";
import { createTileEntity, type ItemStack, type TileEntity } from "../world/tileEntities";
import type { GameContent } from "./lookups";

/**
 * v0.6 stage C, pipes, tanks and pumps (docs/27-milestone-v0.6-spec.md, 5.4,
 * 6.4): acceptance 275.
 */

const Z = 9;
const STRIP: Box = { block: "block.grass", from: [0, 0, 8], to: [20, 6, 8] };
const WATER: Box = { block: "block.water", from: [0, 1, Z], to: [0, 1, Z] };
const one = (item: string, count = 1): ItemStack => ({ item, count });
const crusher = defs.tileEntityDef("te.crusher") as TileEntityDef;
const TANK = balance.logistics.tankMb;

const TEST_CONTENT: GameContent = {
  ...content,
  tileEntities: [
    ...content.tileEntities,
    {
      ...crusher,
      id: "te.t_spark20",
      components: [{ kind: "networkNode", network: "network.spark", role: "producer", rate: 20 }],
      tags: [],
    },
  ],
};

function world(pieces: [string, number, number, number?][]): World {
  const made = World.of(
    [STRIP, WATER],
    pieces
      .filter(([def]) => defs.tileEntityDef(def))
      .map(([def, x, y, z]) => ({ def, at: [x, y, z ?? Z] as const })),
    { hour: 12, content: TEST_CONTENT },
  );
  const tileEntities = new Map(made.zone.tileEntities);
  for (const [id, x, y, z] of pieces) {
    if (defs.tileEntityDef(id)) continue;
    const def = TEST_CONTENT.tileEntities.find((d) => d.id === id);
    if (def) tileEntities.set(`${x},${y},${z ?? Z}`, createTileEntity(def, x, y, z ?? Z));
  }
  made.state = {
    ...made.state,
    zones: { ...made.state.zones, [HOME]: { ...made.zone, tileEntities } },
    blooms: 3,
    flags: { "bloom.1": true, "bloom.2": true, "bloom.3": true },
  };
  made.step({ type: "refresh" });
  return made;
}

function setState(at: World, x: number, y: number, change: Partial<TileEntity["state"]>, z = Z) {
  const entity = at.entity(x, y, z);
  if (!entity) throw new Error(`nothing at ${x},${y}`);
  const tileEntities = new Map(at.zone.tileEntities);
  tileEntities.set(`${x},${y},${z}`, { ...entity, state: { ...entity.state, ...change } });
  at.state = { ...at.state, zones: { ...at.state.zones, [HOME]: { ...at.zone, tileEntities } } };
}

const mb = (at: World, x: number, y: number, z = Z) => at.entity(x, y, z)?.state.tank?.mb ?? 0;
const fluid = (at: World, x: number, y: number, z = Z) => at.entity(x, y, z)?.state.tank?.fluid;

/** A player beside (x, y) holding these, who places the first at a cell. */
function placeWith(at: World, item: string, x: number, y: number, z = Z) {
  at.join("a", x + 0.5, y + 1.5, [one(item, 4)]);
  return at.act("a", { type: "place", slot: 0, x, y, z });
}

describe("pumps (test 275)", () => {
  test("a pump beside water fills a tank on Spark, and the water block stays", () => {
    // Water at (0,1), the pump at (1,1) with Spark from (1,0), pipes to a tank at (4,1).
    const at = world([
      ["te.pump", 1, 1],
      ["te.t_spark20", 1, 0],
      ["te.fluid_pipe", 2, 1],
      ["te.fluid_pipe", 3, 1],
      ["te.fluid_tank", 4, 1],
    ]);
    at.tick(20 * 4 + 2);
    expect(mb(at, 4, 1)).toBe(4 * balance.logistics.pumpMbPerSec);
    expect(fluid(at, 4, 1)).toBe("fluid.water");
    expect(at.block(0, 1, Z)).toBe("block.water");
    expect(at.entity(1, 1, Z)?.state.pumping).toBe(true);
  });

  test("a pump with no Spark puts nothing in, and one with a full tank stops", () => {
    const dark = world([
      ["te.pump", 1, 1],
      ["te.fluid_pipe", 2, 1],
      ["te.fluid_tank", 3, 1],
    ]);
    dark.tick(20 * 3);
    expect(mb(dark, 3, 1)).toBe(0);

    const full = world([
      ["te.pump", 1, 1],
      ["te.t_spark20", 1, 0],
      ["te.fluid_pipe", 2, 1],
      ["te.fluid_tank", 3, 1],
    ]);
    setState(full, 3, 1, { tank: { fluid: "fluid.water", mb: TANK - 100 } });
    full.step({ type: "refresh" });
    full.tick(20 * 3);
    expect(mb(full, 3, 1)).toBe(TANK);
    expect(full.entity(1, 1, Z)?.state.pumping).toBe(false);
  });

  test("a pump cannot stand away from water", () => {
    const at = world([]);
    expect(placeWith(at, "item.pump", 5, 3)).toBe("no_water");
  });

  test("a pump beside a machine fills its tank with no pipe, and its Spark reaches it (D-229)", () => {
    // Water at (0,1), the pump at (1,1) with Spark from (1,0), a washer beside the pump.
    const at = world([
      ["te.pump", 1, 1],
      ["te.t_spark20", 1, 0],
      ["te.washer", 2, 1],
    ]);
    at.tick(20 * 3 + 2);
    expect(fluid(at, 2, 1)).toBe("fluid.water");
    expect(mb(at, 2, 1)).toBeGreaterThan(0);
    expect(at.entity(2, 1, Z)?.state.spark).toBeDefined();
  });

  test("a pump on the ground draws from a pond lying in it (D-229)", () => {
    const pond: Box = { block: "block.water", from: [3, 5, 8], to: [3, 5, 8] };
    const at = World.of([STRIP, pond], [], { hour: 12, content: TEST_CONTENT });
    at.state = {
      ...at.state,
      blooms: 3,
      flags: { "bloom.1": true, "bloom.2": true, "bloom.3": true },
    };
    at.join("a", 5.5, 4.5, [one("item.pump", 2)]);
    expect(at.act("a", { type: "place", slot: 0, x: 6, y: 5, z: Z })).toBe("no_water");
    expect(at.act("a", { type: "place", slot: 0, x: 4, y: 5, z: Z })).toBeUndefined();
  });

  test("pumps keep working through banked time", () => {
    const at = world([
      ["te.pump", 1, 1],
      ["te.t_spark20", 1, 0],
      ["te.fluid_pipe", 2, 1],
      ["te.fluid_tank", 3, 1],
    ]);
    at.catchUp(20 * 10);
    expect(mb(at, 3, 1)).toBeGreaterThanOrEqual(9 * balance.logistics.pumpMbPerSec);
  });
});

describe("pipes and tanks (test 275)", () => {
  test("tanks joined by a pipe stand level", () => {
    const at = world([
      ["te.fluid_tank", 2, 3],
      ["te.fluid_pipe", 3, 3],
      ["te.fluid_tank", 5, 3],
    ]);
    setState(at, 2, 3, { tank: { fluid: "fluid.water", mb: 8000 } });
    expect(placeWith(at, "item.fluid_pipe", 4, 3)).toBeUndefined();
    expect(mb(at, 2, 3)).toBe(4000);
    expect(mb(at, 5, 3)).toBe(4000);
  });

  test("a pipe that would join water and brine is refused", () => {
    const at = world([
      ["te.fluid_tank", 2, 3],
      ["te.fluid_pipe", 3, 3],
      ["te.fluid_tank", 5, 3],
    ]);
    setState(at, 2, 3, { tank: { fluid: "fluid.water", mb: 8000 } });
    setState(at, 5, 3, { tank: { fluid: "fluid.brine", mb: 2000 } });
    expect(placeWith(at, "item.fluid_pipe", 4, 3)).toBe("wrong_fluid");
    expect(mb(at, 2, 3)).toBe(8000);
    expect(mb(at, 5, 3)).toBe(2000);
  });

  test("a shut valve splits a line, and opening it between two fluids is refused", () => {
    const at = world([
      ["te.fluid_tank", 2, 3],
      ["te.fluid_pipe", 3, 3],
      ["te.valve", 4, 3],
      ["te.fluid_pipe", 5, 3],
      ["te.fluid_tank", 6, 3],
    ]);
    at.join("a", 4.5, 4.5);
    expect(at.act("a", { type: "interact", verb: "toggle", x: 4, y: 3, z: Z })).toBeUndefined();
    expect(at.entity(4, 3, Z)?.state.valveShut).toBe(true);
    setState(at, 2, 3, { tank: { fluid: "fluid.water", mb: 6000 } });
    setState(at, 6, 3, { tank: { fluid: "fluid.brine", mb: 1000 } });
    expect(at.act("a", { type: "interact", verb: "toggle", x: 4, y: 3, z: Z })).toBe("wrong_fluid");
    // Same fluid on both sides: it opens and they level.
    setState(at, 6, 3, { tank: { fluid: "fluid.water", mb: 2000 } });
    expect(at.act("a", { type: "interact", verb: "toggle", x: 4, y: 3, z: Z })).toBeUndefined();
    expect(mb(at, 2, 3)).toBe(4000);
    expect(mb(at, 6, 3)).toBe(4000);
  });

  test("tanks stacked on each other join", () => {
    const at = world([
      ["te.fluid_tank", 2, 3],
      ["te.fluid_tank", 2, 3, Z + 1],
    ]);
    setState(at, 2, 3, { tank: { fluid: "fluid.water", mb: 10_000 } });
    expect(placeWith(at, "item.fluid_tank", 2, 3, Z + 2)).toBeUndefined();
    expect([mb(at, 2, 3), mb(at, 2, 3, Z + 1), mb(at, 2, 3, Z + 2)].reduce((a, b) => a + b)).toBe(
      10_000,
    );
    expect(mb(at, 2, 3, Z + 2)).toBeGreaterThan(3000);
  });

  test("a washer on a tank's pipe fills first and is filled again as it works", () => {
    const at = world([
      ["te.fluid_tank", 2, 3],
      ["te.fluid_pipe", 3, 3],
      ["te.washer", 5, 3],
    ]);
    setState(at, 2, 3, { tank: { fluid: "fluid.water", mb: 10_000 } });
    expect(placeWith(at, "item.fluid_pipe", 4, 3)).toBeUndefined();
    const washerTank = defs.tileEntityDef("te.washer")?.components.find((c) => c.kind === "tank");
    const room = washerTank && "capacityMb" in washerTank ? washerTank.capacityMb : 0;
    expect(mb(at, 5, 3)).toBe(Math.min(room, 10_000));
    expect(mb(at, 2, 3) + mb(at, 5, 3)).toBe(10_000);
  });
});

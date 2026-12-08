import { balance, type Facing } from "@azalea/content";
import { describe, expect, test } from "vitest";
import { HOME, LAWN, World } from "../testing/game";
import type { TileEntity } from "../world/tileEntities";
import type { Box } from "../testing/zones";
import { GREAT_WINDMILL } from "./torque";

/**
 * v0.5 stage B, contraptions (docs/26-milestone-v0.5-spec.md, 5.3 and 6.3,
 * D-158): acceptance 220 to 222. Pieces stand on the lawn at layer 9.
 */

const Z = 9;
const PLANKS = "block.heartwood_planks";
const GLUE = { item: "item.glue", count: 1 };
const CELL_TICKS = balance.contraptions.cellSec * 20;
const LAYER_TICKS = balance.contraptions.layerSec * 20;
const at = (x: number, y: number, z = Z) => ({ x, y, z });
const plank = (x: number, y: number, z = Z): Box => ({
  block: PLANKS,
  from: [x, y, z],
  to: [x, y, z],
});
const glue = (x: number, y: number, z = Z) =>
  ({ type: "interact", verb: "glue", ...at(x, y, z) }) as const;
const pull = (x: number, y: number, z = Z) =>
  ({ type: "interact", verb: "pull", ...at(x, y, z) }) as const;
const work = (x: number, y: number, z = Z) =>
  ({ type: "interact", verb: "work", ...at(x, y, z) }) as const;

/** Changes what a tile entity holds directly, to set up what would take long to make. */
function setState(
  world: World,
  cell: { x: number; y: number; z: number },
  change: Partial<TileEntity["state"]>,
) {
  const key = `${cell.x},${cell.y},${cell.z}`;
  const entity = world.zone.tileEntities.get(key);
  if (!entity) throw new Error(`nothing at ${key}`);
  const tileEntities = new Map(world.zone.tileEntities);
  tileEntities.set(key, { ...entity, state: { ...entity.state, ...change } });
  world.state = {
    ...world.state,
    zones: { ...world.state.zones, [HOME]: { ...world.zone, tileEntities } },
  };
}

/** The lawn with some pieces and blocks, after the second Blooming. */
function works(pieces: [string, number, number, number?][], boxes: Box[] = []): World {
  const world = World.of(
    [LAWN, ...boxes],
    pieces.map(([def, x, y, z]) => ({ def, at: [x, y, z ?? Z] as const })),
    { hour: 8 },
  );
  world.state = { ...world.state, blooms: 2, flags: { "bloom.1": true, "bloom.2": true } };
  return world;
}

/** A piston facing east at (1,2) with a crank north of it and a handle south of it. */
function pistonWorld(boxes: Box[] = [plank(2, 2)], facing: Facing = "e"): World {
  const world = works(
    [
      ["te.hand_crank", 1, 1],
      ["te.piston", 1, 2],
      ["te.handle", 1, 3],
    ],
    boxes,
  ).join("a", 3.5, 0.5, [GLUE]);
  setState(world, at(1, 2), { facing });
  return world;
}

const contraption = (world: World, cell: { x: number; y: number; z: number }) =>
  world.zone.tileEntities.get(`${cell.x},${cell.y},${cell.z}`)?.state.contraption;

describe("Contraptions (6.3)", () => {
  test("220: a piston moves its glued cells and back; a move into anything is refused and nothing moves; a player on top rides", () => {
    const world = pistonWorld();
    expect(world.act("a", glue(2, 2))).toBeUndefined();
    expect(contraption(world, at(1, 2))?.glued).toEqual([at(2, 2)]);
    // No Torque yet: nothing moves.
    expect(world.act("a", pull(1, 3))).toBe("no_torque");
    expect(world.block(2, 2, Z)).toBe(PLANKS);

    // A friend stands on the glued planks.
    world.join("b", 2.5, 2.5, [], 20);
    expect(world.act("a", work(1, 1))).toBeUndefined();
    expect(world.act("a", pull(1, 3))).toBeUndefined();
    // Lifted while it moves, and the base draws Torque.
    expect(world.block(2, 2, Z)).toBeUndefined();
    expect(contraption(world, at(1, 2))?.moving).toBeDefined();
    expect(world.act("a", pull(1, 3))).toBe("busy");
    world.tick(CELL_TICKS / 2);
    expect(world.player("b").body.x).toBeCloseTo(3, 1);
    world.tick(CELL_TICKS / 2);
    expect(world.block(3, 2, Z)).toBe(PLANKS);
    expect(world.block(2, 2, Z)).toBeUndefined();
    expect(contraption(world, at(1, 2))).toEqual({ glued: [at(3, 2)], out: 1 });
    expect(world.player("b").body).toMatchObject({ x: 3.5, y: 2.5, h: 20 });
    expect(world.player("b").riding).toBeUndefined();
    expect(world.state.counters["contraption_moves:te.piston"]).toBe(1);

    // The next pull brings it back.
    expect(world.act("a", pull(1, 3))).toBeUndefined();
    world.tick(CELL_TICKS);
    expect(world.block(2, 2, Z)).toBe(PLANKS);
    expect(world.block(3, 2, Z)).toBeUndefined();
    expect(world.player("b").body.x).toBeCloseTo(2.5, 5);

    // Something in the way: refused, and nothing moves or breaks.
    const walled = pistonWorld([plank(2, 2), plank(3, 2)]);
    walled.act("a", glue(2, 2));
    walled.act("a", work(1, 1));
    expect(walled.act("a", pull(1, 3))).toBe("blocked");
    expect(walled.block(2, 2, Z)).toBe(PLANKS);
    expect(walled.block(3, 2, Z)).toBe(PLANKS);
    expect(contraption(walled, at(1, 2))?.moving).toBeUndefined();
  });

  test("220: a player standing where it goes holds the move up to 3 s, then it is refused", () => {
    const world = pistonWorld().join("c", 3.5, 2.5);
    world.act("a", glue(2, 2));
    world.act("a", work(1, 1));
    expect(world.act("a", pull(1, 3))).toBeUndefined();
    expect(contraption(world, at(1, 2))?.waiting).toBeDefined();
    world.tick(balance.contraptions.waitSec * 20 + 10);
    expect(world.events).toContainEqual({ type: "refused", profileId: "a", reason: "blocked" });
    expect(world.block(2, 2, Z)).toBe(PLANKS);
    expect(contraption(world, at(1, 2))).toEqual({ glued: [at(2, 2)], out: 0 });

    // Stepping aside in time lets it go.
    world.act("a", work(1, 1));
    expect(world.act("a", pull(1, 3))).toBeUndefined();
    world.patch("c", { body: { ...world.player("c").body, x: 5.5, y: 3.5 } });
    world.tick(CELL_TICKS + 10);
    expect(world.block(3, 2, Z)).toBe(PLANKS);
  });

  test("221: a contraption over the cell limit is refused with too_many_cells; nothing is ever broken by a move", () => {
    const max = balance.contraptions.maxCells;
    const far = Array.from({ length: max }, (_, i) => at(100 + i, 0));
    const world = pistonWorld();
    setState(world, at(1, 2), { contraption: { glued: far, out: 0 } });
    expect(world.act("a", glue(2, 2))).toBe("too_many_cells");
    setState(world, at(1, 2), { contraption: { glued: [...far, at(2, 2)], out: 0 } });
    world.act("a", work(1, 1));
    expect(world.act("a", pull(1, 3))).toBe("too_many_cells");

    // A chest goes along whole, with what it holds.
    const moved = works([
      ["te.hand_crank", 1, 1],
      ["te.piston", 1, 2],
      ["te.handle", 1, 3],
      ["te.wood_chest", 2, 2],
    ]).join("a", 3.5, 0.5, [GLUE]);
    setState(moved, at(1, 2), { facing: "e" });
    const slots = moved.entity(2, 2, Z)?.state.container?.slots ?? [];
    setState(moved, at(2, 2), {
      container: {
        slots: slots.map((slot, i) => (i === 0 ? { item: "item.dirt", count: 7 } : slot)),
      },
    });
    expect(moved.act("a", glue(2, 2))).toBeUndefined();
    moved.act("a", work(1, 1));
    expect(moved.act("a", pull(1, 3))).toBeUndefined();
    moved.tick(CELL_TICKS);
    expect(moved.entity(2, 2, Z)).toBeUndefined();
    expect(moved.entity(3, 2, Z)?.state.container?.slots[0]).toEqual({
      item: "item.dirt",
      count: 7,
    });
    expect(moved.onGround("item.wood_chest")).toBe(0);

    // Glue changes only at rest, holds only what touches the base or other
    // glue, and never the base itself.
    expect(moved.act("a", glue(3, 2))).toBe("busy");
    expect(moved.act("a", glue(1, 2))).toBe("wrong_target");
    const fresh = pistonWorld();
    expect(fresh.act("a", glue(5, 0, 8))).toBe("not_adjacent");
  });

  test("222: a pulley lift carries a player up 6 layers and down", () => {
    const world = works(
      [
        ["te.pulley", 2, 2, 16],
        ["te.flywheel", 1, 2, 16],
        ["te.handle", 3, 3],
      ],
      [plank(2, 2)],
    ).join("a", 3.5, 2.5, [GLUE]);
    setState(world, at(1, 2, 16), {
      store: { stored: balance.torque.flywheel, rate: 0 },
    });
    world.join("b", 2.5, 2.5, [], 20);
    expect(world.act("a", glue(2, 2))).toBeUndefined();
    expect(world.act("a", pull(3, 3))).toBeUndefined();
    world.tick(3 * LAYER_TICKS);
    expect(world.player("b").body.h).toBeCloseTo(26, 1);
    // A rider's own steps do not move them off the lift.
    world.walk("b", 1, 0, 3);
    expect(world.player("b").body.x).toBeCloseTo(2.5, 5);
    world.tick(3 * LAYER_TICKS);
    expect(world.block(2, 2, 15)).toBe(PLANKS);
    expect(world.player("b").body).toMatchObject({ x: 2.5, h: 32 });

    expect(world.act("a", pull(3, 3))).toBeUndefined();
    world.tick(6 * LAYER_TICKS);
    expect(world.block(2, 2, Z)).toBe(PLANKS);
    expect(world.block(2, 2, 15)).toBeUndefined();
    expect(world.player("b").body).toMatchObject({ x: 2.5, h: 20 });
    expect(world.state.counters["contraption_moves:te.pulley"]).toBe(2);
  });

  test("a bearing turns its glue a quarter and back, and the Great Windmill is remembered", () => {
    const world = works([
      ["te.hand_crank", 1, 1],
      ["te.bearing", 2, 1],
      ["te.handle", 3, 1],
      ["te.wood_chest", 2, 2],
    ]).join("a", 4.5, 3.5, [GLUE]);
    expect(world.act("a", glue(2, 2))).toBeUndefined();
    world.act("a", work(1, 1));
    expect(world.act("a", pull(3, 1))).toBe("blocked");
    // Clear the crank out of the turn's way and try again.
    const open = works([
      ["te.hand_crank", 2, 0],
      ["te.bearing", 2, 1],
      ["te.handle", 3, 0],
      ["te.wood_chest", 2, 2],
    ]).join("a", 4.5, 3.5, [GLUE]);
    open.act("a", glue(2, 2));
    open.act("a", work(2, 0));
    expect(open.act("a", pull(3, 0))).toBeUndefined();
    open.tick(balance.contraptions.turnSec * 20);
    // South of the bearing turns to its west.
    expect(open.entity(1, 1, Z)?.def).toBe("te.wood_chest");
    expect(open.act("a", pull(3, 0))).toBeUndefined();
    open.tick(balance.contraptions.turnSec * 20);
    expect(open.entity(2, 2, Z)?.def).toBe("te.wood_chest");

    const sails: [string, number, number, number?][] = [["te.windmill_bearing", 0, 0, 12]];
    for (let i = 1; i <= balance.torque.greatSails; i++) sails.push(["te.sail", i, 0, 12]);
    const mill = works(sails);
    mill.step({ type: "refresh" });
    expect(mill.state.flags[GREAT_WINDMILL]).toBe(true);
  });
});

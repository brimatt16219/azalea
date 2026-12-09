import { balance } from "@azalea/content";
import { describe, expect, test } from "vitest";
import { HOME, World } from "../testing/game";
import {
  draftSource,
  ghostCells,
  ghostMissing,
  readBlueprint,
  type BlueprintData,
} from "./blueprints";
import { Draft } from "./draft";

/**
 * v0.6 stage E, blueprints (docs/27-milestone-v0.6-spec.md, 5.6, 6.7, D-220):
 * acceptance 287.
 */

const Z = 9;
const LAWN = { block: "block.grass", from: [0, 0, 8], to: [20, 20, 8] } as const;
const RULES = { size: balance.blueprints.size, cells: balance.blueprints.cells };

/** A little wall of three cobblestones with a chest at its end. */
function source(): World {
  return World.of(
    [LAWN, { block: "block.cobblestone", from: [2, 2, Z], to: [4, 2, Z] }],
    [{ def: "te.wood_chest", at: [5, 2, Z] }],
    { hour: 8 },
  );
}

function read(world: World): BlueprintData {
  const draft = new Draft(world.state, world.ctx, world.state.tick);
  const from = draftSource(draft, HOME);
  if (!from) throw new Error("no home");
  const data = readBlueprint(from, { x: 2, y: 2, z: Z }, { x: 5, y: 3 }, 2, RULES);
  if (data === "blueprint_too_big") throw new Error("too big");
  return data;
}

const missing = (world: World, id = 1) => {
  const ghost = world.state.ghosts?.find((one) => one.id === id);
  if (!ghost) throw new Error("no ghost");
  const draft = new Draft(world.state, world.ctx, world.state.tick);
  const from = draftSource(draft, HOME);
  if (!from) throw new Error("no home");
  return ghostMissing(from, ghost);
};

describe("Blueprints (6.7)", () => {
  test("287: a ghost never changes a cell, filling it turns cells solid, removing it touches nothing", () => {
    const data = read(source());
    expect(data.size).toEqual([4, 2, 2]);
    // Blocks and the chest's kind, never what is in it.
    expect(data.cells).toEqual([
      { dx: 0, dy: 0, dz: 0, block: "block.cobblestone" },
      { dx: 1, dy: 0, dz: 0, block: "block.cobblestone" },
      { dx: 2, dy: 0, dz: 0, block: "block.cobblestone" },
      { dx: 3, dy: 0, dz: 0, te: "te.wood_chest" },
    ]);

    // Another island: a tree stump where the wall would go.
    const world = World.of([LAWN, { block: "block.dirt", from: [11, 5, Z] }], [], {
      hour: 8,
    }).join("a", 10.5, 7.5, [
      { item: "item.cobblestone", count: 3 },
      { item: "item.wood_chest", count: 1 },
    ]);
    const before = world.state.zones[HOME];
    // The middle of the 4 by 2 box's bottom: it lies from 10, 5 to 13, 6.
    const at = { x: 12, y: 6, z: Z };
    expect(
      world.step({
        type: "ghostPlace",
        profileId: "a",
        code: "ABCDEFGH",
        name: "Wall",
        at,
        turn: 0,
        data,
      }),
    ).toBeUndefined();
    // Not one cell changed: the dirt still lies where a cobblestone should be.
    expect(world.state.zones[HOME]?.grid).toBe(before?.grid);
    expect(world.block(11, 5, Z)).toBe("block.dirt");
    expect(missing(world)).toHaveLength(4);
    // A box over home's edge is refused.
    expect(
      world.step({
        type: "ghostPlace",
        profileId: "a",
        code: "ABCDEFGH",
        name: "Wall",
        at: { x: 25, y: 5, z: Z },
        turn: 0,
        data,
      }),
    ).toBe("blocked");

    // Filling is placing: each block placed in its cell counts.
    expect(world.act("a", { type: "place", slot: 0, x: 10, y: 5, z: Z })).toBeUndefined();
    expect(missing(world).map((cell) => cell.x)).toEqual([11, 12, 13]);
    world.patch("a", { body: { ...world.player("a").body, x: 12.5 } });
    expect(world.act("a", { type: "place", slot: 0, x: 12, y: 5, z: Z })).toBeUndefined();
    expect(world.act("a", { type: "place", slot: 1, x: 13, y: 5, z: Z })).toBeUndefined();
    // The dirt is the player's to take away; the ghost never does.
    expect(missing(world).map((cell) => cell.x)).toEqual([11]);
    world.patch("a", {
      inventory: world
        .player("a")
        .inventory.map((stack, i) => (i === 0 ? { item: "item.cobblestone", count: 1 } : stack)),
    });
    world.act("a", { type: "breakStart", x: 11, y: 5, z: Z });
    world.ticksUntil(() => world.block(11, 5, Z) === undefined, 400);
    expect(world.act("a", { type: "place", slot: 0, x: 11, y: 5, z: Z })).toBeUndefined();
    expect(missing(world)).toEqual([]);
    expect(world.state.ghosts?.[0]?.filled).toBe(true);
    expect(world.state.counters["blueprints_filled"]).toBe(1);

    // Taken away, nothing built goes with it.
    const built = world.state.zones[HOME]?.grid;
    expect(world.step({ type: "ghostRemove", profileId: "a", id: 1 })).toBeUndefined();
    expect(world.state.ghosts ?? []).toEqual([]);
    expect(world.state.zones[HOME]?.grid).toBe(built);
    expect(world.entity(13, 5, Z)?.def).toBe("te.wood_chest");
  });

  test("a ghost set over a build that already matches is filled from the start and counts nothing", () => {
    const world = source().join("a", 3.5, 4.5);
    const data = read(world);
    // The middle of the 4 by 2 box's bottom over the wall it was read from.
    const at = { x: 4, y: 3, z: Z };
    expect(
      world.step({
        type: "ghostPlace",
        profileId: "a",
        code: "ABCDEFGH",
        name: "Wall",
        at,
        turn: 0,
        data,
      }),
    ).toBeUndefined();
    expect(world.state.ghosts?.[0]?.filled).toBe(true);
    expect(world.state.counters["blueprints_filled"]).toBeUndefined();
  });

  test("a quarter turn turns the cells and the facings clockwise", () => {
    const data: BlueprintData = {
      size: [3, 1, 1],
      cells: [
        { dx: 0, dy: 0, dz: 0, block: "block.cobblestone" },
        { dx: 2, dy: 0, dz: 0, te: "te.belt", facing: "e" },
      ],
    };
    const cells = ghostCells({ at: { x: 0, y: 0, z: Z }, turn: 1, data });
    expect(cells.map(({ x, y, facing }) => ({ x, y, facing }))).toEqual([
      { x: 0, y: 0, facing: undefined },
      { x: 0, y: 2, facing: "s" },
    ]);
  });

  test("a box larger than the limit is refused", () => {
    const world = source();
    const draft = new Draft(world.state, world.ctx, world.state.tick);
    const from = draftSource(draft, HOME);
    if (!from) throw new Error("no home");
    const [w] = balance.blueprints.size;
    expect(readBlueprint(from, { x: 0, y: 0, z: Z }, { x: w, y: 0 }, 1, RULES)).toBe(
      "blueprint_too_big",
    );
  });
});

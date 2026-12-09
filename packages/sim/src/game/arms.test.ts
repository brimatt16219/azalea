import { content, type Facing, type TileEntityDef } from "@azalea/content";
import { describe, expect, test } from "vitest";
import { HOME, World, defs } from "../testing/game";
import type { Box } from "../testing/zones";
import { createTileEntity, type ItemStack, type TileEntity } from "../world/tileEntities";
import type { GameContent } from "./lookups";

/**
 * v0.6 stage C, the Torque arms (docs/27-milestone-v0.6-spec.md, 5.3):
 * acceptance 276 for the deployer, the harvester arm and the mechanical
 * crafter (the mixer's is in sparkMachines.test.ts).
 */

const Z = 9;
const STRIP: Box = { block: "block.grass", from: [0, 0, 8], to: [20, 8, 8] };
/** Farmland along y 4 from x 4 to 9. */
const FIELD: Box = { block: "block.farmland", from: [4, 4, 8], to: [9, 4, 8] };
const one = (item: string, count = 1): ItemStack => ({ item, count });
const SEC = 20;
const TURNIP = content.species.find((one) => one.id === "species.turnip");
const STAGES = TURNIP?.kind === "crop" ? TURNIP.stages : 4;

const crusher = defs.tileEntityDef("te.crusher") as TileEntityDef;
const TEST_CONTENT: GameContent = {
  ...content,
  tileEntities: [
    ...content.tileEntities,
    {
      ...crusher,
      id: "te.t_engine32",
      components: [{ kind: "networkNode", network: "network.torque", role: "producer", rate: 32 }],
      tags: [],
    },
  ],
};

function world(pieces: [string, number, number][]): World {
  const made = World.of(
    [STRIP, FIELD],
    pieces
      .filter(([def]) => defs.tileEntityDef(def))
      .map(([def, x, y]) => ({ def, at: [x, y, Z] as const })),
    { hour: 12, content: TEST_CONTENT },
  );
  const tileEntities = new Map(made.zone.tileEntities);
  for (const [id, x, y] of pieces) {
    if (defs.tileEntityDef(id)) continue;
    const def = TEST_CONTENT.tileEntities.find((d) => d.id === id);
    if (def) tileEntities.set(`${x},${y},${Z}`, createTileEntity(def, x, y, Z));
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

function setState(at: World, x: number, y: number, change: Partial<TileEntity["state"]>): void {
  const entity = at.entity(x, y, Z);
  if (!entity) throw new Error(`nothing at ${x},${y}`);
  const tileEntities = new Map(at.zone.tileEntities);
  tileEntities.set(`${x},${y},${Z}`, { ...entity, state: { ...entity.state, ...change } });
  at.state = { ...at.state, zones: { ...at.state.zones, [HOME]: { ...at.zone, tileEntities } } };
  at.step({ type: "refresh" });
}

function ripe(at: World, x: number, y: number): void {
  const tileEntities = new Map(at.zone.tileEntities);
  tileEntities.set(`${x},${y},${Z}`, {
    def: "te.crop_turnip",
    x,
    y,
    z: Z,
    state: { growable: { stage: STAGES, thirsty: false } },
  });
  at.state = { ...at.state, zones: { ...at.state.zones, [HOME]: { ...at.zone, tileEntities } } };
}

const countIn = (at: World, x: number, y: number, item: string) =>
  (at.entity(x, y, Z)?.state.container?.slots ?? []).reduce(
    (sum, s) => sum + (s?.item === item ? s.count : 0),
    0,
  );

describe("the deployer (test 276)", () => {
  test("plants the seeds in its slot on the farmland it faces, one at a time", () => {
    // The deployer at (4,3) faces south onto the farmland at (4,4); Torque from (3,3).
    const at = world([
      ["te.deployer", 4, 3],
      ["te.t_engine32", 3, 3],
    ]);
    setState(at, 4, 3, {
      facing: "s" as Facing,
      container: { slots: [one("item.turnip_seeds", 3)] },
    });
    at.tick(SEC * 3);
    expect(at.entity(4, 4, Z)?.def).toBe("te.crop_turnip");
    expect(countIn(at, 4, 3, "item.turnip_seeds")).toBe(2);
    // The cell is taken now: nothing more is planted on it.
    at.tick(SEC * 3);
    expect(countIn(at, 4, 3, "item.turnip_seeds")).toBe(2);
  });

  test("feeds bone meal to a crop it faces, and does nothing without Torque", () => {
    const idle = world([["te.deployer", 4, 3]]);
    setState(idle, 4, 3, {
      facing: "s" as Facing,
      container: { slots: [one("item.bone_meal", 2)] },
    });
    idle.tick(SEC * 4);
    expect(countIn(idle, 4, 3, "item.bone_meal")).toBe(2);

    const at = world([
      ["te.deployer", 4, 3],
      ["te.t_engine32", 3, 3],
    ]);
    const tileEntities = new Map(at.zone.tileEntities);
    tileEntities.set(`4,4,${Z}`, {
      def: "te.crop_turnip",
      x: 4,
      y: 4,
      z: Z,
      state: { growable: { stage: 0, thirsty: false } },
    });
    at.state = { ...at.state, zones: { ...at.state.zones, [HOME]: { ...at.zone, tileEntities } } };
    setState(at, 4, 3, { facing: "s" as Facing, container: { slots: [one("item.bone_meal", 2)] } });
    at.tick(SEC * 3);
    expect(at.entity(4, 4, Z)?.state.growable?.stage).toBeGreaterThan(0);
    expect(countIn(at, 4, 3, "item.bone_meal")).toBeLessThan(2);
  });
});

describe("the harvester arm (test 276)", () => {
  test("harvests the ripe crops in its line of 5 into the chest behind it", () => {
    // The arm at (3,4) faces east along the farmland; its chest is west at (2,4).
    const at = world([
      ["te.harvester_arm", 3, 4],
      ["te.wood_chest", 2, 4],
      ["te.t_engine32", 3, 5],
    ]);
    setState(at, 3, 4, { facing: "e" as Facing });
    for (const x of [4, 6, 8, 9]) ripe(at, x, 4);
    at.tick(SEC * 3);
    // x 4 to 8 are in reach, x 9 is the sixth cell.
    expect(countIn(at, 2, 4, "item.turnip")).toBeGreaterThanOrEqual(3);
    expect(at.entity(9, 4, Z)?.state.growable?.stage).toBe(STAGES);
    expect(at.state.counters["arm_harvests"]).toBeGreaterThan(0);
  });
});

describe("the mechanical crafter (test 276)", () => {
  test("crafts its set recipe from the chests beside it, and a locked or odd recipe is refused", () => {
    const at = world([
      ["te.mech_crafter", 5, 2],
      ["te.wood_chest", 4, 2],
      ["te.wood_chest", 6, 2],
      ["te.t_engine32", 5, 1],
    ]);
    setState(at, 4, 2, { container: { slots: [one("item.heartwood_log", 1), null, null] } });
    setState(at, 6, 2, { container: { slots: [one("item.heartwood_log", 1), null, null] } });
    at.join("a", 5.5, 3.5);
    expect(
      at.act("a", { type: "crafterSet", x: 5, y: 2, z: Z, recipeId: "recipe.furnace_iron" }),
    ).toBe("wrong_target");
    expect(
      at.act("a", { type: "crafterSet", x: 5, y: 2, z: Z, recipeId: "recipe.planks" }),
    ).toBeUndefined();
    at.tick(SEC * 6);
    expect(countIn(at, 5, 2, "item.heartwood_planks")).toBe(8);
    expect(countIn(at, 4, 2, "item.heartwood_log") + countIn(at, 6, 2, "item.heartwood_log")).toBe(
      0,
    );
    expect(at.entity(5, 2, Z)?.state.craftRecipe).toBe("recipe.planks");
  });
});

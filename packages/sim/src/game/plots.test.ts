import { content } from "@azalea/content";
import { describe, expect, test } from "vitest";
import { World, defs, stacks } from "../testing/game";
import { blockAt, forEachBlock, setBlocks } from "../world/grid";
import { createTileEntity } from "../world/tileEntities";
import type { GameEvent } from "./state";

const SEEDS = stacks("item.land_seed", 9);
/** The plot north of the starter island: columns -4 to 7, rows -16 to -5. */
const NORTH = { px: 1, py: 0 };

function offer(world: World, who: string, px: number, py: number): readonly string[] {
  world.events = [];
  expect(world.act(who, { type: "plotLook", px, py })).toBeUndefined();
  const event = world.events.find((one) => one.type === "plotOffer");
  return event?.type === "plotOffer" ? event.features : [];
}

function raise(world: World, px: number, py: number, feature?: string) {
  const picked = feature ?? offer(world, "a", px, py)[0] ?? "";
  return world.act("a", { type: "plotRaise", slot: 0, px, py, feature: picked });
}

function blocksOf(world: World): Map<string, number> {
  const all = new Map<string, number>();
  forEachBlock(world.zone.grid, (x, y, z, block) => all.set(`${x},${y},${z}`, block));
  return all;
}

describe("land plots (6.9, acceptance 66)", () => {
  test("the three offers are different, and the same each time anyone asks", () => {
    const world = World.starter().join("a", 2.5, 3.5, SEEDS).join("b", 1.5, 3.5);
    const first = offer(world, "a", 1, 0);
    expect(first).toHaveLength(3);
    expect(new Set(first).size).toBe(3);
    for (const id of first) expect(content.plotFeatures.some((def) => def.id === id)).toBe(true);
    expect(offer(world, "a", 1, 0)).toEqual(first);
    expect(offer(world, "b", 1, 0)).toEqual(first);
    world.tick(500);
    expect(offer(world, "b", 1, 0)).toEqual(first);
    // Another plot has an offer of its own, and looking asks for no seed.
    expect(offer(world, "b", 0, 0)).toHaveLength(3);
    expect(world.state.plots["1,0"]).toEqual({ raised: false, offer: first });
  });

  test("a plot rises only beside a raised one, with an offered feature, for one seed", () => {
    const world = World.starter().join("a", 2.5, 3.5, SEEDS).join("b", 1.5, 3.5);
    expect(world.act("a", { type: "plotLook", px: 1, py: 1 })).toBe("wrong_target");
    expect(world.act("a", { type: "plotLook", px: 3, py: 0 })).toBe("not_allowed");
    expect(world.act("a", { type: "plotLook", px: 0.5, py: 0 })).toBe("not_allowed");

    const corner = offer(world, "a", 0, 0)[0] ?? "";
    expect(raise(world, 0, 0, corner)).toBe("not_adjacent");
    const north = offer(world, "a", 1, 0);
    const other = content.plotFeatures.find((def) => !north.includes(def.id))?.id ?? "";
    expect(raise(world, 1, 0, other)).toBe("not_allowed");
    expect(raise(world, 1, 0, "plot.nothing")).toBe("not_allowed");
    // Someone with no Land Seed in hand.
    expect(world.act("b", { type: "plotRaise", slot: 0, ...NORTH, feature: north[0] ?? "" })).toBe(
      "wrong_target",
    );
    expect(world.has("a", "item.land_seed")).toBe(9);

    world.events = [];
    expect(raise(world, 1, 0, north[1])).toBeUndefined();
    expect(world.has("a", "item.land_seed")).toBe(8);
    expect(world.state.plots["1,0"]).toEqual({ raised: true, feature: north[1] });
    const told = world.events.filter((event: GameEvent) => event.type === "plotRaised");
    expect(told).toEqual([{ type: "plotRaised", px: 1, py: 0, feature: north[1] }]);
    expect(raise(world, 1, 0, north[1])).toBe("wrong_target");
    expect(world.act("a", { type: "plotLook", ...NORTH })).toBe("wrong_target");
    // The corner now has a raised neighbor.
    expect(raise(world, 0, 0, corner)).toBeUndefined();
  });

  test("the cap of Bloom 1 is six plots, the starter island among them", () => {
    const world = World.starter().join("a", 2.5, 3.5, SEEDS);
    for (const [px, py] of [
      [1, 0],
      [0, 0],
      [2, 0],
      [0, 1],
      [2, 1],
    ] as const) {
      expect(raise(world, px, py)).toBeUndefined();
    }
    expect(raise(world, 1, 2)).toBe("plot_cap");
    expect(world.has("a", "item.land_seed")).toBe(4);
    // With a petal open there is room again.
    world.state = { ...world.state, blooms: 1 };
    expect(raise(world, 1, 2)).toBeUndefined();
  });

  test("a new plot is ground to walk on, joined to the island, with its feature", () => {
    for (const feature of content.plotFeatures) {
      // Seeds until this feature is among the offers.
      let world = World.starter();
      for (let seed = 1; seed < 60; seed++) {
        world = World.starter({ seed }).join("a", 2.5, 3.5, SEEDS);
        if (offer(world, "a", 1, 0).includes(feature.id)) break;
      }
      expect(raise(world, 1, 0, feature.id)).toBeUndefined();
      const grass = defs.blockTable.numberOf("block.grass");
      const at = (x: number, y: number, z: number) => blockAt(world.zone.grid, x, y, z);
      // The path two wide from the plot's middle down to the island's grass at row 0.
      for (let y = -7; y <= -1; y++) {
        expect(at(1, y, 8)).toBe(grass);
        expect(at(2, y, 8)).toBe(grass);
      }
      let tiles = 0;
      forEachBlock(world.zone.grid, (x, y, z, block) => {
        if (z === 8 && y < -4 && block !== 0) tiles += 1;
        // Nothing lands outside the plot and its path.
        expect(x >= -4 && x <= 7 && y >= -16).toBe(true);
      });
      expect(tiles).toBeGreaterThanOrEqual(30);
      expect(tiles).toBeLessThanOrEqual(60);
      // Whatever the feature plants is growing.
      for (const entity of world.zone.tileEntities.values()) {
        if (entity.y < -4 && entity.state.growable) {
          expect(world.zone.events.some((e) => e.x === entity.x && e.y === entity.y)).toBe(true);
        }
      }
    }
  });
});

describe("what is already there stays (D-059, acceptance 67)", () => {
  test("raising a plot over a chest, a planted crop and a plank bridge changes none of them", () => {
    const world = World.starter().join("a", 2.5, 3.5, SEEDS);
    const number = (id: string) => defs.blockTable.numberOf(id);
    // A bridge of planks north from the island, farmland with a turnip, and a chest on planks.
    const built = [
      ...[-1, -2, -3, -4, -5, -6, -7, -8, -9, -10].map((y) => ({
        x: 2,
        y,
        z: 8,
        block: "block.planks",
      })),
      { x: 1, y: -10, z: 8, block: "block.farmland" },
      { x: 3, y: -10, z: 9, block: "block.planks" },
    ];
    const chestDef = defs.tileEntityDef("te.wood_chest");
    const cropDef = defs.tileEntityDef("te.crop_turnip");
    if (!chestDef || !cropDef) throw new Error("missing defs");
    const chest = createTileEntity(chestDef, 2, -10, 9);
    const crop = createTileEntity(cropDef, 1, -10, 9);
    const hanging = createTileEntity(chestDef, 4, -11, 8);
    const zone = world.zone;
    world.state = {
      ...world.state,
      zones: {
        ...world.state.zones,
        home: {
          ...zone,
          grid: setBlocks(
            zone.grid,
            built.map((cell) => ({ ...cell, block: number(cell.block) })),
          ),
          tileEntities: new Map([
            ...zone.tileEntities,
            ["2,-10,9", chest],
            ["1,-10,9", crop],
            ["4,-11,8", hanging],
          ]),
        },
      },
    };
    const before = blocksOf(world);
    const entities = new Map(world.zone.tileEntities);

    // Every feature in turn, each on a fresh copy of this island.
    const offered = offer(world, "a", 1, 0);
    const start = world.state;
    for (const feature of offered) {
      world.state = start;
      expect(raise(world, 1, 0, feature)).toBeUndefined();
      const after = blocksOf(world);
      for (const [key, block] of before) expect(after.get(key)).toBe(block);
      for (const [key, entity] of entities) expect(world.zone.tileEntities.get(key)).toBe(entity);
      // New ground came up around them, and under the chest that hung in the air.
      expect(after.size).toBeGreaterThan(before.size + 40);
      expect(after.get("4,-11,7")).toBe(number("block.dirt"));
      expect(after.get("4,-11,8")).toBeUndefined();
      // Nothing was put into a cell a tile entity stands in.
      for (const key of world.zone.tileEntities.keys()) expect(after.has(key)).toBe(false);
    }
  });
});

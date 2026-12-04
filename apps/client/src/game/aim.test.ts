import { balance } from "@azalea/content";
import type { ItemStack, PublicTileEntity } from "@azalea/protocol";
import { cellKey, moveConfig } from "@azalea/sim";
import { describe, expect, test } from "vitest";
import { lookups } from "../net/WorldMirror";
import { homeMirror } from "../testing/world";
import {
  checkPlace,
  footLayer,
  pickAt,
  pickInFront,
  resolveTarget,
  type Actor,
  type AimWorld,
  type Pick,
} from "./aim";

const config = moveConfig(balance);
const SPAWN = { x: 2.5, y: 4.5, h: 18 };
const stack = (item: string, count = 1, inst?: ItemStack["inst"]): ItemStack =>
  inst ? { item, count, inst } : { item, count };
const actor = (held: ItemStack | null = null, body = SPAWN): Actor => ({
  body,
  held,
  busy: false,
  bodies: [body],
});
const PLANKS = stack("item.heartwood_planks", 4);

/** The home island, with extra tile entities standing on it. */
function world(...extra: PublicTileEntity[]): AimWorld {
  const mirror = homeMirror();
  const tileEntities = new Map(mirror.tileEntities);
  for (const entity of extra) tileEntities.set(cellKey(entity.x, entity.y, entity.z), entity);
  return { grid: mirror.grid, bounds: mirror.bounds, tileEntities };
}
const standing = (def: string, state: PublicTileEntity["state"] = {}): PublicTileEntity => ({
  def,
  x: 3,
  y: 3,
  z: 9,
  state,
});
const resolve = (w: AimWorld, who: Actor, pick: Pick, layerShift = 0) =>
  resolveTarget(w, lookups, config, balance.tools, who, pick, layerShift);

const TRUNK: Pick = { kind: "front", x: 2, y: 1, z: 9 };
const GRASS: Pick = { kind: "top", x: 3, y: 3, z: 8 };

describe("what is under the pointer (11.3)", () => {
  test("the front of the trunk, the top of the grass, and open sky", () => {
    const w = world();
    // World pixels: x * 16 across, (y - layer - 1) * 16 down for a top face.
    expect(pickAt(w, lookups, 40, -120)).toEqual(TRUNK);
    expect(pickAt(w, lookups, 56, -88)).toEqual(GRASS);
    expect(pickAt(w, lookups, 200, -72)).toEqual({ kind: "sky", x: 12, row: -5 });
  });

  test("with nothing pointing, the aim is what is in front", () => {
    const w = world();
    expect(footLayer(SPAWN.h)).toBe(8);
    expect(pickInFront(w, SPAWN, "up")).toEqual({ kind: "top", x: 2, y: 3, z: 8 });
    expect(pickInFront(w, { x: 2.5, y: 2.5, h: 18 }, "up")).toEqual(TRUNK);
    // Past the edge: the sky at foot level, where a bridge would go.
    expect(pickInFront(w, SPAWN, "down")).toEqual({ kind: "sky", x: 2, row: -4 });
  });
});

describe("what the break button would do (6.4)", () => {
  test("a log takes three times as long by hand as its hardness says", () => {
    const target = resolve(world(), actor(), TRUNK).break;
    expect(target).toMatchObject({
      cell: { x: 2, y: 1, z: 9 },
      what: "block.heartwood_log",
      reject: null,
      seconds: 6,
    });
  });

  test("the right tool is quick, a worn out one is a bare hand", () => {
    const axe = stack("item.wood_axe", 1, { durability: 50 });
    expect(resolve(world(), actor(axe), TRUNK).break?.seconds).toBe(1);
    const worn = stack("item.wood_axe", 1, { durability: 0 });
    expect(resolve(world(), actor(worn), TRUNK).break?.seconds).toBe(6);
  });

  test("leaves want no tool, so a hand is not slowed", () => {
    const w = world();
    const leaf = pickAt(w, lookups, 40, -170);
    expect(resolve(w, actor(), leaf).break).toMatchObject({
      what: "block.heartwood_leaves",
      seconds: 0.3,
    });
  });

  test("the bud may not be broken, nor the ground it stands on", () => {
    const w = world();
    // Pointing at the top of the grass under the bud means the bud.
    expect(resolve(w, actor(), { kind: "top", x: 2, y: 3, z: 8 }).break).toMatchObject({
      what: "te.azalea_bud",
      reject: "not_allowed",
    });
    expect(resolve(w, actor(), { kind: "front", x: 2, y: 3, z: 8 }).break).toMatchObject({
      what: "block.grass",
      reject: "supports_something",
    });
  });

  test("out of reach is said before trying", () => {
    const far = actor(null, { x: 0.5, y: 4.5, h: 18 });
    const corner: Pick = { kind: "top", x: 4, y: 0, z: 8 };
    expect(resolve(world(), far, corner).break?.reject).toBe("too_far");
  });

  test("a barrel with dirt waiting is emptied first", () => {
    const barrel = standing("te.compost_barrel", {
      accumulator: { units: 0, working: false, hasOutput: true },
    });
    expect(resolve(world(barrel), actor(), GRASS).break?.reject).toBe("not_empty");
  });

  test("the sky has nothing to break", () => {
    expect(resolve(world(), actor(), { kind: "sky", x: 9, row: 0 }).break).toBeNull();
  });
});

describe("what the use button would do (6.5, 6.7)", () => {
  test("empty hands on plain ground do nothing", () => {
    expect(resolve(world(), actor(), GRASS).use).toBeNull();
  });

  test("a block goes on top of the face pointed at", () => {
    expect(resolve(world(), actor(PLANKS), GRASS).use).toMatchObject({
      action: { kind: "place", cell: { x: 3, y: 3, z: 9 } },
      reject: null,
      prompt: { key: "ui.prompt.place" },
    });
  });

  test("a front face means the cell in front of it, to the south", () => {
    expect(resolve(world(), actor(PLANKS), TRUNK).use?.action).toEqual({
      kind: "place",
      cell: { x: 2, y: 2, z: 9 },
    });
  });

  test("nobody is built into", () => {
    const under: Pick = { kind: "top", x: 2, y: 4, z: 8 };
    expect(resolve(world(), actor(PLANKS), under).use?.reject).toBe("blocked");
  });

  test("layer up lifts the cell, and a block in thin air has no support", () => {
    expect(resolve(world(), actor(PLANKS), GRASS, 1).use).toMatchObject({
      action: { cell: { x: 3, y: 3, z: 10 } },
      reject: "no_support",
    });
  });

  test("over open sky a block goes at foot level, so a bridge can grow", () => {
    // The column east of the island, in the row the bottom edge is drawn in.
    const sky: Pick = { kind: "sky", x: 5, row: -5 };
    expect(resolve(world(), actor(PLANKS), sky).use).toMatchObject({
      action: { kind: "place", cell: { x: 5, y: 4, z: 8 } },
      reject: null,
    });
  });

  test("far out over the sky, the nearest cell that would hold is offered", () => {
    const sky: Pick = { kind: "sky", x: 6, row: -5 };
    expect(resolve(world(), actor(PLANKS), sky).use).toMatchObject({
      action: { cell: { x: 5, y: 4, z: 8 } },
      reject: null,
    });
  });

  test("a workbench wants ground under it, not a body in it", () => {
    const w = world();
    const who = actor(stack("item.workbench"));
    expect(checkPlace(w, lookups, config, who, "te.workbench", { x: 3, y: 3, z: 9 })).toBeNull();
    expect(checkPlace(w, lookups, config, who, "te.workbench", { x: 5, y: 4, z: 8 })).toBe(
      "no_support",
    );
    expect(checkPlace(w, lookups, config, who, "te.workbench", { x: 2, y: 4, z: 9 })).toBe(
      "blocked",
    );
    expect(checkPlace(w, lookups, config, who, "te.workbench", { x: 2, y: 3, z: 9 })).toBe(
      "blocked",
    );
  });

  test("things standing there come first: a chest opens, a workbench crafts", () => {
    expect(resolve(world(standing("te.wood_chest")), actor(PLANKS), GRASS).use).toMatchObject({
      action: { kind: "interact", verb: "open", cell: { x: 3, y: 3, z: 9 } },
      prompt: { key: "ui.prompt.open" },
    });
    expect(resolve(world(standing("te.workbench")), actor(), GRASS).use).toMatchObject({
      action: { kind: "station", cell: { x: 3, y: 3, z: 9 } },
      prompt: { key: "ui.prompt.craft" },
    });
  });

  test("a barrel takes what composts, and gives its dirt when ready", () => {
    const filling = standing("te.compost_barrel", {
      accumulator: { units: 2, working: false, hasOutput: false },
    });
    const leaves = stack("item.leaves", 3);
    expect(resolve(world(filling), actor(leaves), GRASS).use).toMatchObject({
      action: { kind: "interact", verb: "deposit" },
      reject: null,
    });
    const ready = standing("te.compost_barrel", {
      accumulator: { units: 0, working: false, hasOutput: true },
    });
    expect(resolve(world(ready), actor(), GRASS).use?.action).toMatchObject({ verb: "collect" });
  });

  test("a hoe tills grass, but not under the bud", () => {
    const hoe = stack("item.wood_hoe", 1, { durability: 50 });
    expect(resolve(world(), actor(hoe), GRASS).use).toMatchObject({
      action: { kind: "interact", verb: "till", cell: { x: 3, y: 3, z: 8 } },
      reject: null,
    });
    expect(resolve(world(), actor(hoe), { kind: "front", x: 2, y: 3, z: 8 }).use).toBeNull();
  });

  test("an empty bucket fills from open sky only", () => {
    const bucket = stack("item.wood_bucket");
    expect(resolve(world(), actor(bucket), { kind: "sky", x: 5, row: -5 }).use).toMatchObject({
      action: { kind: "interact", verb: "fill" },
      prompt: { key: "ui.prompt.fill" },
    });
    expect(resolve(world(), actor(bucket), GRASS).use).toBeNull();
  });
});

describe("machines, tanks and doors under the use button (docs/23-milestone-v0.2-spec.md, 7 and 11)", () => {
  const idle = { processor: { working: false, hasOutput: false } };
  const use = (w: AimWorld, held: ItemStack | null, who: Partial<Actor> = {}) =>
    resolve(w, { ...actor(held), ...who }, GRASS).use;
  const says = (w: AimWorld, held: ItemStack | null, who: Partial<Actor> = {}) => {
    const found = use(w, held, who);
    const verb = found?.action.kind === "interact" ? found.action.verb : found?.action.kind;
    return [verb, found?.reject ?? null];
  };

  test("a kiln takes what it can use straight from the hand, gives what it made, and opens otherwise", () => {
    const kiln = world(standing("te.kiln", idle));
    expect(says(kiln, stack("item.clay"))).toEqual(["deposit", null]);
    // Anything that burns is fuel.
    expect(says(kiln, stack("item.twig"))).toEqual(["deposit", null]);
    expect(says(kiln, stack("item.pebble"))).toEqual(["open", null]);
    expect(says(kiln, null)).toEqual(["open", null]);
    const done = world(standing("te.kiln", { processor: { working: false, hasOutput: true } }));
    expect(says(done, null)).toEqual(["collect", null]);
    expect(use(done, null)?.prompt).toEqual({ key: "ui.prompt.takeOut" });
  });

  test("a cold crucible says so before anything is sent, a warm one takes the stone", () => {
    const crucible = standing("te.crucible", { ...idle, tank: { fluid: null, mb: 0 } });
    const stone = stack("item.cobblestone", 4);
    expect(says(world(crucible), stone)).toEqual(["deposit", "needs_heat"]);
    const fire: PublicTileEntity = { def: "te.campfire", x: 3, y: 2, z: 9, state: {} };
    expect(says(world(crucible, fire), stone)).toEqual(["deposit", null]);
    // Two steps away, or across a corner, is too far to warm it.
    expect(says(world(crucible, { ...fire, y: 1 }), stone)[1]).toBe("needs_heat");
    expect(says(world(crucible, { ...fire, x: 4 }), stone)[1]).toBe("needs_heat");
  });

  test("a bucket pours into a tank that takes it and has room, and fills from one that has enough", () => {
    const barrel = (mb: number) =>
      world(
        standing("te.rain_barrel", { ...idle, tank: { fluid: mb ? "fluid.water" : null, mb } }),
      );
    const water = stack("item.wood_bucket_water", 1, { charges: 4 });
    expect(says(barrel(0), water)).toEqual(["pour", null]);
    expect(says(barrel(3900), water)).toEqual(["pour", "tank_full"]);
    const crucible = world(standing("te.crucible", { ...idle, tank: { fluid: null, mb: 0 } }));
    expect(says(crucible, water)).toEqual(["pour", "wrong_fluid"]);

    const empty = stack("item.wood_bucket");
    expect(says(barrel(1000), empty)).toEqual(["fill", null]);
    expect(says(barrel(750), empty)).toEqual(["fill", "tank_empty"]);
    // A dry barrel has nothing to say to an empty bucket: it opens.
    expect(says(barrel(0), empty)).toEqual(["open", null]);
    // Wood does not carry magma.
    const magma = world(
      standing("te.crucible", { ...idle, tank: { fluid: "fluid.magma", mb: 1000 } }),
    );
    expect(says(magma, empty)).toEqual(["fill", "wrong_fluid"]);
    expect(says(magma, stack("item.clay_bucket"))).toEqual(["fill", null]);
  });

  test("a sieve is worked with what it sifts in hand, and opened with anything else", () => {
    const sieve = world(standing("te.sieve"));
    expect(use(sieve, stack("item.dirt"))).toMatchObject({
      action: { kind: "interact", verb: "work" },
      reject: null,
      prompt: { key: "ui.prompt.work", vars: { name: "Sieve" } },
    });
    expect(says(sieve, stack("item.dirt"), { busy: true })).toEqual(["work", "busy"]);
    expect(says(sieve, stack("item.string_mesh"))).toEqual(["open", null]);
    expect(says(sieve, null)).toEqual(["open", null]);
  });

  test("a stone spring only gives, and a door opens and will not close on anyone", () => {
    const spring = (count: number) => world(standing("te.stone_spring", { generator: { count } }));
    expect(says(spring(3), null)).toEqual(["collect", null]);
    expect(use(spring(0), null)).toBeNull();

    const shut = world(standing("te.door", { door: { open: false } }));
    expect(use(shut, null)?.prompt).toEqual({ key: "ui.prompt.doorOpen" });
    const open = world(standing("te.door", { door: { open: true } }));
    expect(says(open, null)).toEqual(["toggle", null]);
    const inIt = { x: 3.5, y: 3.5, h: 18 };
    expect(says(open, null, { bodies: [SPAWN, inIt] })).toEqual(["toggle", "blocked"]);
  });

  test("a machine that shows it holds something is emptied before it is picked up", () => {
    const states: PublicTileEntity["state"][] = [
      { processor: { working: true, hasOutput: false } },
      { processor: { working: false, hasOutput: true } },
      { ...idle, tank: { fluid: "fluid.water", mb: 250 } },
    ];
    for (const state of states) {
      const barrel = world(standing("te.rain_barrel", state));
      expect(resolve(barrel, actor(), GRASS).break?.reject).toBe("not_empty");
    }
    const rest = world(standing("te.rain_barrel", { ...idle, tank: { fluid: null, mb: 0 } }));
    expect(resolve(rest, actor(), GRASS).break?.reject).toBeNull();
    const spring = world(standing("te.stone_spring", { generator: { count: 1 } }));
    expect(resolve(spring, actor(), GRASS).break?.reject).toBe("not_empty");
  });

  test("every shape can be put down, and one that turns says which way it will face", () => {
    const sky: Pick = { kind: "sky", x: 2, row: -4 };
    for (const item of ["item.plank_stairs", "item.ladder", "item.plank_fence"]) {
      expect(resolve(world(), actor(stack(item)), sky).use?.reject, item).toBeNull();
    }
    const stairs = (facing: NonNullable<Actor["facing"]>) =>
      resolve(world(), { ...actor(stack("item.plank_stairs")), facing }, sky).use?.prompt;
    expect(stairs("right")).toEqual({ key: "ui.prompt.placeFacing", vars: { way: "east" } });
    expect(stairs("up")).toEqual({ key: "ui.prompt.placeFacing", vars: { way: "north" } });
    expect(resolve(world(), actor(stack("item.plank_fence")), sky).use?.prompt).toEqual({
      key: "ui.prompt.place",
    });
  });
});

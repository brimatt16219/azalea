import { balance } from "@azalea/content";
import type { ItemStack, PublicTileEntity } from "@azalea/protocol";
import { cellKey, moveConfig, setBlocks } from "@azalea/sim";
import { describe, expect, test } from "vitest";
import { lookups } from "../net/WorldMirror";
import { homeMirror } from "../testing/world";
import {
  checkPlace,
  daysUntilSeason,
  footLayer,
  nextSeasonOf,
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
    // World pixels: x * 16 across, y * 16 - (layer + 1) * 12 down to a top face, and its front 16 below that.
    expect(pickAt(w, lookups, 40, -82)).toEqual(TRUNK);
    expect(pickAt(w, lookups, 56, -52)).toEqual(GRASS);
    expect(pickAt(w, lookups, 200, -72)).toEqual({ kind: "sky", x: 12, py: -72 });
  });

  test("with nothing pointing, the aim is what is in front", () => {
    const w = world();
    expect(footLayer(SPAWN.h)).toBe(8);
    expect(pickInFront(w, SPAWN, "up")).toEqual({ kind: "top", x: 2, y: 3, z: 8 });
    expect(pickInFront(w, { x: 2.5, y: 2.5, h: 18 }, "up")).toEqual(TRUNK);
    // Past the edge: the sky at foot level, where a bridge would go.
    expect(pickInFront(w, SPAWN, "down")).toEqual({ kind: "sky", x: 2, py: -20 });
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
    const leaf = pickAt(w, lookups, 40, -130);
    expect(resolve(w, actor(), leaf).break).toMatchObject({
      what: "block.heartwood_leaves",
      seconds: 0.3,
    });
  });

  test("the bud may not be broken, nor the ground it stands on", () => {
    const w = world();
    // Pointing at the top of the grass under the bud means the bud.
    expect(resolve(w, actor(), { kind: "top", x: 2, y: 3, z: 8 }).break).toMatchObject({
      what: "te.azalea",
      reject: "not_allowed",
    });
    expect(resolve(w, actor(), { kind: "front", x: 2, y: 3, z: 8 }).break).toMatchObject({
      what: "block.grass",
      reject: "supports_something",
    });
  });

  test("the bud opens its basket, and once a Bloom's capstone is done it opens a petal instead (6.12)", () => {
    const bud: Pick = { kind: "top", x: 2, y: 3, z: 8 };
    expect(resolve(world(), actor(), bud).use?.action).toMatchObject({ verb: "open" });
    const ready = { ...world(), blooms: 0, quests: { done: ["quest.sprout.ready_to_bloom"] } };
    const use = resolve(ready, actor(), bud).use;
    expect(use?.action).toMatchObject({
      kind: "interact",
      verb: "bloom",
      cell: { x: 2, y: 3, z: 9 },
    });
    expect(use?.prompt).toEqual({ key: "ui.prompt.bloom" });
    // Opened: the basket again.
    const opened = { ...ready, blooms: 1 };
    expect(resolve(opened, actor(), bud).use?.action).toMatchObject({ verb: "open" });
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
    expect(resolve(world(), actor(), { kind: "sky", x: 9, py: 0 }).break).toBeNull();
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
    // The column east of the island, where the top of a block at our feet in row 4 would be.
    const sky: Pick = { kind: "sky", x: 5, py: -44 };
    expect(resolve(world(), actor(PLANKS), sky).use).toMatchObject({
      action: { kind: "place", cell: { x: 5, y: 4, z: 8 } },
      reject: null,
    });
  });

  test("far out over the sky, the nearest cell that would hold is offered", () => {
    const sky: Pick = { kind: "sky", x: 6, py: -44 };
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
      action: { kind: "station", cell: { x: 3, y: 3, z: 9 }, station: "station.workbench" },
      prompt: { key: "ui.prompt.craft" },
    });
  });

  test("the Eddy's whirl stone opens its depths, and its shrine trades tokens (5.10)", () => {
    expect(resolve(world(standing("te.whirl_stone")), actor(), GRASS).use).toMatchObject({
      action: { kind: "eddy", cell: { x: 3, y: 3, z: 9 } },
      prompt: { key: "ui.prompt.eddy" },
    });
    expect(resolve(world(standing("te.eddy_shrine")), actor(), GRASS).use).toMatchObject({
      action: { kind: "station", station: "station.eddy_shrine" },
      prompt: { key: "ui.prompt.shrine" },
    });
  });

  test("a Calling Stone opens the callings (v0.7, 11.1)", () => {
    expect(resolve(world(standing("te.calling_stone")), actor(), GRASS).use).toMatchObject({
      action: { kind: "callingStone", cell: { x: 3, y: 3, z: 9 } },
      prompt: { key: "ui.prompt.callingStone" },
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
    expect(resolve(world(), actor(bucket), { kind: "sky", x: 5, py: -44 }).use).toMatchObject({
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

  test("a cooking pot opens, with food in hand or not (11.4)", () => {
    const pot = world(standing("te.pot", { cooking: { doneAtTick: null } }));
    expect(says(pot, null)).toEqual(["open", null]);
    expect(says(pot, stack("item.turnip"))).toEqual(["open", null]);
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

  test("a link is gone through, and a dungeon piece is used by what it is (v0.4, 6.9)", () => {
    const piece = (def: string, state: PublicTileEntity["state"]) => world(standing(def, state));
    const look = (value: string | null) => ({ fixture: { look: value } });
    expect(use(piece("te.gangplank", look(null)), null)).toMatchObject({
      action: { kind: "interact", verb: "travel" },
      prompt: { key: "ui.prompt.travel", vars: { name: "Gangplank" } },
    });
    // A shut door asks for its key; an open one is just a way through, not a door to close.
    const door = (open: boolean) => piece("te.burrow_door", { ...look(null), door: { open } });
    expect(use(door(false), null)?.prompt).toEqual({ key: "ui.prompt.unlock" });
    expect(says(door(false), null)).toEqual(["activate", null]);
    expect(use(door(true), null)).toBeNull();
    expect(says(piece("te.burrow_chest", look(null)), null)).toEqual(["activate", null]);
    expect(use(piece("te.burrow_chest", look("open")), null)).toBeNull();
    expect(use(piece("te.trial_totem", look(null)), null)?.prompt).toEqual({
      key: "ui.prompt.totem",
    });
    expect(use(piece("te.trial_totem", look("lit")), null)).toBeNull();
    // A plate takes a full block from the hand, and nothing else.
    const plate = piece("te.pressure_plate", look(null));
    expect(says(plate, stack("item.dirt"))).toEqual(["activate", null]);
    expect(use(plate, null)).toBeNull();
    // A bell answers the Sling, not a hand.
    expect(use(piece("te.bellflower", look(null)), null)).toBeNull();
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
    const sky: Pick = { kind: "sky", x: 2, py: -20 };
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

describe("the garden and the sky (6.4, 6.6)", () => {
  const prompt = (w: AimWorld, held: ItemStack | null, pick: Pick = GRASS) => {
    const use = resolve(w, actor(held), pick).use;
    return use && use.action.kind === "interact"
      ? { verb: use.action.verb, key: use.prompt.key, vars: use.prompt.vars, reject: use.reject }
      : null;
  };

  test("a pot takes something to grow, gives what grew, and gives back what was planted", () => {
    const empty = world(standing("te.bonsai_pot", { planter: null }));
    expect(prompt(empty, stack("item.sapling_claybark"))).toMatchObject({
      verb: "plant",
      key: "ui.prompt.plant",
    });
    expect(prompt(empty, stack("item.turnip_seeds"))).toMatchObject({ verb: "plant" });
    expect(prompt(empty, PLANKS)).toBeNull();
    const growing = world(
      standing("te.bonsai_pot", { planter: { species: "species.claybark", ready: false } }),
    );
    expect(prompt(growing, null)).toMatchObject({ verb: "collect", key: "ui.prompt.emptyPot" });
    expect(prompt(growing, stack("item.sapling"))).toBeNull();
    const ready = world(
      standing("te.bonsai_pot", { planter: { species: "species.claybark", ready: true } }),
    );
    expect(prompt(ready, null)).toMatchObject({ verb: "harvest", key: "ui.prompt.pick" });
  });

  test("bone meal goes on what can still grow, and a flower in bloom is picked", () => {
    const meal = stack("item.bone_meal", 4);
    const sprout = world(standing("te.flower_daisy", { growable: { stage: 1, thirsty: false } }));
    expect(prompt(sprout, meal)).toMatchObject({
      verb: "fertilize",
      key: "ui.prompt.fertilize",
      vars: { name: "bone meal" },
    });
    expect(prompt(sprout, null)).toBeNull();
    const bloom = world(standing("te.flower_daisy", { growable: { stage: 2, thirsty: false } }));
    expect(prompt(bloom, meal)).toMatchObject({ verb: "harvest", key: "ui.prompt.pick" });
    const ripe = world(standing("te.crop_turnip", { growable: { stage: 4, thirsty: false } }));
    expect(prompt(ripe, meal)).toMatchObject({ verb: "harvest", key: "ui.prompt.harvest" });
    const young = world(standing("te.crop_turnip", { growable: { stage: 2, thirsty: false } }));
    expect(prompt(young, meal)).toMatchObject({ verb: "fertilize" });
    const sapling = world(standing("te.sapling", { growable: { stage: 1, thirsty: false } }));
    expect(prompt(sapling, meal)).toMatchObject({ verb: "fertilize" });
  });

  test("ripe leaves are picked with anything in hand, plain leaves are not", () => {
    const base = world();
    const ripe: AimWorld = {
      ...base,
      grid: setBlocks(base.grid, [
        { x: 3, y: 3, z: 9, block: lookups.blockTable.numberOf("block.claybark_leaves_ripe") },
      ]),
    };
    const leaf: Pick = { kind: "front", x: 3, y: 3, z: 9 };
    expect(prompt(ripe, null, leaf)).toMatchObject({
      verb: "harvest",
      key: "ui.prompt.pick",
      reject: null,
    });
    expect(prompt(ripe, PLANKS, leaf)).toMatchObject({ verb: "harvest" });
    const plain: AimWorld = {
      ...base,
      grid: setBlocks(base.grid, [
        { x: 3, y: 3, z: 9, block: lookups.blockTable.numberOf("block.claybark_leaves") },
      ]),
    };
    expect(prompt(plain, null, leaf)).toBeNull();
  });

  test("a helper moves into its slot, and an empty hand takes it out when nothing else is waiting", () => {
    const worm = stack("item.compost_worm");
    const barrel = (state: PublicTileEntity["state"]) =>
      world(
        standing("te.compost_barrel", {
          accumulator: { units: 0, working: false, hasOutput: false },
          ...state,
        }),
      );
    expect(prompt(barrel({ helper: null }), worm)).toMatchObject({
      verb: "helper",
      key: "ui.prompt.helperIn",
      vars: { name: "compost worm" },
    });
    const living = { helper: { id: "item.compost_worm" as const } };
    expect(prompt(barrel(living), worm)).toBeNull();
    expect(prompt(barrel(living), null)).toMatchObject({
      verb: "collect",
      key: "ui.prompt.helperOut",
      vars: { name: "compost worm" },
    });
    // Dirt that is ready comes out first.
    const done = world(
      standing("te.compost_barrel", {
        accumulator: { units: 0, working: false, hasOutput: true },
        ...living,
      }),
    );
    expect(prompt(done, null)).toMatchObject({ verb: "collect", key: "ui.prompt.collect" });
    // A dew bug in a rain barrel, and the barrel's own verbs after it.
    const rain = world(
      standing("te.rain_barrel", {
        processor: { working: false, hasOutput: false },
        tank: { fluid: null, mb: 0 },
        helper: null,
      }),
    );
    expect(prompt(rain, stack("item.dew_bug"))).toMatchObject({ verb: "helper" });
  });

  test("a moth is fed what it eats, and what a moth or a net made comes out", () => {
    const moth = (count: number) =>
      world(standing("te.silk_moth", { generator: { count }, upkeep: { napping: count === 0 } }));
    expect(prompt(moth(0), stack("item.leaves", 3))).toMatchObject({
      verb: "feed",
      key: "ui.prompt.feed",
      vars: { name: "leaves" },
    });
    expect(prompt(moth(0), stack("item.pebble"))).toBeNull();
    expect(prompt(moth(2), null)).toMatchObject({ verb: "collect", key: "ui.prompt.takeOut" });
    const net = world(standing("te.twine_net", { generator: { count: 1 } }));
    expect(prompt(net, null)).toMatchObject({ verb: "collect" });
  });

  test("a grafting bench opens its own list", () => {
    const use = resolve(world(standing("te.grafting_bench")), actor(), GRASS).use;
    expect(use?.action).toEqual({
      kind: "station",
      cell: { x: 3, y: 3, z: 9 },
      station: "station.grafting",
    });
  });
});

describe("fields under the use button (docs/24-milestone-v0.3-spec.md, 6.4)", () => {
  const SPRING = "season.spring";
  const SUMMER = "season.summer";
  const use = (w: AimWorld, held: ItemStack | null, season = SPRING, pick: Pick = GRASS) =>
    resolve(w, { ...actor(held), season }, pick);
  const crop = (growable: NonNullable<PublicTileEntity["state"]["growable"]>) =>
    world(standing("te.crop_turnip", { growable }));

  test("speed feed goes on a crop once, and rich loam once a season", () => {
    const feed = stack("item.speed_feed", 2);
    const loam = stack("item.rich_loam", 2);
    const young = crop({ stage: 2, thirsty: false });
    expect(use(young, feed).use).toMatchObject({
      action: { kind: "interact", verb: "enrich" },
      prompt: { key: "ui.prompt.fertilize", vars: { name: "speed feed" } },
      reject: null,
    });
    expect(use(crop({ stage: 2, thirsty: false, fed: true }), feed).use?.reject).toBe("not_empty");
    expect(use(young, loam).use?.reject).toBeNull();
    const loamed = crop({ stage: 2, thirsty: false, loam: SPRING });
    expect(use(loamed, loam).use?.reject).toBe("not_empty");
    expect(use(loamed, loam, SUMMER).use?.reject).toBeNull();
    // Nothing grows on plain grass, so there is nothing to feed.
    expect(use(world(), feed).use?.action).not.toMatchObject({ verb: "enrich" });
  });

  test("spores seed a heartwood log, and nothing else", () => {
    const spores = stack("item.button_cap_spore", 3);
    expect(use(world(), spores, SPRING, TRUNK).use).toMatchObject({
      action: { kind: "interact", verb: "convert", cell: { x: 2, y: 1, z: 9 } },
      prompt: { key: "ui.prompt.convert", vars: { name: "button cap spores" } },
    });
    expect(use(world(), spores).use?.action).not.toMatchObject({ verb: "convert" });
  });

  test("a seed names its seasons, and says when it would rest", () => {
    const seeds = stack("item.turnip_seeds", 3);
    const grass = world();
    const field: AimWorld = {
      ...grass,
      grid: setBlocks(grass.grid, [
        { x: 3, y: 3, z: 8, block: lookups.blockTable.numberOf("block.farmland") },
      ]),
    };
    const now = use(field, seeds);
    expect(now.use?.reject).toBeNull();
    expect(now.use?.prompt).toEqual({
      key: "ui.prompt.plantSeasons",
      vars: { seasons: "Spring, Autumn" },
    });
    expect(now.note).toBeNull();
    expect(use(field, seeds, SUMMER).note).toEqual({
      key: "ui.note.willRest",
      vars: { season: "Autumn" },
    });
    // Not where it could not be planted anyway.
    expect(use(grass, seeds, SUMMER).note).toBeNull();
    expect(use(world(), PLANKS).use?.prompt).toEqual({ key: "ui.prompt.place" });
  });

  test("a resting crop says when it wakes, whatever is in hand", () => {
    const resting = crop({ stage: 2, thirsty: false, rest: 400 });
    expect(use(resting, null, SUMMER).note).toEqual({
      key: "ui.note.resting",
      vars: { season: "Autumn" },
    });
    expect(use(crop({ stage: 2, thirsty: false }), null, SUMMER).note).toBeNull();
    // With the day known, it says how far off (issue #166): day 30 is summer's second.
    const per = balance.time.daysPerSeason;
    const day = per + 2;
    expect(resolve(resting, { ...actor(null), season: SUMMER, day }, GRASS).note).toEqual({
      key: "ui.note.restingDays",
      vars: { season: "Autumn", days: per - 1 },
    });
    expect(daysUntilSeason(lookups, "season.autumn", day)).toBe(per - 1);
    expect(daysUntilSeason(lookups, SPRING, day)).toBe(3 * per - 1);
    expect(daysUntilSeason(lookups, SUMMER, day)).toBe(0);
    expect(nextSeasonOf(lookups, [SPRING], "season.winter")).toBe(SPRING);
    expect(nextSeasonOf(lookups, [SPRING], SPRING)).toBe(SPRING);
  });
});

describe("fishing (6.8)", () => {
  const rod = stack("item.wood_rod");
  const pond = (): AimWorld => {
    const base = world();
    return {
      ...base,
      grid: setBlocks(base.grid, [
        { x: 3, y: 3, z: 8, block: lookups.blockTable.numberOf("block.water") },
      ]),
    };
  };

  test("the Seed Sling and the Ember Lantern fire from the use button where nothing else is aimed at", () => {
    const sling = { ...actor(stack("item.seed_sling")), slot: 2 };
    expect(resolve(world(), sling, GRASS).use).toMatchObject({
      action: { kind: "fire", slot: 2 },
      reject: null,
      prompt: { key: "ui.prompt.sling" },
    });
    const lantern = { ...actor(stack("item.ember_lantern")), slot: 0 };
    expect(resolve(world(), lantern, { kind: "sky", x: 9, py: 40 }).use).toMatchObject({
      action: { kind: "fire", slot: 0 },
      prompt: { key: "ui.prompt.lantern" },
    });
    // Without a known slot (or another tool in hand) nothing fires.
    expect(resolve(world(), actor(stack("item.seed_sling")), GRASS).use).toBeNull();
    expect(resolve(world(), { ...actor(PLANKS), slot: 1 }, GRASS).use?.action.kind).not.toBe(
      "fire",
    );
  });

  test("a brew in hand is drunk or thrown, and a cauldron being stirred takes another stir (D-254)", () => {
    expect(
      resolve(world(), { ...actor(stack("item.potion_swiftness")), slot: 1 }, GRASS).use,
    ).toMatchObject({
      action: { kind: "fire", slot: 1 },
      prompt: { key: "ui.prompt.drink" },
    });
    expect(
      resolve(world(), { ...actor(stack("item.splash_mending")), slot: 1 }, GRASS).use,
    ).toMatchObject({
      action: { kind: "fire", slot: 1 },
      prompt: { key: "ui.prompt.throwBrew" },
    });
    expect(
      resolve(world(standing("te.cauldron", { brew: { stirs: 2 } })), actor(null), GRASS).use,
    ).toMatchObject({
      action: { kind: "interact", verb: "work", cell: { x: 3, y: 3, z: 9 } },
      prompt: { key: "ui.prompt.stir" },
    });
    expect(resolve(world(standing("te.cauldron")), actor(null), GRASS).use?.action).toMatchObject({
      kind: "interact",
      verb: "open",
    });
  });

  test("the calling tools on the use button: the wrench turns, the bell rings, the knife reaches (D-245)", () => {
    const wrench = stack("item.wrench");
    expect(resolve(world(standing("te.belt")), actor(wrench), GRASS).use).toMatchObject({
      action: { kind: "interact", verb: "turn", cell: { x: 3, y: 3, z: 9 } },
      reject: null,
      prompt: { key: "ui.prompt.turn" },
    });
    // With nothing that turns, the wrench leaves the hand's other uses alone.
    expect(resolve(world(), actor(wrench), GRASS).use?.action).not.toMatchObject({ verb: "turn" });

    const bell = { ...actor(stack("item.shepherds_bell")), slot: 1 };
    expect(resolve(world(), bell, GRASS).use).toMatchObject({
      action: { kind: "fire", slot: 1 },
      prompt: { key: "ui.prompt.bell" },
    });

    const far = { x: 12.5, y: 12.5, h: 18 };
    const pot = world(standing("te.pot"));
    expect(resolve(pot, actor(null, far), GRASS).use?.reject).toBe("too_far");
    expect(resolve(pot, { ...actor(null, far), knife: true }, GRASS).use).toMatchObject({
      action: { kind: "interact", verb: "open" },
      reject: null,
    });
  });

  test("the wrench lifts a machine whole on the break button, and only a machine (D-262, D-264)", () => {
    const wrench = stack("item.wrench");
    const machine = world(
      standing("te.pulverizer", { processor: { working: false, hasOutput: true } }),
    );
    const lifted = resolve(machine, actor(wrench), GRASS);
    expect(lifted.break).toMatchObject({ cell: { x: 3, y: 3, z: 9 }, lift: true, reject: null });
    expect(lifted.note).toEqual({ key: "ui.note.lift" });
    // Out of reach it says so, and with an empty hand the machine breaks as before.
    const far = { x: 12.5, y: 12.5, h: 18 };
    expect(resolve(machine, actor(wrench, far), GRASS).break?.reject).toBe("too_far");
    expect(resolve(machine, actor(), GRASS).break?.lift).toBeUndefined();
    // A warded door is never worked by hand, and says it opens by itself.
    const warded = world(standing("te.warded_door", { door: { open: false } }));
    expect(resolve(warded, actor(), GRASS).use).toBeNull();
    expect(resolve(warded, actor(), GRASS).note).toEqual({ key: "ui.note.warded" });
    // A chest is not a machine: the wrench breaks it like anything else.
    expect(
      resolve(world(standing("te.wood_chest")), actor(wrench), GRASS).break?.lift,
    ).toBeUndefined();
  });

  test("the Works answer the use button: a crank turns, a handle pulls, a switch flips, a zipline rides", () => {
    const at = { action: { kind: "interact", cell: { x: 3, y: 3, z: 9 } }, reject: null };
    expect(resolve(world(standing("te.hand_crank")), actor(), GRASS).use).toMatchObject({
      ...at,
      action: { ...at.action, verb: "work" },
      prompt: { key: "ui.prompt.crank" },
    });
    expect(resolve(world(standing("te.handle")), actor(), GRASS).use).toMatchObject({
      action: { verb: "pull" },
      prompt: { key: "ui.prompt.pull" },
    });
    const junction = (branch: boolean) =>
      resolve(world(standing("te.track_junction", { facing: "e", branch })), actor(), GRASS).use;
    expect(junction(false)).toMatchObject({
      action: { verb: "activate" },
      prompt: { key: "ui.prompt.switchBranch" },
    });
    expect(junction(true)?.prompt.key).toBe("ui.prompt.switchStraight");
    expect(resolve(world(standing("te.zipline_post")), actor(), GRASS).use).toMatchObject({
      action: { verb: "ride" },
      prompt: { key: "ui.prompt.zipline" },
    });
  });

  test("glue in hand glues the piece on a top or the block pointed at, or takes it off again", () => {
    const glue = actor(stack("item.glue"));
    // A bare top: the block itself.
    expect(resolve(world(), glue, GRASS).use).toMatchObject({
      action: { kind: "interact", verb: "glue", cell: { x: 3, y: 3, z: 8 } },
      prompt: { key: "ui.prompt.glue" },
    });
    // A piece standing on it is glued in its place.
    expect(resolve(world(standing("te.hand_crank")), glue, GRASS).use?.action).toMatchObject({
      cell: { x: 3, y: 3, z: 9 },
    });
    // A cell some base already holds loses its glue.
    const piston = {
      def: "te.piston",
      x: 4,
      y: 3,
      z: 9,
      state: { facing: "w" as const, contraption: { glued: [{ x: 3, y: 3, z: 8 }], out: 0 } },
    };
    expect(resolve(world(piston), glue, GRASS).use?.prompt.key).toBe("ui.prompt.unglue");
    expect(resolve(world(), glue, { kind: "sky", x: 9, py: 40 }).use).toBeNull();
  });

  test("a spool picks a connector, then strings, cuts or refuses the second (6.2)", () => {
    const spool = actor(stack("item.copper_spool"));
    const first = standing("te.copper_connector");
    // On a pole, the connector on top of it is the one picked.
    const pole = { ...standing("te.wood_pole"), x: 2, y: 3, z: 9 };
    const top = { ...standing("te.copper_connector"), x: 2, y: 3, z: 10 };
    const w = world(first, pole, top);
    expect(resolve(w, spool, GRASS).use).toMatchObject({
      action: { kind: "wire", from: null, cell: { x: 3, y: 3, z: 9 } },
      prompt: { key: "ui.prompt.wireFrom" },
    });
    const holding = { ...spool, wireFrom: { x: 3, y: 3, z: 9 } };
    const onPole: Pick = { kind: "top", x: 2, y: 3, z: 8 };
    expect(resolve(w, holding, onPole).use).toMatchObject({
      action: { kind: "wire", from: { x: 3, y: 3, z: 9 }, cell: { x: 2, y: 3, z: 10 } },
      reject: null,
      prompt: { key: "ui.prompt.wireTo" },
    });
    // The same connector again lets go.
    expect(resolve(w, holding, GRASS).use?.prompt.key).toBe("ui.prompt.wireCancel");
    // A wire already there is cut.
    const wired = { ...first, state: { wires: [{ x: 2, y: 3, z: 10 }] } };
    expect(resolve(world(wired, pole, top), holding, onPole).use?.prompt.key).toBe(
      "ui.prompt.wireCut",
    );
    // An iron spool does not string copper.
    const iron = { ...holding, held: stack("item.iron_spool") };
    expect(resolve(w, iron, onPole).use?.reject).toBe("wrong_tier");
    // Nothing to do with a spool on plain ground.
    expect(resolve(world(), spool, GRASS).use).toBeNull();
  });

  test("a rod casts into water and off the edge, and nowhere else", () => {
    expect(resolve(pond(), actor(rod), GRASS).use).toMatchObject({
      action: { kind: "cast", cell: { x: 3, y: 3, z: 8 } },
      reject: null,
      prompt: { key: "ui.prompt.cast" },
    });
    expect(resolve(world(), actor(rod), { kind: "sky", x: 5, py: -44 }).use).toMatchObject({
      action: { kind: "cast" },
      reject: null,
    });
    expect(resolve(world(), actor(rod), GRASS).use?.action.kind).not.toBe("cast");
  });

  test("too far a cast is refused before it is sent", () => {
    const far = { x: 3.5, y: 3.5 + balance.fishing.castRange + 2, h: 18 };
    expect(resolve(pond(), actor(rod, far), GRASS).use?.reject).toBe("too_far");
  });

  test("a line that is out takes the button: reel in, hook, tap", () => {
    const at = { x: 3, y: 3, z: 8 };
    const holding = (state: "waiting" | "bite" | "reeling") => ({
      ...actor(rod),
      line: { state, at },
    });
    const use = (state: "waiting" | "bite" | "reeling") =>
      resolve(pond(), holding(state), TRUNK).use?.action;
    expect(use("waiting")).toEqual({ kind: "reel", input: "cancel", cell: at });
    expect(use("bite")).toEqual({ kind: "reel", input: "hook", cell: at });
    expect(use("reeling")).toEqual({ kind: "reel", input: "tap", cell: at });
  });
});

describe("chests and drawers (6.11)", () => {
  const AT = GRASS;

  test("a kit upgrades the chest it names, and another chest says why not", () => {
    const kit = actor(stack("item.copper_chest_kit"));
    const wood = world(standing("te.wood_chest"));
    expect(resolve(wood, kit, AT).use).toMatchObject({
      action: { kind: "interact", verb: "upgrade" },
      reject: null,
    });
    const iron = world(standing("te.iron_chest"));
    expect(resolve(iron, kit, AT).use).toMatchObject({
      action: { verb: "upgrade" },
      reject: "kit_tier",
    });
  });

  test("a drawer takes its item in hand, says no to others and gives a stack to an empty hand", () => {
    const empty = world(standing("te.drawer", { drawer: { item: null, count: 0 } }));
    expect(resolve(empty, actor(), AT).use).toBeNull();
    expect(resolve(empty, actor(stack("item.dirt", 5)), AT).use).toMatchObject({
      action: { verb: "store" },
      reject: null,
    });
    const dirt = world(standing("te.drawer", { drawer: { item: "item.dirt", count: 70 } }));
    expect(resolve(dirt, actor(stack("item.twig")), AT).use?.reject).toBe("drawer_other");
    expect(resolve(dirt, actor(), AT).use).toMatchObject({
      action: { verb: "take" },
      prompt: { key: "ui.prompt.drawerTake", vars: { count: 70 } },
    });
  });
});

const AT_MUSEUM = GRASS;

describe("the museum in the aim (v0.8, 5.10)", () => {
  test("a display takes a thing of its wing, says why not, and gives back what it shows", () => {
    const pedestal = world(standing("te.museum_pedestal"));
    expect(resolve(pedestal, actor(stack("item.turnip")), AT_MUSEUM).use).toMatchObject({
      action: { kind: "interact", verb: "donate" },
      reject: "locked",
    });
    const open = { ...pedestal, flags: ["project.museum"] };
    expect(resolve(open, actor(stack("item.turnip")), AT_MUSEUM).use?.reject).toBeNull();
    expect(resolve(open, actor(stack("item.pond_minnow")), AT_MUSEUM).use?.reject).toBe(
      "wrong_target",
    );
    const has = { ...open, museum: ["item.turnip"] };
    expect(resolve(has, actor(stack("item.turnip")), AT_MUSEUM).use?.reject).toBe("museum_has");
    const shows = {
      ...world(standing("te.museum_pedestal", { display: { item: "item.turnip" } })),
      flags: ["project.museum"],
    };
    expect(resolve(shows, actor(), AT_MUSEUM).use).toMatchObject({
      action: { verb: "take" },
      prompt: { key: "ui.prompt.museumTake" },
    });
  });
});

describe("the town in the aim (v0.4, row 11)", () => {
  test("a notice board opens its screen, a site takes what is held, a locker opens our own", () => {
    expect(resolve(world(standing("te.notice_board")), actor(), GRASS).use).toMatchObject({
      action: { kind: "board", cell: { x: 3, y: 3, z: 9 } },
      prompt: { key: "ui.prompt.board" },
    });
    const site = world(standing("te.project_site"));
    expect(resolve(site, actor(), GRASS).use).toBeNull();
    expect(resolve(site, actor(PLANKS), GRASS).use?.action).toMatchObject({
      kind: "interact",
      verb: "donate",
    });
    expect(resolve(world(standing("te.locker")), actor(), GRASS).use?.action).toMatchObject({
      kind: "interact",
      verb: "open",
    });
  });

  test("a sign and a mirror open their screens, a dye in hand dyes a piece (D-135)", () => {
    expect(resolve(world(standing("te.sign")), actor(), GRASS).use).toMatchObject({
      action: { kind: "sign", cell: { x: 3, y: 3, z: 9 } },
      prompt: { key: "ui.prompt.sign" },
    });
    expect(resolve(world(standing("te.mirror")), actor(), GRASS).use?.action).toMatchObject({
      kind: "mirror",
    });
    const chair = world(standing("te.puff_chair"));
    expect(resolve(chair, actor(stack("item.dye_blue")), GRASS).use?.action).toMatchObject({
      kind: "interact",
      verb: "dye",
    });
    // With no dye in hand, a chair is still a seat.
    expect(resolve(chair, actor(), GRASS).use?.action).toMatchObject({ verb: "sit" });
  });

  test("a house kit in hand shows its footprint, turned, with the cells already taken", () => {
    const w = world(standing("te.wood_chest"));
    const kit = { ...actor(stack("item.kit_cottage")), slot: 4 };
    const use = resolve(w, kit, { kind: "top", x: 1, y: 1, z: 8 }).use;
    if (use?.action.kind !== "structure") throw new Error("no ghost");
    expect(use.action).toMatchObject({ slot: 4, project: null, rotation: 0 });
    // A 7 by 7 room: its footprint is 49 ground cells, and the chest's cell is taken.
    expect(use.action.footprint).toHaveLength(49);
    expect(use.action.footprint.find((cell) => cell.x === 3 && cell.y === 3)?.ok).toBe(false);
    const turned = resolve(w, { ...kit, turn: 1 }, { kind: "top", x: 1, y: 1, z: 8 }).use;
    if (turned?.action.kind !== "structure") throw new Error("no ghost");
    expect(turned.action.rotation).toBe(1);
    // A quarter turn clockwise sends the room to the left of the origin.
    expect(Math.min(...turned.action.footprint.map((cell) => cell.x))).toBe(-5);
  });

  test("a project's site must stand on an empty cell", () => {
    const placing = { ...actor(), placing: "project.town_hearth" };
    const use = resolve(world(), placing, GRASS).use;
    expect(use?.action).toMatchObject({ kind: "structure", project: "project.town_hearth" });
    expect(use?.prompt.key).toBe("ui.prompt.placeProject");
  });

  test("a job's site and chest are picked by what they are, from any distance (6.7)", () => {
    const far = { x: 30.5, y: 30.5, h: 18 };
    const field = { ...actor(null, far), assigning: { kind: "field", step: "site" as const } };
    // Grass is no farmland.
    expect(resolve(world(), field, GRASS).use?.reject).toBe("wrong_target");
    const chest = { ...actor(null, far), assigning: { kind: "field", step: "chest" as const } };
    expect(resolve(world(standing("te.wood_chest")), chest, GRASS).use).toMatchObject({
      action: { kind: "jobPick", cell: { x: 3, y: 3, z: 9 } },
      reject: null,
    });
  });
});

describe("animal baskets (5.9, D-137)", () => {
  test("a basket in hand is set down on the floor aimed at; the host checks the barn", () => {
    const target = resolve(world(), actor(stack("item.clucker_basket")), GRASS).use;
    expect(target).toMatchObject({
      action: { kind: "place", cell: { x: 3, y: 3, z: 9 } },
      reject: null,
      prompt: { key: "ui.prompt.setDown" },
    });
  });
});

describe("item and fluid lines in the aim (v0.6, row 9)", () => {
  test("a duct and an extractor open their screen, a valve opens and shuts", () => {
    for (const def of ["te.item_duct", "te.filter_duct", "te.extractor"]) {
      expect(resolve(world(standing(def)), actor(), GRASS).use).toMatchObject({
        action: { kind: "duct", cell: { x: 3, y: 3, z: 9 } },
        prompt: { key: "ui.prompt.duct" },
      });
    }
    expect(resolve(world(standing("te.valve")), actor(), GRASS).use).toMatchObject({
      action: { kind: "interact", verb: "toggle" },
      prompt: { key: "ui.prompt.valveShut" },
    });
    expect(
      resolve(world(standing("te.valve", { valveShut: true })), actor(), GRASS).use?.prompt,
    ).toEqual({ key: "ui.prompt.valveOpen" });
  });
});

describe("signal pieces in the aim (v0.6, row 11)", () => {
  test("a lever flips, a button presses, a gate with settings opens them, wire says nothing", () => {
    expect(resolve(world(standing("te.lever")), actor(), GRASS).use).toMatchObject({
      action: { kind: "interact", verb: "toggle" },
      prompt: { key: "ui.prompt.leverOn" },
    });
    expect(
      resolve(world(standing("te.lever", { signal: 15 })), actor(), GRASS).use?.prompt,
    ).toEqual({ key: "ui.prompt.leverOff" });
    expect(resolve(world(standing("te.button")), actor(), GRASS).use?.prompt).toEqual({
      key: "ui.prompt.button",
    });
    for (const def of ["te.timer_gate", "te.clock_sensor", "te.note_block"]) {
      expect(resolve(world(standing(def)), actor(), GRASS).use).toMatchObject({
        action: { kind: "signal", cell: { x: 3, y: 3, z: 9 } },
        prompt: { key: "ui.prompt.signal" },
      });
    }
    expect(resolve(world(standing("te.signal_wire")), actor(), GRASS).use).toBeNull();
  });

  test("the probe in hand reads any signal piece", () => {
    expect(
      resolve(world(standing("te.signal_wire")), actor(stack("item.probe")), GRASS).use,
    ).toMatchObject({
      action: { kind: "probe", cell: { x: 3, y: 3, z: 9 } },
      prompt: { key: "ui.prompt.probe" },
    });
  });
});

describe("rails in the aim (v0.6, row 14)", () => {
  test("a station opens its sign, and a cart in hand is set down on it instead", () => {
    for (const def of ["te.station", "te.charging_station"]) {
      expect(resolve(world(standing(def)), actor(), GRASS).use).toMatchObject({
        action: { kind: "railStation", cell: { x: 3, y: 3, z: 9 } },
        prompt: { key: "ui.prompt.station" },
      });
      expect(
        resolve(world(standing(def)), actor(stack("item.spark_engine_cart")), GRASS).use,
      ).toMatchObject({
        action: { kind: "place", cell: { x: 3, y: 3, z: 9 } },
        prompt: { key: "ui.prompt.setDown" },
      });
    }
  });
});

describe("Florabinding in the aim (v0.7, row 4)", () => {
  const wand = actor(stack("item.tending_wand"));
  const spreader = standing("te.copper_spreader");
  const pool = { ...standing("te.stone_pool"), x: 6, y: 3 };
  const onPool: Pick = { kind: "top", x: 6, y: 3, z: 8 };

  test("the wand picks a spreader, then binds it, frees it or is refused (12)", () => {
    const w = world(spreader, pool);
    expect(resolve(w, wand, GRASS).use).toMatchObject({
      action: { kind: "bind", from: null, cell: { x: 3, y: 3, z: 9 } },
      prompt: { key: "ui.prompt.bindFrom" },
    });
    const holding = { ...wand, bindFrom: { x: 3, y: 3, z: 9 } };
    expect(resolve(w, holding, onPool).use).toMatchObject({
      action: { kind: "bind", from: { x: 3, y: 3, z: 9 }, cell: { x: 6, y: 3, z: 9 } },
      reject: null,
      prompt: { key: "ui.prompt.bindTo" },
    });
    // The spreader again lets it go; the pool it is bound to frees it.
    expect(resolve(w, holding, GRASS).use?.prompt.key).toBe("ui.prompt.bindCancel");
    const bound = { ...spreader, state: { bound: { x: 6, y: 3, z: 9 } } };
    expect(resolve(world(bound, pool), holding, onPool).use?.prompt.key).toBe("ui.prompt.bindFree");
    // A wall between them, as the host refuses it.
    const blocker = { ...standing("te.copper_spreader"), x: 5, y: 3 };
    expect(resolve(world(spreader, pool, blocker), holding, onPool).use?.reject).toBe("no_line");
    // Past its span of 12.
    const far = { ...pool, x: 16 };
    const onFar: Pick = { kind: "top", x: 16, y: 3, z: 8 };
    expect(resolve(world(spreader, far), holding, onFar).use?.reject).toBe("too_far");
  });

  test("first, only a spreader is picked: a pool still opens its recipes", () => {
    expect(resolve(world(pool), wand, onPool).use?.action.kind).toBe("station");
    expect(resolve(world(), wand, GRASS).use).toBeNull();
  });

  test("the pollen brush brushes a flower once until it is next picked (D-250)", () => {
    const brush = actor(stack("item.pollen_brush"));
    const flower = standing("te.flower_daisy", { growable: { stage: 1, thirsty: false } });
    expect(resolve(world(flower), brush, GRASS).use).toMatchObject({
      action: { kind: "interact", verb: "brush", cell: { x: 3, y: 3, z: 9 } },
      reject: null,
      prompt: { key: "ui.prompt.brush" },
    });
    const brushed = standing("te.flower_daisy", {
      growable: { stage: 1, thirsty: false, brushed: true },
    });
    expect(resolve(world(brushed), brush, GRASS).use?.reject).toBe("already_claimed");
    // And on a crop, for crop sticks (v0.8, 5.1).
    const crop = standing("te.crop_turnip", { growable: { stage: 1, thirsty: false } });
    expect(resolve(world(crop), brush, GRASS).use?.action).toMatchObject({ verb: "brush" });
  });

  test("the cutting board slices with a knife in the bag, then minces (v0.8, call 33)", () => {
    const board = standing("te.cutting_board", {});
    const carrot = stack("item.carrot");
    expect(resolve(world(board), { ...actor(carrot), slicer: true }, GRASS).use).toMatchObject({
      action: { kind: "interact", verb: "work" },
      reject: null,
      prompt: { key: "ui.prompt.prep" },
    });
    expect(resolve(world(board), actor(carrot), GRASS).use?.reject).toBe("missing");
    const sliced = { ...carrot, inst: { stars: 1 as const, prep: "sliced" as const } };
    expect(
      resolve(world(board), { ...actor(sliced), slicer: true }, GRASS).use?.prompt,
    ).toMatchObject({
      key: "ui.prompt.mince",
    });
  });
  test("the Analyzer reads seeds in hand, and a charm settles on a crop once (v0.8, 5.1)", () => {
    const analyzer = standing("te.analyzer", {});
    expect(resolve(world(analyzer), actor(stack("item.turnip_seeds")), GRASS).use).toMatchObject({
      action: { kind: "interact", verb: "work" },
      prompt: { key: "ui.prompt.analyze" },
    });
    const charm = actor(stack("item.heirloom_charm"));
    const crop = standing("te.crop_turnip", { growable: { stage: 1, thirsty: false } });
    expect(resolve(world(crop), charm, GRASS).use).toMatchObject({
      action: { kind: "interact", verb: "charm" },
      reject: null,
    });
    const charmed = standing("te.crop_turnip", {
      growable: { stage: 1, thirsty: false, charmed: true },
    });
    expect(resolve(world(charmed), charm, GRASS).use?.reject).toBe("already_claimed");
  });
});

describe("the lens and the Research Desk (v0.7, 11.1, 12, D-257)", () => {
  const lens = actor(stack("item.lens_of_inquiry"));
  test("the lens scans the grass top it points at, with its aspects, past the hand", () => {
    const use = resolve(world(), lens, GRASS).use;
    expect(use?.action).toEqual({ kind: "interact", verb: "scan", cell: { x: 3, y: 3, z: 8 } });
    expect(use?.reject).toBeNull();
    expect(use?.prompt.key).toBe("ui.prompt.scan");
    expect(String(use?.prompt.vars?.["aspects"])).toMatch(/\d/);
  });
  test("a piece standing on the top is read before the block, and a creature before both", () => {
    const desk = standing("te.research_desk");
    expect(resolve(world(desk), lens, GRASS).use?.action).toMatchObject({
      verb: "scan",
      cell: { x: 3, y: 3, z: 9 },
    });
    const withCreature = { ...lens, standingOn: () => "creature.moss_mite" };
    const use = resolve(world(), withCreature, GRASS).use;
    expect(use?.prompt.vars?.["name"]).not.toBe("Grass");
  });
  test("a thing scanned already says so, and too far is too far", () => {
    const grass = resolve(world(), lens, GRASS).use;
    const id = "block.grass";
    const again = resolve(world(), { ...lens, scanned: [id] }, GRASS).use;
    expect(grass?.reject).toBeNull();
    expect(again?.reject).toBe("already_known");
    const far = { ...lens, body: { x: 30.5, y: 30.5, h: 18 } };
    expect(resolve(world(), far, GRASS).use?.reject).toBe("too_far");
  });
  test("with the lens's still entry known it says how many phials a thing stills to", () => {
    const use = resolve(world(), { ...lens, known: ["research.lens_distilling"] }, GRASS).use;
    expect(use?.prompt.key).toBe("ui.prompt.scanStill");
    expect(Number(use?.prompt.vars?.["phials"])).toBeGreaterThan(0);
  });
  test("a Research Desk opens the Field Journal", () => {
    const use = resolve(world(standing("te.research_desk")), actor(), GRASS).use;
    expect(use?.action).toEqual({ kind: "desk", cell: { x: 3, y: 3, z: 9 } });
  });
});

describe("jars and the scrying lens (v0.7, 11.1, D-258)", () => {
  const stonePhial = actor(stack("item.phial_stone", 10));
  test("a phial goes into an empty jar or one of its aspect, never another", () => {
    const empty = world(standing("te.aspect_jar"));
    expect(resolve(empty, stonePhial, GRASS).use).toMatchObject({
      action: { kind: "interact", verb: "store" },
      reject: null,
    });
    const stone = world(standing("te.aspect_jar", { jar: { aspect: "aspect.stone", count: 4 } }));
    expect(resolve(stone, stonePhial, GRASS).use?.reject).toBeNull();
    const water = world(standing("te.aspect_jar", { jar: { aspect: "aspect.water", count: 4 } }));
    expect(resolve(water, stonePhial, GRASS).use?.reject).toBe("drawer_other");
    const full = world(standing("te.aspect_jar", { jar: { aspect: "aspect.stone", count: 256 } }));
    expect(resolve(full, stonePhial, GRASS).use?.reject).toBe("drawer_full");
  });
  test("an empty hand takes a stack of phials out, and an empty jar has nothing to give", () => {
    const stone = world(standing("te.aspect_jar", { jar: { aspect: "aspect.stone", count: 4 } }));
    expect(resolve(stone, actor(), GRASS).use).toMatchObject({
      action: { kind: "interact", verb: "take" },
      prompt: { key: "ui.prompt.jarTake", vars: { count: 4 } },
    });
    expect(resolve(world(standing("te.aspect_jar")), actor(), GRASS).use).toBeNull();
  });
  test("the Alembic opens as a machine, as every auto processor does", () => {
    const alembic = standing("te.alembic");
    expect(resolve(world(alembic), actor(), GRASS).use?.action).toMatchObject({
      kind: "interact",
      verb: "open",
    });
  });
  test("the scrying lens reads a running infusion's instability and opens the altar", () => {
    const scrying = actor(stack("item.scrying_lens"));
    const altar = standing("te.ritual_altar", {
      ritual: { recipe: "recipe.ritual_thaumium", left: 8, paused: false, instability: 1.44 },
    });
    expect(resolve(world(altar), scrying, GRASS).use).toMatchObject({
      action: { kind: "interact", verb: "open", cell: { x: 3, y: 3, z: 9 } },
      prompt: { key: "ui.prompt.scry", vars: { value: 1.4 } },
    });
    // The Lens of Inquiry only scans it.
    const inquiry = actor(stack("item.lens_of_inquiry"));
    expect(resolve(world(altar), inquiry, GRASS).use?.action).toMatchObject({ verb: "scan" });
  });
});

describe("Wisteria Reach's pieces in the aim (v0.7, row 12, D-268)", () => {
  const sling = actor(stack("item.phial_sling"));
  test("a well loads the Phial Sling in hand, or gives an empty hand a phial", () => {
    const well = world(standing("te.aspect_well", { fixture: { look: null } }));
    expect(resolve(well, sling, GRASS).use).toMatchObject({
      action: { kind: "interact", verb: "activate" },
      prompt: { key: "ui.prompt.loadSling" },
    });
    expect(resolve(well, actor(), GRASS).use?.prompt).toEqual({ key: "ui.prompt.drawPhial" });
    expect(resolve(well, actor(PLANKS), GRASS).use).toBeNull();
  });
  test("a shut lock opens to a phial in hand and to nothing else; an open one asks nothing", () => {
    const shut = world(standing("te.aspect_lock", { fixture: { look: null } }));
    expect(resolve(shut, actor(stack("item.phial_stone")), GRASS).use).toMatchObject({
      action: { kind: "interact", verb: "activate" },
      prompt: { key: "ui.prompt.openLock" },
    });
    expect(resolve(shut, actor(), GRASS).use).toBeNull();
    const open = world(standing("te.aspect_lock", { fixture: { look: "open" } }));
    expect(resolve(open, actor(stack("item.phial_stone")), GRASS).use).toBeNull();
  });
  test("a reagent shelf gives a reagent, and a brew room's cauldron opens as a cauldron", () => {
    const shelf = world(standing("te.reagent_shelf", { fixture: { look: null } }));
    expect(resolve(shelf, actor(), GRASS).use?.prompt).toEqual({ key: "ui.prompt.reagent" });
    const cauldron = world(standing("te.reach_cauldron", { fixture: { look: null } }));
    expect(resolve(cauldron, actor(), GRASS).use?.action).toMatchObject({ verb: "open" });
  });
});

describe("Starwatch's pieces (v0.9, row 16, D-371)", () => {
  test("a stalled golem is wound, and a walked one asks nothing", () => {
    const golem = world(standing("te.stalled_golem", { fixture: { look: null } }));
    expect(resolve(golem, actor(), GRASS).use).toMatchObject({
      action: { kind: "interact", verb: "activate" },
      prompt: { key: "ui.prompt.windGolem" },
    });
    const done = world(standing("te.stalled_golem", { fixture: { look: "done" } }));
    expect(resolve(done, actor(), GRASS).use).toBeNull();
  });
  test("a valve says which way it turns, a gear turns, a mirror is a mirror", () => {
    const shut = world(standing("te.sap_valve", { fixture: { look: null } }));
    expect(resolve(shut, actor(), GRASS).use?.prompt).toEqual({ key: "ui.prompt.openValve" });
    const open = world(standing("te.sap_valve", { fixture: { look: "open" } }));
    expect(resolve(open, actor(), GRASS).use?.prompt).toEqual({ key: "ui.prompt.shutValve" });
    const gear = world(standing("te.clock_gear", { fixture: { look: "e" } }));
    expect(resolve(gear, actor(), GRASS).use?.prompt).toEqual({ key: "ui.prompt.turnGear" });
    const mirror = world(standing("te.star_mirror", { fixture: { look: null } }));
    expect(resolve(mirror, actor(), GRASS).use?.prompt).toEqual({ key: "ui.prompt.turnMirror" });
  });
  test("a sap spring fills an empty bucket and nothing else", () => {
    const spring = world(standing("te.sap_spring", { fixture: { look: null } }));
    expect(resolve(spring, actor(stack("item.wood_bucket")), GRASS).use?.prompt).toEqual({
      key: "ui.prompt.drawSap",
    });
    expect(resolve(spring, actor(), GRASS).use).toBeNull();
  });
  test("a trace plate opens its board until it is traced", () => {
    const plate = world(standing("te.trace_plate", { fixture: { look: null } }));
    expect(resolve(plate, actor(), GRASS).use).toMatchObject({
      action: { kind: "stargaze" },
      prompt: { key: "ui.prompt.tracePlate" },
    });
    const traced = world(standing("te.trace_plate", { fixture: { look: "traced" } }));
    expect(resolve(traced, actor(), GRASS).use).toBeNull();
  });
});

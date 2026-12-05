import { balance } from "@azalea/content";
import { describe, expect, test } from "vitest";
import { HOME, World, stacks } from "../testing/game";
import type { Box } from "../testing/zones";
import type { FoundryState, ItemStack, TileEntity } from "../world/tileEntities";
import { turned } from "./foundry";
import type { Cell, InteractVerb } from "./state";

/**
 * The Foundry of v0.3 stage A (docs/24-milestone-v0.3-spec.md, 6.2):
 * acceptance tests 95 to 98. The controller stands at (4, 4, 9) on a 9x9
 * lawn at layer 8, with its floor of foundry bricks below the ring. The ring
 * has a drain on one side and a faucet in the middle of the far wall. One
 * wall is left out, so the player's placing it is what forms the Foundry.
 */

const C = { x: 4, y: 4, z: 9 } as const;
const rules = balance.foundry;
const one = (item: string, count = 1): ItemStack => ({ item, count });
const bucket = (item: string, charges: number): ItemStack => ({
  item,
  count: 1,
  inst: { charges },
});
const interact = (verb: InteractVerb, cell: Cell) => ({ type: "interact" as const, verb, ...cell });

/** A cell of the pattern, offset from the controller in one turn. */
const cellAt = (dx: number, dy: number, dz: number, rotation: number): Cell => {
  const [x, y] = turned(dx, dy, rotation);
  return { x: C.x + x, y: C.y + y, z: C.z + dz };
};

const RING = [-2, -1, 0].flatMap((dy) => [-1, 0, 1].map((dx) => [dx, dy] as const));
const DRAIN = [1, -1] as const;
const FAUCET = [0, -2] as const;
const LEFT_OUT = [-1, -1] as const;
/** Where a casting table stands: just outside the faucet. */
const TABLE = [0, -3] as const;

interface Options {
  rotation?: number;
  /** Leave the last wall out, so placing it forms the Foundry. */
  open?: boolean;
  table?: boolean;
  basin?: boolean;
  items?: readonly ItemStack[];
}

function foundry({ rotation = 0, open = true, table, basin, items = [] }: Options = {}): World {
  const boxes: Box[] = [{ block: "block.grass", from: [0, 0, 8], to: [8, 8, 8] }];
  const entities: { def: string; at: readonly [number, number, number] }[] = [
    { def: "te.foundry", at: [C.x, C.y, C.z] },
  ];
  for (const [dx, dy] of RING) {
    const floor = cellAt(dx, dy, -1, rotation);
    boxes.push({ block: "block.foundry_brick", from: [floor.x, floor.y, floor.z] });
    if ((dx === 0 && dy === 0) || (dx === 0 && dy === -1)) continue;
    const wall = cellAt(dx, dy, 0, rotation);
    if (dx === DRAIN[0] && dy === DRAIN[1]) {
      entities.push({ def: "te.foundry_drain", at: [wall.x, wall.y, wall.z] });
    } else if (dx === FAUCET[0] && dy === FAUCET[1]) {
      entities.push({ def: "te.foundry_faucet", at: [wall.x, wall.y, wall.z] });
    } else if (!(open && dx === LEFT_OUT[0] && dy === LEFT_OUT[1])) {
      boxes.push({ block: "block.foundry_brick", from: [wall.x, wall.y, wall.z] });
    }
  }
  const cast = cellAt(TABLE[0], TABLE[1], 0, rotation);
  if (table) entities.push({ def: "te.casting_table", at: [cast.x, cast.y, cast.z] });
  if (basin) entities.push({ def: "te.casting_basin", at: [cast.x, cast.y, cast.z] });
  const world = World.of(boxes, entities);
  world.state = { ...world.state, flags: { "bloom.1": true } };
  // The player stands just outside the controller.
  const [px, py] = turned(0, 1, rotation);
  return world.join("a", C.x + px + 0.5, C.y + py + 0.5, [
    ...stacks("item.foundry_brick", 4),
    ...items,
  ]);
}

const state = (world: World): FoundryState => {
  const found = world.entity(C.x, C.y, C.z)?.state.foundry;
  if (!found) throw new Error("no Foundry");
  return found;
};

/** Changes what the controller holds directly, to set up what would take long to make. */
function setFoundry(
  world: World,
  change: Partial<FoundryState>,
  slots?: (ItemStack | null)[],
): void {
  const entity = world.entity(C.x, C.y, C.z);
  if (!entity) throw new Error("no Foundry");
  const foundryState = { ...state(world), ...change };
  const processor = entity.state.processor;
  const next: TileEntity = {
    ...entity,
    state: {
      ...entity.state,
      foundry: foundryState,
      ...(processor && slots ? { processor: { ...processor, in: slots } } : {}),
    },
  };
  const tileEntities = new Map(world.zone.tileEntities);
  tileEntities.set(`${C.x},${C.y},${C.z}`, next);
  world.state = {
    ...world.state,
    zones: { ...world.state.zones, [HOME]: { ...world.zone, tileEntities } },
  };
}

/** Places the wall that was left out, which forms the Foundry. */
function close(world: World, rotation = 0): void {
  const wall = cellAt(LEFT_OUT[0], LEFT_OUT[1], 0, rotation);
  expect(world.act("a", { type: "place", slot: 0, ...wall })).toBeUndefined();
}

const drain = (rotation = 0) => cellAt(DRAIN[0], DRAIN[1], 0, rotation);
const faucet = (rotation = 0) => cellAt(FAUCET[0], FAUCET[1], 0, rotation);
const table = (rotation = 0) => cellAt(TABLE[0], TABLE[1], 0, rotation);
const secs = (sec: number) => Math.round(sec * 20);

describe("forming (6.2, acceptance test 95)", () => {
  test.each([0, 1, 2, 3])("forms in turn %i when the last wall goes in", (rotation) => {
    const world = foundry({ rotation });
    expect(state(world).formed).toBe(false);
    close(world, rotation);
    expect(state(world)).toMatchObject({ formed: true, rotation });
    expect(world.events).toContainEqual(expect.objectContaining({ type: "formed", formed: true }));
    expect(world.state.counters["formed:pattern.foundry"]).toBe(1);
  });

  test("with no drain in the ring it does not form", () => {
    const world = foundry();
    // The drain is swapped for a plain brick.
    const at = drain();
    const tileEntities = new Map(world.zone.tileEntities);
    tileEntities.delete(`${at.x},${at.y},${at.z}`);
    world.state = {
      ...world.state,
      zones: { ...world.state.zones, [HOME]: { ...world.zone, tileEntities } },
    };
    world.join("b", 0.5, 0.5, stacks("item.foundry_brick", 1));
    close(world);
    expect(state(world).formed).toBe(false);
  });

  test("breaking a wall unforms it and keeps the tank; putting it back forms it again", () => {
    const world = foundry();
    close(world);
    setFoundry(world, { tank: [{ fluid: "fluid.molten_copper", mb: 300 }] });
    const wall = cellAt(LEFT_OUT[0], LEFT_OUT[1], 0, 0);
    expect(world.act("a", { type: "breakStart", ...wall })).toBeUndefined();
    world.ticksUntil(() => world.block(wall.x, wall.y, wall.z) === undefined, 400);
    expect(state(world)).toMatchObject({
      formed: false,
      tank: [{ fluid: "fluid.molten_copper", mb: 300 }],
    });
    // The brick came back to the bag or the ground: put one back.
    expect(world.act("a", { type: "place", slot: 0, ...wall })).toBeUndefined();
    expect(state(world).formed).toBe(true);
    // Each forming counts.
    expect(world.state.counters["formed:pattern.foundry"]).toBe(2);
  });

  test("melting pauses while it is unformed and goes on where it stopped", () => {
    const world = foundry();
    close(world);
    setFoundry(world, { magmaMb: 1000 }, [one("item.copper_ingot"), null, null, null]);
    // A bucket of magma through the drain starts it.
    world.patch("a", {
      inventory: [bucket("item.clay_bucket_magma", 1), ...world.player("a").inventory.slice(1)],
    });
    expect(world.act("a", interact("pour", drain()))).toBeUndefined();
    const started = state(world);
    expect(started.melting).toEqual([one("item.copper_ingot")]);
    world.tick(secs(5));
    // Take the drain out: the ring has none, so it comes apart.
    expect(world.act("a", { type: "breakStart", ...drain() })).toBeUndefined();
    world.ticksUntil(() => world.entity(drain().x, drain().y, drain().z) === undefined, 400);
    const paused = state(world);
    expect(paused).toMatchObject({ formed: false, doneAtTick: null });
    expect(paused.pausedTicks).toBeGreaterThan(0);
    const left = paused.pausedTicks ?? 0;
    world.tick(secs(60));
    expect(state(world).melting).toEqual([one("item.copper_ingot")]);
    // The drain goes back in: it forms, and the rest of the melt takes what was left.
    // (Stonework needs a pickaxe to drop, so a new drain is handed over.)
    world.patch("a", {
      inventory: [one("item.foundry_drain"), ...world.player("a").inventory.slice(1)],
    });
    expect(world.act("a", { type: "place", slot: 0, ...drain() })).toBeUndefined();
    expect(state(world).formed).toBe(true);
    expect(world.ticksUntil(() => state(world).melting.length === 0)).toBe(left);
    expect(state(world).tank).toEqual([{ fluid: "fluid.molten_copper", mb: rules.mbPerIngot }]);
  });
});

describe("the Foundry's screen (11.1)", () => {
  test("opening the drain opens the Foundry it belongs to, once it is formed", () => {
    const world = foundry();
    expect(world.act("a", interact("open", drain()))).toBe("not_formed");
    close(world);
    expect(world.act("a", interact("open", drain()))).toBeUndefined();
    expect(world.player("a").open).toEqual(C);
  });
});

describe("melting (6.2, acceptance test 96)", () => {
  test("nothing melts without magma, a bucket of it starts the melt", () => {
    const world = foundry({ items: [one("item.copper_ingot", 2)] });
    close(world);
    world.act("a", { type: "selectSlot", slot: 1 });
    expect(world.act("a", interact("deposit", C))).toBeUndefined();
    expect(state(world).melting).toEqual([]);
    world.tick(secs(60));
    expect(state(world).tank).toEqual([]);

    world.patch("a", {
      inventory: [bucket("item.clay_bucket_magma", 4), ...world.player("a").inventory.slice(1)],
    });
    world.act("a", { type: "selectSlot", slot: 0 });
    expect(world.act("a", interact("pour", drain()))).toBeUndefined();
    expect(world.state.counters["poured:fluid.magma"]).toBe(4);
    const melting = state(world);
    expect(melting.melting).toEqual([one("item.copper_ingot")]);
    const burnt = (rules.magmaPerMin * rules.meltSec) / 60;
    expect(melting.magmaMb).toBeCloseTo(4 * balance.fluids.chargeMb - burnt, 3);
    expect(world.ticksUntil(() => state(world).tank.length > 0)).toBe(secs(rules.meltSec));
    expect(state(world).tank).toEqual([{ fluid: "fluid.molten_copper", mb: rules.mbPerIngot }]);
    // The second ingot goes in at once.
    expect(state(world).melting).toEqual([one("item.copper_ingot")]);
    world.tick(secs(rules.meltSec));
    // With nothing left to melt, no magma burns.
    const after = state(world).magmaMb;
    world.tick(secs(120));
    expect(state(world).magmaMb).toBe(after);
    expect(state(world).tank).toEqual([{ fluid: "fluid.molten_copper", mb: 2 * rules.mbPerIngot }]);
  });

  test("an unformed Foundry turns the drain away", () => {
    const world = foundry({ items: [bucket("item.clay_bucket_magma", 1)] });
    world.act("a", { type: "selectSlot", slot: 1 });
    expect(world.act("a", interact("pour", drain()))).toBe("not_formed");
  });

  test("a full tank pauses melting", () => {
    const world = foundry();
    close(world);
    setFoundry(
      world,
      { magmaMb: 1000, tank: [{ fluid: "fluid.molten_copper", mb: rules.tankMb - 50 }] },
      [one("item.copper_ingot"), null, null, null],
    );
    // A nudge to start: pour a little magma in.
    world.patch("a", {
      inventory: [bucket("item.clay_bucket_magma", 1), ...world.player("a").inventory.slice(1)],
    });
    expect(world.act("a", interact("pour", drain()))).toBeUndefined();
    expect(state(world).melting).toEqual([]);
    world.tick(secs(60));
    expect(state(world).magmaMb).toBe(1000 + balance.fluids.chargeMb);
    // Taking a bucket out makes room, and the ingot melts.
    world.patch("a", {
      inventory: [one("item.clay_bucket"), ...world.player("a").inventory.slice(1)],
    });
    expect(world.act("a", interact("fill", drain()))).toBeUndefined();
    expect(state(world).melting).toEqual([one("item.copper_ingot")]);
  });
});

describe("alloying (6.2, acceptance test 97)", () => {
  test("copper and tin become bronze 3 : 1, as far as both last", () => {
    const world = foundry();
    close(world);
    setFoundry(world, { magmaMb: 1000 }, [
      one("item.copper_ingot", 3),
      one("item.tin_ingot"),
      null,
      null,
    ]);
    world.patch("a", {
      inventory: [bucket("item.clay_bucket_magma", 1), ...world.player("a").inventory.slice(1)],
    });
    expect(world.act("a", interact("pour", drain()))).toBeUndefined();
    world.ticksUntil(
      () => state(world).melting.length === 0 && state(world).doneAtTick === null,
      2000,
    );
    expect(state(world).tank).toEqual([{ fluid: "fluid.molten_bronze", mb: 4 * rules.mbPerIngot }]);
  });

  test("what is left over waits for its partner", () => {
    const world = foundry();
    close(world);
    setFoundry(world, {
      tank: [
        { fluid: "fluid.molten_copper", mb: 500 },
        { fluid: "fluid.molten_tin", mb: 100 },
      ],
    });
    world.patch("a", {
      inventory: [
        bucket("item.clay_bucket_molten_tin", 1),
        ...world.player("a").inventory.slice(1),
      ],
    });
    expect(world.act("a", interact("pour", drain()))).toBeUndefined();
    // 500 copper and 350 tin: 166 batches of 3 : 1.
    expect(state(world).tank).toEqual([
      { fluid: "fluid.molten_copper", mb: 2 },
      { fluid: "fluid.molten_tin", mb: 184 },
      { fluid: "fluid.molten_bronze", mb: 664 },
    ]);
  });
});

describe("faucets and casting (6.2, acceptance test 98)", () => {
  test("an open faucet pours the oldest metal the cast takes, and the ingot cools in its time", () => {
    const world = foundry({ table: true, items: [one("item.cast_ingot")] });
    close(world);
    setFoundry(world, {
      tank: [
        { fluid: "fluid.molten_tin", mb: 50 },
        { fluid: "fluid.molten_copper", mb: 300 },
      ],
    });
    world.act("a", { type: "selectSlot", slot: 1 });
    expect(world.act("a", interact("deposit", table()))).toBeUndefined();
    // Closed: nothing pours.
    const at = table();
    expect(world.entity(at.x, at.y, at.z)?.state.tank).toEqual({ fluid: null, mb: 0 });
    expect(world.act("a", interact("toggle", faucet()))).toBeUndefined();
    // Tin is older but too little for an ingot: copper pours, exactly one ingot of it,
    // and the table takes it all for the cast at once.
    expect(state(world).tank).toEqual([
      { fluid: "fluid.molten_tin", mb: 50 },
      { fluid: "fluid.molten_copper", mb: 200 },
    ]);
    const cast = world.entity(at.x, at.y, at.z)?.state.processor;
    expect(cast?.recipe).toBe("recipe.cast_copper_ingot");
    expect(
      world.ticksUntil(() => world.entity(at.x, at.y, at.z)?.state.processor?.recipe === null),
    ).toBe(secs(balance.casting.ingotSec));
    const done = world.entity(at.x, at.y, at.z)?.state;
    expect(done?.processor?.out).toEqual([one("item.copper_ingot")]);
    expect(done?.processor?.in).toEqual([one("item.cast_ingot")]);
    // Taking the ingot out starts the next pour.
    expect(world.act("a", interact("collect", at))).toBeUndefined();
    expect(world.entity(at.x, at.y, at.z)?.state.processor?.recipe).toBe(
      "recipe.cast_copper_ingot",
    );
    expect(state(world).tank).toEqual([
      { fluid: "fluid.molten_tin", mb: 50 },
      { fluid: "fluid.molten_copper", mb: 100 },
    ]);
  });

  test("a basin waits for a whole block of metal", () => {
    const world = foundry({ basin: true });
    close(world);
    setFoundry(world, { tank: [{ fluid: "fluid.molten_copper", mb: 800 }] });
    expect(world.act("a", interact("toggle", faucet()))).toBeUndefined();
    const at = table();
    expect(world.entity(at.x, at.y, at.z)?.state.processor?.recipe).toBeNull();
    world.patch("a", {
      inventory: [
        bucket("item.clay_bucket_molten_copper", 1),
        ...world.player("a").inventory.slice(1),
      ],
    });
    expect(world.act("a", interact("pour", drain()))).toBeUndefined();
    expect(world.entity(at.x, at.y, at.z)?.state.processor?.recipe).toBe(
      "recipe.cast_copper_block",
    );
    expect(state(world).tank).toEqual([
      { fluid: "fluid.molten_copper", mb: 1050 - balance.casting.blockMb },
    ]);
    world.tick(secs(balance.casting.blockSec));
    expect(world.entity(at.x, at.y, at.z)?.state.processor?.out).toEqual([
      one("item.copper_block"),
    ]);
  });
});

describe("breaking a Foundry (6.2)", () => {
  test("with metal in it, breaking asks first, then the metal is kept safe", () => {
    const world = foundry();
    close(world);
    setFoundry(world, { tank: [{ fluid: "fluid.molten_copper", mb: 560 }], magmaMb: 120 });
    expect(world.act("a", { type: "breakStart", ...C })).toBe("confirm_break");
    expect(world.act("a", { type: "breakStart", ...C, confirm: true })).toBeUndefined();
    world.ticksUntil(() => world.entity(C.x, C.y, C.z) === undefined, 2000);
    // No basket here, so it all lands on the ground: 2 charges, 6 nuggets, 1 magma charge.
    world.tick(secs(5));
    const all = (item: string) => world.has("a", item) + world.onGround(item);
    expect(all("item.clay_bucket_molten_copper")).toBe(1);
    expect(all("item.copper_nugget")).toBe(Math.ceil(60 / rules.mbPerNugget));
    expect(all("item.clay_bucket_magma")).toBe(1);
  });
});

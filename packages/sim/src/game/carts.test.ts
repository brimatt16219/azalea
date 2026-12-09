import { balance, type Facing } from "@azalea/content";
import { describe, expect, test } from "vitest";
import { HOME, World } from "../testing/game";
import type { Box } from "../testing/zones";
import type { ItemStack, TileEntity } from "../world/tileEntities";
import { advanceTrain, trackView, type TrainRules } from "./carts";
import { Draft } from "./draft";
import type { Cart, CartOp } from "./state";

/**
 * v0.5 stage B, carts and track (docs/26-milestone-v0.5-spec.md, 5.4 and
 * 6.4, D-160): acceptance 223 to 227. Track lies on a long lawn at layer 9,
 * along y = 2 unless a test says otherwise.
 */

const Z = 9;
const Y = 2;
const one = (item: string, count = 1): ItemStack => ({ item, count });
const LONG_LAWN: Box = { block: "block.grass", from: [-20, 0, 8], to: [24, 4, 8] };

type Piece = [string, number, number, Facing?, number?];

/** A lawn with track and other pieces, after the second Blooming. */
function rails(pieces: Piece[], boxes: Box[] = [LONG_LAWN]): World {
  const world = World.of(
    boxes,
    pieces.map(([def, x, y, , z]) => ({ def, at: [x, y, z ?? Z] as const })),
    { hour: 8 },
  );
  world.state = { ...world.state, blooms: 2, flags: { "bloom.1": true, "bloom.2": true } };
  for (const [, x, y, way, z] of pieces) if (way) setState(world, x, y, { facing: way }, z ?? Z);
  return world;
}

/** Straight track facing east from `from` to `to` on y, with pieces swapped in where listed. */
function line(from: number, to: number, swap: Record<number, Piece> = {}): Piece[] {
  const out: Piece[] = [];
  for (let x = from; x <= to; x++) out.push(swap[x] ?? ["te.track_straight", x, Y, "e"]);
  return out;
}

function setState(
  world: World,
  x: number,
  y: number,
  change: Partial<TileEntity["state"]>,
  z = Z,
): void {
  const key = `${x},${y},${z}`;
  const entity = world.zone.tileEntities.get(key);
  if (!entity) throw new Error(`nothing at ${key}`);
  const tileEntities = new Map(world.zone.tileEntities);
  tileEntities.set(key, { ...entity, state: { ...entity.state, ...change } });
  world.state = {
    ...world.state,
    zones: { ...world.state.zones, [HOME]: { ...world.zone, tileEntities } },
  };
}

const carts = (world: World): readonly Cart[] => world.zone.carts ?? [];
const cart = (world: World, id: number): Cart => {
  const found = carts(world).find((one) => one.id === id);
  if (!found) throw new Error(`no cart ${id}`);
  return found;
};
/** Changes a cart directly, to set up what would take long to do. */
function patchCart(world: World, id: number, change: Partial<Cart>): void {
  const next = carts(world).map((one) => (one.id === id ? { ...one, ...change } : one));
  world.state = {
    ...world.state,
    zones: { ...world.state.zones, [HOME]: { ...world.zone, carts: next } },
  };
}
const place = (x: number, slot = 0) => ({ type: "place", slot, x, y: Y, z: Z }) as const;
const op = (o: CartOp) => ({ type: "cart", op: o }) as const;

describe("Carts and track (6.4)", () => {
  test("223: a hand cart moves when pushed and stops at a buffer", () => {
    const world = rails(line(0, 5, { 5: ["te.track_buffer", 5, Y, "e"] })).join("a", 0.5, 1.5, [
      one("item.hand_cart"),
    ]);
    expect(world.act("a", place(1))).toBeUndefined();
    expect(world.has("a", "item.hand_cart")).toBe(0);
    expect(cart(world, 1)).toMatchObject({ x: 1, y: Y, z: Z, speed: 0 });
    // Off the track it cannot stand.
    world.patch("a", {
      inventory: world.player("a").inventory.map((s, i) => (i === 0 ? one("item.hand_cart") : s)),
    });
    expect(world.act("a", { type: "place", slot: 0, x: 1, y: 0, z: Z })).toBe("no_track");

    // Pushed from behind, it rolls east, away from the player, and stops at the buffer.
    expect(world.act("a", op({ op: "push", cart: 1 }))).toBeUndefined();
    expect(cart(world, 1).speed).toBe(balance.carts.hand.speed);
    world.ticksUntil(() => cart(world, 1).speed === 0, 200);
    expect(cart(world, 1)).toMatchObject({ x: 5, t: 0.5, speed: 0 });
    // Left alone it stays where it is.
    world.tick(40);
    expect(cart(world, 1).x).toBe(5);

    // Picked up empty, it goes back to the bag.
    world.patch("a", { body: { ...world.player("a").body, x: 4.5, y: 1.5 } });
    expect(world.act("a", { type: "interact", verb: "collect", x: 5, y: Y, z: Z })).toBeUndefined();
    expect(carts(world)).toEqual([]);
    expect(world.has("a", "item.hand_cart")).toBe(2);
  });

  test("224: an engine wound at a winder pulls three coupled carts, uses wind by distance and stops when it runs out", () => {
    const pieces: Piece[] = [
      ...line(-20, 22),
      ["te.winder", -17, Y + 1],
      ["te.hand_crank", -16, Y + 1],
    ];
    const world = rails(pieces).join("a", -17.5, 1.5, [
      one("item.engine_cart"),
      one("item.rider_cart"),
      one("item.cargo_cart"),
      one("item.rider_cart"),
    ]);
    // Set down west to east: the engine at the front, three carts behind it.
    expect(world.act("a", place(-17, 0))).toBeUndefined();
    expect(world.act("a", place(-18, 1))).toBeUndefined();
    world.patch("a", { body: { ...world.player("a").body, x: -19.5 } });
    expect(world.act("a", place(-19, 2))).toBeUndefined();
    expect(world.act("a", place(-20, 3))).toBeUndefined();
    // Couple them: each to the tail of the train in front.
    expect(world.act("a", op({ op: "couple", cart: 1, other: 2 }))).toBeUndefined();
    expect(world.act("a", op({ op: "couple", cart: 2, other: 3 }))).toBeUndefined();
    expect(world.act("a", op({ op: "couple", cart: 3, other: 4 }))).toBeUndefined();
    // An engine is never coupled behind.
    expect(world.act("a", op({ op: "couple", cart: 4, other: 1 }))).toBe("not_coupled");

    // The winder turns the engine's spring while the crank turns.
    world.step({ type: "refresh" });
    expect(
      world.act("a", { type: "interact", verb: "work", x: -16, y: Y + 1, z: Z }),
    ).toBeUndefined();
    world.tick(20);
    expect(cart(world, 1).wind).toBeGreaterThan(0);
    expect(world.entity(-17, Y + 1, Z)?.state.winding).toBe(true);
    // By hand, a little more.
    expect(world.act("a", { type: "interact", verb: "work", x: -17, y: Y, z: Z })).toBeUndefined();

    // A known spring for the run: 12 wind is 12 tiles.
    patchCart(world, 1, { wind: 12 });
    world.patch("a", { body: { ...world.player("a").body, x: -16.5, y: 1.5 } });
    expect(world.act("a", op({ op: "board", cart: 1 }))).toBeUndefined();
    expect(world.act("a", op({ op: "drive", throttle: 1 }))).toBeUndefined();
    world.ticksUntil(() => cart(world, 1).speed > 0, 20);
    world.ticksUntil(() => cart(world, 1).wind === 0 && cart(world, 1).speed === 0, 400);
    // The whole train went the same 12 tiles, and stayed coupled in a row.
    const train = [1, 2, 3, 4].map((id) => cart(world, id));
    const engine = cart(world, 1);
    const travelled = engine.x + engine.t - (-17 + 0.5);
    // 12 tiles on its wind, then it brakes to a stop within a few.
    const coast = balance.carts.engine.speed ** 2 / (2 * balance.carts.accel);
    expect(travelled).toBeGreaterThanOrEqual(11.9);
    expect(travelled).toBeLessThanOrEqual(12 + coast + 0.1);
    expect(train.map((c) => c.x)).toEqual([0, 1, 2, 3].map((i) => engine.x - i));
    // The driver rode with it.
    expect(world.player("a").body.x).toBeCloseTo(engine.x + engine.t, 1);
    // Tiles ridden, and a train of four's tiles, count for the Almanac.
    expect(world.state.counters["cart_tiles:item.engine_cart"]).toBeGreaterThanOrEqual(11);
    expect(world.state.counters["train_tiles"]).toBeGreaterThanOrEqual(11);
  });

  test("an Engineer at rank 6 speeds the engine they drive up a fifth faster (v0.7, 5.1)", () => {
    const speedAfter = (engineer: boolean): number => {
      const world = rails(line(-20, 22)).join("a", -16.5, 1.5, [one("item.engine_cart")]);
      expect(world.act("a", place(-17, 0))).toBeUndefined();
      patchCart(world, 1, { wind: 40 });
      if (engineer) {
        world.patch("a", {
          callings: {
            active: "calling.engineer",
            ranks: { "calling.engineer": { rank: 6, xp: 0 } },
          },
        });
      }
      expect(world.act("a", op({ op: "board", cart: 1 }))).toBeUndefined();
      expect(world.act("a", op({ op: "drive", throttle: 1 }))).toBeUndefined();
      world.tick(4);
      return cart(world, 1).speed;
    };
    const plain = speedAfter(false);
    expect(plain).toBeGreaterThan(0);
    expect(plain).toBeLessThan(balance.carts.engine.speed);
    expect(speedAfter(true)).toBeCloseTo(plain * 1.2, 5);
  });

  test("225: a junction sends a cart down the branch its switch shows; a booster speeds it to at most 9 and a brake stops it", () => {
    // A junction at x = 3 facing east branches south (clockwise of east), into a curve down to y = 3.
    const pieces: Piece[] = [
      ...line(0, 6, { 3: ["te.track_junction", 3, Y, "e"] }),
      ["te.track_curve", 3, Y + 1, "w"],
      ["te.track_straight", 2, Y + 1, "e"],
      ["te.track_buffer", 1, Y + 1, "w"],
    ];
    const world = rails(pieces).join("a", 0.5, 1.5, [one("item.hand_cart"), one("item.hand_cart")]);
    world.act("a", place(2));
    // Thrown: down the branch.
    world.patch("a", { body: { ...world.player("a").body, x: 2.5, y: 1.5 } });
    expect(
      world.act("a", { type: "interact", verb: "activate", x: 3, y: Y, z: Z }),
    ).toBeUndefined();
    expect(world.entity(3, Y, Z)?.state.branch).toBe(true);
    world.patch("a", { body: { ...world.player("a").body, x: 1.5, y: 1.5 } });
    world.act("a", op({ op: "push", cart: 1 }));
    world.ticksUntil(() => cart(world, 1).speed === 0, 200);
    expect({ ...cart(world, 1), slots: [] }).toMatchObject({ x: 1, y: Y + 1 });

    // The pure step: a booster adds 3 a pass, up to 9; a brake stops the cart.
    const fast = rails(
      line(0, 20, {
        2: ["te.track_booster", 2, Y, "e"],
        4: ["te.track_booster", 4, Y, "e"],
        6: ["te.track_booster", 6, Y, "e"],
        9: ["te.track_brake", 9, Y, "e"],
      }),
    );
    const fastZone = new Draft(fast.state, fast.ctx, fast.state.tick).zone(HOME);
    if (!fastZone) throw new Error("no zone");
    const rules: TrainRules = {
      top: 3,
      maxSpeed: balance.track.maxSpeed,
      boost: balance.track.boost,
      accel: balance.carts.accel,
      friction: 0,
      slopeSlow: 0,
    };
    let rolling: Cart = {
      id: 1,
      item: "item.hand_cart",
      x: 0,
      y: Y,
      z: Z,
      from: "w",
      t: 0.5,
      speed: 6,
      wind: 0,
      behind: null,
      slots: [],
      riders: [],
      throttle: 0,
    };
    let top = 0;
    for (let i = 0; i < 200 && rolling.speed > 0; i++) {
      rolling = advanceTrain(trackView(fastZone), [rolling], [], rules, false).carts[0] ?? rolling;
      top = Math.max(top, rolling.speed);
    }
    expect(top).toBe(balance.track.maxSpeed);
    expect(rolling).toMatchObject({ x: 9, t: 0.5, speed: 0 });
  });

  test("226: trestle track can be placed 12 cells over open sky from standing track, not 13", () => {
    // Track on the lawn up to x = 4, then trestles out over the sky east of it.
    const lawn: Box = { block: "block.grass", from: [0, 0, 8], to: [4, 4, 8] };
    const pieces: Piece[] = line(0, 4);
    for (let x = 5; x <= 16; x++) pieces.push(["te.track_trestle", x, Y, "e"]);
    // Laid one at a time, each from the end of the last.
    const built = rails(pieces.slice(0, 5), [lawn]).join("a", 4.5, 1.5, [
      one("item.track_trestle", 20),
    ]);
    for (let x = 5; x <= 16; x++) {
      built.patch("a", { body: { ...built.player("a").body, x: x - 0.5 } });
      expect(
        built.act("a", { type: "place", slot: 0, x, y: Y, z: Z, facing: "e" }),
      ).toBeUndefined();
    }
    built.patch("a", { body: { ...built.player("a").body, x: 16.5 } });
    expect(built.act("a", { type: "place", slot: 0, x: 17, y: Y, z: Z, facing: "e" })).toBe(
      "no_support",
    );
    // Plain track never stands over sky.
    const plain = rails(pieces.slice(0, 5), [lawn]).join("a", 4.5, 1.5, [
      one("item.track_straight", 2),
    ]);
    expect(plain.act("a", { type: "place", slot: 0, x: 5, y: Y, z: Z, facing: "e" })).toBe(
      "no_support",
    );
  });

  test("227: a cargo cart's slots are kept when it moves, saved and loaded; a funnel fills a stopped cargo cart", () => {
    const world = rails(line(0, 6)).join("a", 3.5, 1.5, [
      one("item.cargo_cart"),
      one("item.dirt", 10),
    ]);
    expect(world.act("a", place(3))).toBeUndefined();
    // By hand, the stack in hand goes in while it stands still.
    world.act("a", { type: "selectSlot", slot: 1 });
    expect(world.act("a", { type: "interact", verb: "deposit", x: 3, y: Y, z: Z })).toBeUndefined();
    expect(cart(world, 1).slots[0]).toEqual(one("item.dirt", 10));
    expect(world.has("a", "item.dirt")).toBe(0);

    // A belt into a funnel that faces a stopped cargo cart fills it.
    const fed = rails([
      ...line(0, 6),
      ["te.hand_crank", 4, 4],
      ["te.belt", 3, 4, "n"],
      ["te.funnel", 3, 3, "n"],
    ]).join("a", 2.5, 1.5, [one("item.cargo_cart")]);
    expect(fed.act("a", place(3))).toBeUndefined();
    setState(fed, 3, 4, { belt: { items: [one("item.cobblestone", 4)] } });
    fed.step({ type: "refresh" });
    fed.patch("a", { body: { ...fed.player("a").body, x: 4.5, y: 3.5 } });
    fed.act("a", { type: "interact", verb: "work", x: 4, y: 4, z: Z });
    fed.ticksUntil(
      () => cart(fed, 1).slots.some((stack) => stack?.item === "item.cobblestone"),
      200,
    );

    // It keeps its slots wherever it goes, and through a save.
    patchCart(world, 1, { speed: 3, from: "w" });
    world.tick(10);
    expect(cart(world, 1).x).toBeGreaterThan(3);
    expect(cart(world, 1).slots[0]).toEqual(one("item.dirt", 10));
    const saved = JSON.parse(JSON.stringify(world.zone.carts)) as Cart[];
    expect(saved[0]?.slots[0]).toEqual(one("item.dirt", 10));
  });
});

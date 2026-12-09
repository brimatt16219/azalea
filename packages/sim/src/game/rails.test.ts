import { balance, type Facing } from "@azalea/content";
import { describe, expect, test } from "vitest";
import { HOME, house, World } from "../testing/game";
import type { Box } from "../testing/zones";
import type { ItemStack, TileEntity } from "../world/tileEntities";
import { blockFrom, pathTo } from "./rails";
import { trackView } from "./carts";
import { Draft } from "./draft";
import type { Cart, Stop, Villager } from "./state";
import { VILLAGER_MOOD } from "./villagers";

const FERN = "villager.fern";

/**
 * v0.6 stage E, rails on home (docs/27-milestone-v0.6-spec.md, 5.7, 6.8,
 * D-219): acceptance 283 to 285. Track lies on a lawn at layer 9.
 */

const Z = 9;
const LAWN: Box = { block: "block.grass", from: [0, 0, 8], to: [24, 16, 8] };
const one = (item: string, count = 1): ItemStack => ({ item, count });

type Piece = [string, number, number, Facing?];

/**
 * A loop of track going round clockwise: east along the top, south down the
 * right, west along the bottom and north up the left, with pieces swapped in.
 */
function loop(x0: number, y0: number, x1: number, y1: number, swap: Piece[] = []): Piece[] {
  const out = new Map<string, Piece>();
  const put = (piece: Piece) => out.set(`${piece[1]},${piece[2]}`, piece);
  for (let x = x0 + 1; x < x1; x++) {
    put(["te.track_straight", x, y0, "e"]);
    put(["te.track_straight", x, y1, "e"]);
  }
  for (let y = y0 + 1; y < y1; y++) {
    put(["te.track_straight", x0, y, "s"]);
    put(["te.track_straight", x1, y, "s"]);
  }
  put(["te.track_curve", x0, y0, "e"]);
  put(["te.track_curve", x1, y0, "s"]);
  put(["te.track_curve", x1, y1, "w"]);
  put(["te.track_curve", x0, y1, "n"]);
  for (const piece of swap) put(piece);
  return [...out.values()];
}

function world(pieces: Piece[]): World {
  const made = World.of(
    [LAWN],
    pieces.map(([def, x, y]) => ({ def, at: [x, y, Z] as const })),
    { hour: 8 },
  );
  made.state = {
    ...made.state,
    blooms: 3,
    flags: { "bloom.1": true, "bloom.2": true, "bloom.3": true },
  };
  for (const [, x, y, way] of pieces) if (way) setState(made, x, y, { facing: way });
  made.step({ type: "refresh" });
  return made;
}

function setState(at: World, x: number, y: number, change: Partial<TileEntity["state"]>): void {
  const key = `${x},${y},${Z}`;
  const entity = at.zone.tileEntities.get(key);
  if (!entity) throw new Error(`nothing at ${key}`);
  const tileEntities = new Map(at.zone.tileEntities);
  tileEntities.set(key, { ...entity, state: { ...entity.state, ...change } });
  at.state = { ...at.state, zones: { ...at.state.zones, [HOME]: { ...at.zone, tileEntities } } };
}

const carts = (at: World): readonly Cart[] => at.zone.carts ?? [];
const cart = (at: World, id: number): Cart => {
  const found = carts(at).find((c) => c.id === id);
  if (!found) throw new Error(`no cart ${id}`);
  return found;
};
function patchCart(at: World, id: number, change: Partial<Cart>): void {
  const next = carts(at).map((c) => (c.id === id ? { ...c, ...change } : c));
  at.state = { ...at.state, zones: { ...at.state.zones, [HOME]: { ...at.zone, carts: next } } };
}

/** Sets carts down on track from the bag, one by one, standing beside each. */
function setDown(at: World, cells: [string, number, number][]): void {
  const [, x0, y0] = cells[0] as [string, number, number];
  at.join(
    "a",
    x0 + 0.5,
    y0 + 1.5,
    cells.map(([item]) => one(item)),
  );
  cells.forEach(([, x, y], slot) => {
    at.patch("a", { body: { ...at.player("a").body, x: x + 0.5, y: y + 1.5 } });
    expect(at.act("a", { type: "place", slot, x, y, z: Z })).toBeUndefined();
  });
}

const stop = (x: number, y: number, wait: Stop["wait"], n?: number): Stop => ({
  x,
  y,
  z: Z,
  wait,
  ...(n !== undefined ? { n } : {}),
});
const at = (c: Cart, x: number, y: number) => c.x === x && c.y === y && Math.abs(c.t - 0.5) < 1e-6;

describe("Spark engines on a schedule (6.8)", () => {
  test("283: an engine runs a schedule of three stations, waits full and empty, and loops", () => {
    // Stations at the top (6,2), the right (14,6) and the bottom (8,10).
    const pieces = loop(2, 2, 14, 10, [
      ["te.station", 6, 2, "e"],
      ["te.station", 14, 6, "s"],
      ["te.station", 8, 10, "e"],
    ]);
    const w = world(pieces);
    // A Spark engine with a cargo cart behind, on the top going east.
    setDown(w, [
      ["item.spark_engine_cart", 4, 2],
      ["item.cargo_cart", 3, 2],
    ]);
    expect(w.act("a", { type: "cart", op: { op: "couple", cart: 1, other: 2 } })).toBeUndefined();
    patchCart(w, 1, { charge: balance.rails.battery });
    // The player steps off the line, then sets the schedule beside the engine.
    w.patch("a", { body: { ...w.player("a").body, x: 4.5, y: 3.5 } });
    const stops = [stop(6, 2, "full"), stop(14, 6, "empty"), stop(8, 10, "seconds", 2)];
    expect(w.step({ type: "schedule", profileId: "a", cart: 1, stops })).toBeUndefined();
    // A stop where no station stands is refused.
    expect(w.step({ type: "schedule", profileId: "a", cart: 1, stops: [stop(5, 2, "full")] })).toBe(
      "no_station",
    );

    w.ticksUntil(() => at(cart(w, 1), 6, 2), 400);
    w.tick(1);
    expect(cart(w, 1).why).toBe("stop");
    // It waits while the cargo is not full.
    w.tick(100);
    expect(at(cart(w, 1), 6, 2)).toBe(true);
    patchCart(w, 2, { slots: cart(w, 2).slots.map(() => one("item.cobblestone", 99)) });
    w.ticksUntil(() => at(cart(w, 1), 14, 6), 600);
    // It waits while the cargo is not empty.
    w.tick(100);
    expect(at(cart(w, 1), 14, 6)).toBe(true);
    patchCart(w, 2, { slots: cart(w, 2).slots.map(() => null) });
    w.ticksUntil(() => at(cart(w, 1), 8, 10), 600);
    // Two seconds there, then round to the first stop again.
    w.tick(20);
    expect(at(cart(w, 1), 8, 10)).toBe(true);
    w.ticksUntil(() => at(cart(w, 1), 6, 2), 800);
    expect(cart(w, 1).stop).toBe(0);
    // It spent charge by the tile.
    expect(cart(w, 1).charge ?? 0).toBeLessThan(balance.rails.battery);
    // Nobody drives it: the lever is at rest.
    expect(cart(w, 1).throttle).toBe(0);
  });

  test("284: two scheduled trains on one loop never share a block past a rail signal", () => {
    // Signals beside the four corners' next cells split the loop into four blocks.
    const pieces = loop(2, 2, 14, 10, [
      ["te.station", 8, 2, "e"],
      ["te.station", 8, 10, "e"],
      ["te.rail_signal", 4, 1],
      ["te.rail_signal", 15, 4],
      ["te.rail_signal", 12, 11],
      ["te.rail_signal", 1, 8],
    ]);
    const w = world(pieces);
    setDown(w, [
      ["item.spark_engine_cart", 6, 2],
      ["item.spark_engine_cart", 10, 10],
    ]);
    // Cart 2 sits on the bottom going east: turn it to go west, the loop's way.
    patchCart(w, 2, { from: "e" });
    for (const id of [1, 2]) patchCart(w, id, { charge: balance.rails.battery });
    w.patch("a", { body: { ...w.player("a").body, x: 8.5, y: 6.5 } });
    w.step({
      type: "schedule",
      profileId: "a",
      cart: 1,
      stops: [stop(8, 10, "seconds", 1), stop(8, 2, "seconds", 1)],
    });
    w.step({
      type: "schedule",
      profileId: "a",
      cart: 2,
      stops: [stop(8, 2, "seconds", 1), stop(8, 10, "seconds", 1)],
    });
    const draft = new Draft(w.state, w.ctx, w.state.tick);
    const view = trackView(draft.zone(HOME) as never);
    const signalled = new Set(["4,2,9", "14,4,9", "12,10,9", "2,8,9"]);
    const blockOf = (c: Cart): string => {
      // The block a cart is in: walk back along the loop to the signalled cell before it.
      for (const start of signalled) {
        const [x, y] = start.split(",").map(Number) as [number, number];
        const from = x === 4 ? "w" : x === 14 ? "n" : x === 12 ? "e" : "s";
        const block = blockFrom(view, { cell: { x, y, z: Z }, from }, signalled, 512);
        if (block.has(`${c.x},${c.y},${c.z}`)) return start;
      }
      return "none";
    };
    const before = w.state.counters["train_stops"] ?? 0;
    for (let i = 0; i < 2400; i++) {
      w.tick(1);
      expect(blockOf(cart(w, 1))).not.toBe(blockOf(cart(w, 2)));
    }
    // Both kept going round: each stopped at its stations more than once.
    expect((w.state.counters["train_stops"] ?? 0) - before).toBeGreaterThanOrEqual(4);
  });

  test("a rail signal shows red while a cart stands in a block it starts, and green once it is gone", () => {
    const w = world(
      loop(2, 2, 14, 10, [
        ["te.rail_signal", 4, 1],
        ["te.rail_signal", 12, 11],
      ]),
    );
    const red = (x: number, y: number) => w.entity(x, y, Z)?.state.red === true;
    w.tick(1);
    expect(red(4, 1)).toBe(false);
    // A cart set down on the top run sits in the block the first signal starts.
    setDown(w, [["item.hand_cart", 6, 2]]);
    w.tick(1);
    expect(red(4, 1)).toBe(true);
    // Both blocks of a loop with two signals touch the cart's: the other turns too.
    expect(red(12, 11)).toBe(true);
    w.patch("a", { body: { ...w.player("a").body, x: 6.5, y: 3.5 } });
    expect(w.act("a", { type: "interact", verb: "collect", x: 6, y: 2, z: Z })).toBeUndefined();
    expect(red(4, 1)).toBe(false);
    expect(red(12, 11)).toBe(false);
  });

  test("285: an engine with no charge waits, and goes on once charged at a charging station", () => {
    const pieces = loop(2, 2, 14, 10, [
      ["te.charging_station", 6, 2, "e"],
      ["te.station", 8, 10, "e"],
      ["te.solar_panel", 6, 1],
      ["te.solar_panel", 7, 1],
      ["te.solar_panel", 5, 1],
      ["te.solar_panel", 6, 3],
    ]);
    const w = world(pieces);
    setDown(w, [["item.spark_engine_cart", 4, 2]]);
    w.patch("a", { body: { ...w.player("a").body, x: 4.5, y: 4.5 } });
    w.step({
      type: "schedule",
      profileId: "a",
      cart: 1,
      stops: [stop(6, 2, "seconds", 5), stop(8, 10, "seconds", 1)],
    });
    // With no charge it stands where it is, and nothing breaks.
    w.tick(60);
    expect(cart(w, 1)).toMatchObject({ x: 4, why: "charge", speed: 0 });
    // A little charge takes it to the charging station, where it fills while it waits.
    patchCart(w, 1, { charge: 3 * balance.rails.perTile });
    w.ticksUntil(() => at(cart(w, 1), 6, 2), 200);
    const low = cart(w, 1).charge ?? 0;
    w.tick(60);
    expect(cart(w, 1).charge ?? 0).toBeGreaterThan(low);
    expect(w.entity(6, 2, Z)?.state.charging).toBe(true);
    // Then it goes on toward the next stop.
    w.ticksUntil(() => !at(cart(w, 1), 6, 2), 200);
    expect(w.entity(6, 2, Z)?.state.charging).toBe(false);
  });

  test("the shortest way takes the junction toward the station", () => {
    // A straight line east with a junction at 5 whose branch curves south.
    const pieces: Piece[] = [
      ["te.track_straight", 3, 4, "e"],
      ["te.track_straight", 4, 4, "e"],
      ["te.track_junction", 5, 4, "e"],
      ["te.track_straight", 6, 4, "e"],
      ["te.station", 7, 4, "e"],
      ["te.track_curve", 5, 5, "n"],
      ["te.station", 6, 5, "e"],
    ];
    const w = world(pieces);
    const draft = new Draft(w.state, w.ctx, w.state.tick);
    const view = trackView(draft.zone(HOME) as never);
    const straight = pathTo(
      view,
      { cell: { x: 3, y: 4, z: Z }, from: "w" },
      { x: 7, y: 4, z: Z },
      64,
    );
    expect(straight?.find((way) => way.cell.x === 5)?.branch).toBe(false);
    const branched = pathTo(
      view,
      { cell: { x: 3, y: 4, z: Z }, from: "w" },
      { x: 6, y: 5, z: Z },
      64,
    );
    expect(branched?.find((way) => way.cell.x === 5 && way.cell.y === 4)?.branch).toBe(true);
    expect(
      pathTo(view, { cell: { x: 3, y: 4, z: Z }, from: "w" }, { x: 9, y: 9, z: Z }, 64),
    ).toBeNull();
  });
});

describe("Villagers riding (6.9)", () => {
  test("286: a villager whose way home is 40 tiles along a line walks to a station, rides and walks on", () => {
    const home = house({ at: [14, -20] });
    // A long loop south of the house: stations at the west end and below the house.
    const pieces = loop(-20, -14, 22, -10, [
      ["te.station", -17, -14, "e"],
      ["te.station", 15, -14, "e"],
    ]);
    const made = World.of(
      [{ block: "block.grass", from: [-22, -22, 8], to: [25, 0, 8] }, ...home.boxes],
      [...home.entities, ...pieces.map(([def, x, y]) => ({ def, at: [x, y, Z] as const }))],
      { hour: 7 },
    );
    made.state = {
      ...made.state,
      blooms: 3,
      flags: { "bloom.1": true, "bloom.2": true, "bloom.3": true },
    };
    for (const [, x, y, way] of pieces) if (way) setState(made, x, y, { facing: way });
    made.step({ type: "refresh" });
    const engine: Cart = {
      id: 1,
      item: "item.spark_engine_cart",
      x: -18,
      y: -14,
      z: Z,
      from: "w",
      t: 0.5,
      speed: 0,
      wind: 0,
      behind: 2,
      slots: [],
      riders: [],
      throttle: 0,
      charge: balance.rails.battery,
      schedule: [stop(-17, -14, "seconds", 3), stop(15, -14, "seconds", 3)],
      stop: 0,
    };
    const rider: Cart = { ...engine, id: 2, item: "item.rider_cart", x: -19, behind: null };
    delete (rider as { charge?: number }).charge;
    delete (rider as { schedule?: unknown }).schedule;
    delete (rider as { stop?: number }).stop;
    made.state = {
      ...made.state,
      zones: {
        ...made.state.zones,
        [HOME]: { ...made.zone, carts: [engine, rider], nextCartId: 3 },
      },
    };
    const fern: Villager = {
      arrivedOnDay: 1,
      home: { x: home.bed[0], y: home.bed[1], z: home.bed[2] },
      pos: { x: -17.5, y: -8.5, h: 18 },
      goal: "home",
      facing: "down",
      path: null,
      asleep: false,
      ...VILLAGER_MOOD,
    };
    made.state = { ...made.state, villagers: { [FERN]: fern } };
    const fernNow = () => made.state.villagers[FERN] as Villager;

    let rode = false;
    made.ticksUntil(() => {
      const v = fernNow();
      if (v.ride?.cart === 2) {
        rode = true;
        expect(cart(made, 2).riders).toContain(FERN);
      }
      return v.path?.length === 0 && Math.floor(v.pos.x) === 15 && Math.floor(v.pos.y) === -18;
    }, 3000);
    expect(rode).toBe(true);
    expect(made.state.counters[`rides:${FERN}`]).toBe(1);
    expect(cart(made, 2).riders).toEqual([]);
    // Nobody took a shortcut, and they are home on their own schedule.
    expect(made.events.filter((event) => event.type === "puff")).toEqual([]);
    expect(fernNow().goal).toBe("home");
  });
});

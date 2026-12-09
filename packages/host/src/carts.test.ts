import { balance, content, type Facing } from "@azalea/content";
import {
  advanceTrain,
  cartSpot,
  gameLookups,
  stateTrackView,
  trainRules,
  type Cart,
  type GameState,
} from "@azalea/sim";
import { World } from "@azalea/sim/testing";
import { describe, expect, test } from "vitest";
import type { SyncCart } from "./transport";
import { Rig } from "./testing/rig";
import { publicEntity } from "./WorldHost";
import { worldStateOf } from "./save";

/**
 * v0.5 stage B, carts through real messages (docs/26-milestone-v0.5-spec.md,
 * 5.4 and 7.1, D-160): acceptance 228. The rules themselves are tested in
 * packages/sim.
 */
const LOOKUPS = gameLookups(content);
const Z = 9;
/** A loop of track around x 0 to 20, y 0 to 10: 60 tiles a lap. */
const W = 20;
const H = 10;

type Piece = { def: string; at: readonly [number, number, number]; facing: Facing };

function loop(): Piece[] {
  const pieces: Piece[] = [];
  const at = (x: number, y: number) => [x, y, Z] as const;
  for (let x = 1; x < W; x++) {
    pieces.push({ def: "te.track_straight", at: at(x, 0), facing: "e" });
    pieces.push({ def: "te.track_straight", at: at(x, H), facing: "e" });
  }
  for (let y = 1; y < H; y++) {
    pieces.push({ def: "te.track_straight", at: at(0, y), facing: "s" });
    pieces.push({ def: "te.track_straight", at: at(W, y), facing: "s" });
  }
  // Clockwise on screen: east along the top, south down the right side.
  pieces.push({ def: "te.track_curve", at: at(W, 0), facing: "s" });
  pieces.push({ def: "te.track_curve", at: at(W, H), facing: "w" });
  pieces.push({ def: "te.track_curve", at: at(0, H), facing: "n" });
  pieces.push({ def: "te.track_curve", at: at(0, 0), facing: "e" });
  return pieces;
}

const cart = (id: number, item: string, x: number, behind: number | null): Cart => ({
  id,
  item,
  x,
  y: 0,
  z: Z,
  from: "w",
  t: 0.5,
  speed: 0,
  wind: id === 1 ? balance.carts.spring : 0,
  behind,
  slots: [],
  riders: [],
  throttle: 0,
});

/** The loop, after the second Blooming, with a wound engine pulling a rider cart along the top. */
function railway(): GameState {
  const pieces = loop();
  const world = World.of(
    [{ block: "block.grass", from: [-2, -2, 8], to: [W + 2, H + 2, 8] }],
    pieces.map(({ def, at }) => ({ def, at })),
    { hour: 8 },
  );
  const tileEntities = new Map(world.zone.tileEntities);
  for (const { at, facing } of pieces) {
    const key = at.join(",");
    const entity = tileEntities.get(key);
    if (!entity) throw new Error(`no track at ${key}`);
    tileEntities.set(key, { ...entity, state: { ...entity.state, facing } });
  }
  const carts = [cart(1, "item.engine_cart", 5, 2), cart(2, "item.rider_cart", 4, null)];
  return {
    ...world.state,
    blooms: 2,
    flags: { "bloom.1": true, "bloom.2": true },
    zones: {
      ...world.state.zones,
      home: { ...world.zone, tileEntities, carts, nextCartId: 3 },
    },
  };
}

/** A cart as a client's mirror has it, back in the sim's shape. */
const fromSync = (id: number, sync: SyncCart): Cart => ({
  id,
  item: sync.item,
  x: sync.cx,
  y: sync.cy,
  z: sync.cz,
  from: sync.from as Facing,
  t: sync.t,
  speed: sync.speed,
  wind: sync.wind,
  behind: sync.behind < 0 ? null : sync.behind,
  slots: [],
  riders: sync.riders ? sync.riders.split(",") : [],
  throttle: sync.throttle,
});

describe("Carts on the wire (5.4, 7.1)", () => {
  test("228: two players ride one train, and the driver's prediction keeps up with the host over 200 tiles", async () => {
    const rig = await Rig.ofGame(railway(), {
      a: { at: [5.5, 1.5] },
      b: { at: [4.5, 1.5] },
    });
    const a = await rig.join("a");
    const b = await rig.join("b");
    expect(a.send("cart", { op: "board", cart: 1 })).toBeUndefined();
    expect(b.send("cart", { op: "board", cart: 2 })).toBeUndefined();
    // Only the engine's driver works the lever.
    expect(b.send("cart", { op: "drive", throttle: 1 })).toBe("wrong_target");
    expect(a.send("cart", { op: "drive", throttle: 1 })).toBeUndefined();

    // What the driver's client is sent: both carts, the riders, the lever.
    const synced = () => {
      const engine = rig.transport.view.carts.get("home:1");
      const rider = rig.transport.view.carts.get("home:2");
      if (!engine || !rider) throw new Error("carts not synced");
      return { engine, rider };
    };
    // Patches go out a few times a second: the driver starts from the first after the lever.
    rig.runUntil(() => rig.transport.view.carts.get("home:1")?.throttle === 1, 10);
    expect(synced().engine).toMatchObject({ riders: "a", throttle: 1, behind: 2 });
    expect(synced().rider).toMatchObject({ riders: "b", behind: -1 });

    // The driver's prediction runs the same pure step on its own copy of the track.
    const view = stateTrackView(rig.zone, (id) => LOOKUPS.tileEntityDef(id));
    const rules = trainRules(balance, "engine");
    let predicted = [fromSync(1, synced().engine), fromSync(2, synced().rider)];
    let travelled = 0;
    let worst = 0;
    let ticks = 0;
    while (travelled < 200) {
      ticks += 1;
      const step = advanceTrain(view, predicted, [], rules, true);
      predicted = [...step.carts];
      travelled += step.moved;
      rig.run(1);
      const host = rig.zone.carts ?? [];
      const engine = cartSpot(view, host.find((one) => one.id === 1) as Cart);
      const rider = cartSpot(view, host.find((one) => one.id === 2) as Cart);
      const ours = cartSpot(view, predicted[0] as Cart);
      worst = Math.max(worst, Math.hypot(ours.x - engine.x, ours.y - engine.y));
      // Both riders sit where their carts are.
      for (const [client, seat] of [
        [a, engine],
        [b, rider],
      ] as const) {
        expect(Math.hypot(client.player.body.x - seat.x, client.player.body.y - seat.y)).toBe(0);
      }
      if (ticks > 5000) throw new Error("the train never went 200 tiles");
    }
    expect(travelled).toBeGreaterThanOrEqual(200);
    expect(worst).toBeLessThan(1);
    // More than three laps of the loop, with both still aboard.
    expect(synced().engine.riders).toBe("a");
    expect(synced().rider.riders).toBe("b");

    // Off again: the train is saved, its riders are not.
    expect(b.send("cart", { op: "leave" })).toBeUndefined();
    rig.runUntil(() => synced().rider.riders === "", 10);
    expect(synced().rider.riders).toBe("");
    await rig.restart();
    await rig.join("a");
    const kept = rig.zone.carts ?? [];
    expect(kept.map((one) => one.id)).toEqual([1, 2]);
    expect(kept.every((one) => one.riders.length === 0)).toBe(true);
  });
});

describe("Spark engines over messages (v0.6, 5.7)", () => {
  test("a schedule and a station's name are set, the engine runs it, and both are synced and saved", async () => {
    const game = railway();
    const home = game.zones["home"];
    if (!home) throw new Error("no home");
    const tileEntities = new Map(home.tileEntities);
    const key = `12,0,${Z}`;
    const track = tileEntities.get(key);
    if (!track) throw new Error("no track");
    tileEntities.set(key, { ...track, def: "te.station" });
    const engine = {
      ...cart(1, "item.spark_engine_cart", 5, null),
      wind: 0,
      charge: balance.rails.battery,
    };
    const rig = await Rig.ofGame(
      {
        ...game,
        blooms: 3,
        flags: { ...game.flags, "bloom.3": true },
        zones: { ...game.zones, home: { ...home, tileEntities, carts: [engine], nextCartId: 2 } },
      },
      { a: { at: [5.5, 1.5] } },
    );
    const a = await rig.join("a");
    const stop = { x: 12, y: 0, z: Z, wait: "seconds" as const, n: 30 };
    // A stop where there is no station is refused.
    expect(a.send("schedule", { cart: 1, stops: [{ ...stop, x: 11 }] })).toBe("no_station");
    expect(a.send("schedule", { cart: 1, stops: [stop] })).toBeUndefined();
    rig.run(200);
    const synced = rig.transport.view.carts.get("home:1");
    expect(synced).toMatchObject({ cx: 12, cy: 0, why: "stop", schedule: "12,0,9,seconds,30" });
    expect(synced?.charge).toBeLessThan(balance.rails.battery);

    // A station is named from beside it, cleaned of extra spaces.
    expect(a.send("stationName", { x: 12, y: 0, z: Z, name: "Mill" })).toBe("too_far");
    rig.patchGame((state) => {
      const me = state.players.get("a");
      if (!me) return state;
      const players = new Map(state.players);
      players.set("a", { ...me, body: { ...me.body, x: 12.5, y: 1.5 } });
      return { ...state, players };
    });
    expect(a.send("stationName", { x: 12, y: 0, z: Z, name: "  Mill  " })).toBeUndefined();
    const station = rig.entity(12, 0, Z);
    expect(station && publicEntity(station).state.stationName).toBe("Mill");
    await rig.restart();
    expect(rig.zone.carts?.[0]?.schedule).toEqual([stop]);
    expect(rig.entity(12, 0, Z)?.state.stationName).toBe("Mill");
  });
});

describe("Villagers riding, saved (v0.6, 3.3)", () => {
  test("a villager saved mid-ride is set down beside the station they were heading for", () => {
    const game = railway();
    const ride = {
      line: 1,
      at: { x: 2, y: 0, z: Z },
      to: { x: 12, y: 0, z: Z },
      board: { x: 2, y: 1, h: 18 },
      off: { x: 12, y: 1, h: 18 },
      cart: 2,
      since: 0,
    };
    const fern = {
      arrivedOnDay: 1,
      home: null,
      pos: { x: 6.2, y: 0.5, h: 18 },
      goal: "home" as const,
      facing: "down" as const,
      path: [],
      asleep: false,
      happiness: 50,
      fedDay: 0,
      giftedWeek: -1,
      scene: null,
      companionOf: null,
      restsUntilDay: 0,
      job: null,
      purse: {},
      ride,
    };
    const saved = worldStateOf({ ...game, villagers: { "villager.fern": fern } }, 1, 1);
    expect(saved.villagers["villager.fern"]?.pos).toEqual({ x: 12.5, y: 1.5, h: 18 });
  });
});

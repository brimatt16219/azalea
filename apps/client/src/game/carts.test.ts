import { balance } from "@azalea/content";
import type { PublicTileEntity } from "@azalea/protocol";
import { cellKey } from "@azalea/sim";
import { describe, expect, test } from "vitest";
import type { SyncedCart } from "../net/GameConnection";
import {
  TrainPrediction,
  cartHeading,
  cartOf,
  leadOf,
  mirrorTrack,
  nextSwitch,
  statMul,
} from "./carts";

const BOUNDS = { minX: -10, maxX: 30, minY: -10, maxY: 30 };
const Z = 9;

/** Straight track facing east along y = 0 from x 0 to 12, with a junction at 6. */
function line(branch = false): Map<string, PublicTileEntity> {
  const map = new Map<string, PublicTileEntity>();
  for (let x = 0; x <= 12; x++) {
    const def = x === 6 ? "te.track_junction" : "te.track_straight";
    const state = x === 6 ? { facing: "e" as const, branch } : { facing: "e" as const };
    map.set(cellKey(x, 0, Z), { def, x, y: 0, z: Z, state });
  }
  return map;
}

const synced = (more: Partial<SyncedCart> = {}): SyncedCart => ({
  id: 1,
  item: "item.engine_cart",
  x: 1,
  y: 0.5,
  h: 18,
  cx: 1,
  cy: 0,
  cz: Z,
  from: "w",
  t: 0.5,
  speed: 0,
  wind: balance.carts.spring,
  behind: null,
  riders: ["a"],
  throttle: 0,
  ...more,
});

describe("carts on screen (5.4, 11.1)", () => {
  test("a cart heads along its track, and the HUD sees the next switch ahead", () => {
    const view = mirrorTrack(line(), BOUNDS);
    const cart = cartOf(synced());
    expect(cartHeading(view, cart)).toBe("ew");
    expect(nextSwitch(view, cart)).toBe("straight");
    expect(nextSwitch(mirrorTrack(line(true), BOUNDS), cart)).toBe("branch");
    // Past the junction there is none left ahead.
    expect(nextSwitch(view, cartOf(synced({ cx: 8, x: 8 })))).toBeNull();
  });

  test("the driver's train runs ahead on the lever, and a patch far off puts it back", () => {
    const view = mirrorTrack(line(), BOUNDS);
    const train = new TrainPrediction(1);
    train.reconcile(view, [synced()]);
    for (let i = 0; i < 20; i++) train.step(view, 1, []);
    const ahead = train.train[0];
    expect(ahead?.speed).toBeGreaterThan(0);
    expect((ahead?.x ?? 0) + (ahead?.t ?? 0)).toBeGreaterThan(1.5);
    // Close to the host's word, the prediction is kept.
    train.reconcile(view, [synced({ cx: ahead?.x ?? 0, t: ahead?.t ?? 0 })]);
    expect(train.train[0]?.speed).toBe(ahead?.speed);
    // Far from it, the host wins.
    train.reconcile(view, [synced({ cx: 9 })]);
    expect(train.train[0]?.x).toBe(9);
  });

  test("the driver's train speeds up by their carts perk, as the host counts it (v0.7, 5.1)", () => {
    const view = mirrorTrack(line(), BOUNDS);
    const speedAfter = (mul: number) => {
      const train = new TrainPrediction(1);
      train.reconcile(view, [synced()]);
      for (let i = 0; i < 4; i++) train.step(view, 1, [], mul);
      return train.train[0]?.speed ?? 0;
    };
    expect(speedAfter(1.2)).toBeCloseTo(speedAfter(1) * 1.2, 5);
    expect(statMul([{ stat: "cartAccel", op: "mul", value: 1.2 }], "cartAccel")).toBe(1.2);
    expect(statMul([{ stat: "crankPower", op: "mul", value: 1.5 }], "cartAccel")).toBe(1);
  });

  test("hooking up: an engine always leads, and a free cart joins a train at its tail", () => {
    const engine = synced({ id: 1 });
    const rider = synced({ id: 2, item: "item.rider_cart", cx: 0, riders: [] });
    const cargo = synced({ id: 3, item: "item.cargo_cart", cx: 2, riders: [] });
    expect(leadOf([engine, rider], rider, engine)).toEqual({ cart: 1, other: 2 });
    expect(leadOf([engine, rider], engine, rider)).toEqual({ cart: 1, other: 2 });
    const pulled = { ...engine, behind: 2 };
    const inTrain = [pulled, rider, cargo];
    expect(leadOf(inTrain, cargo, rider)).toEqual({ cart: 2, other: 3 });
  });
});

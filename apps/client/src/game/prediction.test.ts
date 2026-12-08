import { HOME_ZONE, balance } from "@azalea/content";
import { moveConfig, stepMovement, bodyAt } from "@azalea/sim";
import { describe, expect, test } from "vitest";
import { homeMirror } from "../testing/world";
import { createTrack } from "./interpolation";
import { INPUT_STEP_MS, createPrediction, paceOf, type HeldInput } from "./prediction";

const config = moveConfig(balance);
const SPAWN = { x: 2.5, y: 4.5, h: 18, lastSeq: 0, falling: false };
const LEFT: HeldInput = { dx: -1, dy: 0, leap: false };
const STILL: HeldInput = { dx: 0, dy: 0, leap: false };
const hostAt = (body: { x: number; y: number; h: number }, lastSeq: number) => ({
  x: body.x,
  y: body.y,
  h: body.h,
  lastSeq,
  falling: false,
});

describe("movement prediction (7.5)", () => {
  test("manual combat: a held attack is sent standing still, and its release once (D-151)", () => {
    const { view } = homeMirror();
    const prediction = createPrediction(SPAWN, config);
    const swing = prediction.step({ ...STILL, attack: true, aim: { dx: 0, dy: 1 } }, view);
    expect(swing?.payload).toMatchObject({ attack: true, aim: { dx: 0, dy: 1 }, dx: 0, dy: 0 });
    const release = prediction.step(STILL, view);
    expect(release?.payload).not.toHaveProperty("attack");
    expect(prediction.step(STILL, view)).toBeNull();
  });

  test("standing still sends nothing", () => {
    const prediction = createPrediction(SPAWN, config);
    expect(prediction.step(STILL, homeMirror().view)).toBeNull();
    expect(prediction.pendingCount).toBe(0);
  });

  test("a held direction moves us at once and sends the same input", () => {
    const { view } = homeMirror();
    const prediction = createPrediction(SPAWN, config);
    const message = prediction.step(LEFT, view);
    expect(message).toEqual({
      type: "input",
      payload: { seq: 1, dx: -1, dy: 0, leap: false, dtMs: INPUT_STEP_MS },
    });
    const expected = stepMovement(
      bodyAt(2.5, 4.5, 18),
      { ...LEFT, dtMs: INPUT_STEP_MS },
      view,
      config,
    );
    expect(prediction.body).toEqual(expected);
    expect(prediction.body.x).toBeLessThan(2.5);
    expect(prediction.previous.x).toBe(2.5);
  });

  test("the count carries on from what the host already has", () => {
    const prediction = createPrediction({ ...SPAWN, lastSeq: 41 }, config);
    expect(prediction.step(LEFT, homeMirror().view)?.payload.seq).toBe(42);
  });

  test("a host that agrees changes nothing", () => {
    const { view } = homeMirror();
    const prediction = createPrediction(SPAWN, config);
    prediction.step(LEFT, view);
    const afterFirst = prediction.body;
    prediction.step(LEFT, view);
    prediction.step(LEFT, view);
    const ahead = prediction.body;

    expect(prediction.reconcile(hostAt(afterFirst, 1), view)).toBe(false);
    expect(prediction.body).toEqual(ahead);
    expect(prediction.pendingCount).toBe(2);
  });

  test("a host that is only behind does not pull us back", () => {
    const { view } = homeMirror();
    const prediction = createPrediction(SPAWN, config);
    prediction.step(LEFT, view);
    const ahead = prediction.body;
    expect(prediction.reconcile(SPAWN, view)).toBe(false);
    expect(prediction.body).toEqual(ahead);
  });

  test("a host that disagrees wins, and what it has not seen is replayed", () => {
    const { view } = homeMirror();
    const prediction = createPrediction(SPAWN, config);
    for (let i = 0; i < 4; i++) prediction.step(LEFT, view);

    // The host says the first two inputs left us where we started.
    expect(prediction.reconcile(hostAt(SPAWN, 2), view)).toBe(true);
    let expected = bodyAt(2.5, 4.5, 18);
    for (let i = 0; i < 2; i++) {
      expected = stepMovement(expected, { ...LEFT, dtMs: INPUT_STEP_MS }, view, config);
    }
    expect(prediction.body).toEqual(expected);
    expect(prediction.pendingCount).toBe(2);
    // The next answer matches the replay, so nothing moves again.
    expect(prediction.reconcile(hostAt(expected, 4), view)).toBe(false);
  });

  test("with nothing on its way, the host has the last word (a respawn)", () => {
    const { view } = homeMirror();
    const prediction = createPrediction({ ...SPAWN, x: 1.5 }, config);
    expect(prediction.reconcile(SPAWN, view)).toBe(true);
    expect(prediction.body).toMatchObject({ x: 2.5, y: 4.5, h: 18 });
  });

  test("the edge guard holds here as it does on the host", () => {
    const { view } = homeMirror();
    const prediction = createPrediction(SPAWN, config);
    for (let i = 0; i < 40; i++) prediction.step(LEFT, view);
    expect(prediction.body.x).toBeGreaterThan(0);
    expect(prediction.body.fallMs).toBe(0);
  });

  test("leaping off the edge falls, and keeps sending until it is over", () => {
    const { view } = homeMirror();
    const prediction = createPrediction(SPAWN, config);
    for (let i = 0; i < 40; i++) prediction.step({ ...LEFT, leap: true }, view);
    expect(prediction.body.fallMs).toBeGreaterThan(0);
    expect(prediction.step(STILL, view)).not.toBeNull();
  });

  test("when the ground under us is broken we drop, as the host drops us", () => {
    const mirror = homeMirror();
    const prediction = createPrediction(SPAWN, config);
    mirror.apply({
      type: "blockDelta",
      payload: { zoneId: HOME_ZONE, changes: [{ x: 2, y: 4, z: 8, block: null }] },
    });
    prediction.settle(mirror.view);
    expect(prediction.body.h).toBe(16);
  });
});

describe("other players (7.5)", () => {
  test("are drawn a little in the past, between two patches", () => {
    const track = createTrack(100);
    track.push(0, 0, 0, 18);
    track.push(100, 1, 0, 18);
    expect(track.at(150)).toMatchObject({ x: 0.5, y: 0 });
    expect(track.at(100)).toMatchObject({ x: 0 });
    expect(track.at(900)).toMatchObject({ x: 1 });
  });

  test("heights step instead of sliding", () => {
    const track = createTrack(100);
    track.push(0, 0, 0, 18);
    track.push(100, 1, 0, 16);
    expect(track.at(130).h).toBe(18);
    expect(track.at(180).h).toBe(16);
  });

  test("a respawn is a jump, not a slide across the sky", () => {
    const track = createTrack(100);
    track.push(0, 20, 20, 18);
    track.push(100, 2.5, 4.5, 18);
    expect(track.at(150)).toMatchObject({ x: 2.5, y: 4.5 });
  });

  test("a dodge is sent once and rolls further than a walk, then keeps counting its cooldown", () => {
    const { view } = homeMirror();
    const walker = createPrediction(SPAWN, config);
    walker.step(LEFT, view);
    const roller = createPrediction(SPAWN, config);
    const message = roller.step({ ...LEFT, dodge: true }, view);
    expect(message?.payload.dodge).toBe(true);
    expect(roller.body.x).toBeLessThan(walker.body.x);
    // Standing still while the roll and its cooldown run, inputs still go out.
    const next = roller.step(STILL, view);
    expect(next).not.toBeNull();
    expect(next?.payload.dodge).toBeUndefined();
  });

  test("a roll survives a correction from the host", () => {
    const { view } = homeMirror();
    const prediction = createPrediction(SPAWN, config);
    prediction.step({ ...LEFT, dodge: true }, view);
    prediction.reconcile(hostAt({ x: 2, y: 4.5, h: 18 }, 1), view);
    expect(prediction.body.dodgeCooldownMs ?? 0).toBeGreaterThan(0);
  });

  test("its pace counts statuses, accessories and the roll's cooldown, as the host does", () => {
    // A slow (0.6) and a feather sash (1.08) on top of each other.
    const pace = paceOf([
      { stat: "moveSpeed", op: "mul", value: 0.6 },
      { stat: "moveSpeed", op: "mul", value: 1.08 },
      { stat: "dodgeCooldown", op: "mul", value: 0.8 },
      { stat: "breakSpeed", op: "mul", value: 0.5 },
    ]);
    expect(pace.speed).toBeCloseTo(0.648);
    expect(pace.cooldown).toBeCloseTo(0.8);
    const view = homeMirror().view;
    const slow = createPrediction(SPAWN, config);
    const plain = createPrediction(SPAWN, config);
    slow.step(LEFT, view, pace);
    plain.step(LEFT, view);
    expect(slow.body.x).toBeGreaterThan(plain.body.x);
    // The root band makes the roll ready sooner.
    const banded = createPrediction(SPAWN, config);
    banded.step({ ...LEFT, dodge: true }, view, pace);
    const after = banded.body.dodgeCooldownMs ?? 0;
    const unbanded = createPrediction(SPAWN, config);
    unbanded.step({ ...LEFT, dodge: true }, view);
    expect(after).toBeLessThan(unbanded.body.dodgeCooldownMs ?? 0);
  });
  test("a Gust Cloak's glide is part of the pace, as the host counts it (D-195)", () => {
    expect(paceOf([{ stat: "glide", op: "add", value: 4 }]).glide).toBe(4);
    expect(paceOf([{ stat: "moveSpeed", op: "mul", value: 1.1 }]).glide).toBeUndefined();
  });

  test("a glider held and cloud boots are part of the pace too (D-197)", () => {
    const pace = paceOf([
      { stat: "glideDrop", op: "add", value: 3 },
      { stat: "stepUp", op: "add", value: 1 },
    ]);
    expect(pace).toMatchObject({ glideDrop: 3, stepUp: 1 });
    expect(paceOf([]).glideDrop).toBeUndefined();
  });
});

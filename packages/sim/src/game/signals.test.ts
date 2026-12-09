import { balance, type Facing } from "@azalea/content";
import { describe, expect, test } from "vitest";
import { HOME, World } from "../testing/game";
import type { Box } from "../testing/zones";
import type { ItemStack, TileEntity } from "../world/tileEntities";

/**
 * v0.6 stage D, signals and logic (docs/27-milestone-v0.6-spec.md, 5.5,
 * 6.5): acceptance 278 to 281.
 */

const Z = 9;
const STRIP: Box = { block: "block.grass", from: [0, 0, 8], to: [20, 12, 8] };
const PASS = 20 * balance.signals.everySec;
const MAX = balance.signals.max;
const one = (item: string, count = 1): ItemStack => ({ item, count });

function world(pieces: [string, number, number][]): World {
  const made = World.of(
    [STRIP],
    pieces.map(([def, x, y]) => ({ def, at: [x, y, Z] as const })),
    { hour: 12 },
  );
  made.state = {
    ...made.state,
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
}

const value = (at: World, x: number, y: number) => at.entity(x, y, Z)?.state.signal?.value ?? 0;
const lever = (at: World, x: number, y: number, on: boolean) =>
  setState(at, x, y, { signal: { value: 0, mem: on ? 1 : 0 } });
const face = (at: World, x: number, y: number, facing: Facing) => setState(at, x, y, { facing });

describe("sensors and wire (test 278)", () => {
  test("a container sensor follows how full its chest is, and the lamp it lights goes out when it empties", () => {
    // Chest (4,3), sensor (5,3), wire (6,3) and (7,3), lamp (8,3).
    const at = world([
      ["te.wood_chest", 4, 3],
      ["te.container_sensor", 5, 3],
      ["te.signal_wire", 6, 3],
      ["te.signal_wire", 7, 3],
      ["te.lamp", 8, 3],
    ]);
    at.tick(PASS * 2);
    expect(value(at, 5, 3)).toBe(0);
    expect(value(at, 8, 3)).toBe(0);
    const slots = at.entity(4, 3, Z)?.state.container?.slots.length ?? 0;
    setState(at, 4, 3, {
      container: { slots: Array.from({ length: slots }, () => one("item.cobblestone", 99)) },
    });
    at.tick(PASS);
    expect(value(at, 5, 3)).toBe(MAX);
    expect(value(at, 7, 3)).toBe(MAX);
    expect(value(at, 8, 3)).toBe(MAX);
    // Half full gives about half.
    setState(at, 4, 3, {
      container: {
        slots: Array.from({ length: slots }, (_, i) =>
          i % 2 ? one("item.cobblestone", 99) : null,
        ),
      },
    });
    at.tick(PASS);
    expect(value(at, 5, 3)).toBeGreaterThan(0);
    expect(value(at, 5, 3)).toBeLessThan(MAX);
    setState(at, 4, 3, { container: { slots: Array.from({ length: slots }, () => null) } });
    at.tick(PASS);
    expect(value(at, 8, 3)).toBe(0);
  });

  test("a lever is flipped by hand, and a button gives one pass", () => {
    const at = world([
      ["te.lever", 3, 3],
      ["te.button", 3, 6],
    ]);
    at.join("a", 3.5, 4.5);
    expect(at.act("a", { type: "interact", verb: "toggle", x: 3, y: 3, z: Z })).toBeUndefined();
    at.tick(PASS);
    expect(value(at, 3, 3)).toBe(MAX);
    expect(at.act("a", { type: "interact", verb: "toggle", x: 3, y: 6, z: Z })).toBeUndefined();
    at.tick(PASS);
    expect(value(at, 3, 6)).toBe(MAX);
    at.tick(PASS);
    expect(value(at, 3, 6)).toBe(0);
    expect(value(at, 3, 3)).toBe(MAX);
  });
});

describe("gates (test 279)", () => {
  // The gate at (5,5) faces east: behind it (4,5), its left (5,4), its right (5,6).
  const gateWorld = (gate: string, sides: ("back" | "left" | "right")[]) => {
    const cells = { back: [4, 5], left: [5, 4], right: [5, 6] } as const;
    const at = world([
      [gate, 5, 5],
      ...sides.map((side): [string, number, number] => ["te.lever", ...cells[side]]),
    ]);
    face(at, 5, 5, "e");
    const set = (side: "back" | "left" | "right", on: boolean) =>
      lever(at, cells[side][0], cells[side][1], on);
    const out = () => value(at, 5, 5);
    return { at, set, out };
  };

  test("and, or and not", () => {
    const and = gateWorld("te.and_gate", ["left", "right"]);
    and.set("left", true);
    and.set("right", true);
    and.at.tick(PASS * 2);
    expect(and.out()).toBe(MAX);
    and.set("right", false);
    and.at.tick(PASS * 2);
    expect(and.out()).toBe(0);

    const or = gateWorld("te.or_gate", ["left", "right"]);
    or.at.tick(PASS * 2);
    expect(or.out()).toBe(0);
    or.set("right", true);
    or.at.tick(PASS * 2);
    expect(or.out()).toBe(MAX);

    const not = gateWorld("te.not_gate", ["back"]);
    not.at.tick(PASS * 2);
    expect(not.out()).toBe(MAX);
    not.set("back", true);
    not.at.tick(PASS * 2);
    expect(not.out()).toBe(0);
  });

  test("compare: greater, equal and subtract", () => {
    const cmp = gateWorld("te.compare_gate", ["back", "left"]);
    cmp.set("back", true);
    cmp.at.tick(PASS * 2);
    expect(cmp.out()).toBe(MAX);
    setState(cmp.at, 5, 5, { signalSet: { mode: "subtract" } });
    cmp.set("left", true);
    cmp.at.tick(PASS * 2);
    expect(cmp.out()).toBe(0);
    setState(cmp.at, 5, 5, { signalSet: { mode: "equal" } });
    cmp.at.tick(PASS * 2);
    expect(cmp.out()).toBe(MAX);
  });

  test("a latch is set from its left, keeps it, and is reset from its right", () => {
    const latch = gateWorld("te.latch_gate", ["left", "right"]);
    latch.set("left", true);
    latch.at.tick(PASS * 2);
    expect(latch.out()).toBe(MAX);
    latch.set("left", false);
    latch.at.tick(PASS * 2);
    expect(latch.out()).toBe(MAX);
    latch.set("right", true);
    latch.at.tick(PASS * 2);
    expect(latch.out()).toBe(0);
  });

  test("a timer gives one pass in every N", () => {
    const timer = gateWorld("te.timer_gate", []);
    setState(timer.at, 5, 5, { signalSet: { period: 3 } });
    const seen: number[] = [];
    timer.at.tick(PASS / 2);
    for (let i = 0; i < 9; i++) {
      timer.at.tick(PASS);
      seen.push(timer.out());
    }
    expect(seen.filter((one) => one === MAX)).toHaveLength(3);
  });

  test("a counter counts rises to its target, and a side resets it; a pulse gives one pass", () => {
    const counter = gateWorld("te.counter_gate", ["back", "right"]);
    setState(counter.at, 5, 5, { signalSet: { target: 2 } });
    for (let i = 0; i < 2; i++) {
      counter.set("back", true);
      counter.at.tick(PASS * 2);
      expect(counter.out()).toBe(i === 0 ? 0 : MAX);
      counter.set("back", false);
      counter.at.tick(PASS * 2);
    }
    expect(counter.out()).toBe(MAX);
    counter.set("right", true);
    counter.at.tick(PASS * 2);
    expect(counter.out()).toBe(0);

    const pulse = gateWorld("te.pulse_gate", ["back"]);
    pulse.at.tick(PASS * 2);
    pulse.set("back", true);
    const seen: number[] = [];
    for (let i = 0; i < 4; i++) {
      pulse.at.tick(PASS);
      seen.push(pulse.out());
    }
    expect(seen.filter((one) => one === MAX)).toHaveLength(1);
  });
});

describe("the pass (test 280)", () => {
  test("an or gate fed back by its own wire settles on, and a pass runs once a second", () => {
    // The lever (4,5) behind an or gate at (5,5) facing east; its wire runs from
    // (6,5) round below to its right at (5,6).
    const at = world([
      ["te.lever", 4, 5],
      ["te.or_gate", 5, 5],
      ["te.signal_wire", 6, 5],
      ["te.signal_wire", 6, 6],
      ["te.signal_wire", 5, 6],
    ]);
    face(at, 5, 5, "e");
    at.tick(PASS * 2);
    expect(value(at, 5, 5)).toBe(0);
    lever(at, 4, 5, true);
    // Within the same second nothing has run yet.
    const before = at.state.tick;
    const due = PASS - (before % PASS);
    at.tick(Math.max(1, due - 2));
    expect(value(at, 5, 5)).toBe(0);
    at.tick(PASS);
    expect(value(at, 5, 5)).toBe(MAX);
    // The lever goes off; the loop keeps itself on.
    lever(at, 4, 5, false);
    at.tick(PASS * 3);
    expect(value(at, 5, 5)).toBe(MAX);
    expect(value(at, 5, 6)).toBe(MAX);
  });
});

describe("actuators (test 281)", () => {
  test("a machine switch, a reverser, a signal door and a switch driver act, and break nothing", () => {
    // Lever (3,3) by each actuator in turn, along y.
    const at = world([
      ["te.lever", 3, 3],
      ["te.machine_switch", 4, 3],
      ["te.crusher", 5, 3],
      ["te.lever", 3, 6],
      ["te.reverser", 4, 6],
      ["te.belt", 5, 6],
      ["te.lever", 3, 9],
      ["te.signal_door", 4, 9],
      ["te.switch_driver", 4, 10],
      ["te.track_junction", 5, 10],
    ]);
    face(at, 5, 6, "e");
    const blocksNow = () =>
      Array.from({ length: 21 * 13 }, (_, i) => at.block(i % 21, Math.floor(i / 21), Z)).join();
    const blocks = blocksNow();
    at.tick(PASS * 2);
    expect(at.entity(5, 3, Z)?.state.switchedOff).toBe(true);
    lever(at, 3, 3, true);
    at.tick(PASS * 2);
    expect(at.entity(5, 3, Z)?.state.switchedOff).toBe(false);

    lever(at, 3, 6, true);
    at.tick(PASS * 2);
    expect(at.entity(5, 6, Z)?.state.facing).toBe("w");
    lever(at, 3, 6, false);
    at.tick(PASS * 2);
    expect(at.entity(5, 6, Z)?.state.facing).toBe("e");

    // The lever at (3,9) feeds the door, and the door's own neighbor feeds nothing on.
    lever(at, 3, 9, true);
    at.tick(PASS * 2);
    expect(at.entity(4, 9, Z)?.state.door?.open).toBe(true);
    lever(at, 3, 9, false);
    at.tick(PASS * 2);
    expect(at.entity(4, 9, Z)?.state.door?.open).toBe(false);

    // The switch driver at (4,10) is fed by nothing until a lever beside it.
    expect(at.entity(5, 10, Z)?.state.branch ?? false).toBe(false);
    const tileEntities = new Map(at.zone.tileEntities);
    tileEntities.set(`3,10,${Z}`, {
      def: "te.lever",
      x: 3,
      y: 10,
      z: Z,
      state: { signal: { value: 0, mem: 1 } },
    });
    at.state = { ...at.state, zones: { ...at.state.zones, [HOME]: { ...at.zone, tileEntities } } };
    at.tick(PASS * 2);
    expect(at.entity(5, 10, Z)?.state.branch).toBe(true);

    expect(blocksNow()).toBe(blocks);
  });

  test("a signal door never shuts on someone standing in it", () => {
    const at = world([
      ["te.lever", 3, 3],
      ["te.signal_door", 4, 3],
    ]);
    lever(at, 3, 3, true);
    at.tick(PASS * 2);
    expect(at.entity(4, 3, Z)?.state.door?.open).toBe(true);
    at.join("a", 4.5, 3.5);
    lever(at, 3, 3, false);
    at.tick(PASS * 2);
    expect(at.entity(4, 3, Z)?.state.door?.open).toBe(true);
  });

  test("the probe reads every piece of the network for whoever used it", () => {
    const at = world([
      ["te.lever", 3, 3],
      ["te.signal_wire", 4, 3],
      ["te.lamp", 5, 3],
    ]);
    lever(at, 3, 3, true);
    at.tick(PASS * 2);
    at.join("a", 4.5, 4.5, [one("item.probe")]);
    at.events = [];
    expect(at.step({ type: "probe", profileId: "a", x: 4, y: 3, z: Z })).toBeUndefined();
    const probed = at.events.find((event) => event.type === "probed");
    expect(probed && "pieces" in probed ? probed.pieces.map((p) => p.def) : []).toEqual(
      expect.arrayContaining(["te.lever", "te.signal_wire", "te.lamp"]),
    );
  });
});

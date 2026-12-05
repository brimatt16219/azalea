import { balance } from "@azalea/content";
import { LAWN, stacks, tickOfDayAt } from "@azalea/sim/testing";
import { describe, expect, test } from "vitest";
import { Rig, type Client } from "./testing/rig";

/**
 * Stage C of v0.2 through real messages (docs/23-milestone-v0.2-spec.md,
 * 6.3, 6.10, 7 and 8): acceptance tests 59 and 61 to 65. Test 60 is with
 * the empty world in saving.test.ts. The rules are tested in packages/sim.
 */
const HOME_CHUNK = { zoneId: "home", coords: [{ cx: 0, cy: 0 }] };
const HOUR = balance.time.ticksPerHour;
const WOOZY = balance.time.woozy;
const at = (x: number, y: number, z = 9) => ({ x, y, z });
const one = (item: string, count = 1) => ({ item, count });
const BED = { def: "te.bed", at: [2, 1, 9] } as const;
const WET = { block: "block.farmland_wet", from: [4, 3, 8] } as const;
const welcome = (client: Client) => {
  const first = client.got("welcome")[0];
  if (!first) throw new Error("no welcome");
  return first;
};
const woozy = (client: Client) => client.player.modifiers.some((held) => held.id === WOOZY);
const stage = (rig: Rig, x: number, y: number) => rig.entity(x, y, 9)?.state.growable?.stage;

describe("banked time (6.3 and section 8, acceptance test 59)", () => {
  const farm = () =>
    Rig.of([LAWN, WET], [{ def: "te.stone_spring", at: [2, 3, 9] }], {
      a: { at: [3.5, 2.5], items: stacks("item.turnip_seeds") },
      b: { at: [5.5, 2.5] },
      c: { at: [5.5, 0.5] },
    });

  test("three hours away give exactly one, the calendar stays, and the first back are told", async () => {
    const rig = await farm();
    const a = await rig.join("a");
    expect(welcome(a).clock).toEqual({ day: 1, tickOfDay: 0 });
    expect(welcome(a).weather).toEqual({ today: "weather.clear", current: 0 });
    expect(welcome(a).away).toBeUndefined();
    expect(a.send("place", { slot: 0, ...at(4, 3) })).toBeUndefined();
    rig.run(100);
    a.leave();
    await rig.host.settled();
    const clock = rig.host.state.clock;
    expect(clock).toEqual({ day: 1, tickOfDay: 100 });

    rig.wait(3 * 60 * 60);
    const back = await rig.join("a");
    const cap = balance.bankedTime.baseCapSec;
    expect(rig.host.tick).toBe(100 + cap * 20);
    expect(rig.host.state.clock).toEqual(clock);
    expect(welcome(back).clock).toEqual(clock);
    expect(welcome(back).tick).toBe(100 + cap * 20);
    // One stage on its wet ground, then it waited for water. The spring ran the whole hour.
    expect(stage(rig, 4, 3)).toBe(2);
    expect(welcome(back).away).toEqual({
      awaySec: 3 * 60 * 60,
      bankedSec: cap,
      grown: { "species.turnip": 1 },
      trees: 0,
      made: {},
      caught: { "item.cobblestone": 99 },
      rainMb: 0,
    });
    expect(back.events("morning")).toEqual([]);

    // Whoever joins in the next minute hears it too. After that, nobody.
    rig.run(59 * 20);
    expect(welcome(await rig.join("b")).away).toEqual(welcome(back).away);
    rig.run(2 * 20);
    expect(welcome(await rig.join("c")).away).toBeUndefined();
  });

  test("a minute away is banked too, with nothing said", async () => {
    const rig = await farm();
    const a = await rig.join("a");
    rig.run(100);
    a.leave();
    rig.wait(60);
    const back = await rig.join("a");
    expect(rig.host.tick).toBe(100 + 60 * 20);
    expect(welcome(back).away).toBeUndefined();
    // Time is owed once: leaving and coming straight back adds nothing.
    back.leave();
    await rig.join("a");
    expect(rig.host.tick).toBe(100 + 60 * 20);
  });

  test("the time away is owed across a restart of the server", async () => {
    const rig = await farm();
    const a = await rig.join("a");
    a.send("place", { slot: 0, ...at(4, 3) });
    rig.run(100);
    a.leave();
    await rig.host.settled();
    rig.wait(600);
    await rig.restart();
    rig.wait(600);
    const back = await rig.join("a");
    expect(rig.host.tick).toBe(100 + 1200 * 20);
    expect(welcome(back).away).toMatchObject({ awaySec: 1200, bankedSec: 1200 });
    expect(stage(rig, 4, 3)).toBe(2);
  });
});

describe("the dev clock and the dev weather", () => {
  test("a tool can set the hour and the weather, and everyone is told", async () => {
    const rig = await Rig.of([LAWN], [], { a: { at: [1.5, 1.5] } }, { hour: 9 });
    await rig.join("a");
    expect(rig.transport.view).toMatchObject({ minute: 3 * 60, weather: "weather.clear" });
    rig.host.setHour(20);
    rig.host.setWeather("weather.rain");
    rig.runUntil(() => rig.transport.view?.weather === "weather.rain", 200);
    expect(rig.transport.view).toMatchObject({ minute: 14 * 60, weather: "weather.rain" });
  });
});

describe("sleeping (6.10)", () => {
  const camp = (hour: number, more: Record<string, object> = {}) =>
    Rig.of(
      [LAWN, WET],
      [BED, { def: "te.bed", at: [4, 1, 9] }],
      {
        a: { at: [1.5, 1.5], items: stacks("item.turnip_seeds") },
        b: { at: [3.5, 2.5], more: { hasSlept: true, ...more } },
        c: { at: [5.5, 2.5] },
      },
      { hour },
    );

  test("alone at 21:00: lie down, wake at 6:00 the next day with the crop grown (acceptance test 61)", async () => {
    const rig = await camp(21);
    const a = await rig.join("a");
    a.send("requestChunks", HOME_CHUNK);
    a.send("place", { slot: 0, ...at(4, 3) });
    expect(rig.transport.view).toMatchObject({ day: 1, minute: 15 * 60, weather: "weather.clear" });
    expect(a.send("interact", { verb: "sleep", ...at(2, 1) })).toBeUndefined();
    rig.run(2);
    expect(rig.transport.view.players.get(a.sessionId)?.action).toBe(4);
    rig.run(balance.sleep.settleSec * 20 - 2);

    expect(rig.host.state.clock).toEqual({ day: 2, tickOfDay: 0 });
    expect(a.events("nightSkipped")).toHaveLength(1);
    expect(a.events("morning")).toEqual([
      {
        kind: "morning",
        data: { day: 2, season: "season.spring", weather: rig.host.state.weather.today },
      },
    ]);
    expect(a.events("sleepVote")).toEqual([]);
    // It grew through the night on its wet ground (and once more if the morning brought rain).
    expect(stage(rig, 4, 3)).toBeGreaterThanOrEqual(2);
    const seen = a
      .got("tileEntityDelta")
      .flatMap((delta) => delta.changes)
      .filter((change) => "def" in change && change.def === "te.crop_turnip");
    expect(seen.at(-1)).toMatchObject({ state: { growable: { stage: stage(rig, 4, 3) } } });
    expect(a.player).toMatchObject({ lying: null, hasSlept: true, bed: at(2, 1) });
    rig.run(2);
    expect(rig.transport.view).toMatchObject({ day: 2, minute: 0 });
    expect(rig.transport.view.players.get(a.sessionId)?.action).toBe(0);

    // The bed and having slept are the character's own, and are saved with it.
    await rig.restart();
    expect((await rig.join("a")).player).toMatchObject({
      hasSlept: true,
      bed: at(2, 1),
      lying: null,
    });
    expect(rig.host.state.clock.day).toBe(2);
    expect(rig.host.state.counters["slept"]).toBe(1);
  });

  test("lying down at noon changes no clock (acceptance test 61)", async () => {
    const rig = await camp(12);
    const a = await rig.join("a");
    expect(a.send("interact", { verb: "sleep", ...at(2, 1) })).toBeUndefined();
    rig.run(200);
    expect(rig.host.state.clock).toEqual({ day: 1, tickOfDay: tickOfDayAt(12) + 200 });
    expect(a.events("nightSkipped")).toEqual([]);
    expect(a.player.hasSlept).toBe(true);
    expect(a.send("interact", { verb: "wake", ...at(2, 1) })).toBeUndefined();
    expect(a.player.lying).toBeNull();
  });

  test("three players: a vote, Stay up, and a night skipped after 60 s with nobody woozy (acceptance test 62)", async () => {
    const rig = await camp(21);
    const a = await rig.join("a");
    const b = await rig.join("b");
    const c = await rig.join("c");
    expect(a.send("interact", { verb: "sleep", ...at(2, 1) })).toBeUndefined();
    rig.run(1);
    const asked = { kind: "sleepVote", data: { secondsLeft: 60, sleepers: ["a"] } };
    for (const client of [a, b, c]) expect(client.events("sleepVote")).toEqual([asked]);

    // Only someone who is up can say so.
    expect(a.send("sleepVote", { stayUp: true })).toBe("not_allowed");
    expect(c.send("sleepVote", { stayUp: true })).toBeUndefined();
    const over = { kind: "sleepVote", data: { secondsLeft: 0, sleepers: [] } };
    for (const client of [a, b, c]) expect(client.events("sleepVote").at(-1)).toEqual(over);
    rig.run(61 * 20);
    expect(rig.host.state.clock.day).toBe(1);
    expect(a.events("sleepVote")).toHaveLength(2);

    // Lying down again asks again. This time nobody answers.
    a.send("interact", { verb: "wake", ...at(2, 1) });
    a.send("interact", { verb: "sleep", ...at(2, 1) });
    rig.run(1);
    expect(c.events("sleepVote").at(-1)).toEqual(asked);
    rig.run(60 * 20 - 1);
    expect(rig.host.state.clock.day).toBe(1);
    rig.run(1);
    expect(rig.host.state.clock).toEqual({ day: 2, tickOfDay: 0 });
    for (const client of [a, b, c]) {
      expect(client.events("nightSkipped")).toHaveLength(1);
      expect(woozy(client)).toBe(false);
      expect(client.got("modifierDelta")).toEqual([]);
    }
    // Only the one in bed has slept.
    expect(c.player.hasSlept).toBe(false);
    expect(a.player.hasSlept).toBe(true);
  });

  test("a bed someone lies in is taken", async () => {
    const rig = await Rig.of([LAWN], [BED], { a: { at: [1.5, 1.5] }, b: { at: [2.5, 2.5] } });
    const a = await rig.join("a");
    const b = await rig.join("b");
    expect(a.send("interact", { verb: "sleep", ...at(2, 1) })).toBeUndefined();
    expect(b.send("interact", { verb: "sleep", ...at(2, 1) })).toBe("bed_taken");
    a.walk(-1, 0, 1);
    expect(b.send("interact", { verb: "sleep", ...at(2, 1) })).toBeUndefined();
  });
});

describe("woozy (D-053, acceptance test 63)", () => {
  const late = () =>
    Rig.of(
      [LAWN],
      [BED],
      {
        a: { at: [1.5, 1.5], more: { hasSlept: true } },
        b: { at: [3.5, 2.5] },
      },
      { hour: 25.95 },
    );

  test("awake at 2:00: woozy until 8:00 for one who has slept before, never for one who has not", async () => {
    const rig = await late();
    const a = await rig.join("a");
    const b = await rig.join("b");
    rig.runUntil(() => rig.host.state.clock.day === 2, 100);
    const until = rig.host.tick + balance.time.woozyHours * HOUR;
    expect(a.got("modifierDelta")).toEqual([
      { added: [{ id: WOOZY, untilTick: until }], removed: [] },
    ]);
    expect(b.got("modifierDelta")).toEqual([]);
    rig.run(2);
    expect(rig.transport.view.players.get(a.sessionId)?.woozy).toBe(true);
    expect(rig.transport.view.players.get(b.sessionId)?.woozy).toBe(false);

    // Slower on its feet, by the number the client predicts with.
    const from = { a: a.player.body.y, b: b.player.body.y };
    a.walk(0, 1, 3);
    b.walk(0, 1, 3);
    expect((a.player.body.y - from.a) / (b.player.body.y - from.b)).toBeCloseTo(0.8, 5);

    rig.runUntil(() => !woozy(a), 3000);
    expect(rig.host.tick).toBe(until);
    expect(rig.host.state.clock.tickOfDay).toBe(tickOfDayAt(8));
    expect(a.got("modifierDelta").at(-1)).toEqual({ added: [], removed: [WOOZY] });
  });

  test("three seconds in a bed end it early", async () => {
    const rig = await late();
    const a = await rig.join("a");
    rig.runUntil(() => rig.host.state.clock.day === 2, 100);
    expect(woozy(a)).toBe(true);
    a.walk(-1, 0, 2);
    expect(a.send("interact", { verb: "sleep", ...at(2, 1) })).toBeUndefined();
    rig.run(balance.sleep.restSec * 20 - 1);
    expect(woozy(a)).toBe(true);
    rig.run(1);
    expect(woozy(a)).toBe(false);
    expect(a.got("modifierDelta").at(-1)).toEqual({ added: [], removed: [WOOZY] });
    // It was 6:00: there was no night to skip.
    expect(rig.host.state.clock.day).toBe(2);
    expect(a.events("nightSkipped")).toEqual([]);
  });
});

describe("falling (6.10, acceptance test 64)", () => {
  /** Walks off the west edge and waits to be set down again. */
  function fall(who: Client): void {
    for (let i = 0; i < 80 && who.player.body.fallMs === 0; i++) who.walk(-1, 0, 1, true);
    expect(who.player.body.fallMs).toBeGreaterThan(0);
    for (let i = 0; i < 60 && who.player.body.fallMs > 0; i++) who.walk(0, 0, 1);
    expect(who.player.body.fallMs).toBe(0);
  }

  test("a fall into the void ends beside the player's bed, or at the Azalea when the bed is gone", async () => {
    const rig = await Rig.of([LAWN], [{ def: "te.bed", at: [5, 3, 9] }], {
      a: { at: [4.5, 3.5], items: stacks("item.wood_axe") },
    });
    const a = await rig.join("a");
    expect(a.send("interact", { verb: "sleep", ...at(5, 3) })).toBeUndefined();
    fall(a);
    expect(a.player.body).toMatchObject({ x: 5.5, y: 4.5, h: 18 });
    expect(a.events("respawn")).toHaveLength(1);

    // The bed is picked up: the next fall ends where every new character starts.
    expect(a.send("breakStart", at(5, 3))).toBeUndefined();
    rig.runUntil(() => !rig.entity(5, 3, 9), 500);
    expect(a.player.bed).toEqual(at(5, 3));
    fall(a);
    expect(a.player.body).toMatchObject({ x: rig.zone.spawn.x, y: rig.zone.spawn.y, h: 18 });
    expect(a.events("respawn")).toHaveLength(2);
  });
});

describe("the lost and found (D-058, acceptance test 65)", () => {
  test("a drop left for 10 minutes is in the basket at the Azalea, and everyone is told", async () => {
    const twigs = one("item.twig", 3);
    const rig = await Rig.of(
      [LAWN],
      [{ def: "te.azalea_bud", at: [2, 1, 9] }],
      { a: { at: [1.5, 1.5], items: [one("item.pebble")] }, b: { at: [0.5, 3.5] } },
      { drops: [{ id: 1, stack: twigs, x: 6.5, y: 4.5, h: 18, despawnAtTick: 600 * 20 }] },
    );
    const a = await rig.join("a");
    const b = await rig.join("b");
    rig.run(600 * 20 - 1);
    expect(rig.onGround("item.twig")).toBe(3);
    rig.run(1);
    expect(rig.onGround("item.twig")).toBe(0);
    const told = [{ kind: "lostAndFound", data: { item: "item.twig", count: 3 } }];
    expect(a.events("lostAndFound")).toEqual(told);
    expect(b.events("lostAndFound")).toEqual(told);

    // It opens like a chest, gives what it holds and takes nothing.
    expect(a.send("interact", { verb: "open", ...at(2, 1) })).toBeUndefined();
    expect(a.got("containerOpen").at(-1)?.slots[0]).toEqual(twigs);
    const basket = { c: "container", slot: 0 };
    expect(
      a.send("moveItem", {
        from: { c: "inv", slot: 0 },
        to: { c: "container", slot: -1 },
        count: 1,
      }),
    ).toBe("not_allowed");
    expect(
      a.send("moveItem", { from: basket, to: { c: "inv", slot: -1 }, count: 3 }),
    ).toBeUndefined();
    expect(a.has("item.twig")).toBe(3);

    // What waits in the basket is saved with the world.
    await rig.restart();
    expect(rig.entity(2, 1, 9)?.state.container?.slots.every((slot) => slot === null)).toBe(true);
  });

  test("the starter island's bud is the basket, and an island saved before it had one gets it", async () => {
    const rig = await Rig.starter({ a: { at: [2.5, 4.5] } });
    await rig.join("a");
    const bud = [...rig.zone.tileEntities.values()].find((one) => one.def === "te.azalea_bud");
    expect(bud?.state.container?.slots).toHaveLength(27);
  });
});

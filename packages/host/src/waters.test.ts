import { balance } from "@azalea/content";
import { LAWN, stacks } from "@azalea/sim/testing";
import { describe, expect, test } from "vitest";
import { slackTicksOf } from "./WorldHost";
import { Rig, type Client } from "./testing/rig";

/**
 * Fishing and the shipping crate through real messages
 * (docs/24-milestone-v0.3-spec.md, 6.8, 6.9, 7 and 8): acceptance tests 126
 * and 129. The rules themselves are tested in packages/sim.
 */
const ROD = "item.wood_rod";
const WATER = { block: "block.water", from: [4, 2, 8] } as const;
const POND = { x: 4, y: 2, z: 8 };
const CRATE = { x: 2, y: 1, z: 9 };
const BED = { x: 4, y: 1, z: 9 };

function line(client: Client) {
  return client.player.fishing;
}

/** A pond, a cast, and the world run to the bite. Returns the last tick a hook is on time. */
async function biting(seed = 7) {
  const rig = await Rig.of(
    [LAWN, WATER],
    [],
    { a: { at: [1.5, 2.5], items: stacks(ROD) } },
    { hour: 10, seed },
  );
  const a = await rig.join("a");
  expect(a.send("cast", POND)).toBeUndefined();
  expect(a.got("fishing").at(-1)).toEqual({ state: "waiting", at: POND });
  rig.runUntil(() => line(a)?.state === "bite", 1000);
  expect(a.got("fishing").at(-1)).toEqual({ state: "bite" });
  const until = line(a)?.hookUntilTick ?? 0;
  return { rig, a, until };
}

/** Runs the world to a tick, then hooks. */
function hookAt(rig: Rig, a: Client, tick: number, clientTick?: number) {
  rig.run(tick - rig.host.state.tick);
  expect(rig.host.state.tick).toBe(tick);
  a.send("fishInput", { kind: "hook", ...(clientTick === undefined ? {} : { clientTick }) });
}

describe("judged on arrival (acceptance test 126)", () => {
  test("half the round trip is forgiven, never more than half the allowance", () => {
    expect(slackTicksOf([])).toBe(0);
    expect(slackTicksOf([100, 100])).toBe(1);
    const cap = Math.round((balance.minigame.rttAllowanceMs / 2000) * 20);
    expect(slackTicksOf([5000])).toBe(cap);
  });

  test("a hook one tick late misses with no round trip, and lands with one", async () => {
    const late = await biting();
    hookAt(late.rig, late.a, late.until + 1);
    expect(line(late.a)).toBeNull();
    expect(late.a.got("fishing").at(-1)).toEqual({ state: "lost" });

    const forgiven = await biting();
    forgiven.a.raw("ping", { seq: 1, rttMs: 100 });
    hookAt(forgiven.rig, forgiven.a, forgiven.until + 1);
    expect(line(forgiven.a)?.state).toBe("reeling");
    expect(forgiven.a.got("fishing").at(-1)).toMatchObject({ state: "reeling" });
  });

  test("a lying client tick changes nothing, and a claimed huge round trip is capped", async () => {
    const outcome = async (clientTick: number | undefined, rttMs?: number) => {
      const { rig, a, until } = await biting();
      if (rttMs !== undefined) a.raw("ping", { seq: 1, rttMs });
      hookAt(rig, a, until + 1, clientTick);
      return line(a)?.state ?? "gone";
    };
    const honest = await outcome(undefined, 100);
    expect(await outcome(0, 100)).toBe(honest);
    expect(await outcome(999_999, 100)).toBe(honest);

    // Five seconds of claimed lag still forgives only the allowance.
    const { rig, a, until } = await biting();
    a.raw("ping", { seq: 1, rttMs: 5000 });
    rig.run(until + slackTicksOf([5000]) + 1 - rig.host.state.tick);
    expect(a.send("fishInput", { kind: "hook" })).toBe("no_session");
    expect(line(a)).toBeNull();
  });

  test("taps have a bucket of their own", async () => {
    const { rig, a } = await biting();
    // Far more taps than the action bucket holds: none is refused as rate limited until its own bucket runs dry.
    for (let i = 0; i < balance.net.rates.minigame.burst; i++) {
      a.send("fishInput", { kind: "tap" });
    }
    const limited = a.got("reject").filter((reject) => reject.reason === "rate_limited");
    expect(limited).toHaveLength(0);
    expect(a.send("cast", POND)).not.toBe("rate_limited");
    rig.run(1);
    expect(rig.host.state.players.has("a")).toBe(true);
  });
});

describe("paid while away (acceptance test 129)", () => {
  test("an offline player is paid at the night skip, once, and told when they come back", async () => {
    const rig = await Rig.of(
      [LAWN],
      [
        { def: "te.shipping_crate", at: [2, 1, 9] },
        { def: "te.bed", at: [4, 1, 9] },
      ],
      {
        a: { at: [1.5, 1.5], items: stacks("item.turnip", 6) },
        b: { at: [3.5, 2.5] },
      },
      { hour: 21 },
    );
    const a = await rig.join("a");
    const b = await rig.join("b");
    expect(a.send("interact", { verb: "ship", ...CRATE })).toBeUndefined();
    a.leave();
    // Past the grace period, so the character is gone from the world.
    rig.wait(balance.player.disconnectGraceSec + 1);
    rig.run(1);
    expect(rig.host.state.players.has("a")).toBe(false);

    // b sleeps alone: the night passes and one morning comes.
    expect(b.send("interact", { verb: "sleep", ...BED })).toBeUndefined();
    rig.runUntil(() => rig.host.state.clock.day === 2, 200);
    const owed = rig.host.state.unpaid["a"];
    expect(owed?.lines).toEqual([{ item: "item.turnip", count: 6, pels: owed?.pels }]);
    expect(owed?.pels).toBeGreaterThan(0);
    expect(b.got("walletDelta")).toEqual([]);

    const back = await rig.join("a");
    expect(back.got("welcome")[0]?.character.pels).toBe(owed?.pels);
    expect(back.events("payout")).toEqual([
      {
        kind: "payout",
        data: {
          pels: owed?.pels,
          lines: [{ item: "item.turnip", count: 6, pels: owed?.pels }],
          away: true,
        },
      },
    ]);
    expect(rig.host.state.unpaid["a"]).toBeUndefined();

    // Saved and loaded, nobody is paid twice.
    await rig.restart();
    expect(rig.host.state.unpaid["a"]).toBeUndefined();
  });

  test("an online player is paid at 6:00 with a wallet delta and a payout", async () => {
    const rig = await Rig.of(
      [LAWN],
      [{ def: "te.shipping_crate", at: [2, 1, 9] }],
      { a: { at: [1.5, 1.5], items: stacks("item.turnip", 2) } },
      { hour: 27.95 },
    );
    const a = await rig.join("a");
    expect(a.send("interact", { verb: "ship", ...CRATE })).toBeUndefined();
    rig.runUntil(() => rig.host.state.clock.day === 2, 200);
    const [wallet] = a.got("walletDelta");
    expect(wallet).toMatchObject({ reason: "crate" });
    expect(wallet?.gained).toBe(wallet?.pels);
    expect(a.events("payout")[0]?.data).toMatchObject({ pels: wallet?.pels, away: false });
  });
});

describe("the crate screen and easy minigames (PR 14)", () => {
  test("whoever opens a crate hears which stacks are theirs and what sold today", async () => {
    const rig = await Rig.of(
      [LAWN],
      [{ def: "te.shipping_crate", at: [2, 1, 9] }],
      {
        a: { at: [1.5, 1.5], items: stacks("item.turnip", 2) },
        b: { at: [3.5, 2.5], items: stacks("item.carrot", 1) },
      },
      { hour: 12 },
    );
    const a = await rig.join("a");
    const b = await rig.join("b");
    expect(a.send("interact", { verb: "ship", ...CRATE })).toBeUndefined();
    expect(b.send("interact", { verb: "open", ...CRATE })).toBeUndefined();
    expect(b.got("crate").at(-1)).toMatchObject({ ...CRATE, sold: {} });
    expect(b.got("crate").at(-1)?.mine.slice(0, 2)).toEqual([false, false]);
    expect(
      b.send("moveItem", {
        from: { c: "inv", slot: 0 },
        to: { c: "container", slot: -1 },
        count: 1,
      }),
    ).toBeUndefined();
    rig.run(1);
    expect(b.got("crate").at(-1)?.mine.slice(0, 2)).toEqual([false, true]);
    // a never opened it, so a hears nothing about it.
    expect(a.got("crate")).toEqual([]);
  });

  test("easy minigames reach the rules", async () => {
    const { rig, a } = await biting();
    void rig;
    expect(a.send("setEasy", { easy: true })).toBeUndefined();
    expect(a.player.easy).toBe(true);
  });
});

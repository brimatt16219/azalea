import { HOME_ZONE } from "@azalea/content";
import type { GameState } from "@azalea/sim";
import { World } from "@azalea/sim/testing";
import { describe, expect, test } from "vitest";
import { Rig } from "./testing/rig";
import { publicEntity } from "./WorldHost";

/**
 * v0.5 stage C, the sky-boat through real messages
 * (docs/26-milestone-v0.5-spec.md, 5.5 to 5.7 and 7.1 to 7.3): test 229 on
 * the wire. The rules themselves are tested in packages/sim.
 */
const DOCK = [3, 1, 9] as const;
const [DX, DY, DZ] = DOCK;
const DRIFT = {
  id: "d1",
  kind: "drift.grove",
  seed: 3,
  region: "region.home_skies",
  leavesDay: 99,
};

/** A lawn with a dock on it, a drifting island about, and Ada beside the dock with a boat. */
async function harbor(): Promise<Rig> {
  const world = World.of(
    [{ block: "block.grass", from: [0, 0, 8], to: [8, 6, 8] }],
    [{ def: "te.sky_dock", at: DOCK }],
    { hour: 8 },
  );
  const game: GameState = { ...world.state, drifting: [DRIFT] };
  return Rig.ofGame(game, {
    ada: { at: [2.5, 1.5], items: [{ item: "item.sky_boat", count: 1 }] },
  });
}

type DockState = { dock?: { boats?: readonly unknown[] } } | undefined;

function boatsAtDock(rig: Rig): number {
  const dock = rig.host.state.zones[HOME_ZONE]?.tileEntities.get(`${DX},${DY},${DZ}`);
  return (dock?.state as DockState)?.dock?.boats?.length ?? 0;
}

/** Boats waiting at every dock in the world. */
function boatsDocked(rig: Rig): number {
  let boats = 0;
  for (const zone of Object.values(rig.host.state.zones)) {
    for (const entity of zone.tileEntities.values()) {
      boats += (entity.state as DockState)?.dock?.boats?.length ?? 0;
    }
  }
  return boats;
}

describe("the sky-boat on the wire (5.5, 7.1)", () => {
  test("a dock tells everyone how many boats wait at it, so the client can offer a seat", async () => {
    const rig = await harbor();
    const ada = await rig.join("ada");
    const dock = () => rig.host.state.zones[HOME_ZONE]?.tileEntities.get(`${DX},${DY},${DZ}`);
    expect(publicEntity(dock() ?? never()).state.boats).toBeUndefined();
    expect(ada.send("place", { slot: 0, x: DX, y: DY, z: DZ })).toBeUndefined();
    expect(publicEntity(dock() ?? never()).state.boats).toBe(1);
  });

  test("229: the welcome tells the sky; aboard, a voyage is told to those on it, then where it landed", async () => {
    const rig = await harbor();
    const ada = await rig.join("ada");
    expect(ada.got("welcome")[0]?.sky.drifting.map((one) => one.id)).toEqual(["d1"]);
    expect(ada.got("welcome")[0]?.voyage).toBeNull();

    expect(ada.send("place", { slot: 0, x: DX, y: DY, z: DZ })).toBeUndefined();
    expect(boatsAtDock(rig)).toBe(1);
    expect(ada.send("boat", { op: "board", x: DX, y: DY, z: DZ })).toBeUndefined();
    // An island that is not there.
    expect(ada.send("boat", { op: "set", to: { kind: "island", id: "island.nowhere" } })).toBe(
      "wrong_target",
    );
    expect(ada.send("boat", { op: "set", to: { kind: "drift", id: "d1" } })).toBeUndefined();

    const [voyage] = ada.got("voyage");
    expect(voyage?.to).toEqual({ kind: "drift", id: "d1" });
    expect(voyage?.riders).toEqual(["ada"]);
    expect(ada.player.zoneId).toBe(voyage?.zoneId);
    expect(boatsAtDock(rig)).toBe(0);

    rig.runUntil(() => ada.got("landed").length > 0, 2000);
    expect(ada.got("landed")[0]).toEqual({ to: { kind: "drift", id: "d1" }, found: false });
    expect(ada.player.zoneId).not.toBe(voyage?.zoneId);
    expect(voyage && rig.host.state.zones[voyage.zoneId]).toBeUndefined();
  });

  test("a change to the sky is sent to everyone once", async () => {
    const rig = await harbor();
    const ada = await rig.join("ada");
    rig.patchGame((game) => ({
      ...game,
      islands: {
        "island.mushroom_hollow": { seed: 1, waystone: true, bossSoothed: false, found: [] },
      },
    }));
    // Anything that happens in a step lets the host notice.
    ada.send("place", { slot: 0, x: DX, y: DY, z: DZ });
    ada.send("boat", { op: "board", x: DX, y: DY, z: DZ });
    const skies = ada.got("sky");
    expect(skies).toHaveLength(1);
    expect(skies[0]?.islands.map((one) => [one.id, one.waystone])).toEqual([
      ["island.mushroom_hollow", true],
    ]);
  });

  test("a voyage under way when the world stops lands as it starts again, so its boat is never lost", async () => {
    const rig = await harbor();
    const ada = await rig.join("ada");
    ada.send("place", { slot: 0, x: DX, y: DY, z: DZ });
    ada.send("boat", { op: "board", x: DX, y: DY, z: DZ });
    expect(ada.send("boat", { op: "set", to: { kind: "drift", id: "d1" } })).toBeUndefined();
    rig.run(20);
    expect(boatsAtDock(rig)).toBe(0);

    await rig.restart();
    expect(Object.keys(rig.host.state.zones).some((id) => id.startsWith("voyage:"))).toBe(false);
    // It landed where it was going, and waits at that dock.
    expect(boatsDocked(rig)).toBe(1);
    // Ada comes back at home, never in the sky.
    const back = await rig.join("ada");
    expect(back.player.zoneId).toBe(HOME_ZONE);
  });
});

describe("the grappling hook on the wire (5.8)", () => {
  test("235: a hook thrown at a ledge across a gap pulls the player there; one too far is refused", async () => {
    const world = World.of(
      [
        { block: "block.grass", from: [0, 0, 8], to: [6, 4, 8] },
        { block: "block.grass", from: [10, 0, 8], to: [14, 4, 8] },
      ],
      [],
      { hour: 8 },
    );
    const rig = await Rig.ofGame(world.state, {
      ada: { at: [2.5, 2.5], items: [{ item: "item.grappling_hook", count: 1 }] },
    });
    const ada = await rig.join("ada");
    expect(ada.send("interact", { verb: "grapple", x: 11, y: 2, z: 8 })).toBe("too_far");
    expect(ada.send("interact", { verb: "grapple", x: 10, y: 2, z: 8 })).toBeUndefined();
    rig.runUntil(() => (rig.host.state.players.get("ada")?.body.x ?? 0) > 10, 200);
    expect(rig.host.state.players.get("ada")?.body).toMatchObject({ x: 10.5, y: 2.5, h: 18 });
  });
});

describe("aboard and the chart's counts on the wire (5.5, 11.1)", () => {
  test("sitting in the boat tells us the helm, getting out tells us nothing is held", async () => {
    const rig = await harbor();
    const ada = await rig.join("ada");
    const bo = await rig.join("bo");
    ada.send("place", { slot: 0, x: DX, y: DY, z: DZ });
    expect(ada.send("boat", { op: "board", x: DX, y: DY, z: DZ })).toBeUndefined();
    expect(ada.got("aboard").at(-1)?.at).toEqual({ x: DX, y: DY, z: DZ, helm: true });
    rig.runUntil(() => true, 2);
    expect(bo.send("boat", { op: "board", x: DX, y: DY, z: DZ })).toBeUndefined();
    expect(bo.got("aboard").at(-1)?.at).toEqual({ x: DX, y: DY, z: DZ, helm: false });
    // Ada gets out, and Bo has the helm.
    expect(ada.send("boat", { op: "leave" })).toBeUndefined();
    expect(ada.got("aboard").at(-1)?.at).toBeNull();
    expect(bo.got("aboard").at(-1)?.at).toEqual({ x: DX, y: DY, z: DZ, helm: true });
  });

  test("a found island's completion comes with the sky", async () => {
    const rig = await harbor();
    const ada = await rig.join("ada");
    ada.send("place", { slot: 0, x: DX, y: DY, z: DZ });
    ada.send("boat", { op: "board", x: DX, y: DY, z: DZ });
    ada.send("boat", { op: "set", to: { kind: "drift", id: "d1" } });
    rig.runUntil(() => ada.got("landed").length > 0, 2000);
    // A drift is not an island: nothing to count yet, and every island listed has its counts.
    for (const island of ada.got("sky").at(-1)?.islands ?? []) {
      expect(island.completion.boss[1]).toBe(1);
    }
    expect(ada.got("aboard").at(-1)?.at).toBeNull();
  });
});

describe("the Wayfarer's compass on the wire (D-247)", () => {
  test("on an island, whoever carries it is told where it points, and nobody else", async () => {
    const world = World.of(
      [{ block: "block.grass", from: [0, 0, 8], to: [8, 6, 8] }],
      [{ def: "te.sky_dock", at: DOCK }],
      { hour: 8 },
    );
    const rig = await Rig.ofGame(world.state, {
      ada: {
        at: [2.5, 1.5],
        items: [
          { item: "item.sky_boat", count: 1 },
          { item: "item.compass", count: 1 },
        ],
      },
      bo: { at: [4.5, 4.5] },
    });
    const ada = await rig.join("ada");
    const bo = await rig.join("bo");
    rig.run(40);
    // Nothing is left to find at home.
    expect(ada.got("compass")).toEqual([]);
    ada.send("place", { slot: 0, x: DX, y: DY, z: DZ });
    ada.send("boat", { op: "board", x: DX, y: DY, z: DZ });
    expect(
      ada.send("boat", { op: "set", to: { kind: "island", id: "island.mushroom_hollow" } }),
    ).toBeUndefined();
    rig.runUntil(() => ada.got("landed").length > 0, 2000);
    rig.run(40);
    const [told] = ada.got("compass");
    expect(told?.target).not.toBeNull();
    // Only once while it points at the same thing, and never to a friend.
    expect(ada.got("compass")).toHaveLength(1);
    expect(bo.got("compass")).toEqual([]);
  });
});

describe("sailing home on the wire (v0.5, 5.11, 6.6)", () => {
  test("245: a heading at the Helm is sent to everyone in the sky view", async () => {
    const pieces = [
      { def: "te.mast_bearing", at: [1, 1, 9] as const },
      ...[2, 3, 4, 5, 6, 7, 8, 9].map((x) => ({ def: "te.sail", at: [x, 1, 9] as const })),
      { def: "te.helm", at: [4, 4, 9] as const },
    ];
    const world = World.of([{ block: "block.grass", from: [0, 0, 8], to: [10, 6, 8] }], pieces, {
      hour: 8,
    });
    const game: GameState = {
      ...world.state,
      flags: { "bloom.1": true, "bloom.2": true },
      weather: { ...world.state.weather, wind: "breeze" },
    };
    const rig = await Rig.ofGame(game, { ada: { at: [4.5, 5.5] }, bo: { at: [6.5, 5.5] } });
    const ada = await rig.join("ada");
    const bo = await rig.join("bo");
    expect(ada.got("welcome")[0]?.sky.voyage).toBeNull();
    // A look at the Helm tells only whoever looked how much sail home has (D-192).
    expect(ada.send("helm", { x: 4, y: 4, z: 9 })).toBeUndefined();
    expect(ada.got("helm").at(-1)).toEqual({ x: 4, y: 4, z: 9, sails: 8 });
    expect(bo.got("helm")).toHaveLength(0);
    expect(ada.send("setHeading", { x: 4, y: 1, z: 9, region: "region.trade_winds" })).toBe(
      "wrong_target",
    );
    expect(
      ada.send("setHeading", { x: 4, y: 4, z: 9, region: "region.trade_winds" }),
    ).toBeUndefined();
    rig.run(1);
    const day = game.clock.day;
    expect(bo.got("sky").at(-1)?.voyage).toEqual({ to: "region.trade_winds", arriveDay: day + 2 });
  });
});

function never(): never {
  throw new Error("missing");
}

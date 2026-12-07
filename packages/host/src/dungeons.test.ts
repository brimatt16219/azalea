import { balance, content } from "@azalea/content";
import { openDungeon } from "@azalea/sim";
import { LAWN, World, stacks } from "@azalea/sim/testing";
import { describe, expect, test } from "vitest";
import { Rig } from "./testing/rig";

/**
 * Dungeons over real messages (docs/25-milestone-v0.4-spec.md, 6.9 and 7.2).
 * The rules are tested in packages/sim.
 */
const ZONE = "zone.meadow_shelf";
const CHEST = { x: 101, y: 19, z: 9 };

function burrowGame() {
  const dungeon = content.dungeons.find((one) => one.id === "dungeon.hollow_burrow");
  if (!dungeon) throw new Error("no Hollow Burrow");
  const home = World.of([LAWN]).state;
  return openDungeon(
    home,
    dungeon,
    { content, balance },
    { zoneId: "home", x: 2.5, y: 1.5, h: 18 },
  );
}

const activate = (at: { x: number; y: number; z: number }) => ({ verb: "activate", ...at });

describe("activate in a dungeon", () => {
  test("a chest: its things to the opener, the moment and the group's key to everyone in the dungeon, its look to all", async () => {
    const rig = await Rig.ofGame(burrowGame(), {
      ada: { at: [101.5, 20.5], more: { zoneId: ZONE } },
      bo: { at: [102.5, 20.5], more: { zoneId: ZONE } },
      cy: { at: [1.5, 1.5] },
    });
    const ada = await rig.join("ada");
    const bo = await rig.join("bo");
    const cy = await rig.join("cy");
    // Coming in, each is told what the group has done here; someone at home is not.
    expect(ada.got("dungeon")).toEqual([
      {
        zoneId: ZONE,
        dungeon: "dungeon.hollow_burrow",
        keys: {},
        keeperKey: false,
        cleared: [],
        solved: [],
        murals: [],
      },
    ]);
    expect(cy.got("dungeon")).toEqual([]);
    ada.send("requestChunks", { zoneId: ZONE, coords: [{ cx: 6, cy: 1 }] });
    bo.send("requestChunks", { zoneId: ZONE, coords: [{ cx: 6, cy: 1 }] });
    rig.transport.clear();

    expect(ada.send("interact", activate(CHEST))).toBeUndefined();
    const [opened] = bo.got("dungeonEvent");
    expect(opened).toMatchObject({ kind: "chestOpened", ...CHEST, by: "ada", key: "small" });
    expect(bo.got("dungeon").at(-1)?.keys).toEqual({ warren: 1 });
    expect(cy.got("dungeonEvent")).toEqual([]);
    expect(bo.got("tileEntityDelta").flatMap((one) => one.changes)).toContainEqual(
      expect.objectContaining({ ...CHEST, state: { fixture: { look: "open" } } }),
    );
    // Only the look goes out: its lock and pair stay on the host.
    const chunk = ada.got("chunk").find((one) => one.zoneId === ZONE);
    for (const piece of chunk?.tileEntities ?? []) {
      expect(Object.keys(piece.state.fixture ?? {})).toEqual(piece.state.fixture ? ["look"] : []);
    }

    // A chest opens once.
    expect(ada.send("interact", activate(CHEST))).toBe("not_allowed");
    expect(rig.host.state.zones[ZONE]?.dungeon?.keys).toEqual({ warren: 1 });
  });

  test("what the group has done survives a restart", async () => {
    const rig = await Rig.ofGame(burrowGame(), {
      ada: { at: [101.5, 20.5], more: { zoneId: ZONE } },
    });
    const ada = await rig.join("ada");
    expect(ada.send("interact", activate(CHEST))).toBeUndefined();
    await rig.runSaving(5);
    await rig.restart();
    const back = await rig.join("ada");
    expect(back.got("dungeon").at(-1)?.keys).toEqual({ warren: 1 });
    expect(rig.host.state.zones[ZONE]?.tileEntities.get("101,19,9")?.state.fixture?.look).toBe(
      "open",
    );
    // The links kept where they lead.
    expect(rig.host.state.zones[ZONE]?.tileEntities.get("36,15,9")?.state.link?.to).toMatchObject({
      x: 63.5,
      y: 2.5,
    });
  });

  test("the Seed Sling over messages: the seed's flight to everyone there, the bell's look, the puzzle", async () => {
    const rig = await Rig.ofGame(burrowGame(), {
      ada: { at: [156.5, 27.5], items: stacks("item.seed_sling"), more: { zoneId: ZONE } },
      bo: { at: [155.5, 24.5], more: { zoneId: ZONE } },
    });
    const ada = await rig.join("ada");
    const bo = await rig.join("bo");
    bo.send("requestChunks", {
      zoneId: ZONE,
      coords: [
        { cx: 9, cy: 1 },
        { cx: 10, cy: 1 },
      ],
    });
    // Ada walks east a step, so she faces the socket.
    ada.walk(1, 0, 1);
    rig.transport.clear();
    expect(ada.send("interact", { verb: "use", slot: 0 })).toBeUndefined();
    expect(bo.got("slung")).toEqual([expect.objectContaining({ profileId: "ada", hit: "socket" })]);
    expect(bo.got("tileEntityDelta").flatMap((one) => one.changes)).toContainEqual(
      expect.objectContaining({ x: 158, y: 27, z: 9, state: { fixture: { look: "grown" } } }),
    );
    expect(bo.got("blockDelta").flatMap((one) => one.changes)).toContainEqual(
      expect.objectContaining({ x: 160, y: 27, z: 8 }),
    );
  });
});

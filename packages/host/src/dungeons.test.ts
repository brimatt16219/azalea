import { GROUND_Z, HOME_ZONE, balance, content } from "@azalea/content";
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
  test("a chest: its things to the opener, the moment and the group's key to everyone in the dungeon, who opened it to all", async () => {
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
        soothed: [],
        visited: [],
        mapFound: false,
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
      expect.objectContaining({ ...CHEST, state: { fixture: { look: "open", opened: ["ada"] } } }),
    );
    // Only the look goes out (and a chest's openers): its lock and pair stay on the host.
    const chunk = ada.got("chunk").find((one) => one.zoneId === ZONE);
    for (const piece of chunk?.tileEntities ?? []) {
      for (const key of Object.keys(piece.state.fixture ?? {})) {
        expect(["look", "opened"]).toContain(key);
      }
    }

    // A chest opens once for each character.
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

  test("a soothed mini-boss's gift goes to everyone in the dungeon, with the moment", async () => {
    const rig = await Rig.ofGame(burrowGame(), {
      ada: { at: [142.5, 31.5], more: { zoneId: ZONE } },
      bo: { at: [120.5, 27.5], more: { zoneId: ZONE } },
    });
    const ada = await rig.join("ada");
    const bo = await rig.join("bo");
    rig.run(1);
    const zone = rig.host.state.zones[ZONE];
    const prickle = zone?.combat?.creatures.find((one) => one.def === "creature.old_prickle");
    expect(prickle).toBeDefined();
    // Soothed between ticks, as a last hit would.
    const combat = zone?.combat;
    if (!zone || !combat || !prickle) throw new Error("no fight");
    const creatures = combat.creatures.map((one) =>
      one.id === prickle.id ? { ...one, health: 0 } : one,
    );
    rig.patchGame((game) => ({
      ...game,
      zones: { ...game.zones, [ZONE]: { ...zone, combat: { ...combat, creatures } } },
    }));
    rig.transport.clear();
    rig.run(1);
    const gifts = bo.got("dungeonEvent").filter((one) => one.kind === "gave");
    expect(gifts.map((one) => (one.kind === "gave" ? one.profileId : ""))).toEqual(["ada", "bo"]);
    expect(ada.got("dungeon").at(-1)?.soothed).toEqual(["creature.old_prickle"]);
  });
});

describe("docking (6.9, test 164)", () => {
  const DAY = balance.time.hoursPerDay * balance.time.ticksPerHour;

  test("the island drifts in at 6:00 for everyone, and is there after a restart", async () => {
    const world = World.starter();
    world.step({ type: "finishQuests", quests: ["quest.sprout.island_drifts"] });
    world.step({ type: "setClock", day: 1, tickOfDay: DAY - 2 });
    const rig = await Rig.ofGame(world.state, { ada: { at: [2.5, 2.5] } });
    const ada = await rig.join("ada");
    rig.run(4);
    expect(ada.got("docked")).toEqual([{ dungeon: "dungeon.hollow_burrow", zoneId: ZONE }]);
    await rig.runSaving(5);
    await rig.restart();
    await rig.join("ada");
    const island = rig.host.state.zones[ZONE];
    expect(island?.tileEntities.get("42,27,9")?.state.link?.to).toMatchObject({
      zoneId: HOME_ZONE,
    });
    const [x, y] = content.dungeons[0]?.dock.at ?? [0, 0];
    const plank = rig.host.state.zones[HOME_ZONE]?.tileEntities.get(`${x},${y},${GROUND_Z + 1}`);
    expect(plank?.state.link?.to).toMatchObject({ zoneId: ZONE });
  });
});

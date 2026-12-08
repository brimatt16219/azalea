import { balance, eddies, HOME_ZONE } from "@azalea/content";
import { World } from "@azalea/sim/testing";
import { describe, expect, test } from "vitest";
import { Rig } from "./testing/rig";

/**
 * v0.5 stage D, the Eddy through real messages (docs/26-milestone-v0.5-spec.md,
 * 5.10, 7.1 and 7.2): a run told to those in it, a boon picked on the wire,
 * and a run that is never saved. The rules are tested in packages/sim.
 */
const EDDY = eddies[0];
const ISLET = EDDY.islet;
const DAY = balance.time.hoursPerDay * balance.time.ticksPerHour;

/** A world whose Eddy has docked at dawn, Ada at the whirl stone. */
async function islet(): Promise<Rig> {
  const world = World.starter();
  world.join("zed", 2.5, 2.5);
  world.step({ type: "finishQuests", quests: [...EDDY.docksAfter] });
  world.step({ type: "setClock", day: world.state.clock.day, tickOfDay: DAY - 1 });
  world.tick(1);
  world.step({ type: "leave", profileId: "zed" });
  return Rig.ofGame(
    { ...world.state, blooms: 2 },
    { ada: { at: [6.5, 7.5], more: { zoneId: ISLET } } },
  );
}

describe("the Eddy on the wire (5.10, 7.1)", () => {
  test("a run is told to its player, wave by wave, and a boon offered is picked and shown held", async () => {
    const rig = await islet();
    const ada = await rig.join("ada");
    expect(ada.got("welcome")[0]?.eddy).toBeNull();
    expect(ada.send("eddy", { op: "start", depth: 9 })).toBeDefined();
    expect(ada.send("eddy", { op: "start", depth: 3 })).toBeUndefined();
    expect(ada.player.zoneId.startsWith("eddy:")).toBe(true);
    expect(ada.got("eddy").at(-1)?.run).toMatchObject({ depth: 3, wave: 0, offers: [] });

    // Nothing lands on her, and wave 1 is cleared at once.
    rig.patchGame((game) => {
      const players = new Map(game.players);
      const player = players.get("ada");
      if (player)
        players.set("ada", { ...player, combat: { ...player.combat, safeUntilTick: 1e9 } });
      return { ...game, players };
    });
    rig.runUntil(() => ada.got("eddy").at(-1)?.run?.wave === 1, 400);
    rig.patchGame((game) => {
      const zones = { ...game.zones };
      const id = ada.player.zoneId;
      const zone = zones[id];
      if (zone?.combat) {
        const creatures = zone.combat.creatures.map((one) => ({ ...one, health: 0 }));
        zones[id] = { ...zone, combat: { ...zone.combat, creatures } };
      }
      return { ...game, zones };
    });
    rig.runUntil(() => (ada.got("eddy").at(-1)?.run?.offers.length ?? 0) > 0, 400);
    const run = ada.got("eddy").at(-1)?.run;
    expect(run?.tokens).toBe(balance.eddy.tokens[2]);
    const boon = run?.offers[0]?.[0] ?? "";
    expect(ada.send("eddy", { op: "boon", boon })).toBeUndefined();
    expect(ada.got("eddy").at(-1)?.run?.offers).toEqual([]);
    // What she holds comes back in the view, for the HUD; a heal is spent at once.
    const held = ada.got("eddy").at(-1)?.run?.picked ?? [];
    expect(held).toEqual(boon === "mend" ? [] : [boon]);
  });

  test("a run is never saved: after a restart the arena is gone and its player comes back home", async () => {
    const rig = await islet();
    const ada = await rig.join("ada");
    ada.send("eddy", { op: "start", depth: 1 });
    const id = ada.player.zoneId;
    rig.run(5);
    await rig.restart();
    expect(rig.host.state.zones[id]).toBeUndefined();
    expect(rig.host.state.zones[ISLET]).toBeDefined();
    const back = await rig.join("ada");
    expect(back.player.zoneId).toBe(HOME_ZONE);
  });
});

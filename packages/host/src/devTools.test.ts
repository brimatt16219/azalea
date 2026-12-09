import { balance, content } from "@azalea/content";
import { gameLookups } from "@azalea/sim";
import { describe, expect, test } from "vitest";
import { DEV_KITS, devKit } from "./devKits";
import { Rig } from "./testing/rig";

/** Dev tools (D-086): stage presets and small helpers, only where the server allows them. */

const SPAWN = { at: [2.5, 4.5] as const };
const lookups = gameLookups(content);

describe("dev tools", () => {
  test("every preset has an id of its own", () => {
    const ids = DEV_KITS.map((kit) => kit.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  test("every preset names things, quests and weather that exist", () => {
    for (const kit of DEV_KITS) {
      for (const stack of kit.items) expect(lookups.item(stack.item), stack.item).toBeDefined();
      for (const quest of kit.quests ?? []) expect(lookups.quest(quest), quest).toBeDefined();
      if (kit.weather) expect(lookups.weather(kit.weather), kit.weather).toBeDefined();
      expect(kit.items.length).toBeLessThanOrEqual(
        balance.inventory.hotbarSlots + balance.inventory.bagSlots,
      );
    }
  });

  test("off by default: the welcome says so and every dev message is refused", async () => {
    const rig = await Rig.starter({ ada: SPAWN });
    const ada = await rig.join("ada");
    expect(ada.got("welcome")[0]?.devTools).toBeNull();
    expect(ada.send("dev", { do: "kit", kit: "waters" })).toBe("not_allowed");
    expect(ada.send("dev", { do: "pels", pels: 100 })).toBe("not_allowed");
    expect(ada.has("item.wood_rod")).toBe(0);
    expect(ada.player.pels).toBe(0);
  });

  test("a preset fills the bag and opens its stage, and the helpers work", async () => {
    const rig = await Rig.starter({ ada: SPAWN });
    await rig.allowDevTools();
    const ada = await rig.join("ada");
    expect(ada.got("welcome")[0]?.devTools?.kits.map((kit) => kit.id)).toContain("waters");

    expect(ada.send("dev", { do: "kit", kit: "waters" })).toBeUndefined();
    expect(ada.has("item.wood_rod")).toBe(1);
    expect(rig.host.state.flags["bloom.1"]).toBe(true);

    expect(ada.send("dev", { do: "give", item: "item.cobblestone", count: 30 })).toBeUndefined();
    expect(ada.has("item.cobblestone")).toBe(30);
    expect(ada.send("dev", { do: "give", item: "item.not_a_thing", count: 1 })).toBe("not_allowed");
    expect(ada.send("dev", { do: "kit", kit: "no_such_kit" })).toBe("not_allowed");

    expect(ada.send("dev", { do: "pels", pels: 250 })).toBeUndefined();
    expect(ada.player.pels).toBe(250);
    expect(ada.got("walletDelta").at(-1)).toMatchObject({ pels: 250, reason: "dev" });

    expect(ada.send("dev", { do: "hour", hour: 20 })).toBeUndefined();
    const { dayStartHour, ticksPerHour } = balance.time;
    expect(rig.host.state.clock.tickOfDay).toBe((20 - dayStartHour) * ticksPerHour);

    const capstone = devKit("bloom")?.quests?.[0];
    expect(ada.send("dev", { do: "kit", kit: "bloom" })).toBeUndefined();
    if (capstone) expect(rig.host.state.quests[capstone]).toBeDefined();
  });

  test("the burrow kit docks the Hollow Burrow at once, for a playtest of the dungeon", async () => {
    const rig = await Rig.starter({ ada: SPAWN });
    await rig.allowDevTools();
    const ada = await rig.join("ada");
    expect(ada.send("dev", { do: "kit", kit: "burrow" })).toBeUndefined();
    expect(ada.has("item.twig_blade")).toBe(1);
    rig.run(2);
    expect(ada.got("docked")).toEqual([
      { dungeon: "dungeon.hollow_burrow", zoneId: "zone.meadow_shelf" },
    ]);
    expect(rig.host.state.zones["zone.meadow_shelf"]).toBeDefined();
  });

  test("the eddy kit docks the Eddy's islet, with a gangplank at the pier's end", async () => {
    const rig = await Rig.starter({ ada: SPAWN });
    await rig.allowDevTools();
    const ada = await rig.join("ada");
    expect(ada.send("dev", { do: "kit", kit: "eddy" })).toBeUndefined();
    rig.run(2);
    const eddy = content.eddies[0];
    expect(rig.host.state.zones[eddy?.islet ?? ""]).toBeDefined();
    const [x, y] = eddy?.dock.at ?? [0, 0];
    const home = rig.host.state.zones["home"];
    const plank = [...(home?.tileEntities.values() ?? [])].find(
      (one) => one.def === "te.gangplank" && one.x === x && one.y === y,
    );
    expect(plank?.state.link?.to?.zoneId).toBe(eddy?.islet);
  });

  test("the roost kit docks the Gale Roost north of the island (D-196)", async () => {
    const rig = await Rig.starter({ ada: SPAWN });
    await rig.allowDevTools();
    const ada = await rig.join("ada");
    expect(ada.send("dev", { do: "kit", kit: "roost" })).toBeUndefined();
    rig.run(2);
    expect(ada.got("docked")).toEqual([
      { dungeon: "dungeon.gale_roost", zoneId: "zone.storm_reef" },
    ]);
    expect(rig.host.state.zones["zone.storm_reef"]).toBeDefined();
  });

  test("a full bag takes nothing, all or nothing", async () => {
    const full = Array.from({ length: 36 }, () => ({ item: "item.leaves", count: 64 }));
    const rig = await Rig.starter({ ada: { ...SPAWN, items: full } });
    await rig.allowDevTools();
    const ada = await rig.join("ada");
    expect(ada.send("dev", { do: "kit", kit: "machines" })).toBe("inventory_full");
    expect(ada.has("item.sieve")).toBe(0);
  });
});

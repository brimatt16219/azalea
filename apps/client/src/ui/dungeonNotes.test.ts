import { en } from "@azalea/content";
import { describe, expect, test } from "vitest";
import type { DungeonEvent } from "../net/WorldMirror";
import {
  dungeonMapItems,
  dungeonNote,
  floorIndexAt,
  floorMap,
  hasDungeonMap,
  islandName,
  placeAt,
} from "./dungeonNotes";

/** What the HUD says about places and dungeon news (docs/25-milestone-v0.4-spec.md, 7.2). */

const BURROW = "dungeon.hollow_burrow";
const ZONE = "zone.meadow_shelf";

describe("the place we stand in", () => {
  test("home, or the floor of the dungeon under our feet, floors side by side", () => {
    expect(placeAt("home", null, 3)).toBe("ui.place.home");
    expect(placeAt(ZONE, BURROW, 12.5)).toBe("dungeon.hollow_burrow.floor.meadow");
    expect(placeAt(ZONE, BURROW, 70.5)).toBe("dungeon.hollow_burrow.floor.warren");
    expect(placeAt(ZONE, BURROW, 150)).toBe("dungeon.hollow_burrow.floor.archive");
    expect(placeAt(ZONE, BURROW, 228)).toBe("dungeon.hollow_burrow.floor.vault");
    // Before the host says which dungeon this is, there is no name to give.
    expect(placeAt(ZONE, null, 12.5)).toBeNull();
    expect(islandName(BURROW)).toBe("dungeon.hollow_burrow.floor.meadow");
  });
});

describe("dungeon news", () => {
  test("a gift and a rest are told only to whoever they were for", () => {
    const gave: DungeonEvent = {
      kind: "gave",
      profileId: "ada",
      creature: "creature.old_prickle",
      items: [{ item: "item.seed_sling", count: 1 }],
    };
    expect(dungeonNote(gave, "ada")).toEqual({
      key: "ui.toast.gave",
      vars: { name: en["creature.old_prickle.name"] },
    });
    expect(dungeonNote(gave, "bo")).toBeNull();
    const rested = { kind: "rested", x: 1, y: 2, z: 9, profileId: "bo" } as const;
    expect(dungeonNote(rested, "ada")).toBeNull();
    expect(dungeonNote(rested, "bo")?.key).toBe("ui.toast.rested");
  });

  test("keys, waves and murals say what they are; a plain chest and a gust say nothing", () => {
    const chest = (key: "small" | null): DungeonEvent => ({
      kind: "chestOpened",
      x: 1,
      y: 2,
      z: 9,
      by: "ada",
      items: [],
      key,
    });
    expect(dungeonNote(chest("small"), "bo")?.key).toBe("ui.toast.smallKey");
    expect(dungeonNote(chest(null), "ada")).toBeNull();
    expect(
      dungeonNote({ kind: "trialWave", room: "room.vault_thicket_trial", wave: 1 }, "ada"),
    ).toEqual({ key: "ui.toast.trialWave", vars: { wave: 2, waves: 3 } });
    expect(dungeonNote({ kind: "mural", fragment: 5 }, "ada")).toEqual({
      key: "ui.toast.mural",
      vars: { fragment: 5 },
    });
    expect(dungeonNote({ kind: "carried", profileId: "ada", x: 1, y: 2 }, "ada")).toBeNull();
  });

  test("no map until it is found; then every room, with the unexplored ones marked (issue #180)", () => {
    const view = {
      zoneId: "zone.meadow_shelf",
      dungeon: "dungeon.hollow_burrow",
      keys: {},
      keeperKey: false,
      cleared: [] as string[],
      solved: [] as string[],
      murals: [],
      soothed: [],
      visited: [] as string[],
      mapFound: false,
    };
    expect(floorMap(null, { x: 1, y: 1 }, false)).toBeNull();
    expect(floorMap(view, { x: 41.5, y: 27.5 }, false)).toBeNull();
    expect(hasDungeonMap(view, [])).toBe(false);
    expect(hasDungeonMap(view, [{ item: "item.burrow_map" }])).toBe(true);
    expect(hasDungeonMap({ ...view, mapFound: true }, [])).toBe(true);
    const whole = floorMap(view, { x: 41.5, y: 27.5 }, true);
    expect(whole?.floor).toBe(0);
    expect(whole?.rooms.length).toBeGreaterThan(1);
    expect(whole?.rooms.filter((room) => room.here)).toHaveLength(1);
    // Only where we stand is explored, until someone walks into another.
    expect(whole?.rooms.filter((room) => room.explored)).toHaveLength(1);
    const other = whole?.rooms.find((room) => !room.here);
    if (!other) throw new Error("no other room");
    const walked = floorMap({ ...view, visited: [other.id] }, { x: 41.5, y: 27.5 }, true);
    expect(walked?.rooms.find((room) => room.id === other.id)?.explored).toBe(true);
    expect(dungeonMapItems("dungeon.hollow_burrow")).toEqual(["item.burrow_map"]);
    expect(floorIndexAt(70.5)).toBe(1);
  });
});

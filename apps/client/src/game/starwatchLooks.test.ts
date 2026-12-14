import { describe, expect, test } from "vitest";
import { columnOf, layoutOf } from "@azalea/content";
import { lookups } from "../net/WorldMirror";
import { openSecondsLeft, parseBossSky, plateConstellation } from "./starwatchLooks";
import { bodiesFor } from "../ui/golems";

type View = Parameters<typeof plateConstellation>[0];

describe("Starwatch on screen (v0.9, row 16, D-371)", () => {
  test("a shifting boss's sky is read from the synced field", () => {
    expect(parseBossSky("constellation.shield|")).toEqual({
      constellation: "constellation.shield",
      open: null,
      untilTick: 0,
    });
    const open = parseBossSky("constellation.kiln|constellation.kiln@1200");
    expect(open).toEqual({
      constellation: "constellation.kiln",
      open: "constellation.kiln",
      untilTick: 1200,
    });
    expect(parseBossSky("")).toBeNull();
    expect(parseBossSky(undefined)).toBeNull();
    if (!open) throw new Error("no sky");
    // 20 ticks a second: 40 ticks left is 2 s, and a closed opening has none.
    expect(openSecondsLeft(open, 1160, 50)).toBe(2);
    expect(openSecondsLeft(open, 1300, 50)).toBe(0);
  });

  test("every trace plate of the Star Vault names the constellation painted over it", () => {
    const view = { dungeon: "dungeon.starwatch_deep" } as View;
    const def = lookups.dungeon("dungeon.starwatch_deep");
    if (!def) throw new Error("no Star Vault");
    const plates: string[] = [];
    for (const placed of layoutOf(def, lookups.room)) {
      placed.def.rows.forEach((row, ry) =>
        [...row].forEach((char, rx) => {
          const column = columnOf(placed.def, char);
          if (typeof column !== "object" || column.te !== "te.trace_plate") return;
          const found = plateConstellation(view, { x: placed.x + rx, y: placed.y + ry });
          expect(found).toBe(column.constellation);
          plates.push(found ?? "");
        }),
      );
    }
    expect(plates.length).toBeGreaterThan(0);
    expect(plateConstellation(null, { x: 0, y: 0 })).toBeUndefined();
  });

  test("Otis offers only other bodies that can do the golem's job", () => {
    const bag = [
      { item: "item.golem_body_clay", count: 1 },
      { item: "item.golem_body_copper", count: 1 },
      null,
      { item: "item.golem_body_wood", count: 1 },
    ];
    // A clay harvester: copper and wood can harvest, clay is its own body.
    expect(bodiesFor({ body: "clay", job: "harvest" }, bag).map((one) => one.slot)).toEqual([1, 3]);
    // A guard: only copper of these can guard.
    expect(bodiesFor({ body: "wood", job: "guard" }, bag).map((one) => one.item)).toEqual([
      "item.golem_body_copper",
    ]);
  });
});

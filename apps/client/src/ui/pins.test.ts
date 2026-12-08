import { HOME_ZONE, balance, content } from "@azalea/content";
import { describe, expect, test } from "vitest";
import { isShared, minimapCells, pinsOf, zoneName } from "./pins";

describe("pins and the minimap (call 44)", () => {
  test("a zone's name: home, an island by its island's name", () => {
    expect(zoneName(HOME_ZONE)).toBe("ui.atlas.home");
    const island = content.islands[0];
    const dungeon = content.dungeons.find((one) => one.id === island?.dungeon);
    if (!island || !dungeon) throw new Error("no island");
    expect(zoneName(dungeon.template)).toBe(island.name);
    expect(zoneName("nowhere")).toBe("ui.atlas.place");
  });

  test("a zone's pins, the world's first", () => {
    const pin = (id: string, zone: string) => ({
      id,
      zone,
      x: 0,
      y: 0,
      icon: 0,
      label: "",
      by: "a",
    });
    const pins = { shared: [pin("s1", "home"), pin("s2", "far")], mine: [pin("m1", "home")] };
    expect(pinsOf(pins, "home").map((one) => one.id)).toEqual(["s1", "m1"]);
    expect(isShared(pin("s1", "home"))).toBe(true);
    expect(isShared(pin("m1", "home"))).toBe(false);
  });

  test("the minimap is a round of cells within its radius", () => {
    const r = balance.minimap.radius;
    const cells = minimapCells(r);
    expect(cells).toContainEqual([0, 0]);
    expect(cells).toContainEqual([r, 0]);
    expect(cells).not.toContainEqual([r, r]);
    expect(cells.every(([x, y]) => Math.abs(x) <= r && Math.abs(y) <= r)).toBe(true);
  });
});

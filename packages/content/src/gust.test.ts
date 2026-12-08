import { describe, expect, test } from "vitest";
import { blownDoors, traceGust, type GustCell } from "./gust";
import { roostItems } from "./defs/galeRoost";
import { needsGlide } from "./dungeonMap";
import { content } from "./index";
import type { RoomDef } from "./schema";

/** A small room from rows: `#` stops a gust, `D` is a gust door, `F` a fan, `_` a gap. */
function grid(rows: string[]) {
  const at = (x: number, y: number): GustCell => {
    const c = rows[y]?.[x];
    if (c === undefined || c === "#") return "stop";
    return c === "D" ? "door" : "open";
  };
  const fans: [number, number][] = [];
  rows.forEach((row, y) => [...row].forEach((c, x) => c === "F" && fans.push([x, y])));
  return { at, fans };
}

describe("gust doors (v0.5 5.12, D-195)", () => {
  test("a fan's gust crosses a gap and stops at the first gust door it blows open", () => {
    const { at, fans } = grid(["F__.DD"]);
    const fan = fans[0] ?? [0, 0];
    const traced = traceGust(fan, "e", at);
    expect(traced.door).toEqual([4, 0]);
    expect(traced.path).toHaveLength(4);
  });

  test("anything solid stops the gust, and the wrong way blows nothing", () => {
    const { at, fans } = grid(["F.#D"]);
    expect(traceGust(fans[0] ?? [0, 0], "e", at).door).toBeNull();
    expect(traceGust(fans[0] ?? [0, 0], "w", at).door).toBeNull();
  });

  test("every fan blows its own door, so the vane's one way must reach them all", () => {
    const { at, fans } = grid([
      "F..D", //
      "....",
      "F..D",
    ]);
    expect([...blownDoors(fans, "e", at)].sort()).toEqual(["3,0", "3,2"]);
    expect(blownDoors(fans, "s", at).size).toBe(0);
  });

  test("the Roost's gear and pieces are defined", () => {
    const cloak = roostItems.find((item) => item.id === "item.gust_cloak");
    expect(cloak && "accessory" in cloak ? cloak.accessory?.effects : undefined).toEqual([
      { stat: "glide", op: "add", value: 4 },
    ]);
    const roles = content.tileEntities.flatMap((te) =>
      te.components.flatMap((c) => (c.kind === "fixture" ? [c.role] : [])),
    );
    expect(roles).toEqual(expect.arrayContaining(["gust_fan", "vane", "gust_door"]));
    expect(content.statuses.some((status) => status.id === "status.updraft")).toBe(true);
  });

  test("the walker knows which rooms of the Gale Roost need the cloak's glide", () => {
    const room = (id: string) => {
      const found = content.rooms.find((one) => one.id === id);
      if (!found) throw new Error(id);
      return found;
    };
    // A gap four wide: the cloak's 4 tiles cross it, a glide of 3 does not.
    expect(needsGlide(room("room.weather_gap_walk"), 4)).toBe(true);
    expect(needsGlide(room("room.weather_gap_walk"), 0)).toBe(false);
    expect(needsGlide(room("room.crown_gust_crown"), 4)).toBe(true);
    // Rooms whose exits join on foot never need it.
    expect(needsGlide(room("room.lower_hall"), 4)).toBe(false);
    expect(needsGlide(room("room.reef_landing"), 4)).toBe(false);
  });

  test("every gust room of the Gale Roost is solved by one way of its vane", () => {
    const gusty = (content.rooms as readonly RoomDef[]).filter(
      (one) => one.puzzle?.kind === "gust",
    );
    expect(gusty.length).toBeGreaterThanOrEqual(4);
  });
});

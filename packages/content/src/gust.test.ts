import { describe, expect, test } from "vitest";
import { blownDoors, traceGust, type GustCell } from "./gust";
import { roostItems } from "./defs/galeRoost";
import { content } from "./index";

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
    const [cloak] = roostItems;
    expect(cloak.accessory.effects).toEqual([{ stat: "glide", op: "add", value: 4 }]);
    const roles = content.tileEntities.flatMap((te) =>
      te.components.flatMap((c) => (c.kind === "fixture" ? [c.role] : [])),
    );
    expect(roles).toEqual(expect.arrayContaining(["gust_fan", "vane", "gust_door"]));
    expect(content.statuses.some((status) => status.id === "status.updraft")).toBe(true);
  });
});

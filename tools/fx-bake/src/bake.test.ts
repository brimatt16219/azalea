import { describe, expect, test } from "vitest";
import { anchorOf, bake, dropEmptyTail, flattenPalette, nearest, toDotquill } from "./bake";
import { EFFECTS, PIXELFX_COMMIT } from "./effects";

const palette = flattenPalette({
  grass: ["#2f5d4a", "#5a9e4f"],
  glow: ["#f2c14a", "#fdf7cf"],
});

/** Frames from rows of letters: g is a green, w a near white, f a faint pixel, "." nothing. */
function frames(...pictures: string[][]) {
  const colors: Record<string, [number, number, number, number]> = {
    g: [88, 160, 80, 255],
    w: [255, 255, 255, 255],
    f: [255, 255, 255, 60],
    ".": [0, 0, 0, 0],
  };
  const width = pictures[0]?.[0]?.length ?? 0;
  const height = pictures[0]?.length ?? 0;
  return {
    width,
    height,
    frames: pictures.map(
      (rows) =>
        new Uint8ClampedArray(rows.flatMap((row) => [...row].flatMap((c) => colors[c] ?? []))),
    ),
  };
}

describe("baking an effect onto the locked palette (D-049)", () => {
  test("the palette is flattened in file order, with ramp names", () => {
    expect(palette.map((color) => color.name)).toEqual(["grass_1", "grass_2", "glow_1", "glow_2"]);
  });

  test("every kept pixel becomes its nearest palette color", () => {
    expect(palette[nearest(palette, 88, 160, 80)]?.name).toBe("grass_2");
    expect(palette[nearest(palette, 255, 255, 255)]?.name).toBe("glow_2");
  });

  test("faint pixels are dropped: a sprite has no half alpha", () => {
    const baked = bake(frames(["gf", "fw"]), palette, 0.5);
    expect(baked.frames[0]).toEqual([1, -1, -1, 3]);
  });

  test("the empty border all frames share is trimmed, and the anchor follows", () => {
    const baked = bake(
      frames(["....", ".g..", "....", "...."], ["....", "....", "..w.", "...."]),
      palette,
      0.5,
    );
    expect([baked.width, baked.height, baked.left, baked.top]).toEqual([2, 2, 1, 1]);
    expect(baked.frames).toEqual([
      [1, -1, -1, -1],
      [-1, -1, -1, 3],
    ]);
    expect(anchorOf(baked, [2, 3])).toEqual([1, 2]);
    // An origin outside the trimmed picture is kept on its edge.
    expect(anchorOf(baked, [0, 9])).toEqual([0, 2]);
  });

  test("empty frames at the end are dropped, an empty effect keeps one", () => {
    const baked = dropEmptyTail(bake(frames(["g."], [".."], [".."]), palette, 0.5));
    expect(baked.frames).toHaveLength(1);
    expect(dropEmptyTail(bake(frames([".."], [".."]), palette, 0.5)).frames).toHaveLength(1);
  });

  test("the file is one Dotquill reads: palette indexes as its alphabet, a frame per cel", () => {
    const file = toDotquill(bake(frames(["gw"], ["w."]), palette, 0.5), palette, 100, "note") as {
      width: number;
      palette: string[];
      frames: { duration: number; cels: { main: string[] } }[];
    };
    expect(file.width).toBe(2);
    expect(file.palette).toEqual(["#2f5d4a", "#5a9e4f", "#f2c14a", "#fdf7cf"]);
    expect(file.frames.map((frame) => frame.cels.main)).toEqual([["13"], ["3."]]);
    expect(file.frames[0]?.duration).toBe(100);
  });

  test("what is baked is pinned to one commit of pixelfx", () => {
    expect(PIXELFX_COMMIT).toMatch(/^[0-9a-f]{40}$/);
    expect(EFFECTS.map((effect) => effect.id)).toEqual(["fx.bloom_burst"]);
  });
});

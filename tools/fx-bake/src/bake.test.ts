import { describe, expect, test } from "vitest";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import {
  anchorOf,
  bake,
  composite,
  dropEmptyTail,
  flattenPalette,
  nearest,
  toDotquill,
} from "./bake";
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

  // Test 367 (D-317): the bake is pinned to pixelfx 5294518, and every
  // effect is either one of pixelfx's or one of our own files, which exists.
  test("what is baked is pinned to pixelfx 5294518, from files that exist", () => {
    expect(PIXELFX_COMMIT).toMatch(/^5294518[0-9a-f]{33}$/);
    const ids = EFFECTS.map((effect) => effect.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids).toContain("fx.bloom_burst");
    for (const spec of EFFECTS) {
      expect(Boolean(spec.source) !== Boolean(spec.effect), spec.id).toBe(true);
      if (spec.effect) {
        expect(
          existsSync(join(import.meta.dirname, "../effects", `${spec.effect}.ts`)),
          spec.id,
        ).toBe(true);
      }
      expect(spec.id.startsWith("fx."), spec.id).toBe(true);
    }
  });

  test("every baked effect is written, with an anchor", () => {
    const pixel = join(import.meta.dirname, "../../../packages/art/pixel");
    const meta = JSON.parse(readFileSync(join(pixel, "sprites.meta.json"), "utf8")) as Record<
      string,
      { anchor?: number[] }
    >;
    for (const spec of EFFECTS) {
      const file = join(pixel, `${spec.id.replaceAll(".", "/")}.pixel.json`);
      expect(existsSync(file), spec.id).toBe(true);
      const sprite = JSON.parse(readFileSync(file, "utf8")) as { palette: { name?: string }[] };
      expect(sprite.palette.length).toBeGreaterThan(0);
      expect(meta[spec.id]?.anchor, spec.id).toHaveLength(2);
    }
  });
});

describe("a bake's options (D-317)", () => {
  const grey = { width: 2, height: 2 };
  test("only the allowed palette entries are picked", () => {
    const raw = {
      ...grey,
      frames: [new Uint8ClampedArray([88, 160, 80, 255, 88, 160, 80, 255, 0, 0, 0, 0, 0, 0, 0, 0])],
    };
    const baked = bake(raw, palette, 0.5, { allowed: [2, 3] });
    const picked = baked.frames[0]?.filter((index) => index >= 0) ?? [];
    expect(picked.length).toBe(2);
    for (const index of picked) expect([2, 3]).toContain(index);
  });

  test("dither keeps half the faint pixels on a checkerboard, never the faintest", () => {
    const faint = [255, 255, 255, 100];
    const gone = [255, 255, 255, 20];
    const raw = {
      ...grey,
      frames: [new Uint8ClampedArray([...faint, ...faint, ...faint, ...gone])],
    };
    const plain = bake(raw, palette, 0.5);
    expect(plain.frames[0]?.every((index) => index < 0) ?? true).toBe(true);
    const dithered = bake(raw, palette, 0.5, { dither: true });
    expect(dithered.frames[0]?.filter((index) => index >= 0)).toHaveLength(1);
  });

  test("light is added over nothing as color with alpha, scaled by lightK", () => {
    const color = new Uint32Array([0]);
    const light = new Uint32Array([0xff000080]);
    expect([...composite(color, light, 1)]).toEqual([255, 0, 0, 128]);
    expect([...composite(color, light, 0)]).toEqual([0, 0, 0, 0]);
  });
});

import { describe, expect, test } from "vitest";
import { countLonePixels, findOutlineGaps, findSeams, lintSprite } from "./lint";
import { pack } from "./pack";
import { PaletteFileSchema, buildPalette, lintPalette, paletteHash } from "./palette";
import {
  SpriteSourceSchema,
  expandVariants,
  frameNames,
  renderFrame,
  validateSprite,
  type SpriteSource,
} from "./sprite";

const palette = buildPalette({
  ramps: {
    grass: ["#2f5d4a", "#3f7d4e", "#5a9e4f"],
    warm: ["#8c2f3f", "#c4443c", "#e2733a"],
    ink: ["#2a2238", "#453a54"],
  },
});

const sprite = (overrides: Partial<SpriteSource> = {}): SpriteSource => ({
  id: "item.test",
  size: [4, 2],
  anchor: [2, 2],
  legend: { ".": null, a: "grass_1", b: "grass_2" },
  frames: [["aaaa", "abba"]],
  frameMs: 0,
  ...overrides,
});

describe("palette", () => {
  test("ramps become named colors, 1 is the first entry", () => {
    expect(palette.get("grass_1")).toEqual([0x2f, 0x5d, 0x4a]);
    expect(palette.get("grass_3")).toEqual([0x5a, 0x9e, 0x4f]);
    expect(palette.size).toBe(8);
  });

  test("rejects pure black, pure white, duplicates and ramps that do not get lighter", () => {
    const problems = lintPalette({
      ramps: {
        ink: ["#000000", "#ffffff"],
        stone: ["#808080", "#404040"],
        soil: ["#404040", "#909090"],
      },
    });
    expect(problems).toEqual([
      "ink_1 is pure black",
      "ink_2 is pure white",
      "stone_2 must be lighter than stone_1 (index 1 is the darkest)",
      "soil_1 is the same color as stone_2",
    ]);
  });

  test("the fingerprint changes with any color and ignores the note", () => {
    const base = { ramps: { ink: ["#2a2238", "#453a54"] } };
    expect(paletteHash({ ...base, note: "hello" })).toBe(paletteHash(base));
    expect(paletteHash({ ramps: { ink: ["#2a2238", "#453a55"] } })).not.toBe(paletteHash(base));
    expect(paletteHash({ ramps: { ink: ["#2a2238", "#453a54", "#6b5f78"] } })).not.toBe(
      paletteHash(base),
    );
  });

  test("the file schema refuses uppercase or short hex colors", () => {
    expect(PaletteFileSchema.safeParse({ ramps: { a: ["#FFF", "#00ff00"] } }).success).toBe(false);
  });
});

describe("validateSprite", () => {
  test("accepts a well-formed sprite", () => {
    expect(validateSprite(sprite(), palette)).toEqual([]);
  });

  test("reports a color that is not in the palette", () => {
    const problems = validateSprite(sprite({ legend: { a: "grass_1", b: "#ff0000" } }), palette);
    expect(problems).toEqual(['legend "b" uses "#ff0000", which is not in the palette']);
  });

  test("reports wrong row lengths and row counts", () => {
    const problems = validateSprite(
      sprite({ frames: [["aaaa", "abb"], ["aaaa"]], frameMs: 100 }),
      palette,
    );
    expect(problems).toEqual([
      "frame 0 row 1 has 3 characters, expected 4",
      "frame 1 has 1 rows, expected 2",
    ]);
  });

  test("reports characters missing from the legend", () => {
    expect(validateSprite(sprite({ frames: [["aaaa", "azza"]] }), palette)).toEqual([
      'frame 0 row 1 uses "z", which is not in the legend',
    ]);
  });

  test("only the dot may be transparent", () => {
    const problems = validateSprite(
      sprite({ legend: { ".": "grass_1", a: null, b: "grass_2" } }),
      palette,
    );
    expect(problems).toHaveLength(2);
  });

  test("an animation needs a frame time", () => {
    expect(
      validateSprite(
        sprite({
          frames: [
            ["aaaa", "abba"],
            ["aaaa", "abba"],
          ],
        }),
        palette,
      ),
    ).toEqual(["an animated sprite needs frameMs greater than 0"]);
  });

  test("variants must swap colors the sprite uses, to colors that exist", () => {
    const problems = validateSprite(
      sprite({ variants: { autumn: { grass_3: "warm_1", grass_1: "warm_9" } } }),
      palette,
    );
    expect(problems).toEqual([
      'variant "autumn" swaps "grass_3", which this sprite does not use',
      'variant "autumn" swaps to "warm_9", which is not in the palette',
    ]);
  });

  test("the schema refuses unknown fields and bad ids", () => {
    expect(SpriteSourceSchema.safeParse({ ...sprite(), frameMS: 0 }).success).toBe(false);
    expect(SpriteSourceSchema.safeParse(sprite({ id: "Grass" })).success).toBe(false);
  });
});

describe("variants and rendering", () => {
  const source = sprite({ variants: { autumn: { grass_2: "warm_2" } } });

  test("each variant becomes an extra sprite with swapped colors", () => {
    const [base, autumn] = expandVariants(source);
    expect([base?.id, autumn?.id]).toEqual(["item.test", "item.test@autumn"]);
    expect(base?.frames[0]?.[1]).toEqual(["grass_1", "grass_2", "grass_2", "grass_1"]);
    expect(autumn?.frames[0]?.[1]).toEqual(["grass_1", "warm_2", "warm_2", "grass_1"]);
  });

  test("renders palette colors as opaque pixels and dots as transparent", () => {
    const [resolved] = expandVariants(sprite({ frames: [["a..a", "abba"]] }));
    if (!resolved) throw new Error("no sprite");
    const image = renderFrame(resolved, 0, palette);
    expect([...image.data.subarray(0, 8)]).toEqual([0x2f, 0x5d, 0x4a, 255, 0, 0, 0, 0]);
    expect(image.data.length).toBe(4 * 2 * 4);
  });

  test("animated sprites get one atlas frame name per frame", () => {
    const [still] = expandVariants(sprite());
    const [moving] = expandVariants(
      sprite({
        frames: [
          ["aaaa", "abba"],
          ["aaaa", "abba"],
        ],
        frameMs: 250,
      }),
    );
    if (!still || !moving) throw new Error("no sprite");
    expect(frameNames(still)).toEqual(["item.test"]);
    expect(frameNames(moving)).toEqual(["item.test#0", "item.test#1"]);
  });
});

describe("pack", () => {
  const rects = (n: number, w = 16, h = 16) =>
    Array.from({ length: n }, (_, i) => ({
      name: `s${String(i).padStart(3, "0")}`,
      width: w,
      height: h,
    }));

  const overlaps = (a: { x: number; y: number; width: number; height: number }, b: typeof a) =>
    a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;

  test("places every sprite inside the page without overlap", () => {
    const inputs = [...rects(40), ...rects(5, 32, 32), ...rects(7, 16, 24)].map((r, i) => ({
      ...r,
      name: `r${i}`,
    }));
    const result = pack(inputs);
    expect(result.placements).toHaveLength(inputs.length);
    for (const p of result.placements) {
      expect(p.x).toBeGreaterThanOrEqual(1);
      expect(p.y).toBeGreaterThanOrEqual(1);
      expect(p.x + p.width).toBeLessThan(result.width);
      expect(p.y + p.height).toBeLessThan(result.height);
    }
    result.placements.forEach((a, i) =>
      result.placements.slice(i + 1).forEach((b) => expect(overlaps(a, b)).toBe(false)),
    );
  });

  test("page sizes are powers of two and grow only as needed", () => {
    expect(pack(rects(1))).toMatchObject({ width: 32, height: 32 });
    const big = pack(rects(200));
    expect(Math.log2(big.width) % 1).toBe(0);
    expect(big.width).toBeLessThanOrEqual(512);
  });

  test("the layout does not depend on input order", () => {
    const inputs = rects(30);
    expect(pack([...inputs].reverse())).toEqual(pack(inputs));
  });

  test("refuses sprites that cannot fit in one page", () => {
    expect(() => pack(rects(10, 64, 64), 128)).toThrow(/do not fit/);
  });

  test("an empty category packs to an empty result", () => {
    expect(pack([]).placements).toEqual([]);
  });
});

describe("lint rules", () => {
  const grid = (rows: string[], legend: Record<string, string | null>) =>
    rows.map((row) => [...row].map((c) => legend[c] ?? null));

  test("counts pixels with no same-colored neighbor", () => {
    const g = grid(["aaaa", "abaa", "aaaa"], { a: "grass_1", b: "grass_2" });
    expect(countLonePixels(g, false, false)).toBe(1);
  });

  test("a pixel at the edge of a tile is not lone if it meets its match across the wrap", () => {
    const g = grid(["baab", "aaaa"], { a: "grass_1", b: "grass_2" });
    expect(countLonePixels(g, false, false)).toBe(2);
    expect(countLonePixels(g, true, false)).toBe(0);
  });

  test("finds edge pixels that are not the darkest tone of their ramp", () => {
    const outlined = grid(["aaaa", "abba", "aaaa"], { a: "grass_1", b: "grass_2" });
    expect(findOutlineGaps(outlined)).toEqual([]);
    const open = grid(["aaaa", "abbb", "aaaa"], { a: "grass_1", b: "grass_2" });
    expect(findOutlineGaps(open)).toEqual([{ x: 3, y: 1, color: "grass_2" }]);
  });

  test("ink counts as an outline for any material", () => {
    const g = grid(["iiii", "ibbi", "iiii"], { i: "ink_1", b: "grass_2" });
    expect(findOutlineGaps(g)).toEqual([]);
  });

  test("detects a tile whose edges do not match", () => {
    const seamless = grid(["aaaa", "aaaa", "aaaa", "aaaa"], { a: "grass_1" });
    expect(findSeams(seamless, true)).toEqual([]);
    const banded = grid(["bbbb", "aaaa", "aaaa", "aaaa"], { a: "grass_1", b: "grass_2" });
    expect(findSeams(banded, true)).toEqual([]);
    const split = grid(["aaab", "aaab", "aaab", "aaab"], { a: "grass_1", b: "grass_2" });
    expect(findSeams(split, false)).toEqual([]);
    const mismatch = grid(["abababab", "aaaaaaaa", "aaaaaaaa", "babababa"], {
      a: "grass_1",
      b: "grass_2",
    });
    expect(findSeams(mismatch, true)).toEqual([
      "top and bottom edges do not tile (visible horizontal seam)",
    ]);
  });

  test("tiles may not have holes, items must be outlined", () => {
    const [tile] = expandVariants(sprite({ id: "block.test.top", frames: [["aaaa", "a..a"]] }));
    const [item] = expandVariants(sprite({ frames: [["aabb", "aabb"]] }));
    const [good] = expandVariants(sprite({ size: [4, 3], frames: [["aaaa", "abba", "aaaa"]] }));
    if (!tile || !item || !good) throw new Error("no sprite");
    expect(lintSprite(tile)).toContain("tiles cannot have transparent pixels");
    expect(lintSprite(item).join(" ")).toMatch(/edge pixels are not outlined/);
    expect(lintSprite(good)).toEqual([]);
  });
});

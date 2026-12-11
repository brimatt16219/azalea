import { describe, expect, test } from "vitest";
import {
  CharGuideSchema,
  composeCharacter,
  expandHair,
  flipAndTurn,
  heldOrigin,
  lintCharacters,
  outfitSpriteId,
  shiftGrid,
  stackGrids,
} from "./character";
import {
  DotquillFileSchema,
  defaultAnchor,
  spriteFromDotquill,
  spriteIdOfPixelFile,
  type DotquillFile,
} from "./dotquill";
import { MASK_FRONT, MASK_TOP, compose, edgeSets } from "./edges";
import { countLonePixels, findOutlineGaps, findSeams, lintSprite } from "./lint";
import { pack, packPages } from "./pack";
import {
  PaletteFileSchema,
  buildPalette,
  lintPalette,
  paletteHash,
  type PaletteFile,
} from "./palette";
import {
  SpriteSourceSchema,
  expandVariants,
  frameNames,
  renderFrame,
  validateSprite,
  type ResolvedSprite,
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

  test("a baked effect is made of sparks: lone pixels are not held against it (D-049)", () => {
    const sparks = [["a.a.", "....", "a.a.", "...."]];
    const [item] = expandVariants(sprite({ size: [4, 4], frames: sparks }));
    const [effect] = expandVariants(sprite({ id: "fx.test", size: [4, 4], frames: sparks }));
    if (!item || !effect) throw new Error("no sprite");
    expect(lintSprite(item).join(" ")).toMatch(/lone pixels/);
    expect(lintSprite(effect)).toEqual([]);
  });

  test("an edge set is a template with open borders, not a tile that repeats (D-067)", () => {
    const frames = [["..aa", ".aaa", "aaaa", "aaaa"]];
    const [tile] = expandVariants(sprite({ id: "block.test.top", size: [4, 4], frames }));
    const [edges] = expandVariants(sprite({ id: "block.test.edge.top", size: [4, 4], frames }));
    if (!tile || !edges) throw new Error("no sprite");
    expect(lintSprite(tile)).toContain("tiles cannot have transparent pixels");
    expect(lintSprite(edges)).toEqual([]);
  });
});

describe("characters", () => {
  const charPalette = buildPalette({
    ramps: {
      skin: ["#5a3432", "#e8b98a"],
      leaf: ["#24503f", "#4a9148"],
      wood: ["#4a2f3a", "#8f5e3c"],
    },
  });
  const layer = (id: string, legend: Record<string, string>, frames: string[][], frameMs = 100) =>
    SpriteSourceSchema.parse({
      id,
      size: [4, 4],
      anchor: [2, 4],
      legend: { ".": null, ...legend },
      frames,
      frameMs,
    });
  const frame = (head: [number, number]) => ({
    head,
    hand: [3, 2] as [number, number],
    grip: [0, 3] as [number, number],
    flip: false,
    turn: 0 as const,
    behind: false,
  });
  const guide = CharGuideSchema.parse({
    body: "char.body",
    outfit: "char.outfit",
    hair: "char.hair",
    outfits: ["plain", "dyed"],
    hairStyles: ["cap"],
    anims: { idle_down: { frameMs: 100, frames: [frame([0, 0]), frame([0, 1])] } },
  });
  const body = ["....", ".SS.", ".SS.", "...."];
  const sources = [
    layer("char.body.idle_down", { S: "skin_1" }, [body, body]),
    {
      ...layer("char.outfit.idle_down", { E: "leaf_1" }, [
        ["....", "....", ".EE.", "...."],
        ["....", "....", ".EE.", "...."],
      ]),
      variants: { dyed: { leaf_1: "wood_1" } },
    },
    layer("char.hair.cap.down", { w: "wood_1" }, [[".ww.", "....", "....", "...."]], 0),
  ];
  const sprites = sources.flatMap(expandVariants);

  test("the fixture is valid art", () => {
    expect(sources.flatMap((source) => validateSprite(source, charPalette))).toEqual([]);
  });

  test("a hair drawing becomes one sprite per animation, moved with the head", () => {
    const { sprites: expanded, errors } = expandHair(sprites, guide);
    expect(errors).toEqual([]);
    expect(expanded.map((s) => s.id)).toEqual([
      "char.body.idle_down",
      "char.hair.cap.idle_down",
      "char.outfit.idle_down",
      "char.outfit.idle_down@dyed",
    ]);
    const hair = expanded.find((s) => s.id === "char.hair.cap.idle_down");
    expect(hair?.source.frameMs).toBe(100);
    expect(hair?.frames[0]?.[0]).toEqual([null, "wood_1", "wood_1", null]);
    expect(hair?.frames[1]?.[0]).toEqual([null, null, null, null]);
    expect(hair?.frames[1]?.[1]).toEqual([null, "wood_1", "wood_1", null]);
  });

  test("hair that the guide does not list is refused", () => {
    const stray = layer("char.hair.wig.down", { w: "wood_1" }, [body.map(() => "....")], 0);
    expect(expandHair(expandVariants(stray), guide).errors).toEqual([
      expect.stringContaining('"wig" is not a hair style'),
    ]);
  });

  test("layers stack body, outfit, hair, and an outfit look picks its variant", () => {
    const expanded = expandHair(sprites, guide).sprites;
    const result = composeCharacter(expanded, guide, { hair: "cap", outfit: "dyed" }, "idle_down");
    if ("error" in result) throw new Error(result.error);
    expect(result.frames[0]).toEqual([
      [null, "wood_1", "wood_1", null],
      [null, "skin_1", "skin_1", null],
      [null, "wood_1", "wood_1", null],
      [null, null, null, null],
    ]);
    expect(outfitSpriteId(guide, "plain", "idle_down")).toBe("char.outfit.idle_down");
  });

  test("the stacked character is what needs the outline, not each layer", () => {
    const expanded = expandHair(sprites, guide).sprites;
    expect(lintCharacters(expanded, guide)).toEqual([]);
    const outfit = expanded.find((s) => s.id === "char.outfit.idle_down");
    expect(outfit && lintSprite(outfit).filter((p) => p.includes("outlined"))).toEqual([]);

    const pale = sources.map((source) =>
      source.id === "char.body.idle_down"
        ? layer(source.id, { S: "skin_1", T: "skin_2" }, [
            ["....", ".ST.", ".SS.", "...."],
            ["....", ".ST.", ".SS.", "...."],
          ])
        : source,
    );
    const problems = lintCharacters(expandHair(pale.flatMap(expandVariants), guide).sprites, guide);
    expect(problems[0]).toContain("character (cap, plain) idle_down frame 0: 1 edge pixels");
  });

  test("a missing layer or a wrong frame count is reported", () => {
    const expanded = expandHair(sprites, guide).sprites;
    const noOutfit = expanded.filter((s) => !s.id.startsWith("char.outfit."));
    expect(lintCharacters(noOutfit, guide)).toEqual([
      "character (cap, plain) idle_down: char.outfit.idle_down is missing",
      "character (cap, dyed) idle_down: char.outfit.idle_down@dyed is missing",
    ]);
    const short = sources.map((source) =>
      source.id === "char.body.idle_down" ? layer(source.id, { S: "skin_1" }, [body]) : source,
    );
    expect(
      lintCharacters(expandHair(short.flatMap(expandVariants), guide).sprites, guide)[0],
    ).toContain("has 1 frame(s), the guide lists 2");
  });

  test("a held icon is flipped, turned and placed by its grip", () => {
    const icon = [
      ["a", "b"],
      ["c", "d"],
    ];
    expect(flipAndTurn(icon, true, 0)).toEqual([
      ["b", "a"],
      ["d", "c"],
    ]);
    expect(flipAndTurn(icon, false, 1)).toEqual([
      ["c", "a"],
      ["d", "b"],
    ]);
    // The grip is the bottom left pixel. It must land on the hand whatever the turn.
    const hand: [number, number] = [5, 7];
    const grip: [number, number] = [0, 1];
    for (const flip of [false, true]) {
      for (const turn of [0, 1, 2, 3] as const) {
        const [x, y] = heldOrigin({ hand, grip, flip, turn }, 2);
        expect(flipAndTurn(icon, flip, turn)[hand[1] - y]?.[hand[0] - x]).toBe("c");
      }
    }
    expect(shiftGrid(icon, 1, 0)).toEqual([
      [null, "a"],
      [null, "c"],
    ]);
    expect(
      stackGrids([
        icon,
        [
          [null, "x"],
          [null, null],
        ],
      ]),
    ).toEqual([
      ["a", "x"],
      ["c", "d"],
    ]);
  });
});

describe("dotquill sources", () => {
  const paletteFile = PaletteFileSchema.parse({
    ramps: { grass: ["#2f5d4a", "#3f7d4e", "#5a9e4f"], ink: ["#2a2238", "#453a54", "#6b5f78"] },
  });
  const file = (over: Partial<DotquillFile> = {}): DotquillFile =>
    DotquillFileSchema.parse({
      format: "dotquill",
      width: 3,
      height: 2,
      palette: ["#2F5D4A", "#3f7d4e", "#2a2238"],
      layers: [{ name: "base", visible: true }],
      frames: [{ duration: 100, cels: { base: ["010", ".2."] } }],
      ...over,
    });

  test("the path under the pixel folder is the sprite id", () => {
    expect(spriteIdOfPixelFile("block\\grass\\top.pixel.json")).toBe("block.grass.top");
    expect(spriteIdOfPixelFile("block/grass/top/2.pixel.json")).toBe("block.grass.top.2");
  });

  test("things stand on their bottom center, icons and UI sit on their middle", () => {
    expect(defaultAnchor("block.grass.top", 16, 16)).toEqual([8, 16]);
    expect(defaultAnchor("char.body.idle_down", 16, 24)).toEqual([8, 24]);
    expect(defaultAnchor("item.wood_axe", 16, 16)).toEqual([8, 8]);
  });

  test("palette indexes become our color names, whatever the letter case of the hex", () => {
    const result = spriteFromDotquill("item.test", file(), paletteFile);
    if (!("source" in result)) throw new Error(result.errors.join(", "));
    const { source } = result;
    expect(source.size).toEqual([3, 2]);
    expect(source.frameMs).toBe(0);
    const names = source.frames[0]?.map((row) => [...row].map((c) => source.legend[c] ?? null));
    expect(names).toEqual([
      ["grass_1", "grass_2", "grass_1"],
      [null, "ink_1", null],
    ]);
    expect(SpriteSourceSchema.safeParse(source).success).toBe(true);
  });

  test("a color outside the locked palette is refused", () => {
    const result = spriteFromDotquill(
      "item.test",
      file({ palette: ["#2f5d4a", "#ff00ff", "#2a2238"] }),
      paletteFile,
    );
    if (!("errors" in result)) throw new Error("accepted");
    expect(result.errors.join(" ")).toMatch(/#ff00ff, which is not in the locked palette/);
  });

  test("visible layers stack bottom to top, hidden layers are left out", () => {
    const result = spriteFromDotquill(
      "item.test",
      file({
        layers: [
          { name: "base", visible: true },
          { name: "top", visible: true },
          { name: "sketch", visible: false },
        ],
        frames: [
          {
            duration: 100,
            cels: { base: ["000", "000"], top: [".1.", "..."], sketch: ["222", "222"] },
          },
        ],
      }),
      paletteFile,
    );
    if (!("source" in result)) throw new Error(result.errors.join(", "));
    const { source } = result;
    const names = source.frames[0]?.map((row) => [...row].map((c) => source.legend[c]));
    expect(names).toEqual([
      ["grass_1", "grass_2", "grass_1"],
      ["grass_1", "grass_1", "grass_1"],
    ]);
  });

  test("an animation takes its speed from the first frame, and keeps anchor and variants from the meta file", () => {
    const frame = { duration: 150, cels: { base: ["010", ".2."] } };
    const result = spriteFromDotquill("te.test", file({ frames: [frame, frame] }), paletteFile, {
      anchor: [1, 1],
      variants: { autumn: { grass_1: "ink_1" } },
    });
    if (!("source" in result)) throw new Error(result.errors.join(", "));
    expect(result.source.frameMs).toBe(150);
    expect(result.source.frames).toHaveLength(2);
    expect(result.source.anchor).toEqual([1, 1]);
    expect(result.source.variants).toEqual({ autumn: { grass_1: "ink_1" } });
  });

  test("a layer of the wrong size is reported", () => {
    const result = spriteFromDotquill(
      "item.test",
      file({ frames: [{ duration: 100, cels: { base: ["01", ".2."] } }] }),
      paletteFile,
    );
    expect("errors" in result && result.errors[0]).toMatch(/is not 3x2/);
  });
});

describe("edge sets made at build (D-068)", () => {
  const ramps: PaletteFile = {
    ramps: { soil: ["#100000", "#200000", "#300000", "#400000", "#500000"] },
  };
  const solid = (width: number, height: number, color: string) =>
    Array.from({ length: height }, () => Array.from({ length: width }, () => color));
  const sprite = (id: string, frames: (string | null)[][][]): ResolvedSprite => ({
    id,
    frames,
    source: {
      id,
      size: [frames[0]?.[0]?.length ?? 0, frames[0]?.length ?? 0],
      anchor: [0, 0],
      legend: {},
      frames: [],
      frameMs: frames.length > 1 ? 300 : 0,
    },
  });

  test("the mask says what a pixel is for, and the color comes from the block's own pixel", () => {
    const face = [["soil_4", "soil_5"]];
    const mask = [["petal_3", "ink_1", "glow_2", "ink_2", null, "grass_2"]];
    expect(compose(face, mask, ramps)).toEqual([
      [null, "soil_2", "soil_5", "soil_4", "soil_4", "soil_5"],
    ]);
    // Foam is light all round: a light outline and no dark side.
    expect(compose(face, mask, ramps, true)).toEqual([
      [null, "soil_5", "soil_5", "soil_5", "soil_4", "soil_5"],
    ]);
  });

  test("a face with holes keeps them, but its outline is closed over them", () => {
    const leaves = [["soil_4", null]];
    expect(compose(leaves, [["ink_1", "ink_1", null, null, "glow_2", "glow_2"]], ramps)).toEqual([
      ["soil_1", "soil_1", "soil_4", null, "soil_5", null],
    ]);
  });

  test("a face may have holes when it says so, as leaves do", () => {
    const leaf = {
      id: "block.moss.top",
      frames: [
        Array.from({ length: 16 }, (_, y) =>
          Array.from({ length: 16 }, (_, x) => ((x * 3 + y * 5) % 7 === 0 ? null : "grass_3")),
        ),
      ],
      source: {
        id: "block.moss.top",
        size: [16, 16],
        anchor: [8, 16],
        legend: {},
        frames: [],
        frameMs: 0,
      },
    } satisfies ResolvedSprite;
    const hole = (problems: string[]) => problems.some((p) => p.includes("transparent"));
    expect(hole(lintSprite(leaf))).toBe(true);
    expect(hole(lintSprite(leaf, { holes: true }))).toBe(false);
  });

  test("a step along the ramp never leaves it", () => {
    expect(compose([["soil_1"]], [["ink_1", "glow_2", "ink_2"]], ramps)).toEqual([
      ["soil_1", "soil_2", "soil_1"],
    ]);
    expect(compose([["soil_5"]], [["glow_2"]], ramps)).toEqual([["soil_5"]]);
  });

  test("every block top gets an edge set in its style, and every block front one too, a slab's included", () => {
    const masks = [
      sprite(
        MASK_TOP,
        [0, 1, 2].map((look) => solid(4, 2, look === 0 ? "ink_1" : "ink_2")),
      ),
      sprite(MASK_FRONT, [solid(4, 2, "ink_1")]),
    ];
    const blocks = [
      sprite("block.dirt.top", [solid(2, 2, "soil_4")]),
      sprite("block.dirt.front", [solid(2, 2, "soil_3")]),
      sprite("block.wood.top", [solid(2, 2, "soil_4")]),
      sprite("block.pond.top", [solid(2, 2, "soil_2"), solid(2, 2, "soil_3")]),
      sprite("block.moss.top", [solid(2, 2, "soil_4")]),
      sprite("block.moss.front", [solid(2, 2, "soil_3")]),
      // A slab that borrows another block's top still has a front edge (issue 167).
      sprite("block.slab.front", [solid(2, 2, "soil_3")]),
    ];
    const { sources, errors } = edgeSets([...masks, ...blocks], ramps, {
      "block.dirt.top": "rough",
      "block.pond.top": "foam",
      "block.moss.top": "none",
    });
    expect(errors).toEqual([]);
    expect(sources.map((source) => [source.id, source.frames.length, source.size])).toEqual([
      ["block.dirt.edge.top", 2, [4, 2]],
      ["block.dirt.edge.front", 1, [4, 2]],
      ["block.wood.edge.top", 1, [4, 2]],
      ["block.pond.edge.top", 2, [4, 2]],
      ["block.slab.edge.front", 1, [4, 2]],
    ]);
    expect(sources.find((source) => source.id === "block.pond.edge.top")?.frameMs).toBe(300);
  });

  test("with no masks there is nothing to make, and it says so", () => {
    expect(edgeSets([], ramps, {}).errors).toHaveLength(1);
  });
});

describe("packing onto pages (D-318)", () => {
  const box = (n: number, size: number) =>
    Array.from({ length: n }, (_, i) => ({ name: `s${i}`, width: size, height: size }));

  test("what fits one page stays on one page, named for its group", () => {
    const pages = packPages("fx", box(10, 16), 256);
    expect(pages.map((page) => page.name)).toEqual(["fx"]);
    expect(pages[0]?.placements).toHaveLength(10);
  });

  test("what does not fit goes on to the next page, and nothing is lost or overlaps", () => {
    const pages = packPages("fx", box(40, 60), 256);
    expect(pages.map((page) => page.name)).toEqual(["fx", "fx-2", "fx-3"]);
    const all = pages.flatMap((page) =>
      page.placements.map((one) => ({ ...one, page: page.name })),
    );
    expect(new Set(all.map((one) => one.name)).size).toBe(40);
    for (const page of pages) {
      expect(page.width).toBeLessThanOrEqual(256);
      expect(page.height).toBeLessThanOrEqual(256);
      for (const a of page.placements) {
        expect(a.x + a.width).toBeLessThanOrEqual(page.width);
        expect(a.y + a.height).toBeLessThanOrEqual(page.height);
        for (const b of page.placements) {
          if (a === b) continue;
          const apart =
            a.x + a.width <= b.x ||
            b.x + b.width <= a.x ||
            a.y + a.height <= b.y ||
            b.y + b.height <= a.y;
          expect(apart).toBe(true);
        }
      }
    }
  });

  test("a sprite larger than a page is refused", () => {
    expect(() => packPages("fx", box(1, 300), 256)).toThrow();
  });
});

describe("a sprite's frames on one page", () => {
  test("frames of a sprite that would split go on together to the next page", () => {
    const inputs = Array.from({ length: 20 }, (_, i) => ({
      name: `s${Math.floor(i / 4)}.${i % 4}`,
      sprite: `s${Math.floor(i / 4)}`,
      width: 60,
      height: 60,
    }));
    const pages = packPages("fx", inputs, 256);
    const pageOf = new Map<string, string>();
    for (const page of pages) {
      for (const one of page.placements) {
        const before = pageOf.get(one.sprite ?? "");
        expect(before === undefined || before === page.name).toBe(true);
        pageOf.set(one.sprite ?? "", page.name);
      }
    }
    expect(pages.flatMap((page) => page.placements)).toHaveLength(20);
  });
});

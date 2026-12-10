import { balance, checkPuzzle, hexKey, solvePuzzle } from "@azalea/content";
import { describe, expect, test } from "vitest";
import type { ResearchPuzzle } from "../net/WorldMirror";
import {
  ASPECTS,
  ASPECT_ORDER,
  aspectSprite,
  boardOf,
  dialOf,
  entryCost,
  joinedHexes,
  journalRows,
  linksOf,
  newlyKnown,
  newlyScanned,
  phialOf,
  pressHex,
  scanGives,
  shortOf,
} from "./research";
import { lookups } from "../net/WorldMirror";

// A small puzzle: two ends on the rim of a radius 3 grid, joined in a line.
const PUZZLE: ResearchPuzzle = {
  entry: "research.first_steps",
  radius: 3,
  ends: [
    { q: -3, r: 0, aspect: "aspect.stone" },
    { q: 3, r: 0, aspect: "aspect.stone" },
  ],
  blocked: [{ q: 0, r: 1 }],
  hint: null,
};
// Stone, Growth, Life? Growth's parents are Stone and Water, so Stone-Growth-Stone joins.
const LINE = [
  { q: -2, r: 0, aspect: "aspect.growth" },
  { q: -1, r: 0, aspect: "aspect.stone" },
  { q: 0, r: 0, aspect: "aspect.growth" },
  { q: 1, r: 0, aspect: "aspect.stone" },
  { q: 2, r: 0, aspect: "aspect.growth" },
];

describe("aspects on screen (v0.7, 11.1, D-257)", () => {
  test("every aspect has a phial whose sprite is its icon", () => {
    expect(ASPECT_ORDER).toHaveLength(12);
    for (const aspect of ASPECT_ORDER) {
      const phial = phialOf(aspect);
      expect(phial, aspect).toBeDefined();
      expect(aspectSprite(aspect)).toBe(lookups.item(phial as string)?.sprite);
    }
  });
  test("a scan gives its aspects at the points per aspect", () => {
    const per = balance.research.pointsPerAspect;
    const gives = scanGives("block.grass", per);
    expect(gives.length).toBeGreaterThan(0);
    expect(gives).toEqual(
      lookups.aspectsOf("block.grass").map((one) => ({ ...one, amount: one.amount * per })),
    );
  });
  test("what is new since the last look", () => {
    const before = { points: {}, known: ["research.first_steps"], scanned: ["block.grass"] };
    const after = {
      points: {},
      known: ["research.first_steps", "research.infusion"],
      scanned: ["block.grass", "block.dirt"],
    };
    expect(newlyScanned(before, after)).toEqual(["block.dirt"]);
    expect(newlyKnown(before, after)).toEqual(["research.infusion"]);
  });
  test("Growth links with its parents and with Life, made from it", () => {
    expect(linksOf("aspect.growth")).toEqual(
      expect.arrayContaining(["aspect.stone", "aspect.water", "aspect.life"]),
    );
    expect(linksOf("aspect.growth")).not.toContain("aspect.flame");
  });
});

describe("the Field Journal (v0.7, 11.1)", () => {
  test("open entries first, then known, then those that wait, with what they wait for", () => {
    const rows = journalRows({ points: {}, known: ["research.first_steps"], scanned: [] });
    const states = rows.map((row) => row.state);
    expect(states.indexOf("known")).toBeGreaterThan(states.lastIndexOf("open"));
    expect(states.indexOf("locked")).toBeGreaterThan(states.lastIndexOf("known"));
    const first = rows.find((row) => row.def.id === "research.first_steps");
    expect(first?.state).toBe("known");
    const thaumium = rows.find((row) => row.def.id === "research.thaumium");
    expect(thaumium?.state).toBe("locked");
    expect(thaumium?.waits).toEqual(["research.infusion"]);
  });
  test("a layout costs the entry's points and one a hex, as the host counts them", () => {
    const def = lookups.research("research.first_steps");
    if (!def) throw new Error("no entry");
    const bare = entryCost(def, []);
    const laid = entryCost(def, LINE);
    const sum = (list: typeof bare) => list.reduce((n, one) => n + one.amount, 0);
    expect(sum(laid)).toBe(sum(bare) + LINE.length);
    expect(shortOf(laid, {})).toHaveLength(laid.length);
    const rich = Object.fromEntries(ASPECT_ORDER.map((id) => [id, 99]));
    expect(shortOf(laid, rich)).toEqual([]);
  });
});

describe("the puzzle board (v0.7, 11.1, 12)", () => {
  test("a hex takes the aspect picked, is taken back pressed again, and ends stay", () => {
    let placed = pressHex(PUZZLE, [], { q: 0, r: 0 }, "aspect.growth");
    expect(placed).toEqual([{ q: 0, r: 0, aspect: "aspect.growth" }]);
    placed = pressHex(PUZZLE, placed, { q: 0, r: 0 }, "aspect.water");
    expect(placed).toEqual([{ q: 0, r: 0, aspect: "aspect.water" }]);
    expect(pressHex(PUZZLE, placed, { q: 0, r: 0 }, "aspect.water")).toEqual([]);
    expect(pressHex(PUZZLE, [], { q: -3, r: 0 }, "aspect.growth")).toEqual([]);
    expect(pressHex(PUZZLE, [], { q: 0, r: 1 }, "aspect.growth")).toEqual([]);
    expect(pressHex(PUZZLE, [], { q: 0, r: 0 }, null)).toEqual([]);
  });
  test("the board joins along links and is solved by the shared checker", () => {
    const half = LINE.slice(0, 2);
    expect(joinedHexes(PUZZLE, half).has(hexKey({ q: -1, r: 0 }))).toBe(true);
    const open = boardOf(PUZZLE, half, 20);
    expect(open.hexes).toHaveLength(37);
    expect(open.solved).toBe(false);
    const done = boardOf(PUZZLE, LINE, 20);
    expect(done.solved).toBe(checkPuzzle(PUZZLE, LINE, ASPECTS));
    expect(done.solved).toBe(true);
    // Six links in a line of seven, every one joined.
    expect(done.links).toHaveLength(6);
    expect(done.links.every((link) => link.joined)).toBe(true);
    // The board fits a 360 wide phone at this size.
    expect(done.width).toBeLessThanOrEqual(260);
    for (const hex of done.hexes) {
      expect(hex.cx).toBeGreaterThan(0);
      expect(hex.cx).toBeLessThan(done.width);
    }
  });
  test("Quill's hint shows on its hex until something is placed there", () => {
    const hint = solvePuzzle(PUZZLE, ASPECTS)?.[0];
    if (!hint) throw new Error("no layout");
    const board = boardOf({ ...PUZZLE, hint }, [], 20);
    expect(board.hexes.find((hex) => hex.key === hexKey(hint))?.hint).toBe(hint.aspect);
    const taken = boardOf({ ...PUZZLE, hint }, [hint], 20);
    expect(taken.hexes.find((hex) => hex.key === hexKey(hint))?.hint).toBeNull();
  });
});

describe("the instability dial (11.1, D-258)", () => {
  test("a segment a point, a part lighting its segment, with its mood in words", () => {
    expect(dialOf(0)).toEqual({ lit: 0, value: "0", mood: "calm" });
    expect(dialOf(1.44)).toEqual({ lit: 2, value: "1.4", mood: "restless" });
    expect(dialOf(3)).toMatchObject({ lit: 3, mood: "restless" });
    expect(dialOf(7.5)).toMatchObject({ lit: 8, mood: "wild" });
    expect(dialOf(12)).toMatchObject({ lit: 10, value: "10" });
    expect(dialOf(-1)).toMatchObject({ lit: 0, mood: "calm" });
  });
});

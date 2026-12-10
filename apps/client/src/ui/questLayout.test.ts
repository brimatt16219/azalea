import { content } from "@azalea/content";
import { describe, expect, test } from "vitest";
import {
  DEFAULT_SHAPE,
  firstToWorkOn,
  handLine,
  layOutQuests,
  questLine,
  type LayoutQuest,
  type QuestLayout,
} from "./questLayout";

const tabs = [...new Set(content.quests.map((quest) => quest.tab))];
/** A tab's quests as the content has them: hand-laid tabs keep their spots. */
const asWritten = (tab: string): LayoutQuest[] =>
  content.quests.filter((quest) => quest.tab === tab);
/** A tab's quests without their spots, so the layout of D-304 is what is tested. */
const questsOf = (tab: string): LayoutQuest[] =>
  asWritten(tab).map(({ id, chapter, needs }) => ({ id, chapter, needs }));
const handTabs = tabs.filter((tab) => asWritten(tab).every((quest) => quest.pos));

/** No two quests on one spot. */
function overlaps(layout: QuestLayout): string[] {
  const seen = new Map<string, string>();
  const clashes: string[] = [];
  for (const [id, spot] of layout.spots) {
    const key = `${spot.col},${spot.row}`;
    const other = seen.get(key);
    if (other) clashes.push(`${other} and ${id}`);
    seen.set(key, id);
  }
  return clashes;
}

/** Every need stands in an earlier band, or in its own band to the left or in a row of columns above. */
function backwardNeeds(quests: readonly LayoutQuest[], layout: QuestLayout): string[] {
  const wrong: string[] = [];
  for (const quest of quests) {
    const spot = layout.spots.get(quest.id);
    for (const need of quest.needs) {
      const at = layout.spots.get(need);
      if (!spot || !at) continue;
      const fine =
        at.band < spot.band ||
        (at.band === spot.band &&
          (at.lane < spot.lane || (at.lane === spot.lane && at.col < spot.col)));
      if (!fine) wrong.push(`${quest.id} needs ${need}`);
    }
  }
  return wrong;
}

describe("the Almanac lays itself out (D-304)", () => {
  test.each(tabs)("the %s tab: every quest placed once, none on another", (tab) => {
    const quests = questsOf(tab);
    const layout = layOutQuests(quests);
    expect(layout.spots.size).toBe(quests.length);
    expect(overlaps(layout)).toEqual([]);
  });

  test.each(tabs)("the %s tab: what a quest needs comes before it", (tab) => {
    const quests = questsOf(tab);
    expect(backwardNeeds(quests, layOutQuests(quests))).toEqual([]);
  });

  test.each(tabs)("the %s tab: a chapter stays in its own band", (tab) => {
    const quests = questsOf(tab);
    const layout = layOutQuests(quests);
    for (const quest of quests) {
      const spot = layout.spots.get(quest.id);
      const band = spot ? layout.bands[spot.band] : undefined;
      expect(band?.chapters).toContain(quest.chapter);
      if (!spot || !band) continue;
      expect(spot.col).toBeGreaterThanOrEqual(band.col);
      expect(spot.col).toBeLessThan(band.col + band.cols);
      expect(spot.row).toBeGreaterThanOrEqual(band.row);
      expect(spot.row).toBeLessThan(band.row + band.rows);
    }
  });

  test.each(tabs.filter((tab) => questsOf(tab).length >= 20))(
    "the %s tab is about the shape of a screen",
    (tab) => {
      const layout = layOutQuests(questsOf(tab));
      const aspect = (layout.cols * DEFAULT_SHAPE.stepX) / (layout.rows * DEFAULT_SHAPE.stepY);
      expect(aspect).toBeGreaterThan(DEFAULT_SHAPE.aspect / 2);
      expect(aspect).toBeLessThan(DEFAULT_SHAPE.aspect * 2);
    },
  );

  test("the Hearth tab laid out by itself is no longer a tall column", () => {
    const layout = layOutQuests(questsOf("hearth"));
    expect(layout.rows).toBeLessThan(20);
    expect(layout.cols).toBeGreaterThan(layout.rows);
  });

  test("the same quests always give the same layout", () => {
    for (const tab of tabs) {
      const once = layOutQuests(questsOf(tab));
      const again = layOutQuests(questsOf(tab));
      expect([...again.spots]).toEqual([...once.spots]);
      expect(again.bands).toEqual(once.bands);
    }
  });

  test("a chain reads as one line, left to right", () => {
    const chain: LayoutQuest[] = ["a", "b", "c", "d"].map((id, i, all) => ({
      id,
      chapter: "one",
      needs: i === 0 ? [] : [all[i - 1] ?? ""],
    }));
    const layout = layOutQuests(chain);
    const spots = chain.map((quest) => layout.spots.get(quest.id));
    expect(spots.map((spot) => spot?.col)).toEqual([0, 1, 2, 3]);
    expect(new Set(spots.map((spot) => spot?.row)).size).toBe(1);
  });

  test("chapters that need each other share a band, and needs come first", () => {
    const quests: LayoutQuest[] = [
      { id: "late", chapter: "two", needs: ["start"] },
      { id: "start", chapter: "one", needs: [] },
      { id: "back", chapter: "one", needs: ["late"] },
      { id: "after", chapter: "three", needs: ["back"] },
    ];
    const layout = layOutQuests(quests);
    expect(layout.bands.map((band) => band.chapters)).toEqual([["two", "one"], ["three"]]);
    expect(backwardNeeds(quests, layout)).toEqual([]);
  });

  test("siblings sit beside what they need, so lines do not cross", () => {
    // Two roots, each with two children: the children keep their roots' order.
    const quests: LayoutQuest[] = [
      { id: "r1", chapter: "c", needs: [] },
      { id: "r2", chapter: "c", needs: [] },
      { id: "b2", chapter: "c", needs: ["r2"] },
      { id: "a1", chapter: "c", needs: ["r1"] },
      { id: "b1", chapter: "c", needs: ["r2"] },
      { id: "a2", chapter: "c", needs: ["r1"] },
    ];
    const layout = layOutQuests(quests);
    // A tall layer may split into columns, so compare in reading order.
    const order = (id: string) => {
      const spot = layout.spots.get(id);
      return spot ? spot.col * 100 + spot.row : -1;
    };
    expect(Math.max(order("a1"), order("a2"))).toBeLessThan(Math.min(order("b1"), order("b2")));
  });

  test("an empty tab lays out to nothing", () => {
    expect(layOutQuests([])).toEqual({
      spots: new Map(),
      bands: [],
      byHand: false,
      cols: 0,
      rows: 0,
    });
  });

  test("a line into the next column is an elbow, from farther it takes the lane", () => {
    expect(questLine({ x: 48, y: 24 }, { x: 72, y: 84 }, 0, 24)).toEqual([
      { x: 48, y: 24 },
      { x: 60, y: 24 },
      { x: 60, y: 84 },
      { x: 72, y: 84 },
    ]);
    expect(questLine({ x: 48, y: 24 }, { x: 216, y: 84 }, 50, 24)).toEqual([
      { x: 48, y: 24 },
      { x: 60, y: 24 },
      { x: 60, y: 50 },
      { x: 204, y: 50 },
      { x: 204, y: 84 },
      { x: 216, y: 84 },
    ]);
  });

  test("a tab starts at the first quest open, else the first waiting to be claimed", () => {
    const quests: LayoutQuest[] = [
      { id: "a", chapter: "c", needs: [] },
      { id: "b", chapter: "c", needs: ["a"] },
      { id: "c", chapter: "c", needs: ["b"] },
    ];
    const layout = layOutQuests(quests);
    const states: Record<string, string> = { a: "claimed", b: "done", c: "open" };
    expect(firstToWorkOn(layout, (id) => states[id] ?? "", ["open", "done"])).toBe("c");
    states["c"] = "locked";
    expect(firstToWorkOn(layout, (id) => states[id] ?? "", ["open", "done"])).toBe("b");
    states["b"] = "claimed";
    expect(firstToWorkOn(layout, (id) => states[id] ?? "", ["open", "done"])).toBeUndefined();
  });
});

describe("tabs laid out by hand (D-307)", () => {
  test("Sprout and Hearth are laid out by hand", () => {
    expect(handTabs).toEqual(expect.arrayContaining(["sprout", "hearth"]));
  });

  test.each(handTabs)("the %s tab: every quest where its pos says, with no boxes", (tab) => {
    const quests = asWritten(tab);
    const layout = layOutQuests(quests);
    expect(layout.byHand).toBe(true);
    expect(layout.bands).toEqual([]);
    expect(overlaps(layout)).toEqual([]);
    const minX = Math.min(...quests.map((quest) => quest.pos?.x ?? 0));
    const minY = Math.min(...quests.map((quest) => quest.pos?.y ?? 0));
    for (const quest of quests) {
      expect(layout.spots.get(quest.id)).toMatchObject({
        col: (quest.pos?.x ?? 0) - minX,
        row: (quest.pos?.y ?? 0) - minY,
      });
    }
  });

  test.each(handTabs)(
    "the %s tab: a quest stands right of what it needs, or in its column",
    (tab) => {
      const quests = asWritten(tab);
      const layout = layOutQuests(quests);
      for (const quest of quests) {
        const spot = layout.spots.get(quest.id);
        for (const need of quest.needs) {
          const at = layout.spots.get(need);
          if (!spot || !at) continue;
          const fine = at.col <= spot.col;
          expect(fine, `${quest.id} needs ${need}`).toBe(true);
        }
      }
    },
  );

  test("the Sprout tab is the hand-made layout from before D-304", () => {
    const layout = layOutQuests(asWritten("sprout"));
    const spot = (key: string) => {
      const at = layout.spots.get(`quest.sprout.${key}`);
      return at ? [at.col, at.row] : undefined;
    };
    expect(spot("first_leaves")).toEqual([0, 2]);
    expect(spot("leaf_guest")).toEqual([1, 0]);
    expect(spot("first_harvest")).toEqual([5, 5]);
    expect(spot("stone_spring")).toEqual([15, 6]);
    expect(spot("full_house")).toEqual([23, 4]);
    expect([layout.cols, layout.rows]).toEqual([24, 8]);
  });

  test("the Hearth tab is wider than tall", () => {
    // Hand placed before D-304, it was 7 columns by 33 rows.
    const layout = layOutQuests(asWritten("hearth"));
    expect(layout.cols * DEFAULT_SHAPE.stepX).toBeGreaterThan(layout.rows * DEFAULT_SHAPE.stepY);
    expect(layout.rows).toBeLessThanOrEqual(12);
  });

  test("a tab with some spots and not others is laid out by itself", () => {
    const quests: LayoutQuest[] = [
      { id: "a", chapter: "c", needs: [], pos: { x: 4, y: 4 } },
      { id: "b", chapter: "c", needs: ["a"] },
    ];
    expect(layOutQuests(quests).byHand).toBe(false);
  });

  test("a hand line is an elbow halfway, and only a drop in one column", () => {
    expect(handLine({ x: 48, y: 24 }, { x: 144, y: 84 })).toEqual([
      { x: 48, y: 24 },
      { x: 96, y: 24 },
      { x: 96, y: 84 },
      { x: 144, y: 84 },
    ]);
    expect(handLine({ x: 48, y: 24 }, { x: 0, y: 84 })).toEqual([
      { x: 24, y: 24 },
      { x: 24, y: 84 },
    ]);
  });
});

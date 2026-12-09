import { describe, expect, test } from "vitest";
import { balance } from "./balance";
import { checkReachability, content } from "./index";

/**
 * v0.7 content (docs/28-milestone-v0.7-spec.md). Stage A, the callings
 * (5.1, D-231, D-243): acceptance 303 for what row 0a adds. The two weapons
 * of each calling are checked with row 0b and row 9 (Gear).
 */

describe("v0.7 stage A content, callings", () => {
  test("303: every calling has its tool, three perks and a capstone", () => {
    expect(content.callings).toHaveLength(8);
    const items = new Map(content.items.map((one) => [one.id, one]));
    const kinds = new Set<string>();
    for (const calling of content.callings) {
      const tool = items.get(calling.tool);
      expect(tool?.tags, calling.id).toContain("calling_tool");
      expect(tool?.maxStack, calling.id).toBe(1);
      expect(calling.perks.map((one) => one.rank)).toEqual([2, 4, 6]);
      for (const perk of calling.perks) expect(perk.effects.length).toBeGreaterThan(0);
      kinds.add(calling.capstone.kind);
    }
    expect(kinds.size).toBe(8);
  });

  test("303: the tools and the Callings chapter are reachable once the third Blooming stands the stones", () => {
    const reach = checkReachability(content);
    for (const calling of content.callings) {
      expect(reach.unreachableItems, calling.tool).not.toContain(calling.tool);
    }
    const chapter = content.quests.filter((one) => one.chapter === "callings");
    expect(chapter.map((one) => one.id)).toEqual([
      "quest.canopy.the_stones_wake",
      "quest.canopy.a_calling",
      "quest.canopy.finding_your_feet",
      "quest.canopy.a_change_of_hats",
      "quest.canopy.three_hats",
      "quest.canopy.a_capstone",
    ]);
    for (const quest of chapter) expect(reach.unreachableQuests).not.toContain(quest.id);
    // Without the Bloom that stands them there is no stone, so no calling.
    const noStones = checkReachability({
      ...content,
      blooms: content.blooms.map((one) => ({ ...one, stands: [] })),
    });
    expect(noStones.unreachableItems).toContain("item.wrench");
  });

  test("the Arcana skill is the twelfth, and ranks follow round(150 x r ^ 1.4)", () => {
    expect(content.skills.map((one) => one.id).at(-1)).toBe("skill.arcana");
    expect(content.skills).toHaveLength(12);
    expect(balance.callings).toMatchObject({ xpBase: 150, xpPower: 1.4, maxRank: 10 });
  });
});

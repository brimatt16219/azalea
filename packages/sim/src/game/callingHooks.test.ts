import { balance, content } from "@azalea/content";
import { describe, expect, test } from "vitest";
import { World } from "../testing/game";
import { perkInZone } from "./callingHooks";
import { Draft } from "./draft";
import { dynamoRatio } from "./dynamo";
import { glyphCostOf } from "./spells";

/**
 * v0.9's calling hooks (docs/30-milestone-v0.9-spec.md, 5.12, D-369): a
 * fourth perk at rank 5 for each calling, read by the rule it touches.
 */

function world(calling: string, rank: number): World {
  const one = World.starter();
  one.join("ada", 2.5, 4.5);
  one.patch("ada", { callings: { active: calling, ranks: { [calling]: { rank, xp: 0 } } } });
  return one;
}

const draftOf = (one: World) => new Draft(one.state, one.ctx, one.state.tick);

describe("the calling hooks of v0.9 (5.12)", () => {
  test("every calling has a fourth perk at rank 7, touched by a school", () => {
    for (const calling of content.callings) {
      expect(calling.perks, calling.id).toHaveLength(4);
      expect(calling.perks.some((perk) => perk.rank === 7)).toBe(true);
    }
    const heart = content.callings.find((one) => one.id === "calling.heartwright");
    expect(heart?.perks.flatMap((perk) => perk.effects)).toContainEqual({
      stat: "riteCost",
      op: "mul",
      value: 0.75,
    });
  });

  test("a perk counts only from its rank and only while its calling is active", () => {
    expect(perkInZone(draftOf(world("calling.engineer", 6)), "home", "dynamoLoss")).toBe(1);
    expect(perkInZone(draftOf(world("calling.engineer", 7)), "home", "dynamoLoss")).toBe(0.5);
    expect(perkInZone(draftOf(world("calling.florist", 9)), "home", "dynamoLoss")).toBe(1);
  });

  test("an Engineer in the zone halves what the Nectar Dynamo loses", () => {
    const plain = draftOf(world("calling.florist", 9));
    const home = plain.zone("home");
    if (!home) throw new Error("no home");
    expect(dynamoRatio(plain, home)).toBeCloseTo(balance.dynamo.ratio);
    const tuned = draftOf(world("calling.engineer", 7));
    const zone = tuned.zone("home");
    if (!zone) throw new Error("no home");
    expect(dynamoRatio(tuned, zone)).toBeCloseTo(1 - (1 - balance.dynamo.ratio) / 2);
  });

  test("the Arcanist's glyphs cost 15 percent less and the Rancher's totem gives a quarter more", () => {
    const arcanist = world("calling.arcanist", 7);
    expect(glyphCostOf(draftOf(arcanist), arcanist.player("ada"))).toBeCloseTo(0.85);
    const rancher = draftOf(world("calling.rancher", 7));
    expect(perkInZone(rancher, "home", "totemYield")).toBeCloseTo(1.25);
    expect(perkInZone(draftOf(world("calling.mason", 7)), "home", "golemBuild")).toBeCloseTo(1.25);
  });

  test("the Chef's dish fills the Aether by 20", () => {
    const one = world("calling.chef", 7);
    one.patch("ada", {
      spells: { aether: 10, max: 100, glyphs: [], kept: [] },
      inventory: [
        { item: "item.pumpkin_pie", count: 1, inst: { dish: { stars: 1, heal: 20, buffs: [] } } },
        ...one.player("ada").inventory.slice(1),
      ],
      selected: 0,
      health: 20,
    });
    expect(one.act("ada", { type: "useItem", slot: 0 })).toBe(undefined);
    expect(one.has("ada", "item.pumpkin_pie")).toBe(0);
    expect(one.player("ada").spells?.aether).toBe(30);
  });
});

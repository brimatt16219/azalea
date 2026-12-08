import { balance } from "@azalea/content";
import { describe, expect, test } from "vitest";
import { LAWN, World, defs } from "../testing/game";
import type { ItemStack } from "../world/tileEntities";
import { freshTool, toolStats } from "./tools";

/**
 * Skysilver, tier 5 (docs/26-milestone-v0.5-spec.md, 5.6, D-188): its ore
 * gives a chunk only to an iron pickaxe or better, and a skysilver head is
 * the strongest a tool can have.
 */

const ORE = { block: "block.skysilver_ore", from: [2, 1, 9] } as const;

function pickaxe(material: string): ItemStack {
  const item = `item.${material}_pickaxe`;
  const def = defs.item(item)?.tool;
  if (!def) throw new Error(`${item} is no tool`);
  return { item, count: 1, inst: { tool: freshTool(defs, balance.tools, def) } };
}

function mine(material: string): World {
  const world = World.of([LAWN, ORE]).join("a", 1.5, 1.5, [pickaxe(material)]);
  expect(world.act("a", { type: "breakStart", x: 2, y: 1, z: 9 })).toBeUndefined();
  world.ticksUntil(() => !world.block(2, 1, 9), 2000);
  world.tick(40);
  return world;
}

describe("skysilver (D-188)", () => {
  test("a copper pickaxe breaks its ore but gets nothing from it", () => {
    const world = mine("copper");
    expect(world.has("a", "item.skysilver_chunk") + world.onGround("item.skysilver_chunk")).toBe(0);
  });

  test("an iron pickaxe gets a chunk", () => {
    const world = mine("iron");
    expect(world.has("a", "item.skysilver_chunk") + world.onGround("item.skysilver_chunk")).toBe(1);
  });

  test("a skysilver tool is faster and lasts longer than an iron one", () => {
    const stats = (material: string) => {
      const def = defs.item(`item.${material}_pickaxe`)?.tool;
      if (!def) throw new Error("no pickaxe");
      return toolStats(defs, balance.tools, freshTool(defs, balance.tools, def));
    };
    const iron = stats("iron");
    const sky = stats("skysilver");
    expect(sky.tier).toBeGreaterThan(iron.tier);
    expect(sky.speed).toBeGreaterThan(iron.speed);
    expect(sky.maxDurability).toBeGreaterThan(iron.maxDurability);
  });
});

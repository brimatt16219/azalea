import { balance, materials } from "@azalea/content";
import { describe, expect, test } from "vitest";
import { LAWN, World, defs, stacks } from "../testing/game";
import type { ItemStack, ToolInstance } from "../world/tileEntities";
import { Draft } from "./draft";
import { durabilityOf } from "./inventory";
import { factorOf, reaches, statOf } from "./skills";
import { freshTool, modifierSlots, toolLevelFor, toolOf, toolStats } from "./tools";

/**
 * Modular tools (docs/24-milestone-v0.3-spec.md, 6.3, acceptance tests 100
 * to 103). Numbers come from the materials and `balance.tools`, never typed
 * in here twice.
 */
const rules = balance.tools;
const BENCH = { def: "te.tool_bench", at: [3, 1, 9] } as const;
const AT_BENCH = { x: 3, y: 1, z: 9 } as const;

/** A tool stack of an item with its own numbers. */
function tool(item: string, change: Partial<ToolInstance> = {}): ItemStack {
  const def = defs.item(item)?.tool;
  if (!def) throw new Error(`${item} is no tool`);
  return { item, count: 1, inst: { tool: { ...freshTool(defs, rules, def), ...change } } };
}

function toolIn(world: World, who: string, slot = 0): ToolInstance {
  const found = toolOf(defs, rules, world.player(who).inventory[slot]);
  if (!found) throw new Error("no tool there");
  return found;
}

const draftOf = (world: World) => new Draft(world.state, world.ctx, world.state.tick);

describe("stats (acceptance test 100)", () => {
  test("power, speed and durability follow 6.3 for every material and quality", () => {
    for (const material of materials) {
      for (const quality of [1, 2, 3]) {
        const inst: ToolInstance = {
          kind: "pickaxe",
          parts: { head: material.id, handle: "material.wood", binding: material.id },
          quality,
          durability: 1,
          xp: 0,
          level: 1,
          modifiers: [],
        };
        const stats = toolStats(defs, rules, inst);
        expect(stats.tier).toBe(material.tier);
        expect(stats.speed).toBeCloseTo(
          material.head.speed * (1 + rules.qualitySpeed * (quality - 1)),
        );
        expect(stats.maxDurability).toBe(
          Math.round(
            (material.head.durability + material.binding.durability) *
              1 *
              (1 + rules.qualityDurability * (quality - 1)),
          ),
        );
      }
    }
  });

  test("level and Haste add speed, and a handle multiplies durability", () => {
    const base = freshTool(defs, rules, {
      kind: "axe",
      parts: { head: "material.copper", handle: "material.stone", binding: "material.wood" },
    });
    const copper = materials.find((m) => m.id === "material.copper");
    const stone = materials.find((m) => m.id === "material.stone");
    const wood = materials.find((m) => m.id === "material.wood");
    if (!copper || !stone || !wood) throw new Error("missing materials");
    expect(base.durability).toBe(
      Math.round((copper.head.durability + wood.binding.durability) * stone.handle.durabilityMul),
    );
    const hasted = toolStats(defs, rules, {
      ...base,
      level: 5,
      modifiers: [{ id: "toolmod.haste", level: 2 }],
    });
    expect(hasted.speed).toBeCloseTo(
      copper.head.speed * (1 + rules.speedPerLevel * 4) * (1 + rules.haste * 2),
    );
  });

  test("each distinct material adds its trait once, and a worn tool adds none", () => {
    const allStone = tool("item.stone_pickaxe", {
      parts: { head: "material.stone", handle: "material.stone", binding: "material.stone" },
    });
    const world = World.of([LAWN]).join("a", 1.5, 1.5, [allStone]);
    expect(factorOf(draftOf(world), world.player("a"), "toolWear")).toBeCloseTo(0.9);
    // A wood handle brings gentle along.
    world.patch("a", { inventory: [tool("item.stone_pickaxe")] });
    expect(factorOf(draftOf(world), world.player("a"), "energyUse")).toBeCloseTo(0.9);
    world.patch("a", { inventory: [tool("item.stone_pickaxe", { durability: 0 })] });
    expect(factorOf(draftOf(world), world.player("a"), "energyUse")).toBe(1);
  });

  test("keen holds above a quarter of durability, sunlit only by day", () => {
    const flint = tool("item.flint_pickaxe");
    const max = toolStats(
      defs,
      rules,
      toolIn(World.of([LAWN]).join("a", 1, 1, [flint]), "a"),
    ).maxDurability;
    const breakSpeed = (stack: ItemStack, hour = 12) => {
      const world = World.of([LAWN], [], { hour }).join("a", 1.5, 1.5, [stack]);
      return statOf(draftOf(world), world.player("a"), ["breakSpeed"]).mul;
    };
    expect(breakSpeed(flint)).toBeCloseTo(1.1);
    expect(breakSpeed(tool("item.flint_pickaxe", { durability: Math.floor(max / 4) }))).toBe(1);
    expect(breakSpeed(tool("item.copper_pickaxe"), 12)).toBeCloseTo(1.1);
    expect(breakSpeed(tool("item.copper_pickaxe"), 22)).toBe(1);
  });
});

describe("building, levels and modifiers (acceptance test 101)", () => {
  test("the Tool Bench builds the tool its parts make, from the bag", () => {
    const world = World.of([LAWN], [BENCH]).join("a", 1.5, 1.5, [
      ...stacks("item.copper_pickaxe_head"),
      ...stacks("item.copper_handle"),
      ...stacks("item.wood_binding"),
      ...stacks("item.wood_handle"),
    ]);
    const build = { type: "toolBuild", ...AT_BENCH } as const;
    expect(world.act("a", { ...build, head: 1, handle: 3, binding: 2 })).toBe("wrong_part");
    expect(world.act("a", { ...build, head: 0, handle: 0, binding: 2 })).toBe("not_allowed");
    expect(world.act("a", { ...build, head: 0, handle: 1, binding: 2 })).toBeUndefined();
    expect(world.has("a", "item.copper_pickaxe")).toBe(1);
    expect(world.has("a", "item.copper_pickaxe_head")).toBe(0);
    const built = toolIn(
      world,
      "a",
      world.player("a").inventory.findIndex((s) => s?.item === "item.copper_pickaxe"),
    );
    expect(built).toMatchObject({
      kind: "pickaxe",
      parts: { head: "material.copper", handle: "material.copper", binding: "material.wood" },
      quality: 1,
      level: 1,
      xp: 0,
      modifiers: [],
    });
    expect(built.durability).toBe(toolStats(defs, rules, built).maxDurability);

    const away = World.of([LAWN]).join("a", 1.5, 1.5, stacks("item.copper_pickaxe_head"));
    expect(away.act("a", { ...build, head: 0, handle: 1, binding: 2 })).toBe("wrong_target");
  });

  test("XP is 1 a suited use, levels follow xpToLevel, and a slot opens at 2, 4, 6, 8 and 10", () => {
    expect(rules.xpToLevel.map((xp) => toolLevelFor(rules, xp))).toEqual([
      2, 3, 4, 5, 6, 7, 8, 9, 10,
    ]);
    expect(toolLevelFor(rules, 1e9)).toBe(rules.maxLevel);
    expect([1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((level) => modifierSlots(rules, level))).toEqual([
      0, 1, 1, 2, 2, 3, 3, 4, 4, 5,
    ]);

    const xp = (rules.xpToLevel[0] ?? 0) - 1;
    const world = World.of([LAWN, { block: "block.heartwood_log", from: [2, 1, 9] }]).join(
      "a",
      1.5,
      1.5,
      [tool("item.wood_axe", { xp })],
    );
    expect(world.act("a", { type: "breakStart", x: 2, y: 1, z: 9 })).toBeUndefined();
    world.ticksUntil(() => !world.block(2, 1, 9));
    expect(toolIn(world, "a")).toMatchObject({ xp: xp + 1, level: 2 });
    expect(world.events.filter((e) => e.type === "toolLevel")).toEqual([
      { type: "toolLevel", profileId: "a", slot: 0, level: 2 },
    ]);
  });

  test("a modifier takes a free slot, and one that cannot apply is refused and kept", () => {
    const world = World.of([LAWN], [BENCH]).join("a", 1.5, 1.5, [
      tool("item.copper_pickaxe"),
      ...stacks("item.glass_lens", 2),
      ...stacks("item.ember_crystal", 4),
      ...stacks("item.twig"),
    ]);
    const modify = (item: number) =>
      world.act("a", { type: "toolModify", ...AT_BENCH, tool: 0, item });
    expect(modify(1)).toBe("no_slot");
    expect(world.has("a", "item.glass_lens")).toBe(2);

    world.patch("a", {
      inventory: [
        tool("item.copper_pickaxe", { level: 6 }),
        ...world.player("a").inventory.slice(1),
      ],
    });
    expect(modify(3)).toBe("cannot_modify");
    expect(modify(1)).toBeUndefined();
    expect(world.has("a", "item.glass_lens")).toBe(1);
    // Reach goes to 1 and no further.
    expect(modify(1)).toBe("cannot_modify");
    expect(world.has("a", "item.glass_lens")).toBe(1);
    // Two Haste fill the last two of three slots.
    expect(modify(2)).toBeUndefined();
    expect(modify(2)).toBeUndefined();
    expect(modify(2)).toBe("no_slot");
    expect(world.has("a", "item.ember_crystal")).toBe(2);
    expect(toolIn(world, "a").modifiers).toEqual([
      { id: "toolmod.reach", level: 1 },
      { id: "toolmod.haste", level: 2 },
    ]);
  });

  test("Reach reaches a tile further, Silken lifts grass off whole", () => {
    const far = { x: 6, y: 1, z: 8 };
    const world = World.of([LAWN]).join("a", 1.5, 1.5, [tool("item.stone_shovel")]);
    expect(reaches(draftOf(world), world.player("a"), far)).toBe(false);
    world.patch("a", {
      inventory: [tool("item.stone_shovel", { modifiers: [{ id: "toolmod.reach", level: 1 }] })],
    });
    expect(reaches(draftOf(world), world.player("a"), far)).toBe(true);

    world.patch("a", {
      inventory: [tool("item.stone_shovel", { modifiers: [{ id: "toolmod.silken", level: 1 }] })],
    });
    expect(world.act("a", { type: "breakStart", x: 2, y: 1, z: 8 })).toBeUndefined();
    world.ticksUntil(() => !world.block(2, 1, 8));
    expect(world.onGround("item.grass")).toBe(1);
    expect(world.onGround("item.dirt")).toBe(0);
  });
});

describe("wear and repair (acceptance test 102)", () => {
  test("a worn tool does nothing and keeps its level and modifiers", () => {
    const modifiers = [{ id: "toolmod.haste", level: 1 }];
    const worn = tool("item.stone_pickaxe", { durability: 0, level: 3, xp: 100, modifiers });
    const world = World.of([LAWN, { block: "block.cobblestone", from: [2, 1, 9] }]).join(
      "a",
      1.5,
      1.5,
      [worn],
    );
    const bare = World.of([LAWN, { block: "block.cobblestone", from: [2, 1, 9] }]).join(
      "a",
      1.5,
      1.5,
    );
    const time = (w: World) => {
      expect(w.act("a", { type: "breakStart", x: 2, y: 1, z: 9 })).toBeUndefined();
      return w.ticksUntil(() => !w.block(2, 1, 9));
    };
    // It breaks like a bare hand, and nothing is spent.
    expect(time(world)).toBe(time(bare));
    expect(world.player("a").energy).toBe(100);
    expect(toolIn(world, "a")).toMatchObject({ durability: 0, level: 3, xp: 100, modifiers });
  });

  test("the anvil brings back a quarter of max durability per repair item", () => {
    const pick = tool("item.copper_pickaxe", { durability: 0, level: 4 });
    const max = toolStats(defs, rules, toolOf(defs, rules, pick) as ToolInstance).maxDurability;
    const per = Math.round(rules.repairPerItem * max);
    const world = World.of([LAWN], [{ def: "te.anvil", at: [3, 1, 9] }]).join("a", 1.5, 1.5, [
      pick,
      ...stacks("item.copper_ingot", 2),
    ]);
    const repair = { type: "repair", slot: 0, ...AT_BENCH } as const;
    expect(world.act("a", repair)).toBeUndefined();
    expect(durabilityOf(world.player("a").inventory[0])).toBe(2 * per);
    expect(world.has("a", "item.copper_ingot")).toBe(0);
    expect(toolIn(world, "a").level).toBe(4);
    expect(world.act("a", repair)).toBe("missing_items");
    world.patch("a", {
      inventory: [world.player("a").inventory[0] ?? null, ...stacks("item.copper_ingot", 5)],
    });
    expect(world.act("a", repair)).toBeUndefined();
    expect(durabilityOf(world.player("a").inventory[0])).toBe(max);
    expect(world.has("a", "item.copper_ingot")).toBe(3);
  });
});

describe("the sickle and the watering can (acceptance test 103)", () => {
  const WET = { block: "block.farmland_wet", from: [2, 1, 8], to: [4, 3, 8] } as const;

  test("a sickle cuts a 3x3 of ripe crops and tall grass in one use", () => {
    const world = World.of(
      [LAWN, WET],
      [
        { def: "te.crop_turnip", at: [2, 1, 9] },
        { def: "te.crop_turnip", at: [4, 3, 9] },
        { def: "te.crop_turnip", at: [3, 3, 9] },
        { def: "te.tall_grass", at: [5, 2, 9] },
      ],
    );
    const ripen = (key: string) => {
      const entity = world.zone.tileEntities.get(key);
      if (!entity) throw new Error(`nothing at ${key}`);
      return [key, { ...entity, state: { growable: { stage: 4, thirsty: false } } }] as const;
    };
    const tiles = new Map(world.zone.tileEntities);
    for (const key of ["2,1,9", "4,3,9"]) tiles.set(...ripen(key));
    world.state = { ...world.state, zones: { home: { ...world.zone, tileEntities: tiles } } };
    world.join("a", 1.5, 2.5, [tool("item.stone_sickle")]);
    const cut = { type: "interact", verb: "cut" } as const;
    // Nothing to cut costs nothing.
    expect(world.act("a", { ...cut, x: 0, y: 4, z: 9 })).toBe("wrong_target");
    expect(world.act("a", { ...cut, x: 3, y: 2, z: 9 })).toBeUndefined();
    expect(world.has("a", "item.turnip")).toBe(2);
    expect(world.entity(2, 1, 9)).toBeUndefined();
    expect(world.entity(4, 3, 9)).toBeUndefined();
    // Not ripe yet: left to grow. Out of the 3x3: left standing.
    expect(world.entity(3, 3, 9)?.def).toBe("te.crop_turnip");
    expect(world.entity(5, 2, 9)?.def).toBe("te.tall_grass");
    expect(toolIn(world, "a").xp).toBe(1);
    expect(world.player("a").energy).toBeLessThan(100);

    expect(world.act("a", { ...cut, x: 4, y: 2, z: 9 })).toBeUndefined();
    expect(world.entity(5, 2, 9)).toBeUndefined();
  });

  test("a can holds 40 waterings and fills up again from water", () => {
    const world = World.of([
      LAWN,
      { block: "block.farmland", from: [2, 1, 8], to: [4, 1, 8] },
      { block: "block.water", from: [2, 3, 8] },
    ]).join("a", 1.5, 2.5, [tool("item.copper_can")]);
    expect(toolIn(world, "a").water).toBe(rules.canUses);
    const water = (x: number, y: number) =>
      world.act("a", { type: "interact", verb: "water", x, y, z: 8 });
    expect(water(2, 1)).toBeUndefined();
    expect(world.block(2, 1, 8)).toBe("block.farmland_wet");
    expect(toolIn(world, "a")).toMatchObject({ water: rules.canUses - 1, xp: 1 });

    world.patch("a", { inventory: [tool("item.copper_can", { water: 0 })] });
    expect(water(3, 1)).toBe("tank_empty");
    expect(world.act("a", { type: "interact", verb: "fill", x: 2, y: 3, z: 8 })).toBeUndefined();
    expect(toolIn(world, "a").water).toBe(rules.canUses);
    expect(water(3, 1)).toBeUndefined();
  });
});

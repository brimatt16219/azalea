import { describe, expect, test } from "vitest";
import { balance } from "./balance";
import { checkReachability, content, thingAspects } from "./index";
import { aspectsLinked } from "./aspects";
import { checkPuzzle, makePuzzle, solvePuzzle } from "./research";
import { layoutOf, walkDungeon } from "./dungeonMap";
import {
  blockSprites,
  topVariant,
  type AspectDef,
  type BlockDef,
  type ItemDef,
  type RoomDef,
  type TileEntityDef,
} from "./schema";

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
      // A fourth perk at rank 7 came with v0.9's calling hooks (D-369).
      expect(calling.perks.map((one) => one.rank)).toEqual([2, 4, 6, 7]);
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

/**
 * Stage B, Florabinding (5.3, D-234, D-242, D-248): the content of row 2.
 * Its rules (the Nectar network, crowding, functional flowers, pool recipes,
 * the Purifying Daisy, Juniper's arrival) are row 3's, acceptance 304 to 309
 * and 314.
 */
describe("v0.7 stage B content, Florabinding", () => {
  const allTes: readonly TileEntityDef[] = content.tileEntities;
  const allItems: readonly ItemDef[] = content.items;
  const tes = new Map(allTes.map((one) => [one.id, one]));
  const items = new Map(allItems.map((one) => [one.id, one]));
  const nodeOf = (id: string) =>
    tes.get(id)?.components.find((c) => c.kind === "networkNode" && c.network === "network.nectar");

  test("fifteen magic flowers, made at the Petal Apothecary from flowers by type", () => {
    const flowers = allTes.filter((one) => one.tags.includes("magic_flower"));
    expect(flowers).toHaveLength(15);
    const generating = flowers.filter((one) => one.tags.includes("generating"));
    const functional = flowers.filter((one) => one.tags.includes("functional"));
    expect(generating).toHaveLength(7);
    expect(functional).toHaveLength(7);
    for (const flower of flowers) {
      const made = content.recipes.find((r) =>
        r.outputs.some((o) => o.item === `item.${flower.id.slice(3)}`),
      );
      expect(made?.station, flower.id).toBe("station.apothecary");
      expect(made?.requires, flower.id).toEqual({ flag: "bloom.3" });
      // Every petal is asked for by its type, never by a species (5.3).
      const types = made?.inputs.filter(
        (one) => "tag" in one.ref && one.ref.tag.startsWith("flower_"),
      );
      expect(
        types?.reduce((sum, one) => sum + one.count, 0),
        flower.id,
      ).toBe(3);
      expect(flower.blocksMovement, flower.id).toBe(false);
    }
    // A generating flower takes a seed (a dish for the Sweet Tooth); a functional one nothing more.
    for (const flower of generating) {
      const made = content.recipes.find((r) => r.id === `recipe.${flower.id.slice(3)}`);
      expect(made?.inputs).toHaveLength(3);
    }
    expect(nodeOf("te.dayblossom")).toMatchObject({ role: "producer", rate: 2, drive: "day" });
    expect(nodeOf("te.emberpetal")).toMatchObject({ rate: 8, drive: "fuel" });
    // The four that crowd (D-234).
    const crowded = flowers.filter((one) =>
      one.components.some((c) => c.kind === "magicFlower" && c.crowded === true),
    );
    expect(crowded.map((one) => one.id).sort()).toEqual([
      "te.dayblossom",
      "te.nightshade_lily",
      "te.raindrinker",
      "te.windchime_iris",
    ]);
    // The Purifying Daisy needs no Nectar.
    expect(nodeOf("te.purifying_daisy")).toBeUndefined();
  });

  test("every flower of the island has a type tag, and the four new types have a wildflower", () => {
    for (const item of allItems.filter((one) => one.tags.includes("flower"))) {
      expect(
        item.tags.some((tag) => tag.startsWith("flower_")),
        item.id,
      ).toBe(true);
    }
    for (const type of ["frost", "storm", "shadow", "zephyr"]) {
      expect(
        allItems.some((one) => one.tags.includes(`flower_${type}`)),
        type,
      ).toBe(true);
    }
  });

  test("spreaders, pools and the Runic Table: caps, spans and sizes from balance", () => {
    expect(nodeOf("te.copper_spreader")).toMatchObject({ role: "conduit", rate: 40, span: 12 });
    expect(nodeOf("te.bloomsteel_spreader")).toMatchObject({
      role: "conduit",
      rate: 160,
      span: 16,
    });
    expect(nodeOf("te.stone_pool")).toMatchObject({ role: "storage", capacity: 10_000 });
    expect(nodeOf("te.living_pool")).toMatchObject({ role: "storage", capacity: 100_000 });
    // Golem cores of Nectar are made at a pool too (v0.9, 5.5), and are left out here.
    const pool = content.recipes.filter(
      (r) => r.station === "station.nectar_pool" && !r.id.startsWith("recipe.golem_core_"),
    );
    expect(pool.map((r) => [r.inputs[0]?.ref, r.outputs[0]?.item, r.nectar])).toEqual([
      [{ item: "item.iron_ingot" }, "item.bloomsteel_ingot", balance.nectar.poolCost.bloomsteel],
      [{ item: "item.glass" }, "item.nectar_glass", 500],
      [{ item: "item.copper_ingot" }, "item.nectar_copper", 1000],
    ]);
    const runes = content.recipes.filter(
      (r) => r.station === "station.runic_table" && r.outputs[0]?.item.startsWith("item.rune_"),
    );
    expect(runes).toHaveLength(8);
    for (const rune of runes) expect(rune.nectar).toBe(5000);
    expect(items.get("item.tending_wand")?.use).toEqual({ kind: "wand" });
  });

  test("magic glows: every magic piece declares a light, and may light in petal, sky or water (D-242)", () => {
    const magic = allTes.filter(
      (one) => one.tags.includes("magic_flower") || one.tags.includes("magic"),
    );
    // With the cauldron and the press of stage C (5.4), the altar and the pedestal (5.5),
    // the Research Desk (5.6), the Alembic, the aspect jar and the candle (row 7b),
    // the lectern and the essence shelf (row 9a), the hungry chest and the warded door (row 9d),
    // the ten pieces of Wisteria Reach (row 11a) and the phial lamp (row 12a),
    // v0.9's Font, Hearth Totem and Master Stone (5.2), its altar, pillar and telescope (5.3),
    // its collector, lens, starlight altar and lightwell (D-356), its ritual pedestal (D-357)
    // the golem bench (D-362) and the Nectar Dynamo (D-364).
    expect(magic.length).toBe(60);
    const colors = new Set<string>();
    for (const piece of magic) {
      const light = piece.components.find((c) => c.kind === "light");
      expect(light, piece.id).toBeDefined();
      if (light?.kind === "light") colors.add(light.color);
    }
    expect([...colors].sort()).toEqual(["glow", "petal", "sky", "warm", "water"]);
  });

  test("livingwood, livingstone and bloomsteel are tier 6, and the Purifying Daisy makes the first two", () => {
    const tiers = new Map(content.materials.map((one) => [one.id, one.tier]));
    expect(tiers.get("material.bloomsteel")).toBe(6);
    expect(tiers.get("material.livingwood")).toBe(6);
    const daisy = tes.get("te.purifying_daisy")?.components.find((c) => c.kind === "purifier");
    expect(daisy).toEqual({
      kind: "purifier",
      everySec: 30,
      turns: [
        { from: "block.heartwood_log", into: "block.livingwood" },
        { from: "block.cobblestone", into: "block.livingstone" },
      ],
    });
    for (const kind of ["axe", "pickaxe", "shovel", "hoe", "hammer", "sickle", "rod"]) {
      expect(items.get(`item.bloomsteel_${kind}`)?.tool?.parts.head, kind).toBe(
        "material.bloomsteel",
      );
    }
  });

  test("everything of Florabinding is reachable, and Juniper comes once a flower has made Nectar", () => {
    const reach = checkReachability(content);
    const flora = allItems.filter(
      (one) =>
        one.tags.includes("magic_flower") ||
        one.tags.includes("magic") ||
        one.tags.includes("rune") ||
        one.tags.includes("living") ||
        one.id.startsWith("item.bloomsteel_"),
    );
    expect(flora.length).toBeGreaterThan(40);
    for (const item of flora) expect(reach.unreachableItems, item.id).not.toContain(item.id);
    const chapter = content.quests.filter((q) => q.chapter === "florabinding");
    // Ten of Florabinding, six of Brewing, a ritual and the Verdant Conclave (5.13).
    expect(chapter).toHaveLength(18);
    for (const quest of chapter) expect(reach.unreachableQuests, quest.id).not.toContain(quest.id);
    const juniper = content.villagers.find((one) => one.id === "villager.juniper");
    expect(juniper?.arrival).toEqual([{ flag: "bloom.3" }, { count: "nectar_made", atLeast: 1 }]);
    // She sells the four new wildflowers' seeds from her first day, every other type from 4 hearts.
    const shop = content.recipes.filter((r) => r.station === "station.villager.juniper");
    const seeds = shop.filter((r) => r.outputs[0]?.item.endsWith("_seeds"));
    expect(seeds.filter((r) => r.hearts === undefined)).toHaveLength(4);
    expect(seeds.filter((r) => r.hearts === 4).length).toBe(8);
  });
});

describe("v0.7 stage D content, Aspectry (5.6, D-236, D-255)", () => {
  const aspects = new Map<string, AspectDef>(content.aspects.map((one) => [one.id, one]));
  const rules = { radius: balance.research.radius, blocked: balance.research.blocked };

  test("315: twelve aspects, six primal and six compounds whose parents exist", () => {
    expect(content.aspects).toHaveLength(12);
    const primal = content.aspects.filter((one) => one.parents.length === 0);
    expect(primal).toHaveLength(6);
    for (const one of content.aspects) {
      for (const parent of one.parents) {
        expect(aspects.has(parent), one.id).toBe(true);
        expect(aspectsLinked(content.aspects, one.id, parent)).toBe(true);
      }
    }
  });

  test("315: every item, breakable block, piece and creature has aspects", () => {
    const things = [
      ...content.items.map((one) => one.id),
      ...content.blocks.filter((one) => !(one as BlockDef).unbreakable).map((one) => one.id),
      ...content.tileEntities.map((one) => one.id),
      ...content.creatures.map((one) => one.id),
    ];
    const bare = things.filter((id) => (thingAspects.get(id) ?? []).length === 0);
    expect(bare).toEqual([]);
    for (const [id, list] of thingAspects) {
      for (const one of list) {
        expect(aspects.has(one.aspect), id).toBe(true);
        expect(one.amount, id).toBeGreaterThan(0);
      }
    }
  });

  test("315: every entry's puzzle is solvable, and the same for a character every time", () => {
    for (const entry of content.research) {
      for (const who of ["ada", "bo", "profile-123"]) {
        const puzzle = makePuzzle(entry, who, aspects, rules);
        expect(makePuzzle(entry, who, aspects, rules)).toEqual(puzzle);
        const layout = solvePuzzle(puzzle, aspects);
        expect(layout, `${entry.id} for ${who}`).toBeDefined();
        expect(checkPuzzle(puzzle, layout ?? [], aspects)).toBe(true);
        expect(checkPuzzle(puzzle, [], aspects)).toBe(false);
      }
    }
  });

  test("315: Quill arrives on things scanned, and the lens and desk are made after the third petal", () => {
    const quill = content.villagers.find((one) => one.id === "villager.quill");
    expect(quill?.arrival).toEqual([{ flag: "bloom.3" }, { count: "scanned", atLeast: 10 }]);
    const items: readonly ItemDef[] = content.items;
    const lens = items.find((one) => one.id === "item.lens_of_inquiry");
    expect(lens?.use).toEqual({ kind: "lens", reach: balance.research.lensReach });
    const scrying = items.find((one) => one.id === "item.scrying_lens");
    expect(scrying?.use).toEqual({ kind: "lens", reach: balance.research.scryingReach });
    const reach = checkReachability(content);
    for (const id of ["item.lens_of_inquiry", "item.research_desk", "item.shared_note"]) {
      expect(reach.unreachableItems).not.toContain(id);
    }
  });
});

describe("v0.7 stage F content, Wisteria Reach (5.9, 5.10, D-233)", () => {
  const island = content.islands.find((one) => one.id === "island.wisteria_reach");
  const dungeon = content.dungeons.find((one) => one.id === island?.dungeon);
  const room = (id: string): RoomDef | undefined =>
    (content.rooms as readonly RoomDef[]).find((one) => one.id === id);
  const te = (id: string) =>
    (content.tileEntities as readonly TileEntityDef[]).find((one) => one.id === id);
  const aspectsById = new Map(
    (content.aspects as readonly AspectDef[]).map((one) => [one.id, one]),
  );

  test("329: walks from its dock to every area and room, Wick's included, with what it gives", () => {
    if (!dungeon) throw new Error("no Tender's Study");
    const walk = walkDungeon(dungeon, {
      room,
      role: (id) => te(id)?.components.find((c) => c.kind === "fixture")?.role,
      blocksMovement: (id) => te(id)?.blocksMovement === true,
      isDock: (id) => te(id)?.components.some((c) => c.kind === "dock") === true,
      parents: (id) => {
        const parents = aspectsById.get(id as never)?.parents;
        return parents?.length === 2 ? parents : undefined;
      },
    });
    expect(walk.problems).toEqual([]);
    const all = dungeon.floors.flatMap((floor) => floor.rooms.map((one) => one.room));
    expect(new Set(walk.order)).toEqual(new Set(all));
    expect(walk.order).toContain("room.dis_wick");
  });

  test("329: 20 areas, 4 landmarks, 3 camps, 6 puzzles, a relic set and three floors", () => {
    if (!island || !dungeon) throw new Error("no island");
    const laid = layoutOf(dungeon, room);
    const surface = laid.filter((one) => one.floorIndex === 0);
    expect(surface.length).toBeGreaterThanOrEqual(20);
    expect(island.landmarks.length).toBeGreaterThanOrEqual(4);
    const champions = content.creatures.filter((one) => "champion" in one).map((one) => one.id);
    const camps = surface.filter(
      (one) => one.def.camp && one.def.spawns?.some((s) => champions.includes(s.creature as never)),
    );
    expect(camps.length).toBeGreaterThanOrEqual(3);
    expect(surface.filter((one) => one.def.puzzle).length).toBeGreaterThanOrEqual(6);
    expect(island.relics).toHaveLength(4);
    expect(dungeon.floors.length - 1).toBe(3);
    expect(island.region).toBe("region.home_skies");
    expect(island.opens).toBe("villager.quill");
    expect(dungeon.keeper).toBe("creature.unraveled");
    expect(dungeon.miniBoss).toBe("creature.bookwyrm");
  });

  test("329: Wick dozes in a brew room and arrives on its flag", () => {
    const wick = room("room.dis_wick");
    expect(wick?.puzzle).toEqual({ kind: "brew", recipe: "recipe.brew_potion_waking" });
    expect(wick?.captive?.villager).toBe("villager.wick");
    const villager = content.villagers.find((one) => one.id === "villager.wick");
    expect(villager?.arrival).toEqual([{ flag: "freed.villager.wick" }]);
  });
});

describe("Wisteria Reach's look (10.2, 10.5, D-269)", () => {
  test("a top that is a ramp swap names its looks after the drawing it swaps", () => {
    expect(topVariant("block.grass.top", 1)).toBe("block.grass.top");
    expect(topVariant("block.grass.top", 3)).toBe("block.grass.top.3");
    expect(topVariant("block.grass.top@moonmoss", 2)).toBe("block.grass.top.2@moonmoss");
    // The Reach's grounds are drawn, four looks each (D-242).
    const moss = content.blocks.find((one) => one.id === "block.reach_moss") as BlockDef;
    expect(blockSprites(moss).slice(0, 4)).toEqual([
      "block.reach_moss.top",
      "block.reach_moss.top.2",
      "block.reach_moss.top.3",
      "block.reach_moss.top.4",
    ]);
  });

  test("the three rings and the floors below each have their look, and the island its sky", () => {
    const rooms = new Map((content.rooms as readonly RoomDef[]).map((one) => [one.id, one]));
    expect(rooms.get("room.reach_lantern_grove")?.ground).toBe("block.reach_moss");
    expect(rooms.get("room.reach_lantern_grove")?.look?.dim).toBeGreaterThan(0);
    expect(rooms.get("room.reach_shard_fields")?.ground).toBe("block.reach_geode");
    expect(rooms.get("room.reach_arrival_lawn")?.ground).toBeUndefined();
    expect(rooms.get("room.reach_arrival_lawn")?.look?.air).toBe("petals");
    for (const [id, room] of rooms) {
      if (/^room\.(reach|arc|dis|knot)_/.test(id)) expect(room.look, id).toBeDefined();
    }
    const reach = content.islands.find((one) => one.id === "island.wisteria_reach");
    expect(reach && "sky" in reach ? reach.sky : undefined).toBe("petal");
  });
});

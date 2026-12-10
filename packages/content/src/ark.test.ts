import { describe, expect, test } from "vitest";
import { checkReachability, content } from "./index";
import { layoutOf, walkDungeon } from "./dungeonMap";
import { WILD_HIVES } from "./bees";
import { BUGS } from "./defs/bugs";
import type { ItemDef, RoomDef, SpeciesDef, TileEntityDef } from "./schema";

/**
 * The Overgrown Ark (docs/29-milestone-v0.8-spec.md, 5.15 to 5.17, D-312):
 * the island and its three floors walk from the dock (acceptance 363), and
 * what it brings is reachable.
 */
describe("v0.8 stage F content, the Overgrown Ark (5.15, D-312)", () => {
  const island = content.islands.find((one) => one.id === "island.overgrown_ark");
  const dungeon = content.dungeons.find((one) => one.id === island?.dungeon);
  const room = (id: string): RoomDef | undefined =>
    (content.rooms as readonly RoomDef[]).find((one) => one.id === id);
  const te = (id: string) =>
    (content.tileEntities as readonly TileEntityDef[]).find((one) => one.id === id);

  test("363: walks from its dock to every area and room, Hollis's pod included", () => {
    if (!dungeon) throw new Error("no Ark's Hold");
    const walk = walkDungeon(dungeon, {
      room,
      role: (id) => te(id)?.components.find((c) => c.kind === "fixture")?.role,
      blocksMovement: (id) => te(id)?.blocksMovement === true,
      isDock: (id) => te(id)?.components.some((c) => c.kind === "dock") === true,
      crosses: (id) => {
        const grown = (content.species as readonly SpeciesDef[]).find((one) => one.id === id);
        const crosses = grown && grown.kind !== "tree" ? (grown.crosses ?? []) : [];
        return crosses.map((one) => [one.a, one.b] as const);
      },
      seedOf: (id) =>
        (content.items as readonly ItemDef[]).find((item) => {
          const placed = item.places ? te(item.places) : undefined;
          return placed?.components.some((c) => c.kind === "growable" && c.species === id);
        })?.id,
    });
    expect(walk.problems).toEqual([]);
    const all = dungeon.floors.flatMap((floor) => floor.rooms.map((one) => one.room));
    expect(new Set(walk.order)).toEqual(new Set(all));
    expect(walk.order).toContain("room.hive_pod");
  });

  test("363: 20 areas, 4 landmarks, 3 camps, 6 puzzles, a relic set and three floors", () => {
    if (!island || !dungeon) throw new Error("no island");
    const laid = layoutOf(dungeon, room);
    const surface = laid.filter((one) => one.floorIndex === 0);
    expect(surface.length).toBeGreaterThanOrEqual(20);
    expect(island.landmarks).toHaveLength(4);
    const champions = content.creatures.filter((one) => "champion" in one).map((one) => one.id);
    const camps = surface.filter(
      (one) => one.def.camp && one.def.spawns?.some((s) => champions.includes(s.creature as never)),
    );
    expect(camps.length).toBeGreaterThanOrEqual(3);
    expect(laid.filter((one) => one.def.puzzle).length).toBeGreaterThanOrEqual(6);
    expect(island.relics).toHaveLength(4);
    expect(dungeon.floors.length - 1).toBe(3);
    expect(island.region).toBe("region.home_skies");
    expect(island.opens).toBe("villager.sorrel");
    expect(dungeon.keeper).toBe("creature.hive_mother");
    expect(dungeon.miniBoss).toBe("creature.seed_warden");
  });

  test("Hollis dozes in the pod room's cross and arrives on its flag", () => {
    const pod = room("room.hive_pod");
    expect(pod?.puzzle).toEqual({ kind: "cross", species: "species.honey_carrot" });
    expect(pod?.captive?.villager).toBe("villager.hollis");
    const villager = content.villagers.find((one) => one.id === "villager.hollis");
    expect(villager?.arrival).toEqual([{ flag: "freed.villager.hollis" }]);
  });

  test("the tidal hive, six bugs, the crops and the Ark set live on the Ark and can be had", () => {
    expect(WILD_HIVES["bee.tidal"]).toBe("island.overgrown_ark");
    const bugs = Object.values(BUGS).filter((one) => one.island === "island.overgrown_ark");
    expect(bugs).toHaveLength(6);
    const reach = checkReachability(content);
    for (const id of [
      "item.arkwood_planks",
      "item.green_glass",
      "item.royal_jelly",
      "item.bellows",
      "item.sky_rice",
      "item.tea_leaf",
      "item.cocoa",
      "item.vanilla",
      "item.olive",
      "item.ark_bed",
      "item.tenders_seed_packet",
    ]) {
      expect(reach.unreachableItems, id).not.toContain(id);
    }
  });
});

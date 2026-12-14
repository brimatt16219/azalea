import { describe, expect, test } from "vitest";
import { checkReachability, content } from "./index";
import { layoutOf, walkDungeon } from "./dungeonMap";
import type { ItemDef, RoomDef, SpeciesDef, TileEntityDef } from "./schema";

/**
 * Starwatch (docs/30-milestone-v0.9-spec.md, 5.8 and 5.9, D-320, D-368):
 * the island and its three floors walk from the dock (acceptance 399), and
 * what it brings is reachable.
 */
describe("v0.9 stage F content, Starwatch (5.8, D-368)", () => {
  const island = content.islands.find((one) => one.id === "island.starwatch");
  const dungeon = content.dungeons.find((one) => one.id === island?.dungeon);
  const room = (id: string): RoomDef | undefined =>
    (content.rooms as readonly RoomDef[]).find((one) => one.id === id);
  const te = (id: string) =>
    (content.tileEntities as readonly TileEntityDef[]).find((one) => one.id === id);

  test("399: walks from its dock to every area and room, the clock tower included", () => {
    if (!dungeon) throw new Error("no deep");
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
    expect(walk.order).toContain("room.clock_tower");
    expect(walk.order).toContain("room.starvault_dome");
  });

  test("399: 20 areas, 4 landmarks, 3 camps, a relic set and three floors", () => {
    if (!island || !dungeon) throw new Error("no island");
    const laid = layoutOf(dungeon, room);
    const surface = laid.filter((one) => one.floorIndex === 0);
    expect(surface.length).toBeGreaterThanOrEqual(20);
    expect(island.landmarks.map((one) => one.id)).toEqual([
      "old_crane",
      "great_branch",
      "sap_spring",
      "dome",
    ]);
    const champions = content.creatures.filter((one) => "champion" in one).map((one) => one.id);
    const camps = surface.filter(
      (one) => one.def.camp && one.def.spawns?.some((s) => champions.includes(s.creature as never)),
    );
    expect(camps.length).toBe(3);
    expect(island.relics).toHaveLength(4);
    expect(dungeon.floors.length - 1).toBe(3);
    const rooms = (floor: string) =>
      dungeon.floors.find((one) => one.id === floor)?.rooms.length ?? 0;
    expect([rooms("clock"), rooms("roots"), rooms("starvault")]).toEqual([10, 11, 9]);
    expect(island.region).toBe("region.home_skies");
    expect(island.opens).toBe("villager.astra");
    expect(dungeon.keeper).toBe("creature.fallen_star");
    expect(dungeon.miniBoss).toBe("creature.head_golem");
    expect(dungeon.item).toBe("item.starbeam_lens");
  });

  test("its pieces are all here, each in a room of its own puzzle", () => {
    if (!dungeon) throw new Error("no deep");
    const kinds = new Set(
      dungeon.floors.flatMap((floor) => floor.rooms.map((one) => room(one.room)?.puzzle?.kind)),
    );
    for (const kind of ["sap", "trace", "clock", "stars", "beam", "plates"]) {
      expect(kinds.has(kind as never)).toBe(true);
    }
  });

  test("Otis dozes in the clock tower and arrives on its flag, outside the cap", () => {
    const tower = room("room.clock_tower");
    expect(tower?.puzzle?.kind).toBe("clock");
    expect(tower?.captive?.villager).toBe("villager.otis");
    const villager = content.villagers.find((one) => one.id === "villager.otis");
    expect(villager?.arrival).toEqual([{ flag: "freed.villager.otis" }]);
    expect(villager?.rescued).toBe(true);
  });

  test("its weapons, accessories and things can be had", () => {
    const reach = checkReachability(content);
    for (const id of [
      "item.starbeam_lens",
      "item.gear_hammer",
      "item.bolt_thrower",
      "item.thorn_whip",
      "item.feather_knives",
      "item.starfall_bow",
      "item.starmetal_sabre",
      "item.starmetal_longbow",
      "item.sapsteel_greatblade",
      "item.aether_locket",
      "item.heartstring_band",
      "item.star_pendant",
      "item.golemancer_gloves",
      "item.sap_charm_ring",
      "item.moon_earring",
      "item.clockwork_brooch",
      "item.stardust_pin",
      "item.starflower_seeds",
      "item.tenders_clock_key",
    ]) {
      expect(reach.unreachableItems, id).not.toContain(id);
    }
  });
});

import { defineBloom, defineVillager } from "../define";
import type { Objective, VillagerDef, VillagerMood } from "../schema";

/** Each villager's lines follow their id: three for each time and for rain, two for a home to fix. */
const SAYS: Record<VillagerMood, number> = {
  morning: 3,
  day: 3,
  evening: 3,
  rain: 3,
  home_broken: 2,
};

function villager<const Name extends string>(
  name: Name,
  look: { hair: string; outfit: string },
  arrival: Objective[],
  buys: VillagerDef["buys"],
) {
  const lines = Object.fromEntries(
    Object.entries(SAYS).map(([mood, count]) => [
      mood,
      Array.from({ length: count }, (_, i) => `villager.${name}.${mood}.${i + 1}`),
    ]),
  ) as Record<VillagerMood, string[]>;
  return defineVillager({
    id: `villager.${name}`,
    name: `villager.${name}.name`,
    role: `villager.${name}.role`,
    arrival,
    look,
    lines,
    station: `station.villager.${name}`,
    buys,
  });
}

const FIRST_PETAL: Objective = { flag: "bloom.1" };

/**
 * The first four neighbors (5.10, D-055). Each buys a few kinds of thing (v0.3, 5.10). They come after the first
 * Blooming, on the next morning, each to the first free valid home. Names and lines are
 * placeholders for the owner (open question 4 in the decisions log).
 */
export const villagers = [
  villager("fern", { hair: "bun", outfit: "sprout" }, [FIRST_PETAL], {
    refs: [{ tag: "crop" }, { tag: "flower" }],
    perDay: 40,
  }),
  villager("bram", { hair: "crop", outfit: "slate" }, [FIRST_PETAL], {
    refs: [{ item: "item.cobblestone" }, { tag: "ore" }],
    perDay: 64,
  }),
  villager("pip", { hair: "cap", outfit: "sunny" }, [FIRST_PETAL], {
    refs: [{ tag: "fish" }],
    perDay: 20,
  }),
  villager(
    "wren",
    { hair: "braid", outfit: "russet" },
    [FIRST_PETAL, { count: "grown:resource_tree", atLeast: 1 }],
    { refs: [{ tag: "fruit" }, { tag: "wood" }], perDay: 40 },
  ),
] as const;

/**
 * The five Blooms (D-022), one per petal of the Azalea. v0.2 has the first.
 */
export const blooms = [
  defineBloom({
    id: "bloom.sprout",
    index: 1,
    name: "bloom.sprout.name",
    capstone: "quest.sprout.ready_to_bloom",
    flags: ["bloom.1"],
  }),
] as const;

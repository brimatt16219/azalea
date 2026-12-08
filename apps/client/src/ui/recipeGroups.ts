import type { RecipeDef } from "@azalea/content";
import { lookups } from "../net/WorldMirror";

/**
 * The groups a long recipe list is cut into (issue #176), in the order they
 * show. A recipe's group comes from what it makes, so a new item finds its
 * group by its tags with no list to keep (rule 3). `hand` is the bag's own
 * recipes, shown at the workbench as well (issue #178).
 */
export const GROUPS = [
  "hand",
  "tools",
  "stations",
  "machines",
  "furniture",
  "blocks",
  "farming",
  "food",
  "materials",
] as const;
export type GroupId = (typeof GROUPS)[number];

const TOOLS = ["tool", "weapon", "accessory", "fishing_rod", "toolmod", "part", "map"];
const MACHINES = ["torque", "works"];
const FARMING = ["seed", "sprinkler", "fertilizer", "feed", "animal", "mesh"];
const FOOD = ["dish", "ingredient", "crop", "fruit", "berry", "fish", "mushroom"];

/** The group of what an item is. */
export function groupOfItem(itemId: string): GroupId {
  const item = lookups.item(itemId);
  if (!item) return "materials";
  const has = (tags: readonly string[]) => tags.some((tag) => item.tags.includes(tag));
  if (has(TOOLS) || item.tool) return "tools";
  if (has(MACHINES)) return "machines";
  if (has(["furniture", "rug"])) return "furniture";
  if (has(FARMING)) return "farming";
  if (has(FOOD)) return "food";
  if (item.places?.startsWith("te.")) return "stations";
  if (item.places) return "blocks";
  return "materials";
}

/** The group of a recipe: `hand` for the bag's own, otherwise what it makes. */
export function groupOf(recipe: RecipeDef): GroupId {
  if (recipe.station === "hand") return "hand";
  const output = recipe.outputs[0];
  return output ? groupOfItem(output.item) : "materials";
}

/** Lower case with accents and spaces folded, so "Copper  pick" finds "copper pick". */
export function fold(text: string): string {
  return text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/\s+/g, " ").trim();
}

/**
 * Whether a recipe matches a search: every word of the query is in the name
 * of what it makes or of something that goes in. An empty query matches all.
 */
export function matches(query: string, names: readonly string[]): boolean {
  const words = fold(query).split(" ").filter(Boolean);
  if (words.length === 0) return true;
  const text = names.map(fold).join(" | ");
  return words.every((word) => text.includes(word));
}

/** Entries cut into their groups, in `GROUPS` order, each keeping its own order. Empty groups are left out. */
export function grouped<T>(
  entries: readonly T[],
  groupOfEntry: (entry: T) => GroupId,
): { group: GroupId; entries: T[] }[] {
  const by = new Map<GroupId, T[]>();
  for (const entry of entries) {
    const group = groupOfEntry(entry);
    const list = by.get(group);
    if (list) list.push(entry);
    else by.set(group, [entry]);
  }
  return GROUPS.flatMap((group) => {
    const list = by.get(group);
    return list ? [{ group, entries: list }] : [];
  });
}

/** A list this long or longer gets a search box and folding groups. */
export const LONG_LIST = 10;

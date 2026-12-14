import { balance } from "../balance";
import { defineCalling, defineItem, defineModifier } from "../define";
import type { StatId } from "../schema";

/**
 * The eight callings (docs/28-milestone-v0.7-spec.md, 5.1, D-231): chosen at
 * any Calling Stone, switched for free, each with its tool, three perks, a
 * capstone and a title. A perk is a list of effects counted while its calling
 * is active, from its rank. The weapons made at a calling's ranks come with
 * the stations they are made at (rows 0b and 9).
 */

/** A signature tool. Its use is the rule of its kind (6.1). */
function tool<const Id extends string>(
  id: Id,
  sprite: string,
  use?: "wrench" | "bell" | "knife" | "trowel" | "compass" | "brush",
) {
  const key = id.slice("item.".length);
  return {
    id,
    name: `item.${key}.name`,
    description: `item.${key}.desc`,
    maxStack: 1,
    sprite,
    tags: ["calling_tool"],
    // Magic glows (10.1): a calling tool carries a soft light in hand.
    light: { value: 1, color: "glow" as const },
    ...(use ? { use: { kind: "calling_tool" as const, tool: use } } : {}),
  };
}

export const callingTools = [
  defineItem(tool("item.wrench", "item.wrench", "wrench")),
  defineItem(tool("item.pollen_brush", "item.pollen_brush", "brush")),
  // The Arcanist's lens scans at twice the reach of the Lens of Inquiry (5.1, 5.6).
  defineItem({
    ...tool("item.scrying_lens", "item.scrying_lens"),
    use: { kind: "lens", reach: balance.research.scryingReach },
  }),
  defineItem(tool("item.font_key", "item.font_key")),
  defineItem(tool("item.shepherds_bell", "item.shepherds_bell", "bell")),
  defineItem(tool("item.chefs_knife", "item.chefs_knife", "knife")),
  defineItem(tool("item.compass", "item.compass", "compass")),
  defineItem(tool("item.trowel", "item.trowel", "trowel")),
] as const;

/** Names and texts follow the id. */
function calling<const Key extends string>(key: Key) {
  return {
    id: `calling.${key}` as const,
    name: `calling.${key}.name`,
    description: `calling.${key}.desc`,
    title: `calling.${key}.title`,
  };
}

const perk = (key: string, rank: number, stat: StatId, op: "add" | "mul", value: number) => ({
  rank,
  name: `calling.perk.${key}`,
  effects: [{ stat, op, value }],
});

const capstone = <const Kind extends string>(kind: Kind) => ({
  kind,
  name: `calling.capstone.${kind}.name`,
  text: `calling.capstone.${kind}.text`,
});

export const callings = [
  defineCalling({
    ...calling("engineer"),
    icon: "ui.calling.engineer",
    xp: [{ skill: "skill.engineering" }],
    tool: "item.wrench",
    perks: [
      perk("cranks", 2, "crankPower", "mul", 1.5),
      perk("loading", 4, "machineLoad", "mul", 0.9),
      perk("carts", 6, "cartAccel", "mul", 1.2),
      // v0.9 (5.12): the Nectar Dynamo loses half as much.
      perk("tuned_dynamos", 7, "dynamoLoss", "mul", 0.5),
    ],
    capstone: capstone("overdrive"),
    weapons: [
      { item: "item.spanner_blade", rank: 3 },
      { item: "item.arc_hammer", rank: 7 },
    ],
  }),
  defineCalling({
    ...calling("florist"),
    icon: "ui.calling.florist",
    xp: [
      { skill: "skill.farming", source: "flower" },
      { skill: "skill.arcana", source: "florabinding" },
    ],
    tool: "item.pollen_brush",
    perks: [
      perk("bouquets", 2, "flowerYield", "add", 0.25),
      perk("green_thumb", 4, "flowerNectar", "add", 0.1),
      perk("pressing", 6, "pressYield", "add", 1),
      // v0.9 (5.12): Starlight on a flower field at night grows it as a Growth Hyacinth.
      perk("starlit_fields", 7, "starHyacinth", "add", 1),
    ],
    capstone: capstone("bloom_shower"),
    weapons: [
      { item: "item.thorn_rapier", rank: 3 },
      { item: "item.bouquet_staff", rank: 7 },
    ],
  }),
  defineCalling({
    ...calling("arcanist"),
    icon: "ui.calling.arcanist",
    xp: [
      { skill: "skill.arcana", source: "aspectry" },
      { skill: "skill.arcana", source: "enchanting" },
      // v0.9 (5.12): spells cast from a book or a focus.
      { skill: "skill.arcana", source: "spell" },
    ],
    tool: "item.scrying_lens",
    perks: [
      perk("study", 2, "researchCost", "mul", 0.8),
      perk("distilling", 4, "alembicBonus", "add", 0.25),
      perk("insight", 6, "lecternOffers", "add", 1),
      // v0.9 (5.12): glyphs cost less and the Aether comes back sooner.
      {
        rank: 7,
        name: "calling.perk.spellcraft",
        effects: [
          { stat: "glyphCost", op: "mul", value: 0.85 },
          { stat: "aetherRegen", op: "mul", value: 1.25 },
        ],
      },
    ],
    capstone: capstone("steady_hands"),
    weapons: [
      { item: "item.ink_dagger", rank: 3 },
      { item: "item.prism_orb", rank: 7 },
    ],
  }),
  defineCalling({
    ...calling("heartwright"),
    icon: "ui.calling.heartwright",
    xp: [{ skill: "skill.friendship" }, { skill: "skill.arcana", source: "ritual" }],
    tool: "item.font_key",
    perks: [
      perk("kind_gifts", 2, "giftFriendship", "mul", 1.1),
      perk("thrift", 4, "ritualNectar", "mul", 0.75),
      perk("mending", 6, "companionRegen", "add", 1),
      // v0.9 (5.12): rituals and rites ask a quarter less Vitality.
      perk("lifeblood", 7, "riteCost", "mul", 0.75),
    ],
    capstone: capstone("shared_heart"),
    weapons: [
      { item: "item.hearth_mace", rank: 3 },
      { item: "item.kindred_bow", rank: 7 },
    ],
  }),
  defineCalling({
    ...calling("rancher"),
    icon: "ui.calling.rancher",
    xp: [{ skill: "skill.husbandry" }],
    tool: "item.shepherds_bell",
    perks: [
      perk("soft_hands", 2, "petAffection", "add", 5),
      perk("fine_products", 4, "productStar", "add", 0.2),
      perk("keen_noses", 6, "petFinds", "add", 1),
      // v0.9 (5.12): a Hearth Totem gives a quarter more.
      perk("hearth_herd", 7, "totemYield", "mul", 1.25),
    ],
    capstone: capstone("golden_morning"),
    weapons: [
      { item: "item.ranchers_crook", rank: 3 },
      { item: "item.herding_sling", rank: 7 },
    ],
  }),
  defineCalling({
    ...calling("chef"),
    icon: "ui.calling.chef",
    xp: [{ skill: "skill.cooking" }],
    tool: "item.chefs_knife",
    perks: [
      perk("plating", 2, "dishStar", "add", 0.1),
      perk("slow_simmer", 4, "buffTime", "mul", 1.15),
      perk("warm_service", 6, "cafeTips", "mul", 1.2),
      // v0.9 (5.12): a dish fills the Aether a little.
      perk("aether_dishes", 7, "dishAether", "add", 20),
    ],
    capstone: capstone("island_feast"),
    weapons: [
      { item: "item.cleaver", rank: 3 },
      { item: "item.pepper_flask", rank: 7 },
    ],
  }),
  defineCalling({
    ...calling("wayfarer"),
    icon: "ui.calling.wayfarer",
    xp: [{ skill: "skill.exploration" }, { skill: "skill.combat" }],
    tool: "item.compass",
    perks: [
      perk("fair_winds", 2, "voyageSpeed", "add", 0.1),
      perk("light_feet", 4, "dodgeCooldown", "mul", 0.9),
      perk("long_glide", 6, "glideReach", "add", 1),
      // v0.9 (5.12): the Sail's glide, as if attuned to it for gliding only.
      perk("star_sail", 7, "glide", "add", 1),
    ],
    capstone: capstone("homeward"),
    weapons: [
      { item: "item.wayfarers_saber", rank: 3 },
      { item: "item.compass_bow", rank: 7 },
    ],
  }),
  defineCalling({
    ...calling("mason"),
    icon: "ui.calling.mason",
    xp: [],
    placedAtHome: true,
    tool: "item.trowel",
    perks: [
      perk("long_arms", 2, "buildReach", "add", 2),
      perk("light_work", 4, "breakPlaced", "mul", 1.5),
      perk("cozy_kits", 6, "kitComfort", "add", 1),
      // v0.9 (5.12): golems on build jobs work a quarter faster.
      perk("golem_masons", 7, "golemBuild", "mul", 1.25),
    ],
    capstone: capstone("raise"),
    weapons: [
      { item: "item.masons_mallet", rank: 3 },
      { item: "item.masons_chisel", rank: 7 },
    ],
  }),
] as const;

/** What the Heartwright's capstone gives everyone in the zone (6.1). */
export const callingModifiers = [
  defineModifier({
    id: "modifier.shared_heart",
    name: "modifier.shared_heart.name",
    effects: [{ stat: "maxHealth", op: "add", value: balance.callings.capstone.heartHealth }],
  }),
] as const;

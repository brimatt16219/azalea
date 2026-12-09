import { defineSkill } from "../define";

/**
 * v0.2 skills (docs/23-milestone-v0.2-spec.md, 5.8). Use-based, per character.
 * The other eight arrive with their systems.
 */
export const skills = [
  defineSkill({
    id: "skill.farming",
    name: "skill.farming.name",
    description: "skill.farming.desc",
    icon: "ui.skill.farming",
    // A chance of one more of the main harvest.
    passive: { stat: "cropYield", perLevel: 0.01 },
  }),
  defineSkill({
    id: "skill.foraging",
    name: "skill.foraging.name",
    description: "skill.foraging.desc",
    icon: "ui.skill.foraging",
    passive: { stat: "breakSpeed.axe", perLevel: 0.01 },
  }),
  defineSkill({
    id: "skill.mining",
    name: "skill.mining.name",
    description: "skill.mining.desc",
    icon: "ui.skill.mining",
    passive: { stat: "breakSpeed.pickaxe", perLevel: 0.01 },
  }),
  defineSkill({
    id: "skill.smithing",
    name: "skill.smithing.name",
    description: "skill.smithing.desc",
    icon: "ui.skill.smithing",
    // A chance that a use costs no durability.
    passive: { stat: "toolWear", perLevel: -0.01 },
  }),
  defineSkill({
    id: "skill.cooking",
    name: "skill.cooking.name",
    description: "skill.cooking.desc",
    icon: "ui.skill.cooking",
    // Dishes this character cooks heal more (v0.3, 6.7).
    passive: { stat: "dishHeal", perLevel: 0.02 },
  }),
  defineSkill({
    id: "skill.fishing",
    name: "skill.fishing.name",
    description: "skill.fishing.desc",
    icon: "ui.skill.fishing",
    // Bigger catches for the catch log (v0.3, 6.8).
    passive: { stat: "fishingSize", perLevel: 0.02 },
  }),
  defineSkill({
    id: "skill.combat",
    name: "skill.combat.name",
    description: "skill.combat.desc",
    icon: "ui.skill.combat",
    // Every weapon a little stronger (v0.4, 5.11). Levelled by soothing creatures.
    passive: { stat: "attackPower", perLevel: 0.01 },
  }),
  // v0.5 (docs/26-milestone-v0.5-spec.md, 6.10): four skills that grow by doing.
  defineSkill({
    id: "skill.engineering",
    name: "skill.engineering.name",
    description: "skill.engineering.desc",
    icon: "ui.skill.engineering",
    // A crank this character turns gives a little more Torque.
    passive: { stat: "crankPower", perLevel: 0.02 },
  }),
  defineSkill({
    id: "skill.exploration",
    name: "skill.exploration.name",
    description: "skill.exploration.desc",
    icon: "ui.skill.exploration",
    passive: { stat: "voyageSpeed", perLevel: 0.01 },
  }),
  defineSkill({
    id: "skill.husbandry",
    name: "skill.husbandry.name",
    description: "skill.husbandry.desc",
    icon: "ui.skill.husbandry",
    // Pats and feeds from this character give more affection.
    passive: { stat: "affection", perLevel: 0.02 },
  }),
  defineSkill({
    id: "skill.friendship",
    name: "skill.friendship.name",
    description: "skill.friendship.desc",
    icon: "ui.skill.friendship",
    passive: { stat: "friendship", perLevel: 0.01 },
  }),
  // v0.7 (call 23): the twelfth skill, grown by every magic action as the magic rows land.
  defineSkill({
    id: "skill.arcana",
    name: "skill.arcana.name",
    description: "skill.arcana.desc",
    icon: "ui.skill.friendship@arcana",
    // An infusion a little steadier: instability down 1 percent a level.
    passive: { stat: "instability", perLevel: -0.01 },
  }),
] as const;

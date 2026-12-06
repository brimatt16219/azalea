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
] as const;

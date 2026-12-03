import type { Condition, ItemRef } from "@azalea/content";
import type { Draft } from "./draft";
import { countWhere } from "./inventory";
import type { Player, SkillState } from "./state";

/**
 * Skills, stats and conditions (docs/23-milestone-v0.2-spec.md, 5.8 and 6.7).
 * A skill grows by doing. Its passive is a modifier worked out from its level,
 * and every rule that reads a number a modifier can change asks here.
 */

const FRESH: SkillState = { level: 1, xp: 0 };

/** XP a skill needs to leave a level. */
export function xpToNext(level: number, rules: { xpBase: number; xpPower: number }): number {
  return Math.round(rules.xpBase * level ** rules.xpPower);
}

/** A character's skill. One that was never used is at level 1. */
export function skillOf(player: Pick<Player, "skills">, skill: string): SkillState {
  return player.skills[skill] ?? FRESH;
}

/**
 * Adds skill XP to a character, `times` over. Levels stop at the cap, and a
 * skill at the cap gathers nothing more.
 */
export function addXp(
  draft: Draft,
  profileId: string,
  xp: { skill: string; amount: number } | undefined,
  times = 1,
): void {
  const player = draft.player(profileId);
  const gained = (xp?.amount ?? 0) * times;
  if (!xp || !player || gained <= 0 || !draft.lookups.skill(xp.skill)) return;
  const rules = draft.balance.skills;
  const before = skillOf(player, xp.skill);
  if (before.level >= rules.cap) return;

  let level = before.level;
  let left = before.xp + gained;
  while (level < rules.cap && left >= xpToNext(level, rules)) {
    left -= xpToNext(level, rules);
    level += 1;
  }
  if (level >= rules.cap) left = 0;
  draft.setPlayer({ ...player, skills: { ...player.skills, [xp.skill]: { level, xp: left } } });
  draft.out.push({
    type: "skill",
    profileId,
    skill: xp.skill,
    level,
    xp: left,
    gained,
    leveled: level > before.level,
  });
}

/**
 * What a character's skills and modifiers do to some stats together: the sum
 * of everything added and the product of everything multiplied. A skill adds
 * its `perLevel` for each level above the first, so a new character plays by
 * the plain numbers.
 */
export function statOf(
  draft: Draft,
  player: Player,
  stats: readonly string[],
): { add: number; mul: number } {
  let add = 0;
  let mul = 1;
  for (const skill of draft.lookups.skills) {
    if (!stats.includes(skill.passive.stat)) continue;
    add += skill.passive.perLevel * (skillOf(player, skill.id).level - 1);
  }
  for (const held of player.modifiers) {
    const def = draft.lookups.modifier(held.id);
    if (!def || !stats.includes(def.stat)) continue;
    if (def.op === "add") add += def.value;
    else mul *= def.value;
  }
  return { add, mul };
}

/** How much faster than plain a character breaks with a kind of tool (1 is plain). */
export function breakSpeedOf(draft: Draft, player: Player, toolKind: string | undefined): number {
  const stats = toolKind ? ["breakSpeed", `breakSpeed.${toolKind}`] : ["breakSpeed"];
  const { add, mul } = statOf(draft, player, stats);
  return Math.max(0, (1 + add) * mul);
}

/** A stat that is a chance (0 to 1): one more harvest, a tool use that costs nothing. */
export function chanceOf(draft: Draft, player: Player, stat: string, sign: 1 | -1 = 1): number {
  const { add, mul } = statOf(draft, player, [stat]);
  return Math.min(1, Math.max(0, sign * add * mul));
}

export function itemMatcher(draft: Draft, ref: ItemRef): (itemId: string) => boolean {
  if ("item" in ref) return (itemId) => itemId === ref.item;
  return (itemId) => draft.lookups.item(itemId)?.tags.includes(ref.tag) === true;
}

/**
 * Whether an unlock condition holds (engine 7). Conditions about systems that
 * do not exist yet (seasons, villagers, the codex) never hold.
 */
export function conditionHolds(draft: Draft, condition: Condition, player?: Player): boolean {
  if ("all" in condition) return condition.all.every((c) => conditionHolds(draft, c, player));
  if ("any" in condition) return condition.any.some((c) => conditionHolds(draft, c, player));
  if ("not" in condition) return !conditionHolds(draft, condition.not, player);
  if ("flag" in condition) return draft.flags[condition.flag] === true;
  if ("skill" in condition) {
    return player !== undefined && skillOf(player, condition.skill).level >= condition.level;
  }
  if ("hasItem" in condition) {
    return (
      player !== undefined &&
      countWhere(player.inventory, itemMatcher(draft, condition.hasItem)) >= condition.count
    );
  }
  if ("crafted" in condition) {
    return (draft.counters[`crafted:${condition.crafted}`] ?? 0) >= condition.count;
  }
  return false;
}

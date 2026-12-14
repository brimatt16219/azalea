import { CODEX_SECTIONS, museum, type CodexSection } from "@azalea/content";
import { activeFamiliar } from "./familiars";
import { codexPercent } from "./codex";
import { attunedEffect } from "./genetics";
import { gearEffects } from "./gear";
import { earnStarXp, perkStarEffects } from "./stars";
import type { Condition, ItemRef, MaterialDef, ModifierDef, SeasonDef } from "@azalea/content";
import { callingXpForSkill, perkEffects } from "./callings";
import { heartsOf } from "./friendship";
import { inReach, type Body } from "../movement";
import type { Draft } from "./draft";
import { countWhere } from "./inventory";
import type { Cell, Player, SkillState } from "./state";
import { toolOf, toolStats, type ToolStats } from "./tools";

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
 * skill at the cap gathers nothing more. The active calling earns as much
 * when it grows with the skill (v0.7, 6.1), even at the cap; `source` names
 * what the XP was for when a calling asks for one source only (a flower).
 */
export function addXp(
  draft: Draft,
  profileId: string,
  xp: { skill: string; amount: number } | undefined,
  times = 1,
  source?: string,
): void {
  const player = draft.player(profileId);
  const gained = (xp?.amount ?? 0) * times;
  if (!xp || !player || gained <= 0 || !draft.lookups.skill(xp.skill)) return;
  callingXpForSkill(draft, profileId, xp.skill, gained, source);
  // A tenth of it to the web of the constellation attuned to (v0.9, 5.3).
  earnStarXp(draft, profileId, gained);
  addSkillXp(draft, profileId, xp.skill, gained);
}

function addSkillXp(draft: Draft, profileId: string, skill: string, gained: number): void {
  const player = draft.player(profileId);
  if (!player) return;
  const xp = { skill };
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

/** The season a day falls in. Seasons follow each other in the order they are defined. */
export function seasonOf(draft: Draft, day = draft.clock.day): SeasonDef | undefined {
  const { seasons } = draft.lookups;
  if (seasons.length === 0) return undefined;
  const index = Math.floor((day - 1) / draft.balance.time.daysPerSeason) % seasons.length;
  return seasons[index];
}

/**
 * Whether a festival is on now (5.14): its opening flag is set, it is its day
 * of its season, and the clock is inside its hours.
 */
export function festivalOn(draft: Draft, id: string): boolean {
  const def = draft.lookups.festivals.find((one) => one.id === id);
  if (!def || draft.flags[def.opensWith] !== true) return false;
  if (seasonOf(draft)?.id !== def.season) return false;
  const day = ((draft.clock.day - 1) % draft.balance.time.daysPerSeason) + 1;
  if (day !== def.day) return false;
  const { dayStartHour, ticksPerHour } = draft.balance.time;
  const hour = dayStartHour + draft.clock.tickOfDay / ticksPerHour;
  return hour >= def.from && hour < def.to;
}

/** True from the evening until the morning. */
export function isNight(draft: Draft): boolean {
  const { nightStartHour, dayStartHour, ticksPerHour } = draft.balance.time;
  return draft.clock.tickOfDay >= (nightStartHour - dayStartHour) * ticksPerHour;
}

/** What the season and the weather lay on the world and everyone in it. */
function worldModifiers(draft: Draft): ModifierDef[] {
  const ids = [
    ...(seasonOf(draft)?.modifiers ?? []),
    ...(draft.lookups.weather(draft.weather.today)?.modifiers ?? []),
    // A museum set shown whole lays its modifier on the world for good (v0.8, 5.10).
    ...museum.sets.flatMap((set) =>
      set.modifier && (draft.counters[`museum_sets:${set.id}`] ?? 0) > 0 ? [set.modifier] : [],
    ),
  ];
  const found: ModifierDef[] = [];
  for (const id of ids) {
    const def = draft.lookups.modifier(id);
    if (def) found.push(def);
  }
  return found;
}

/** A number of the world itself (how fast trees grow), 1 when nothing changes it. */
export function worldStat(draft: Draft, stat: string): number {
  let add = 0;
  let mul = 1;
  for (const def of worldModifiers(draft)) {
    for (const effect of def.effects) {
      if (effect.stat !== stat) continue;
      if (effect.op === "add") add += effect.value;
      else mul *= effect.value;
    }
  }
  return Math.max(0, (1 + add) * mul);
}

export type Effect = ModifierDef["effects"][number];

/** Whether a material's trait holds right now (6.3). */
function traitHolds(
  draft: Draft,
  when: MaterialDef["trait"]["when"],
  durability: number,
  stats: ToolStats,
): boolean {
  switch (when) {
    case undefined:
      return true;
    case "day":
      return !isNight(draft);
    case "night":
      return isNight(draft);
    case "rain":
      return draft.lookups.weather(draft.weather.today)?.wetsFarmland === true;
    case "healthy":
      return durability > draft.balance.tools.healthyAbove * stats.maxDurability;
  }
}

/**
 * What the tool in hand does to its holder while it can work (6.3): the trait
 * of each distinct material in it, and its modifiers, each level counted. A
 * worn tool does nothing.
 */
function heldToolEffects(draft: Draft, player: Player): Effect[] {
  const tool = toolOf(draft.lookups, draft.balance.tools, player.inventory[player.selected]);
  if (!tool || tool.durability <= 0) return [];
  const stats = toolStats(draft.lookups, draft.balance.tools, tool);
  const effects: Effect[] = [];
  for (const material of stats.materials) {
    if (traitHolds(draft, material.trait.when, tool.durability, stats)) {
      effects.push(...material.trait.effects);
    }
  }
  for (const { def, level } of stats.modifiers) {
    for (const effect of def.effects ?? []) {
      effects.push(effect.op === "add" ? { ...effect, value: effect.value * level } : effect);
    }
  }
  return effects;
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
  const held: (ModifierDef | undefined)[] = player.modifiers.map((one) =>
    draft.lookups.modifier(one.id),
  );
  const effects = [...held, ...worldModifiers(draft)].flatMap((def) => def?.effects ?? []);
  // What a character wears (accessories) and what is on them (statuses) count too (6.8).
  for (const stack of player.accessories) {
    if (stack) effects.push(...(draft.lookups.item(stack.item)?.accessory?.effects ?? []));
  }
  for (const status of player.statuses) {
    effects.push(...(draft.lookups.status(status.id)?.effects ?? []));
  }
  // What the held item gives while it is held (the glider, D-197).
  const inHand = player.inventory[player.selected];
  if (inHand) effects.push(...(draft.lookups.item(inHand.item)?.held?.effects ?? []));
  // A tool attuned at the Alchemy Bench (v0.8, 5.1).
  const attuned = attunedEffect(draft, inHand);
  if (attuned) effects.push(attuned as (typeof effects)[number]);
  // The familiar beside them (v0.9, 5.5).
  effects.push(...(activeFamiliar(player)?.effects ?? []));
  // The active calling's perks, each from its rank (v0.7, 5.1).
  effects.push(...perkEffects(draft.lookups, player.callings));
  // Armor worn and the enchants of what is worn or in hand (v0.7, 5.7, 5.8).
  effects.push(...gearEffects(draft, player));
  // The perks of the web attuned to (v0.9, 5.3), half again with the Crown's mantle (D-357).
  const boost = effects
    .filter((one) => one.stat === "perkBoost")
    .reduce((sum, one) => sum + (one.op === "add" ? one.value : 0), 0);
  effects.push(...perkStarEffects(player, boost));
  // Starwatch's moon earring and stardust pin count only at night (v0.9, 5.9).
  const night = isNight(draft);
  for (const effect of [...effects, ...heldToolEffects(draft, player)]) {
    const stat =
      night && effect.stat === "nightLight"
        ? "light"
        : night && effect.stat === "nightLuck"
          ? "luck"
          : effect.stat;
    if (!stats.includes(stat) && !stats.includes(effect.stat)) continue;
    if (effect.op === "add") add += effect.value;
    else mul *= effect.value;
  }
  return { add, mul };
}

/**
 * How far a character reaches, in tiles: the plain reach and what adds to it
 * (a glass lens). Placing also counts `buildReach` (the Mason, 5.1).
 */
export function reachOf(draft: Draft, player: Player, placing = false): number {
  const stats = placing ? ["reach", "buildReach"] : ["reach"];
  return draft.config.reach + Math.max(0, statOf(draft, player, stats).add);
}

/** True when a cell is within a character's reach. */
export function reaches(draft: Draft, player: Player, cell: Cell): boolean {
  return inReach(player.body, cell.x, cell.y, cell.z, { reach: reachOf(draft, player) });
}

/**
 * True when the cell is in reach of where the player stands, or of any of
 * the places given: where they stood lately, for a build mode stroke (6.12).
 */
export function reachesFrom(
  draft: Draft,
  player: Player,
  from: readonly Pick<Body, "x" | "y" | "h">[],
  cell: Cell,
  placing = false,
): boolean {
  const reach = reachOf(draft, player, placing);
  return [player.body, ...from].some((body) => inReach(body, cell.x, cell.y, cell.z, { reach }));
}

/**
 * The share of tool uses that cost no durability: what the `toolWear` stat
 * takes off 1 (a practiced hand, a rugged stone head).
 */
export function wearSpared(draft: Draft, player: Player): number {
  return Math.min(1, Math.max(0, 1 - factorOf(draft, player, "toolWear")));
}

/** A stat that starts at 1 and is scaled by skills and modifiers (`workSpeed`, `toolWear`). */
export function factorOf(draft: Draft, player: Player, stat: string): number {
  const { add, mul } = statOf(draft, player, [stat]);
  return Math.max(0, (1 + add) * mul);
}

/** How much faster than plain a character works by hand: breaking, crafting, sieving (1 is plain). */
export function workSpeedOf(draft: Draft, player: Player): number {
  return Math.max(0.01, factorOf(draft, player, "workSpeed"));
}

/** How much faster than plain a character breaks with a kind of tool (1 is plain). */
export function breakSpeedOf(draft: Draft, player: Player, toolKind: string | undefined): number {
  const stats = toolKind ? ["breakSpeed", `breakSpeed.${toolKind}`] : ["breakSpeed"];
  const { add, mul } = statOf(draft, player, stats);
  return Math.max(0, (1 + add) * mul) * workSpeedOf(draft, player);
}

/** How much faster than plain a character walks (1 is plain). */
export function moveSpeedOf(draft: Draft, player: Player): number {
  const { add, mul } = statOf(draft, player, ["moveSpeed"]);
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
 * do not exist yet (villagers, the codex) never hold.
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
  if ("season" in condition) return seasonOf(draft)?.id === condition.season;
  if ("weather" in condition) return draft.weather.today === condition.weather;
  if ("time" in condition) return isNight(draft) === (condition.time === "night");
  if ("villager" in condition) {
    return player !== undefined && heartsOf(draft, player, condition.villager) >= condition.hearts;
  }
  if ("festival" in condition) return festivalOn(draft, condition.festival);
  if ("islandRating" in condition) return draft.rating.stars >= condition.islandRating;
  if ("region" in condition) return draft.sky.region === condition.region;
  // A calling's weapons need its rank, never the calling active (v0.7, D-232).
  // A codex section, found to its percent by this character (v0.8, 5.10).
  if ("codex" in condition) {
    return (
      player !== undefined &&
      (CODEX_SECTIONS as readonly string[]).includes(condition.codex) &&
      codexPercent(player, condition.codex as CodexSection) >= condition.percent
    );
  }
  if ("calling" in condition) {
    return (player?.callings?.ranks[condition.calling]?.rank ?? 0) >= condition.rank;
  }
  // An entry of the character's Field Journal (v0.7, 5.6).
  if ("research" in condition) {
    return player?.research?.known.includes(condition.research) ?? false;
  }
  // A constellation the character has traced (v0.9, 5.3).
  // A creature kind soothed so many times by the world (v0.9, a familiar's binding, D-364).
  if ("defeated" in condition) {
    return (draft.counters[`soothed:${condition.defeated}`] ?? 0) >= condition.count;
  }
  if ("traced" in condition) {
    return player?.stars?.traced.includes(condition.traced) ?? false;
  }
  return false;
}

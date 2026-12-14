import { LIVING_TRAITS, livingEffects, livingSpent, type LivingTrait } from "@azalea/content";
import type { Draft } from "./draft";
import type { Player } from "./state";
import type { Effect } from "./skills";
import type { ItemStack } from "../world/tileEntities";

/**
 * Living armor (docs/30-milestone-v0.9-spec.md, 5.2, D-353): a sapsteel
 * piece worn learns from its wearer. What a character does is counted
 * toward each trait on the character, and every whole point goes to each
 * living piece worn, until the piece holds its budget.
 */

/** True for a sapsteel piece. */
function living(draft: Draft, stack: ItemStack | null): stack is ItemStack {
  return stack !== null && draft.lookups.item(stack.item)?.tags.includes("living") === true;
}

/** The points a stack has learned, none for a piece that has learned nothing yet. */
export function pointsOf(stack: ItemStack | null | undefined) {
  return stack?.inst && "living" in stack.inst ? stack.inst.living : {};
}

/**
 * Counts `amount` of a trait's verb for a character. Only a character
 * wearing a living piece counts at all, so everyone else pays nothing.
 */
export function livingEarn(draft: Draft, profileId: string, trait: LivingTrait, amount = 1): void {
  const player = draft.player(profileId);
  if (!player) return;
  const learned = learn(draft, player, trait, amount);
  if (learned !== player) draft.setPlayer(learned);
}

/** The same, on a player not yet set back: what they are after learning it. */
export function learn(draft: Draft, player: Player, trait: LivingTrait, amount = 1): Player {
  const profileId = player.profileId;
  if (amount <= 0 || !(player.armor ?? []).some((stack) => living(draft, stack))) return player;
  const per = draft.balance.living.per[trait];
  const toward = (player.livingToward?.[trait] ?? 0) + amount / per;
  const whole = Math.floor(toward);
  const next: Player = {
    ...player,
    livingToward: { ...player.livingToward, [trait]: toward - whole },
  };
  if (whole === 0) return next;
  const budget = draft.balance.living.budget;
  let changed = false;
  const armor = player.armor.map((stack) => {
    if (!living(draft, stack)) return stack;
    const points = pointsOf(stack);
    const room = budget - livingSpent(points);
    if (room <= 0) return stack;
    changed = true;
    const gained = Math.min(room, whole);
    const inst = { ...stack.inst, living: { ...points, [trait]: (points[trait] ?? 0) + gained } };
    return { ...stack, inst };
  });
  if (!changed) return next;
  draft.out.push({ type: "inventory", profileId });
  // The most points any worn piece holds of one trait, for the Heartcraft chapter (5.11).
  const best = Math.max(
    0,
    ...armor.flatMap((stack) => Object.values(pointsOf(stack)).map((value) => value ?? 0)),
  );
  const was = draft.counters["living_trait"] ?? 0;
  if (best > was) draft.tally("living_trait", best - was);
  return { ...next, armor };
}

/** What every living piece a character wears gives them. */
export function livingArmorEffects(player: Player): Effect[] {
  return (player.armor ?? []).flatMap((stack) =>
    stack?.inst && "living" in stack.inst ? livingEffects(stack.inst.living) : [],
  );
}

/** A piece forgets its traits: Rowan's reset (5.2). A piece with nothing learned is refused. */
export function forgetTraits(stack: ItemStack): ItemStack | undefined {
  const points = pointsOf(stack);
  if (!LIVING_TRAITS.some((trait) => (points[trait] ?? 0) > 0)) return undefined;
  // Enchants and sockets stay; only what it learned goes.
  const gear = stack.inst?.gear;
  return gear ? { ...stack, inst: { gear } } : { item: stack.item, count: stack.count };
}

import { ticks, type Draft } from "./draft";
import { takeFromSlot } from "./inventory";
import { factorOf } from "./skills";
import type { GameReject, HeldModifier, Player } from "./state";

/**
 * Hearts and energy (docs/24-milestone-v0.3-spec.md, 6.1, D-075). Energy is
 * spent by tools and comes back from food and sleep. At 0 a character is
 * tired, which only slows their work. Nothing here ever hurts anyone.
 */

/** A character's vitals changed: the host tells them. */
function changed(draft: Draft, player: Player): void {
  draft.out.push({ type: "vitals", profileId: player.profileId });
}

/** Energy set to a value, kept between 0 and the cap. */
function withEnergy(player: Player, energy: number): Player {
  return { ...player, energy: Math.min(player.maxEnergy, Math.max(0, energy)) };
}

/**
 * One use of a tool: `energyPerToolUse` times the `energyUse` stat, with
 * fractions kept. Hands, crafting, walking and talking never call this.
 */
export function spendToolEnergy(draft: Draft, player: Player): Player {
  if (player.energy <= 0) return player;
  const cost = draft.balance.character.energyPerToolUse * factorOf(draft, player, "energyUse");
  if (cost <= 0) return player;
  const next = withEnergy(player, player.energy - cost);
  draft.setPlayer(next);
  changed(draft, next);
  return next;
}

/** Energy back (rest, sleep). */
export function restore(draft: Draft, player: Player, energy: number): Player {
  if (energy <= 0 || player.energy >= player.maxEnergy) return player;
  const next = withEnergy(player, player.energy + energy);
  draft.setPlayer(next);
  changed(draft, next);
  return next;
}

/** True for an item that can be eaten: raw food, or a cooked dish. */
export function isEdible(draft: Draft, player: Player, slot: number): boolean {
  const stack = player.inventory[slot];
  if (!stack) return false;
  return (
    (stack.inst !== undefined && "dish" in stack.inst) || !!draft.lookups.item(stack.item)?.food
  );
}

/**
 * Eats one of the stack in a slot (6.1): its energy up to the cap, and a
 * dish's buffs in place of the last meal's (or drink's). A new dish goes in
 * the journal, and the journal may give a variety heart. Raw food on a full
 * bar is refused, so nothing is eaten for nothing.
 */
export function eat(draft: Draft, player: Player, slot: number): GameReject | undefined {
  const stack = player.inventory[slot];
  const def = stack ? draft.lookups.item(stack.item) : undefined;
  if (!stack || !def) return "wrong_target";
  const dish = stack.inst !== undefined && "dish" in stack.inst ? stack.inst.dish : undefined;
  if (!dish && !def.food) return "wrong_target";
  const energy = dish ? dish.energy : (def.food?.energy ?? 0);
  const buffs = dish?.buffs ?? [];
  if (buffs.length === 0 && player.energy >= player.maxEnergy) return "not_hungry";
  const taken = takeFromSlot(player.inventory, slot, 1);
  if (!taken) return "missing_items";

  let next: Player = withEnergy({ ...player, inventory: taken.slots }, player.energy + energy);
  draft.out.push({ type: "inventory", profileId: player.profileId });

  if (buffs.length > 0) {
    const from = def.food?.drink || def.dish?.drink ? "drink" : "meal";
    const removed = next.modifiers.filter((held) => held.from === from);
    const added: HeldModifier[] = buffs
      .filter((buff) => draft.lookups.modifier(buff.modifier))
      .map((buff) => ({ id: buff.modifier, untilTick: draft.tick + ticks(buff.sec), from }));
    const kept = next.modifiers.filter(
      (held) => held.from !== from && !added.some((buff) => buff.id === held.id),
    );
    next = { ...next, modifiers: [...kept, ...added] };
    draft.out.push({
      type: "modifiers",
      profileId: player.profileId,
      added: added.map((held) => held.id),
      removed: removed.map((held) => held.id),
    });
  }

  if (dish) draft.count("eaten", stack.item);
  if (dish && !next.journal.includes(stack.item)) {
    next = { ...next, journal: [...next.journal, stack.item] };
    draft.out.push({ type: "journal", profileId: player.profileId, dish: stack.item });
    next = varietyHearts(draft, next);
  }
  draft.setPlayer(next);
  changed(draft, next);
  return undefined;
}

/**
 * The journal grew: the 10th and 25th distinct dish raise max hearts and max
 * energy for good. Health rises with max health.
 */
function varietyHearts(draft: Draft, player: Player): Player {
  const { varietyHearts: steps, hpPerHeart } = draft.balance.character;
  const step = steps.find((one) => one.dishes === player.journal.length);
  if (!step) return player;
  draft.out.push({ type: "varietyHeart", profileId: player.profileId, hearts: step.hearts });
  return {
    ...player,
    maxHearts: player.maxHearts + step.hearts,
    health: player.health + step.hearts * hpPerHeart,
    maxEnergy: player.maxEnergy + step.energy,
  };
}

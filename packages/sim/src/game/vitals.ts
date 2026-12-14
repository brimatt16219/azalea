import { ticks, type Draft } from "./draft";
import { statOf } from "./skills";
import { takeFromSlot } from "./inventory";
import type { GameReject, HeldModifier, Player } from "./state";

/**
 * Hearts (docs/24-milestone-v0.3-spec.md, 6.1, D-087). Food heals them, and
 * a dish gives its buffs. Nothing lowers them until combat arrives.
 */

/** A character's vitals changed: the host tells them. */
function changed(draft: Draft, player: Player): void {
  draft.out.push({ type: "vitals", profileId: player.profileId });
}

/** The most health a character can have. */
export function maxHealthOf(draft: Draft, player: Player): number {
  return player.maxHearts * draft.balance.character.hpPerHeart;
}

/** Health set to a value, kept between 0 and the cap. */
function withHealth(draft: Draft, player: Player, health: number): Player {
  return { ...player, health: Math.min(maxHealthOf(draft, player), Math.max(0, health)) };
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
 * Eats one of the stack in a slot (6.1): it heals up to full hearts, and a
 * dish's buffs replace the last meal's (or drink's). A new dish goes in the
 * journal, and the journal may give a variety heart. Raw food with every
 * heart full is refused, so nothing is eaten for nothing.
 */
export function eat(draft: Draft, player: Player, slot: number): GameReject | undefined {
  const stack = player.inventory[slot];
  const def = stack ? draft.lookups.item(stack.item) : undefined;
  if (!stack || !def) return "wrong_target";
  const dish = stack.inst !== undefined && "dish" in stack.inst ? stack.inst.dish : undefined;
  if (!dish && !def.food) return "wrong_target";
  const heal = dish ? dish.heal : (def.food?.heal ?? 0);
  const buffs = dish?.buffs ?? [];
  if (buffs.length === 0 && player.health >= maxHealthOf(draft, player)) return "not_hungry";
  const taken = takeFromSlot(player.inventory, slot, 1);
  if (!taken) return "missing_items";

  let next: Player = withHealth(draft, { ...player, inventory: taken.slots }, player.health + heal);
  draft.out.push({ type: "inventory", profileId: player.profileId });

  if (buffs.length > 0) {
    // A meal, a drink and a dessert each hold their own buffs (v0.8, 5.6).
    const from =
      def.food?.drink || def.dish?.drink ? "drink" : def.dish?.dessert ? "dessert" : "meal";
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
  // The Chef's perk: a dish fills the Aether a little (v0.9, 5.12).
  const aether = dish ? statOf(draft, next, ["dishAether"]).add : 0;
  if (aether > 0 && next.spells) {
    next = {
      ...next,
      spells: { ...next.spells, aether: Math.min(next.spells.max, next.spells.aether + aether) },
    };
    draft.out.push({ type: "spells", profileId: player.profileId });
  }
  if (dish && !next.journal.includes(stack.item)) {
    next = { ...next, journal: [...next.journal, stack.item] };
    draft.out.push({ type: "journal", profileId: player.profileId, dish: stack.item });
    next = varietyHearts(draft, next);
    // The Almanac counts the largest food journal on the island (5.13).
    const best = draft.counters["journal"] ?? 0;
    if (next.journal.length > best) draft.tally("journal", next.journal.length - best);
  }
  draft.setPlayer(next);
  changed(draft, next);
  return undefined;
}

/**
 * The journal grew: the 10th and 25th distinct dish raise max hearts for
 * good. Health rises with them.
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
  };
}

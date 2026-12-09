import type { Draft, ZoneDraft } from "./draft";
import { roomLit, roomOfCell } from "./dungeons";
import { statOf } from "./skills";
import type { Creature, Player } from "./state";
import { workingFlowers } from "./flowers";

/**
 * Light in the dark (docs/25-milestone-v0.4-spec.md, 5.11 and 5.12, D-142).
 * In a dark room with no brazier lit, a weapon reaches only the creatures
 * someone can see: within a fighter's own light, a friend's, or a glowing
 * creature's (a glowmoth). A character's light is a little sight of their
 * own, the `light` stat (the glow bead), the held item's glow (the Ember
 * Lantern, a torch) and a firefly pet's.
 */

/** How far a character's light reaches, in tiles. */
export function lightOf(draft: Draft, player: Player): number {
  const rules = draft.balance;
  let reach = rules.combat.darkSight + statOf(draft, player, ["light"]).add;
  const held = player.inventory[player.selected];
  const glow = held ? draft.lookups.item(held.item)?.light : undefined;
  if (glow) reach += glow.value;
  const pet = player.pet ? draft.lookups.pet(player.pet.species) : undefined;
  if (pet?.perk === "light") reach += pet.light ?? rules.animals.fireflyLight;
  return reach;
}

interface Seer {
  readonly x: number;
  readonly y: number;
}

/**
 * Whether a fighter at `from` sees a creature: always outside a dark room,
 * or in a dark room that a brazier lights.
 */
export function canSee(draft: Draft, zone: ZoneDraft, from: Seer, creature: Creature): boolean {
  if (!zone.dungeon) return true;
  const room = roomOfCell(draft, zone, Math.floor(creature.x), Math.floor(creature.y));
  if (!room || roomLit(draft, zone, room)) return true;
  const near = (x: number, y: number, reach: number) =>
    Math.hypot(creature.x - x, creature.y - y) <= reach;
  if (near(from.x, from.y, draft.balance.combat.darkSight)) return true;
  for (const player of draft.sortedPlayers(zone.id)) {
    if (near(player.body.x, player.body.y, lightOf(draft, player))) return true;
  }
  // A Lantern Lily at work is a light (v0.7, 6.3).
  for (const lily of workingFlowers(draft, zone, "light")) {
    if (near(lily.entity.x + 0.5, lily.entity.y + 0.5, lily.radius)) return true;
  }
  for (const one of zone.combat.creatures) {
    const glow = one.health > 0 ? draft.lookups.creature(one.def)?.light : undefined;
    if (glow !== undefined && near(one.x, one.y, glow)) return true;
  }
  return false;
}

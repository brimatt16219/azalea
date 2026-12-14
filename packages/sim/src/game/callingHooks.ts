import type { StatId } from "@azalea/content";
import type { Draft } from "./draft";
import { statOf } from "./skills";

/**
 * v0.9's calling hooks (docs/30-milestone-v0.9-spec.md, 5.12, D-369). A
 * perk on a world rule (a totem, a dynamo, a field, a golem) counts while a
 * character with it is in the zone: the strongest one there, never stacked.
 */
export function perkInZone(draft: Draft, zoneId: string, stat: StatId): number {
  let best = 1;
  for (const player of draft.sortedPlayers(zoneId)) {
    const { mul, add } = statOf(draft, player, [stat]);
    const value = mul * (1 + add);
    if (Math.abs(value - 1) > Math.abs(best - 1)) best = value;
  }
  return best;
}

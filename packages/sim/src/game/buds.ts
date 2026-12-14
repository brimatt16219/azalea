import type { Draft } from "./draft";
import { growHome } from "./plots";

/**
 * Canopy's buds (docs/28-milestone-v0.7-spec.md, 6.10, D-241, D-270). A
 * chapter of the Canopy tab is closed by its capstone quest, and the world
 * counts the ones it has done, whoever claimed them: a member who has not
 * opened the Almanac never holds the bud back (rule 5).
 */

/** The Canopy tab's chapter capstones the world has done. */
export function canopyCapstonesDone(draft: Draft): number {
  return draft.lookups.quests.filter(
    (quest) => quest.tab === "canopy" && quest.capstone === true && draft.quests[quest.id],
  ).length;
}

/**
 * At 6:00: when enough chapter capstones are done for the next bud, it opens.
 * The count of buds raises the plot cap, the Azalea shows it, and each member
 * claims its radiant satchel from the Almanac's quest that waits for it.
 */
export function budsMorning(draft: Draft): void {
  const needed = draft.balance.buds.chapters[draft.buds];
  if (needed === undefined || canopyCapstonesDone(draft) < needed) return;
  draft.buds += 1;
  draft.count("buds", String(draft.buds));
  draft.out.push({ type: "bud", count: draft.buds });
  // The second bud grows home a ring of plots by D-143's rule (call 41).
  const home = draft.balance.buds.home[draft.buds];
  if (home) growHome(draft, home);
}

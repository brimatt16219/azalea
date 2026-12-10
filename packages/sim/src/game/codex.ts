import { codex, codexEntriesOf, type CodexSection, type CodexSet } from "@azalea/content";
import type { Draft } from "./draft";
import type { Player } from "./state";

/**
 * The codex (docs/29-milestone-v0.8-spec.md, 5.10, call 39, D-308). Each
 * character keeps the entries they have found. An entry opens the first time
 * its thing is held (an item, the mutation on it, a bee's species) or met (a
 * creature soothed in the zone). A set found whole pays its character once;
 * since entries are only ever added, a set is whole exactly once.
 */

/** The sets each entry is in. */
const SETS_OF = (() => {
  const map = new Map<string, CodexSet[]>();
  for (const set of codex.sets) {
    for (const entry of set.entries) map.set(entry, [...(map.get(entry) ?? []), set]);
  }
  return map;
})();

/** How much of a codex section a character has found, 0 to 100. */
export function codexPercent(player: Player, section: CodexSection): number {
  const all = codex.sections[section];
  if (all.length === 0) return 0;
  const found = new Set(player.codex ?? []);
  return (100 * all.filter((entry) => found.has(entry)).length) / all.length;
}

/**
 * Opens what each character found this step: whatever is in a bag that
 * changed, and the creatures soothed in their zone. Runs once a step.
 */
export function settleCodex(draft: Draft): void {
  const found = new Map<string, Set<string>>();
  const add = (profileId: string, entry: string) => {
    if (!codex.sectionOf.has(entry)) return;
    const set = found.get(profileId) ?? new Set<string>();
    set.add(entry);
    found.set(profileId, set);
  };
  for (const player of draft.players.values()) {
    if (draft.playerBefore(player.profileId)?.inventory === player.inventory) continue;
    for (const stack of player.inventory) {
      if (stack) for (const entry of codexEntriesOf(stack)) add(player.profileId, entry);
    }
  }
  for (const event of draft.out) {
    if (event.type !== "soothed") continue;
    for (const player of draft.players.values()) {
      if (player.zoneId === event.zoneId) add(player.profileId, event.def);
    }
  }
  for (const [profileId, entries] of found) open(draft, profileId, entries);
}

function open(draft: Draft, profileId: string, entries: ReadonlySet<string>): void {
  const player = draft.player(profileId);
  if (!player) return;
  const known = new Set(player.codex ?? []);
  const fresh = [...entries].filter((entry) => !known.has(entry));
  if (fresh.length === 0) return;
  for (const entry of fresh) known.add(entry);

  const done: CodexSet[] = [];
  for (const entry of fresh) {
    for (const set of SETS_OF.get(entry) ?? []) {
      if (done.includes(set)) continue;
      if (set.entries.every((one) => known.has(one))) done.push(set);
    }
  }
  const pels = done.reduce((sum, set) => sum + set.pels, 0);
  const next: Player = {
    ...player,
    codex: [...(player.codex ?? []), ...fresh],
    ...(pels > 0 ? { pels: player.pels + pels } : {}),
  };
  draft.setPlayer(next);
  for (const set of done) draft.count("codex_sets", set.id);

  // A section a quarter found opens its museum wing's project for the world (5.10).
  const sections = new Set(fresh.map((entry) => codex.sectionOf.get(entry)));
  for (const section of sections) {
    if (!section || (draft.counters[`codex25:${section}`] ?? 0) > 0) continue;
    if (codexPercent(next, section) >= 25) draft.count("codex25", section);
  }
  draft.out.push({
    type: "codex",
    profileId,
    entries: fresh,
    sets: done.map((set) => set.id),
    pels,
  });
}

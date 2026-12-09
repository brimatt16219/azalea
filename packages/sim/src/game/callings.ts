import { HOME_ZONE, type CallingDef } from "@azalea/content";
import type { Draft, ZoneDraft } from "./draft";
import { addStack } from "./inventory";
import type { GameLookups } from "./lookups";
import { reaches } from "./skills";
import type { CallingRank, CallingsState, GameReject, Player } from "./state";
import { keepSafe } from "./tick";
import { standPieces } from "./villagers";

/**
 * Callings (docs/28-milestone-v0.7-spec.md, 5.1 and 6.1, D-231). A calling is
 * taken up at any Calling Stone and switched for free; each keeps its own
 * rank. While a calling is active, the XP of its skills (and for the Mason,
 * blocks placed at home) adds as much calling XP, twice as fast while its
 * rank is below the character's highest. Its perks count only while it is
 * active. The first time a calling is chosen it gives its signature tool.
 */

type Outcome = GameReject | undefined;
type Effect = CallingDef["perks"][number]["effects"][number];

const NONE: CallingsState = { active: null, ranks: {} };

/** A character's callings, or none chosen yet. */
export function callingsOf(player: Pick<Player, "callings">): CallingsState {
  return player.callings ?? NONE;
}

/** Calling XP to go from rank `rank` to the next: `round(150 x r ^ 1.4)` (5.1). */
export function xpToRank(rank: number, rules: { xpBase: number; xpPower: number }): number {
  return Math.round(rules.xpBase * rank ** rules.xpPower);
}

/** A calling's rank, 0 for one never chosen. */
export function rankOf(state: CallingsState, calling: string): number {
  return state.ranks[calling]?.rank ?? 0;
}

/** The highest rank of any calling the character has. */
export function highestRank(state: CallingsState): number {
  let most = 0;
  for (const one of Object.values(state.ranks)) most = Math.max(most, one.rank);
  return most;
}

/**
 * What the active calling's perks do now: each perk from its rank. Pure, so
 * the client's movement prediction counts the same perks as the host.
 */
export function perkEffects(
  lookups: Pick<GameLookups, "calling">,
  state: CallingsState | undefined,
): Effect[] {
  if (!state?.active) return [];
  const def = lookups.calling(state.active);
  const rank = rankOf(state, state.active);
  if (!def || rank < 1) return [];
  return def.perks.filter((perk) => rank >= perk.rank).flatMap((perk) => perk.effects);
}

function setCallings(draft: Draft, player: Player, callings: CallingsState): Player {
  const next = { ...player, callings };
  draft.setPlayer(next);
  return next;
}

/** Hands a tool to a character: to the bag, or the lost and found when it is full. */
function giveTool(draft: Draft, player: Player, item: string): Player {
  const stack = draft.stacksOf(item, 1)[0];
  if (!stack) return player;
  const added = addStack(player.inventory, stack, draft.lookups.item);
  if (added.left === 0) {
    const next = { ...player, inventory: added.slots };
    draft.setPlayer(next);
    draft.out.push({ type: "inventory", profileId: player.profileId });
    return next;
  }
  const home = draft.zone(HOME_ZONE);
  if (!home || keepSafe(draft, home, stack) > 0) draft.give(player.profileId, [stack]);
  return draft.player(player.profileId) ?? player;
}

/** Wakes a Calling Stone the first time anyone chooses at it (5.13, "the stones wake"). */
function wakeStone(draft: Draft, zone: ZoneDraft, x: number, y: number, z: number): void {
  const entity = zone.entity(x, y, z);
  if (!entity || entity.state.fixture?.look === "awake") return;
  zone.putEntity({ ...entity, state: { ...entity.state, fixture: { look: "awake" } } });
  draft.tally("stones_woken");
}

/**
 * `calling` at a Calling Stone in reach (6.1): the first time a calling is
 * chosen it gives its tool; every choice sets it active, refused `same` when
 * it already is. Every other calling keeps its rank.
 */
export function chooseCalling(
  draft: Draft,
  player: Player,
  zone: ZoneDraft,
  action: { x: number; y: number; z: number; calling: string },
): Outcome {
  const def = draft.lookups.calling(action.calling);
  if (!def) return "wrong_target";
  const entity = zone.entity(action.x, action.y, action.z);
  const stone = entity ? zone.entityDef(entity) : undefined;
  if (!entity || !stone?.components.some((one) => one.kind === "callingStone")) {
    return "wrong_target";
  }
  if (!reaches(draft, player, entity)) return "too_far";
  const state = callingsOf(player);
  if (state.active === def.id) return "same";
  wakeStone(draft, zone, entity.x, entity.y, entity.z);

  const first = state.ranks[def.id] === undefined;
  const ranks = first ? { ...state.ranks, [def.id]: { rank: 1, xp: 0 } } : state.ranks;
  const next = setCallings(draft, player, { ...state, active: def.id, ranks });
  if (first) {
    giveTool(draft, next, def.tool);
    draft.count("callings_chosen", def.id);
    draft.tally(`callings_tried:${Object.keys(ranks).length}`);
    draft.tally("calling_rank:1");
  }
  draft.out.push({ type: "callings", profileId: player.profileId });
  return undefined;
}

/**
 * Adds calling XP to the active calling (6.1), doubled while its rank is
 * below the character's highest. Ranks stop at the top rank, which gathers
 * nothing more. Each rank reached counts for the Almanac (`calling_rank:<r>`).
 */
export function gainCallingXp(draft: Draft, profileId: string, amount: number): void {
  const player = draft.player(profileId);
  const state = player ? callingsOf(player) : NONE;
  const active = state.active;
  if (!player || !active || amount <= 0) return;
  const rules = draft.balance.callings;
  const before: CallingRank = state.ranks[active] ?? { rank: 1, xp: 0 };
  if (before.rank >= rules.maxRank) return;
  const catchUp = before.rank < highestRank(state) ? rules.catchUp : 1;
  let rank = before.rank;
  let left = before.xp + amount * catchUp;
  while (rank < rules.maxRank && left >= xpToRank(rank, rules)) {
    left -= xpToRank(rank, rules);
    rank += 1;
    draft.tally(`calling_rank:${rank}`);
  }
  if (rank >= rules.maxRank) left = 0;
  const ranks = { ...state.ranks, [active]: { ...before, rank, xp: left } };
  setCallings(draft, player, { ...state, ranks });
  draft.out.push({
    type: "callings",
    profileId,
    ...(rank > before.rank ? { rankUp: { calling: active, rank } } : {}),
  });
}

/**
 * Skill XP earned (6.1): as much calling XP when the active calling grows
 * with that skill. A calling may ask for XP from one source only (the
 * Florist's Farming from flowers).
 */
export function callingXpForSkill(
  draft: Draft,
  profileId: string,
  skill: string,
  amount: number,
  source?: string,
): void {
  const player = draft.player(profileId);
  const active = player ? callingsOf(player).active : null;
  const def = active ? draft.lookups.calling(active) : undefined;
  if (!def) return;
  const earns = def.xp.some(
    (one) => one.skill === skill && (one.source === undefined || one.source === source),
  );
  if (earns) gainCallingXp(draft, profileId, amount);
}

/**
 * A block placed (5.1): the Mason earns 1 calling XP for each 4 blocks
 * placed at home, up to 400 a day. The count starts again each day.
 */
export function masonPlaced(draft: Draft, profileId: string, zone: ZoneDraft): void {
  if (zone.id !== HOME_ZONE) return;
  const player = draft.player(profileId);
  const state = player ? callingsOf(player) : NONE;
  const def = state.active ? draft.lookups.calling(state.active) : undefined;
  if (!player || !def?.placedAtHome) return;
  const rules = draft.balance.callings;
  const day = draft.clock.day;
  const blocks = (state.placed?.day === day ? state.placed.blocks : 0) + 1;
  setCallings(draft, player, { ...state, placed: { day, blocks } });
  if (blocks % rules.masonBlocks === 0 && blocks / rules.masonBlocks <= rules.masonCap) {
    gainCallingXp(draft, profileId, 1);
  }
}

/**
 * Dev tools only (section 8): callings straight to a rank, each with its tool,
 * the first of them active. The Calling Stones stand and wake too.
 */
export function devCallings(
  draft: Draft,
  player: Player,
  callings: readonly string[],
  rank: number,
): Outcome {
  const defs = callings.map((id) => draft.lookups.calling(id));
  if (defs.length === 0 || defs.some((def) => !def)) return "wrong_target";
  const top = Math.max(1, Math.min(draft.balance.callings.maxRank, Math.floor(rank)));
  const state = callingsOf(player);
  const ranks: Record<string, CallingRank> = { ...state.ranks };
  let next = player;
  for (const def of defs) {
    if (!def) continue;
    if (ranks[def.id] === undefined) next = giveTool(draft, next, def.tool);
    ranks[def.id] = { rank: top, xp: 0 };
  }
  setCallings(draft, next, { ...state, active: defs[0]?.id ?? null, ranks });
  // The stones stand (as the third Blooming stands them) and wake.
  for (let index = 1; draft.lookups.bloom(index); index++) {
    const bloom = draft.lookups.bloom(index);
    const stones = (bloom?.stands ?? []).filter((piece) =>
      draft.lookups.tileEntityDef(piece.te)?.components.some((one) => one.kind === "callingStone"),
    );
    if (stones.length > 0) standPieces(draft, stones);
  }
  const home = draft.zone(HOME_ZONE);
  for (const entity of home ? [...home.tileEntities.values()] : []) {
    const def = home?.entityDef(entity);
    if (home && def?.components.some((one) => one.kind === "callingStone")) {
      wakeStone(draft, home, entity.x, entity.y, entity.z);
    }
  }
  draft.out.push({ type: "callings", profileId: player.profileId });
  return undefined;
}

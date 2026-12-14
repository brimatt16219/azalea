import {
  checkTrace,
  constellationDef,
  perkOpen,
  skyTonight,
  starEffects,
  starLevel,
  type StarEffect,
} from "@azalea/content";
import { contestOpen, contestTraced } from "./festivals";
import { isTracePlate, tracePlate } from "./dungeons";
import { takeFromSlot } from "./inventory";
import type { Draft, ZoneDraft } from "./draft";
import { factorOf, isNight, reaches } from "./skills";
import type { Cell, GameReject, Player, StarsState } from "./state";

/**
 * Stargazing, its first part (docs/30-milestone-v0.9-spec.md 5.3 and 6.3,
 * D-325, D-355): tracing a constellation that is up tonight, attuning to a
 * bright one at the attunement altar, star XP and the web of perks. The
 * sky of a night is `skyTonight` in content, worked out from the day.
 */

type Outcome = GameReject | undefined;

const LOOKING_GLASS = "item.looking_glass";
const SHIFTING_STAR = "item.shifting_star";
const STARDUST = "item.stardust";

const empty: StarsState = { traced: [], xp: 0, perks: [] };
const starsOf = (player: Player): StarsState => player.stars ?? empty;

function setStars(draft: Draft, player: Player, stars: StarsState): Player {
  const next = { ...player, stars };
  draft.setPlayer(next);
  draft.out.push({ type: "stars", profileId: player.profileId });
  return next;
}

/** A formed multiblock's controller of a kind at a cell, in reach. */
function formedAt(draft: Draft, player: Player, zone: ZoneDraft, cell: Cell, def: string): Outcome {
  const entity = zone.entity(cell.x, cell.y, cell.z);
  if (!entity || entity.def !== def || !entity.state.formed) return "wrong_target";
  return reaches(draft, player, cell) ? undefined : "too_far";
}

/**
 * Traces a constellation (5.3, test 380). By night only. The Looking Glass,
 * carried, sees bright constellations; the observatory's telescope, aimed at
 * its cell, sees dim ones and, in a star shower, the faint. The first trace
 * of a faint one gives a shifting star.
 */
export function trace(
  draft: Draft,
  player: Player,
  zone: ZoneDraft,
  constellation: string,
  pairs: readonly (readonly [number, number])[],
  at: Cell | undefined,
): Outcome {
  const def = constellationDef(constellation);
  if (!def) return "wrong_target";
  // A trace plate of Starwatch's vault, by day as well: its sky is painted (5.8).
  if (at && isTracePlate(draft, zone, at)) {
    return tracePlate(draft, player, zone, at, constellation, pairs);
  }
  if (!isNight(draft)) return "not_night";
  // Starfall's contest: its list is traced with no glass and whatever is up (v0.9, 5.10).
  const contest = contestOpen(draft, constellation);
  if (contest) {
    if (!checkTrace(constellation, pairs)) return "wrong_trace";
    contestTraced(draft, player.profileId, constellation);
  } else if (at) {
    const refused = formedAt(draft, player, zone, at, "te.brass_telescope");
    if (refused) return refused;
  } else {
    if (!player.inventory.some((stack) => stack?.item === LOOKING_GLASS)) return "missing";
    // The glass sees the bright ones only.
    if (def.class !== "bright") return "not_up";
  }
  if (!contest && !skyTonight(draft.clock.day).up.includes(constellation)) return "not_up";
  if (!checkTrace(constellation, pairs)) return "wrong_trace";
  const stars = starsOf(player);
  // A faint constellation leaves stardust in the glass, once a night (v0.9, D-357).
  if (def.class === "faint") {
    const key = `stardust:${player.profileId}:${constellation}`;
    if ((draft.daily[key] ?? 0) === 0) {
      draft.daily = { ...draft.daily, [key]: 1 };
      draft.give(player.profileId, draft.stacksOf(STARDUST, 1));
    }
  }
  if (stars.traced.includes(constellation)) return undefined;
  const next = setStars(draft, draft.player(player.profileId) ?? player, {
    ...stars,
    traced: [...stars.traced, constellation],
  });
  draft.count("traced", constellation);
  if (def.class === "faint") draft.give(next.profileId, draft.stacksOf(SHIFTING_STAR, 1));
  return undefined;
}

/**
 * Attunes at a formed attunement altar (5.3, test 381), by night, to a
 * bright constellation the character has traced and that is up. A character
 * attuned to another needs a shifting star, which is used up and refunds
 * every point: their perks are taken back, their star XP kept.
 */
export function attune(
  draft: Draft,
  player: Player,
  zone: ZoneDraft,
  cell: Cell,
  constellation: string,
): Outcome {
  const refused = formedAt(draft, player, zone, cell, "te.attunement_altar");
  if (refused) return refused;
  const def = constellationDef(constellation);
  if (def?.class !== "bright") return "wrong_target";
  if (!isNight(draft)) return "not_night";
  const stars = starsOf(player);
  if (!stars.traced.includes(constellation)) return "locked";
  if (!skyTonight(draft.clock.day).up.includes(constellation)) return "not_up";
  if (stars.attuned === constellation) return "already_claimed";
  let shifted = player;
  if (stars.attuned) {
    const slot = player.inventory.findIndex((stack) => stack?.item === SHIFTING_STAR);
    if (slot < 0) return "already_claimed";
    const taken = takeFromSlot(player.inventory, slot, 1);
    if (!taken) return "missing_items";
    shifted = { ...player, inventory: taken.slots };
    draft.out.push({ type: "inventory", profileId: player.profileId });
  }
  setStars(draft, shifted, { ...stars, attuned: constellation, perks: [] });
  draft.count("attuned", constellation);
  return undefined;
}

/** Takes a perk of the web (5.3, test 381): a point free, beside a perk taken, the keystone after six. */
export function takePerk(draft: Draft, player: Player, perk: string): Outcome {
  const stars = starsOf(player);
  if (!stars.attuned) return "locked";
  if (stars.perks.includes(perk)) return "already_claimed";
  if (!perkOpen(stars.attuned, stars.perks, perk)) return "locked";
  if (stars.perks.length >= starLevel(stars.xp)) return "no_points";
  setStars(draft, player, { ...stars, perks: [...stars.perks, perk] });
  draft.count("perks", stars.attuned);
  return undefined;
}

/**
 * Star XP: a tenth of all XP a character earns while attuned (5.3), up to
 * the top level. They are told when a level is reached, not on every point.
 */
export function earnStarXp(draft: Draft, profileId: string, gained: number): void {
  const player = draft.player(profileId);
  const stars = player?.stars;
  if (!player || !stars?.attuned || gained <= 0) return;
  const rules = draft.balance.stars;
  const top = rules.maxLevel * rules.levelXp;
  if (stars.xp >= top) return;
  // The star pendant adds a tenth more (v0.9, 5.9).
  const share = rules.xpShare * Math.max(0, factorOf(draft, player, "starXp"));
  const xp = Math.min(top, stars.xp + gained * share);
  const next = { ...player, stars: { ...stars, xp } };
  draft.setPlayer(next);
  if (starLevel(xp) !== starLevel(stars.xp)) {
    draft.out.push({ type: "stars", profileId });
  }
}

/** What a character's perks give, for `statOf`. */
export function perkStarEffects(player: Player, boost = 0): readonly StarEffect[] {
  const perks = player.stars?.perks;
  if (!perks || perks.length === 0) return [];
  const effects = starEffects(perks);
  if (boost <= 0) return effects;
  return effects.map((one) => ({
    ...one,
    value: one.op === "add" ? one.value * (1 + boost) : 1 + (one.value - 1) * (1 + boost),
  }));
}

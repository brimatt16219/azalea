import type { Minigame, RecipeDef } from "@azalea/content";
import type { Stars } from "../world/tileEntities";
import { deliverCraft } from "./actions";
import { ticks, type Draft } from "./draft";
import { markerAt, maxSlackTicks } from "./fishing";
import { reaches, statOf } from "./skills";
import type { Cell, CraftGame, CraftPattern, GameReject, MinigameNews, Player } from "./state";

/**
 * The craft minigames (docs/24-milestone-v0.3-spec.md, 6.10, D-079). A
 * recipe with a minigame spends its inputs and starts a session on the
 * player. The hammer wants strikes while a marker crosses a zone, the wheel
 * a hold released while the needle is in a band, the loom taps on a beat,
 * counted in pairs. Each gives 0 to 3 good results and the outputs get
 * `max(1, good)` stars, so playing is never worse than skipping. Every input
 * is judged on the tick it arrives, with the slack the host forgives, as a
 * fishing reel is. A session lives on the player and is never saved: leaving,
 * walking away or a timeout skips it, and what was made always arrives.
 */

type Outcome = GameReject | undefined;

/** Inputs that end a session: strikes, holds or taps. */
function roundsOf(draft: Draft, kind: Minigame): number {
  const rules = draft.balance.minigame;
  return kind === "loom" ? rules.loomTaps : rules.strikes;
}

/** How a session's marker, needle or beat moves, drawn from the world's seeded RNG. */
function patternFor(draft: Draft, kind: Minigame, easy: boolean): CraftPattern {
  const rules = draft.balance.minigame;
  const wide = easy ? rules.easyMul : 1;
  if (kind === "loom") {
    return {
      periodTicks: ticks(rules.loomBeatSec),
      zoneFrom: 0,
      zoneTo: 0,
      rounds: rules.loomTaps,
    };
  }
  const base = kind === "hammer" ? rules.hammerZone : rules.wheelBand;
  const width = Math.min(0.9, base * wide);
  // The wheel's band sits in the upper half of the rise, so a hold always takes a moment.
  const low = kind === "wheel" ? 0.4 : 0;
  const zoneFrom = low + draft.rng.next() * Math.max(0, 1 - width - low);
  return {
    periodTicks: ticks(kind === "hammer" ? rules.hammerSec : rules.wheelRiseSec),
    zoneFrom,
    zoneTo: Math.min(1, zoneFrom + width),
    rounds: rules.strikes,
  };
}

/** Where the wheel's needle is, 0 to 1, a number of ticks after the press: it rises and stays at the top. */
export function needleAt(pattern: Pick<CraftPattern, "periodTicks">, sinceTicks: number): number {
  return Math.min(1, Math.max(0, sinceTicks / Math.max(1, pattern.periodTicks)));
}

/** True when a loom beat falls on this tick: every period after the start, never on it. */
export function beatAt(pattern: Pick<CraftPattern, "periodTicks">, sinceTicks: number): boolean {
  const period = Math.max(1, pattern.periodTicks);
  return sinceTicks > 0 && sinceTicks % period === 0;
}

function tell(draft: Draft, profileId: string, news: MinigameNews): void {
  draft.out.push({ type: "minigame", profileId, news });
}

function playing(game: CraftGame): MinigameNews {
  return {
    state: "play",
    session: game.session,
    kind: game.kind,
    startTick: game.startTick,
    pattern: game.pattern,
    done: game.done,
    good: game.good,
    pressTick: game.pressTick,
  };
}

/**
 * Starts a session for a craft whose inputs are already spent. Called by
 * `craft` in place of a timed activity.
 */
export function startCraftGame(
  draft: Draft,
  player: Player,
  recipe: RecipeDef & { minigame: Minigame },
  count: number,
  at: Cell,
): void {
  const game: CraftGame = {
    kind: recipe.minigame,
    session: draft.tick,
    recipe: recipe.id,
    count,
    at,
    startTick: draft.tick,
    pattern: patternFor(draft, recipe.minigame, player.easy),
    done: 0,
    good: 0,
    pressTick: null,
    pairHit: null,
    easy: player.easy,
  };
  draft.setPlayer({ ...player, craftGame: game });
  tell(draft, player.profileId, playing(game));
}

/**
 * Ends a session and hands over what it made: `max(1, good)` stars, or 1
 * when it was skipped (6.10). Nothing is ever lost.
 */
export function endCraftGame(draft: Draft, player: Player, skipped: boolean): void {
  const game = player.craftGame;
  if (!game) return;
  draft.setPlayer({ ...player, craftGame: null });
  const recipe = draft.lookups.recipe(game.recipe);
  const made = skipped ? 1 : Math.max(1, game.good);
  // The Anvil's keystone (v0.9, 5.3): a hammered craft a star more, now and then. Rolled
  // only for a character with it, so no other roll moves.
  const forged = game.kind === "hammer" ? statOf(draft, player, ["forgeStar"]).add : 0;
  const quality = (forged > 0 && made < 3 && draft.rng.chance(forged) ? made + 1 : made) as Stars;
  if (recipe) deliverCraft(draft, player.profileId, recipe, game.count, quality);
  tell(draft, player.profileId, {
    state: "done",
    session: game.session,
    good: skipped ? 0 : game.good,
    quality,
  });
}

/** The slack an input gets: what the host says, never more than the allowance. */
function slackOf(draft: Draft, slackTicks: number): number {
  if (!Number.isFinite(slackTicks)) return 0;
  return Math.min(maxSlackTicks(draft), Math.max(0, Math.floor(slackTicks)));
}

/** True when `holds` is true at any tick from the window plus the slack before now, up to now. */
function inWindow(
  draft: Draft,
  game: CraftGame,
  slack: number,
  from: number,
  holds: (tick: number) => boolean,
): boolean {
  const { windowMs, easyMul } = draft.balance.minigame;
  const window = ticks(((game.easy ? easyMul : 1) * windowMs) / 1000);
  for (let tick = draft.tick - slack - window; tick <= draft.tick; tick++) {
    if (tick >= from && holds(tick)) return true;
  }
  return false;
}

/** What an input does to a session: the session after it, or undefined when it changes nothing. */
function judge(
  draft: Draft,
  game: CraftGame,
  kind: "press" | "release" | "tap",
  slack: number,
): CraftGame | undefined {
  const { pattern, startTick } = game;
  if (game.kind === "wheel") {
    // A press while held changes nothing, nor does a release with nothing held.
    if (kind === "press")
      return game.pressTick === null ? { ...game, pressTick: draft.tick } : undefined;
    const pressTick = game.pressTick;
    if (kind !== "release" || pressTick === null) return undefined;
    const hit = inWindow(draft, game, slack, pressTick, (tick) => {
      const at = needleAt(pattern, tick - pressTick);
      return at >= pattern.zoneFrom && at <= pattern.zoneTo;
    });
    return { ...game, pressTick: null, done: game.done + 1, good: game.good + (hit ? 1 : 0) };
  }
  if (kind !== "tap") return undefined;
  if (game.kind === "hammer") {
    const hit = inWindow(draft, game, slack, startTick, (tick) => {
      const at = markerAt(pattern, tick - startTick);
      return at >= pattern.zoneFrom && at <= pattern.zoneTo;
    });
    return { ...game, done: game.done + 1, good: game.good + (hit ? 1 : 0) };
  }
  const hit = inWindow(draft, game, slack, startTick, (tick) => beatAt(pattern, tick - startTick));
  // Taps count in pairs: a pair is good when both of its taps are.
  if (game.pairHit === null) return { ...game, done: game.done + 1, pairHit: hit };
  return {
    ...game,
    done: game.done + 1,
    pairHit: null,
    good: game.good + (hit && game.pairHit ? 1 : 0),
  };
}

/** `minigameInput`: a strike, a press or release of the wheel, or a tap of the loom. */
export function minigameInput(
  draft: Draft,
  player: Player,
  session: number,
  kind: "press" | "release" | "tap",
  slackTicks: number,
): Outcome {
  const game = player.craftGame;
  if (!game || game.session !== session) return "no_session";
  const next = judge(draft, game, kind, slackOf(draft, slackTicks));
  if (!next) return undefined;
  const current = { ...player, craftGame: next };
  if (next.done >= roundsOf(draft, next.kind)) {
    endCraftGame(draft, current, false);
    return undefined;
  }
  draft.setPlayer(current);
  tell(draft, player.profileId, playing(next));
  return undefined;
}

/** `minigameSkip`: base quality at once (6.10). */
export function minigameSkip(draft: Draft, player: Player, session: number): Outcome {
  const game = player.craftGame;
  if (!game || game.session !== session) return "no_session";
  endCraftGame(draft, player, true);
  return undefined;
}

/** Sessions, once a tick: one left too long, or walked away from, is skipped. */
export function minigameTick(draft: Draft): void {
  const timeout = ticks(draft.balance.minigame.timeoutSec);
  for (const player of draft.sortedPlayers()) {
    const game = player.craftGame;
    if (!game) continue;
    if (draft.tick > game.startTick + timeout || !reaches(draft, player, game.at)) {
      endCraftGame(draft, player, true);
    }
  }
}

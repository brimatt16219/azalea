import type { ZoneTemplateDef } from "@azalea/content";
import type { Balance } from "../context";
import { bodyAt } from "../movement";
import { generateZone } from "../world/zone";
import { applyPlayerAction, closeContainer } from "./actions";
import { Draft, type GameContext } from "./draft";
import { emptySlots } from "./inventory";
import { gameLookups, type GameContent } from "./lookups";
import type { GameAction, GameResult, GameState, Player, ZoneState } from "./state";
import { finishActivity, ruleEvents, runTick } from "./tick";

/** A zone fresh from its template, with its rule events running (3.5, 6.1). */
export function createZoneState(
  template: ZoneTemplateDef,
  values: { content: GameContent; balance: Balance },
  tick = 0,
): ZoneState {
  const zone = generateZone(template, gameLookups(values.content));
  return {
    template: template.id,
    bounds: zone.bounds,
    spawn: zone.spawn,
    grid: zone.grid,
    tileEntities: zone.tileEntities,
    events: ruleEvents(tick, values.balance.rules),
    drops: [],
    nextDropId: 1,
    breaking: new Map(),
  };
}

export function createGameState(zones: Readonly<Record<string, ZoneState>>): GameState {
  return { tick: 0, zones, players: new Map(), pity: {} };
}

/** A brand new character standing at a zone's spawn with empty hands. */
export function createPlayer(
  profileId: string,
  zoneId: string,
  zone: Pick<ZoneState, "spawn">,
  inventory: { hotbarSlots: number; bagSlots: number },
): Player {
  return {
    profileId,
    zoneId,
    body: bodyAt(zone.spawn.x, zone.spawn.y, zone.spawn.h),
    inventory: emptySlots(inventory.hotbarSlots + inventory.bagSlots),
    selected: 0,
    activity: null,
    breaking: null,
    open: null,
  };
}

/**
 * The single entry point for changing a world's game state:
 * `(state, action, ctx) => { state, events }`. Pure: the state passed in is
 * never changed, and a refused action returns it as it was.
 */
export function stepGame(state: GameState, action: GameAction, ctx: GameContext): GameResult {
  if (action.type === "tick") {
    const draft = new Draft(state, ctx, state.tick + 1);
    runTick(draft);
    return { state: draft.finish(), events: draft.out };
  }

  const draft = new Draft(state, ctx, state.tick);
  if (action.type === "join") {
    const { player } = action;
    if (draft.player(player.profileId) || !draft.zone(player.zoneId)) {
      return { state, events: [], reject: "not_allowed" };
    }
    draft.setPlayer(player);
    // A character saved part-way through something picks it up where it was.
    if (player.activity) {
      draft.zone(player.zoneId)?.schedule({
        atTick: Math.max(player.activity.endsAtTick, state.tick + 1),
        key: `activity:${player.profileId}`,
        kind: "activityDone",
        profileId: player.profileId,
      });
    }
    return { state: draft.finish(), events: draft.out };
  }
  if (action.type === "leave") {
    const leaving = draft.player(action.profileId);
    if (!leaving) return { state, events: [], reject: "not_allowed" };
    // A craft under way is handed over now, so nothing is lost by leaving.
    if (leaving.activity?.kind === "craft") finishActivity(draft, leaving.profileId);
    draft.zone(leaving.zoneId)?.cancel(`activity:${leaving.profileId}`);
    const current = draft.player(leaving.profileId) ?? leaving;
    const player = { ...closeContainer(draft, current), activity: null, breaking: null };
    draft.removePlayer(player.profileId);
    draft.out.push({ type: "left", player });
    return { state: draft.finish(), events: draft.out };
  }

  const reject = applyPlayerAction(draft, action);
  if (reject) return { state, events: [], reject };
  return { state: draft.finish(), events: draft.out };
}

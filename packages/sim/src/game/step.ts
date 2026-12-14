import { refreshHeartcraft } from "./heartcraft";
import { settleCodex } from "./codex";
import { settleDistricts } from "./districts";
import { settleGhosts } from "./blueprints";
import { refreshSignals, settleSignals } from "./signals";
import { restock } from "./cards";
import { cartAction } from "./carts";
import { sailMorning } from "./sailing";
import { endCraftGame } from "./minigames";
import { balance, type DungeonDef, type ZoneTemplateDef } from "@azalea/content";
import type { LinkEnd } from "../world/tileEntities";
import { buildDungeonZone } from "./dungeons";
import type { Balance } from "../context";
import { bodyAt } from "../movement";
import { generateZone } from "../world/zone";
import { applyPlayerAction, closeContainer } from "./actions";
import { finishQuests, settleAlmanac } from "./almanac";
import { Draft, type GameContext } from "./draft";
import { recordKitchens } from "./cooking";
import { payUnpaid } from "./economy";
import { checkForming } from "./foundry";
import { emptySlots } from "./inventory";
import { gameLookups, type GameContent } from "./lookups";
import type { CatchUpSummary, GameAction, GameResult, GameState, Player, ZoneState } from "./state";
import { catchUpDraft, dayTicks, setWeather } from "./days";
import { refreshGrowing } from "./growing";
import { refreshHelpers } from "./helpers";
import { refreshMachines } from "./machines";
import { landStranded } from "./sky";
import { finishActivity, ruleEvents, runTick } from "./tick";
import { freezeIfEmpty, thaw } from "./zones";
import { settleMerit } from "./town";
import { releaseCompanion, spawnCreature } from "./combat";
import { settleSpark } from "./spark";
import { settleNectar } from "./nectar";
import { settleTorque } from "./torque";
import { refreshLogistics, settleLogistics } from "./logistics";
import { refreshFluids, settleFluids } from "./fluids";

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

/** What a world has when nothing has happened in it yet. */
export const EMPTY_WORLD = {
  pity: {},
  flags: {},
  counters: {},
  seen: {},
  quests: {},
  progress: {},
  clock: { day: 1, tickOfDay: 0 },
  weather: { today: "weather.clear", current: 0 },
  daily: {},
  blooms: 0,
  assist: false,
  filter: true,
  plots: {},
  sleep: { vote: null, stayUp: false },
  villagers: {},
  sold: {},
  unpaid: {},
  requests: { day: 0, list: [] },
  projects: {},
  orders: [],
  animals: {},
  nextOrder: 1,
  festival: null,
  rating: {
    stars: 0,
    parts: { villagers: 0, happiness: 0, decor: 0, greenery: 0, tidiness: 1, projects: 0 },
  },
  caravan: null,
  sky: { region: "region.home_skies", voyages: 0 },
  islands: {},
  drifting: [],
  pins: [],
} as const satisfies Partial<GameState>;

/**
 * Adds a zone made fresh from its template, frozen until someone walks in
 * (v0.4, 3.2). A zone that already exists is kept as it is: an island is
 * made once and kept in the save.
 */
export function openZone(
  state: GameState,
  template: ZoneTemplateDef,
  values: { content: GameContent; balance: Balance },
  zoneId: string = template.id,
): GameState {
  if (state.zones[zoneId]) return state;
  const zone = { ...createZoneState(template, values, state.tick), pausedAt: state.tick };
  return { ...state, zones: { ...state.zones, [zoneId]: zone } };
}

/**
 * Adds a dungeon's island, built from its map and frozen until someone walks
 * in (6.9). Every world gets the same island. Its gangplank leads to `home`.
 * One that is already there is kept as it is.
 */
export function openDungeon(
  state: GameState,
  dungeon: DungeonDef,
  values: { content: GameContent; balance: Balance },
  home: LinkEnd | null,
): GameState {
  const lookups = gameLookups(values.content);
  const template = lookups.zoneTemplate(dungeon.template);
  if (!template) throw new Error(`dungeon ${dungeon.id} has no zone ${dungeon.template}`);
  if (state.zones[template.id]) return state;
  const zone: ZoneState = {
    ...buildDungeonZone(dungeon, template, lookups, home, state.tick),
    events: ruleEvents(state.tick, values.balance.rules),
  };
  return { ...state, zones: { ...state.zones, [template.id]: zone } };
}

export function createGameState(zones: Readonly<Record<string, ZoneState>>): GameState {
  return { tick: 0, zones, players: new Map(), ...EMPTY_WORLD };
}

/** What a character has before it has done anything. */
export const NEW_CHARACTER = {
  skills: {},
  modifiers: [],
  claimed: [],
  pins: [],
  mapPins: [],
  bed: null,
  hasSlept: false,
  lying: null,
  sitting: null,
  // v0.3 (D-087): full hearts, an empty wallet and journal.
  health: balance.character.hearts * balance.character.hpPerHeart,
  maxHearts: balance.character.hearts,
  pels: 0,
  journal: [],
  cookbook: [],
  backpack: false,
  catches: {},
  casts: { day: 0, count: 0 },
  fishing: null,
  craftGame: null,
  placed: [],
  easy: false,
  bindings: {},
  friendship: {},
  chains: {},
  aim: { dx: 0, dy: 1 },
  combatMode: "auto",
  drawn: false,
  attacking: false,
  weapons: [null, null, null],
  accessories: [null, null],
  armor: [null, null, null],
  statuses: [],
  combat: { ready: {}, fired: {}, safeUntilTick: 0, down: null },
  merit: 0,
  meritEarned: 0,
  milestones: { day: 0, ids: [], base: [], done: [] },
  lifetime: [],
  licenses: [],
  locker: Array<null>(balance.home.lockerSlots).fill(null),
  pet: null,
  petAt: null,
  petOpen: false,
} as const satisfies Partial<Player>;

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
    ...NEW_CHARACTER,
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
    draft.ticked = true;
    runTick(draft);
    return settled(draft);
  }

  const draft = new Draft(state, ctx, state.tick);
  if (action.type === "setWeather") {
    setWeather(draft, action.weather, action.current);
    return settled(draft);
  }
  if (action.type === "setClock") {
    const last = dayTicks(draft) - 1;
    draft.clock = {
      day: Math.max(1, Math.floor(action.day ?? draft.clock.day)),
      tickOfDay: Math.min(last, Math.max(0, Math.floor(action.tickOfDay))),
    };
    draft.almanacDirty = true;
    return settled(draft);
  }
  if (action.type === "devCount") {
    for (const { kind, id, to } of action.counts) {
      draft.count(kind, id, to - (draft.counters[`${kind}:${id}`] ?? 0));
    }
    return settled(draft);
  }
  if (action.type === "setRegion") {
    if (!draft.lookups.region(action.region) || draft.sky.region === action.region) {
      return { state, events: [], reject: "not_allowed" };
    }
    draft.sky = { ...draft.sky, voyage: { to: action.region, arriveDay: draft.clock.day } };
    sailMorning(draft);
    return settled(draft);
  }
  if (action.type === "finishQuests") {
    finishQuests(draft, action.quests, action.flags);
    return settled(draft);
  }
  if (action.type === "refresh") {
    refreshMachines(draft);
    refreshGrowing(draft);
    refreshHelpers(draft);
    refreshLogistics(draft);
    refreshFluids(draft);
    refreshSignals(draft);
    refreshHeartcraft(draft);
    landStranded(draft);
    return settled(draft);
  }
  if (action.type === "spawnCreature") {
    const zone = draft.zone(action.zoneId);
    const made = zone
      ? spawnCreature(draft, zone, action.creature, { x: action.x, y: action.y, h: action.h })
      : undefined;
    if (!made) return { state, events: [], reject: "not_allowed" };
    return settled(draft);
  }
  if (action.type === "join") {
    const { player } = action;
    if (draft.player(player.profileId) || !draft.zone(player.zoneId)) {
      return { state, events: [], reject: "not_allowed" };
    }
    // A frozen zone wakes for whoever comes back into it (D-110).
    thaw(draft, player.zoneId);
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
    // What the crates paid while they were away (6.9).
    payUnpaid(draft, player.profileId);
    // Who is here changes what "someone holds this" finds.
    draft.almanacDirty = true;
    return settled(draft);
  }
  if (action.type === "leave") {
    const leaving = draft.player(action.profileId);
    if (!leaving) return { state, events: [], reject: "not_allowed" };
    // A craft under way is handed over now, so nothing is lost by leaving.
    if (leaving.activity && leaving.activity.kind !== "fill") {
      finishActivity(draft, leaving.profileId);
    }
    // So is a craft minigame, skipped.
    const playing = draft.player(leaving.profileId);
    if (playing?.craftGame) endCraftGame(draft, playing, true);
    draft.zone(leaving.zoneId)?.cancel(`activity:${leaving.profileId}`);
    // A cart rider gets off where the cart stands (5.4).
    const seat = draft.zone(leaving.zoneId);
    if (seat?.carts.some((cart) => cart.riders.includes(leaving.profileId))) {
      cartAction(draft, draft.player(leaving.profileId) ?? leaving, seat, { op: "leave" });
    }
    const current = draft.player(leaving.profileId) ?? leaving;
    // A rider gets off where the contraption was taking them (6.3).
    const { riding, ...afoot } = closeContainer(draft, current);
    const player = {
      ...afoot,
      ...(riding ? { body: { ...afoot.body, ...riding.to } } : {}),
      activity: null,
      breaking: null,
      lying: null,
      sitting: null,
    };
    releaseCompanion(draft, player.profileId);
    draft.removePlayer(player.profileId);
    freezeIfEmpty(draft, player.zoneId);
    draft.out.push({ type: "left", player });
    return settled(draft);
  }

  const before = "profileId" in action ? state.players.get(action.profileId) : undefined;
  const reject = applyPlayerAction(draft, action);
  // A restock card fills a hotbar slot the action emptied (v0.6, call 45).
  if (!reject && before) restock(draft, before, before.profileId);
  if (reject) {
    return { state, events: [], reject, ...(draft.missing ? { missing: draft.missing } : {}) };
  }
  return settled(draft);
}

/**
 * Lets time pass at once (v0.2 spec, 6.3): banked time when a world wakes,
 * with the calendar left alone. Sleep uses the same rule from inside a tick.
 */
export function catchUp(
  state: GameState,
  count: number,
  ctx: GameContext,
  opts: { calendar?: boolean } = {},
): GameResult & { summary: CatchUpSummary } {
  const draft = new Draft(state, ctx, state.tick);
  const summary = catchUpDraft(draft, count, opts.calendar === true);
  return { ...settled(draft), summary };
}

/** Ends a step: quests are checked against what it changed, then the state is made. */
function settled(draft: Draft): GameResult {
  // A kitchen may have grown, and a pattern formed or broken, with what changed (6.2, 6.7).
  recordKitchens(draft);
  // A Torque network beside anything that changed finds its shares again (6.1).
  settleTorque(draft);
  // And a Spark network: a piece, a wire, a stirling's fuel, a machine (v0.6, 6.1).
  settleSpark(draft);
  // And Nectar: a flower or spreader placed or broken, a fuel or a dish put in (v0.7, 6.2).
  settleNectar(draft);
  // Home's districts, when a piece, a block or a home changed (v0.8, 6.5).
  settleDistricts(draft);
  settleLogistics(draft);
  settleFluids(draft);
  settleSignals(draft);
  // A ghost with a cell that changed may now be filled (v0.6, 6.7).
  settleGhosts(draft);
  checkForming(draft);
  // Merit's milestones count what the step changed, and a new day draws them (5.5).
  // First, so a quest about Merit sees what this step earned.
  settleMerit(draft);
  // What each character held or met this step opens their codex (v0.8, 5.10).
  settleCodex(draft);
  settleAlmanac(draft);
  return { state: draft.finish(), events: draft.out };
}

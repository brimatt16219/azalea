import { balance, content } from "@azalea/content";
import type { Balance } from "../context";
import type { GameContext } from "../game/draft";
import { countWhere, makeStacks } from "../game/inventory";
import { gameLookups, type GameContent } from "../game/lookups";
import { freshTool } from "../game/tools";
import type {
  CatchUpSummary,
  Drop,
  GameAction,
  GameEvent,
  GameReject,
  GameState,
  Player,
  ZoneState,
} from "../game/state";
import { catchUp, createGameState, createPlayer, createZoneState, stepGame } from "../game/step";
import { ruleEvents } from "../game/tick";
import { createRng, type Rng } from "../rng";
import { blockAt } from "../world/grid";
import type { ItemStack, TileEntity } from "../world/tileEntities";
import { makeZone, type Box } from "./zones";

export * from "./house";

/** Test helpers: a small world to poke at, made of real v0.1 content. */
export const HOME = "home";
export const defs = gameLookups(content);

type DistributiveOmit<T, K extends PropertyKey> = T extends unknown ? Omit<T, K> : never;
/** A player intent without the "who", which `World.act` fills in. */
export type Intent = DistributiveOmit<
  Exclude<GameAction, { type: "tick" | "join" | "leave" }>,
  "profileId"
>;

/** New stacks of an item, the way the game hands them out (tools at full durability). */
export function stacks(item: string, count = 1): ItemStack[] {
  const def = defs.item(item);
  if (!def) throw new Error(`unknown item ${item}`);
  return makeStacks(def, count, (tool) => freshTool(defs, balance.tools, tool));
}

/** A 7x5 lawn at layer 8, so feet stand at h = 18. */
export const LAWN: Box = { block: "block.grass", from: [0, 0, 8], to: [6, 4, 8] };

export interface WorldOptions {
  seed?: number;
  /** A hand-made generator, for tests that need luck to go one way. */
  rng?: Rng;
  balance?: Balance;
  /** Content of the test's own, for rules that need a quest or recipe that does not ship. */
  content?: GameContent;
  /** Run the repeating rules (grass, tall grass, gifts). Off by default so tests stay quiet. */
  rules?: boolean;
  drops?: Drop[];
  /** The hour of the day the world starts at (6 to 25.99, where 24 is midnight), and its day. */
  hour?: number;
  day?: number;
  weather?: string;
}

/** Ticks since 6:00 at an hour of the day. Hours past midnight count on: 1:00 is 25. */
export function tickOfDayAt(hour: number): number {
  return Math.round((hour - balance.time.dayStartHour) * balance.time.ticksPerHour);
}

/** The calendar day of the first year that a day of a season falls on (spring 1 is day 1). */
export function calendarDay(season: string, day: number): number {
  const index = content.seasons.findIndex((one) => one.id === season);
  if (index < 0) throw new Error(`unknown season ${season}`);
  return index * balance.time.daysPerSeason + day;
}

/** The calendar day of the first year a festival falls on. */
export function festivalDay(id: string): number {
  const festival = content.festivals.find((one) => one.id === id);
  if (!festival) throw new Error(`unknown festival ${id}`);
  return calendarDay(festival.season, festival.day);
}

export class World {
  state: GameState;
  /** Everything reported since the last `clear`. */
  events: GameEvent[] = [];
  readonly ctx: GameContext;

  constructor(state: GameState, options: WorldOptions = {}) {
    this.state = state;
    this.ctx = {
      rng: options.rng ?? createRng(options.seed ?? 1),
      content: options.content ?? content,
      balance: options.balance ?? balance,
    };
  }

  /** A hand-built zone. */
  static of(
    boxes: readonly Box[],
    entities: Parameters<typeof makeZone>[1] = [],
    options: WorldOptions = {},
  ): World {
    const zone: ZoneState = {
      template: "zone.home_start",
      ...makeZone(boxes, entities),
      events: options.rules ? ruleEvents(0, (options.balance ?? balance).rules) : [],
      drops: options.drops ?? [],
      nextDropId: (options.drops?.length ?? 0) + 1,
      breaking: new Map(),
    };
    const state = createGameState({ [HOME]: zone });
    return new World(
      {
        ...state,
        clock: {
          day: options.day ?? state.clock.day,
          tickOfDay: options.hour === undefined ? state.clock.tickOfDay : tickOfDayAt(options.hour),
        },
        weather: { ...state.weather, today: options.weather ?? state.weather.today },
      },
      options,
    );
  }

  /** The real starter island, rules running. */
  static starter(options: WorldOptions = {}): World {
    const template = defs.zoneTemplate("zone.home_start");
    if (!template) throw new Error("no home template");
    const zone = createZoneState(template, { content, balance: options.balance ?? balance });
    return new World(createGameState({ [HOME]: zone }), options);
  }

  step(action: GameAction): GameReject | undefined {
    const result = stepGame(this.state, action, this.ctx);
    this.state = result.state;
    this.events.push(...result.events);
    return result.reject;
  }

  act(profileId: string, intent: Intent): GameReject | undefined {
    return this.step({ ...intent, profileId } as GameAction);
  }

  tick(count = 1): this {
    for (let i = 0; i < count; i++) this.step({ type: "tick" });
    return this;
  }

  /** Lets time pass at once, the way banked time and sleep do. */
  catchUp(count: number, opts: { calendar?: boolean } = {}): CatchUpSummary {
    const result = catchUp(this.state, count, this.ctx, opts);
    this.state = result.state;
    this.events.push(...result.events);
    return result.summary;
  }

  /** Ticks until the check passes and returns how many ticks that took. */
  ticksUntil(check: () => boolean, max = 10_000): number {
    for (let count = 1; count <= max; count++) {
      this.tick();
      if (check()) return count;
    }
    throw new Error(`still not true after ${max} ticks`);
  }

  join(
    profileId: string,
    x: number,
    y: number,
    items: readonly (ItemStack | null)[] = [],
    h = 18,
  ): this {
    const fresh = createPlayer(profileId, HOME, { spawn: { x, y, h } }, balance.inventory);
    // Slot by slot, exactly as listed, so a test can set up split stacks.
    const inventory = fresh.inventory.map((slot, index) => items[index] ?? slot);
    const reject = this.step({ type: "join", player: { ...fresh, inventory } });
    if (reject) throw new Error(`join refused: ${reject}`);
    return this;
  }

  /** Changes a character directly, to set up what would take long to earn. */
  patch(profileId: string, change: Partial<Player>): this {
    const players = new Map(this.state.players);
    players.set(profileId, { ...this.player(profileId), ...change });
    this.state = { ...this.state, players };
    return this;
  }

  player(profileId: string): Player {
    const player = this.state.players.get(profileId);
    if (!player) throw new Error(`no player ${profileId}`);
    return player;
  }

  get zone(): ZoneState {
    const zone = this.state.zones[HOME];
    if (!zone) throw new Error("no home zone");
    return zone;
  }

  block(x: number, y: number, z: number): string | undefined {
    return defs.blockTable.idOf(blockAt(this.zone.grid, x, y, z));
  }

  entity(x: number, y: number, z: number): TileEntity | undefined {
    return this.zone.tileEntities.get(`${x},${y},${z}`);
  }

  /** Changes part of a tile entity's state at home, as a test sets a piece up. */
  setState(x: number, y: number, z: number, change: Partial<TileEntity["state"]>): void {
    const entity = this.entity(x, y, z);
    if (!entity) throw new Error(`nothing at ${x},${y},${z}`);
    const tileEntities = new Map(this.zone.tileEntities);
    tileEntities.set(`${x},${y},${z}`, { ...entity, state: { ...entity.state, ...change } });
    this.state = {
      ...this.state,
      zones: { ...this.state.zones, [HOME]: { ...this.zone, tileEntities } },
    };
  }

  /** How many of an item a player carries. */
  has(profileId: string, item: string): number {
    return countWhere(this.player(profileId).inventory, (id) => id === item);
  }

  /** How many of an item lie on the ground. */
  onGround(item: string): number {
    return this.zone.drops
      .filter((drop) => drop.stack.item === item)
      .reduce((sum, drop) => sum + drop.stack.count, 0);
  }

  /** Walks a player in one direction for a number of 100 ms inputs. */
  walk(profileId: string, dx: -1 | 0 | 1, dy: -1 | 0 | 1, inputs: number): this {
    for (let i = 0; i < inputs; i++) {
      this.act(profileId, { type: "move", input: { dx, dy, leap: false, dtMs: 100 } });
    }
    return this;
  }
}

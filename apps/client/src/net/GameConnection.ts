import type {
  ClientMessage,
  PlayerPresence,
  RejectReason,
  ServerMessage,
  SyncedStop,
} from "@azalea/protocol";

/** Why a world session is over. "lost" is anything unplanned (network, server restart). */
export type ConnectionEnd = RejectReason | "left" | "lost";

/** One character as the host last described it (docs/20-milestone-v0.1-spec.md, 7.3). */
export interface SyncedPlayer {
  sessionId: string;
  profileId: string;
  name: string;
  x: number;
  y: number;
  /** Height of the feet in half layers. */
  h: number;
  /** Index into `FACINGS`. */
  facing: number;
  /** Index into `PLAYER_ACTIONS`. */
  action: number;
  /** Item id in hand, or an empty string. */
  held: string;
  hair: number;
  outfit: number;
  /** Skin tone, eyes and a dye's look (v0.4, call 27). Missing on an old snapshot. */
  skin?: number;
  eyes?: number;
  dye?: string;
  /** Their pet's kind and where it stands, or "" with none or while it waits (v0.4, 5.9). */
  pet?: string;
  petX?: number;
  petY?: number;
  petH?: number;
  /** The familiar beside them, or "" for none (v0.9, 5.5). */
  familiar?: string;
  /** The last movement input the host applied for this player. */
  lastSeq: number;
  /** Up past 4:00 with a bed at home (D-053). */
  woozy: boolean;
  /** Their fishing line and the cell of its bobber, packed (`lineOf` reads it). 0 for none. */
  line: number;
  /** Down in a fight, waiting for a friend (v0.4, 6.8). */
  down?: boolean;
  /** Whole hearts left and the most they can hold (issue #183). Missing on an old snapshot. */
  hearts?: number;
  maxHearts?: number;
  /** The statuses on them, by id (v0.4, 6.8). Missing on an old snapshot. */
  statuses?: readonly string[];
  /** The tick each of `statuses` wears off at, in the same order (issue #182). */
  statusEnds?: readonly number[];
}

/** The calendar and the weather, as everyone sees them. */
export interface Sky {
  /** Counted from 1. */
  day: number;
  /** Game minutes since the day began at 6:00. */
  minute: number;
  /** Today's weather id. */
  weather: string;
  /** The edge the drift comes from: north, east, south, west (0 to 3). */
  current: number;
  /** Today's wind (v0.5, 5.2). Missing on an old snapshot. */
  wind?: string;
  /** A weather vane's days ahead, tomorrow first, as `weather:wind` joined by commas. */
  forecast?: string;
}

export const FIRST_SKY: Sky = { day: 1, minute: 0, weather: "weather.clear", current: 0 };

/** An item floating in the world. */
export interface SyncedDrop {
  id: string;
  item: string;
  count: number;
  x: number;
  y: number;
  h: number;
  blink: boolean;
}

/** A villager who lives here, where they stand and what they are doing (6.11). */
export interface SyncedVillager {
  id: string;
  x: number;
  y: number;
  /** Height of the feet in half layers. */
  h: number;
  /** Index into `FACINGS`. */
  facing: number;
  /** Index into `PLAYER_ACTIONS` (idle, walk or sleep). */
  action: number;
  /** Health out of 255: less only for a companion hurt in a dungeon (v0.4, call 40). */
  health?: number;
}

/** A creature in the dungeon we are in (v0.4, 7.3). */
export interface SyncedCreature {
  /** Its number in the zone, as the host's messages name it. */
  id: string;
  def: string;
  x: number;
  y: number;
  /** Height of the feet in half layers. */
  h: number;
  /** Index into `FACINGS`. */
  facing: number;
  /** Index into `CREATURE_ACTIONS`. */
  action: number;
  /** Health left out of 255. */
  health: number;
  statuses: readonly string[];
  /** The tick each of `statuses` wears off at, in the same order (issue #182). */
  statusEnds?: readonly number[];
  /** Its strands' aspects joined by commas, an unravelled one marked `~` (v0.7, 5.10). */
  strands?: string;
  /** The constellation a shifting boss stands in, and the tick its opening closes at (D-370). */
  sky?: string;
}

/** A barn animal on our island (v0.4, 5.9). */
export interface SyncedAnimal {
  id: string;
  def: string;
  x: number;
  y: number;
  /** Height of the feet in half layers. */
  h: number;
  asleep: boolean;
  /** A product waits on it. */
  ready: boolean;
  /** Its coat, an index into its def's coats; young while it grows; yield, speed and temperament (v0.8, 5.4). */
  coat: number;
  young: boolean;
  genes: string;
}

/** A cart on track in our zone (v0.5, 5.4). */
export interface SyncedCart {
  id: number;
  item: string;
  x: number;
  y: number;
  /** Height in half layers. */
  h: number;
  /** Its track cell, the side it came in by and how far along: a driver's prediction runs from here. */
  cx: number;
  cy: number;
  cz: number;
  from: "n" | "e" | "s" | "w";
  t: number;
  speed: number;
  wind: number;
  behind: number | null;
  riders: string[];
  throttle: number;
  /** A Spark engine's battery (null for any other cart), its schedule, the stop it heads for and why it stands (v0.6, 5.7). */
  charge?: number | null;
  schedule?: SyncedStop[];
  stop?: number;
  why?: string;
}

/** A bug out in our zone (v0.8, 5.11). */
export interface SyncedBug {
  id: string;
  def: string;
  x: number;
  y: number;
  h: number;
}

/** Everything every player sees, as of one patch from the host. */
export interface RoomSnapshot {
  tick: number;
  players: SyncedPlayer[];
  drops: SyncedDrop[];
  villagers: SyncedVillager[];
  creatures: SyncedCreature[];
  /** Barn animals in our zone. Missing where there are none to tell of. */
  animals?: SyncedAnimal[];
  /** Carts in our zone. Missing where there are none to tell of. */
  carts?: SyncedCart[];
  /** Bugs in our zone. Missing where there are none to tell of. */
  bugs?: SyncedBug[];
  sky: Sky;
}

export interface WorldSessionHandlers {
  /** The full players list, every time it changes. */
  onPlayers(players: PlayerPresence[]): void;
  /** The shared state, on every patch (10 a second). */
  onState(snapshot: RoomSnapshot): void;
  /** A message from the host, already checked against the protocol. */
  onMessage(message: ServerMessage): void;
  /** Called once, when the session is over for any reason other than leave(). */
  onEnd(reason: ConnectionEnd): void;
}

export interface WorldSession {
  /** Our own id in the players list. */
  sessionId: string;
  send(message: ClientMessage): void;
  leave(): void;
}

export type JoinOutcome =
  { ok: true; session: WorldSession } | { ok: false; reason: RejectReason | "lost" };

/**
 * A live link to a running world. The online game implements it with Colyseus.
 * Offline worlds will implement it with a local worker running the same host.
 */
export interface GameConnection {
  join(worldId: string, joinToken: string, handlers: WorldSessionHandlers): Promise<JoinOutcome>;
}

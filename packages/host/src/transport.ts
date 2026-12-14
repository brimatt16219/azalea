import type { RejectReason, ServerMessage } from "@azalea/protocol";

/** One character as every player sees it (docs/20-milestone-v0.1-spec.md, 7.3). */
export interface SyncPlayer {
  /** The zone it stands in. Only players in the same zone see it move (v0.4, 3.2). */
  readonly zoneId: string;
  readonly profileId: string;
  readonly name: string;
  readonly isGuest: boolean;
  readonly x: number;
  readonly y: number;
  readonly h: number;
  /** Index into the protocol's `FACINGS`. */
  readonly facing: number;
  /** Index into the protocol's `PLAYER_ACTIONS`. */
  readonly action: number;
  /** The held item id, or an empty string. */
  readonly held: string;
  readonly hair: number;
  readonly outfit: number;
  readonly skin: number;
  readonly eyes: number;
  /** A dye's look, or empty. */
  readonly dye: string;
  /** The pet's kind where it stands, or empty when there is none or it waits (v0.4, 5.9). */
  readonly pet: string;
  readonly petX: number;
  readonly petY: number;
  readonly petH: number;
  readonly familiar: string;
  readonly lastSeq: number;
  readonly woozy: boolean;
  /** Hearts left, for friends to see. */
  readonly hearts: number;
  /** The most hearts they can hold. */
  readonly maxHearts: number;
  /** The fishing line and its bobber's cell, as the protocol's `lineCode` packs them. */
  readonly line: number;
  /** True while down in a fight, waiting for a friend (v0.4, 6.8). */
  readonly down: boolean;
  /** The statuses on the character, as ids joined by commas, so its own client walks as slow. */
  readonly statuses: string;
}

export interface SyncDrop {
  readonly zoneId: string;
  readonly item: string;
  readonly count: number;
  readonly x: number;
  readonly y: number;
  readonly h: number;
  readonly blink: boolean;
  /** Only this profile may take it (a creature's drop, rolled for each player), or empty for anyone. */
  readonly owner: string;
}

/** A creature in a dungeon, as the players in its zone see it (v0.4, 7.3). */
export interface SyncCreature {
  readonly zoneId: string;
  /** Its number in its zone. */
  readonly id: number;
  readonly def: string;
  readonly x: number;
  readonly y: number;
  readonly h: number;
  /** Index into the protocol's `FACINGS`. */
  readonly facing: number;
  /** Index into the protocol's `CREATURE_ACTIONS`. */
  readonly action: number;
  /** Health left out of 255. */
  readonly health: number;
  /** Status ids joined by commas. */
  readonly statuses: string;
  /** Its strands' aspects joined by commas, an unravelled one marked `~` (v0.7, 5.10). */
  readonly strands: string;
  /** A boss that shifts: its set's constellation, `|`, and the one it opened as `id@untilTick`. */
  readonly sky: string;
}

/** A barn animal as every player in its zone sees it (v0.4, 5.9). */
export interface SyncAnimal {
  readonly zoneId: string;
  readonly def: string;
  readonly x: number;
  readonly y: number;
  readonly h: number;
  readonly asleep: boolean;
  readonly ready: boolean;
  /** Its coat (an index into its def's coats), whether it is young, and its stats as "yield,speed,temperament" (v0.8, 5.4). */
  readonly coat: number;
  readonly young: boolean;
  readonly genes: string;
}

/** A bug as every player in its zone sees it (v0.8, 5.11). */
export interface SyncBug {
  readonly zoneId: string;
  readonly def: string;
  readonly x: number;
  readonly y: number;
  readonly h: number;
}

/** A cart as every player in its zone sees it (v0.5, 5.4, D-160). */
export interface SyncCart {
  readonly zoneId: string;
  readonly item: string;
  /** Where it is drawn, feet in half layers. */
  readonly x: number;
  readonly y: number;
  readonly h: number;
  /** Its track cell, the side it came in by and how far along: what a driver's prediction runs from. */
  readonly cx: number;
  readonly cy: number;
  readonly cz: number;
  readonly from: string;
  readonly t: number;
  readonly speed: number;
  readonly wind: number;
  /** The cart coupled behind it, or -1. */
  readonly behind: number;
  /** Profile ids joined by commas, the driver first. */
  readonly riders: string;
  readonly throttle: number;
  /** A Spark engine's battery, or -1; its schedule packed, the stop it heads for and why it stands (v0.6, 5.7). */
  readonly charge: number;
  readonly schedule: string;
  readonly stop: number;
  readonly why: string;
}

/** A villager as every player sees them. */
export interface SyncVillager {
  readonly zoneId: string;
  readonly x: number;
  readonly y: number;
  readonly h: number;
  /** Index into the protocol's `FACINGS`. */
  readonly facing: number;
  /** Index into the protocol's `PLAYER_ACTIONS`. */
  readonly action: number;
  /** Health out of 255: full at home, less for a companion hurt in a dungeon. */
  readonly health: number;
}

/**
 * The state shared with everyone, as a whole. The transport works out what
 * changed. Players, drops and villagers each name their zone: a session sees
 * those of the zone its own player is in, and every player's name for the
 * players list (v0.4, 3.2, chapter 02's interest management).
 */
export interface SyncView {
  readonly tick: number;
  readonly day: number;
  /** Game minutes since 6:00. */
  readonly minute: number;
  readonly weather: string;
  readonly current: number;
  /** Today's wind (v0.5, 5.2). */
  readonly wind: string;
  /** A weather vane's days ahead, tomorrow first, as `weather:wind` joined by commas. Empty without one. */
  readonly forecast: string;
  /** Keyed by session id. A character waiting out a disconnect is keyed `away:<profileId>`. */
  readonly players: ReadonlyMap<string, SyncPlayer>;
  /** Keyed by drop id. */
  readonly drops: ReadonlyMap<string, SyncDrop>;
  readonly blooms: number;
  /** Keyed by villager id. */
  readonly villagers: ReadonlyMap<string, SyncVillager>;
  /** Keyed by `zoneId:id`. */
  readonly creatures: ReadonlyMap<string, SyncCreature>;
  /** Keyed by animal id. */
  readonly animals: ReadonlyMap<string, SyncAnimal>;
  /** Keyed by `zoneId:id` (v0.5, 5.4). */
  readonly carts: ReadonlyMap<string, SyncCart>;
  /** Keyed by `zoneId:id` (v0.8, 5.11). */
  readonly bugs: ReadonlyMap<string, SyncBug>;
}

/**
 * How a WorldHost talks to players. The server implements this with a Colyseus
 * room. Offline worlds implement it with messages to the page from a worker.
 */
export interface Transport {
  /** Send a message to one player. */
  send(sessionId: string, message: ServerMessage): void;
  /** Disconnect a session that the host no longer wants connected. */
  close(sessionId: string, reason: RejectReason): void;
  /** Called about 10 times a second, and at once when someone joins or leaves. */
  sync(view: SyncView): void;
}

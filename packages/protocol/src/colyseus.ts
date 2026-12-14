/**
 * Colyseus Schema classes for synced room state
 * (docs/20-milestone-v0.1-spec.md, 7.3). Patched to every client at 10 Hz.
 *
 * This is a separate entry point (@azalea/protocol/colyseus) so that host and
 * sim never pull in Colyseus. Only the server adapter and the client import it.
 * A Schema class holds at most 63 fields: split wide state into nested Schemas.
 */
import { schema, t, type SchemaType } from "@colyseus/schema";

/** One connected character: who it is, where it stands and what it is doing. */
export const PlayerState = schema(
  {
    profileId: t.string(),
    name: t.string(),
    isGuest: t.boolean(),
    x: t.float32(),
    y: t.float32(),
    /** Height of the feet in half layers. */
    h: t.int8(),
    /** Index into `FACINGS`. */
    facing: t.uint8(),
    /** Index into `PLAYER_ACTIONS`. */
    action: t.uint8(),
    /** The item id in the held hotbar slot, or an empty string for empty hands. */
    held: t.string(),
    hair: t.uint8(),
    outfit: t.uint8(),
    /** Skin tone and eyes by index, and a dye's look or empty (v0.4, call 27). */
    skin: t.uint8(),
    eyes: t.uint8(),
    dye: t.string(),
    /** The character's pet and where it stands, or empty when it has none or it waits (v0.4, 5.9). */
    pet: t.string(),
    petX: t.float32(),
    petY: t.float32(),
    petH: t.int8(),
    /** The familiar beside the character, or empty for none (v0.9, 5.5). */
    familiar: t.string(),
    /** The last movement input the host has applied, so the client can replay the rest. */
    lastSeq: t.uint32(),
    /** True while the character is woozy from a night without sleep. */
    woozy: t.boolean(),
    /** Hearts the character has, for friends to see (v0.3). */
    hearts: t.uint8(),
    /** The most hearts the character can hold, so friends see how full theirs are (issue #183). */
    maxHearts: t.uint8(),
    /** The character's fishing line and the cell its bobber floats over, as `lineCode` packs them (v0.3). */
    line: t.uint32(),
    /** True while the character is down in a fight, waiting for a friend (v0.4, 6.8). */
    down: t.boolean(),
    /**
     * The statuses on the character, each `id@untilTick`, joined by commas
     * (v0.4, 6.8; the tick it ends since issue #182, so a timer can show).
     */
    statuses: t.string(),
  },
  "PlayerState",
);
export type PlayerState = SchemaType<typeof PlayerState>;

/** An item floating in the world. */
export const DropState = schema(
  {
    item: t.string(),
    /** Drops of one item merge, so a pile can pass a stack. */
    count: t.uint16(),
    x: t.float32(),
    y: t.float32(),
    h: t.int8(),
    /** True for its last moments, so it can flicker before it goes. */
    blink: t.boolean(),
    /** Only this profile may take it (a creature's drop, rolled for each player), or empty for anyone. */
    owner: t.string(),
  },
  "DropState",
);
export type DropState = SchemaType<typeof DropState>;

/** A villager who lives here: where they stand and what they are doing. */
export const VillagerState = schema(
  {
    x: t.float32(),
    y: t.float32(),
    h: t.int8(),
    /** Index into `FACINGS`. */
    facing: t.uint8(),
    /** Index into `PLAYER_ACTIONS` (idle, walk or sleep). */
    action: t.uint8(),
    /** Health out of 255: full at home, less for a companion hurt in a dungeon (v0.4, call 40). */
    health: t.uint8(),
  },
  "VillagerState",
);
export type VillagerState = SchemaType<typeof VillagerState>;

/** A barn animal (v0.4, 5.9): what it is, where it stands, asleep or not, and a product to pick up. */
export const AnimalState = schema(
  {
    def: t.string(),
    x: t.float32(),
    y: t.float32(),
    h: t.int8(),
    asleep: t.boolean(),
    /** True while a product waits on it. */
    ready: t.boolean(),
    /** Its coat, an index into its def's coats (v0.8, 5.4). */
    coat: t.int8(),
    young: t.boolean(),
    /** Yield, speed and temperament joined by commas. */
    genes: t.string(),
  },
  "AnimalState",
);
export type AnimalState = SchemaType<typeof AnimalState>;

/** A bug out in a zone (v0.8, 5.11): what it is and where it sits. */
export const BugState = schema(
  {
    def: t.string(),
    x: t.float32(),
    y: t.float32(),
    h: t.int8(),
  },
  "BugState",
);
export type BugState = SchemaType<typeof BugState>;

/** A cart on track (v0.5, 5.4, D-160): what it is, where it is drawn, how fast it runs and who rides. */
export const CartState = schema(
  {
    item: t.string(),
    x: t.float32(),
    y: t.float32(),
    h: t.float32(),
    /** The track cell it is in, the side it came in by and how far along it is. */
    cx: t.int16(),
    cy: t.int16(),
    cz: t.int8(),
    from: t.string(),
    t: t.float32(),
    speed: t.float32(),
    wind: t.float32(),
    /** The id of the cart coupled behind it, or -1. */
    behind: t.int32(),
    /** Who rides, the driver first, as profile ids joined by commas. */
    riders: t.string(),
    throttle: t.int8(),
    /** A Spark engine's battery (-1 for any other cart), its schedule, its stop and why it stands (v0.6, 5.7). */
    charge: t.float32(),
    schedule: t.string(),
    stop: t.int8(),
    why: t.string(),
  },
  "CartState",
);
export type CartState = SchemaType<typeof CartState>;

/** A creature in a dungeon (v0.4, 7.3): what it is, where, what it does and how hurt it is. */
export const CreatureState = schema(
  {
    def: t.string(),
    x: t.float32(),
    y: t.float32(),
    h: t.int8(),
    /** Index into `FACINGS`. */
    facing: t.uint8(),
    /** Index into `CREATURE_ACTIONS`. */
    action: t.uint8(),
    /** Health left out of 255, for its bar. */
    health: t.uint8(),
    /** The statuses on it, each `id@untilTick`, joined by commas. */
    statuses: t.string(),
    /** Its strands' aspects joined by commas, an unravelled one marked `~` (v0.7, 5.10). */
    strands: t.string(),
    /**
     * A boss that shifts (the Fallen Star, v0.9, 5.8): the constellation of its
     * set, then `|` and the one it opened as `id@untilTick` (empty when none).
     */
    sky: t.string(),
  },
  "CreatureState",
);
export type CreatureState = SchemaType<typeof CreatureState>;

/** Someone in the world, wherever they are: the players list (v0.4, 3.2). */
export const MemberState = schema(
  {
    profileId: t.string(),
    name: t.string(),
    isGuest: t.boolean(),
    /** The zone they are in. */
    zoneId: t.string(),
  },
  "MemberState",
);
export type MemberState = SchemaType<typeof MemberState>;

/**
 * What moves in one zone: its players, drops and villagers. A client is sent
 * only the zone its player is in (chapter 02's interest management, v0.4 3.2).
 */
export const ZoneSyncState = schema(
  {
    /** Keyed by session id. */
    players: t.map(PlayerState),
    /** Keyed by drop id. */
    drops: t.map(DropState),
    /** Keyed by villager id. */
    villagers: t.map(VillagerState),
    /** Keyed by the creature's number in its zone. */
    creatures: t.map(CreatureState),
    /** Keyed by animal id (v0.4, 5.9). */
    animals: t.map(AnimalState),
    /** Keyed by cart id (v0.5, 5.4). */
    carts: t.map(CartState),
    /** Keyed by bug id (v0.8, 5.11). */
    bugs: t.map(BugState),
  },
  "ZoneSyncState",
);
export type ZoneSyncState = SchemaType<typeof ZoneSyncState>;

export const WorldRoomState = schema(
  {
    /** Everyone in the world, keyed by session id. */
    roster: t.map(MemberState),
    /** Keyed by zone id. Each client's view holds only its own zone. */
    zones: t.map(ZoneSyncState).view(),
    tick: t.uint32(),
    /** The calendar: the day, counted from 1, and game minutes since 6:00. */
    day: t.uint16(),
    minute: t.uint16(),
    /** Today's weather id, and the edge the drift comes from (0 to 3). */
    weather: t.string(),
    current: t.uint8(),
    /** Today's wind, and a weather vane's days ahead as `weather:wind` joined by commas (v0.5). */
    wind: t.string(),
    forecast: t.string(),
    /** Petals the Azalea has opened. */
    blooms: t.uint8(),
  },
  "WorldRoomState",
);
export type WorldRoomState = SchemaType<typeof WorldRoomState>;

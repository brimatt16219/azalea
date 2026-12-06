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
    /** The last movement input the host has applied, so the client can replay the rest. */
    lastSeq: t.uint32(),
    /** True while the character is woozy from a night without sleep. */
    woozy: t.boolean(),
    /** Hearts the character has, for friends to see (v0.3). Energy is only for its owner. */
    hearts: t.uint8(),
    /** True at 0 energy: they work slower. */
    tired: t.boolean(),
    /** The character's fishing line and the cell its bobber floats over, as `lineCode` packs them (v0.3). */
    line: t.uint32(),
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
  },
  "VillagerState",
);
export type VillagerState = SchemaType<typeof VillagerState>;

export const WorldRoomState = schema(
  {
    /** Keyed by session id. */
    players: t.map(PlayerState),
    /** Keyed by drop id. */
    drops: t.map(DropState),
    tick: t.uint32(),
    /** The calendar: the day, counted from 1, and game minutes since 6:00. */
    day: t.uint16(),
    minute: t.uint16(),
    /** Today's weather id, and the edge the drift comes from (0 to 3). */
    weather: t.string(),
    current: t.uint8(),
    /** Petals the Azalea has opened. */
    blooms: t.uint8(),
    /** Keyed by villager id. */
    villagers: t.map(VillagerState),
  },
  "WorldRoomState",
);
export type WorldRoomState = SchemaType<typeof WorldRoomState>;

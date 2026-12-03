/**
 * Colyseus Schema classes for synced room state.
 *
 * This is a separate entry point (@azalea/protocol/colyseus) so that host and
 * sim never pull in Colyseus. Only the server adapter and the client import it.
 * A Schema class holds at most 63 fields: split wide state into nested Schemas.
 */
import { schema, t, type SchemaType } from "@colyseus/schema";

export const PlayerPresenceState = schema(
  {
    profileId: t.string(),
    name: t.string(),
    isGuest: t.boolean(),
  },
  "PlayerPresenceState",
);
export type PlayerPresenceState = SchemaType<typeof PlayerPresenceState>;

export const WorldRoomState = schema(
  {
    /** Keyed by session id. */
    players: t.map(PlayerPresenceState),
  },
  "WorldRoomState",
);
export type WorldRoomState = SchemaType<typeof WorldRoomState>;

import { z } from "zod";

/** Reasons the host gives when it refuses a join or a message. Each maps to a friendly string. */
export const RejectReasonSchema = z.enum([
  "protocol_mismatch",
  "bad_message",
  "rate_limited",
  "world_full",
  "not_allowed",
  "signed_in_elsewhere",
]);
export type RejectReason = z.infer<typeof RejectReasonSchema>;

const seq = z.number().int().min(0);
const id = z.string().min(1).max(64);

/** Options a client passes when joining a world room. */
export const JoinOptionsSchema = z.strictObject({
  worldId: id,
  protocolVersion: z.number().int().min(1),
});
export type JoinOptions = z.infer<typeof JoinOptionsSchema>;

/** One connected player, as shown in the players list. */
export const PlayerPresenceSchema = z.strictObject({
  sessionId: id,
  profileId: id,
  name: z.string().min(1).max(32),
  isGuest: z.boolean(),
});
export type PlayerPresence = z.infer<typeof PlayerPresenceSchema>;

/** Client to server. Extended per milestone (see docs/02-netcode.md). */
export const clientMessages = {
  ping: z.strictObject({ seq }),
} as const;

/** Server to client. */
export const serverMessages = {
  welcome: z.strictObject({
    protocolVersion: z.number().int().min(1),
    sessionId: id,
    profileId: id,
    worldId: id,
  }),
  pong: z.strictObject({ seq }),
  reject: z.strictObject({ seq: seq.optional(), reason: RejectReasonSchema }),
} as const;

export type ClientMessageType = keyof typeof clientMessages;
export type ServerMessageType = keyof typeof serverMessages;

export type ClientMessage = {
  [K in ClientMessageType]: { type: K; payload: z.infer<(typeof clientMessages)[K]> };
}[ClientMessageType];
export type ServerMessage = {
  [K in ServerMessageType]: { type: K; payload: z.infer<(typeof serverMessages)[K]> };
}[ServerMessageType];

export type ParseResult<T> = { ok: true; message: T } | { ok: false; error: string };

function parseWith<T>(
  registry: Record<string, z.ZodType>,
  type: unknown,
  payload: unknown,
): ParseResult<T> {
  if (typeof type !== "string" || !Object.hasOwn(registry, type)) {
    return { ok: false, error: "unknown message type" };
  }
  const result = registry[type]?.safeParse(payload);
  if (!result?.success) {
    const first = result?.error.issues[0];
    return { ok: false, error: first ? `${first.path.join(".")}: ${first.message}` : "invalid" };
  }
  return { ok: true, message: { type, payload: result.data } as T };
}

/** Validates an incoming client message. Never trust the type or the payload. */
export function parseClientMessage(type: unknown, payload: unknown): ParseResult<ClientMessage> {
  return parseWith<ClientMessage>(clientMessages, type, payload);
}

/** Validates an incoming server message on the client. */
export function parseServerMessage(type: unknown, payload: unknown): ParseResult<ServerMessage> {
  return parseWith<ServerMessage>(serverMessages, type, payload);
}

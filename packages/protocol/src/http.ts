import { z } from "zod";
import { type RejectReason, RejectReasonSchema } from "./messages";

/**
 * Shapes for the server's HTTP endpoints (world list, create, invites, join).
 * The server validates every body with these, the client parses every reply.
 */

/** Why an HTTP request was refused. Each maps to a friendly string on the client. */
export const HttpErrorCodeSchema = z.enum([
  "unauthorized",
  "bad_request",
  "rate_limited",
  "not_found",
  "not_member",
  "invite_invalid",
  "invite_expired",
  "world_full",
  "server_error",
]);
export type HttpErrorCode = z.infer<typeof HttpErrorCodeSchema>;

export const HttpErrorSchema = z.strictObject({ error: HttpErrorCodeSchema });

const uuid = z.uuid();

/** Display names: 2 to 16 characters after trimming (matches the database check). */
export const DisplayNameSchema = z.string().trim().min(2).max(16);
/** World names: 1 to 32 characters after trimming. */
export const WorldNameSchema = z.string().trim().min(1).max(32);
/** Invite codes: capital letters and digits 2 to 9, as the database requires. */
export const InviteCodeSchema = z
  .string()
  .trim()
  .toUpperCase()
  .regex(/^[A-Z2-9]{6,12}$/);

export const MemberRoleSchema = z.enum(["owner", "member", "guest"]);
export type MemberRole = z.infer<typeof MemberRoleSchema>;

export const HealthResponseSchema = z.strictObject({
  ok: z.literal(true),
  protocolVersion: z.number().int().min(1),
});

export const MeResponseSchema = z.strictObject({
  profileId: uuid,
  displayName: z.string(),
  isGuest: z.boolean(),
});
export type MeResponse = z.infer<typeof MeResponseSchema>;

export const SetNameRequestSchema = z.strictObject({ displayName: DisplayNameSchema });

export const WorldSummarySchema = z.strictObject({
  id: uuid,
  name: z.string(),
  role: MemberRoleSchema,
  /** Petals open on the Azalea, 0 to 5. */
  blooms: z.number().int().min(0).max(5),
  /** The world's calendar day, from 1. */
  day: z.number().int().min(1),
});
export type WorldSummary = z.infer<typeof WorldSummarySchema>;

export const WorldListResponseSchema = z.strictObject({ worlds: z.array(WorldSummarySchema) });

export const CreateWorldRequestSchema = z.strictObject({ name: WorldNameSchema });
export const CreateWorldResponseSchema = z.strictObject({ world: WorldSummarySchema });

/**
 * An offline world sent up to become an online one (v0.6, call 46). `world`
 * and `character` are in the shape a load reads, and the server checks them
 * with the same schemas. Every `localProfileId` in them becomes the uploader's.
 */
export const UploadWorldRequestSchema = z.strictObject({
  name: WorldNameSchema,
  localProfileId: uuid,
  world: z.unknown(),
  character: z.unknown(),
});
export type UploadWorldRequest = z.infer<typeof UploadWorldRequestSchema>;

export const CreateInviteResponseSchema = z.strictObject({
  code: z.string(),
  /** ISO timestamp. */
  expiresAt: z.string(),
});

export const RedeemInviteResponseSchema = z.strictObject({ worldId: uuid });

export const JoinTokenResponseSchema = z.strictObject({
  /** Short-lived. Pass it as the room auth token right away. */
  token: z.string(),
  expiresInSec: z.number().int().min(1),
});

/** The room name every world room is registered under. */
export const WORLD_ROOM_NAME = "world";

/**
 * WebSocket close codes for sessions the host ends on purpose, so the client
 * can show the right message. 4000 to 4999 is the range reserved for apps.
 */
const CLOSE_CODE_BASE = 4100;

export function closeCodeForReject(reason: RejectReason): number {
  return CLOSE_CODE_BASE + RejectReasonSchema.options.indexOf(reason);
}

export function rejectForCloseCode(code: number): RejectReason | null {
  return RejectReasonSchema.options[code - CLOSE_CODE_BASE] ?? null;
}

/** The name every new account starts with (see the profile trigger in the database). */
const PLACEHOLDER_NAME = /^Sprout \d{4}$/;

/** True until the player has picked their own name. */
export function isPlaceholderName(name: string): boolean {
  return PLACEHOLDER_NAME.test(name);
}

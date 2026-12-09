import { balance } from "@azalea/content";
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
  /** Too many bug reports from one account in an hour (D-300). */
  "too_many_reports",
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

/** What a bug report is about (issue 241, D-300). */
export const BugCategorySchema = z.enum(["visual", "controls", "quest", "crash", "other"]);
export type BugCategory = z.infer<typeof BugCategorySchema>;

const short = (max: number) => z.string().max(max);
const count = z.number().int().min(0).max(1_000_000);

/**
 * What the client gathers by itself to send with a report. Every field is
 * optional, since the title screen has no world and an offline device may
 * know little. Never an email, a name or chat text.
 */
export const BugContextSchema = z.strictObject({
  /** The build's release (a commit id, or "dev"). */
  clientVersion: short(64).optional(),
  protocolVersion: z.number().int().min(0).max(100_000).optional(),
  /** web, android, ios or desktop. */
  platform: short(16).optional(),
  /** The browser's own description of itself, cut short. */
  userAgent: short(256).optional(),
  screen: z
    .strictObject({ width: count, height: count, ratio: z.number().min(0).max(16) })
    .optional(),
  /** keyboard, touch or gamepad. */
  device: short(16).optional(),
  /** "title" or "world". */
  where: short(16).optional(),
  worldId: short(64).optional(),
  /** True for an offline world on this device (D-209). */
  local: z.boolean().optional(),
  zoneId: short(96).optional(),
  position: z
    .strictObject({ x: z.number().min(-1e6).max(1e6), y: z.number().min(-1e6).max(1e6) })
    .optional(),
  day: count.optional(),
  /** Minutes since midnight on the game clock. */
  minute: z.number().int().min(0).max(1440).optional(),
  /** The last few console errors, newest last. */
  errors: z.array(short(500)).max(balance.bugReports.consoleErrors).optional(),
  sentryEventId: short(64).optional(),
  /** When the player pressed send, as an ISO time. A queued report may arrive much later. */
  writtenAt: short(40).optional(),
});
export type BugContext = z.infer<typeof BugContextSchema>;

/** Base64 of at most the screenshot cap, with the padding base64 adds. */
const SCREENSHOT_BASE64_MAX = Math.ceil(balance.bugReports.screenshotMaxBytes / 3) * 4;

export const BugReportRequestSchema = z.strictObject({
  text: z.string().trim().min(1).max(balance.bugReports.textMax),
  category: BugCategorySchema,
  context: BugContextSchema,
  /** A PNG of the world canvas, base64 without a data URL prefix. */
  screenshot: z
    .string()
    .max(SCREENSHOT_BASE64_MAX)
    .regex(/^[A-Za-z0-9+/]+={0,2}$/)
    .optional(),
});
export type BugReportRequest = z.infer<typeof BugReportRequestSchema>;

export const BugReportResponseSchema = z.strictObject({ id: uuid });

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

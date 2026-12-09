import { balance } from "@azalea/content";
import type { BugContext } from "@azalea/protocol";

/** Everything the client can know about where a report was written. Most of it may be missing. */
export interface ContextSources {
  release: string;
  protocolVersion: number;
  platform: string;
  userAgent?: string | undefined;
  screen: { width: number; height: number; ratio: number };
  device?: string | undefined;
  /** In a world, or on the title screen. */
  world?:
    | {
        id: string;
        local: boolean;
        zoneId?: string | null | undefined;
        position?: { x: number; y: number } | null | undefined;
        day?: number | undefined;
        minute?: number | undefined;
      }
    | undefined;
  errors: readonly string[];
  sentryEventId?: string | undefined;
  now: Date;
}

const cut = (text: string, max: number) => (text.length > max ? text.slice(0, max) : text);
const whole = (n: number) => Math.max(0, Math.round(n));
const tidy = (n: number) => Math.round(n * 100) / 100;

/**
 * The context a bug report carries (issue 241, D-300), cut to what the
 * server takes. Never a name, an email or chat: only the build, the device
 * and where in the game the player was.
 */
export function collectContext(from: ContextSources): BugContext {
  const world = from.world;
  const context: BugContext = {
    clientVersion: cut(from.release, 64),
    protocolVersion: from.protocolVersion,
    platform: cut(from.platform, 16),
    screen: {
      width: whole(from.screen.width),
      height: whole(from.screen.height),
      ratio: Math.min(16, tidy(from.screen.ratio)),
    },
    where: world ? "world" : "title",
    errors: from.errors.slice(-balance.bugReports.consoleErrors).map((line) => cut(line, 500)),
    writtenAt: from.now.toISOString(),
  };
  if (from.userAgent) context.userAgent = cut(from.userAgent, 256);
  if (from.device) context.device = cut(from.device, 16);
  if (from.sentryEventId) context.sentryEventId = cut(from.sentryEventId, 64);
  if (world) {
    context.worldId = cut(world.id, 64);
    context.local = world.local;
    if (world.zoneId) context.zoneId = cut(world.zoneId, 96);
    if (world.position) {
      context.position = { x: tidy(world.position.x), y: tidy(world.position.y) };
    }
    if (world.day !== undefined) context.day = whole(world.day);
    if (world.minute !== undefined) context.minute = Math.min(1440, whole(world.minute));
  }
  return context;
}

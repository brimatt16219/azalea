import type { ModifierDef } from "@azalea/content";
import type { ClientMessage } from "@azalea/protocol";
import {
  bodyAt,
  settleBody,
  stepMovement,
  type Body,
  type MoveConfig,
  type MoveInput,
  type ZoneView,
} from "@azalea/sim";

/**
 * What the modifiers a character holds make of its walking speed (1 is
 * plain), worked out the way the host does it.
 */
export function moveSpeedOf(
  held: readonly { readonly id: string }[],
  modifier: (id: string) => ModifierDef | undefined,
): number {
  let add = 0;
  let mul = 1;
  for (const one of held) {
    for (const effect of modifier(one.id)?.effects ?? []) {
      if (effect.stat !== "moveSpeed") continue;
      if (effect.op === "add") add += effect.value;
      else mul *= effect.value;
    }
  }
  return Math.max(0, (1 + add) * mul);
}

/** The client steps its own body at this pace and sends the same input (7.5). */
export const INPUT_STEP_MS = 50;

/** Positions travel as 32 bit floats, so "the same place" needs a little slack. */
const SAME_PLACE = 1e-3;

export interface HeldInput {
  dx: -1 | 0 | 1;
  dy: -1 | 0 | 1;
  leap: boolean;
  /** A dodge roll asked for this step (v0.4, 6.8), the way of `dx` and `dy`. */
  dodge?: boolean;
}

/** Where the host says we are, from one patch of the shared state. */
export interface HostPosition {
  x: number;
  y: number;
  h: number;
  lastSeq: number;
  falling: boolean;
}

interface Pending {
  seq: number;
  input: MoveInput;
  /** How fast the character walked for this input (1 is plain, less when woozy). */
  speed: number;
  /** Where this input left our own body. */
  after: Body;
}

/**
 * The local player's body, moved at once by the same rules the host uses, and
 * corrected when the host disagrees (docs/20-milestone-v0.1-spec.md, 7.5).
 * The host stays in charge: this only hides the wait for its answer.
 */
export interface Prediction {
  /** The body after the latest step. */
  readonly body: Body;
  /** The body one step earlier, for drawing between steps. */
  readonly previous: Body;
  readonly pendingCount: number;
  /**
   * One fixed step. Returns the input to send, or null when there is nothing
   * to do. `speed` is what the character's modifiers make of its walking
   * speed, the same number the host uses (v0.2 spec, 6.2).
   */
  step(
    held: HeldInput,
    view: ZoneView,
    speed?: number,
  ): Extract<ClientMessage, { type: "input" }> | null;
  /** Takes in a patch from the host. Returns true when our body had to be corrected. */
  reconcile(host: HostPosition, view: ZoneView): boolean;
  /** The world changed around us: drop to whatever is under our feet now, as the host does. */
  settle(view: ZoneView): void;
}

/** A roll under way and its cooldown, kept when the host moves us: it sends only where we are. */
function rollOf(body: Body): Pick<Body, "dodge" | "dodgeCooldownMs"> {
  return {
    ...(body.dodge ? { dodge: body.dodge } : {}),
    ...(body.dodgeCooldownMs !== undefined ? { dodgeCooldownMs: body.dodgeCooldownMs } : {}),
  };
}

export function createPrediction(start: HostPosition, config: MoveConfig): Prediction {
  let body = bodyAt(start.x, start.y, start.h);
  if (start.falling) body = { ...body, fallMs: config.respawnSec * 1000 };
  let previous = body;
  let pending: Pending[] = [];
  // Carry on from what the host already has, so the count never runs backwards
  // when a character is picked up again after a reload.
  let nextSeq = start.lastSeq + 1;

  const at = (speed: number): MoveConfig =>
    speed === 1 ? config : { ...config, moveSpeed: config.moveSpeed * speed };

  const samePlace = (a: Pick<Body, "x" | "y" | "h">, b: HostPosition) =>
    Math.abs(a.x - b.x) < SAME_PLACE && Math.abs(a.y - b.y) < SAME_PLACE && a.h === b.h;

  return {
    get body() {
      return body;
    },
    get previous() {
      return previous;
    },
    get pendingCount() {
      return pending.length;
    },

    step(held, view, speed = 1) {
      previous = body;
      // Pauses and falls are counted down by our own inputs, so keep sending
      // (with no direction) until both are over.
      // So are a roll and its cooldown, so the next roll is ready on both sides.
      const busy =
        body.pauseMs > 0 ||
        body.fallMs > 0 ||
        (body.dodge?.ms ?? 0) > 0 ||
        (body.dodgeCooldownMs ?? 0) > 0;
      if (held.dx === 0 && held.dy === 0 && !busy) return null;

      const { dodge, ...walk } = held;
      const input: MoveInput = { ...walk, ...(dodge ? { dodge: true } : {}), dtMs: INPUT_STEP_MS };
      body = stepMovement(body, input, view, at(speed));
      const seq = nextSeq++;
      pending.push({ seq, input, speed, after: body });
      return {
        type: "input",
        payload: { seq, ...walk, ...(dodge ? { dodge: true } : {}), dtMs: INPUT_STEP_MS },
      };
    },

    reconcile(host, view) {
      const acked = pending.findLast((entry) => entry.seq <= host.lastSeq);
      pending = pending.filter((entry) => entry.seq > host.lastSeq);

      if (!acked) {
        // Nothing new was answered. With inputs still on their way the host is
        // simply behind us. With none, the host has the last word.
        if (pending.length > 0 || samePlace(body, host)) return false;
        body = {
          ...bodyAt(host.x, host.y, host.h),
          pauseMs: body.pauseMs,
          fallMs: host.falling ? Math.max(body.fallMs, 1) : 0,
          ...rollOf(body),
        };
        previous = body;
        return true;
      }
      if (samePlace(acked.after, host)) return false;

      // The host landed somewhere else. Start from its answer and replay what
      // it has not seen yet.
      body = {
        ...bodyAt(host.x, host.y, host.h),
        pauseMs: acked.after.pauseMs,
        fallMs: host.falling ? Math.max(acked.after.fallMs, 1) : 0,
        ...rollOf(acked.after),
      };
      for (const entry of pending) {
        body = stepMovement(body, entry.input, view, at(entry.speed));
        entry.after = body;
      }
      previous = body;
      return true;
    },

    settle(view) {
      body = settleBody(body, view, config);
    },
  };
}

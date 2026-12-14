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

type Effect = ModifierDef["effects"][number];

/** What changes how a character moves: walking speed and the roll's cooldown (1 is plain). */
export interface Pace {
  readonly speed: number;
  readonly cooldown: number;
  /** Tiles a glide reaches over a gap (the Gust Cloak, D-195), 0 for none. */
  readonly glide?: number;
  /** Tiles a glide reaches for each layer it drops (the glider held, D-197). */
  readonly glideDrop?: number;
  /** Half layers more a body steps up (cloud boots, D-197). */
  readonly stepUp?: number;
  /** The frost hare familiar: ice does not slide us (v0.9, 5.5). */
  readonly iceGrip?: boolean;
}

/** One stat as a factor of plain, the way the host's `factorOf` works it out. */
function factor(effects: readonly Effect[], stat: string): number {
  let add = 0;
  let mul = 1;
  for (const effect of effects) {
    if (effect.stat !== stat) continue;
    if (effect.op === "add") add += effect.value;
    else mul *= effect.value;
  }
  return Math.max(0, (1 + add) * mul);
}

/**
 * How fast a character walks and how soon it rolls again, from what it holds
 * (modifiers), wears (accessories) and has on it (statuses), the way the host
 * works it out, so a slow or a feather sash never makes the body snap back.
 */
export function paceOf(effects: readonly Effect[]): Pace {
  const added = (stat: string) =>
    effects.reduce(
      (sum, effect) => (effect.stat === stat && effect.op === "add" ? sum + effect.value : sum),
      0,
    );
  // A Wayfarer's glide reaches a tile further, only with a glide to lengthen (v0.7, 5.1).
  const cloak = added("glide");
  const glide = cloak > 0 ? cloak + added("glideReach") : 0;
  const glideDrop = added("glideDrop");
  const stepUp = added("stepUp");
  const iceGrip = added("iceGrip") > 0;
  return {
    speed: factor(effects, "moveSpeed"),
    cooldown: factor(effects, "dodgeCooldown"),
    ...(glide > 0 ? { glide } : {}),
    ...(glideDrop > 0 ? { glideDrop } : {}),
    ...(stepUp > 0 ? { stepUp } : {}),
    ...(iceGrip ? { iceGrip } : {}),
  };
}

export const PLAIN_PACE: Pace = { speed: 1, cooldown: 1 };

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
  /** Manual combat (D-151): attack held this step, toward `aim`. */
  attack?: boolean;
  aim?: { dx: number; dy: number };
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
  /** How the character moved for this input (1 is plain, slower when woozy). */
  pace: Pace;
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
   * to do. `pace` is what the character's modifiers, accessories and
   * statuses make of its walking and its roll, as the host has it (v0.2 spec, 6.2).
   */
  step(
    held: HeldInput,
    view: ZoneView,
    pace?: Pace,
  ): Extract<ClientMessage, { type: "input" }> | null;
  /** Takes in a patch from the host. Returns true when our body had to be corrected. */
  reconcile(host: HostPosition, view: ZoneView): boolean;
  /** The world changed around us: drop to whatever is under our feet now, as the host does. */
  settle(view: ZoneView): void;
  /** Something carries us (a cart, v0.5 5.4): the body is put where it is, with nothing sent. */
  place(x: number, y: number, h: number): void;
}

/** A roll under way and its cooldown, kept when the host moves us: it sends only where we are. */
/** True while the body stands on a belt that moves. */
function onBelt(body: Body, view: ZoneView): boolean {
  if (body.h % 2 !== 0) return false;
  return view.belt(Math.floor(body.x), Math.floor(body.y), body.h / 2) !== undefined;
}

function rollOf(body: Body): Pick<Body, "dodge" | "dodgeCooldownMs" | "slide" | "glide"> {
  return {
    ...(body.slide ? { slide: body.slide } : {}),
    ...(body.glide ? { glide: body.glide } : {}),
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
  // An attack let go is sent once more, so the host stops swinging too.
  let wasAttacking = false;

  const at = ({
    speed,
    cooldown,
    glide = 0,
    glideDrop = 0,
    stepUp = 0,
    iceGrip = false,
  }: Pace): MoveConfig =>
    speed === 1 && cooldown === 1 && glide === 0 && glideDrop === 0 && stepUp === 0 && !iceGrip
      ? config
      : {
          ...config,
          moveSpeed: config.moveSpeed * speed,
          dodge: { ...config.dodge, cooldownSec: config.dodge.cooldownSec * cooldown },
          glideTiles: config.glideTiles + glide,
          glideDrop: config.glideDrop + glideDrop,
          maxStepUpHalf: config.maxStepUpHalf + stepUp,
          ...(iceGrip ? { iceGrip } : {}),
        };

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

    step(held, view, pace = PLAIN_PACE) {
      previous = body;
      // Pauses and falls are counted down by our own inputs, so keep sending
      // (with no direction) until both are over.
      // So are a roll and its cooldown, so the next roll is ready on both sides.
      // A moving belt underfoot carries the body only through inputs too (v0.5, 6.2),
      // and a slide on ice goes on through inputs with no direction (D-187).
      const busy =
        body.slide !== undefined ||
        body.glide !== undefined ||
        body.pauseMs > 0 ||
        body.fallMs > 0 ||
        (body.dodge?.ms ?? 0) > 0 ||
        (body.dodgeCooldownMs ?? 0) > 0 ||
        onBelt(body, view);
      const attacking = held.attack === true;
      const fighting = attacking || wasAttacking;
      wasAttacking = attacking;
      if (held.dx === 0 && held.dy === 0 && !busy && !fighting) return null;

      const { dodge, attack, aim, ...walk } = held;
      const swing = attack === true ? { attack: true, ...(aim ? { aim } : {}) } : {};
      const input: MoveInput = {
        ...walk,
        ...(dodge ? { dodge: true } : {}),
        ...swing,
        dtMs: INPUT_STEP_MS,
      };
      body = stepMovement(body, input, view, at(pace));
      const seq = nextSeq++;
      pending.push({ seq, input, pace, after: body });
      return {
        type: "input",
        payload: { seq, ...walk, ...(dodge ? { dodge: true } : {}), ...swing, dtMs: INPUT_STEP_MS },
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
        body = stepMovement(body, entry.input, view, at(entry.pace));
        entry.after = body;
      }
      previous = body;
      return true;
    },

    settle(view) {
      body = settleBody(body, view, config);
    },

    place(x, y, h) {
      previous = body;
      body = { ...body, x, y, h: Math.round(h), fallMs: 0 };
      pending = [];
    },
  };
}

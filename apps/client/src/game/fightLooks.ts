import { layoutOf, type AttackPattern } from "@azalea/content";
import { CREATURE_ACTIONS, type DungeonView } from "@azalea/protocol";
import { lookups } from "../net/WorldMirror";

/**
 * How a fight looks (docs/25-milestone-v0.4-spec.md, 11.1, D-116). Creature
 * sprites are one frame each, so motion is drawn by the engine: a hop while
 * they walk, a squash while they wind up, a wobble while dizzy, and a slow
 * breath at rest. Pure, so it is tested without a scene.
 */

/** How a creature's sprite is moved this frame, in world pixels and radians. */
export interface CreaturePose {
  /** Up the screen, never down: a hop lifts off the ground. */
  readonly lift: number;
  readonly scaleX: number;
  readonly scaleY: number;
  readonly angle: number;
}

const HOP_MS = 320;
const HOP_PX = 2;
const WINDUP_MS = 140;
const WOBBLE_MS = 600;
const BREATH_MS = 1800;

/** `seed` keeps a group of the same creature from moving in step. */
export function creaturePose(action: number, timeMs: number, seed: number): CreaturePose {
  const t = timeMs + seed * 97;
  switch (CREATURE_ACTIONS[action]) {
    case "walk": {
      const phase = (t % HOP_MS) / HOP_MS;
      return {
        lift: Math.round(HOP_PX * Math.sin(Math.PI * phase)),
        scaleX: 1,
        scaleY: 1,
        angle: 0,
      };
    }
    case "windup": {
      // A crouch that pulses quicker than anything else on screen: it is a warning.
      const squash = Math.sin((2 * Math.PI * t) / WINDUP_MS) > 0 ? 0.85 : 1;
      return { lift: 0, scaleX: 2 - squash, scaleY: squash, angle: 0 };
    }
    case "dizzy":
      return {
        lift: 0,
        scaleX: 1,
        scaleY: 1,
        angle: 0.2 * Math.sin((2 * Math.PI * t) / WOBBLE_MS),
      };
    default: {
      const breath = Math.sin((2 * Math.PI * t) / BREATH_MS) > 0.6 ? 0.94 : 1;
      return { lift: 0, scaleX: 1, scaleY: breath, angle: 0 };
    }
  }
}

/** A number that floats up from a hit and fades, or null once it is gone. */
export function numberRise(ageMs: number): { rise: number; alpha: number } | null {
  const LIFE_MS = 800;
  if (ageMs < 0 || ageMs >= LIFE_MS) return null;
  const share = ageMs / LIFE_MS;
  return {
    rise: Math.round(14 * Math.sqrt(share)),
    alpha: share < 0.6 ? 1 : 1 - (share - 0.6) / 0.4,
  };
}

/** What a hit says: the health it took, or gave with a plus (a shield's block is a plain 0). */
export function hitText(amount: number, heal: boolean): string {
  return heal ? `+${amount}` : `${amount}`;
}

/** Which palette color a hit's number is drawn in. */
export function hitColor(heal: boolean, crit: boolean, onPlayer: boolean): string {
  if (heal) return "grass_4";
  if (onPlayer) return "warm_3";
  return crit ? "glow_1" : "glow_2";
}

/**
 * How far along a wind-up is, from 0 when the warning appears to 1 when the
 * attack lands. The ring fills in as it comes, so its edge reads "when".
 */
export function telegraphShare(nowMs: number, fromMs: number, landsAtMs: number): number {
  if (landsAtMs <= fromMs) return 1;
  return Math.min(1, Math.max(0, (nowMs - fromMs) / (landsAtMs - fromMs)));
}

/** The width of a health bar's fill, in whole pixels of a bar `width` wide. Never 0 while alive. */
export function barFill(health: number, width: number): number {
  if (health <= 0) return 0;
  return Math.max(1, Math.round((width * Math.min(255, health)) / 255));
}

/** Where a soothed boss stands, calm, for a visit (D-107). */
export interface CalmSpot {
  readonly def: string;
  readonly x: number;
  readonly y: number;
}

/** The bosses soothed in the dungeon we are in, each at its spawn in its room. */
export function calmSpots(view: DungeonView | null): CalmSpot[] {
  const def = view ? lookups.dungeon(view.dungeon) : undefined;
  if (!view || !def) return [];
  const spots: CalmSpot[] = [];
  for (const placed of layoutOf(def, lookups.room)) {
    for (const spawn of placed.def.spawns ?? []) {
      if (!view.soothed.includes(spawn.creature)) continue;
      spots.push({
        def: spawn.creature,
        x: placed.x + spawn.at[0] + 0.5,
        y: placed.y + spawn.at[1] + 0.5,
      });
    }
  }
  return spots;
}

/**
 * How a weapon's attack shows when it fires: a swing in front of the
 * fighter, a shot that flies to where it aimed, or a burst on the ground.
 * Patterns that keep their own timers (orbit, summon, shield) and a heal
 * show nothing here: their numbers already say what they did.
 */
export type SwingKind = "slash" | "shot" | "burst" | null;

export function swingKind(pattern: AttackPattern): SwingKind {
  switch (pattern) {
    case "slash":
    case "thrust":
    case "gust":
      return "slash";
    case "shot":
    case "volley":
    case "line":
    case "lob":
    case "boomerang":
    case "bounce":
    case "chain":
      return "shot";
    case "aura":
    case "zone":
    case "strike":
    case "trail":
      return "burst";
    default:
      return null;
  }
}

/**
 * The slash sprite and its turn for a swing toward (dx, dy), screen y down.
 * Only quarter turns are used, which keep every pixel: one drawing faces
 * east and one south-east, and the eight ways are those turned.
 */
export function slashLook(dx: number, dy: number): { sprite: string; turns: number } {
  if (dx === 0 && dy === 0) return { sprite: "fx.slash", turns: 0 };
  const octant = (Math.round(Math.atan2(dy, dx) / (Math.PI / 4)) + 8) % 8;
  return octant % 2 === 0
    ? { sprite: "fx.slash", turns: octant / 2 }
    : { sprite: "fx.slash_diag", turns: (octant - 1) / 2 };
}

/** How long a shot takes to fly a distance in tiles: quick, never instant. */
export function shotFlightMs(tiles: number): number {
  return Math.max(60, (1000 * tiles) / SHOT_TILES_PER_SEC);
}
const SHOT_TILES_PER_SEC = 16;

/**
 * Where the dust of a roll puffs, as ages from its start in ms: one as it
 * starts and a few behind it while it lasts.
 */
export function rollPuffs(rollMs: number): number[] {
  const out: number[] = [0];
  for (let at = ROLL_PUFF_MS; at < rollMs; at += ROLL_PUFF_MS) out.push(at);
  return out;
}
const ROLL_PUFF_MS = 70;

/** The whole-number scale of a ground burst for a radius in tiles (its sprite is two tiles across). */
export function burstScale(radiusTiles: number): number {
  return Math.max(1, Math.round(radiusTiles));
}

/**
 * How far a creature has lunged toward where its attack lands, in pixels,
 * `ageMs` after it landed: out and back in a moment, 0 once it is over.
 */
export function lungeReach(ageMs: number): number {
  if (ageMs < 0 || ageMs >= LUNGE_MS) return 0;
  return Math.round(LUNGE_PX * Math.sin((Math.PI * ageMs) / LUNGE_MS));
}
const LUNGE_MS = 180;
const LUNGE_PX = 5;

/** How long a weapon shows in its holder's hand when it attacks (issue #170). */
export const WEAPON_SHOW_MS = 240;

/**
 * Where a weapon is drawn while it attacks (issue #170), from its holder's
 * middle in world pixels, toward (dx, dy) (screen y down, any length). It is
 * moved, never turned, so its pixels stay clean: a sword sweeps an arc, a
 * dagger jabs, a bow is raised and drawn back, a staff lifts as it casts.
 * `still` (less motion asked for) holds it in front. Null once it is put away.
 */
export function weaponPose(
  cls: "sword" | "dagger" | "bow" | "staff",
  dx: number,
  dy: number,
  ageMs: number,
  still = false,
): { x: number; y: number; flip: boolean } | null {
  if (ageMs < 0 || ageMs >= WEAPON_SHOW_MS) return null;
  const length = Math.hypot(dx, dy) || 1;
  const ux = dx / length;
  const uy = dy / length;
  const flip = ux < 0;
  const at = (reach: number, lift = 0) => ({
    x: Math.round(ux * reach),
    y: Math.round(uy * reach - lift),
    flip,
  });
  if (still) return at(8);
  const t = ageMs / WEAPON_SHOW_MS;
  switch (cls) {
    case "sword": {
      const angle = Math.atan2(uy, ux) + (t - 0.5) * 2;
      return { x: Math.round(Math.cos(angle) * 10), y: Math.round(Math.sin(angle) * 10), flip };
    }
    case "dagger":
      return at(5 + 7 * Math.sin(Math.PI * t));
    case "bow":
      return at(t < 0.6 ? 8 : 6);
    case "staff":
      return at(6, Math.round(5 * Math.sin(Math.PI * t)));
  }
}

/** The patterns that stay a while after they are cast, and so are drawn for as long (issue #181). */
export type LastingLook = "summon" | "orbit" | "shield";

export function lastingLook(pattern: AttackPattern): LastingLook | null {
  return pattern === "summon" || pattern === "orbit" || pattern === "shield" ? pattern : null;
}

/**
 * Where the leaves of an orbit are, from their holder's middle in world
 * pixels: `count` of them evenly round a ring of `radiusPx`, turning once a
 * second and a bit (standing still for less motion).
 */
export function orbitSpots(
  count: number,
  radiusPx: number,
  ageMs: number,
  still = false,
): { x: number; y: number }[] {
  const turn = still ? 0 : (ageMs / 1000) * Math.PI * 1.6;
  return Array.from({ length: Math.max(1, count) }, (_, i) => {
    const angle = turn + (i / Math.max(1, count)) * Math.PI * 2;
    // `|| 0` keeps a -0 out, which reads the same but compares apart.
    return {
      x: Math.round(Math.cos(angle) * radiusPx) || 0,
      y: Math.round(Math.sin(angle) * radiusPx) || 0,
    };
  });
}

/** A summoned flower squashes a little each time it fires (every `everyMs`). */
/**
 * A summon's firing look (issue #242): it opens up as it shoots, then sinks
 * back before it settles. Still for anyone who asked for less motion.
 */
export function turretRecoil(sinceShotMs: number, still = false): number {
  if (still || sinceShotMs < 0) return 1;
  if (sinceShotMs < 90) return 1.2;
  if (sinceShotMs < 180) return 0.9;
  return 1;
}

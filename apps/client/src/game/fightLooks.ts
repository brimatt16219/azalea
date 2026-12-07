import { layoutOf } from "@azalea/content";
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

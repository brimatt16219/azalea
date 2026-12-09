import type { CreatureDef } from "@azalea/content";
import { FACINGS, PLAYER_ACTIONS, codeOf } from "@azalea/protocol";
import { characterPose, type CharacterLook } from "../game/looks";

/**
 * The icons the minimap and the atlas draw (issue #249, D-306): a face for
 * every player and villager, cut from their own head, and a mark for a
 * mini-boss, a Keeper and a soothed Keeper.
 */

/** How big the minimap is: screen pixels a cell, or hidden. Kept on the device. */
export type MinimapSize = "small" | "medium" | "large" | "hidden";

export const MINIMAP_SIZES: readonly MinimapSize[] = ["small", "medium", "large", "hidden"];

/** Screen pixels per cell for each size, 0 when hidden. */
export function minimapPx(size: MinimapSize): number {
  return size === "small" ? 2 : size === "medium" ? 3 : size === "large" ? 4 : 0;
}

/** The size a device starts with: small on a narrow phone, so the HUD keeps its room. */
export function defaultMinimapSize(width: number): MinimapSize {
  return width < 480 ? "small" : "medium";
}

/**
 * The part of a 16x24 character frame a face is cut from: the head with its
 * hair, down to the chin. Every hair style fits inside it, but for the tips
 * of a tail and a braid.
 */
export const FACE_CROP = { x: 1, y: 0, w: 14, h: 14 } as const;

/** The frames that make a face, bottom first: the body (skin and eyes), outfit and hair, facing us. */
export function faceFrames(look: CharacterLook): readonly string[] {
  const pose = characterPose(look, codeOf(FACINGS, "down"), codeOf(PLAYER_ACTIONS, "idle"), 0);
  return [pose.body, pose.outfit, pose.hair];
}

/** Which mark a creature gets: a crest for a mini-boss, a star for a Keeper, nothing for the rest. */
export type CreatureMark = "miniBoss" | "keeper";

/** Each dungeon's Keeper and mini-boss, by creature id. */
export function bossRoles(
  dungeons: readonly { readonly keeper: string; readonly miniBoss: string }[],
): ReadonlyMap<string, CreatureMark> {
  const roles = new Map<string, CreatureMark>();
  for (const dungeon of dungeons) {
    roles.set(dungeon.keeper, "keeper");
    roles.set(dungeon.miniBoss, "miniBoss");
  }
  return roles;
}

export function creatureMark(
  def: Pick<CreatureDef, "id" | "behavior" | "phases" | "soothed" | "tags"> | undefined,
  roles: ReadonlyMap<string, CreatureMark>,
): CreatureMark | null {
  if (!def) return null;
  // A dungeon names its Keeper and mini-boss.
  const named = roles.get(def.id);
  if (named) return named;
  // Otherwise the HUD's boss bar test (phases or a gift) and the sim's boss behavior.
  if (def.behavior !== "boss" && !def.phases && !def.soothed) return null;
  return (def.tags as readonly string[]).includes("mini_boss") ? "miniBoss" : "keeper";
}

/** The frame of `ui.minimap_mark` for a mark; a soothed Keeper is a friend. */
export function markFrame(mark: CreatureMark | "friend"): string {
  return `ui.minimap_mark#${mark === "miniBoss" ? 0 : mark === "keeper" ? 1 : 2}`;
}

/** Where an icon goes on the minimap, in cells from its middle. */
export interface IconSpot {
  x: number;
  y: number;
  /** Pushed in to the rim from farther away. */
  clamped: boolean;
}

/**
 * Where something `dx`, `dy` cells from us shows on a minimap of `radius`
 * cells. Past the edge it is pulled in along the same line to `radius -
 * inset` when `clamp` is set (so its icon stays whole inside the round), and
 * left off otherwise.
 */
export function placeIcon(
  dx: number,
  dy: number,
  radius: number,
  inset: number,
  clamp: boolean,
): IconSpot | null {
  const distance = Math.hypot(dx, dy);
  const reach = Math.max(0, radius - inset);
  if (distance <= reach) return { x: dx, y: dy, clamped: false };
  if (distance <= radius && !clamp) return { x: dx, y: dy, clamped: false };
  if (!clamp) return null;
  const scale = reach / distance;
  return { x: dx * scale, y: dy * scale, clamped: true };
}

/** The unit step a facing points along, north up. */
export function facingStep(facingCode: number): readonly [number, number] {
  const facing = FACINGS[facingCode] ?? "down";
  return facing === "up"
    ? [0, -1]
    : facing === "left"
      ? [-1, 0]
      : facing === "right"
        ? [1, 0]
        : [0, 1];
}

import { CHAR_GUIDE, SPRITES, type SpriteId } from "@azalea/art";
import { mutationLook, type TileEntityDef } from "@azalea/content";
import { FACINGS, PLAYER_ACTIONS, fromCode, type PublicTileEntity } from "@azalea/protocol";

export const isSprite = (id: string): id is SpriteId => Object.hasOwn(SPRITES, id);

/** Over anything that naps for want of food (6.4). */
export const NAP_MARK = "ui.mark.zzz";

/** The atlas frame of a sprite at a moment in time. Still sprites have one frame. */
export function frameAt(sprite: string, timeMs: number): string {
  if (!isSprite(sprite)) return sprite;
  const { frames, frameMs } = SPRITES[sprite];
  if (frames <= 1) return sprite;
  return `${sprite}#${Math.floor(timeMs / Math.max(1, frameMs)) % frames}`;
}

/**
 * The frame of an effect that plays once (D-049), this long after it began,
 * or null when it is over or is not a sprite we have.
 */
export function effectFrame(sprite: string, ageMs: number): string | null {
  if (!isSprite(sprite) || ageMs < 0) return null;
  const { frames, frameMs } = SPRITES[sprite];
  const frame = Math.floor(ageMs / Math.max(1, frameMs));
  if (frame >= frames) return null;
  return frames <= 1 ? sprite : `${sprite}#${frame}`;
}

/** The atlas key of a sprite's first frame: `id#0` for an animated one, the id for a still one. */
export function firstFrame(sprite: string): string {
  return isSprite(sprite) && SPRITES[sprite].frames > 1 ? `${sprite}#0` : sprite;
}

/** A sprite's frame at an age, going round and round: a thrown seed that spins (issue #245). */
export function loopFrame(sprite: string, ageMs: number): string {
  if (!isSprite(sprite)) return sprite;
  const { frames, frameMs } = SPRITES[sprite];
  if (frames <= 1) return sprite;
  return `${sprite}#${Math.floor(Math.max(0, ageMs) / Math.max(1, frameMs)) % frames}`;
}

/** How many frames a sprite has: 0 for one that is not in the atlas. */
export function frameCount(sprite: string): number {
  return isSprite(sprite) ? SPRITES[sprite].frames : 0;
}

/** The last frame of a sprite, to rest on when a show outlasts its animation. */
export function lastFrame(sprite: string): string {
  if (!isSprite(sprite)) return sprite;
  const { frames } = SPRITES[sprite];
  return frames <= 1 ? sprite : `${sprite}#${frames - 1}`;
}

/** Where a sprite's anchor is, as a share of its size: what Phaser calls its origin. */
export function spriteOrigin(sprite: string): { x: number; y: number } {
  if (!isSprite(sprite)) return { x: 0.5, y: 1 };
  const { size, anchor } = SPRITES[sprite];
  return { x: anchor[0] / size[0], y: anchor[1] / size[1] };
}

/**
 * Which sprite shows a tile entity, from what everyone may know about it
 * (docs/20-milestone-v0.1-spec.md, 10). Falls back to the look at rest.
 */
export function tileEntityLook(
  def: Pick<TileEntityDef, "sprite" | "looks" | "components">,
  state: PublicTileEntity["state"],
  /** True while we are working at it ourselves (a sieve shakes for whoever shakes it). */
  busy = false,
): { sprite: string; mark: string | null } {
  const looks: Record<string, string> = def.looks ?? {};
  let sprite: string = def.sprite;
  // A belt, funnel or splitter looks the way its player faced (D-154).
  if (state.facing) sprite = looks[state.facing] ?? sprite;
  // A Torque source, shaft or flywheel turns while its network has any share (6.1).
  if (state.torque && state.torque.share > 0 && !state.processor) {
    sprite = looks["working"] ?? sprite;
  }
  if (state.growable && state.growable.stage >= 2) {
    // A flower has one grown look, its bloom.
    sprite = looks[`stage${state.growable.stage}`] ?? looks["bloom"] ?? sprite;
  }
  if (state.planter) sprite = looks[state.planter.ready ? "ready" : "growing"] ?? sprite;
  if (state.generator && state.generator.count > 0) sprite = looks["full"] ?? sprite;
  if (state.upkeep?.napping) sprite = looks["napping"] ?? sprite;
  // A rail signal with a cart in its block (v0.6, 11.1).
  if (state.red) sprite = looks["red"] ?? sprite;
  if (state.accumulator) {
    const { units, working, hasOutput } = state.accumulator;
    if (hasOutput) sprite = looks["ready"] ?? sprite;
    else if (working) sprite = looks["working"] ?? sprite;
    else if (units > 0) sprite = looks["filling"] ?? sprite;
  }
  if (state.processor?.hasOutput) sprite = looks["ready"] ?? sprite;
  // A machine on Torque with no share waits, whatever it holds (6.1).
  else if ((state.processor?.working && state.torque?.share !== 0) || busy) {
    sprite = looks["working"] ?? sprite;
  }
  if (state.tank && state.tank.mb > 0) {
    // A tank shows how full it is in thirds.
    const tank = def.components.find((component) => component.kind === "tank");
    const share = state.tank.mb / Math.max(1, tank?.kind === "tank" ? tank.capacityMb : 1);
    const level = share > 2 / 3 ? "full" : share > 1 / 3 ? "half" : "low";
    sprite = looks[level] ?? sprite;
  }
  if (state.foundry?.working) sprite = looks["working"] ?? sprite;
  // A cauldron while it is stirred, and an altar while its ritual runs (v0.7, 10.1).
  if ((state.brew?.stirs ?? 0) > 0) sprite = looks["working"] ?? sprite;
  if (state.ritual && !state.ritual.paused) sprite = looks["working"] ?? sprite;
  // A turbine or the Storm Engine turns while it stands (v0.6, 5.6).
  if (state.formed) sprite = looks["formed"] ?? sprite;
  // A shut valve, and a pump while it fills (v0.6, 6.4).
  if (state.valveShut) sprite = looks["shut"] ?? sprite;
  if (state.pumping) sprite = looks["working"] ?? sprite;
  // A signal piece that is on: a lever flipped, a lamp lit (5.5).
  if (state.signal && state.signal > 0) sprite = looks["on"] ?? sprite;
  if (state.door?.open || state.faucet?.open) sprite = looks["open"] ?? sprite;
  // A sky-boat dock shows the boat waiting at it (5.5).
  if (state.boats) sprite = looks["boat"] ?? sprite;
  // A dungeon piece names its look: a chest opened, a mural stone found (6.9).
  if (state.fixture?.look) sprite = looks[state.fixture.look] ?? sprite;
  // A district banner shows its kind's colors (v0.8, 5.8).
  if (state.banner) sprite = looks[state.banner] ?? sprite;
  // A dyed piece wears its dye's look (5.10), when one is drawn.
  if (state.dye) {
    const dyed = mutationLook(sprite, state.dye);
    if (isSprite(dyed)) sprite = dyed;
  }
  const mark = state.growable?.thirsty
    ? (looks["thirsty"] ?? null)
    : state.upkeep?.napping
      ? NAP_MARK
      : null;
  return { sprite, mark };
}

type AnimName = keyof typeof CHAR_GUIDE.anims;

export interface CharacterPose {
  /** Frame names of the stacked layers, bottom first. */
  body: string;
  outfit: string;
  hair: string;
  /** Right is left, mirrored (docs/12-art-direction.md). */
  mirrored: boolean;
  /** Where a held item goes on this frame. */
  hold: (typeof CHAR_GUIDE.anims)[AnimName]["frames"][number];
}

/**
 * A dye worn by a character shows as the outfit recolor of its color, in place
 * of the outfit's own (D-135). Every outfit is a recolor of one drawing.
 */
export const DYE_OUTFITS: Readonly<Record<string, (typeof CHAR_GUIDE.outfits)[number]>> = {
  red: "wine",
  white: "linen",
  yellow: "hay",
  blue: "tide",
  orange: "sunny",
  green: "sprout",
};

/** What the host syncs of how a character looks. Skin, eyes and a dye are v0.4's wardrobe. */
export interface CharacterLook {
  hair: number;
  outfit: number;
  skin?: number | undefined;
  eyes?: number | undefined;
  dye?: string | undefined;
}

/** The body's recolor for a skin tone and eyes, or "" for the drawn one (D-135). */
export function bodyVariant(look: CharacterLook): string {
  const skin = look.skin ?? 0;
  const eyes = look.eyes ?? 0;
  return skin === 0 && eyes === 0 ? "" : `@s${skin}e${eyes}`;
}

/** The frames that draw a character, from the numbers the host syncs. */
export function characterPose(
  look: CharacterLook,
  facingCode: number,
  actionCode: number,
  timeMs: number,
): CharacterPose {
  const facing = fromCode(FACINGS, facingCode);
  const action = fromCode(PLAYER_ACTIONS, actionCode);
  const verb = action === "walk" ? "walk" : action === "tool" ? "tool" : "idle";
  const direction = facing === "right" ? "left" : facing;
  const anim: AnimName = `${verb}_${direction}`;
  const guide = CHAR_GUIDE.anims[anim];
  const index = Math.floor(timeMs / guide.frameMs) % guide.frames.length;
  const hold = guide.frames[index] ?? guide.frames[0];

  const dyed = look.dye ? DYE_OUTFITS[look.dye] : undefined;
  const outfit = dyed ?? CHAR_GUIDE.outfits[look.outfit] ?? CHAR_GUIDE.outfits[0];
  const hair = CHAR_GUIDE.hairStyles[look.hair] ?? CHAR_GUIDE.hairStyles[0];
  // The first outfit is the drawn one. The others are its recolors.
  const outfitSprite =
    outfit === CHAR_GUIDE.outfits[0]
      ? `${CHAR_GUIDE.outfit}.${anim}`
      : `${CHAR_GUIDE.outfit}.${anim}@${outfit}`;
  return {
    body: `${CHAR_GUIDE.body}.${anim}${bodyVariant(look)}#${index}`,
    outfit: `${outfitSprite}#${index}`,
    hair: `${CHAR_GUIDE.hair}.${hair}.${anim}#${index}`,
    mirrored: facing === "right",
    hold,
  };
}

/**
 * Where the middle of a held 16x16 icon goes inside the 16x24 character frame,
 * so that its grip pixel lands on the hand after the flip and the turn.
 */
export function heldItemCenter(hold: CharacterPose["hold"]): { x: number; y: number } {
  const size = 16;
  let [gx, gy]: readonly [number, number] = hold.grip;
  if (hold.flip) gx = size - 1 - gx;
  for (let i = 0; i < hold.turn; i++) [gx, gy] = [size - 1 - gy, gx];
  return { x: hold.hand[0] - gx + size / 2, y: hold.hand[1] - gy + size / 2 };
}

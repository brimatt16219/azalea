import { RITES, RITE_STONES, type RiteDef, type RiteStone } from "@azalea/content";

/**
 * A Master Stone's rite as its stones stand (v0.9, 5.2, D-354): the largest
 * rite whose stones all stand, or else the one most nearly laid and the
 * stones it still lacks, for its panel and its ghost. Pure, so it is tested
 * without a scene. The host still decides when a rite begins.
 */

export interface RiteStatus {
  /** The rite that stands, the largest when several do. */
  readonly standing: RiteDef | null;
  /** The rite most nearly laid: the one that stands, or the one with most stones in place. */
  readonly near: RiteDef;
  /** The stones `near` still lacks, by cell. None when it stands. */
  readonly missing: readonly { x: number; y: number; z: number; stone: RiteStone }[];
}

/** The ritual stone a block is, from its tags. */
export function stoneOf(tags: readonly string[] | undefined): RiteStone | null {
  return RITE_STONES.find((stone) => tags?.includes(`ritual_stone_${stone}`)) ?? null;
}

export function riteStatus(
  at: { x: number; y: number; z: number },
  stoneAt: (x: number, y: number, z: number) => RiteStone | null,
): RiteStatus {
  const laid = (rite: RiteDef) =>
    rite.stones.filter((one) => stoneAt(at.x + one.dx, at.y + one.dy, at.z) === one.stone);
  let standing: RiteDef | null = null;
  let near: RiteDef | null = null;
  let nearLaid = -1;
  for (const rite of RITES) {
    const count = laid(rite).length;
    if (count === rite.stones.length && (!standing || count > standing.stones.length)) {
      standing = rite;
    }
    // Most stones in place, then the smaller rite: the next step to take.
    if (count < rite.stones.length) {
      const better =
        count > nearLaid ||
        (count === nearLaid && near !== null && rite.stones.length < near.stones.length);
      if (better) {
        near = rite;
        nearLaid = count;
      }
    }
  }
  const target = standing ?? near ?? RITES[0];
  if (!target) throw new Error("no rites");
  const missing = standing
    ? []
    : target.stones
        .filter((one) => stoneAt(at.x + one.dx, at.y + one.dy, at.z) !== one.stone)
        .map((one) => ({ x: at.x + one.dx, y: at.y + one.dy, z: at.z, stone: one.stone }));
  return { standing, near: target, missing };
}

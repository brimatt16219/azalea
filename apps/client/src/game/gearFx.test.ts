import { describe, expect, test } from "vitest";
import type { PublicTileEntity } from "@azalea/protocol";
import { cellKey } from "@azalea/sim";
import { lookups } from "../net/WorldMirror";
import { hungryChestNear, wardOpened } from "./gearFx";

const piece = (def: string, x: number, y: number, z: number, state = {}): PublicTileEntity => ({
  def,
  x,
  y,
  z,
  state,
});
const map = (...pieces: PublicTileEntity[]) =>
  new Map(pieces.map((one) => [cellKey(one.x, one.y, one.z), one]));

/** The hungry chest and the warded door on screen (v0.7, 5.6, D-264). */
describe("gear pieces on screen (v0.7, row 10b)", () => {
  test("a drop gone with nobody near went into the nearest hungry chest on its layer", () => {
    const near = piece("te.hungry_chest", 5, 5, 9);
    const far = piece("te.hungry_chest", 9, 5, 9);
    const plain = piece("te.wood_chest", 4, 4, 9);
    const at = { x: 4.5, y: 4.5, h: 18 };
    expect(hungryChestNear(map(near, far, plain), lookups, at)).toEqual({ x: 5, y: 5, z: 9 });
    // Another layer, or too far, is not the chest that took it.
    expect(hungryChestNear(map(piece("te.hungry_chest", 5, 5, 10)), lookups, at)).toBeNull();
    expect(hungryChestNear(map(far, plain), lookups, at)).toBeNull();
  });

  test("a warded door glows as it opens, not when first seen or shutting", () => {
    const open = piece("te.warded_door", 1, 1, 9, { door: { open: true } });
    expect(wardOpened(lookups, false, open)).toBe(true);
    expect(wardOpened(lookups, undefined, open)).toBe(false);
    expect(wardOpened(lookups, true, open)).toBe(false);
    expect(wardOpened(lookups, false, piece("te.door", 1, 1, 9, { door: { open: true } }))).toBe(
      false,
    );
  });
});

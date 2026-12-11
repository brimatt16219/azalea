import type Phaser from "phaser";
import { effectsLevel } from "../settings";
import { effectMode, statusSprite, stillFrame } from "./effectPlayer";
import { loopFrame, spriteOrigin } from "./looks";

/** Where a body's feet are drawn, and its place in the drawing order. */
export interface Feet {
  px: number;
  py: number;
  depth: number;
}

/**
 * Each status's loop on whoever holds it (D-337, `follow` effects): kept
 * per holder and status, moved to the holder's feet every frame, and taken
 * away when the status wears off. Drawing only.
 */
export class StatusLoops {
  private loops = new Map<string, Map<string, Phaser.GameObjects.Image>>();

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly atlas: string,
    private readonly lessMotion: () => boolean,
  ) {}

  /** Draws `key`'s loops for the statuses it holds now. Hidden draws none. */
  draw(key: string, statuses: readonly string[], feet: Feet, timeMs: number, hidden = false): void {
    const mode = effectMode(effectsLevel(), this.lessMotion());
    let mine = this.loops.get(key);
    const want =
      mode === "none" || hidden
        ? []
        : statuses
            .map((status) => ({ status, sprite: statusSprite(status) }))
            .filter(
              (one): one is { status: string; sprite: string } =>
                !!one.sprite && this.scene.textures.get(this.atlas).has(`${one.sprite}#0`),
            );
    if (want.length === 0 && !mine) return;
    if (!mine) {
      mine = new Map();
      this.loops.set(key, mine);
    }
    const keep = new Set(want.map((one) => one.status));
    for (const [status, image] of mine) {
      if (keep.has(status)) continue;
      image.destroy();
      mine.delete(status);
    }
    want.forEach(({ status, sprite }, index) => {
      const frame = mode === "full" ? loopFrame(sprite, timeMs + index * 170) : stillFrame(sprite);
      let image = mine.get(status);
      if (!image) {
        const origin = spriteOrigin(sprite);
        image = this.scene.add.image(0, 0, this.atlas, frame).setOrigin(origin.x, origin.y);
        mine.set(status, image);
      }
      if (image.frame.name !== frame) image.setFrame(frame);
      image.setPosition(Math.round(feet.px), Math.round(feet.py)).setDepth(feet.depth + 0.0005);
    });
    if (mine.size === 0) this.loops.delete(key);
  }

  /** Lets go of every holder not in `seen`. */
  sweep(seen: ReadonlySet<string>): void {
    for (const [key, mine] of this.loops) {
      if (seen.has(key)) continue;
      for (const image of mine.values()) image.destroy();
      this.loops.delete(key);
    }
  }

  destroy(): void {
    this.sweep(new Set());
  }
}

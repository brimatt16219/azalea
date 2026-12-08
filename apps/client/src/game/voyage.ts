import { GROUND_Z } from "@azalea/content";
import type { VoyageView } from "@azalea/protocol";
import type Phaser from "phaser";
import { entityDepth, worldToPixel } from "./strips";

/**
 * A sky-boat voyage on screen (docs/26-milestone-v0.5-spec.md, 5.5, 11.1):
 * the zone is open sky with nothing built in it, so what shows is the boat
 * under its riders, the clouds it sails through and the drift pockets it can
 * catch, all from the `voyage` view. Drawing only: the host moves the boat.
 */

const BOAT = "fx.voyage_boat";
const CLOUD = "fx.voyage_cloud";
const POCKET = "fx.drift_petal";
/** The cloud sprite's width in pixels, for scaling it by whole steps. */
const CLOUD_PX = 32;
/** Clouds lie over the boat, thin enough to see it through. */
const CLOUD_DEPTH = 1e5;
const CLOUD_ALPHA = 0.85;
/** Where the helmsman sits from the boat's middle, in tiles (the host's seat 0). */
const HELM_OFFSET_Y = -0.4;
const TILE = 16;
/** Riders stand on the sky's ground layer, as the host seats them. */
const FEET_H = 2 * GROUND_Z + 2;

/** Whole steps of scale for a cloud a number of tiles wide, at least 1. */
export function cloudScale(tilesWide: number): number {
  return Math.max(1, Math.round((tilesWide * TILE) / CLOUD_PX));
}

/** The boat's middle from where its helmsman sits. */
export function boatFromHelm(helm: { x: number; y: number }): { x: number; y: number } {
  return { x: helm.x, y: helm.y - HELM_OFFSET_Y };
}

export class VoyageLayer {
  private readonly boat: Phaser.GameObjects.Image;
  private readonly clouds: Phaser.GameObjects.Image[];
  private readonly pockets: Phaser.GameObjects.Image[];

  constructor(
    scene: Phaser.Scene,
    atlas: string,
    private readonly voyage: VoyageView,
  ) {
    this.boat = scene.add.image(0, 0, atlas, BOAT).setVisible(false);
    this.clouds = voyage.clouds.map((cloud) => {
      const { px, py } = worldToPixel(cloud.x, cloud.at + cloud.len / 2, FEET_H);
      return scene.add
        .image(px, py, atlas, CLOUD)
        .setScale(cloudScale(cloud.w))
        .setDepth(CLOUD_DEPTH)
        .setAlpha(CLOUD_ALPHA);
    });
    this.pockets = voyage.pockets.map((pocket) => {
      const { px, py } = worldToPixel(pocket.x, pocket.at, FEET_H);
      return scene.add
        .image(px, py, atlas, POCKET)
        .setOrigin(0.5, 1)
        .setDepth(entityDepth(pocket.at, FEET_H));
    });
  }

  /** The boat under its helmsman, and the pockets not caught yet. */
  draw(helm: { x: number; y: number } | null, caught: readonly number[], timeMs: number): void {
    if (helm) {
      const middle = boatFromHelm(helm);
      const { px, py } = worldToPixel(middle.x, middle.y, FEET_H);
      // Just behind whoever sits in it.
      this.boat
        .setPosition(Math.round(px), Math.round(py - TILE / 2))
        .setDepth(entityDepth(middle.y - 1, FEET_H))
        .setVisible(true);
    } else this.boat.setVisible(false);
    this.pockets.forEach((image, index) => {
      image.setVisible(!caught.includes(index));
      // A pocket bobs a pixel, so it reads as something to catch.
      image.setY(
        worldToPixel(
          this.voyage.pockets[index]?.x ?? 0,
          this.voyage.pockets[index]?.at ?? 0,
          FEET_H,
        ).py +
          (Math.floor(timeMs / 400) % 2),
      );
    });
  }

  destroy(): void {
    this.boat.destroy();
    for (const image of [...this.clouds, ...this.pockets]) image.destroy();
  }
}

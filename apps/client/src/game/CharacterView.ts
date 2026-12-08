import Phaser from "phaser";
import { heldItemCenter, type CharacterPose } from "./looks";

/** Character frames are 16 wide and 24 tall, standing on the middle of their bottom edge. */
const WIDTH = 16;
const HEIGHT = 24;
/** The rows of a frame that hold the head, down to the chin. */
const HEAD_ROWS = 12;
const SHADOW = "ui.shadow.m";
/** How far the top of a tucked-in character's frame sits above the top of the bed. */
export const TUCK_RISE = 4;

/**
 * One character on screen: body, outfit and hair stacked, with the held item
 * behind or in front as the guide says (docs/12-art-direction.md).
 */
export class CharacterView {
  private readonly container: Phaser.GameObjects.Container;
  private readonly body: Phaser.GameObjects.Image;
  private readonly outfit: Phaser.GameObjects.Image;
  private readonly hair: Phaser.GameObjects.Image;
  private readonly item: Phaser.GameObjects.Image;
  private readonly zzz: Phaser.GameObjects.Image;
  private readonly shadow: Phaser.GameObjects.Image;
  private tucked = false;

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly atlas: string,
  ) {
    // Made off the display list: the container draws them.
    const image = () => new Phaser.GameObjects.Image(scene, 0, 0, atlas);
    const layer = () => image().setOrigin(0, 0);
    this.body = layer().setPosition(-WIDTH / 2, -HEIGHT);
    this.outfit = layer().setPosition(-WIDTH / 2, -HEIGHT);
    this.hair = layer().setPosition(-WIDTH / 2, -HEIGHT);
    this.item = image().setVisible(false);
    this.zzz = image()
      .setOrigin(0, 1)
      .setPosition(3, -HEIGHT + 3)
      .setVisible(false);
    this.shadow = image().setVisible(false);
    if (this.has(SHADOW)) this.shadow.setFrame(SHADOW);
    this.container = scene.add.container(0, 0, [
      this.shadow,
      this.item,
      this.body,
      this.outfit,
      this.hair,
      this.zzz,
    ]);
  }

  /** Where the feet were last drawn, in world pixels, and the drawing order there. */
  feet(): { px: number; py: number; depth: number } {
    return { px: this.container.x, py: this.container.y, depth: this.container.depth };
  }

  /** Feet at (px, py) in world pixels. `held` is an item sprite id, or empty. */
  draw(pose: CharacterPose, held: string, px: number, py: number, depth: number): void {
    this.container.setPosition(px, py).setDepth(depth);
    for (const [image, frame] of [
      [this.body, pose.body],
      [this.outfit, pose.outfit],
      [this.hair, pose.hair],
    ] as const) {
      if (image.frame.name !== frame && this.has(frame)) image.setFrame(frame);
      image.setFlipX(pose.mirrored);
    }

    const showItem = held !== "" && this.has(held);
    this.item.setVisible(showItem);
    if (!showItem) return;
    if (this.item.frame.name !== held) this.item.setFrame(held);
    const center = heldItemCenter(pose.hold);
    const x = pose.mirrored ? WIDTH - center.x : center.x;
    this.item
      .setPosition(x - WIDTH / 2, center.y - HEIGHT)
      .setFlipX(pose.hold.flip !== pose.mirrored)
      .setAngle(pose.hold.turn * 90 * (pose.mirrored ? -1 : 1));
    // The container draws its children in list order. The shadow stays under everything.
    if (pose.hold.behind) this.container.moveAbove(this.item, this.shadow);
    else this.container.bringToTop(this.item);
  }

  /**
   * The shadow on the ground (11.2): `drop` pixels below the feet (more than
   * none in a leap or a fall), a little to the right, as the light comes from
   * the top left. Pass null where there is no ground to throw it on.
   */
  shade(drop: number | null, stretch: number, alpha: number): void {
    const shown = drop !== null && !this.tucked && this.has(SHADOW);
    this.shadow.setVisible(shown);
    if (!shown) return;
    const width = this.shadow.frame.width;
    this.shadow
      .setPosition(1, drop - 1)
      .setScale(Math.round(width * stretch) / width, 1)
      .setAlpha(alpha);
  }

  /**
   * In bed: only the head shows, as if the blanket were pulled up, with a
   * "Zzz" drifting off it. Pass null to stand up again.
   */
  tuck(zzz: string | null): void {
    const tucked = zzz !== null;
    if (tucked !== this.tucked) {
      this.tucked = tucked;
      for (const layer of [this.body, this.outfit, this.hair]) {
        if (tucked) layer.setCrop(0, 0, WIDTH, HEAD_ROWS);
        else layer.setCrop();
      }
    }
    this.zzz.setVisible(tucked && this.has(zzz ?? ""));
    if (!tucked || !zzz) return;
    this.item.setVisible(false);
    if (this.zzz.frame.name !== zzz && this.has(zzz)) this.zzz.setFrame(zzz);
    this.container.bringToTop(this.zzz);
  }

  setAlpha(alpha: number): void {
    this.container.setAlpha(alpha);
  }

  destroy(): void {
    this.container.destroy();
  }

  private has(frame: string): boolean {
    return this.scene.textures.get(this.atlas).has(frame);
  }
}

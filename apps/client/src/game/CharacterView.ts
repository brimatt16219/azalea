import Phaser from "phaser";
import { heldItemCenter, type CharacterPose } from "./looks";

/** Character frames are 16 wide and 24 tall, standing on the middle of their bottom edge. */
const WIDTH = 16;
const HEIGHT = 24;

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
    this.container = scene.add.container(0, 0, [this.item, this.body, this.outfit, this.hair]);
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
    // The container draws its children in list order.
    if (pose.hold.behind) this.container.sendToBack(this.item);
    else this.container.bringToTop(this.item);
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

import { numColor } from "@azalea/art";
import Phaser from "phaser";
import { gameBus } from "../bus";
import { ATLAS, ATLAS_PAGE_NAMES, ATLAS_URL, pageDataKey, pageImageKey } from "./atlas";

/** Size of one backdrop pixel on screen. Whole numbers only, like every sprite. */
const PIXEL = 4;

/** Cloud shapes, one string per row, "#" is a cloud pixel. */
const CLOUDS = [
  ["...####.....", ".########...", "############", ".##########."],
  ["..###...", "#######.", "########"],
  ["....###.......", "..#######.....", ".##########...", "##############"],
] as const;

interface Cloud {
  graphics: Phaser.GameObjects.Graphics;
  width: number;
  /** Screen pixels per second. Slow: the sky is calm. */
  speed: number;
}

/**
 * The first scene: an open sky with drifting clouds, shown behind the menus.
 * It holds no game state, and stays on as the sky behind the world. It also
 * fetches the atlas, so the world can start the moment an island arrives.
 */
export class BootScene extends Phaser.Scene {
  private sky!: Phaser.GameObjects.Graphics;
  private clouds: Cloud[] = [];
  /** The color of the hour over the sky, while a world is shown (11.2). */
  private dusk!: Phaser.GameObjects.Rectangle;

  constructor() {
    super("boot");
  }

  create(): void {
    this.sky = this.add.graphics();
    this.clouds = CLOUDS.map((shape, i) => this.makeCloud(shape, i));
    this.dusk = this.add
      .rectangle(0, 0, 1, 1, 0xffffff)
      .setOrigin(0, 0)
      .setDepth(10)
      .setBlendMode(Phaser.BlendModes.MULTIPLY)
      .setVisible(false);
    const stopLight = gameBus.on("world:light", ({ ambient }) => {
      this.dusk.setFillStyle(ambient).setVisible(ambient !== 0xffffff);
    });
    this.layout();
    // After the sky is up, so a slow network never leaves the screen blank.
    for (const page of ATLAS_PAGE_NAMES) {
      this.load.image(pageImageKey(page), `${ATLAS_URL}/${page}.png`);
      this.load.json(pageDataKey(page), `${ATLAS_URL}/${page}.json`);
    }
    this.load.once(Phaser.Loader.Events.COMPLETE, () => this.joinPages());
    this.load.start();
    this.scale.on(Phaser.Scale.Events.RESIZE, this.layout, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off(Phaser.Scale.Events.RESIZE, this.layout, this);
      stopLight();
    });

    gameBus.emit("game:ready", {
      renderer: this.game.renderer.type === Phaser.WEBGL ? "webgl" : "canvas",
    });
  }

  /**
   * Joins the loaded pages into the one atlas texture (D-318). Each page
   * becomes a source of it, so every frame keeps its name and the pages'
   * own textures are let go.
   */
  private joinPages(): void {
    if (this.textures.exists(ATLAS)) return;
    const images: HTMLImageElement[] = [];
    const data: object[] = [];
    for (const page of ATLAS_PAGE_NAMES) {
      const key = pageImageKey(page);
      const json = this.cache.json.get(pageDataKey(page)) as object | undefined;
      if (!this.textures.exists(key) || !json) return;
      images.push(this.textures.get(key).getSourceImage() as HTMLImageElement);
      data.push(json);
    }
    this.textures.addAtlasJSONHash(ATLAS, images, data);
    for (const page of ATLAS_PAGE_NAMES) {
      this.textures.remove(pageImageKey(page));
      this.cache.json.remove(pageDataKey(page));
    }
  }

  override update(_time: number, deltaMs: number): void {
    const { width } = this.scale;
    for (const cloud of this.clouds) {
      cloud.graphics.x += (cloud.speed * deltaMs) / 1000;
      if (cloud.graphics.x > width) cloud.graphics.x = -cloud.width;
    }
  }

  private makeCloud(shape: readonly string[], index: number): Cloud {
    const graphics = this.add.graphics();
    shape.forEach((row, y) => {
      [...row].forEach((char, x) => {
        if (char !== "#") return;
        // A soft shadow under the bottom row, lit from the top left like all Azalea art.
        const bottom = shape[y + 1]?.[x] !== "#";
        graphics.fillStyle(numColor(bottom ? "sky_3" : "sky_4"));
        graphics.fillRect(x * PIXEL, y * PIXEL, PIXEL, PIXEL);
      });
    });
    return {
      graphics,
      width: Math.max(...shape.map((row) => row.length)) * PIXEL,
      speed: 6 + index * 3,
    };
  }

  /** Paints the sky in four bands and spreads the clouds over the current window size. */
  private layout(): void {
    const { width, height } = this.scale;
    const bands = ["sky_1", "sky_2", "sky_3", "sky_4"];
    const bandHeight = Math.ceil(height / bands.length / PIXEL) * PIXEL;

    this.dusk.setSize(width, height);
    this.sky.clear();
    bands.forEach((color, i) => {
      this.sky.fillStyle(numColor(color));
      this.sky.fillRect(0, i * bandHeight, width, bandHeight);
    });

    this.clouds.forEach((cloud, i) => {
      const snap = (value: number) => Math.round(value / PIXEL) * PIXEL;
      cloud.graphics.x = snap(((i + 0.5) / this.clouds.length) * width - cloud.width / 2);
      cloud.graphics.y = snap(height * (0.12 + i * 0.16));
    });
  }
}

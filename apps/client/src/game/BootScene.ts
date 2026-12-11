import { numColor } from "@azalea/art";
import Phaser from "phaser";
import { gameBus } from "../bus";
import { ATLAS, ATLAS_PAGE_NAMES, ATLAS_URL, pageDataKey, pageImageKey } from "./atlas";
import { effectsLevel, lightingLevel } from "../settings";
import { effectFrame, loopFrame } from "./looks";
import {
  METEOR_SLOT_MS,
  constellationStars,
  dawnShare,
  duskShare,
  meteorOf,
  nightShare,
  parallax,
  starCount,
  starField,
  twinkling,
  type SkyNow,
  type Star,
} from "./nightSky";
import { inRegion, skyBands } from "./sky";

/** Size of one backdrop pixel on screen. Whole numbers only, like every sprite. */
const PIXEL = 4;

/** The night sky's sprites (row 5): the moon's phases as frames, a shooting star, the aurora. */
const MOON = "fx.sky.moon";
const METEOR = "fx.sky.meteor";
const AURORA = "fx.sky.aurora";

/** Whether the sky may move: not for anyone who asked for less motion or fewer effects. */
function motionAllowed(): boolean {
  const reduce =
    typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;
  return !reduce && effectsLevel() === "full";
}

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
  /** Far clouds, smaller and slower behind the near ones (row 5). */
  private farClouds: Cloud[] = [];
  /** The sky as the world last told it, or null with no world shown. */
  private now: SkyNow | null = null;
  /** The ramp the clouds were last painted in. */
  private cloudRamp = "sky";
  /** The region's and the Blooms' bands (D-144, D-192), over the plain sky and under the clouds. */
  private regionBands!: Phaser.GameObjects.Graphics;
  /** Sunrise and dusk bands, under the color of the hour so they darken with it. */
  private bands!: Phaser.GameObjects.Graphics;
  /** The stars and constellations, over the color of the hour. */
  private night!: Phaser.GameObjects.Graphics;
  private moon: Phaser.GameObjects.Image | null = null;
  private aurora: Phaser.GameObjects.Image | null = null;
  /** Shooting stars falling now. */
  private meteors: { image: Phaser.GameObjects.Image; startMs: number }[] = [];
  private meteorSlot = -1;
  /** Each layer's stars for the current window, made when the window changes. */
  private stars: Star[][] = [[], []];
  private starsFor = "";

  constructor() {
    super("boot");
  }

  create(): void {
    this.sky = this.add.graphics();
    this.regionBands = this.add.graphics();
    this.farClouds = CLOUDS.map((shape, i) => this.makeCloud(shape, i, true));
    this.clouds = CLOUDS.map((shape, i) => this.makeCloud(shape, i));
    this.bands = this.add.graphics().setDepth(9);
    this.night = this.add.graphics().setDepth(12);
    this.dusk = this.add
      .rectangle(0, 0, 1, 1, 0xffffff)
      .setOrigin(0, 0)
      .setDepth(10)
      .setBlendMode(Phaser.BlendModes.MULTIPLY)
      .setVisible(false);
    const stopLight = gameBus.on("world:light", ({ ambient }) => {
      this.dusk.setFillStyle(ambient).setVisible(ambient !== 0xffffff);
    });
    const stopSky = gameBus.on("world:sky", (now) => {
      this.now = now;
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
      stopSky();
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

  override update(time: number, deltaMs: number): void {
    const { width } = this.scale;
    for (const cloud of [...this.farClouds, ...this.clouds]) {
      cloud.graphics.x += (cloud.speed * deltaMs) / 1000;
      if (cloud.graphics.x > width) cloud.graphics.x = -cloud.width;
    }
    const ramp = this.now?.ramp ?? "sky";
    if (ramp !== this.cloudRamp) {
      this.cloudRamp = ramp;
      CLOUDS.forEach((shape, i) => {
        const far = this.farClouds[i];
        const near = this.clouds[i];
        if (far) this.paintCloud(far.graphics, shape, true);
        if (near) this.paintCloud(near.graphics, shape, false);
      });
    }
    this.drawRegionBands();
    this.drawBands();
    this.drawNight(time);
  }

  /** The bands a region and the Blooms lay over the plain sky, as the world used to draw them. */
  private drawRegionBands(): void {
    const now = this.now;
    this.regionBands.clear();
    if (!now) return;
    const { width, height } = this.scale;
    for (const band of skyBands(now.blooms, now.ramp)) {
      const top = Math.floor(band.from * height);
      const bottom = Math.ceil(band.to * height);
      this.regionBands.fillStyle(numColor(band.color));
      this.regionBands.fillRect(0, top, width + 1, bottom - top);
    }
  }

  /** Sunrise and dusk (row 5): warm bands low in the sky that come and go with the hour. */
  private drawBands(): void {
    const now = this.now;
    this.bands.clear();
    if (!now || now.raining) return;
    const { width, height } = this.scale;
    const dawn = dawnShare(now.hour);
    const dusk = duskShare(now.hour);
    const share = Math.max(dawn, dusk);
    if (share <= 0) return;
    const tones = dawn > dusk ? ["petal_5", "glow_3", "warm_5"] : ["petal_4", "warm_4", "warm_3"];
    const step = Math.ceil(height / 4 / PIXEL) * PIXEL;
    tones.forEach((tone, i) => {
      this.bands.fillStyle(numColor(tone), share * (0.08 + i * 0.07));
      this.bands.fillRect(0, height - step * (3 - i), width, step);
    });
  }

  /**
   * The night sky (5.3): two layers of stars drifting with the camera at
   * their own share, tonight's constellations, the moon in its phase,
   * shooting stars (many in a shower) and the aurora in winter. It fades in
   * from 18:00 and out over the last hour of the night, and rain hides it.
   */
  private drawNight(timeMs: number): void {
    const now = this.now;
    const share = now && !now.raining ? nightShare(now.hour) : 0;
    this.night.clear();
    if (!now || share <= 0) {
      this.moon?.setVisible(false);
      this.aurora?.setVisible(false);
      for (const meteor of this.meteors) meteor.image.destroy();
      this.meteors = [];
      return;
    }
    const { width, height } = this.scale;
    const fieldW = Math.ceil(width / PIXEL);
    const fieldH = Math.ceil((height * 0.7) / PIXEL);
    const low = lightingLevel() === "low";
    const key = `${fieldW}x${fieldH}:${low}`;
    if (key !== this.starsFor) {
      this.starsFor = key;
      this.stars = [0, 1].map((layer) =>
        starField(layer, fieldW, fieldH, starCount(layer, fieldW, fieldH, low)),
      );
    }
    const still = !motionAllowed();
    const tones = ["sky_3", "sky_4", "glow_3"];
    this.stars.forEach((stars, layer) => {
      for (const star of stars) {
        if (!still && !twinkling(star, timeMs)) continue;
        const { x, y } = parallax(star, layer, now.scrollX, now.scrollY, fieldW, fieldH);
        // Fewer and fainter toward the horizon.
        const low = y / fieldH;
        if (low > 0.55 && (star.phaseMs >> 2) % 3 !== 0) continue;
        this.night.fillStyle(numColor(tones[star.tone] ?? "sky_4"), share * (1 - low * 0.6));
        this.night.fillRect(x * PIXEL, y * PIXEL, PIXEL, PIXEL);
      }
    });
    // Tonight's constellations: brighter stars with a small cross, so the shapes can be found.
    for (const shape of constellationStars(now.up, fieldW, fieldH)) {
      for (const point of shape.points) {
        const x = point.x * PIXEL;
        const y = point.y * PIXEL;
        this.night.fillStyle(numColor("glow_3"), share);
        this.night.fillRect(x, y, PIXEL, PIXEL);
        this.night.fillStyle(numColor("sky_4"), share * 0.6);
        this.night.fillRect(x - PIXEL, y, PIXEL, PIXEL);
        this.night.fillRect(x + PIXEL, y, PIXEL, PIXEL);
        this.night.fillRect(x, y - PIXEL, PIXEL, PIXEL);
        this.night.fillRect(x, y + PIXEL, PIXEL, PIXEL);
      }
    }
    if (!this.textures.exists(ATLAS)) return;
    const atlas = this.textures.get(ATLAS);
    // The moon crosses the sky through the night, in tonight's phase.
    if (atlas.has(`${MOON}#0`)) {
      this.moon ??= this.add.image(0, 0, ATLAS, `${MOON}#0`).setScale(PIXEL).setDepth(13);
      const across = Math.min(1, Math.max(0, (now.hour - 18) / 10));
      this.moon
        .setFrame(`${MOON}#${(now.phase - 1) % 8}`)
        .setPosition(
          Math.round((width * (0.15 + across * 0.7)) / PIXEL) * PIXEL,
          Math.round((height * (0.24 - Math.sin(across * Math.PI) * 0.12)) / PIXEL) * PIXEL,
        )
        .setAlpha(share)
        .setVisible(true);
    }
    // The winter aurora, high and translucent.
    if (now.winter && atlas.has(`${AURORA}#0`)) {
      this.aurora ??= this.add.image(0, 0, ATLAS, `${AURORA}#0`).setScale(PIXEL).setDepth(12);
      const frame = still ? `${AURORA}#0` : loopFrame(AURORA, timeMs);
      this.aurora
        .setFrame(frame)
        .setPosition(Math.round(width / 2 / PIXEL) * PIXEL, PIXEL * 2)
        .setOrigin(0.5, 0)
        .setAlpha(share * 0.7)
        .setVisible(true);
    } else this.aurora?.setVisible(false);
    // Shooting stars: one now and then, many in a shower. None with less motion asked for.
    const slot = Math.floor(timeMs / METEOR_SLOT_MS);
    if (!still && slot !== this.meteorSlot && atlas.has(`${METEOR}#0`)) {
      this.meteorSlot = slot;
      const at = meteorOf(slot, now.shower);
      if (at) {
        const image = this.add
          .image(Math.round(at.x * width), Math.round(at.y * height), ATLAS, `${METEOR}#0`)
          .setScale(PIXEL)
          .setDepth(12)
          .setAlpha(share);
        this.meteors.push({ image, startMs: timeMs });
      }
    }
    this.meteors = this.meteors.filter((meteor) => {
      const frame = effectFrame(METEOR, timeMs - meteor.startMs);
      if (!frame) {
        meteor.image.destroy();
        return false;
      }
      meteor.image.setFrame(frame);
      return true;
    });
  }

  /** Paints a cloud in the region's tones (row 5): far clouds a step darker and fainter. */
  private paintCloud(
    graphics: Phaser.GameObjects.Graphics,
    shape: readonly string[],
    far: boolean,
  ): void {
    graphics.clear();
    shape.forEach((row, y) => {
      [...row].forEach((char, x) => {
        if (char !== "#") return;
        // A soft shadow under the bottom row, lit from the top left like all Azalea art.
        const bottom = shape[y + 1]?.[x] !== "#";
        const tone = far ? (bottom ? "sky_2" : "sky_3") : bottom ? "sky_3" : "sky_4";
        graphics.fillStyle(numColor(inRegion(tone, this.cloudRamp)), far ? 0.7 : 1);
        const size = far ? PIXEL / 2 : PIXEL;
        graphics.fillRect(x * size, y * size, size, size);
      });
    });
  }

  private makeCloud(shape: readonly string[], index: number, far = false): Cloud {
    const graphics = this.add.graphics();
    this.paintCloud(graphics, shape, far);
    return {
      graphics,
      width: Math.max(...shape.map((row) => row.length)) * (far ? PIXEL / 2 : PIXEL),
      speed: far ? 2 + index : 6 + index * 3,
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

    this.farClouds.forEach((cloud, i) => {
      const snap = (value: number) => Math.round(value / PIXEL) * PIXEL;
      cloud.graphics.x = snap(((i + 0.2) / this.farClouds.length) * width);
      cloud.graphics.y = snap(height * (0.06 + i * 0.1));
    });
    this.clouds.forEach((cloud, i) => {
      const snap = (value: number) => Math.round(value / PIXEL) * PIXEL;
      cloud.graphics.x = snap(((i + 0.5) / this.clouds.length) * width - cloud.width / 2);
      cloud.graphics.y = snap(height * (0.12 + i * 0.16));
    });
  }
}

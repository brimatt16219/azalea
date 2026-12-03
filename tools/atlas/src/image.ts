import { mkdirSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { PNG } from "pngjs";
import type { Rgb } from "./palette";
import type { Image } from "./sprite";

export function createImage(width: number, height: number, fill?: Rgb): Image {
  const data = new Uint8Array(width * height * 4);
  if (fill) {
    for (let i = 0; i < width * height; i++) data.set([fill[0], fill[1], fill[2], 255], i * 4);
  }
  return { width, height, data };
}

/** Copies `source` onto `target` at x, y. Transparent pixels are skipped. */
export function blit(target: Image, source: Image, x: number, y: number): void {
  for (let sy = 0; sy < source.height; sy++) {
    for (let sx = 0; sx < source.width; sx++) {
      const from = (sy * source.width + sx) * 4;
      if (source.data[from + 3] === 0) continue;
      const tx = x + sx;
      const ty = y + sy;
      if (tx < 0 || ty < 0 || tx >= target.width || ty >= target.height) continue;
      target.data.set(source.data.subarray(from, from + 4), (ty * target.width + tx) * 4);
    }
  }
}

/** Integer nearest-neighbor scale. Sprites are never scaled by a fraction. */
export function scale(source: Image, factor: number): Image {
  const out = createImage(source.width * factor, source.height * factor);
  for (let y = 0; y < out.height; y++) {
    for (let x = 0; x < out.width; x++) {
      const from = (Math.floor(y / factor) * source.width + Math.floor(x / factor)) * 4;
      out.data.set(source.data.subarray(from, from + 4), (y * out.width + x) * 4);
    }
  }
  return out;
}

export function fillRect(image: Image, x: number, y: number, w: number, h: number, rgb: Rgb) {
  for (let py = y; py < y + h; py++) {
    for (let px = x; px < x + w; px++) {
      if (px < 0 || py < 0 || px >= image.width || py >= image.height) continue;
      image.data.set([rgb[0], rgb[1], rgb[2], 255], (py * image.width + px) * 4);
    }
  }
}

export function encodePng(image: Image): Buffer {
  const png = new PNG({ width: image.width, height: image.height });
  png.data.set(image.data);
  return PNG.sync.write(png, { colorType: 6 });
}

export function writePng(path: string, image: Image): void {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, encodePng(image));
}

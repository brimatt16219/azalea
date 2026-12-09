import type { AtlasPage } from "../atlas";
import { lookups } from "../net/WorldMirror";
import type { WorldLink } from "../net/WorldLink";
import { averageColor, mapSprite, shade, topOf, type Rgb } from "./islandMap";

/** Each sprite's mean color, read once from the atlas page, for the maps (issue #171, call 44). */
const colors = new Map<string, Rgb | null>();
let pixels: { data: Uint8ClampedArray; width: number } | null = null;
let reading: Promise<void> | null = null;

/** Whether the atlas page's pixels have been read. */
export const pageRead = (): boolean => pixels !== null;

export function readPage(page: AtlasPage): Promise<void> {
  reading ??= new Promise<void>((done) => {
    const image = new Image();
    image.onload = () => {
      const canvas = document.createElement("canvas");
      canvas.width = page.width;
      canvas.height = page.height;
      const context = canvas.getContext("2d");
      if (context) {
        context.drawImage(image, 0, 0);
        pixels = {
          data: context.getImageData(0, 0, page.width, page.height).data,
          width: page.width,
        };
      }
      done();
    };
    image.onerror = () => done();
    image.src = page.image;
  });
  return reading;
}

export function colorOf(page: AtlasPage, sprite: string): Rgb | null {
  const known = colors.get(sprite);
  if (known !== undefined) return known;
  const frame = page.frames[sprite] ?? page.frames[`${sprite}#0`];
  const color = frame && pixels ? averageColor(pixels.data, pixels.width, frame) : null;
  colors.set(sprite, color);
  return color;
}

/**
 * Copies the opaque pixels of part of an atlas frame into an image at whole
 * pixels (issue #249): a face cut from a head, a mark. Clipped to the image.
 * Returns false when the page has not been read or the frame is missing.
 */
export function blitFrame(
  target: ImageData,
  page: AtlasPage,
  name: string,
  crop: { x: number; y: number; w: number; h: number } | null,
  dx: number,
  dy: number,
): boolean {
  const frame = page.frames[name];
  if (!frame || !pixels) return false;
  const part = crop ?? { x: 0, y: 0, w: frame.w, h: frame.h };
  for (let y = 0; y < part.h; y++) {
    const ty = dy + y;
    if (ty < 0 || ty >= target.height) continue;
    for (let x = 0; x < part.w; x++) {
      const tx = dx + x;
      if (tx < 0 || tx >= target.width) continue;
      const from = ((frame.y + part.y + y) * pixels.width + frame.x + part.x + x) * 4;
      if ((pixels.data[from + 3] ?? 0) === 0) continue;
      const to = (ty * target.width + tx) * 4;
      target.data[to] = pixels.data[from] ?? 0;
      target.data[to + 1] = pixels.data[from + 1] ?? 0;
      target.data[to + 2] = pixels.data[from + 2] ?? 0;
      target.data[to + 3] = 255;
    }
  }
  return true;
}

/** Draws the zone's blocks, one pixel square per tile, from the mirror. */
export function draw(
  canvas: HTMLCanvasElement,
  link: WorldLink,
  page: AtlasPage,
  px: number,
): void {
  const { bounds, grid } = link.mirror;
  const context = canvas.getContext("2d");
  if (!bounds || !context) return;
  const w = bounds.maxX - bounds.minX + 1;
  const h = bounds.maxY - bounds.minY + 1;
  canvas.width = w * px;
  canvas.height = h * px;
  context.clearRect(0, 0, canvas.width, canvas.height);
  for (let y = bounds.minY; y <= bounds.maxY; y++) {
    for (let x = bounds.minX; x <= bounds.maxX; x++) {
      const top = topOf(grid, (block) => lookups.blockTable.defOf(block), x, y);
      if (!top) continue;
      const sprite = mapSprite(top.def);
      const color = sprite ? colorOf(page, sprite) : null;
      if (!color) continue;
      const [r, g, b] = shade(color, top.z);
      context.fillStyle = `rgb(${r},${g},${b})`;
      context.fillRect((x - bounds.minX) * px, (y - bounds.minY) * px, px, px);
    }
  }
}

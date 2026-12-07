import { PALETTE } from "@azalea/art";
import { describe, expect, test } from "vitest";
import {
  PHOTO_FILTERS,
  PHOTO_FRAMES,
  filterColor,
  filterPixels,
  frameInset,
  frameRects,
  photoName,
} from "./photo";

const palette = new Set(Object.values(PALETTE).map((hex) => hex.toLowerCase()));
const hexOf = ([r, g, b]: readonly [number, number, number]) =>
  `#${[r, g, b].map((n) => n.toString(16).padStart(2, "0")).join("")}`;

describe("photo mode (call 28, D-136)", () => {
  test("every filter maps any color onto the palette, one pixel at a time", () => {
    const samples: [number, number, number][] = [
      [0, 0, 0],
      [255, 255, 255],
      [120, 200, 80],
      [33, 60, 140],
      [250, 120, 30],
    ];
    for (const filter of PHOTO_FILTERS) {
      for (const color of samples) {
        expect(palette.has(hexOf(filterColor(filter, color))), `${filter} ${color}`).toBe(true);
      }
    }
  });

  test("warm leans warm and cool leans cool; sepia keeps light and dark apart", () => {
    // Over a spread of colors, warm ends redder than cool.
    let warm = 0;
    let cool = 0;
    for (let v = 0; v < 256; v += 32) {
      for (let w = 0; w < 256; w += 64) {
        const color: [number, number, number] = [v, w, 255 - v];
        const [wr, , wb] = filterColor("warm", color);
        const [cr, , cb] = filterColor("cool", color);
        warm += wr - wb;
        cool += cr - cb;
      }
    }
    expect(warm).toBeGreaterThan(cool);
    const dark = filterColor("sepia", [20, 20, 30]);
    const light = filterColor("sepia", [240, 240, 230]);
    expect(dark[0] + dark[1] + dark[2]).toBeLessThan(light[0] + light[1] + light[2]);
  });

  test("no filter leaves the picture as drawn; a filter keeps alpha and never mixes pixels", () => {
    const data = new Uint8ClampedArray([10, 200, 30, 255, 250, 250, 250, 128]);
    filterPixels(data, "none");
    expect([...data]).toEqual([10, 200, 30, 255, 250, 250, 250, 128]);
    filterPixels(data, "sepia");
    expect(data[3]).toBe(255);
    expect(data[7]).toBe(128);
    expect(palette.has(hexOf([data[0] ?? 0, data[1] ?? 0, data[2] ?? 0]))).toBe(true);
  });

  test("four frames; the cloud frame is deeper at the bottom, like a print", () => {
    expect(PHOTO_FRAMES).toHaveLength(4);
    expect(frameInset("none", 3)).toEqual({ side: 0, bottom: 0 });
    const wood = frameInset("wood", 2);
    expect(wood.bottom).toBe(wood.side);
    const cloud = frameInset("cloud", 2);
    expect(cloud.bottom).toBeGreaterThan(cloud.side);
    // The bands nest, and the last one ends where the picture begins.
    const rects = frameRects("cloud", 2, 400, 300);
    const last = rects.at(-1);
    const width = 1 * 2;
    expect(last && last.x + width).toBe(cloud.side);
    expect(last && last.y + last.h - (300 - cloud.bottom)).toBe(width);
  });

  test("a photo is named by the island's day and when it was taken", () => {
    expect(photoName(12, new Date(2026, 11, 7, 9, 5, 3))).toBe("azalea-day12-20261207-090503.png");
  });
});

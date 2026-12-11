import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { content } from "@azalea/content";
import { describe, expect, test, vi } from "vitest";
import { frameStyle, parseAtlas } from "./atlas";
import { createBus } from "./bus";
import { t } from "./i18n";
import { nextFocusIndex, padEdges, readPad, type PadLike } from "./input/gamepadFocus";
import { parseRoute, pathOf } from "./router";

describe("i18n", () => {
  test("returns the string for a key", () => {
    expect(t("app.name")).toBe("Azalea");
  });

  test("fills placeholders and leaves unknown ones visible", () => {
    expect(t("ui.dev.sprites.scale", { scale: 4 })).toBe("Size 4x");
    expect(t("ui.dev.sprites.scale")).toBe("Size {scale}x");
  });
});

describe("bus", () => {
  test("delivers events to subscribers until they unsubscribe", () => {
    const bus = createBus<{ ping: number }>();
    const handler = vi.fn();
    const off = bus.on("ping", handler);
    bus.emit("ping", 1);
    off();
    bus.emit("ping", 2);
    expect(handler.mock.calls).toEqual([[1]]);
  });

  test("a handler that unsubscribes during emit does not skip the next handler", () => {
    const bus = createBus<{ ping: number }>();
    const second = vi.fn();
    const off = bus.on("ping", () => off());
    bus.on("ping", second);
    bus.emit("ping", 1);
    expect(second).toHaveBeenCalledOnce();
  });

  test("emitting with no subscribers is fine", () => {
    expect(() => createBus<{ ping: number }>().emit("ping", 1)).not.toThrow();
  });
});

describe("router", () => {
  test.each([
    ["/", "title"],
    ["", "title"],
    ["/dev/sprites", "sprites"],
    ["/dev/sprites/", "sprites"],
    ["/dev/fight", "fight"],
    ["/nowhere", "title"],
  ])("%s shows the %s screen", (path, screen) => {
    expect(parseRoute(path).screen).toBe(screen);
  });

  test("routes map back to their paths", () => {
    expect(pathOf({ screen: "sprites" })).toBe("/dev/sprites");
    expect(pathOf({ screen: "fight" })).toBe("/dev/fight");
    expect(pathOf({ screen: "title" })).toBe("/");
  });

  test("world and invite links carry their ids", () => {
    const worldId = "0f8fad5b-d9cb-469f-a165-70867728950e";
    expect(parseRoute(`/world/${worldId.toUpperCase()}`)).toEqual({ screen: "world", worldId });
    expect(parseRoute("/world/not-an-id")).toEqual({ screen: "title" });
    expect(parseRoute("/join/abcd2345")).toEqual({ screen: "join", code: "ABCD2345" });
    expect(parseRoute("/join/has spaces")).toEqual({ screen: "title" });
    expect(parseRoute("/join/WAYTOOLONGCODE99")).toEqual({ screen: "title" });
  });

  test.each([
    { screen: "worlds" },
    { screen: "name" },
    { screen: "world", worldId: "0f8fad5b-d9cb-469f-a165-70867728950e" },
    { screen: "join", code: "ABCD2345" },
  ] as const)("$screen survives a round trip through its path", (route) => {
    expect(parseRoute(pathOf(route))).toEqual(route);
  });
});

describe("atlas", () => {
  const json = {
    frames: { "block.grass.top": { frame: { x: 1, y: 19, w: 16, h: 16 } } },
    meta: { image: "block.png", size: { w: 128, h: 64 }, scale: 1 },
  };

  test("reads the atlas written by art:build", () => {
    expect(parseAtlas(json, "/atlas")).toEqual({
      image: "/atlas/block.png",
      width: 128,
      height: 64,
      frames: { "block.grass.top": { x: 1, y: 19, w: 16, h: 16 } },
    });
  });

  test.each([
    ["nothing", null],
    ["no meta", { frames: {} }],
    [
      "a frame without numbers",
      { ...json, frames: { a: { frame: { x: "1", y: 0, w: 1, h: 1 } } } },
    ],
    ["a frame without a rect", { ...json, frames: { a: {} } }],
    ["a size that is not numeric", { ...json, meta: { image: "x.png", size: { w: "big", h: 1 } } }],
  ])("returns null for %s", (_name, bad) => {
    expect(parseAtlas(bad, "/atlas")).toBeNull();
  });

  test("frame style scales by whole numbers", () => {
    const page = parseAtlas(json, "/atlas");
    const frame = page?.frames["block.grass.top"];
    if (!page || !frame) throw new Error("fixture did not parse");
    expect(frameStyle(page, frame, 4)).toMatchObject({
      width: 64,
      height: 64,
      backgroundSize: "512px 256px",
      backgroundPosition: "-4px -76px",
    });
  });
});

describe("gamepad focus", () => {
  const pad = (buttons: number[] = [], axes: number[] = [0, 0]): PadLike => ({
    buttons: Array.from({ length: 16 }, (_, i) => ({ pressed: buttons.includes(i) })),
    axes,
  });

  test("d-pad and stick both move focus", () => {
    expect(readPad(pad([13])).direction).toBe("next");
    expect(readPad(pad([12])).direction).toBe("prev");
    expect(readPad(pad([15])).direction).toBe("next");
    expect(readPad(pad([], [0, -0.9])).direction).toBe("prev");
    expect(readPad(pad([], [0.2, 0.1])).direction).toBeNull();
  });

  test("opposite directions cancel out", () => {
    expect(readPad(pad([12, 13])).direction).toBeNull();
  });

  test("A confirms and B goes back", () => {
    expect(readPad(pad([0]))).toMatchObject({ confirm: true, back: false });
    expect(readPad(pad([1]))).toMatchObject({ confirm: false, back: true });
  });

  test("a held button acts once", () => {
    const idle = readPad(pad());
    const held = readPad(pad([0, 13]));
    expect(padEdges(idle, held)).toEqual({
      direction: "next",
      confirm: true,
      back: false,
      lookUp: false,
    });
    expect(padEdges(held, held)).toEqual({
      direction: null,
      confirm: false,
      back: false,
      lookUp: false,
    });
    // A click of the right stick asks about the thing in focus, once.
    expect(padEdges(idle, readPad(pad([11]))).lookUp).toBe(true);
  });

  test("a gamepad with missing buttons or axes reads as idle", () => {
    expect(readPad({ buttons: [], axes: [] })).toEqual({
      direction: null,
      confirm: false,
      back: false,
      lookUp: false,
    });
  });

  test("focus wraps around and starts sensibly when nothing is focused", () => {
    expect(nextFocusIndex(0, 3, "next")).toBe(1);
    expect(nextFocusIndex(2, 3, "next")).toBe(0);
    expect(nextFocusIndex(0, 3, "prev")).toBe(2);
    expect(nextFocusIndex(-1, 3, "next")).toBe(0);
    expect(nextFocusIndex(-1, 3, "prev")).toBe(2);
    expect(nextFocusIndex(0, 0, "next")).toBe(-1);
  });
});

describe("pixel art UI (D-048)", () => {
  const uiDir = join(import.meta.dirname, "ui");
  const sources = readdirSync(uiDir)
    .filter((name) => name.endsWith(".tsx"))
    .map((name) => ({ name, text: readFileSync(join(uiDir, name), "utf8") }));

  test.each([
    ["rounded corners", /\brounded\b/],
    ["soft shadows", /\bshadow-/],
    ["blur", /\bblur\b/],
    ["soft focus rings", /\bring-/],
    ["another font", /\bfont-(serif|mono|\[)/],
  ])("no screen uses %s", (_what, pattern) => {
    const offenders = sources.filter((source) => pattern.test(source.text)).map((s) => s.name);
    expect(offenders).toEqual([]);
  });

  test("every fluid's gauge band is a color of the locked palette (11.1)", () => {
    // From the palette itself: palette.css is written by art:build, which CI runs after the tests.
    const file = join(import.meta.dirname, "../../../packages/art/palette.json");
    const { ramps } = JSON.parse(readFileSync(file, "utf8")) as { ramps: Record<string, string[]> };
    const colors = new Set(
      Object.entries(ramps).flatMap(([ramp, tones]) => tones.map((_, i) => `${ramp}-${i + 1}`)),
    );
    for (const fluid of content.fluids) {
      expect(fluid.gauge, fluid.id).toBeDefined();
      expect(colors.has(fluid.gauge ?? ""), fluid.id).toBe(true);
    }
  });

  test("the one font is the pixel font", () => {
    const css = readFileSync(join(import.meta.dirname, "styles", "index.css"), "utf8");
    expect(css).toMatch(/--font-sans:\s*"Pixelify Sans Variable"/);
  });
});

/** Where one sprite frame sits inside its atlas page, in pixels. */
export interface FrameRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface AtlasPage {
  /** URL of the page image. */
  image: string;
  width: number;
  height: number;
  frames: Readonly<Record<string, FrameRect>>;
}

const isNumber = (value: unknown): value is number =>
  typeof value === "number" && Number.isFinite(value);
const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null;

/**
 * Reads the atlas JSON written by `pnpm art:build`. Returns null if the data
 * is not the shape we expect, so a bad file shows a friendly message instead
 * of crashing a screen.
 */
export function parseAtlas(json: unknown, baseUrl: string): AtlasPage | null {
  if (!isObject(json) || !isObject(json["frames"]) || !isObject(json["meta"])) return null;
  const { image, size } = json["meta"];
  if (typeof image !== "string" || !isObject(size)) return null;
  if (!isNumber(size["w"]) || !isNumber(size["h"])) return null;

  const frames: Record<string, FrameRect> = {};
  for (const [name, entry] of Object.entries(json["frames"])) {
    const rect = isObject(entry) ? entry["frame"] : undefined;
    if (!isObject(rect)) return null;
    const { x, y, w, h } = rect;
    if (!isNumber(x) || !isNumber(y) || !isNumber(w) || !isNumber(h)) return null;
    frames[name] = { x, y, w, h };
  }
  return { image: `${baseUrl}/${image}`, width: size["w"], height: size["h"], frames };
}

/** CSS that shows one frame of an atlas page at a whole-number scale. */
export function frameStyle(page: AtlasPage, frame: FrameRect, scale: number) {
  return {
    width: frame.w * scale,
    height: frame.h * scale,
    backgroundImage: `url(${page.image})`,
    backgroundSize: `${page.width * scale}px ${page.height * scale}px`,
    backgroundPosition: `-${frame.x * scale}px -${frame.y * scale}px`,
    backgroundRepeat: "no-repeat",
  } as const;
}

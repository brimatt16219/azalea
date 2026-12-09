import { balance } from "@azalea/content";

/** The whole step a picture this wide is shrunk by to be no wider than `maxWidth`. */
export function shrinkStep(
  width: number,
  maxWidth: number = balance.bugReports.screenshotMaxWidth,
): number {
  return Math.max(1, Math.ceil(width / maxWidth));
}

/** Bytes of the data a base64 string holds. */
export function base64Bytes(base64: string): number {
  const padding = base64.endsWith("==") ? 2 : base64.endsWith("=") ? 1 : 0;
  return (base64.length / 4) * 3 - padding;
}

const PREFIX = "data:image/png;base64,";

/**
 * The world canvas as a bug report's screenshot (issue 241): a PNG shrunk by
 * whole steps (pixel art stays crisp) until it is narrow enough and under the
 * size the server takes. Base64 without the data URL prefix, or null.
 */
export function encodeShot(shot: HTMLImageElement): string | null {
  for (let step = shrinkStep(shot.width); step <= 8; step++) {
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.floor(shot.width / step));
    canvas.height = Math.max(1, Math.floor(shot.height / step));
    const context = canvas.getContext("2d");
    if (!context) return null;
    context.imageSmoothingEnabled = false;
    context.drawImage(shot, 0, 0, canvas.width, canvas.height);
    const url = canvas.toDataURL("image/png");
    if (!url.startsWith(PREFIX)) return null;
    const png = url.slice(PREFIX.length);
    if (base64Bytes(png) <= balance.bugReports.screenshotMaxBytes) return png;
  }
  return null;
}

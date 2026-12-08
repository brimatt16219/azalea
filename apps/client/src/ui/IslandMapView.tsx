import { useEffect, useRef, useState } from "react";
import type { AtlasPage } from "../atlas";
import { t } from "../i18n";
import { lookups } from "../net/WorldMirror";
import type { WorldLink } from "../net/WorldLink";
import { averageColor, mapSprite, shade, tilePx, topOf, type Rgb } from "./islandMap";
import { useAtlas } from "./sprites";

/** The colors of friends' dots on the map, in turn (palette tones). */
const FRIEND_DOTS = ["bg-sky-2", "bg-petal-2", "bg-warm-2", "bg-water-2", "bg-grass-2"];

/** Each sprite's mean color, read once from the atlas page. */
const colors = new Map<string, Rgb | null>();
let pixels: { data: Uint8ClampedArray; width: number } | null = null;
let reading: Promise<void> | null = null;

function readPage(page: AtlasPage): Promise<void> {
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

function colorOf(page: AtlasPage, sprite: string): Rgb | null {
  const known = colors.get(sprite);
  if (known !== undefined) return known;
  const frame = page.frames[sprite] ?? page.frames[`${sprite}#0`];
  const color = frame && pixels ? averageColor(pixels.data, pixels.width, frame) : null;
  colors.set(sprite, color);
  return color;
}

/** Draws the zone's blocks, one pixel square per tile, from the mirror. */
function draw(canvas: HTMLCanvasElement, link: WorldLink, page: AtlasPage, px: number): void {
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

/**
 * A map of the island we are on (issue #171): its blocks as seen from above,
 * redrawn whenever one changes, with every player on it as a dot that moves.
 */
export function IslandMapView({ link }: { link: WorldLink }) {
  const page = useAtlas();
  const canvas = useRef<HTMLCanvasElement>(null);
  const [ready, setReady] = useState(pixels !== null);
  const [now, setNow] = useState(0);
  const bounds = link.mirror.bounds;
  const w = bounds ? bounds.maxX - bounds.minX + 1 : 0;
  const h = bounds ? bounds.maxY - bounds.minY + 1 : 0;
  const px = tilePx(w, h, Math.min(window.innerWidth - 48, 640), window.innerHeight * 0.6);

  useEffect(() => {
    if (page && !ready) void readPage(page).then(() => setReady(true));
  }, [page, ready]);

  // Redraw when blocks change, a little after the last change of a burst.
  useEffect(() => {
    if (!page || !ready) return;
    const paint = () => {
      if (canvas.current) draw(canvas.current, link, page, px);
    };
    paint();
    let timer: ReturnType<typeof setTimeout> | null = null;
    const off = link.mirror.onChange((change) => {
      if (change.kind !== "blocks" && change.kind !== "chunk" && change.kind !== "zone") return;
      if (timer === null) {
        timer = setTimeout(() => {
          timer = null;
          paint();
        }, 150);
      }
    });
    return () => {
      off();
      if (timer !== null) clearTimeout(timer);
    };
  }, [link, page, ready, px]);

  // Players move: look again four times a second.
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(timer);
  }, []);

  const players = [...(link.snapshot()?.players ?? [])].sort((a, b) =>
    a.sessionId === link.sessionId ? -1 : b.sessionId === link.sessionId ? 1 : 0,
  );
  const dotOf = (index: number, self: boolean) =>
    self ? "bg-glow-1" : (FRIEND_DOTS[(index - 1) % FRIEND_DOTS.length] ?? "bg-sky-2");

  if (!bounds) return <p className="mt-3 text-ink-2">{t("ui.map.none")}</p>;
  return (
    <>
      <p className="mt-2 text-sm text-ink-2">{t("ui.map.island")}</p>
      <div className="mt-2 max-w-full overflow-auto" data-now={now}>
        <div className="relative bg-ink-1" style={{ width: w * px, height: h * px }}>
          <canvas
            ref={canvas}
            role="img"
            aria-label={t("ui.map.title")}
            className="pixelated block"
            style={{ width: w * px, height: h * px }}
          />
          {players.map((player, index) => {
            const self = player.sessionId === link.sessionId;
            const size = Math.max(4, px + 2);
            return (
              <span
                key={player.sessionId}
                className={`absolute border-2 border-ink-1 ${dotOf(index, self)}`}
                style={{
                  left: (player.x - bounds.minX) * px - size / 2,
                  top: (player.y - bounds.minY) * px - size / 2,
                  width: size,
                  height: size,
                }}
              />
            );
          })}
        </div>
      </div>
      <ul className="mt-2 flex flex-wrap gap-3 text-sm">
        {players.map((player, index) => {
          const self = player.sessionId === link.sessionId;
          return (
            <li key={player.sessionId} className="flex items-center gap-1">
              <span
                className={`inline-block h-3 w-3 border-2 border-ink-1 ${dotOf(index, self)}`}
              />
              {self ? t("ui.map.you") : player.name}
            </li>
          );
        })}
      </ul>
    </>
  );
}

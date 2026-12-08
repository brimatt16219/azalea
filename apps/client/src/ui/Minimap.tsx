import { balance } from "@azalea/content";
import { FACINGS } from "@azalea/protocol";
import { useEffect, useRef, useState } from "react";
import { t } from "../i18n";
import { lookups } from "../net/WorldMirror";
import { usePlay, useWorldView } from "../services";
import { rememberZone } from "./atlasCache";
import { hasDungeonMap } from "./dungeonNotes";
import { shade, topOf, mapSprite } from "./islandMap";
import { colorOf, pageRead, readPage } from "./mapColors";
import { minimapCells, pinsOf } from "./pins";
import { Sprite, useAtlas } from "./sprites";

/** Screen pixels per cell on the minimap. */
const PX = 2;
const R = balance.minimap.radius;
const SIDE = (2 * R + 1) * PX;
const CELLS = minimapCells(R);

/** Palette tones for what the minimap marks (from the locked palette). */
const ME: readonly [number, number, number] = [0xfd, 0xf7, 0xcf];
const FRIEND: readonly [number, number, number] = [0x9c, 0xc4, 0xea];
const VILLAGER: readonly [number, number, number] = [0xf0, 0xa5, 0x3c];
const RIM: readonly [number, number, number] = [0x2a, 0x22, 0x38];

/**
 * The minimap (v0.6, call 44, 5.10): a round of the zone around us at a
 * pixel a cell, each cell its top block's color, friends and villagers as
 * dots, our facing as a mark, and pins. In a dungeon it shows only once its
 * map is found (D-171). A tap opens the atlas. It also keeps the zone's
 * picture for the atlas as chunks arrive.
 */
export function Minimap() {
  const link = useWorldView((state) => state.link);
  const dungeon = usePlay((state) => state.dungeon);
  const inventory = usePlay((state) => state.inventory);
  const pins = usePlay((state) => state.pins);
  const open = usePlay((state) => state.open);
  const page = useAtlas();
  const canvas = useRef<HTMLCanvasElement>(null);
  const [ready, setReady] = useState(pageRead());
  const [centre, setCentre] = useState<{ x: number; y: number } | null>(null);
  const hidden = dungeon !== null && !hasDungeonMap(dungeon, inventory);

  useEffect(() => {
    if (page && !ready) void readPage(page).then(() => setReady(true));
  }, [page, ready]);

  // Redrawn four times a second: we and everyone else move.
  useEffect(() => {
    if (!link || !page || !ready || hidden) return;
    const paint = () => {
      const context = canvas.current?.getContext("2d");
      const snapshot = link.snapshot();
      const me = snapshot?.players.find((one) => one.sessionId === link.sessionId);
      if (!context || !me) return;
      const cx = Math.floor(me.x);
      const cy = Math.floor(me.y);
      setCentre((was) => (was?.x === cx && was.y === cy ? was : { x: cx, y: cy }));
      const image = context.createImageData(SIDE, SIDE);
      const put = (dx: number, dy: number, rgb: readonly [number, number, number]) => {
        for (let py = 0; py < PX; py++) {
          for (let px = 0; px < PX; px++) {
            const at = (((dy + R) * PX + py) * SIDE + (dx + R) * PX + px) * 4;
            image.data[at] = rgb[0];
            image.data[at + 1] = rgb[1];
            image.data[at + 2] = rgb[2];
            image.data[at + 3] = 255;
          }
        }
      };
      const { grid } = link.mirror;
      for (const [dx, dy] of CELLS) {
        const top = topOf(grid, (block) => lookups.blockTable.defOf(block), cx + dx, cy + dy);
        const sprite = top ? mapSprite(top.def) : undefined;
        const color = sprite ? colorOf(page, sprite) : null;
        put(dx, dy, color && top ? shade(color, top.z) : RIM);
      }
      const mark = (x: number, y: number, rgb: readonly [number, number, number]) => {
        const dx = Math.floor(x) - cx;
        const dy = Math.floor(y) - cy;
        if (dx * dx + dy * dy <= R * R) put(dx, dy, rgb);
      };
      for (const villager of snapshot?.villagers ?? []) mark(villager.x, villager.y, VILLAGER);
      for (const player of snapshot?.players ?? []) {
        if (player !== me) mark(player.x, player.y, FRIEND);
      }
      // Ourselves, with a mark the way we face.
      put(0, 0, ME);
      const facing = FACINGS[me.facing] ?? "down";
      const [fx, fy] =
        facing === "up"
          ? [0, -1]
          : facing === "left"
            ? [-1, 0]
            : facing === "right"
              ? [1, 0]
              : [0, 1];
      put(fx, fy, ME);
      context.putImageData(image, 0, 0);
    };
    paint();
    const timer = setInterval(paint, 250);
    return () => clearInterval(timer);
  }, [link, page, ready, hidden]);

  // The atlas keeps the zone as it looked, a little after chunks or blocks stop arriving.
  useEffect(() => {
    if (!link || !page || !ready) return;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const off = link.mirror.onChange((change) => {
      if (change.kind !== "blocks" && change.kind !== "chunk" && change.kind !== "zone") return;
      if (timer !== null) clearTimeout(timer);
      timer = setTimeout(() => {
        timer = null;
        rememberZone(link, page);
      }, 3000);
    });
    return () => {
      off();
      if (timer !== null) clearTimeout(timer);
    };
  }, [link, page, ready]);

  if (!link || hidden) return null;
  const zone = link.mirror.zoneId;
  const near =
    centre && zone
      ? pinsOf(pins, zone).filter((pin) => {
          const dx = pin.x - centre.x;
          const dy = pin.y - centre.y;
          return dx * dx + dy * dy <= R * R;
        })
      : [];
  return (
    <button
      type="button"
      aria-label={t("ui.atlas.minimap")}
      className="pointer-events-auto relative block"
      style={{ width: SIDE, height: SIDE }}
      onClick={() => open({ kind: "map" })}
    >
      <canvas
        ref={canvas}
        width={SIDE}
        height={SIDE}
        className="pixelated block"
        style={{ width: SIDE, height: SIDE }}
      />
      {centre &&
        near.map((pin) => (
          <span
            key={pin.id}
            className="pointer-events-none absolute"
            style={{
              left: (pin.x - centre.x + R) * PX + PX / 2 - 4,
              top: (pin.y - centre.y + R) * PX + PX / 2 - 8,
            }}
          >
            <Sprite id={`ui.pin#${pin.icon}`} scale={1} />
          </span>
        ))}
    </button>
  );
}

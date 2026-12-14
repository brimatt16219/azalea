import { balance, content } from "@azalea/content";
import { buriedSpots } from "../game/treasure";
import { familiarSees } from "./golems";
import { CREATURE_ACTIONS } from "@azalea/protocol";
import { useEffect, useRef, useState } from "react";
import { calmSpots } from "../game/fightLooks";
import { villagerLook } from "../game/villagers";
import { t } from "../i18n";
import { lookups } from "../net/WorldMirror";
import { usePlay, useWorldView } from "../services";
import { minimapSize, onMinimapSize } from "../settings";
import { rememberZone } from "./atlasCache";
import { hasDungeonMap } from "./dungeonNotes";
import { shade, topOf, mapSprite } from "./islandMap";
import { blitFrame, colorOf, pageRead, readPage } from "./mapColors";
import {
  FACE_CROP,
  bossRoles,
  creatureMark,
  faceFrames,
  facingStep,
  markFrame,
  minimapPx,
  placeIcon,
} from "./minimapIcons";
import { minimapCells, pinsOf } from "./pins";
import { Sprite, useAtlas } from "./sprites";

const R = balance.minimap.radius;
const CELLS = minimapCells(R);
const HIDDEN = CREATURE_ACTIONS.indexOf("hidden");
const ROLES = bossRoles(content.dungeons);
/** Half a mark, in screen pixels (marks are 8x8). */
const MARK_HALF = 4;
const FACE_HALF = FACE_CROP.w / 2;

/** Palette tones the minimap draws itself (from the locked palette). */
const ME: readonly [number, number, number] = [0xfd, 0xf7, 0xcf];
const RIM: readonly [number, number, number] = [0x2a, 0x22, 0x38];

/**
 * The minimap (v0.6, call 44, 5.10; issue #249): a round of the zone around
 * us, each cell its top block's color, and over it every player and
 * villager as a face cut from their own head, mini-bosses and Keepers as
 * marks, our facing as a pointer, and pins. Players and bosses farther off
 * sit on the rim, pointing the way. Its size is a device setting (small,
 * medium, large or hidden). In a dungeon it shows only once its map is found
 * (D-171). A tap opens the atlas. It also keeps the zone's picture for the
 * atlas as chunks arrive.
 */
export function Minimap() {
  const link = useWorldView((state) => state.link);
  const dungeon = usePlay((state) => state.dungeon);
  const mapSight = usePlay((state) => familiarSees(state.familiar, "mapSight"));
  const inventory = usePlay((state) => state.inventory);
  const pins = usePlay((state) => state.pins);
  const treasureSight = usePlay((state) => familiarSees(state.familiar, "treasureSight"));
  const open = usePlay((state) => state.open);
  const page = useAtlas();
  const canvas = useRef<HTMLCanvasElement>(null);
  const [ready, setReady] = useState(pageRead());
  const [centre, setCentre] = useState<{ x: number; y: number } | null>(null);
  const [size, setSize] = useState(minimapSize);
  const px = minimapPx(size);
  const side = (2 * R + 1) * px;
  const hidden = px === 0 || (dungeon !== null && !hasDungeonMap(dungeon, inventory, mapSight));

  useEffect(() => onMinimapSize(setSize), []);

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
      if (!context || !me || !snapshot) return;
      const cx = Math.floor(me.x);
      const cy = Math.floor(me.y);
      setCentre((was) => (was?.x === cx && was.y === cy ? was : { x: cx, y: cy }));
      const image = context.createImageData(side, side);
      const dot = (x: number, y: number, rgb: readonly [number, number, number]) => {
        if (x < 0 || y < 0 || x >= side || y >= side) return;
        const at = (y * side + x) * 4;
        image.data[at] = rgb[0];
        image.data[at + 1] = rgb[1];
        image.data[at + 2] = rgb[2];
        image.data[at + 3] = 255;
      };
      const { grid } = link.mirror;
      for (const [dx, dy] of CELLS) {
        const top = topOf(grid, (block) => lookups.blockTable.defOf(block), cx + dx, cy + dy);
        const sprite = top ? mapSprite(top.def) : undefined;
        const color = sprite ? colorOf(page, sprite) : null;
        const rgb = color && top ? shade(color, top.z) : RIM;
        for (let py = 0; py < px; py++) {
          for (let qx = 0; qx < px; qx++) dot((dx + R) * px + qx, (dy + R) * px + py, rgb);
        }
      }
      // The middle of the map, in screen pixels.
      const mid = R * px + Math.floor(px / 2);
      /** A small wedge `half + 1` pixels from a point, pointing along (ux, uy). */
      const pointer = (x: number, y: number, ux: number, uy: number, half: number) => {
        const length = Math.hypot(ux, uy) || 1;
        const nx = ux / length;
        const ny = uy / length;
        for (let step = 0; step < 3; step++) {
          const along = half + 1 + step;
          const width = 2 - step;
          for (let side2 = -width; side2 <= width; side2++) {
            dot(
              Math.round(x + nx * along - ny * side2),
              Math.round(y + ny * along + nx * side2),
              ME,
            );
          }
        }
      };
      /** Places an icon `half` pixels across at a spot in the zone, or not at all. */
      const at = (wx: number, wy: number, half: number, clamp: boolean) => {
        const inset = Math.ceil((half + 4) / px);
        const spot = placeIcon(wx - me.x, wy - me.y, R, inset, clamp);
        if (!spot) return null;
        return {
          x: Math.round(mid + spot.x * px),
          y: Math.round(mid + spot.y * px),
          clamped: spot.clamped,
          ux: spot.x,
          uy: spot.y,
        };
      };
      const face = (frames: readonly string[], x: number, y: number) => {
        for (const frame of frames)
          blitFrame(image, page, frame, FACE_CROP, x - FACE_HALF, y - FACE_HALF);
      };

      for (const villager of snapshot.villagers) {
        const spot = at(villager.x, villager.y, FACE_HALF, false);
        if (spot) face(faceFrames(villagerLook(villager.id)), spot.x, spot.y);
      }
      const marks: { x: number; y: number; frame: string }[] = [];
      for (const calm of calmSpots(link.mirror.dungeon)) {
        marks.push({ x: calm.x, y: calm.y, frame: markFrame("friend") });
      }
      for (const creature of snapshot.creatures) {
        if (creature.action === HIDDEN) continue;
        const mark = creatureMark(lookups.creature(creature.def), ROLES);
        if (mark) marks.push({ x: creature.x, y: creature.y, frame: markFrame(mark) });
      }
      for (const mark of marks) {
        const spot = at(mark.x, mark.y, MARK_HALF, true);
        if (!spot) continue;
        blitFrame(image, page, mark.frame, null, spot.x - MARK_HALF, spot.y - MARK_HALF);
        if (spot.clamped) pointer(spot.x, spot.y, spot.ux, spot.uy, MARK_HALF);
      }
      for (const player of snapshot.players) {
        if (player === me) continue;
        const spot = at(player.x, player.y, FACE_HALF, true);
        if (!spot) continue;
        face(faceFrames(player), spot.x, spot.y);
        if (spot.clamped) pointer(spot.x, spot.y, spot.ux, spot.uy, FACE_HALF);
      }
      // Ourselves on top, with a pointer the way we face.
      face(faceFrames(me), mid, mid);
      const [fx, fy] = facingStep(me.facing);
      pointer(mid, mid, fx, fy, FACE_HALF);
      context.putImageData(image, 0, 0);
    };
    paint();
    const timer = setInterval(paint, 250);
    return () => clearInterval(timer);
  }, [link, page, ready, hidden, px, side]);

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
  // The scarab familiar shows buried treasure on the minimap (v0.9, 5.5).
  const buried = centre && treasureSight ? buriedSpots(link.mirror.skyChart, zone, null) : [];
  return (
    <button
      type="button"
      aria-label={t("ui.atlas.minimap")}
      className="pointer-events-auto relative block"
      style={{ width: side, height: side }}
      onClick={() => open({ kind: "map" })}
    >
      <canvas
        ref={canvas}
        width={side}
        height={side}
        className="pixelated block"
        style={{ width: side, height: side }}
      />
      {centre &&
        near.map((pin) => (
          <span
            key={pin.id}
            className="pointer-events-none absolute"
            style={{
              left: (pin.x - centre.x + R) * px + px / 2 - 4,
              top: (pin.y - centre.y + R) * px + px / 2 - 8,
            }}
          >
            <Sprite id={`ui.pin#${pin.icon}`} scale={1} />
          </span>
        ))}
      {centre &&
        buried.map(([x, y]) => (
          <span
            key={`treasure:${x},${y}`}
            className="pointer-events-none absolute"
            style={{
              left: (x - centre.x + R) * px + px / 2 - 4,
              top: (y - centre.y + R) * px + px / 2 - 8,
            }}
          >
            <Sprite id="ui.pin#2" scale={1} />
          </span>
        ))}
    </button>
  );
}

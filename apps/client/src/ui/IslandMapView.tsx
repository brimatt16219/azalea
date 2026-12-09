import type { MapPin } from "@azalea/protocol";
import { useEffect, useRef, useState, type MouseEvent } from "react";
import { t } from "../i18n";
import type { WorldLink } from "../net/WorldLink";
import { rememberZone, type ZoneImage } from "./atlasCache";
import { tilePx } from "./islandMap";
import { draw, pageRead, readPage } from "./mapColors";
import { CREATURE_ACTIONS } from "@azalea/protocol";
import { calmSpots } from "../game/fightLooks";
import { villagerLook } from "../game/villagers";
import { lookups } from "../net/WorldMirror";
import { Face } from "./Face";
import { FACE_CROP, bossRoles, creatureMark, markFrame } from "./minimapIcons";
import { content } from "@azalea/content";
import { Sprite, useAtlas } from "./sprites";

const HIDDEN = CREATURE_ACTIONS.indexOf("hidden");
const ROLES = bossRoles(content.dungeons);

interface Props {
  link: WorldLink;
  /** A zone this device saw before, shown from its picture; absent for the zone we are in. */
  seen?: ZoneImage | undefined;
  /** 1 to fit the screen, 2 for twice as close (5.10). */
  zoom?: 1 | 2;
  /** The pins of the zone shown, the world's and our own. */
  pins?: readonly MapPin[];
  /** The pin picked, drawn with a ring. */
  picked?: string | null;
  /** A cell picked on the map, to pin it (call 44). */
  onPick?: (cell: { x: number; y: number }) => void;
  onPickPin?: (pin: MapPin) => void;
}

/**
 * A map of a zone (issue #171, call 44): the zone we are in drawn live from
 * the mirror's blocks, with every player as a dot that moves, or a zone seen
 * before from the atlas's picture of it; pins over either.
 */
export function IslandMapView({
  link,
  seen,
  zoom = 1,
  pins = [],
  picked,
  onPick,
  onPickPin,
}: Props) {
  const page = useAtlas();
  const canvas = useRef<HTMLCanvasElement>(null);
  const [ready, setReady] = useState(pageRead());
  const [now, setNow] = useState(0);
  const bounds = seen?.bounds ?? link.mirror.bounds;
  const w = bounds ? bounds.maxX - bounds.minX + 1 : 0;
  const h = bounds ? bounds.maxY - bounds.minY + 1 : 0;
  const px = tilePx(w, h, Math.min(window.innerWidth - 48, 640), window.innerHeight * 0.55) * zoom;

  useEffect(() => {
    if (page && !ready) void readPage(page).then(() => setReady(true));
  }, [page, ready]);

  // Redraw when blocks change, a little after the last change of a burst.
  useEffect(() => {
    if (seen || !page || !ready) return;
    const paint = () => {
      if (canvas.current) draw(canvas.current, link, page, px);
      rememberZone(link, page);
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
  }, [link, page, ready, px, seen]);

  // Players move: look again four times a second.
  useEffect(() => {
    if (seen) return;
    const timer = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(timer);
  }, [seen]);

  const players = seen
    ? []
    : [...(link.snapshot()?.players ?? [])].sort((a, b) =>
        a.sessionId === link.sessionId ? -1 : b.sessionId === link.sessionId ? 1 : 0,
      );
  const snapshot = seen ? null : link.snapshot();
  const villagers = snapshot?.villagers ?? [];
  // Mini-bosses and Keepers, and the Keepers soothed here, as marks (issue #249).
  const marks = seen
    ? []
    : [
        ...calmSpots(link.mirror.dungeon).map((calm) => ({
          key: `calm:${calm.def}`,
          x: calm.x,
          y: calm.y,
          frame: markFrame("friend"),
        })),
        ...(snapshot?.creatures ?? []).flatMap((creature) => {
          const mark =
            creature.action === HIDDEN ? null : creatureMark(lookups.creature(creature.def), ROLES);
          return mark
            ? [{ key: creature.id, x: creature.x, y: creature.y, frame: markFrame(mark) }]
            : [];
        }),
      ];

  if (!bounds) return <p className="mt-3 text-ink-2">{t("ui.map.none")}</p>;
  const pick = (event: MouseEvent<HTMLDivElement>) => {
    if (!onPick) return;
    const box = event.currentTarget.getBoundingClientRect();
    const x = bounds.minX + Math.floor((event.clientX - box.left) / px);
    const y = bounds.minY + Math.floor((event.clientY - box.top) / px);
    onPick({ x, y });
  };
  const pinScale = px >= 6 ? 2 : 1;
  const faceScale = px >= 8 ? 2 : 1;
  return (
    <>
      <div className="mt-2 max-w-full overflow-auto" data-now={now}>
        <div
          className={`relative bg-ink-1 ${onPick ? "cursor-crosshair" : ""}`}
          style={{ width: w * px, height: h * px }}
          onClick={pick}
        >
          {seen ? (
            <img
              src={seen.url}
              alt={t("ui.map.title")}
              className="pixelated block"
              style={{ width: w * px, height: h * px }}
            />
          ) : (
            <canvas
              ref={canvas}
              role="img"
              aria-label={t("ui.map.title")}
              className="pixelated block"
              style={{ width: w * px, height: h * px }}
            />
          )}
          {villagers.map((villager) => (
            <Face
              key={`v:${villager.id}`}
              look={villagerLook(villager.id)}
              scale={faceScale}
              at={{
                left: (villager.x - bounds.minX) * px - (FACE_CROP.w * faceScale) / 2,
                top: (villager.y - bounds.minY) * px - (FACE_CROP.h * faceScale) / 2,
              }}
            />
          ))}
          {marks.map((mark) => (
            <span
              key={mark.key}
              className="pointer-events-none absolute"
              style={{
                left: (mark.x - bounds.minX) * px - 4 * faceScale,
                top: (mark.y - bounds.minY) * px - 4 * faceScale,
              }}
            >
              <Sprite id={mark.frame} scale={faceScale} />
            </span>
          ))}
          {players.map((player) => {
            const self = player.sessionId === link.sessionId;
            return (
              <Face
                key={player.sessionId}
                look={player}
                scale={faceScale}
                className={self ? "outline outline-2 outline-glow-1" : ""}
                at={{
                  left: (player.x - bounds.minX) * px - (FACE_CROP.w * faceScale) / 2,
                  top: (player.y - bounds.minY) * px - (FACE_CROP.h * faceScale) / 2,
                }}
              />
            );
          })}
          {pins.map((pin) => (
            <button
              key={pin.id}
              type="button"
              title={pin.label}
              aria-label={pin.label || t("ui.pins.unnamed")}
              className={`absolute p-0 ${pin.id === picked ? "outline outline-2 outline-glow-1" : ""}`}
              style={{
                left: (pin.x - bounds.minX + 0.5) * px - 4 * pinScale,
                top: (pin.y - bounds.minY + 0.5) * px - 8 * pinScale,
              }}
              onClick={(event) => {
                event.stopPropagation();
                onPickPin?.(pin);
              }}
            >
              <Sprite id={`ui.pin#${pin.icon}`} scale={pinScale} />
            </button>
          ))}
        </div>
      </div>
      {players.length > 0 && (
        <ul className="mt-2 flex flex-wrap gap-3 text-sm">
          {players.map((player) => {
            const self = player.sessionId === link.sessionId;
            return (
              <li key={player.sessionId} className="flex items-center gap-1">
                <Face look={player} scale={1} />
                {self ? t("ui.map.you") : player.name}
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}

import type { StringKey } from "@azalea/content";
import { familiarSees } from "./golems";
import { t } from "../i18n";
import { lookups } from "../net/WorldMirror";
import { usePlay, useWorldView } from "../services";
import { floorMap, hasDungeonMap } from "./dungeonNotes";
import { AtlasView } from "./AtlasView";
import { Sheet } from "./Sheet";

/** How many screen pixels a tile of the floor takes on the map. */
const TILE_PX = 4;

/**
 * The map of the dungeon floor we stand on (D-106, issue #180): once the
 * dungeon's map is found, every room as a box, the one we are in marked,
 * calm ones green, explored ones filled and the rest a dim outline.
 */
export function MapScreen() {
  const close = usePlay((state) => state.close);
  const dungeon = usePlay((state) => state.dungeon);
  const mapSight = usePlay((state) => familiarSees(state.familiar, "mapSight"));
  const inventory = usePlay((state) => state.inventory);
  const link = useWorldView((state) => state.link);
  const me = link?.snapshot()?.players.find((one) => one.sessionId === link.sessionId);
  const hasMap = hasDungeonMap(dungeon, inventory, mapSight);
  const map = floorMap(dungeon, me ? { x: me.x, y: me.y } : null, hasMap);
  const def = dungeon ? lookups.dungeon(dungeon.dungeon) : undefined;
  const floorName = map ? (def?.floors[map.floor]?.name as StringKey | undefined) : undefined;

  // Away from a dungeon, the map is of the island we are on (issue #171).
  if (!dungeon && link) {
    return (
      <Sheet title={t("ui.map.title")} onClose={close}>
        <AtlasView link={link} />
      </Sheet>
    );
  }
  return (
    <Sheet title={floorName ? t(floorName) : t("ui.map.title")} onClose={close}>
      {!map ? (
        <p className="mt-3 text-ink-2">{t("ui.map.none")}</p>
      ) : (
        <>
          <p className="mt-2 text-sm text-ink-2">{t("ui.map.whole")}</p>
          <div className="mt-2 max-w-full overflow-auto">
            <div
              role="img"
              aria-label={t("ui.map.title")}
              className="relative bg-ink-1"
              style={{ width: map.w * TILE_PX, height: map.h * TILE_PX }}
            >
              {map.rooms.map((room) => (
                <div
                  key={room.id}
                  className={`absolute border-2 ${
                    room.here
                      ? "border-glow-1 bg-petal-3"
                      : room.cleared || room.solved
                        ? "border-wood-2 bg-grass-3"
                        : room.explored
                          ? "border-wood-2 bg-stone-2"
                          : "border-dashed border-stone-2"
                  }`}
                  style={{
                    left: room.x * TILE_PX,
                    top: room.y * TILE_PX,
                    width: room.w * TILE_PX,
                    height: room.h * TILE_PX,
                  }}
                />
              ))}
            </div>
          </div>
          <ul className="mt-2 flex flex-wrap gap-3 text-sm">
            <li className="flex items-center gap-1">
              <span className="inline-block h-3 w-3 border-2 border-glow-1 bg-petal-3" />
              {t("ui.map.here")}
            </li>
            <li className="flex items-center gap-1">
              <span className="inline-block h-3 w-3 border-2 border-wood-2 bg-grass-3" />
              {t("ui.map.cleared")}
            </li>
            <li className="flex items-center gap-1">
              <span className="inline-block h-3 w-3 border-2 border-wood-2 bg-stone-2" />
              {t("ui.map.explored")}
            </li>
            <li className="flex items-center gap-1">
              <span className="inline-block h-3 w-3 border-2 border-dashed border-stone-2" />
              {t("ui.map.unknown")}
            </li>
          </ul>
        </>
      )}
    </Sheet>
  );
}

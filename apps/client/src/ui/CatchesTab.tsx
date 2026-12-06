import { content } from "@azalea/content";
import { t } from "../i18n";
import { usePlay } from "../services";
import { itemName } from "./ItemSlot";
import { Sprite } from "./sprites";

const frame = "px-frame bg-glow-3 [--frame:var(--color-wood-4)]";

/**
 * The catch log (11.1): every fish in content order, with the biggest one we
 * landed, and a silhouette for those not caught yet.
 */
export function CatchesTab() {
  const catches = usePlay((state) => state.catches);
  const caught = content.fish.filter((fish) => catches[fish.id] !== undefined).length;
  return (
    <>
      <p className="mt-3 font-bold">
        {t("ui.catch.count", { caught, total: content.fish.length })}
      </p>
      <ul className="mt-2 grid gap-1 sm:grid-cols-2">
        {content.fish.map((fish) => {
          const size = catches[fish.id];
          const known = size !== undefined;
          return (
            <li
              key={fish.id}
              className={`${frame} flex items-center gap-2 px-2 py-1`}
              data-known={known}
            >
              <Sprite id={fish.item} scale={2} className={known ? "" : "brightness-0 opacity-40"} />
              <div className="min-w-0 flex-1">
                <p className="font-bold break-words">{known ? itemName(fish.item) : "?"}</p>
                <p className="text-sm text-ink-2">
                  {known ? t("ui.catch.best", { size }) : t("ui.catch.unknown")}
                </p>
              </div>
            </li>
          );
        })}
      </ul>
    </>
  );
}

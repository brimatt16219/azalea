import { t } from "../i18n";
import { lookups } from "../net/WorldMirror";
import { usePlay } from "../services";
import { itemName } from "./ItemSlot";

const frame = "px-frame bg-glow-3 [--frame:var(--color-wood-4)]";

/**
 * The bar of something being made or filled (11.4). On the HUD, and in the
 * recipe lists too, since a screen covers the HUD while a craft runs.
 */
export function ActivityBar() {
  const activity = usePlay((state) => state.activity);
  const from = usePlay((state) => state.activityFromTick);
  const tick = usePlay((state) => state.tick);
  if (!activity) return null;
  const done = Math.min(1, Math.max(0, (tick - from) / Math.max(1, activity.endsAtTick - from)));
  const output =
    activity.kind === "craft" ? lookups.recipe(activity.recipe)?.outputs[0]?.item : undefined;
  return (
    <div role="status" className={`${frame} w-48 px-2 py-1 text-sm`}>
      <p>
        {output
          ? t("ui.hud.making", { name: itemName(output) })
          : t(activity.kind === "work" ? "ui.hud.working" : "ui.hud.filling")}
      </p>
      <div className="mt-1 h-[6px] bg-wood-2">
        <div className="h-full bg-leaf-3" style={{ width: `${Math.round(done * 100)}%` }} />
      </div>
    </div>
  );
}

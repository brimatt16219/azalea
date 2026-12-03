import { useEffect } from "react";
import { t } from "../i18n";
import { debugMode, useWorldView } from "../services";
import { Button } from "./controls";

/**
 * What sits over the world while playing. For now a way into the menu, and
 * the renderer numbers when asked for (?debug). The rest of the HUD comes
 * with the play step.
 */
export function WorldHud() {
  const setMenuOpen = useWorldView((state) => state.setMenuOpen);
  const stats = useWorldView((state) => state.stats);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.code === "Escape") setMenuOpen(true);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [setMenuOpen]);

  return (
    <div className="pointer-events-none fixed inset-0 p-[max(0.5rem,env(safe-area-inset-top))]">
      <div className="flex items-start justify-between gap-2">
        {debugMode && stats ? (
          <p role="status" className="px-frame bg-sky-4 px-2 py-1 [--frame:var(--color-wood-4)]">
            {t("ui.world.stats", { ...stats })}
          </p>
        ) : (
          <span />
        )}
        <Button className="pointer-events-auto" onClick={() => setMenuOpen(true)}>
          {t("ui.world.menu")}
        </Button>
      </div>
    </div>
  );
}

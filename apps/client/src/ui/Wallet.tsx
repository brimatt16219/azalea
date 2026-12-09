import { useEffect, useRef, useState } from "react";
import { t } from "../i18n";
import { usePlay } from "../services";
import { Sprite } from "./sprites";

/** How long a change of the wallet shows beside it. */
const CHANGE_MS = 1600;

/**
 * The wallet (D-080, issue #247): the Pels icon and how many we hold, on the
 * HUD and in the header of every screen that buys, sells or charges. A buy or
 * a sale shows as "+N" or "-N" beside it for a moment.
 */
export function Wallet() {
  const pels = usePlay((state) => state.pels);
  const before = useRef(pels);
  const [change, setChange] = useState<number | null>(null);
  useEffect(() => {
    const delta = pels - before.current;
    before.current = pels;
    if (delta === 0) return;
    setChange(delta);
    const timer = setTimeout(() => setChange(null), CHANGE_MS);
    return () => clearTimeout(timer);
  }, [pels]);
  return (
    <span
      className="px-frame flex shrink-0 items-center gap-1 bg-glow-3 px-2 py-1 text-sm [--frame:var(--color-wood-4)]"
      role="status"
      aria-label={t("ui.hud.pels", { pels })}
    >
      <Sprite id="ui.pels" scale={2} />
      {pels}
      {change !== null && (
        <span aria-hidden className={change > 0 ? "text-leaf-2" : "text-petal-2"}>
          {change > 0
            ? t("ui.wallet.gain", { pels: change })
            : t("ui.wallet.spend", { pels: -change })}
        </span>
      )}
    </span>
  );
}

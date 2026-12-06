import { balance } from "@azalea/content";
import { SIM_TICK_RATE, markerAt } from "@azalea/sim";
import { useEffect, useState } from "react";
import { t } from "../i18n";
import { usePlay } from "../services";

const frame = "px-frame bg-glow-3 [--frame:var(--color-wood-4)]";
const TICK_MS = 1000 / SIM_TICK_RATE;

/**
 * Our line while it is out (6.8): a word while waiting, a call on the bite,
 * and the reel bar while reeling. The marker is drawn where the host will
 * find it when a tap sent now arrives, so a slow connection still lines up.
 */
export function FishingBar() {
  const line = usePlay((state) => state.line);
  const rtt = usePlay((state) => state.rttMs);
  const [now, setNow] = useState(() => performance.now());
  const reeling = line?.state === "reeling" && line.pattern !== undefined;
  useEffect(() => {
    if (!reeling) return;
    let frameId = 0;
    const step = () => {
      setNow(performance.now());
      frameId = requestAnimationFrame(step);
    };
    frameId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frameId);
  }, [reeling]);
  if (!line) return null;
  if (line.state === "waiting") {
    return <p className={`${frame} px-2 py-1 text-sm`}>{t("ui.fishing.wait")}</p>;
  }
  if (line.state === "bite") {
    return (
      <p role="alert" className={`${frame} px-2 py-1 text-sm font-bold`}>
        {t("ui.fishing.bite")}
      </p>
    );
  }
  const { pattern } = line;
  if (!pattern) return null;
  const since =
    line.heardTick - (line.startTick ?? line.heardTick) + (now - line.heardAtMs + rtt()) / TICK_MS;
  const at = markerAt(pattern, since);
  return (
    <div role="status" className={`${frame} w-56 px-2 py-1 text-sm`}>
      <p>{t("ui.fishing.reel")}</p>
      <div className="relative mt-1 h-[10px] bg-wood-2">
        <div
          className="absolute inset-y-0 bg-leaf-3"
          style={{
            left: `${pattern.zoneFrom * 100}%`,
            width: `${(pattern.zoneTo - pattern.zoneFrom) * 100}%`,
          }}
        />
        <div
          className="absolute inset-y-[-2px] w-[4px] bg-ink-1"
          style={{ left: `calc(${at * 100}% - 2px)` }}
        />
      </div>
      <p className="mt-1">
        {t("ui.fishing.hits", { hits: pattern.hits, need: balance.fishing.reelHits })}
      </p>
    </div>
  );
}

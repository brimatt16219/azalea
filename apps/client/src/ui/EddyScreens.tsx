import { useEffect, useState } from "react";
import { t } from "../i18n";
import { usePlay } from "../services";
import { Button } from "./controls";
import { Sheet } from "./Sheet";
import { Sprite } from "./sprites";
import { boonText, depthRows, eddySecondsLeft } from "./eddy";

const card = "px-frame flex flex-col gap-1 bg-sky-4 px-3 py-2 [--frame:var(--color-wood-4)]";

/**
 * The whirl stone (5.10): the depths, each with what it pays, open up to one
 * past the Blooms done. Starting takes everyone in the stone's circle along,
 * and a run that is still gathering is joined instead.
 */
export function EddyScreen() {
  const close = usePlay((state) => state.close);
  const blooms = usePlay((state) => state.blooms);
  const eddyOp = usePlay((state) => state.eddyOp);
  return (
    <Sheet title={t("eddy.gale.name")} onClose={close}>
      <p className="mt-2 text-sm text-ink-2">{t("ui.eddy.text")}</p>
      <ul className="mt-3 flex flex-col gap-2">
        {depthRows(blooms).map((row) => (
          <li key={row.depth} className={card}>
            <p className="flex justify-between gap-2 font-bold">
              <span>{t("ui.eddy.depth", { depth: row.depth })}</span>
              <span className="tabular-nums">{t("ui.eddy.pays", { tokens: row.tokens })}</span>
            </p>
            {row.open ? (
              <Button onClick={() => eddyOp({ op: "start", depth: row.depth })}>
                {t("ui.eddy.start")}
              </Button>
            ) : (
              <p className="text-sm text-ink-2">{t("ui.eddy.opens", { n: row.opensAt })}</p>
            )}
          </li>
        ))}
      </ul>
    </Sheet>
  );
}

/**
 * A boon offer (5.10) as three cards, or as many as the depth shows. The run
 * goes on behind it: put off, the cards wait, and come back with the next wave.
 */
export function BoonScreen() {
  const close = usePlay((state) => state.close);
  const run = usePlay((state) => state.eddy);
  const eddyOp = usePlay((state) => state.eddyOp);
  const offer = run?.offers[0] ?? [];
  return (
    <Sheet title={t("ui.eddy.boonTitle")} onClose={close} closeLabel="ui.eddy.later">
      <p className="mt-2 text-sm text-ink-2">
        {t("ui.eddy.boonText", { left: run?.offers.length ?? 0 })}
      </p>
      <div className="mt-3 grid gap-2 sm:grid-cols-3" data-testid="boon-cards">
        {offer.map((id) => {
          const boon = boonText(id);
          if (!boon) return null;
          return (
            <Button
              key={id}
              className="flex flex-col items-center gap-1 px-2 py-3 text-center"
              onClick={() => eddyOp({ op: "boon", boon: id })}
            >
              <Sprite id={boon.icon} scale={2} />
              <span className="font-bold">{t(boon.name)}</span>
              <span className="text-sm">{t(boon.text)}</span>
            </Button>
          );
        })}
      </div>
    </Sheet>
  );
}

function useSecond(on: boolean): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!on) return;
    const timer = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(timer);
  }, [on]);
  return now;
}

/**
 * The Eddy HUD (5.10): the depth, the wave and its seconds, the tokens won
 * this run, the boons held, and a button back to an offer put off.
 */
export function EddyBar() {
  const run = usePlay((state) => state.eddy);
  const at = usePlay((state) => state.eddyAt);
  const open = usePlay((state) => state.open);
  const now = useSecond(run !== null);
  if (!run) return null;
  const sec = eddySecondsLeft(run, at, now);
  return (
    <div
      role="status"
      data-testid="eddy-bar"
      className="px-frame pointer-events-auto flex max-w-[16rem] flex-col items-end gap-0.5 bg-glow-3 px-2 py-0.5 [--frame:var(--color-wood-4)]"
    >
      <span className="font-bold">{t("ui.eddy.depth", { depth: run.depth })}</span>
      <span className="text-sm tabular-nums">
        {run.wave === 0
          ? t("ui.eddy.gathering", { sec })
          : t("ui.eddy.wave", { wave: run.wave, waves: run.waves, sec })}
      </span>
      <span className="text-sm tabular-nums">{t("ui.eddy.tokens", { tokens: run.tokens })}</span>
      {run.picked.length > 0 && (
        <span className="flex gap-0.5">
          {run.picked.map((id, index) => {
            const boon = boonText(id);
            return boon ? (
              <span key={index} title={t(boon.name)}>
                <Sprite id={boon.icon} scale={1} />
              </span>
            ) : null;
          })}
        </span>
      )}
      {run.offers.length > 0 && (
        <Button quiet onClick={() => open({ kind: "boons" })}>
          {t("ui.eddy.pick", { n: run.offers.length })}
        </Button>
      )}
    </div>
  );
}

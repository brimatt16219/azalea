import type { StringKey } from "@azalea/content";
import { plotKey } from "@azalea/sim";
import { useState } from "react";
import { t } from "../i18n";
import { lookups } from "../net/WorldMirror";
import { usePlay } from "../services";
import { Button, Waiting } from "./controls";
import { homeGrid, plotGrid, type PlotCell } from "./plots";
import { Sheet } from "./Sheet";
import { Sprite } from "./sprites";

const featureName = (id: string) => {
  const def = lookups.plotFeature(id);
  return def ? t(def.name as StringKey) : id;
};

/**
 * The plot picker (11.1): the 3x3 map of land plots, then the three
 * features offered for the one picked, then Raise. Every part is a button,
 * so a finger, a mouse and a gamepad all work it the same way.
 */
export function PlotScreen() {
  const panel = usePlay((state) => state.panel);
  const plots = usePlay((state) => state.plots);
  const offers = usePlay((state) => state.offers);
  const blooms = usePlay((state) => state.blooms);
  const buds = usePlay((state) => state.buds);
  const inventory = usePlay((state) => state.inventory);
  const close = usePlay((state) => state.close);
  const lookPlot = usePlay((state) => state.lookPlot);
  const raisePlot = usePlay((state) => state.raisePlot);
  const [picked, setPicked] = useState<{ at: string; feature: string } | null>(null);
  if (panel?.kind !== "plots") return null;

  const grid = homeGrid(blooms);
  const { cells, count, cap } = plotGrid(plots, blooms, grid, buds);
  const at = panel.at ? plotKey(panel.at.px, panel.at.py) : null;
  const offer = at ? offers[at] : undefined;
  const feature = picked && picked.at === at ? picked.feature : null;
  const seed = inventory[panel.slot];
  // Bram's service raises a plot for Pels, with no Land Seed (5.17).
  const hasSeed =
    panel.service !== undefined ||
    (seed !== null && seed !== undefined && lookups.item(seed.item)?.use?.kind === "plot");
  const full = count >= cap;

  return (
    <Sheet title={t("ui.plots.title")} onClose={close}>
      <p className="mt-2 text-ink-2">
        {t("ui.plots.count", { count, cap })}. {t(full ? "refuse.plotCap" : "ui.plots.hint")}
      </p>
      <div
        className="mx-auto mt-3 grid max-w-sm gap-2"
        style={{ gridTemplateColumns: `repeat(${grid}, minmax(0, 1fr))` }}
      >
        {cells.map((cell) => (
          <PlotButton
            key={plotKey(cell.px, cell.py)}
            cell={cell}
            chosen={at === plotKey(cell.px, cell.py)}
            onPick={() => lookPlot(cell.px, cell.py)}
          />
        ))}
      </div>

      {at &&
        (offer ? (
          <>
            <h2 className="mt-4 text-lg font-bold">{t("ui.plots.choose")}</h2>
            <div className="mt-2 grid gap-2 sm:grid-cols-3">
              {offer.map((id) => {
                const def = lookups.plotFeature(id);
                return (
                  <Button
                    key={id}
                    quiet
                    active={feature === id}
                    aria-label={`${featureName(id)}. ${def ? t(def.text as StringKey) : ""}`}
                    className="flex items-start gap-3 text-left sm:flex-col sm:items-center sm:text-center"
                    onClick={() => setPicked({ at, feature: id })}
                  >
                    {def && <Sprite id={def.icon} scale={3} />}
                    <span>
                      <span className="block">{featureName(id)}</span>
                      <span className="block text-sm font-normal text-ink-2">
                        {def ? t(def.text as StringKey) : ""}
                      </span>
                    </span>
                  </Button>
                );
              })}
            </div>
            <div className="mt-3 flex justify-end">
              <Button
                disabled={!feature || !hasSeed || full}
                onClick={() => feature && raisePlot(feature)}
              >
                {t("ui.plots.raise")}
              </Button>
            </div>
          </>
        ) : (
          <div className="mt-4">
            <Waiting message="ui.plots.looking" />
          </div>
        ))}
    </Sheet>
  );
}

function PlotButton({
  cell,
  chosen,
  onPick,
}: {
  cell: PlotCell;
  chosen: boolean;
  onPick: () => void;
}) {
  const icon = cell.feature ? lookups.plotFeature(cell.feature)?.icon : undefined;
  const label =
    cell.look === "home"
      ? t("ui.plots.home")
      : cell.look === "raised"
        ? cell.feature
          ? featureName(cell.feature)
          : t("ui.plots.raised")
        : cell.look === "open"
          ? t("ui.plots.open")
          : cell.look === "far"
            ? t("ui.plots.far")
            : t("refuse.plotCap");
  const land = cell.look === "home" || cell.look === "raised";
  return (
    <Button
      quiet={!land}
      active={chosen}
      disabled={cell.look !== "open"}
      aria-label={t("ui.plots.cell", { label, row: cell.py + 1, column: cell.px + 1 })}
      title={label}
      className={`flex aspect-square flex-col items-center justify-center gap-1 px-1 text-sm ${
        land ? "" : "opacity-80"
      }`}
      onClick={onPick}
    >
      {icon && <Sprite id={icon} scale={2} />}
      <span className={cell.look === "full" ? "sr-only" : "leading-tight"}>{label}</span>
      {cell.look === "open" && <span aria-hidden>+</span>}
    </Button>
  );
}

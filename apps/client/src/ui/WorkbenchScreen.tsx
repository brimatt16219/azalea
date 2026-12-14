import { balance, content, type RecipeDef, type StringKey } from "@azalea/content";
import { ProgramPanel } from "./GolemScreens";
import type { ItemStack } from "@azalea/protocol";
import { toolOf, toolStats } from "@azalea/sim";
import { t } from "../i18n";
import { lookups } from "../net/WorldMirror";
import { useState } from "react";
import { usePlay } from "../services";
import { Button } from "./controls";
import { CraftList, type TradeOffer } from "./CraftList";
import { itemName } from "./ItemSlot";
import { Sheet } from "./Sheet";
import { Sprite } from "./sprites";
import { ToolBench } from "./ToolBench";
import { FontPanel } from "./FontPanel";
import { ScribePanel } from "./SpellScreens";

/** Stations that mend tools: the workbench, and the anvil from the Forge on (6.3). */
const MENDS = new Set(["station.workbench", "station.anvil"]);

/** The workbench (11.4): its recipes with counts, and a row to mend each worn tool in the bag. */
export function WorkbenchScreen() {
  const panel = usePlay((state) => state.panel);
  const open = usePlay((state) => state.open);
  const station = panel?.kind === "workbench" ? panel.station : "station.workbench";
  const inventory = usePlay((state) => state.inventory);
  const repair = usePlay((state) => state.repair);
  const close = usePlay((state) => state.close);

  // Each repair item of the head's material brings back a quarter (6.3): this many make it whole.
  const worn = inventory.flatMap((stack, slot) => {
    const tool = toolOf(lookups, balance.tools, stack);
    const material = tool ? lookups.material(tool.parts.head) : undefined;
    if (!stack || !tool || !material) return [];
    const max = toolStats(lookups, balance.tools, tool).maxDurability;
    if (tool.durability >= max) return [];
    const per = Math.max(1, Math.round(balance.tools.repairPerItem * max));
    const count = Math.ceil((max - tool.durability) / per);
    return [{ stack, slot, cost: { item: material.repair, count } }];
  });

  const [tab, setTab] = useState<"forge" | "mend">("forge");
  const anvil = station === "station.anvil";

  return (
    <Sheet title={titleOf(station)} onClose={close} wallet={sellsFor(station)}>
      {station === "station.tool_bench" && <ToolBench />}
      {station === "station.font" && panel?.kind === "workbench" && <FontPanel cell={panel.cell} />}
      {/* The Scribe's Table composes spells (v0.9, 11.1). */}
      {station === "station.scribes_table" && <ScribePanel />}
      {/* Program cards are written there too (v0.9, call 37). */}
      {station === "station.scribes_table" && panel?.kind === "workbench" && panel.cell && (
        <ProgramPanel cell={panel.cell} />
      )}
      {/* The starlight altar also merges crystals (v0.9, 5.3). */}
      {station === "station.starlight_altar" && panel?.kind === "workbench" && panel.cell && (
        <Button
          className="mt-2"
          onClick={() => panel.cell && open({ kind: "crystals", cell: panel.cell, op: "merge" })}
        >
          {t("ui.station.crystals")}
        </Button>
      )}
      {/* The anvil forges and mends (11.1). Reworking comes with the hammer minigame (stage D). */}
      {anvil && (
        <div role="group" className="mb-3 flex gap-2">
          {(["forge", "mend"] as const).map((one) => (
            <Button key={one} active={tab === one} onClick={() => setTab(one)}>
              {t(one === "forge" ? "ui.anvil.forge" : "ui.anvil.mend")}
            </Button>
          ))}
        </div>
      )}
      {caravanAt(station) ? (
        <CaravanList station={station} />
      ) : (
        (!anvil || tab === "forge") && <CraftList station={station} />
      )}
      {MENDS.has(station) && (!anvil || tab === "mend") && <Repairs worn={worn} repair={repair} />}
    </Sheet>
  );
}

/** A station with a price in Pels (a stall, the caravan) shows the wallet (issue #247). */
function sellsFor(station: string): boolean {
  return (
    caravanAt(station) !== undefined ||
    content.recipes.some((recipe) => recipe.station === station && (recipe.pels ?? 0) > 0)
  );
}

/** The name of the thing that is the station, or the workbench's plain title. */
function titleOf(station: string): string {
  if (station === "station.workbench") return t("ui.craft.title");
  const caravan = caravanAt(station);
  if (caravan) return t(caravan.name as StringKey);
  const def = content.tileEntities.find((one) =>
    one.components.some((c) => c.kind === "processor" && c.station === station),
  );
  return def ? t(def.name as StringKey) : t("ui.craft.title");
}

/** Mending worn tools, which only a workbench does. */
function Repairs({
  worn,
  repair,
}: {
  worn: { stack: ItemStack; slot: number; cost: { item: string; count: number } }[];
  repair: (slot: number) => void;
}) {
  return (
    <>
      <h2 className="mt-4 text-lg font-bold">{t("ui.craft.repairs")}</h2>
      {worn.length === 0 && <p className="mt-1 text-ink-2">{t("ui.craft.nothingWorn")}</p>}
      <ul className="mt-2 flex flex-col gap-2">
        {worn.map(({ stack, slot, cost }) => (
          <li
            key={slot}
            className="px-frame flex flex-wrap items-center gap-3 bg-sky-4 px-3 py-2 [--frame:var(--color-wood-4)]"
          >
            <Sprite id={stack.item} scale={2} />
            <p className="min-w-0 flex-1 text-sm break-words">
              {t("ui.craft.gives", { count: cost.count, name: itemName(cost.item) })}
            </p>
            <Button onClick={() => repair(slot)}>
              {t("ui.craft.repair", { name: itemName(stack.item) })}
            </Button>
          </li>
        ))}
      </ul>
    </>
  );
}

/** The caravan that trades at a station, if one does (5.4). */
function caravanAt(station: string) {
  return content.caravans.find((one) => one.station === station);
}

/**
 * The sky caravan's stall (5.4): today's stock, each once a day, between its
 * hours. On a day it is away the dock says so, and when it comes next.
 */
function CaravanList({ station }: { station: string }) {
  const caravan = usePlay((state) => state.caravan);
  const sky = usePlay((state) => state.sky);
  const def = caravanAt(station);
  if (!def) return null;
  const hour = balance.time.dayStartHour + Math.floor(sky.minute / 60);
  if (!caravan || caravan.id !== def.id) {
    return <p className="mt-2 text-ink-2">{t("ui.caravan.away", { days: def.days.join(", ") })}</p>;
  }
  if (hour < def.from || hour >= def.to) {
    return (
      <p className="mt-2 text-ink-2">{t("ui.caravan.hours", { from: def.from, to: def.to })}</p>
    );
  }
  const offers = new Map<string, TradeOffer>(
    caravan.trades.flatMap((id) => {
      const all: readonly RecipeDef[] = content.recipes;
      const recipe = all.find((one) => one.id === id);
      return recipe
        ? [[id, { left: recipe.dailyLimit ?? 1, pels: recipe.pels ?? 0, hearts: 0 }] as const]
        : [];
    }),
  );
  return (
    <>
      <p className="mt-1 text-sm text-ink-2">{t("ui.caravan.text")}</p>
      <CraftList station={station} offers={offers} />
    </>
  );
}

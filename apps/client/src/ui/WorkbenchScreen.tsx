import { content, type StringKey } from "@azalea/content";
import type { ItemStack } from "@azalea/protocol";
import { t } from "../i18n";
import { lookups } from "../net/WorldMirror";
import { usePlay } from "../services";
import { Button } from "./controls";
import { CraftList } from "./CraftList";
import { itemName } from "./ItemSlot";
import { Sheet } from "./Sheet";
import { Sprite } from "./sprites";

/** The workbench (11.4): its recipes with counts, and a row to mend each worn tool in the bag. */
export function WorkbenchScreen() {
  const panel = usePlay((state) => state.panel);
  const station = panel?.kind === "workbench" ? panel.station : "station.workbench";
  const inventory = usePlay((state) => state.inventory);
  const repair = usePlay((state) => state.repair);
  const close = usePlay((state) => state.close);

  const worn = inventory.flatMap((stack, slot) => {
    const tool = stack ? lookups.item(stack.item)?.tool : undefined;
    if (!stack || !tool?.repair || !stack.inst || !("durability" in stack.inst)) return [];
    return stack.inst.durability < tool.durability ? [{ stack, slot, cost: tool.repair }] : [];
  });

  return (
    <Sheet title={titleOf(station)} onClose={close}>
      <CraftList station={station} />
      {station === "station.workbench" && <Repairs worn={worn} repair={repair} />}
    </Sheet>
  );
}

/** The name of the thing that is the station, or the workbench's plain title. */
function titleOf(station: string): string {
  if (station === "station.workbench") return t("ui.craft.title");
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

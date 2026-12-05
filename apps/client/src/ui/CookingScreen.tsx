import type { StringKey } from "@azalea/content";
import { componentOf } from "@azalea/sim";
import { useState } from "react";
import { t } from "../i18n";
import { lookups } from "../net/WorldMirror";
import { usePlay } from "../services";
import { bagOrder } from "./bagOrder";
import { needsText, previewMix, type MixPreview } from "./cooking";
import { Button } from "./controls";
import { ItemSlot, itemName } from "./ItemSlot";
import { Sheet } from "./Sheet";
import { Sprite } from "./sprites";

const frame = "px-frame bg-glow-3 [--frame:var(--color-wood-4)]";

/** "Makes: Turnip soup", or what to do to make anything at all. */
function previewLine(preview: MixPreview): string {
  switch (preview.kind) {
    case "empty":
      return t("ui.cook.empty");
    case "notFood":
      return t("ui.cook.notFood");
    case "ready":
      return t("ui.cook.waiting");
    case "named":
      return t("ui.cook.makes", {
        name: preview.known ? itemName(preview.dish) : t("ui.cook.new"),
      });
    case "plain":
      return t("ui.cook.makes", { name: preview.name });
  }
}

/** The bar of a dish on its way. */
function CookingBar({ fromTick, doneAtTick }: { fromTick: number; doneAtTick: number }) {
  const tick = usePlay((state) => state.tick);
  const done = Math.min(1, Math.max(0, (tick - fromTick) / Math.max(1, doneAtTick - fromTick)));
  return (
    <div role="status" className={`${frame} w-48 px-2 py-1 text-sm`}>
      <p>{t("ui.cook.cooking")}</p>
      <div className="mt-1 h-[6px] bg-wood-2">
        <div className="h-full bg-leaf-3" style={{ width: `${Math.round(done * 100)}%` }} />
      </div>
    </div>
  );
}

/**
 * A cooking station (11.4): five slots, a Cook button and what the mix will
 * make. In a kitchen, a second tab lists the recipes we know with what is
 * missing for each. Picking a thing sends it across, as in a chest, so it
 * works the same with a finger, a mouse and a gamepad.
 */
export function CookingScreen() {
  const inventory = usePlay((state) => state.inventory);
  const container = usePlay((state) => state.container);
  const def = usePlay((state) => state.containerDef);
  const cookbook = usePlay((state) => state.cookbook);
  const kitchen = usePlay((state) => state.kitchen);
  const cooking = usePlay((state) => state.cooking);
  const move = usePlay((state) => state.move);
  const cook = usePlay((state) => state.cook);
  const kitchenCook = usePlay((state) => state.kitchenCook);
  const close = usePlay((state) => state.close);
  const [tab, setTab] = useState<"hand" | "kitchen">("hand");
  const entityDef = def ? lookups.tileEntityDef(def) : undefined;
  const station = componentOf(entityDef, "cooking");
  if (!container || !station) return null;

  const preview = previewMix(container.slots, station.station, station.plain, cookbook);
  const busy = cooking !== null;
  const canCook = !busy && (preview.kind === "named" || preview.kind === "plain");
  const grid = "mt-2 grid grid-cols-6 justify-items-center gap-y-1 sm:grid-cols-9";
  const showKitchen = kitchen !== null && tab === "kitchen";

  const hand = (
    <>
      <div className="mt-3 flex flex-wrap justify-center gap-1">
        {container.slots.map((stack, slot) => (
          <ItemSlot
            key={slot}
            index={slot + 1}
            scale={2}
            stack={stack}
            chosen={false}
            onPick={() => stack && move({ c: "container", slot }, { c: "inv", slot: -1 })}
          />
        ))}
      </div>
      <div className="mt-2 flex min-h-11 flex-wrap items-center justify-center gap-3">
        {cooking ? (
          <CookingBar {...cooking} />
        ) : (
          <>
            <p className="min-w-0 flex-1 text-center break-words" data-testid="cook-preview">
              {previewLine(preview)}
            </p>
            <Button disabled={!canCook} onClick={cook}>
              {t("ui.cook.cook")}
            </Button>
          </>
        )}
      </div>
      {station.needsHeat && (
        <p className="text-center text-sm text-ink-2">{t("ui.cook.needsHeat")}</p>
      )}
      <h2 className="mt-4 text-lg font-bold">{t("ui.chest.yours")}</h2>
      <div className={grid}>
        {bagOrder(inventory.length).map((slot) => (
          <ItemSlot
            key={slot}
            index={slot + 1}
            scale={2}
            stack={inventory[slot] ?? null}
            chosen={false}
            onPick={() => inventory[slot] && move({ c: "inv", slot }, { c: "container", slot: -1 })}
          />
        ))}
      </div>
      <p className="mt-2 text-ink-2">{t("ui.chest.quickHint")}</p>
    </>
  );

  const known = (
    <>
      <p className="mt-3 text-ink-2">{t("ui.cook.kitchenHint")}</p>
      {kitchen && kitchen.can.length === 0 && <p className="mt-2">{t("ui.cook.kitchenNone")}</p>}
      <ul className="mt-2 flex flex-col gap-2">
        {kitchen?.can.map(({ recipeId, missing }) => {
          const recipe = lookups.cookRecipe(recipeId);
          if (!recipe) return null;
          return (
            <li key={recipeId} className={`${frame} flex flex-wrap items-center gap-3 px-2 py-1`}>
              <Sprite id={recipe.dish} scale={2} />
              <div className="min-w-0 flex-1">
                <p className="font-bold">{itemName(recipe.dish)}</p>
                <p className={`text-sm ${missing.length > 0 ? "text-ink-2" : ""}`}>
                  {missing.length > 0
                    ? t("ui.cook.missing", { list: needsText(missing) })
                    : t("ui.cook.ready")}
                </p>
              </div>
              <Button disabled={busy || missing.length > 0} onClick={() => kitchenCook(recipeId)}>
                {t("ui.cook.cook")}
              </Button>
            </li>
          );
        })}
      </ul>
      {cooking && (
        <div className="mt-2 flex justify-center">
          <CookingBar {...cooking} />
        </div>
      )}
    </>
  );

  return (
    <Sheet title={t((entityDef?.name ?? "ui.chest.title") as StringKey)} onClose={close}>
      {kitchen && (
        <div className="mt-3 flex gap-2">
          {(["hand", "kitchen"] as const).map((id) => (
            <Button key={id} quiet active={tab === id} onClick={() => setTab(id)}>
              {t(`ui.cook.tab.${id}`)}
            </Button>
          ))}
        </div>
      )}
      {showKitchen ? known : hand}
    </Sheet>
  );
}

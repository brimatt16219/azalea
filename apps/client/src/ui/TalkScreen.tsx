import { en, type StringKey } from "@azalea/content";
import { t } from "../i18n";
import { lookups } from "../net/WorldMirror";
import { usePlay } from "../services";
import { bagOrder } from "./bagOrder";
import { Button } from "./controls";
import { salePrice } from "./crate";
import { ItemSlot } from "./ItemSlot";
import { CraftList } from "./CraftList";
import { Sheet } from "./Sheet";

/** A villager's name and what they do, as one title. */
function nameOf(villager: string): { name: string; role: string } {
  const def = lookups.villager(villager);
  if (!def) return { name: villager, role: "" };
  return { name: t(def.name as StringKey), role: t(def.role as StringKey) };
}

/** What a villager said, and what their home lacks if anything (6.11). */
export function TalkScreen() {
  const panel = usePlay((state) => state.panel);
  const close = usePlay((state) => state.close);
  const trade = usePlay((state) => state.trade);
  const sellMenu = usePlay((state) => state.sellMenu);
  if (panel?.kind !== "talk") return null;
  const { villager, line, missing, trades } = panel.talk;
  const { name, role } = nameOf(villager);
  const said = Object.hasOwn(en, line) ? t(line as StringKey) : "";

  return (
    <Sheet title={role ? t("ui.talk.title", { name, role }) : name} onClose={close}>
      <p className="px-frame mt-1 bg-sky-4 px-3 py-2 text-lg [--frame:var(--color-wood-4)]">
        {said}
      </p>
      {missing.length > 0 && (
        <>
          <p className="mt-3">{t("ui.talk.missing")}</p>
          <ul className="mt-1 list-inside list-disc">
            {missing.map((problem) => (
              <li key={problem}>{t(`ui.talk.room.${problem}`)}</li>
            ))}
          </ul>
        </>
      )}
      {(trades.length > 0 || buyer(villager)) && (
        <div className="mt-4 flex justify-end gap-2">
          {buyer(villager) && (
            <Button quiet onClick={sellMenu}>
              {t("ui.talk.sell")}
            </Button>
          )}
          {trades.length > 0 && (
            <Button autoFocus onClick={trade}>
              {t("ui.talk.trade")}
            </Button>
          )}
        </div>
      )}
    </Sheet>
  );
}

/** A villager's trades: recipes at their station, each with a daily limit (D-055). */
export function TradeScreen() {
  const panel = usePlay((state) => state.panel);
  const close = usePlay((state) => state.close);
  if (panel?.kind !== "trade") return null;
  const { villager, trades } = panel.talk;
  const station = lookups.villager(villager)?.station ?? "";
  const left = new Map(trades.map((trade) => [trade.recipeId, trade.left]));

  return (
    <Sheet title={t("ui.trade.title", { name: nameOf(villager).name })} onClose={close}>
      {trades.length === 0 ? (
        <p className="mt-2 text-ink-2">{t("ui.trade.none")}</p>
      ) : (
        <CraftList station={station} left={left} />
      )}
    </Sheet>
  );
}

/** True when a villager buys things from the bag (5.10). */
function buyer(villager: string): boolean {
  return lookups.villager(villager)?.buys !== undefined;
}

/** Whether a villager wants an item: by id or by tag. */
function wants(villager: string, item: string): boolean {
  const buys = lookups.villager(villager)?.buys;
  if (!buys) return false;
  const tags = lookups.item(item)?.tags ?? [];
  return buys.refs.some((ref) => ("item" in ref ? ref.item === item : tags.includes(ref.tag)));
}

/** Selling to a villager (5.10): what they want from the bag, one at a time, up to a few a day. */
export function SellScreen() {
  const panel = usePlay((state) => state.panel);
  const inventory = usePlay((state) => state.inventory);
  const close = usePlay((state) => state.close);
  const sellTo = usePlay((state) => state.sellTo);
  const trade = usePlay((state) => state.trade);
  if (panel?.kind !== "sell") return null;
  const { villager, buysLeft, trades } = panel.talk;
  const wanted = bagOrder(inventory.length).filter((slot) => {
    const stack = inventory[slot];
    return stack != null && wants(villager, stack.item) && salePrice(stack) !== undefined;
  });

  return (
    <Sheet title={t("ui.trade.title", { name: nameOf(villager).name })} onClose={close}>
      <p className="mt-1" role="status">
        {buysLeft > 0 ? t("ui.sell.left", { count: buysLeft }) : t("ui.sell.full")}
      </p>
      {wanted.length === 0 ? (
        <p className="mt-2 text-ink-2">{t("ui.sell.nothing")}</p>
      ) : (
        <>
          <p className="mt-2 text-ink-2">{t("ui.sell.hint")}</p>
          <ul className="mt-2 flex flex-col gap-1">
            {wanted.map((slot) => {
              const stack = inventory[slot];
              if (!stack) return null;
              return (
                <li key={slot} className="flex items-center gap-2">
                  <ItemSlot
                    index={slot + 1}
                    scale={2}
                    stack={stack}
                    onPick={() => {
                      if (buysLeft > 0) sellTo(slot, 1);
                    }}
                  />
                  <span>{t("ui.sell.price", { pels: salePrice(stack) ?? 0 })}</span>
                </li>
              );
            })}
          </ul>
        </>
      )}
      {trades.length > 0 && (
        <div className="mt-4 flex justify-end">
          <Button quiet onClick={trade}>
            {t("ui.talk.buy")}
          </Button>
        </div>
      )}
    </Sheet>
  );
}

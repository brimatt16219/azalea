import { gearKindsOf, type StringKey } from "@azalea/content";
import type { ItemStack } from "@azalea/protocol";
import { t } from "../i18n";
import { lookups } from "../net/WorldMirror";
import { usePlay } from "../services";
import type { SlotRef } from "../stores/play";
import { bagOrder } from "./bagOrder";
import { Button } from "./controls";
import { enchantLabel, gearLines } from "./gear";
import { ItemSlot, itemName } from "./ItemSlot";
import { offerCosts } from "./lectern";
import { stackLabel } from "./quality";
import { Sheet } from "./Sheet";

const frame = "px-frame bg-glow-3 [--frame:var(--color-sky-1)]";

/**
 * The Enchanting Lectern (v0.7, 5.7, 11.1, D-264): the thing resting on it,
 * the shelves' power and the level they allow, and the offers with what each
 * costs and what we carry of it. Pick a piece of gear in the bag to lay it on
 * the lectern, pick the lectern's slot to take it back. The host works every
 * offer out again when one is taken.
 */
export function LecternScreen() {
  const container = usePlay((state) => state.container);
  const told = usePlay((state) => state.lectern);
  const inventory = usePlay((state) => state.inventory);
  const move = usePlay((state) => state.move);
  const enchant = usePlay((state) => state.enchant);
  const putPage = usePlay((state) => state.putPage);
  const close = usePlay((state) => state.close);
  if (!container) return null;
  const resting = container.slots[0] ?? null;
  const same =
    told !== null && told.x === container.x && told.y === container.y && told.z === container.z;
  const offers = same && resting ? told.offers : [];
  const held = (resting?.inst && "gear" in resting.inst ? resting.inst.gear?.enchants : []) ?? [];
  const full = held.length >= 3;
  // Only gear takes an enchant: tools, weapons, armor and accessories.
  // Enchanted pages Wick lifted, each put on as it is (D-267).
  const pages = bagOrder(inventory.length).flatMap((slot) => {
    const inst = inventory[slot]?.inst;
    return inst && "page" in inst ? [{ slot, page: inst.page }] : [];
  });
  const bag = bagOrder(inventory.length).filter((slot) => {
    const stack = inventory[slot];
    return stack ? gearKindsOf(lookups.item(stack.item)).length > 0 : false;
  });

  return (
    <Sheet title={t("te.enchanting_lectern.name")} onClose={close}>
      <div className="mt-3 flex flex-wrap items-center gap-3">
        <div className="flex flex-col items-center">
          <ItemSlot
            index={1}
            scale={3}
            stack={resting}
            onPick={() => {
              if (resting) move({ c: "container", slot: 0 }, { c: "inv", slot: -1 });
            }}
          />
          <span className="text-sm text-ink-2">{t("ui.lectern.slot")}</span>
        </div>
        <div className="min-w-0 flex-1" role="status">
          {resting ? (
            <>
              <p className="font-bold break-words">{stackLabel(resting)}</p>
              {gearLines(resting).map((line) => (
                <p key={line} className="text-sm break-words">
                  {line}
                </p>
              ))}
            </>
          ) : (
            <p className="text-ink-2">{t("ui.lectern.empty")}</p>
          )}
          {same && (
            <p className="mt-1 text-sm">
              {t("ui.lectern.power", { power: told.power, level: told.cap })}
            </p>
          )}
        </div>
      </div>

      {resting && full && <p className="mt-3 text-ink-2">{t("ui.lectern.full")}</p>}
      {resting && !full && same && offers.length === 0 && (
        <p className="mt-3 text-ink-2">{t("ui.lectern.noOffers")}</p>
      )}
      <ul className="mt-3 flex flex-col gap-2">
        {offers.map((offer, index) => {
          const def = lookups.enchant(offer.enchant);
          const costs = offerCosts(offer, inventory);
          const short = costs.some((cost) => cost.have < cost.need);
          return (
            <li
              key={`${offer.enchant}:${index}`}
              className={`${frame} flex flex-wrap items-center gap-3 px-2 py-1`}
            >
              <div className="min-w-0 flex-1">
                <p className="font-bold">{enchantLabel(offer.enchant, offer.level)}</p>
                {def && <p className="text-sm">{t(def.description as StringKey)}</p>}
                <p className="text-sm">
                  {costs
                    .map((cost) =>
                      t("ui.lectern.cost", {
                        count: cost.need,
                        name: itemName(cost.item),
                        have: cost.have,
                      }),
                    )
                    .join(", ")}
                </p>
                <p className="text-sm text-ink-2">
                  {t("ui.lectern.nectar", { nectar: Math.round(offer.nectar) })}
                </p>
              </div>
              <Button disabled={short} onClick={() => enchant(index)}>
                {t("ui.lectern.take")}
              </Button>
            </li>
          );
        })}
      </ul>

      {resting && !full && pages.length > 0 && (
        <ul className="mt-3 flex flex-col gap-2">
          {pages.map(({ slot, page }) => (
            <li key={slot} className={`${frame} flex flex-wrap items-center gap-3 px-2 py-1`}>
              <p className="min-w-0 flex-1 font-bold">
                {t("ui.lectern.page", { name: enchantLabel(page.id, page.level) })}
              </p>
              <Button onClick={() => putPage(slot)}>{t("ui.lectern.putPage")}</Button>
            </li>
          ))}
        </ul>
      )}

      <h2 className="mt-4 text-lg font-bold">{t("ui.lectern.yours")}</h2>
      {bag.length === 0 ? (
        <p className="text-ink-2">{t("ui.lectern.noGear")}</p>
      ) : (
        <div className="mt-2 grid grid-cols-6 justify-items-center gap-y-1 sm:grid-cols-9">
          {bag.map((slot) => (
            <ItemSlot
              key={slot}
              index={slot + 1}
              scale={2}
              stack={inventory[slot] ?? null}
              onPick={() => layOn(slot, resting, move)}
            />
          ))}
        </div>
      )}
    </Sheet>
  );
}

/** A piece from the bag onto the lectern: what rests there first comes back to the bag. */
function layOn(
  slot: number,
  resting: ItemStack | null,
  move: (from: SlotRef, to: SlotRef) => void,
): void {
  if (resting) move({ c: "container", slot: 0 }, { c: "inv", slot: -1 });
  move({ c: "inv", slot }, { c: "container", slot: 0 });
}

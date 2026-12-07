import type { StringKey } from "@azalea/content";
import { t } from "../i18n";
import { lookups } from "../net/WorldMirror";
import { usePlay } from "../services";
import { ActivityBar } from "./ActivityBar";
import { Button } from "./controls";
import { itemName } from "./ItemSlot";
import { have, sortedRecipes, tagName, type RecipeInput } from "./recipes";
import { Sprite } from "./sprites";

const inputName = (input: RecipeInput): string => {
  const plain = "item" in input.ref ? itemName(input.ref.item) : tagName(input.ref.tag);
  return input.emptied ? t("ui.lookup.emptied", { name: plain }) : plain;
};

/** A villager's trade as the host offered it to this character (6.4a). */
export interface TradeOffer {
  /** What is left of it today. */
  left: number;
  /** Its price for this character, with happiness and their discount. */
  pels: number;
  /** Hearts it needs, 0 for none. */
  hearts: number;
}

/** The recipe list of the bag (by hand) and of the workbench (11.4). */
export function CraftList({
  station,
  offers,
  hearts = 0,
}: {
  station: string;
  /** A villager's trades: only these, each as offered today. */
  offers?: ReadonlyMap<string, TradeOffer>;
  /** This character's hearts with the villager whose trades these are. */
  hearts?: number;
}) {
  const inventory = usePlay((state) => state.inventory);
  const wallet = usePlay((state) => state.pels);
  const left = offers;
  const busy = usePlay((state) => state.activity !== null);
  const craft = usePlay((state) => state.craft);
  const flags = usePlay((state) => state.flags);
  const skills = usePlay((state) => state.skills);

  return (
    <>
      <div className="mt-2 flex min-h-[2.75rem] items-center">
        <ActivityBar />
      </div>
      <ul className="flex flex-col gap-2">
        {sortedRecipes(inventory, station, { flags, skills }).map(({ recipe, times: canMake }) => {
          const output = recipe.outputs[0];
          const offer = offers?.get(recipe.id);
          if (!output || (offers && offer === undefined)) return null;
          const today = offer?.left;
          const locked = offer !== undefined && offer.hearts > hearts;
          const price = offer?.pels ?? 0;
          const affordable = price > 0 ? Math.floor(wallet / price) : Infinity;
          const times = locked
            ? 0
            : today === undefined
              ? canMake
              : Math.min(canMake, today, affordable);
          const counts = [...new Set([1, Math.min(5, times), times])].filter((n) => n >= 1);
          return (
            <li
              key={recipe.id}
              className={`px-frame flex flex-wrap items-center gap-x-3 gap-y-2 bg-sky-4 px-3 py-2 [--frame:var(--color-wood-4)] ${times > 0 ? "" : "text-ink-3"}`}
            >
              <Sprite id={output.item} scale={2} />
              <div className="min-w-0 flex-1">
                <p className="font-bold break-words">
                  {t("ui.craft.gives", { count: output.count, name: itemName(output.item) })}
                </p>
                <p className="text-sm break-words">
                  {recipe.inputs
                    .map((input) =>
                      t("ui.craft.needs", {
                        have: Math.min(have(inventory, input), input.count),
                        count: input.count,
                        name: inputName(input),
                      }),
                    )
                    .join(", ")}
                </p>
                {price > 0 && (
                  <p className="flex items-center gap-1 text-sm">
                    <Sprite id="ui.pels" scale={1} />
                    {t("ui.trade.price", { pels: price })}
                  </p>
                )}
                {locked ? (
                  <p className="flex items-center gap-1 text-sm text-ink-2">
                    <Sprite id="ui.mark.heart_empty" scale={1} />
                    {t("ui.trade.hearts", { hearts: offer.hearts })}
                  </p>
                ) : (
                  today !== undefined && (
                    <p className="text-sm text-ink-2">
                      {today > 0 ? t("ui.trade.left", { left: today }) : t("ui.trade.soldOut")}
                    </p>
                  )
                )}
              </div>
              <div className="flex gap-2">
                {counts.map((count) => (
                  <Button
                    key={count}
                    disabled={busy || times < count}
                    aria-label={`${t(left ? "ui.trade.make" : "ui.craft.make", { count })} ${itemName(output.item)}`}
                    onClick={() => craft(recipe.id, count)}
                  >
                    {left
                      ? count > 5
                        ? t("ui.trade.all")
                        : t("ui.trade.make", { count })
                      : count > 5
                        ? t("ui.craft.makeAll")
                        : t("ui.craft.make", { count })}
                  </Button>
                ))}
              </div>
            </li>
          );
        })}
      </ul>
    </>
  );
}

/** Kept here so the names of things in recipes and in slots come from one place. */
export const itemDescription = (itemId: string): string => {
  const key = lookups.item(itemId)?.description;
  return key ? t(key as StringKey) : "";
};

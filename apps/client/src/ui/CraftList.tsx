import type { StringKey } from "@azalea/content";
import { t } from "../i18n";
import { lookups } from "../net/WorldMirror";
import { usePlay } from "../services";
import { ActivityBar } from "./ActivityBar";
import { Button } from "./controls";
import { itemName } from "./ItemSlot";
import { have, sortedRecipes, tagName, type RecipeInput } from "./recipes";
import { Sprite } from "./sprites";

const inputName = (input: RecipeInput): string =>
  "item" in input.ref ? itemName(input.ref.item) : tagName(input.ref.tag);

/** The recipe list of the bag (by hand) and of the workbench (11.4). */
export function CraftList({
  station,
  left,
}: {
  station: string;
  /** A villager's trades: only these, each with what is left of it today. */
  left?: ReadonlyMap<string, number>;
}) {
  const inventory = usePlay((state) => state.inventory);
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
          const today = left?.get(recipe.id);
          if (!output || (left && today === undefined)) return null;
          const times = today === undefined ? canMake : Math.min(canMake, today);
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
                {today !== undefined && (
                  <p className="text-sm text-ink-2">
                    {today > 0 ? t("ui.trade.left", { left: today }) : t("ui.trade.soldOut")}
                  </p>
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

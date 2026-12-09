import type { RecipeDef, StringKey } from "@azalea/content";
import { useState } from "react";
import { t } from "../i18n";
import { lookups } from "../net/WorldMirror";
import { usePlay } from "../services";
import { ActivityBar } from "./ActivityBar";
import { Button, TextField } from "./controls";
import { itemName } from "./ItemSlot";
import { groupOf, grouped, LONG_LIST, matches, type GroupId } from "./recipeGroups";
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

/** The names a search looks through: what a recipe makes and what goes in. */
const namesOf = (recipe: RecipeDef): string[] => [
  ...recipe.outputs.map((output) => itemName(output.item)),
  ...recipe.inputs.map(inputName),
];

/**
 * The recipe list of the bag (by hand), the workbench, the other stations and
 * the villagers' trades (11.4). A long list gets a search box and is cut into
 * groups that fold (issue #176), and the workbench lists the bag's own
 * recipes too, as the first group (issue #178).
 */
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
  const flags = usePlay((state) => state.flags);
  const skills = usePlay((state) => state.skills);
  const [query, setQuery] = useState("");
  const [folded, setFolded] = useState<ReadonlySet<GroupId>>(() => new Set());

  const known = { flags, skills };
  const all = [
    ...(station === "station.workbench" && !offers ? sortedRecipes(inventory, "hand", known) : []),
    ...sortedRecipes(inventory, station, known),
  ].filter(({ recipe }) => recipe.outputs[0] && (!offers || offers.has(recipe.id)));
  const long = all.length >= LONG_LIST;
  const searching = query.trim() !== "";
  const groups = grouped(
    all.filter(({ recipe }) => matches(query, namesOf(recipe))),
    ({ recipe }) => groupOf(recipe),
  );
  const headed = long && groups.length > 1;
  const fold = (group: GroupId) =>
    setFolded((before) => {
      const next = new Set(before);
      if (next.has(group)) next.delete(group);
      else next.add(group);
      return next;
    });

  return (
    <>
      <div className="mt-2 flex min-h-[2.75rem] items-center">
        <ActivityBar />
      </div>
      {long && (
        <TextField
          label={t("ui.craft.search")}
          placeholder={t("ui.craft.search")}
          value={query}
          onChange={setQuery}
          className="mb-2"
        />
      )}
      {groups.length === 0 && <p className="text-ink-2">{t("ui.craft.searchNone")}</p>}
      {groups.map(({ group, entries }) => {
        const open = searching || !headed || !folded.has(group);
        return (
          <section key={group} className="mb-2">
            {headed && (
              <Button
                quiet
                className="mb-2 w-full text-left"
                aria-expanded={open}
                onClick={() => fold(group)}
              >
                {t("ui.craft.groupCount", {
                  name: t(`ui.craft.group.${group}` as StringKey),
                  count: entries.length,
                })}
              </Button>
            )}
            {open && (
              <ul className="flex flex-col gap-2">
                {entries.map(({ recipe, times }) => (
                  <CraftRow
                    key={recipe.id}
                    recipe={recipe}
                    canMake={times}
                    offer={offers?.get(recipe.id)}
                    trading={offers !== undefined}
                    hearts={hearts}
                  />
                ))}
              </ul>
            )}
          </section>
        );
      })}
    </>
  );
}

/** One recipe of the list, with its counts to make or trade. */
function CraftRow({
  recipe,
  canMake,
  offer,
  trading,
  hearts,
}: {
  recipe: RecipeDef;
  canMake: number;
  offer: TradeOffer | undefined;
  trading: boolean;
  hearts: number;
}) {
  const inventory = usePlay((state) => state.inventory);
  const wallet = usePlay((state) => state.pels);
  const busy = usePlay((state) => state.activity !== null);
  const pool = usePlay((state) => state.stationNectar);
  const craft = usePlay((state) => state.craft);
  const output = recipe.outputs[0];
  if (!output) return null;
  const today = offer?.left;
  const locked = offer !== undefined && offer.hearts > hearts;
  const price = offer?.pels ?? 0;
  const affordable = price > 0 ? Math.floor(wallet / price) : Infinity;
  const times = locked ? 0 : today === undefined ? canMake : Math.min(canMake, today, affordable);
  const counts = [...new Set([1, Math.min(5, times), times])].filter((n) => n >= 1);
  return (
    <li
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
        {/* A recipe that costs Nectar says what its pool holds (v0.7, 5.3, D-251). The host decides. */}
        {(recipe.nectar ?? 0) > 0 && (
          <p
            className={`text-sm break-words ${pool !== null && pool >= (recipe.nectar ?? 0) ? "" : "text-warm-1"}`}
          >
            {pool === null
              ? t("ui.craft.nectarNoPool", { cost: (recipe.nectar ?? 0).toLocaleString("en") })
              : t("ui.craft.nectar", {
                  cost: (recipe.nectar ?? 0).toLocaleString("en"),
                  held: pool.toLocaleString("en"),
                })}
          </p>
        )}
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
            aria-label={`${t(trading ? "ui.trade.make" : "ui.craft.make", { count })} ${itemName(output.item)}`}
            onClick={() => craft(recipe.id, count)}
          >
            {trading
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
}

/** Kept here so the names of things in recipes and in slots come from one place. */
export const itemDescription = (itemId: string): string => {
  const key = lookups.item(itemId)?.description;
  return key ? t(key as StringKey) : "";
};

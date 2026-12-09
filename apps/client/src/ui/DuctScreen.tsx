import { balance, type StringKey } from "@azalea/content";
import { componentOf } from "@azalea/sim";
import { useState } from "react";
import { t } from "../i18n";
import { lookups } from "../net/WorldMirror";
import { usePlay } from "../services";
import { sortedRecipes } from "./recipes";
import { FilterEditor } from "./ChestScreen";
import { Button, TextField } from "./controls";
import { ItemSlot } from "./ItemSlot";
import { Sheet } from "./Sheet";

/**
 * A duct end (v0.6, 11.1, D-215): a filter duct's or an extractor's list of
 * up to 9 items, allowed or refused, and a duct's priority from -3 to 3.
 */
export function DuctScreen() {
  const panel = usePlay((state) => state.panel);
  const close = usePlay((state) => state.close);
  const duct = usePlay((state) => state.duct);
  const held = usePlay((state) => state.inventory[state.selected]?.item ?? null);
  const setFilter = usePlay((state) => state.ductFilter);
  const setPriority = usePlay((state) => state.ductPriority);
  const tileEntities = usePlay((state) => state.tileEntityAt);
  if (panel?.kind !== "duct") return null;
  const def = lookups.tileEntityDef(tileEntities(panel.cell) ?? "");
  const lists = componentOf(def, "duct")?.filter === true || componentOf(def, "extractor");
  const isDuct = componentOf(def, "duct") !== undefined;
  const priority = duct?.priority ?? 0;
  const [low, high] = balance.logistics.priority;

  return (
    <Sheet title={t(def ? (def.name as StringKey) : "ui.duct.title")} onClose={close}>
      {lists && <FilterEditor filter={duct?.filter ?? null} held={held} onSet={setFilter} />}
      {isDuct && (
        <section aria-label={t("ui.duct.priority")} className="mt-3">
          <h2 className="text-sm text-ink-2">{t("ui.duct.priority")}</h2>
          <div className="flex items-center gap-2">
            <Button disabled={priority <= low} onClick={() => setPriority(priority - 1)}>
              -
            </Button>
            <span className="w-8 text-center text-lg">{priority}</span>
            <Button disabled={priority >= high} onClick={() => setPriority(priority + 1)}>
              +
            </Button>
          </div>
          <p className="mt-1 text-sm text-ink-2">{t("ui.duct.priorityHint")}</p>
        </section>
      )}
      {(duct?.transit ?? 0) > 0 && (
        <p className="mt-3 text-ink-2">{t("ui.duct.transit", { n: duct?.transit ?? 0 })}</p>
      )}
    </Sheet>
  );
}

/** A mechanical crafter's recipe (5.3): picked from the workbench's, searched by name. */
export function CrafterRecipe() {
  const recipe = usePlay((state) => state.containerRecipe);
  const setRecipe = usePlay((state) => state.crafterRecipe);
  const flags = usePlay((state) => state.flags);
  const skills = usePlay((state) => state.skills);
  const [query, setQuery] = useState("");
  const [picking, setPicking] = useState(false);
  const chosen = recipe ? lookups.recipe(recipe) : undefined;
  const nameOf = (item: string) => {
    const def = lookups.item(item);
    return def ? t(def.name as StringKey) : item;
  };
  const known = { flags, skills };
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  const plain = [
    ...sortedRecipes([], "hand", known),
    ...sortedRecipes([], "station.workbench", known),
  ]
    .map((one) => one.recipe)
    .filter(
      (one) => !one.pels && one.inputs.every((input) => !input.emptied && input.consumed !== false),
    )
    .filter((one) => {
      const name = nameOf(one.outputs[0]?.item ?? "").toLowerCase();
      return words.every((word) => name.includes(word));
    })
    .slice(0, 24);

  return (
    <section aria-label={t("ui.crafter.title")} className="mt-3">
      <h2 className="text-sm text-ink-2">{t("ui.crafter.title")}</h2>
      <div className="flex flex-wrap items-center gap-2">
        {chosen?.outputs[0] && (
          <ItemSlot index={1} scale={2} stack={chosen.outputs[0]} onPick={() => setPicking(true)} />
        )}
        <span>{chosen?.outputs[0] ? nameOf(chosen.outputs[0].item) : t("ui.crafter.none")}</span>
        <Button quiet onClick={() => setPicking(!picking)}>
          {t("ui.crafter.pick")}
        </Button>
        {chosen && (
          <Button quiet onClick={() => setRecipe(null)}>
            {t("ui.crafter.clear")}
          </Button>
        )}
      </div>
      {picking && (
        <div className="mt-2">
          <TextField label={t("ui.crafter.search")} value={query} onChange={setQuery} />
          <div className="mt-1 flex flex-wrap gap-1">
            {plain.map((one, at) =>
              one.outputs[0] ? (
                <ItemSlot
                  key={one.id}
                  index={at + 1}
                  scale={2}
                  stack={one.outputs[0]}
                  onPick={() => {
                    setRecipe(one.id);
                    setPicking(false);
                  }}
                />
              ) : null,
            )}
          </div>
        </div>
      )}
      <p className="mt-1 text-sm text-ink-2">{t("ui.crafter.hint")}</p>
    </section>
  );
}

import { balance, content, type StringKey } from "@azalea/content";
import { useState } from "react";
import { componentOf } from "@azalea/sim";
import { t } from "../i18n";
import { usePlay } from "../services";
import { needsText } from "./cooking";
import { Button, TextField } from "./controls";
import { itemName } from "./ItemSlot";
import { Sprite } from "./sprites";

const frame = "px-frame bg-glow-3 [--frame:var(--color-wood-4)]";

/** Every cooking station in content order, with its named recipes and its plain dish. */
const STATIONS = content.tileEntities.flatMap((def) => {
  const cooking = componentOf(def, "cooking");
  if (!cooking) return [];
  const recipes = content.cookRecipes.filter((recipe) => recipe.station === cooking.station);
  return [{ name: def.name as StringKey, plain: cooking.plain, recipes }];
});
const TOTAL = STATIONS.reduce((sum, station) => sum + station.recipes.length + 1, 0);

const MASTERY = balance.cooking.masteryCooks;

/** A recipe's mastery (v0.8, 5.6): its stars, the cooks to the next, and its signature name. */
function Mastery({ recipe }: { recipe: string }) {
  const cooks = usePlay((state) => state.mastery.cooks[recipe] ?? 0);
  const named = usePlay((state) => state.mastery.signatures[recipe]);
  const signature = usePlay((state) => state.signature);
  const [draft, setDraft] = useState<string | null>(null);
  const stars = MASTERY.filter((at) => cooks >= at).length;
  const next = MASTERY.find((at) => cooks < at);
  return (
    <div className="text-sm">
      <p aria-label={t("ui.mastery.label", { stars })}>
        {"★".repeat(stars)}
        {"☆".repeat(MASTERY.length - stars)}{" "}
        {next !== undefined
          ? t("ui.mastery.next", { left: next - cooks })
          : named
            ? t("ui.mastery.named", { name: named })
            : t("ui.mastery.top")}
      </p>
      {stars === MASTERY.length &&
        (draft === null ? (
          <Button quiet className="mt-1" onClick={() => setDraft(named ?? "")}>
            {t(named ? "ui.mastery.rename" : "ui.mastery.name")}
          </Button>
        ) : (
          <form
            className="mt-1 flex gap-1"
            onSubmit={(event) => {
              event.preventDefault();
              signature(recipe, draft);
              setDraft(null);
            }}
          >
            <TextField
              className="min-w-0 flex-1"
              label={t("ui.mastery.field")}
              placeholder={t("ui.mastery.field")}
              value={draft}
              maxLength={balance.cooking.signatureChars}
              onChange={setDraft}
            />
            <Button type="submit">{t("ui.mastery.save")}</Button>
          </form>
        ))}
    </div>
  );
}

/** One card: the dish once cooked, its silhouette before (6.7). */
function Card({
  dish,
  known,
  line,
  recipe,
}: {
  dish: string;
  known: boolean;
  line: string;
  recipe?: string;
}) {
  return (
    <li className={`${frame} flex items-center gap-2 px-2 py-1`} data-known={known}>
      <Sprite id={dish} scale={2} className={known ? "" : "brightness-0 opacity-40"} />
      <div className="min-w-0 flex-1">
        <p className="font-bold break-words">{known ? itemName(dish) : t("ui.cookbook.secret")}</p>
        <p className="text-sm break-words text-ink-2">{line}</p>
        {known && recipe && <Mastery recipe={recipe} />}
      </div>
    </li>
  );
}

/** The food journal (6.1): dishes eaten, and how many more to the next variety heart. */
function Journal() {
  const journal = usePlay((state) => state.journal);
  const next = balance.character.varietyHearts.find((step) => step.dishes > journal.length);
  return (
    <section className={`${frame} mt-3 px-2 py-1`}>
      <h2 className="font-bold">{t("ui.journal.title")}</h2>
      <p>{t("ui.journal.count", { count: journal.length })}</p>
      <p className="text-ink-2">
        {next ? t("ui.journal.next", { left: next.dishes - journal.length }) : t("ui.journal.all")}
      </p>
    </section>
  );
}

/**
 * The cookbook (11.4): every dish of every station, the ones we have cooked
 * with what they need, the rest as a silhouette under their station.
 */
export function CookbookTab() {
  const cookbook = usePlay((state) => state.cookbook);
  return (
    <>
      <Journal />
      <p className="mt-3 font-bold">
        {t("ui.cookbook.found", { count: cookbook.length, total: TOTAL })}
      </p>
      {STATIONS.map((station) => (
        <section key={station.name} className="mt-3">
          <h2 className="text-lg font-bold">{t(station.name)}</h2>
          <ul className="mt-1 grid gap-1 sm:grid-cols-2">
            {station.recipes.map((recipe) => {
              const known = cookbook.includes(recipe.dish);
              return (
                <Card
                  key={recipe.id}
                  dish={recipe.dish}
                  recipe={recipe.id}
                  known={known}
                  line={
                    known
                      ? t("ui.cookbook.needs", { list: needsText(recipe.needs) })
                      : t("ui.cookbook.unknown")
                  }
                />
              );
            })}
            <Card
              dish={station.plain}
              known={cookbook.includes(station.plain)}
              line={t("ui.cookbook.plain")}
            />
          </ul>
        </section>
      ))}
    </>
  );
}

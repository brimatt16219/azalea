import { en, type StringKey } from "@azalea/content";
import { t } from "../i18n";
import { lookups } from "../net/WorldMirror";
import { usePlay } from "../services";
import { Button } from "./controls";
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
      {trades.length > 0 && (
        <div className="mt-4 flex justify-end">
          <Button autoFocus onClick={trade}>
            {t("ui.talk.trade")}
          </Button>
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

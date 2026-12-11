import { riteDef, type StringKey } from "@azalea/content";
import { t } from "../i18n";
import { usePlay, useSession } from "../services";
import { Button } from "./controls";
import { Sheet } from "./Sheet";

/** The crystal that begins a rite, carried and never used up (5.2). */
const CRYSTAL = "item.activation_crystal";

/**
 * A Master Stone (v0.9, 11.1, D-354): the rite its stones make, or the one
 * most nearly laid and how many stones it lacks (their ghosts stand round
 * it); under way, whether it runs or waits; Begin with the crystal carried,
 * and End for whoever began it. The host decides.
 */
export function RiteScreen() {
  const panel = usePlay((state) => state.panel);
  const rites = usePlay((state) => state.rites);
  const inventory = usePlay((state) => state.inventory);
  const vitality = usePlay((state) => state.vitality);
  const me = useSession((state) => state.me?.profileId);
  const rite = usePlay((state) => state.rite);
  const close = usePlay((state) => state.close);
  if (panel?.kind !== "rite") return null;
  const { cell } = panel;
  const running = rites.find((one) => one.x === cell.x && one.y === cell.y && one.z === cell.z);
  const shown = riteDef(running?.rite ?? panel.standing ?? panel.near);
  const name = (id: string) => t(`rite.${id.slice("rite.".length)}.name` as StringKey);
  const crystal = inventory.some((stack) => stack?.item === CRYSTAL);
  return (
    <Sheet title={t("ui.rite.title")} onClose={close}>
      {shown && <h3 className="text-lg font-bold">{name(shown.id)}</h3>}
      {shown && (
        <p className="text-sm text-ink-2">
          {t("ui.rite.costs", { start: shown.start, upkeep: shown.upkeep })}
        </p>
      )}
      {running ? (
        <>
          <p className="mt-2">{t(running.paused ? "ui.rite.paused" : "ui.rite.running")}</p>
          {running.by === me && (
            <Button onClick={() => rite(cell, false)}>{t("ui.rite.end")}</Button>
          )}
        </>
      ) : panel.standing ? (
        <>
          <p className="mt-2">{t("ui.rite.ready", { vt: vitality.stored })}</p>
          {crystal ? (
            <Button onClick={() => rite(cell, true)}>{t("ui.rite.begin")}</Button>
          ) : (
            <p className="text-sm text-ink-2">{t("ui.rite.needCrystal")}</p>
          )}
        </>
      ) : (
        <p className="mt-2">{t("ui.rite.lacks", { n: panel.missing })}</p>
      )}
    </Sheet>
  );
}

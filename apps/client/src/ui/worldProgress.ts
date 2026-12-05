import type { WorldSummary } from "@azalea/protocol";
import { t } from "../i18n";

/** How far a world has come: its day and the Azalea's petals, as "Day 12, 1 petal open". */
export function worldProgress({ blooms, day }: Pick<WorldSummary, "blooms" | "day">): string {
  const petals =
    blooms === 0
      ? t("ui.worlds.bud")
      : blooms === 1
        ? t("ui.worlds.onePetal")
        : blooms >= 5
          ? t("ui.worlds.fullBloom")
          : t("ui.worlds.petals", { petals: blooms });
  return t("ui.worlds.progress", { day, petals });
}

import type { Cell } from "@azalea/protocol";
import { t } from "../i18n";
import { usePlay } from "../services";
import { Button } from "./controls";

/** The Thorn Charm, which gives a heart at a Font from the bag (5.2). */
const THORN_CHARM = "item.thorn_charm";

/**
 * The Vitality Font above its recipes (v0.9, 11.1): its tank and tier, what
 * its next ring still lacks, and a heart to give while the Thorn Charm is
 * carried. Read from the Font's synced state; the host decides the rest.
 */
export function FontPanel({ cell }: { cell: Cell }) {
  const piece = usePlay((state) => state.pieceState);
  const inventory = usePlay((state) => state.inventory);
  const giveHeart = usePlay((state) => state.giveHeart);
  const font = piece?.font;
  if (!font) return null;
  const share = font.cap ? Math.round((Math.min(font.vt, font.cap) / font.cap) * 100) : 0;
  const carried = inventory.some((stack) => stack?.item === THORN_CHARM);
  return (
    <section
      aria-label={t("ui.font.title")}
      className="mb-3 flex flex-col gap-1"
      data-testid="font"
    >
      <p className="text-sm">{t("ui.font.tier", { tier: font.tier })}</p>
      {font.cap !== undefined && (
        <div
          role="progressbar"
          aria-label={t("ui.font.tank", { vt: font.vt, cap: font.cap })}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={share}
          className="h-2 bg-ink-1"
        >
          <div className="h-full bg-petal-3" style={{ width: `${share}%` }} />
        </div>
      )}
      <p className="text-xs text-ink-2">
        {font.cap !== undefined
          ? t("ui.font.tank", { vt: font.vt, cap: font.cap })
          : t("ui.font.vt", { vt: font.vt })}
      </p>
      <p className="text-xs text-ink-2">
        {font.tier >= 5 || !font.lacks ? t("ui.font.top") : t("ui.font.lacks", { n: font.lacks })}
      </p>
      {carried ? (
        <Button quiet onClick={() => giveHeart(cell)}>
          {t("ui.font.giveHeart")}
        </Button>
      ) : (
        <p className="text-xs text-ink-2">{t("ui.font.needThorn")}</p>
      )}
    </section>
  );
}

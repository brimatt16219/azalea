import { balance, type StringKey } from "@azalea/content";
import type { IslandRating } from "@azalea/protocol";
import { t } from "../i18n";
import { usePlay } from "../services";
import { Sheet } from "./Sheet";

/** The parts of the island rating, in the order the screen lists them (6.14). */
const PARTS = ["villagers", "happiness", "decor", "greenery", "tidiness", "projects"] as const;

/**
 * The island rating (6.14): the stars, worked out each morning, and how far
 * each part has come, with a line on what raises it. Stars open the
 * caravan's better stock and bring visitors to the cafe.
 */
export function IslandScreen() {
  const close = usePlay((state) => state.close);
  const rating = usePlay((state) => state.rating);
  return (
    <Sheet title={t("ui.island.title")} onClose={close}>
      <p className="mt-2 text-lg font-bold" data-testid="island-stars">
        {t("ui.island.stars", { stars: rating.stars, max: balance.rating.stars })}
      </p>
      <p className="text-sm text-ink-2">{t("ui.island.text")}</p>
      <ul className="mt-3 flex flex-col gap-2">
        {PARTS.map((part) => (
          <RatingPart key={part} part={part} rating={rating} />
        ))}
      </ul>
    </Sheet>
  );
}

function RatingPart({ part, rating }: { part: (typeof PARTS)[number]; rating: IslandRating }) {
  const share = Math.round(rating.parts[part] * 100);
  const name = t(`ui.island.part.${part}` as StringKey);
  return (
    <li className="px-frame flex flex-col gap-1 bg-sky-4 px-3 py-2 [--frame:var(--color-wood-4)]">
      <p className="flex justify-between gap-2 font-bold">
        <span>{name}</span>
        <span className="tabular-nums">{t("ui.island.share", { share })}</span>
      </p>
      <div
        role="progressbar"
        aria-label={name}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={share}
        className="h-2 bg-ink-1"
      >
        <div className="h-full bg-grass-3" style={{ width: `${share}%` }} />
      </div>
      <p className="text-sm text-ink-2">{t(`ui.island.hint.${part}` as StringKey)}</p>
    </li>
  );
}

import { content, type StringKey } from "@azalea/content";
import { heartsFrom, lovedKnown, storySteps } from "../game/friends";
import { t } from "../i18n";
import { usePlay } from "../services";
import { itemName } from "./ItemSlot";
import { tagName } from "./recipes";
import { Sprite } from "./sprites";
import { HeartRow, Portrait } from "./TalkScreen";

const frame = "px-frame bg-glow-3 [--frame:var(--color-wood-4)]";

/** "Spring 12", from a season id and a day. */
function birthdayText(season: string, day: number): string {
  const name = content.seasons.find((one) => one.id === season)?.name;
  return t("ui.villagers.birthday", { season: name ? t(name as StringKey) : season, day });
}

/**
 * The villagers we met (11.1): hearts, birthday, the loved things they told
 * us about (one more for each heart) and how far along their story is.
 */
export function VillagersTab() {
  const friendship = usePlay((state) => state.friendship);
  const chains = usePlay((state) => state.chains);
  const met = content.villagers.filter((villager) => friendship[villager.id] !== undefined);

  if (met.length === 0) return <p className="mt-3 text-ink-2">{t("ui.villagers.none")}</p>;
  return (
    <ul className="mt-3 flex flex-col gap-2">
      {met.map((villager) => {
        const points = friendship[villager.id]?.points ?? 0;
        const hearts = heartsFrom(points);
        const loved = lovedKnown(villager.id, hearts);
        const steps = storySteps(villager.id);
        const claimed = chains[villager.id] ?? 0;
        // The step to work on, once the hearts reach it.
        const next = steps[claimed];
        const open = next && hearts >= next.hearts ? next : undefined;
        return (
          <li key={villager.id} className={`${frame} flex gap-3 px-2 py-2`}>
            <Portrait villager={villager.id} scale={2} />
            <div className="min-w-0 flex-1">
              <p className="font-bold break-words">
                {t("ui.talk.title", {
                  name: t(villager.name as StringKey),
                  role: t(villager.role as StringKey),
                })}
              </p>
              <HeartRow points={points} />
              <p className="mt-1 text-sm">
                {birthdayText(villager.birthday.season, villager.birthday.day)}
              </p>
              <div className="mt-1 flex flex-wrap items-center gap-1 text-sm">
                <span>{t("ui.villagers.loves")}</span>
                {loved.length === 0 ? (
                  <span className="text-ink-2">{t("ui.villagers.lovesUnknown")}</span>
                ) : (
                  loved.map((ref) =>
                    "item" in ref ? (
                      <span key={ref.item} className="flex items-center gap-1">
                        <Sprite id={ref.item} scale={1} />
                        {itemName(ref.item)}
                      </span>
                    ) : (
                      <span key={ref.tag}>{tagName(ref.tag)}</span>
                    ),
                  )
                )}
              </div>
              {steps.length > 0 && (
                <p className="mt-1 text-sm">
                  {t("ui.villagers.story", {
                    done: Math.min(claimed, steps.length),
                    total: steps.length,
                  })}
                  {open ? ` ${t("ui.villagers.next", { name: t(open.name as StringKey) })}` : ""}
                </p>
              )}
            </div>
          </li>
        );
      })}
    </ul>
  );
}

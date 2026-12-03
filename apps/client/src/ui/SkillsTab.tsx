import { balance, type StringKey } from "@azalea/content";
import { xpToNext } from "@azalea/sim";
import { t } from "../i18n";
import { lookups } from "../net/WorldMirror";
import { usePlay } from "../services";
import { Meter } from "./AlmanacScreen";
import { Sprite } from "./sprites";

/** The skills tab of the bag (11.1): each skill with its level, its bar and what it does. */
export function SkillsTab() {
  const skills = usePlay((state) => state.skills);
  return (
    <ul className="mt-3 flex flex-col gap-2">
      {lookups.skills.map((skill) => {
        const { level, xp } = skills[skill.id] ?? { level: 1, xp: 0 };
        const capped = level >= balance.skills.cap;
        const next = xpToNext(level, balance.skills);
        return (
          <li
            key={skill.id}
            className="px-frame flex items-center gap-3 bg-sky-4 px-3 py-2 [--frame:var(--color-wood-4)]"
          >
            <Sprite id={skill.icon} scale={3} />
            <div className="min-w-0 flex-1">
              <p className="flex flex-wrap justify-between gap-x-3">
                <span className="font-bold">{t(skill.name as StringKey)}</span>
                <span>{t("ui.skills.level", { level })}</span>
              </p>
              <Meter value={capped ? 1 : xp} target={capped ? 1 : next} />
              <p className="text-sm text-ink-2">
                {capped ? t("ui.skills.max") : t("ui.skills.xp", { xp: Math.floor(xp), next })}
                {" · "}
                {t(skill.description as StringKey)}
              </p>
            </div>
          </li>
        );
      })}
    </ul>
  );
}

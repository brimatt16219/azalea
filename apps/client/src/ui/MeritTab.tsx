import { content, type StringKey } from "@azalea/content";
import type { Objective } from "@azalea/content";
import { t } from "../i18n";
import { usePlay } from "../services";
import { Button } from "./controls";
import { Sprite } from "./sprites";

/** Licenses whose needs the client can see unmet: a flag the world has not set (5.5). */
function licenseOpen(requires: readonly Objective[], flags: readonly string[]): boolean {
  return requires.every((objective) => !("flag" in objective) || flags.includes(objective.flag));
}

/**
 * Merit (11.1): what there is to spend, today's three milestones, the
 * lifetime ones reached, and the licenses to buy. The host has the last
 * word on a purchase (Pip at home, the needs), and says why when it refuses.
 */
export function MeritTab() {
  const merit = usePlay((state) => state.merit);
  const flags = usePlay((state) => state.flags);
  const buyLicense = usePlay((state) => state.buyLicense);
  const lifetime = content.milestones.filter((one) => one.kind === "lifetime");
  const nameOf = (id: string) => {
    const def = content.milestones.find((one) => one.id === id);
    return def ? t(def.name as StringKey) : id;
  };

  return (
    <div className="mt-3 flex flex-col gap-3">
      <p className="text-lg">
        {t("ui.merit.have", { merit: merit.merit })}{" "}
        <span className="text-ink-2">{t("ui.merit.earned", { earned: merit.earned })}</span>
      </p>

      <section>
        <h2 className="font-bold">{t("ui.merit.today")}</h2>
        {merit.today.length === 0 ? (
          <p className="text-ink-2">{t("ui.merit.noneToday")}</p>
        ) : (
          <ul className="mt-1 flex flex-col gap-1">
            {merit.today.map((one) => (
              <li key={one.milestone} className="flex items-center gap-2">
                {one.done ? (
                  <Sprite id="ui.mark.done" scale={2} />
                ) : (
                  <span className="inline-block w-8" />
                )}
                <span className="flex-1">{nameOf(one.milestone)}</span>
                <span className="text-ink-2">
                  {t("ui.merit.progress", {
                    value: Math.min(one.value, one.target),
                    target: one.target,
                  })}
                </span>
              </li>
            ))}
          </ul>
        )}
        <p className="mt-1 text-sm text-ink-2">{t("ui.merit.todayHint")}</p>
      </section>

      <section>
        <h2 className="font-bold">
          {t("ui.merit.lifetime", { done: merit.lifetime.length, all: lifetime.length })}
        </h2>
        <ul className="mt-1 grid grid-cols-1 gap-x-4 text-sm sm:grid-cols-2">
          {lifetime.map((one) => {
            const done = merit.lifetime.includes(one.id);
            return (
              <li key={one.id} className={done ? "" : "text-ink-2"}>
                {done ? "+ " : ""}
                {t(one.name as StringKey)} {t("ui.merit.worth", { merit: one.merit })}
              </li>
            );
          })}
        </ul>
      </section>

      <section>
        <h2 className="font-bold">{t("ui.merit.licenses")}</h2>
        <ul className="mt-1 flex flex-col gap-2">
          {content.licenses.map((license) => {
            const held = merit.licenses.includes(license.id);
            const open = licenseOpen(license.requires, flags);
            return (
              <li key={license.id} className="flex flex-wrap items-center gap-2">
                <Sprite id={license.icon} scale={2} />
                <span className="min-w-0 flex-1">
                  <span className="font-bold">{t(license.name as StringKey)}</span>{" "}
                  <span className="text-sm text-ink-2">{t(license.text as StringKey)}</span>
                </span>
                {held ? (
                  <span className="text-ink-2">{t("ui.merit.held")}</span>
                ) : open ? (
                  <Button
                    quiet={merit.merit < license.merit}
                    onClick={() => buyLicense(license.id)}
                  >
                    {t("ui.merit.buy", { merit: license.merit })}
                  </Button>
                ) : (
                  <span className="text-ink-2">{t("ui.merit.afterBloom")}</span>
                )}
              </li>
            );
          })}
        </ul>
        <p className="mt-1 text-sm text-ink-2">{t("ui.merit.licenseHint")}</p>
      </section>
    </div>
  );
}

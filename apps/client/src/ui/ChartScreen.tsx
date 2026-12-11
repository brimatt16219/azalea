import { content, type StringKey } from "@azalea/content";
import { t } from "../i18n";
import { usePlay } from "../services";
import { chartEntries, placeName, placeOfZone, type ChartBlock, type ChartEntry } from "./chart";
import { Button } from "./controls";
import { windName } from "./days";
import { helmHeadings, windOfSky, type HeadingBlock } from "./helm";
import { Sheet } from "./Sheet";
import { Tonight } from "./StarScreens";

const frame = "px-frame bg-sky-4 [--frame:var(--color-wood-4)]";

/** What the line under a place says when the boat cannot go there. */
const BLOCKED: Record<ChartBlock, StringKey> = {
  here: "ui.chart.here",
  too_far: "ui.chart.tooFar",
  storms: "ui.chart.storms",
  not_discovered: "ui.chart.notDiscovered",
};

const sameDestination = (a: ChartEntry["to"], b: ChartEntry["to"]) =>
  a.kind === b.kind && (a.kind === "home" || ("id" in a && "id" in b && a.id === b.id));

/**
 * The sky chart (docs/26-milestone-v0.5-spec.md, 5.5 to 5.7, 11.1): the
 * regions, home, the islands found or seen in the clouds and the drifting
 * islands about, each found island with how much of it is done. In a boat at
 * a dock the helmsman picks where it sails; the others wait for them. The
 * list works the same with a finger, a mouse and a pad; the map only shows.
 */
export function ChartScreen() {
  const panel = usePlay((state) => state.panel);
  const close = usePlay((state) => state.close);
  const sky = usePlay((state) => state.skyChart);
  const flags = usePlay((state) => state.flags);
  const zoneId = usePlay((state) => state.zoneId);
  const day = usePlay((state) => state.sky.day);
  const aboard = usePlay((state) => state.aboard);
  const boatOp = usePlay((state) => state.boatOp);
  const inBoat = panel?.kind === "chart" && panel.boat && aboard !== null;
  const helm = inBoat && aboard.helm;
  const entries = chartEntries(sky, flags, placeOfZone(zoneId), day);
  // Getting out closes the chart; closing it from a boat is getting out.
  const leave = () => {
    if (inBoat) boatOp({ op: "leave" });
    close();
  };
  return (
    <Sheet title={t("ui.chart.title")} onClose={leave}>
      <ChartMap entries={entries} />
      {/* Tonight's sky (v0.9, 11.1): what is up and when the next shower falls. */}
      <div className="mt-2">
        <Tonight day={day} />
      </div>
      {sky.voyage && (
        <p className="mt-2 text-sm font-bold">
          {t("ui.helm.sailing", {
            region: t(
              (content.regions.find((one) => one.id === sky.voyage?.to)?.name ??
                "ui.chart.unknown") as StringKey,
            ),
            day: sky.voyage.arriveDay,
          })}
        </p>
      )}
      {inBoat && (
        <p className="mt-2 text-sm text-ink-2" data-testid="chart-helm">
          {t(helm ? "ui.chart.pick" : "ui.chart.waiting")}
        </p>
      )}
      <ul className="mt-2 flex flex-col gap-2" data-testid="chart-places">
        {entries.map((entry) => (
          <li
            key={entry.to.kind + ("id" in entry.to ? entry.to.id : "")}
            className={`${frame} flex items-center gap-2 px-3 py-2`}
          >
            <div className="flex min-w-0 flex-1 flex-col">
              <span className="font-bold">{entry.name}</span>
              <span className="text-sm text-ink-2">{regionLine(entry)}</span>
              {entry.block && entry.block !== "here" && (
                <span className="text-sm text-ink-2">{t(BLOCKED[entry.block])}</span>
              )}
            </div>
            {helm && (
              <Button
                disabled={entry.block !== null}
                onClick={() => boatOp({ op: "set", to: entry.to })}
                data-testid="chart-sail"
              >
                {entry.block === "here" ? t("ui.chart.here") : t("ui.chart.sail")}
              </Button>
            )}
          </li>
        ))}
      </ul>
      {inBoat && (
        <div className="mt-3 flex justify-end">
          <Button onClick={leave}>{t("ui.chart.getOut")}</Button>
        </div>
      )}
      {!inBoat && entries.some((entry) => sameDestination(entry.to, { kind: "home" })) && (
        <p className="mt-2 text-sm text-ink-2">{t("ui.chart.text")}</p>
      )}
    </Sheet>
  );
}

/** The region, how much of a found island is done, and when a drift leaves. */
function regionLine(entry: ChartEntry): string {
  const region = content.regions.find((one) => one.id === entry.region);
  const parts = [region ? t(region.name as StringKey) : ""];
  if (entry.completion) parts.push(t("ui.chart.done", entry.completion));
  if (entry.leavesIn !== null) parts.push(t("ui.chart.leaves", { days: entry.leavesIn }));
  return parts.filter((part) => part !== "").join(" · ");
}

/** The chart drawn small: each region's name where it lies, and a mark for each place. */
function ChartMap({ entries }: { entries: readonly ChartEntry[] }) {
  return (
    <div className="relative mt-2 aspect-[3/2] w-full bg-sky-3" aria-hidden="true">
      {content.regions.map((region) => (
        <span
          key={region.id}
          className="absolute -translate-x-1/2 text-xs text-ink-2"
          style={{ left: `${region.chart[0] * 100}%`, top: `${region.chart[1] * 100 + 4}%` }}
        >
          {t(region.name as StringKey)}
        </span>
      ))}
      {entries.map((entry) => (
        <span
          key={entry.to.kind + ("id" in entry.to ? entry.to.id : "")}
          className={`absolute h-2 w-2 -translate-x-1/2 -translate-y-1/2 ${
            entry.to.kind === "home" ? "bg-petal-3" : entry.found ? "bg-grass-3" : "bg-ink-2"
          }`}
          style={{ left: `${entry.x * 100}%`, top: `${entry.y * 100}%` }}
        />
      ))}
    </div>
  );
}

/** On a voyage (5.5): where the boat goes, what it caught and how to steer. */
export function VoyageBar() {
  const voyage = usePlay((state) => state.voyage);
  const zoneId = usePlay((state) => state.zoneId);
  const sky = usePlay((state) => state.skyChart);
  if (!voyage || voyage.zoneId !== zoneId) return null;
  return (
    <div
      role="status"
      className="px-frame flex w-60 flex-col gap-1 bg-glow-3 px-2 py-1 text-sm [--frame:var(--color-wood-4)]"
    >
      <p className="font-bold">{t("ui.voyage.to", { place: placeName(voyage.to, sky) })}</p>
      <p>{t("ui.voyage.caught", { count: voyage.caught.length })}</p>
      <p className="text-ink-2">{t("ui.voyage.steer")}</p>
    </div>
  );
}

/** What the line under a heading says when it cannot be set. */
const HEADING_BLOCKED: Record<HeadingBlock, StringKey> = {
  no_sails: "ui.helm.noSails",
  under_way: "ui.helm.underWay",
};

/**
 * The Helm (5.11, D-192): where home is, the voyage under way, how much sail
 * it has and today's wind, and a heading for each region next to it with the
 * days it would take. A list of buttons, so a finger, a mouse and a pad all
 * work it.
 */
export function HelmScreen() {
  const close = usePlay((state) => state.close);
  const skyChart = usePlay((state) => state.skyChart);
  const sky = usePlay((state) => state.sky);
  const sails = usePlay((state) => state.helmSails);
  const setHeading = usePlay((state) => state.setHeading);
  const regionName = (id: string) => {
    const def = content.regions.find((one) => one.id === id);
    return def ? t(def.name as StringKey) : id;
  };
  const here = content.regions.find((one) => one.id === skyChart.region);
  const headings = sails === null ? [] : helmHeadings(skyChart, sky, windOfSky(sky.wind), sails);
  return (
    <Sheet title={t("ui.helm.title")} onClose={close}>
      <p data-testid="helm-here">{t("ui.helm.here", { region: regionName(skyChart.region) })}</p>
      {here && <p className="text-sm text-ink-2">{t(here.text as StringKey)}</p>}
      {skyChart.voyage && (
        <p className="mt-1 font-bold">
          {t("ui.helm.sailing", {
            region: regionName(skyChart.voyage.to),
            day: skyChart.voyage.arriveDay,
          })}
        </p>
      )}
      {skyChart.song && <p className="text-sm text-ink-2">{t("ui.helm.song")}</p>}
      <p className="mt-1 text-sm" data-testid="helm-sails">
        {sails === null
          ? t("ui.helm.counting")
          : t("ui.helm.sails", { count: sails, wind: windName(sky.wind) || windName("calm") })}
      </p>
      <ul className="mt-2 flex flex-col gap-2" data-testid="helm-headings">
        {headings.map((heading) => (
          <li key={heading.region} className={`${frame} flex items-center gap-2 px-3 py-2`}>
            <div className="flex min-w-0 flex-1 flex-col">
              <span className="font-bold">{regionName(heading.region)}</span>
              <span className="text-sm text-ink-2">
                {t("ui.helm.days", {
                  days: Math.round(heading.days * 10) / 10,
                  day: heading.arriveDay,
                })}
              </span>
              {heading.block && (
                <span className="text-sm text-ink-2">{t(HEADING_BLOCKED[heading.block])}</span>
              )}
            </div>
            <Button
              disabled={heading.block !== null}
              onClick={() => setHeading(heading.region)}
              data-testid="helm-set"
            >
              {t("ui.helm.set")}
            </Button>
          </li>
        ))}
      </ul>
    </Sheet>
  );
}

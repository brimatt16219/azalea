import { balance, constellationDef, skyTonight, starfallList, starLevel } from "@azalea/content";
import { useEffect, useMemo, useRef, useState } from "react";
import { t } from "../i18n";
import { usePlay } from "../services";
import { Button } from "./controls";
import { stackLabel } from "./quality";
import { Sheet } from "./Sheet";
import {
  constellationName,
  crystalStats,
  crystalsIn,
  nearestStar,
  nightAt,
  pointsLeft,
  toggleLine,
  traceBoard,
  traceable,
  webOf,
  type TraceStar,
} from "./stars";

const card = "px-frame flex flex-col gap-1 bg-sky-4 px-3 py-2 [--frame:var(--color-wood-4)]";
const BOARD = 300;

/** Today's day and hour of the clock, from the synced sky. */
function useClock(): { day: number; hour: number } {
  const sky = usePlay((state) => state.sky);
  return { day: sky.day, hour: (balance.time.dayStartHour + sky.minute / 60) % 24 };
}

/**
 * The tracing board (11.1, 12): the patch of tonight's sky, the shape's
 * stars hidden among others. Click a star then another, or drag from one to
 * another, to join them; joining two again takes the line back. On a pad
 * the stars are buttons in order, so focus steps from star to star, A joins
 * and B (the Sheet's back) leaves.
 */
function TraceBoard({
  id,
  onBack,
  guide = false,
}: {
  id: string;
  onBack: () => void;
  /** Shows the shape's own lines faintly: a boss's opening is short (D-371). */
  guide?: boolean;
}) {
  const { day } = useClock();
  const trace = usePlay((state) => state.trace);
  const stars = useMemo(() => traceBoard(id, day), [id, day]);
  const [lines, setLines] = useState<(readonly [number, number])[]>([]);
  const [from, setFrom] = useState<number | null>(null);
  const svg = useRef<SVGSVGElement>(null);
  const dragging = useRef<number | null>(null);

  const join = (star: TraceStar) => {
    if (from === null) {
      setFrom(star.index);
      return;
    }
    setLines((old) => toggleLine(old, from, star.index));
    setFrom(null);
  };
  const pointAt = (event: { clientX: number; clientY: number }) => {
    const box = svg.current?.getBoundingClientRect();
    if (!box) return undefined;
    return nearestStar(
      stars,
      (event.clientX - box.left) / box.width,
      (event.clientY - box.top) / box.height,
    );
  };
  const at = (index: number) => stars[index];
  const constellation = constellationDef(id);

  return (
    <div className="flex flex-col gap-2">
      <p className="text-sm">{t("ui.stars.hint")}</p>
      <svg
        ref={svg}
        viewBox={`0 0 ${BOARD} ${BOARD}`}
        className="w-full max-w-[300px] touch-none self-center bg-ink-1"
        role="group"
        aria-label={constellationName(id)}
        onPointerDown={(event) => {
          dragging.current = pointAt(event)?.index ?? null;
        }}
        onPointerUp={(event) => {
          // A tap picks the star nearest the pointer; a drag joins where it began and ended.
          const start = dragging.current;
          dragging.current = null;
          const star = pointAt(event);
          if (!star) return;
          if (start !== null && star.index !== start) {
            setLines((old) => toggleLine(old, start, star.index));
            setFrom(null);
          } else {
            join(star);
          }
        }}
      >
        {guide &&
          constellation?.lines.map(([a, b]) => {
            const p = at(a);
            const q = at(b);
            if (!p || !q) return null;
            return (
              <line
                key={`guide-${a}-${b}`}
                x1={p.x * BOARD}
                y1={p.y * BOARD}
                x2={q.x * BOARD}
                y2={q.y * BOARD}
                stroke="var(--color-sky-2)"
                strokeWidth={1}
                strokeDasharray="3 3"
              />
            );
          })}
        {lines.map(([a, b]) => {
          const p = at(a);
          const q = at(b);
          if (!p || !q) return null;
          return (
            <line
              key={`${a}-${b}`}
              x1={p.x * BOARD}
              y1={p.y * BOARD}
              x2={q.x * BOARD}
              y2={q.y * BOARD}
              stroke="var(--color-sky-3)"
              strokeWidth={2}
            />
          );
        })}
        {stars.map((star) => (
          <g key={star.index}>
            <circle
              cx={star.x * BOARD}
              cy={star.y * BOARD}
              r={from === star.index ? 6 : 3}
              fill={from === star.index ? "var(--color-glow-3)" : "var(--color-sky-4)"}
            />
            <circle
              cx={star.x * BOARD}
              cy={star.y * BOARD}
              fill="transparent"
              r={6}
              role="button"
              tabIndex={0}
              aria-label={t("ui.stars.star", { n: star.index + 1 })}
              onKeyDown={(event) => {
                if (event.key === "Enter" || event.key === " ") {
                  event.preventDefault();
                  join(star);
                }
              }}
            />
          </g>
        ))}
      </svg>
      <p className="text-sm">{t("ui.stars.lines", { n: lines.length })}</p>
      <div className="flex flex-wrap gap-2">
        <Button
          onClick={() => {
            trace(id, lines);
          }}
          disabled={lines.length < (constellation?.lines.length ?? 1)}
        >
          {t("ui.stars.trace")}
        </Button>
        <Button quiet onClick={() => setLines((old) => old.slice(0, -1))}>
          {t("ui.stars.undo")}
        </Button>
        <Button
          quiet
          onClick={() => {
            setLines([]);
            setFrom(null);
          }}
        >
          {t("ui.stars.clear")}
        </Button>
        <Button quiet onClick={onBack}>
          {t("ui.stars.back")}
        </Button>
      </div>
    </div>
  );
}

/** Tonight's sky in words: what is up, a shower, the next shower (11.1). */
export function Tonight({ day }: { day: number }) {
  const sky = skyTonight(day);
  let next = day;
  while (!skyTonight(next).shower && next < day + 120) next++;
  return (
    <div className="text-sm" data-testid="tonight">
      <p className="font-bold">{t("ui.stars.tonight")}</p>
      <p>
        {sky.up.length > 0
          ? sky.up
              .map(
                (id) =>
                  `${constellationName(id)} (${t(`ui.stars.class.${constellationDef(id)?.class ?? "bright"}`)})`,
              )
              .join(", ")
          : t("ui.stars.none")}
      </p>
      <p>{sky.shower ? t("ui.stars.shower") : t("ui.stars.nextShower", { day: next })}</p>
    </div>
  );
}

/**
 * The seconds a shifting boss's opening has left; the board closes by itself
 * when the opening ends, traced or not (D-370, D-371).
 */
function BossOpening({ constellation }: { constellation: string }) {
  const boss = usePlay((state) => state.boss);
  const close = usePlay((state) => state.close);
  const open = boss?.sky?.open === constellation;
  useEffect(() => {
    if (!open) close();
  }, [open, close]);
  return (
    <p className="text-sm" role="status">
      {t("ui.stars.bossOpen", { s: boss?.sky?.secondsLeft ?? 0 })}
    </p>
  );
}

/** Tracing tonight's sky, through the Looking Glass or the telescope (11.1). */
export function StargazeScreen() {
  const panel = usePlay((state) => state.panel);
  const close = usePlay((state) => state.close);
  const stars = usePlay((state) => state.stars);
  const { day, hour } = useClock();
  const [picked, setPicked] = useState<string | null>(null);
  const traced = stars.traced;
  useEffect(() => {
    // A trace accepted leaves the board.
    if (picked && traced.includes(picked)) setPicked(null);
  }, [picked, traced]);
  if (panel?.kind !== "stargaze") return null;
  // A trace plate or a shifting boss names its constellation: its board opens at once,
  // by day as well (5.8, D-371).
  if (panel.plate) {
    return (
      <Sheet title={constellationName(panel.plate)} onClose={close}>
        <div className="mt-3 flex flex-col gap-3" data-testid="stargaze">
          {panel.creature !== undefined && <BossOpening constellation={panel.plate} />}
          <TraceBoard id={panel.plate} onBack={close} guide={panel.creature !== undefined} />
        </div>
      </Sheet>
    );
  }
  // Starfall's contest lists its own constellations, whatever is up (v0.9, 5.10).
  const list = panel.contest ? starfallList(day) : traceable(day, panel.cell !== null);
  return (
    <Sheet title={t("ui.stars.title")} onClose={close}>
      <div className="mt-3 flex flex-col gap-3" data-testid="stargaze">
        {!nightAt(hour) ? (
          <p>{t("ui.stars.day")}</p>
        ) : picked ? (
          <TraceBoard id={picked} onBack={() => setPicked(null)} />
        ) : (
          <>
            <Tonight day={day} />
            <p className="text-sm">{list.length > 0 ? t("ui.stars.pick") : t("ui.stars.none")}</p>
            <ul className="flex flex-col gap-2">
              {list.map((id) => (
                <li key={id} className={card}>
                  <div className="flex items-center justify-between gap-2">
                    <span>
                      <span className="font-bold">{constellationName(id)}</span>{" "}
                      <span className="text-sm text-ink-2">
                        {t(`ui.stars.class.${constellationDef(id)?.class ?? "bright"}`)}
                        {traced.includes(id) ? `, ${t("ui.stars.traced")}` : ""}
                      </span>
                    </span>
                    <Button onClick={() => setPicked(id)}>{t("ui.stars.trace")}</Button>
                  </div>
                </li>
              ))}
            </ul>
          </>
        )}
      </div>
    </Sheet>
  );
}

/** The attunement altar (11.1): attuning, the web, and a crystal's ritual. */
export function StarAltarScreen() {
  const panel = usePlay((state) => state.panel);
  const close = usePlay((state) => state.close);
  const stars = usePlay((state) => state.stars);
  const inventory = usePlay((state) => state.inventory);
  const attune = usePlay((state) => state.attuneStars);
  const takePerk = usePlay((state) => state.takePerk);
  const crystal = usePlay((state) => state.crystal);
  const { day, hour } = useClock();
  if (panel?.kind !== "starAltar") return null;
  const up = skyTonight(day).up;
  const night = nightAt(hour);
  const bright = stars.traced.filter((id) => constellationDef(id)?.class === "bright");
  const dim = stars.traced.filter((id) => constellationDef(id)?.class === "dim" && up.includes(id));
  const web = webOf(stars);
  const crystals = crystalsIn(inventory);
  return (
    <Sheet title={t("ui.altar.title")} onClose={close}>
      <div className="mt-3 flex flex-col gap-3" data-testid="star-altar">
        <p>
          {stars.attuned
            ? t("ui.altar.attunedTo", { name: constellationName(stars.attuned) })
            : t("ui.altar.notAttuned")}
        </p>
        {stars.attuned && <p className="text-sm text-ink-2">{t("ui.altar.shift")}</p>}
        <ul className="flex flex-col gap-2">
          {bright.map((id) => (
            <li key={id} className={card}>
              <div className="flex items-center justify-between gap-2">
                <span className="font-bold">{constellationName(id)}</span>
                <Button
                  disabled={!night || !up.includes(id) || stars.attuned === id}
                  onClick={() => attune(id)}
                >
                  {t("ui.altar.attune")}
                </Button>
              </div>
            </li>
          ))}
        </ul>
        {web.length > 0 && (
          <section aria-label={t("ui.altar.web")}>
            <h2 className="text-lg font-bold">{t("ui.altar.web")}</h2>
            <p className="text-sm">
              {t("ui.altar.points", { n: pointsLeft(stars), level: starLevel(stars.xp) })}
            </p>
            <ul className="mt-2 grid grid-cols-1 gap-1 sm:grid-cols-2">
              {web.map((perk) => (
                <li key={perk.id} className="flex items-center justify-between gap-2 text-sm">
                  <span className={perk.taken ? "font-bold" : perk.open ? "" : "text-ink-2"}>
                    {perk.index === "key" ? `${t("ui.altar.key")}: ` : ""}
                    {perk.text}
                  </span>
                  {perk.taken ? (
                    <span>{t("ui.altar.taken")}</span>
                  ) : (
                    <Button
                      disabled={!perk.open || pointsLeft(stars) === 0}
                      onClick={() => takePerk(perk.id)}
                    >
                      {t("ui.altar.take")}
                    </Button>
                  )}
                </li>
              ))}
            </ul>
          </section>
        )}
        <section aria-label={t("ui.altar.crystals")}>
          <h2 className="text-lg font-bold">{t("ui.altar.crystals")}</h2>
          <p className="text-sm">{t("ui.altar.crystalsHint")}</p>
          {crystals.length === 0 ? (
            <p className="text-sm text-ink-2">{t("ui.altar.noCrystal")}</p>
          ) : (
            <ul className="mt-1 flex flex-col gap-1">
              {crystals.map(({ slot, stack }) => (
                <li key={slot} className="flex flex-wrap items-center gap-2 text-sm">
                  <span className="flex-1">
                    {stackLabel(stack)}: {t("ui.crystal.stats", crystalStats(stack) as never)}
                  </span>
                  {dim.map((id) => (
                    <Button
                      key={id}
                      disabled={!night}
                      onClick={() => crystal("attune", slot, undefined, id)}
                    >
                      {constellationName(id)}
                    </Button>
                  ))}
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </Sheet>
  );
}

/** Crystals cut at a grindstone, or two merged at the starlight altar (5.3). */
export function CrystalScreen() {
  const panel = usePlay((state) => state.panel);
  const close = usePlay((state) => state.close);
  const inventory = usePlay((state) => state.inventory);
  const crystal = usePlay((state) => state.crystal);
  const [first, setFirst] = useState<number | null>(null);
  if (panel?.kind !== "crystals") return null;
  const crystals = crystalsIn(inventory);
  const merging = panel.op === "merge";
  return (
    <Sheet title={t(merging ? "ui.crystals.mergeTitle" : "ui.crystals.cutTitle")} onClose={close}>
      <div className="mt-3 flex flex-col gap-2" data-testid="crystals">
        <p className="text-sm">{t(merging ? "ui.crystals.mergeHint" : "ui.crystals.cutHint")}</p>
        {crystals.length === 0 && <p className="text-ink-2">{t("ui.altar.noCrystal")}</p>}
        <ul className="flex flex-col gap-1">
          {crystals.map(({ slot, stack }) => (
            <li key={slot} className="flex flex-wrap items-center gap-2 text-sm">
              <span className={`flex-1 ${first === slot ? "font-bold" : ""}`}>
                {stackLabel(stack)}: {t("ui.crystal.stats", crystalStats(stack) as never)}
              </span>
              {merging ? (
                first === null ? (
                  <Button onClick={() => setFirst(slot)}>{t("ui.crystals.pickFirst")}</Button>
                ) : first === slot && stack.count < 2 ? null : (
                  <Button
                    onClick={() => {
                      crystal("merge", first, slot);
                      setFirst(null);
                    }}
                  >
                    {t("ui.crystals.with")}
                  </Button>
                )
              ) : (
                <Button
                  disabled={crystalStats(stack).size <= 1}
                  onClick={() => crystal("cut", slot)}
                >
                  {t("ui.crystals.cut")}
                </Button>
              )}
            </li>
          ))}
        </ul>
      </div>
    </Sheet>
  );
}

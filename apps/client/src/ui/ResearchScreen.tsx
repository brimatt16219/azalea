import { balance, type AspectAmount, type StringKey } from "@azalea/content";
import type { Research } from "@azalea/protocol";
import { t } from "../i18n";
import { usePlay } from "../services";
import { Button } from "./controls";
import { Sheet } from "./Sheet";
import { Sprite } from "./sprites";
import {
  ASPECT_ORDER,
  aspectName,
  aspectRamp,
  aspectSprite,
  boardOf,
  entryCost,
  journalRows,
  linksOf,
  shortOf,
  type BoardHex,
  type JournalRow,
} from "./research";
import { lookups } from "../net/WorldMirror";

const frame = "px-frame [--frame:var(--color-wood-4)]";
/** A hex's size on the board: its middle to a corner, in CSS pixels. Seven across fit 360 wide. */
const HEX = 21;
/** A pointy-topped hex, cut with hard edges (D-048). */
const HEX_CLIP = "polygon(50% 0, 100% 25%, 100% 75%, 50% 100%, 0 75%, 0 25%)";

/** An aspect's icon with a number: points held, or points a layout costs. */
function AspectCount({ one, short = false }: { one: AspectAmount; short?: boolean }) {
  return (
    <span
      className={`flex items-center gap-1 text-sm tabular-nums ${short ? "text-warm-1" : ""}`}
      title={aspectName(one.aspect)}
    >
      <Sprite id={aspectSprite(one.aspect)} scale={1} />
      <span>{one.amount}</span>
      <span className="sr-only">{aspectName(one.aspect)}</span>
    </span>
  );
}

/** Our points by aspect, every aspect we hold any of. */
function Points({ points }: { points: Research["points"] }) {
  const held = ASPECT_ORDER.filter((id) => (points[id] ?? 0) > 0);
  if (held.length === 0) return <p className="mt-2 text-ink-2">{t("ui.desk.noPoints")}</p>;
  return (
    <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1" aria-label={t("ui.desk.points")}>
      {held.map((aspect) => (
        <AspectCount key={aspect} one={{ aspect, amount: points[aspect] ?? 0 }} />
      ))}
    </div>
  );
}

/** One entry of the Field Journal: what it opens, and Study, Copy or what it waits for. */
function JournalEntry({ row, canCopy }: { row: JournalRow; canCopy: boolean }) {
  const open = usePlay((state) => state.deskEntry);
  const copy = usePlay((state) => state.copyNote);
  const research = usePlay((state) => state.research);
  const hinted = usePlay((state) => row.def.id in state.hints);
  const { def, state } = row;
  const cost = entryCost(def, []);
  return (
    <li className={`${frame} flex flex-wrap items-center gap-2 px-2 py-1`}>
      <div className="min-w-0 flex-1">
        <p className={`font-bold ${state === "locked" ? "text-ink-2" : ""}`}>
          {t(def.name as StringKey)}
          {state === "known" && <span className="ml-2 text-sm">{t("ui.desk.known")}</span>}
          {hinted && state === "open" && (
            <span className="ml-2 text-sm">{t("ui.desk.hinted")}</span>
          )}
        </p>
        <p className="text-sm">{t(def.description as StringKey)}</p>
        {state === "open" && (
          <div className="mt-1 flex flex-wrap items-center gap-2">
            <span className="text-sm">{t("ui.desk.cost")}</span>
            {cost.map((one) => (
              <AspectCount
                key={one.aspect}
                one={one}
                short={(research.points[one.aspect] ?? 0) < one.amount}
              />
            ))}
          </div>
        )}
        {state === "locked" && (
          <p className="text-sm text-ink-2">
            {t("ui.desk.waits", {
              list: row.waits
                .map((id) => {
                  const name = lookups.research(id)?.name;
                  return name ? t(name as StringKey) : id;
                })
                .join(", "),
            })}
          </p>
        )}
      </div>
      {state === "open" && <Button onClick={() => open(def.id)}>{t("ui.desk.study")}</Button>}
      {state === "known" && (
        <Button quiet disabled={!canCopy} onClick={() => copy(def.id)}>
          {t("ui.desk.copy")}
        </Button>
      )}
    </li>
  );
}

/** What a hex says to a screen reader. */
function hexLabel(hex: BoardHex): string {
  const where = `${hex.q}, ${hex.r}`;
  switch (hex.look.kind) {
    case "end":
      return t("ui.desk.hexEnd", { where, aspect: aspectName(hex.look.aspect) });
    case "placed":
      return t("ui.desk.hexPlaced", { where, aspect: aspectName(hex.look.aspect) });
    case "blocked":
      return t("ui.desk.hexBlocked", { where });
    default:
      return hex.hint
        ? t("ui.desk.hexHint", { where, aspect: aspectName(hex.hint) })
        : t("ui.desk.hexFree", { where });
  }
}

/** One hex of the board, a button with hard edges. */
function HexButton({ hex, onPress }: { hex: BoardHex; onPress: () => void }) {
  const width = Math.sqrt(3) * HEX;
  const height = 2 * HEX;
  const { look } = hex;
  const aspect = look.kind === "end" || look.kind === "placed" ? look.aspect : null;
  const ramp = aspect ? aspectRamp(aspect) : null;
  // An end is ringed in glow; a joined hex is lit, the rest sit darker.
  const fill =
    look.kind === "blocked"
      ? "var(--color-stone-1)"
      : ramp
        ? `var(--color-${ramp}-${hex.joined ? 3 : 2})`
        : "var(--color-stone-4)";
  const ring =
    look.kind === "end"
      ? "var(--color-glow-3)"
      : hex.hint
        ? "var(--color-petal-4)"
        : "var(--color-ink-2)";
  return (
    <button
      type="button"
      aria-label={hexLabel(hex)}
      disabled={look.kind === "blocked" || look.kind === "end"}
      onClick={onPress}
      className="px-focus absolute flex items-center justify-center"
      style={{
        left: hex.cx - width / 2,
        top: hex.cy - height / 2,
        width,
        height,
        clipPath: HEX_CLIP,
        background: ring,
      }}
    >
      <span
        className="flex items-center justify-center"
        style={{ width: width - 4, height: height - 4, clipPath: HEX_CLIP, background: fill }}
      >
        {aspect && <Sprite id={aspectSprite(aspect)} scale={1} />}
        {!aspect && hex.hint && (
          <Sprite id={aspectSprite(hex.hint)} scale={1} className="opacity-50" />
        )}
      </span>
    </button>
  );
}

/** The hex puzzle of one entry: pick an aspect, then a hex (11.1, 12). */
function Puzzle({ entry }: { entry: string }) {
  const panel = usePlay((state) => state.panel);
  const puzzle = usePlay((state) => state.puzzle);
  const hints = usePlay((state) => state.hints);
  const research = usePlay((state) => state.research);
  const back = usePlay((state) => state.deskEntry);
  const pickAspect = usePlay((state) => state.deskAspect);
  const press = usePlay((state) => state.deskPress);
  const takeBack = usePlay((state) => state.deskTakeBack);
  const clear = usePlay((state) => state.deskClear);
  const solve = usePlay((state) => state.deskSolve);
  const def = lookups.research(entry);
  if (panel?.kind !== "desk" || !def) return null;
  const name = t(def.name as StringKey);
  const heading = (
    <div className="mt-3 flex flex-wrap items-center gap-2">
      <Button quiet onClick={() => back(null)}>
        {t("ui.desk.journal")}
      </Button>
      <p className="min-w-0 flex-1 font-bold">{name}</p>
    </div>
  );
  if (!puzzle || puzzle.entry !== entry) {
    return (
      <>
        {heading}
        <p className="mt-2 text-ink-2">{t("ui.common.loading")}</p>
      </>
    );
  }
  const shown = { ...puzzle, hint: puzzle.hint ?? hints[entry] ?? null };
  const board = boardOf(shown, panel.placements, HEX);
  const cost = entryCost(def, panel.placements);
  const short = shortOf(cost, research.points);
  const picked = panel.aspect;
  return (
    <>
      {heading}
      <p className="mt-1 text-sm text-ink-2">{t("ui.desk.puzzleHint")}</p>
      <div className="mt-2 flex flex-wrap gap-1" role="group" aria-label={t("ui.desk.pickAspect")}>
        {ASPECT_ORDER.map((aspect) => (
          <Button
            key={aspect}
            quiet
            active={picked === aspect}
            className="!min-h-9 !px-2 !py-1"
            aria-label={`${aspectName(aspect)} ${research.points[aspect] ?? 0}`}
            onClick={() => pickAspect(picked === aspect ? null : aspect)}
          >
            <span className="flex items-center gap-1 text-sm tabular-nums">
              <Sprite id={aspectSprite(aspect)} scale={1} />
              {research.points[aspect] ?? 0}
            </span>
          </Button>
        ))}
      </div>
      <p className="mt-1 min-h-5 text-sm">
        {picked
          ? t("ui.desk.links", {
              aspect: aspectName(picked),
              list: linksOf(picked).map(aspectName).join(", "),
            })
          : t("ui.desk.pickFirst")}
      </p>
      <div className="mt-2 flex justify-center">
        <div className="relative" style={{ width: board.width, height: board.height }}>
          <svg
            aria-hidden
            className="pointer-events-none absolute inset-0"
            width={board.width}
            height={board.height}
          >
            {board.links.map((link, i) => (
              <line
                key={i}
                x1={link.from.cx}
                y1={link.from.cy}
                x2={link.to.cx}
                y2={link.to.cy}
                stroke={link.joined ? "var(--color-glow-3)" : "var(--color-ink-2)"}
                strokeWidth={link.joined ? 4 : 2}
                shapeRendering="crispEdges"
              />
            ))}
          </svg>
          {board.hexes.map((hex) => (
            <HexButton key={hex.key} hex={hex} onPress={() => press(hex)} />
          ))}
        </div>
      </div>
      <p role="status" className="mt-2 text-sm">
        {board.solved ? t("ui.desk.joined") : t("ui.desk.notJoined")}
      </p>
      <div className="mt-1 flex flex-wrap items-center gap-2">
        <span className="text-sm">{t("ui.desk.cost")}</span>
        {cost.map((one) => (
          <AspectCount key={one.aspect} one={one} short={short.includes(one.aspect)} />
        ))}
      </div>
      <div className="mt-2 flex flex-wrap gap-2">
        <Button disabled={!board.solved || short.length > 0} onClick={solve}>
          {t("ui.desk.research")}
        </Button>
        <Button quiet disabled={panel.placements.length === 0} onClick={() => takeBack()}>
          {t("ui.desk.takeBack")}
        </Button>
        <Button quiet disabled={panel.placements.length === 0} onClick={clear}>
          {t("ui.desk.clear")}
        </Button>
      </div>
    </>
  );
}

/**
 * A Research Desk (v0.7, 11.1, D-257): our points, the Field Journal with what
 * each entry opens, costs and waits for, and an entry's hex puzzle.
 */
export function ResearchScreen() {
  const panel = usePlay((state) => state.panel);
  const research = usePlay((state) => state.research);
  const inventory = usePlay((state) => state.inventory);
  const close = usePlay((state) => state.close);
  if (panel?.kind !== "desk") return null;
  const count = (item: string) =>
    inventory.reduce((sum, stack) => sum + (stack?.item === item ? stack.count : 0), 0);
  const { paper, ink } = balance.research.note;
  const canCopy = count("item.paper") >= paper && count("item.ink") >= ink;
  return (
    <Sheet title={t("te.research_desk.name")} onClose={close}>
      <Points points={research.points} />
      {panel.entry ? (
        <Puzzle entry={panel.entry} />
      ) : (
        <>
          <p className="mt-2 text-ink-2">{t("ui.desk.hint", { paper, ink })}</p>
          <ul className="mt-2 flex flex-col gap-2">
            {journalRows(research).map((row) => (
              <JournalEntry key={row.def.id} row={row} canCopy={canCopy} />
            ))}
          </ul>
        </>
      )}
    </Sheet>
  );
}

import { balance } from "@azalea/content";
import type { ItemStack } from "@azalea/protocol";
import { useEffect, useState } from "react";
import { t } from "../i18n";
import { lookups } from "../net/WorldMirror";
import { usePlay } from "../services";
import type { SlotRef } from "../stores/play";
import { bagOrder } from "./bagOrder";
import {
  BREW_SLOTS,
  allBases,
  brewName,
  lackText,
  markClass,
  pageOf,
  refName,
  ritualDone,
  ritualName,
  ritualText,
  stirBlock,
  stirsKey,
  type BrewHint,
} from "./brewing";
import { Button } from "./controls";
import { ItemSlot, itemName } from "./ItemSlot";
import { DIAL_SEGMENTS, dialOf } from "./research";
import { Sheet } from "./Sheet";
import { Sprite } from "./sprites";

/**
 * The cauldron, the brew book and the ritual altar on screen
 * (docs/28-milestone-v0.7-spec.md, 11.1, D-252, D-253, D-254). Every slot is
 * picked, never dragged, so a finger, a mouse and a pad's focus work alike.
 */

const frame = "px-frame bg-glow-3 [--frame:var(--color-wood-4)]";
const grid = "mt-2 grid grid-cols-6 justify-items-center gap-y-1 sm:grid-cols-9";

/** A row of small item sprites, each with its mark under it (green right, amber moved, grey none). */
function MarkedRow({
  items,
  marks,
}: {
  items: readonly string[];
  marks: readonly ("right" | "moved" | "none")[];
}) {
  return (
    <div className="flex flex-wrap items-end gap-1">
      {items.map((item, at) => {
        const mark = marks[at] ?? "none";
        return (
          <div key={`${at}-${item}`} className="flex flex-col items-center">
            {item ? <Sprite id={item} scale={2} /> : <span className="block h-8 w-8" />}
            <span
              className={`mt-[2px] block h-[4px] w-8 ${markClass(mark)}`}
              role="img"
              aria-label={t(`ui.cauldron.mark.${mark}`, {
                name: item ? itemName(item) : t("ui.cauldron.unknownReagent"),
              })}
            />
          </div>
        );
      })}
    </div>
  );
}

/** The bag below a station's slots: pick a thing, then the slot it goes in. */
function BagGrid({
  picked,
  onPick,
}: {
  picked: SlotRef | null;
  onPick: (ref: SlotRef, filled: boolean) => void;
}) {
  const inventory = usePlay((state) => state.inventory);
  return (
    <>
      <h2 className="mt-4 text-lg font-bold">{t("ui.chest.yours")}</h2>
      <div className={grid}>
        {bagOrder(inventory.length).map((slot) => (
          <ItemSlot
            key={slot}
            index={slot + 1}
            scale={2}
            stack={inventory[slot] ?? null}
            chosen={picked?.c === "inv" && picked.slot === slot}
            onPick={() => onPick({ c: "inv", slot }, inventory[slot] != null)}
          />
        ))}
      </div>
    </>
  );
}

/**
 * Picking for a station whose slots mean something: a thing from the bag,
 * then the slot it goes in; a filled slot picked with nothing chosen goes
 * back to the bag.
 */
function useSlotPicking() {
  const move = usePlay((state) => state.move);
  const [picked, setPicked] = useState<SlotRef | null>(null);
  const pick = (ref: SlotRef, filled: boolean) => {
    if (ref.c === "inv") {
      setPicked(filled && !(picked?.c === "inv" && picked.slot === ref.slot) ? ref : null);
      return;
    }
    if (picked) {
      move(picked, ref);
      setPicked(null);
      return;
    }
    if (filled) move(ref, { c: "inv", slot: -1 });
  };
  return { picked, pick };
}

/** One labeled slot of a station. */
function LabeledSlot({
  label,
  stack,
  slot,
  index,
  onPick,
}: {
  label: string;
  stack: ItemStack | null;
  slot: number;
  index: number;
  onPick: (ref: SlotRef, filled: boolean) => void;
}) {
  return (
    <div className="flex flex-col items-center">
      <ItemSlot
        index={index}
        scale={2}
        stack={stack}
        onPick={() => onPick({ c: "container", slot }, stack !== null)}
      />
      <span className="text-sm text-ink-2">{label}</span>
    </div>
  );
}

/** A brew the book knows: what it makes, its base and reagents in order, and its stirs. */
function KnownBrew({ recipeId }: { recipeId: string }) {
  const recipe = lookups.recipe(recipeId);
  if (!recipe) return null;
  const [base, ...reagents] = recipe.inputs;
  const made = recipe.outputs[0]?.item;
  return (
    <li className={`${frame} flex flex-wrap items-center gap-2 px-2 py-1`}>
      {made && <Sprite id={made} scale={2} />}
      <div className="min-w-0 flex-1">
        <p className="font-bold">{brewName(recipe)}</p>
        <p className="text-sm text-ink-2">
          {[base, ...reagents]
            .flatMap((input) =>
              input ? [`${refName(input.ref)}${input.count > 1 ? ` x${input.count}` : ""}`] : [],
            )
            .join(", ")}
        </p>
        <p className="text-sm text-ink-2">
          {t("ui.cauldron.stirsCount", { stirs: recipe.brew?.stirs ?? 1 })}
        </p>
      </div>
    </li>
  );
}

/** A hint toward a brew nobody has made: the closest try and its marks (call 10). */
function HintRow({ hint }: { hint: BrewHint }) {
  return (
    <li className={`${frame} flex flex-wrap items-center gap-2 px-2 py-1`}>
      <div className="min-w-0 flex-1">
        <p className="font-bold">{t("ui.cauldron.unknownBrew", { base: itemName(hint.base) })}</p>
        <MarkedRow items={hint.slots} marks={hint.marks} />
        <p className="text-sm text-ink-2">{t(stirsKey(hint.stirs))}</p>
      </div>
    </li>
  );
}

/** The brew book (the world's, D-235): a page per base. */
function BrewBook({ startBase }: { startBase: string | null }) {
  const book = usePlay((state) => state.brewBook);
  const bases = allBases();
  const [base, setBase] = useState<string>(startBase ?? bases[0] ?? "");
  const page = pageOf(book, base);
  return (
    <section aria-label={t("ui.cauldron.book")} className="mt-3">
      <p className="text-ink-2">{t("ui.cauldron.bookHint")}</p>
      <div className="mt-2 flex flex-wrap gap-2">
        {bases.map((one) => (
          <Button key={one} quiet active={one === base} onClick={() => setBase(one)}>
            {itemName(one)}
          </Button>
        ))}
      </div>
      {page.known.length === 0 && page.hints.length === 0 && (
        <p className="mt-2">{t("ui.cauldron.bookEmpty")}</p>
      )}
      <ul className="mt-2 flex flex-col gap-2">
        {page.known.map((recipe) => (
          <KnownBrew key={recipe.id} recipeId={recipe.id} />
        ))}
        {page.hints.map((hint) => (
          <HintRow key={hint.recipe} hint={hint} />
        ))}
      </ul>
      {page.unknown > 0 && (
        <p className="mt-2 text-sm text-ink-2">
          {t("ui.cauldron.stillUnknown", { count: page.unknown })}
        </p>
      )}
    </section>
  );
}

/**
 * A cauldron (11.1): the base and four reagents in order, the bottles and
 * what it made, Stir with its count, the last try's marks, and the brew
 * book's page for the base in it.
 */
export function CauldronScreen() {
  const container = usePlay((state) => state.container);
  const piece = usePlay((state) => state.pieceState);
  const stir = usePlay((state) => state.stir);
  const close = usePlay((state) => state.close);
  const { picked, pick } = useSlotPicking();
  const [tab, setTab] = useState<"brew" | "book">("brew");
  if (!container) return null;
  const slots = container.slots;
  const base = slots[BREW_SLOTS.base]?.item ?? null;
  const stirs = piece?.brew?.stirs ?? 0;
  const last = piece?.brew?.last;
  const block = stirs > 0 ? null : stirBlock(slots, balance.brewing.bottles);
  const atMost = stirs >= balance.brewing.maxStirs;

  const brew = (
    <>
      <div className="mt-3 flex flex-wrap items-end justify-center gap-2">
        <LabeledSlot
          label={t("ui.cauldron.base")}
          stack={slots[BREW_SLOTS.base] ?? null}
          slot={BREW_SLOTS.base}
          index={1}
          onPick={pick}
        />
        <span aria-hidden className="pb-6 text-ink-2">
          +
        </span>
        {BREW_SLOTS.reagents.map((slot, at) => (
          <LabeledSlot
            key={slot}
            label={t("ui.cauldron.reagent", { n: at + 1 })}
            stack={slots[slot] ?? null}
            slot={slot}
            index={slot + 1}
            onPick={pick}
          />
        ))}
      </div>
      <div className="mt-2 flex flex-wrap items-end justify-center gap-2">
        <LabeledSlot
          label={t("ui.cauldron.bottles", { n: balance.brewing.bottles })}
          stack={slots[BREW_SLOTS.bottles] ?? null}
          slot={BREW_SLOTS.bottles}
          index={6}
          onPick={pick}
        />
        <span aria-hidden className="pb-6 text-ink-2">
          {">"}
        </span>
        <LabeledSlot
          label={t("ui.cauldron.made")}
          stack={slots[BREW_SLOTS.out] ?? null}
          slot={BREW_SLOTS.out}
          index={7}
          onPick={pick}
        />
      </div>
      <div className="mt-3 flex min-h-11 flex-wrap items-center justify-center gap-3">
        <p className="min-w-0 flex-1 text-center" role="status">
          {stirs > 0
            ? t("ui.cauldron.stirring", { stirs, most: balance.brewing.maxStirs })
            : block
              ? t(block)
              : t("ui.cauldron.ready")}
        </p>
        <Button disabled={block !== null || atMost} onClick={stir}>
          {t("ui.cauldron.stir")}
        </Button>
      </div>
      <p className="text-center text-sm text-ink-2">{t("ui.cauldron.heatHint")}</p>
      {last && (
        <section aria-label={t("ui.cauldron.lastTry")} className={`${frame} mt-3 px-2 py-1`}>
          <p className="font-bold">
            {last.made
              ? t("ui.cauldron.lastMade", { name: madeName(last.made) })
              : t("ui.cauldron.lastCloudy")}
          </p>
          <MarkedRow items={last.slots} marks={last.marks} />
          {!last.made && <p className="text-sm text-ink-2">{t(stirsKey(last.stirs))}</p>}
        </section>
      )}
      <BagGrid picked={picked} onPick={pick} />
      <p className="mt-2 text-ink-2">
        {t(picked ? "ui.cauldron.pickSlot" : "ui.cauldron.pickHint")}
      </p>
    </>
  );

  return (
    <Sheet title={t("te.cauldron.name")} onClose={close}>
      <div className="mt-3 flex gap-2">
        <Button quiet active={tab === "brew"} onClick={() => setTab("brew")}>
          {t("ui.cauldron.tab.brew")}
        </Button>
        <Button quiet active={tab === "book"} onClick={() => setTab("book")}>
          {t("ui.cauldron.book")}
        </Button>
      </div>
      {tab === "brew" ? brew : <BrewBook startBase={base} />}
    </Sheet>
  );
}

/** The name of what a brew recipe makes. */
function madeName(recipeId: string): string {
  const recipe = lookups.recipe(recipeId);
  return recipe ? brewName(recipe) : recipeId;
}

/**
 * A ritual altar (11.1): the catalyst on it, every ritual of its station with
 * what each lacks and Begin, and the ritual under way with its progress, or
 * paused while a pedestal it took from is gone. From afar (the Font key,
 * D-254) the catalyst cannot be changed, only the list read and begun.
 */
export function AltarScreen() {
  const panel = usePlay((state) => state.panel);
  const container = usePlay((state) => state.container);
  const rituals = usePlay((state) => state.rituals);
  const piece = usePlay((state) => state.pieceState);
  const begin = usePlay((state) => state.ritual);
  const close = usePlay((state) => state.close);
  const { picked, pick } = useSlotPicking();
  const cell = panel?.kind === "altar" ? panel.cell : null;
  const running = piece?.ritual ?? null;
  const ritualKey = running ? `${running.recipe}:${running.paused}` : "";
  // What each ritual lacks changes as things are laid and a ritual begins or ends: ask again.
  const catalyst = container?.slots[0]?.item ?? "";
  const catalystCount = container?.slots[0]?.count ?? 0;
  const at = cell ? `${cell.x},${cell.y},${cell.z}` : "";
  useEffect(() => {
    const [x, y, z] = at.split(",").map(Number);
    if (at !== "" && ritualKey === "" && x !== undefined && y !== undefined && z !== undefined)
      begin({ x, y, z });
  }, [at, begin, ritualKey, catalyst, catalystCount]);
  if (!cell || panel?.kind !== "altar") return null;
  const same =
    rituals !== null && rituals.x === cell.x && rituals.y === cell.y && rituals.z === cell.z;
  const list = same ? rituals.list : [];

  return (
    <Sheet title={t("te.ritual_altar.name")} onClose={close}>
      {!panel.far && container && (
        <div className="mt-3 flex flex-wrap items-end justify-center gap-2">
          <LabeledSlot
            label={t("ui.altar.catalyst")}
            stack={container.slots[0] ?? null}
            slot={0}
            index={1}
            onPick={pick}
          />
        </div>
      )}
      {panel.far && <p className="mt-2 text-ink-2">{t("ui.altar.far")}</p>}
      {running && (
        <section role="status" className={`${frame} mt-3 px-2 py-1`}>
          <p className="font-bold">{ritualName(running.recipe)}</p>
          <div className="mt-1 h-[6px] bg-wood-2">
            <div
              className={`h-full ${running.paused ? "bg-stone-3" : "bg-petal-3"}`}
              style={{ width: `${Math.round(ritualDone(running.recipe, running.left) * 100)}%` }}
            />
          </div>
          <p className="text-sm">
            {running.paused
              ? t("ui.altar.paused")
              : t("ui.altar.running", { seconds: running.left })}
          </p>
          {running.instability !== undefined && <InstabilityDial value={running.instability} />}
        </section>
      )}
      <p className="mt-3 text-ink-2">{t("ui.altar.hint")}</p>
      {same && list.length === 0 && <p className="mt-2">{t("ui.altar.none")}</p>}
      <ul className="mt-2 flex flex-col gap-2">
        {list.map(({ ritual, lacks, instability }) => (
          <li key={ritual} className={`${frame} flex flex-wrap items-center gap-3 px-2 py-1`}>
            <div className="min-w-0 flex-1">
              <p className="font-bold">{ritualName(ritual)}</p>
              <p className="text-sm">{ritualText(ritual)}</p>
              {instability !== undefined && <InstabilityDial value={instability} />}
              <p className={`text-sm ${lacks.length > 0 ? "text-ink-2" : ""}`}>
                {lacks.length > 0
                  ? t("ui.altar.lacks", { list: lacks.map(lackText).join(", ") })
                  : t("ui.altar.ready")}
              </p>
            </div>
            <Button
              disabled={running !== null || lacks.length > 0}
              onClick={() => begin(cell, ritual)}
            >
              {t("ui.altar.begin")}
            </Button>
          </li>
        ))}
      </ul>
      <div className="mt-2">
        <Button quiet onClick={() => begin(cell)}>
          {t("ui.altar.lookAgain")}
        </Button>
      </div>
      {!panel.far && (
        <>
          <BagGrid picked={picked} onPick={pick} />
          <p className="mt-2 text-ink-2">
            {t(picked ? "ui.cauldron.pickSlot" : "ui.altar.pickHint")}
          </p>
        </>
      )}
    </Sheet>
  );
}

/**
 * An infusion's instability as a small dial of ten segments (11.1, D-258),
 * with its value and mood in words so it reads without its colors.
 */
function InstabilityDial({ value }: { value: number }) {
  const dial = dialOf(value);
  const tone = dial.mood === "wild" ? "bg-warm-3" : "bg-petal-3";
  const text = t("ui.altar.instability", {
    value: dial.value,
    mood: t(`ui.altar.mood.${dial.mood}`),
  });
  return (
    <div
      className="mt-1 flex items-center gap-2"
      role="meter"
      aria-valuemin={0}
      aria-valuemax={DIAL_SEGMENTS}
      aria-valuenow={Number(dial.value)}
      aria-label={text}
    >
      <div className="flex gap-[2px]" aria-hidden="true">
        {Array.from({ length: DIAL_SEGMENTS }, (_, at) => (
          <span key={at} className={`h-[8px] w-[6px] ${at < dial.lit ? tone : "bg-wood-2"}`} />
        ))}
      </div>
      <span className="text-sm">{text}</span>
    </div>
  );
}

/** The Font key's list (D-254): every altar of the zone, to ask one what it lacks from afar. */
export function AltarsScreen() {
  const altars = usePlay((state) => state.altars);
  const ask = usePlay((state) => state.ritual);
  const close = usePlay((state) => state.close);
  return (
    <Sheet title={t("ui.altars.title")} onClose={close}>
      <p className="mt-2 text-ink-2">{t("ui.altars.hint")}</p>
      {altars.length === 0 && <p className="mt-2">{t("ui.altars.none")}</p>}
      <ul className="mt-2 flex flex-col gap-2">
        {altars.map((cell) => (
          <li
            key={`${cell.x},${cell.y},${cell.z}`}
            className={`${frame} flex flex-wrap items-center gap-3 px-2 py-1`}
          >
            <Sprite id="te.birdbath.idle@altar" scale={2} />
            <p className="min-w-0 flex-1">{t("ui.altars.at", { x: cell.x, y: cell.y })}</p>
            <Button onClick={() => ask(cell)}>{t("ui.altars.ask")}</Button>
          </li>
        ))}
      </ul>
    </Sheet>
  );
}

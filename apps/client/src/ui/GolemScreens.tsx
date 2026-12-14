import { familiarDef, golemBody, type ProgramStep, type StringKey } from "@azalea/content";
import type { Cell } from "@azalea/protocol";
import { useEffect, useState } from "react";
import { t } from "../i18n";
import { lookups } from "../net/WorldMirror";
import { usePlay, useWorldView } from "../services";
import { Button, TextField } from "./controls";
import {
  FIRST_STEP,
  addStep,
  bodyTakes,
  familiarRows,
  golemAt,
  levelOf,
  partsIn,
  setStep,
  stepOfKind,
} from "./golems";
import { itemName } from "./ItemSlot";
import { Sheet } from "./Sheet";
import { Sprite } from "./sprites";

/** The world's golems from the mirror, read again whenever the host tells them. */
export function useGolems() {
  const link = useWorldView((state) => state.link);
  const [golems, setGolems] = useState(link?.mirror.golems ?? []);
  useEffect(() => {
    if (!link) return;
    setGolems(link.mirror.golems);
    return link.mirror.onChange((change) => {
      if (change.kind === "golems" || change.kind === "welcome") setGolems(link.mirror.golems);
    });
  }, [link]);
  return golems;
}

/**
 * A golem bench (docs/30-milestone-v0.9-spec.md 11.1, D-365): with no golem,
 * a body and a core from the bag to build one; with one, its job, why it
 * rests, its flags and chests (picked in the world, as a job's site is), a
 * craft golem's recipe, its program card, and Recall.
 */
export function GolemBenchScreen() {
  const panel = usePlay((state) => state.panel);
  const close = usePlay((state) => state.close);
  const golems = useGolems();
  if (panel?.kind !== "golemBench") return null;
  const golem = golemAt(golems, panel.cell);
  return (
    <Sheet title={t("te.golem_bench.name")} onClose={close}>
      {golem ? <GolemCard golem={golem} /> : <BuildGolem />}
    </Sheet>
  );
}

function BuildGolem() {
  const inventory = usePlay((state) => state.inventory);
  const build = usePlay((state) => state.golemBuild);
  const { bodies, cores } = partsIn(inventory);
  const [body, setBody] = useState<number | null>(bodies[0]?.slot ?? null);
  const [core, setCore] = useState<number | null>(cores[0]?.slot ?? null);
  const bodyItem = body !== null ? inventory[body]?.item : undefined;
  const coreItem = core !== null ? inventory[core]?.item : undefined;
  const fits = bodyItem && coreItem ? bodyTakes(bodyItem, coreItem) : false;
  if (bodies.length === 0 || cores.length === 0) {
    return <p className="mt-2 text-sm text-ink-2">{t("ui.golem.needParts")}</p>;
  }
  return (
    <section className="mt-2 flex flex-col gap-2" data-testid="golem-build">
      <p className="text-sm">{t("ui.golem.build")}</p>
      <div role="group" aria-label={t("ui.golem.body")} className="flex flex-wrap gap-1">
        {bodies.map(({ slot, item }) => (
          <Button key={slot} quiet active={body === slot} onClick={() => setBody(slot)}>
            <Sprite id={lookups.item(item)?.sprite ?? item} scale={1} />
            <span className="ml-1">{itemName(item)}</span>
          </Button>
        ))}
      </div>
      <div role="group" aria-label={t("ui.golem.core")} className="flex flex-wrap gap-1">
        {cores.map(({ slot, item }) => (
          <Button key={slot} quiet active={core === slot} onClick={() => setCore(slot)}>
            <Sprite id={lookups.item(item)?.sprite ?? item} scale={1} />
            <span className="ml-1">{itemName(item)}</span>
          </Button>
        ))}
      </div>
      {bodyItem && coreItem && !fits && (
        <p className="text-sm text-ink-2">{t("ui.golem.wrongBody")}</p>
      )}
      <Button disabled={!fits} onClick={() => body !== null && core !== null && build(body, core)}>
        {t("ui.golem.buildIt")}
      </Button>
    </section>
  );
}

type Golem = ReturnType<typeof useGolems>[number];

function GolemCard({ golem }: { golem: Golem }) {
  const inventory = usePlay((state) => state.inventory);
  const set = usePlay((state) => state.golemSet);
  const pick = usePlay((state) => state.pickForGolem);
  const recall = usePlay((state) => state.golemRecall);
  const body = golemBody(golem.body);
  const job = t(`ui.golem.job.${golem.job}` as StringKey);
  const cards = inventory.flatMap((stack, slot) =>
    stack?.item === "item.program_card" && stack.inst && "program" in stack.inst ? [slot] : [],
  );
  const lists = [
    ["flags", golem.flags.length],
    ["take", golem.take.length],
    ["put", golem.put.length],
  ] as const;
  return (
    <section className="mt-2 flex flex-col gap-2" data-testid="golem-card">
      <div className="flex items-center gap-2">
        {body && <Sprite id={`item.golem_body@${body.look}`} scale={2} />}
        <div className="flex flex-col">
          <span className="text-sm">
            {t("ui.golem.line", { job, level: levelOf(golem.steps), steps: golem.steps })}
          </span>
          <span className="text-xs text-ink-2">
            {golem.worn
              ? t("ui.golem.worn")
              : golem.why
                ? t(`ui.golem.why.${golem.why}` as StringKey)
                : t("ui.golem.working")}
          </span>
        </div>
      </div>
      {golem.carry.some((stack) => stack) && (
        <p className="text-xs">
          {t("ui.golem.carry", {
            things: golem.carry
              .flatMap((stack) => (stack ? [`${itemName(stack.item)} x${stack.count}`] : []))
              .join(", "),
          })}
        </p>
      )}
      {lists.map(([list, count]) => (
        <div key={list} className="flex flex-wrap items-center gap-1">
          <span className="text-sm">{t(`ui.golem.${list}` as StringKey, { count })}</span>
          <Button quiet onClick={() => pick({ golem: golem.id, list })}>
            {t("ui.golem.pick")}
          </Button>
          {count > 0 && (
            <Button quiet onClick={() => set(golem.id, { [list]: [] })}>
              {t("ui.golem.clear")}
            </Button>
          )}
        </div>
      ))}
      {golem.job === "craft" && <RecipePicker golem={golem} />}
      <div className="flex flex-wrap items-center gap-1">
        <span className="text-sm">{golem.card ? t("ui.golem.card") : t("ui.golem.noCard")}</span>
        {golem.card && (
          <Button quiet onClick={() => set(golem.id, { card: null })}>
            {t("ui.golem.takeCard")}
          </Button>
        )}
        {cards.map((slot) => (
          <Button key={slot} quiet onClick={() => set(golem.id, { card: slot })}>
            {t("ui.golem.giveCard", { slot: slot + 1 })}
          </Button>
        ))}
      </div>
      <Button quiet onClick={() => recall(golem.id)}>
        {t("ui.golem.recall")}
      </Button>
    </section>
  );
}

/** A craft golem's recipe (D-363): workbench recipes found by name. */
function RecipePicker({ golem }: { golem: Golem }) {
  const set = usePlay((state) => state.golemSet);
  const [query, setQuery] = useState("");
  const words = query.trim().toLowerCase();
  const found = words
    ? lookups
        .recipesAt("station.workbench")
        .filter((recipe) => {
          const out = recipe.outputs[0]?.item;
          return out !== undefined && itemName(out).toLowerCase().includes(words);
        })
        .slice(0, 8)
    : [];
  const now = golem.recipe ? lookups.recipe(golem.recipe)?.outputs[0]?.item : undefined;
  return (
    <div className="flex flex-col gap-1">
      <span className="text-sm">
        {now ? t("ui.golem.makes", { name: itemName(now) }) : t("ui.golem.noRecipe")}
      </span>
      <TextField
        label={t("ui.golem.recipe")}
        placeholder={t("ui.golem.recipe")}
        maxLength={32}
        value={query}
        onChange={setQuery}
      />
      <div className="flex flex-wrap gap-1">
        {found.map((recipe) => (
          <Button key={recipe.id} quiet onClick={() => set(golem.id, { recipe: recipe.id })}>
            {itemName(recipe.outputs[0]?.item ?? "")}
          </Button>
        ))}
      </div>
    </div>
  );
}

const OPS = ["go", "take", "put", "job", "wait"] as const;
const WAITS = [5, 10, 30, 60, 120, 300] as const;

/**
 * The program card editor at a Scribe's Table (11.1, call 37): a list of
 * picker rows. Each step's kind is a row of buttons, its numbers step up and
 * down, and its condition is none, a signal, or fewer than a count of an item.
 */
export function ProgramPanel({ cell }: { cell: Cell }) {
  const inventory = usePlay((state) => state.inventory);
  const write = usePlay((state) => state.programWrite);
  const cards = inventory.flatMap((stack, slot) =>
    stack?.item === "item.program_card" ? [slot] : [],
  );
  const [slot, setSlot] = useState<number | null>(null);
  const [steps, setSteps] = useState<ProgramStep[]>([FIRST_STEP]);
  const items = [...new Set(inventory.flatMap((stack) => (stack ? [stack.item] : [])))].filter(
    (id) => id !== "item.program_card",
  );
  const firstItem = items[0] ?? "item.dirt";
  if (cards.length === 0) return null;
  return (
    <section aria-label={t("ui.program.title")} className="mb-3 flex flex-col gap-2">
      <p className="text-sm">{t("ui.program.title")}</p>
      <div className="flex flex-wrap gap-1">
        {cards.map((one) => (
          <Button
            key={one}
            quiet
            active={slot === one}
            onClick={() => {
              setSlot(one);
              const inst = inventory[one]?.inst;
              setSteps(inst && "program" in inst ? [...inst.program] : [FIRST_STEP]);
            }}
          >
            {t("ui.program.card", { slot: one + 1 })}
          </Button>
        ))}
      </div>
      {slot !== null &&
        steps.map((step, index) => (
          <div key={index} className="px-frame flex flex-col gap-1 bg-sky-4 p-2 text-ink-1">
            <div
              role="group"
              aria-label={t("ui.program.step", { n: index + 1 })}
              className="flex flex-wrap gap-1"
            >
              {OPS.map((op) => (
                <Button
                  key={op}
                  quiet
                  active={step.op === op}
                  onClick={() => setSteps(setStep(steps, index, stepOfKind(op, step, firstItem)))}
                >
                  {t(`ui.program.op.${op}` as StringKey)}
                </Button>
              ))}
              <Button quiet onClick={() => setSteps(setStep(steps, index, null))}>
                {t("ui.program.remove")}
              </Button>
            </div>
            {step.op === "go" && (
              <div className="flex flex-wrap gap-1">
                {[0, 1, 2, 3].map((flag) => (
                  <Button
                    key={flag}
                    quiet
                    active={step.flag === flag}
                    onClick={() => setSteps(setStep(steps, index, { ...step, flag }))}
                  >
                    {t("ui.program.flag", { n: flag + 1 })}
                  </Button>
                ))}
              </div>
            )}
            {step.op === "take" && (
              <div className="flex flex-wrap items-center gap-1">
                {items.slice(0, 8).map((item) => (
                  <Button
                    key={item}
                    quiet
                    active={step.item === item}
                    onClick={() => setSteps(setStep(steps, index, { ...step, item }))}
                  >
                    {itemName(item)}
                  </Button>
                ))}
                <Button
                  quiet
                  onClick={() =>
                    setSteps(setStep(steps, index, { ...step, count: Math.max(1, step.count - 1) }))
                  }
                >
                  -
                </Button>
                <span className="tabular-nums">{step.count}</span>
                <Button
                  quiet
                  onClick={() =>
                    setSteps(
                      setStep(steps, index, { ...step, count: Math.min(64, step.count + 1) }),
                    )
                  }
                >
                  +
                </Button>
              </div>
            )}
            {step.op === "wait" && (
              <div className="flex flex-wrap gap-1">
                {WAITS.map((sec) => (
                  <Button
                    key={sec}
                    quiet
                    active={step.sec === sec}
                    onClick={() => setSteps(setStep(steps, index, { ...step, sec }))}
                  >
                    {t("ui.program.sec", { sec })}
                  </Button>
                ))}
              </div>
            )}
            <div role="group" aria-label={t("ui.program.if")} className="flex flex-wrap gap-1">
              <Button
                quiet
                active={!step.if}
                onClick={() => {
                  const { if: _if, ...rest } = step;
                  void _if;
                  setSteps(setStep(steps, index, rest as ProgramStep));
                }}
              >
                {t("ui.program.always")}
              </Button>
              <Button
                quiet
                active={step.if?.kind === "signal"}
                onClick={() => setSteps(setStep(steps, index, { ...step, if: { kind: "signal" } }))}
              >
                {t("ui.program.signal")}
              </Button>
              <Button
                quiet
                active={step.if?.kind === "count"}
                onClick={() =>
                  setSteps(
                    setStep(steps, index, {
                      ...step,
                      if: { kind: "count", item: firstItem, below: 16 },
                    }),
                  )
                }
              >
                {t("ui.program.fewer", { name: itemName(firstItem) })}
              </Button>
            </div>
          </div>
        ))}
      {slot !== null && (
        <div className="flex gap-2">
          <Button quiet onClick={() => setSteps(addStep(steps, FIRST_STEP))}>
            {t("ui.program.add")}
          </Button>
          <Button disabled={steps.length === 0} onClick={() => write(cell, slot, steps)}>
            {t("ui.program.write")}
          </Button>
        </div>
      )}
    </section>
  );
}

/** The familiars bound, at a Calling Stone (11.1): set one beside us, or put it away. */
export function FamiliarPicker() {
  const link = useWorldView((state) => state.link);
  const setFamiliar = usePlay((state) => state.setFamiliar);
  const [view, setView] = useState(link?.mirror.familiars ?? null);
  useEffect(() => {
    if (!link) return;
    setView(link.mirror.familiars);
    return link.mirror.onChange((change) => {
      if (change.kind === "familiars") setView(link.mirror.familiars);
    });
  }, [link]);
  if (!view || view.bound.length === 0) return null;
  return (
    <section aria-label={t("ui.familiar.title")} className="mt-3 flex flex-col gap-1">
      <p className="text-sm">{t("ui.familiar.title")}</p>
      {familiarRows(view.bound, view.active).map((row) => (
        <div key={row.id} className="flex items-center gap-2">
          <Sprite id={row.sprite} scale={2} />
          <div className="flex flex-1 flex-col">
            <span className="text-sm">{t(row.name as StringKey)}</span>
            <span className="text-xs text-ink-2">{t(row.description as StringKey)}</span>
          </div>
          <Button quiet active={row.active} onClick={() => setFamiliar(row.active ? null : row.id)}>
            {row.active ? t("ui.familiar.putAway") : t("ui.familiar.set")}
          </Button>
        </div>
      ))}
    </section>
  );
}

/**
 * The familiar beside us on the HUD (11.1): its look, glowing while today's
 * trick is ready, and a button for the trick (the puffbun's bounce is never
 * pressed: it saves the day's first fall by itself).
 */
export function FamiliarBadge() {
  const link = useWorldView((state) => state.link);
  const trick = usePlay((state) => state.familiarTrick);
  const [view, setView] = useState(link?.mirror.familiars ?? null);
  useEffect(() => {
    if (!link) return;
    setView(link.mirror.familiars);
    return link.mirror.onChange((change) => {
      if (change.kind === "familiars") setView(link.mirror.familiars);
    });
  }, [link]);
  const def = view?.active ? familiarDef(view.active) : undefined;
  if (!view || !def) return null;
  const ready = view.trickReady && def.trick !== "bounce";
  return (
    <Button
      quiet
      className={`pointer-events-auto ${ready ? "motion-safe:animate-pulse" : ""}`}
      disabled={!ready}
      title={t(def.description as StringKey)}
      aria-label={t("ui.familiar.trick", { name: t(def.name as StringKey) })}
      onClick={trick}
      data-testid="familiar-badge"
    >
      <Sprite id={def.sprite} scale={1} />
      {ready && <span className="ml-1 text-sm">{t("ui.familiar.trickShort")}</span>}
    </Button>
  );
}

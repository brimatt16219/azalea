import {
  PROGRAM_STEPS,
  bodyOfItem,
  coreOfItem,
  familiarDef,
  type ProgramStep,
} from "@azalea/content";
import type { Golems } from "@azalea/protocol";

/**
 * What the golem bench, the program card editor and the familiar picker read
 * (docs/30-milestone-v0.9-spec.md 11.1, D-365). Pure, so it is tested apart
 * from the screens.
 */

type Golem = Golems["list"][number];
type Stack = { readonly item: string; readonly count: number } | null;
type Cell = { readonly x: number; readonly y: number; readonly z: number };

/** The golem living at a bench, if any. */
export function golemAt(golems: readonly Golem[], bench: Cell): Golem | undefined {
  return golems.find(
    (one) => one.bench.x === bench.x && one.bench.y === bench.y && one.bench.z === bench.z,
  );
}

/** The bag slots holding a golem body, and those holding a core. */
export function partsIn(inventory: readonly Stack[]): {
  bodies: { slot: number; item: string }[];
  cores: { slot: number; item: string }[];
} {
  const bodies: { slot: number; item: string }[] = [];
  const cores: { slot: number; item: string }[] = [];
  inventory.forEach((stack, slot) => {
    if (!stack) return;
    if (stack.item.startsWith("item.golem_body_")) bodies.push({ slot, item: stack.item });
    else if (coreOfItem(stack.item)) cores.push({ slot, item: stack.item });
  });
  return { bodies, cores };
}

/**
 * The bodies in the bag a golem's core could move into (Otis's tune a core,
 * D-370): any other body that can take its job.
 */
export function bodiesFor(
  golem: Pick<Golem, "body" | "job">,
  inventory: readonly Stack[],
): { slot: number; item: string }[] {
  return partsIn(inventory).bodies.filter(({ item }) => {
    const body = bodyOfItem(item);
    return body !== undefined && body.name !== golem.body && body.jobs.includes(golem.job as never);
  });
}

/** Whether a body can take a core's job (5.5): the host refuses `wrong_body` otherwise. */
export function bodyTakes(bodyItem: string, coreItem: string): boolean {
  const body = bodyOfItem(bodyItem);
  const core = coreOfItem(coreItem);
  return body !== undefined && core !== undefined && body.jobs.includes(core.job);
}

/** A golem's level from its steps (5.5): 1, then 2 at 100 and 3 at 400. */
export function levelOf(steps: number): number {
  return steps >= 400 ? 3 : steps >= 100 ? 2 : 1;
}

/** A blank program card's first step: its job, plain. */
export const FIRST_STEP: ProgramStep = { op: "job" };

/** A program with one more step, up to six. */
export function addStep(steps: readonly ProgramStep[], step: ProgramStep): ProgramStep[] {
  return steps.length >= PROGRAM_STEPS ? [...steps] : [...steps, step];
}

/** A program with a step changed, or taken out with null. */
export function setStep(
  steps: readonly ProgramStep[],
  index: number,
  step: ProgramStep | null,
): ProgramStep[] {
  if (step === null) return steps.filter((_, i) => i !== index);
  return steps.map((one, i) => (i === index ? step : one));
}

/** A step of another kind, keeping its condition (picked from a row of buttons). */
export function stepOfKind(op: ProgramStep["op"], keep: ProgramStep, item: string): ProgramStep {
  const when = keep.if ? { if: keep.if } : {};
  switch (op) {
    case "go":
      return { op, flag: 0, ...when };
    case "take":
      return { op, item, count: 1, ...when };
    case "wait":
      return { op, sec: 10, ...when };
    default:
      return { op, ...when };
  }
}

/** The familiars bound with whether each is the one beside us. */
export function familiarRows(
  bound: readonly string[],
  active: string | null,
): { id: string; sprite: string; name: string; description: string; active: boolean }[] {
  return bound.flatMap((id) => {
    const def = familiarDef(id);
    return def
      ? [
          {
            id,
            sprite: def.sprite,
            name: def.name,
            description: def.description,
            active: id === active,
          },
        ]
      : [];
  });
}

/** Eight ways on screen, the way a found spot lies from us. */
const WAYS = ["e", "se", "s", "sw", "w", "nw", "n", "ne"] as const;
export type Way = (typeof WAYS)[number];

/** Where a spot a trick found lies from us: one of eight ways and whole tiles off. */
export function wayTo(
  from: { readonly x: number; readonly y: number },
  to: { readonly x: number; readonly y: number },
): { way: Way; tiles: number } {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const turn = Math.round(Math.atan2(dy, dx) / (Math.PI / 4));
  const way = WAYS[((turn % 8) + 8) % 8] ?? "e";
  return { way, tiles: Math.round(Math.hypot(dx, dy)) };
}

/** Whether the familiar beside us gives a stat (the owl's map, the scarab's treasure). */
export function familiarSees(active: string | null, stat: string): boolean {
  const def = active ? familiarDef(active) : undefined;
  return def?.effects.some((effect) => effect.stat === stat) ?? false;
}

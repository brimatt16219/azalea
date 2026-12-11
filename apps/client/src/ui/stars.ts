import {
  CONSTELLATIONS,
  STAR_WEBS,
  balance,
  constellationDef,
  perkId,
  perkOpen,
  skyTonight,
  starLevel,
  tracePatch,
  type StringKey,
} from "@azalea/content";
import type { ItemStack, Stars } from "@azalea/protocol";
import { t } from "../i18n";
import { lookups } from "../net/WorldMirror";

/** The Looking Glass, carried to trace bright constellations (5.3). */
export const LOOKING_GLASS = "item.looking_glass";

/** A constellation's name. */
export const constellationName = (id: string): string =>
  t((constellationDef(id)?.name ?? id) as StringKey);

/**
 * What can be traced tonight from where (5.3): the Looking Glass sees the
 * bright ones up, the telescope every one up, faint ones only in a shower
 * (they are only up then).
 */
export function traceable(day: number, telescope: boolean): string[] {
  const up = skyTonight(day).up;
  return CONSTELLATIONS.filter(
    (one) => up.includes(one.id) && (telescope || one.class === "bright"),
  ).map((one) => one.id);
}

/** Whether it is night at an hour of the clock: 18:00 to 4:00 (D-324). */
export const nightAt = (hour: number): boolean => hour >= 18 || hour < 4;

export interface TraceStar {
  readonly index: number;
  /** 0 to 1 across and down the board. */
  readonly x: number;
  readonly y: number;
}

/** The patch of sky a trace is made in, scaled to a board of 0 to 1 each way (5.3). */
export function traceBoard(id: string, day: number): TraceStar[] {
  const patch = tracePatch(id, day);
  if (patch.length === 0) return [];
  const xs = patch.map(([x]) => x);
  const ys = patch.map(([, y]) => y);
  const left = Math.min(...xs);
  const top = Math.min(...ys);
  const span = Math.max(Math.max(...xs) - left, Math.max(...ys) - top, 0.001);
  const pad = 0.06;
  return patch.map(([x, y], index) => ({
    index,
    x: pad + ((x - left) / span) * (1 - pad * 2),
    y: pad + ((y - top) / span) * (1 - pad * 2),
  }));
}

/** The star nearest a point of the board, within `within`, or none. */
export function nearestStar(
  stars: readonly TraceStar[],
  x: number,
  y: number,
  within = 0.08,
): TraceStar | undefined {
  let best: TraceStar | undefined;
  let bestD = within;
  for (const star of stars) {
    const d = Math.hypot(star.x - x, star.y - y);
    if (d <= bestD) {
      best = star;
      bestD = d;
    }
  }
  return best;
}

/**
 * Adds a line between two stars, or takes it away when it is already drawn
 * (a line drawn twice does nothing new on the host, D-355).
 */
export function toggleLine(
  lines: readonly (readonly [number, number])[],
  a: number,
  b: number,
): (readonly [number, number])[] {
  if (a === b) return [...lines];
  const same = (one: readonly [number, number]) =>
    (one[0] === a && one[1] === b) || (one[0] === b && one[1] === a);
  return lines.some(same) ? lines.filter((one) => !same(one)) : [...lines, [a, b] as const];
}

export interface WebPerk {
  readonly id: string;
  readonly index: number | "key";
  readonly taken: boolean;
  readonly open: boolean;
  /** Where it sits on the web: 0 to 1 across and down. */
  readonly x: number;
  readonly y: number;
  readonly text: string;
}

/** A perk's effect in words: "+3 percent crop yield". */
function effectText(stat: string, op: "add" | "mul", value: number): string {
  const name = t(`stat.${stat}` as StringKey);
  const amount =
    op === "mul"
      ? `${Math.round((value - 1) * 100)}%`
      : value < 1
        ? `${Math.round(value * 100)}%`
        : `${value}`;
  return `${value >= (op === "mul" ? 1 : 0) ? "+" : ""}${amount} ${name}`;
}

/** The web of a constellation (5.3): twelve perks in a ring and the keystone in its heart. */
export function webOf(stars: Stars): WebPerk[] {
  const web = stars.attuned ? STAR_WEBS[stars.attuned] : undefined;
  if (!stars.attuned || !web) return [];
  const n = balance.stars.webPerks;
  const ring: WebPerk[] = Array.from({ length: n }, (_, index) => {
    const id = perkId(stars.attuned as string, index);
    const effect = web.ring[index % 3];
    const angle = (index / n) * Math.PI * 2 - Math.PI / 2;
    return {
      id,
      index,
      taken: stars.perks.includes(id),
      open: perkOpen(stars.attuned, stars.perks, id),
      x: 0.5 + Math.cos(angle) * 0.4,
      y: 0.5 + Math.sin(angle) * 0.4,
      text: effect ? effectText(effect.stat, effect.op, effect.value) : "",
    };
  });
  const key = perkId(stars.attuned, "key");
  return [
    ...ring,
    {
      id: key,
      index: "key",
      taken: stars.perks.includes(key),
      open: perkOpen(stars.attuned, stars.perks, key),
      x: 0.5,
      y: 0.5,
      text: web.key.map((one) => effectText(one.stat, one.op, one.value)).join(", "),
    },
  ];
}

/** The points left to spend on the web. */
export const pointsLeft = (stars: Stars): number =>
  Math.max(0, starLevel(stars.xp) - stars.perks.length);

/** The crystals in the bag with their slots. */
export function crystalsIn(
  inventory: readonly (ItemStack | null)[],
): { slot: number; stack: ItemStack }[] {
  return inventory.flatMap((stack, slot) =>
    stack && lookups.item(stack.item)?.tags.includes("crystal") ? [{ slot, stack }] : [],
  );
}

/** A crystal's three stats. */
export function crystalStats(stack: ItemStack): {
  size: number;
  purity: number;
  collectivity: number;
  constellation?: string | undefined;
} {
  return stack.inst && "crystal" in stack.inst
    ? stack.inst.crystal
    : { size: 1, purity: 1, collectivity: 1 };
}

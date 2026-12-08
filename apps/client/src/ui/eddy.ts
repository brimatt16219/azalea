import { balance, content, type StringKey } from "@azalea/content";
import type { EddyView } from "@azalea/protocol";
import { depthCap } from "@azalea/sim";

/** A boon by its id, from whichever Eddy has it (5.10). */
export function boonOf(id: string) {
  for (const eddy of content.eddies) {
    const boon = eddy.boons.find((one) => one.id === id);
    if (boon) return boon;
  }
  return undefined;
}

/** A boon's name and what it does, for its card. */
export function boonText(id: string): { name: StringKey; text: StringKey; icon: string } | null {
  const boon = boonOf(id);
  if (!boon) return null;
  return { name: boon.name as StringKey, text: boon.text as StringKey, icon: boon.icon };
}

/** Seconds left of the wave (or the gathering) since its view came at `at`. */
export function eddySecondsLeft(view: EddyView, at: number, now: number): number {
  return Math.max(0, view.sec - Math.floor((now - at) / 1000));
}

/** One depth of the whirl stone's list: what it pays and whether it is open yet. */
export interface DepthRow {
  readonly depth: number;
  readonly open: boolean;
  /** Tokens for each wave done. */
  readonly tokens: number;
  /** How many boons each offer shows. */
  readonly offer: number;
  /** The Blooming that opens it, while it is shut. */
  readonly opensAt: number;
}

/** Every depth there is, open up to one past the Blooms done (D-179). */
export function depthRows(blooms: number): DepthRow[] {
  const rules = balance.eddy;
  const cap = depthCap(blooms, rules.offer.length);
  return rules.offer.map((offer, index) => ({
    depth: index + 1,
    open: index + 1 <= cap,
    tokens: rules.tokens[index] ?? 0,
    offer,
    opensAt: index,
  }));
}

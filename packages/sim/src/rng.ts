/**
 * Seeded random numbers for the simulation (mulberry32).
 *
 * The whole generator state is one 32-bit integer, so it can be stored in a
 * save and restored exactly. Never use Math.random in sim: the same seed and
 * the same actions must always produce the same world.
 */
export interface Rng {
  /** Uniform in [0, 1). */
  next(): number;
  /** Uniform integer in [min, max], both inclusive. */
  int(min: number, max: number): number;
  /** True with probability p. */
  chance(p: number): boolean;
  /** Picks one element. The array must not be empty. */
  pick<T>(items: readonly T[]): T;
  /** Current state, for saving. Pass to createRng to resume. */
  readonly state: number;
}

export function createRng(seedOrState: number): Rng {
  let s = seedOrState >>> 0;

  const next = (): number => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };

  const int = (min: number, max: number): number => {
    if (!Number.isInteger(min) || !Number.isInteger(max) || max < min) {
      throw new RangeError(`rng.int needs integers with min <= max, got ${min}, ${max}`);
    }
    return min + Math.floor(next() * (max - min + 1));
  };

  return {
    next,
    int,
    chance: (p) => next() < p,
    pick: <T>(items: readonly T[]): T => {
      const item = items[int(0, items.length - 1)];
      if (item === undefined) throw new RangeError("rng.pick needs a non-empty array");
      return item;
    },
    get state() {
      return s;
    },
  };
}

/** A 32-bit number from a text, the same each time (FNV-1a), to seed a roll of its own. */
export function hashText(text: string): number {
  let hash = 2166136261;
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

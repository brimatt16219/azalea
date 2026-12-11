import type { Core, EffectMeta } from "../../src/pixelfx";

/**
 * A status's loop: drawn round a 16 x 24 body standing on (0, 0), seamless
 * over its duration so the player can repeat it for as long as it is held.
 */
export function statusMeta(name: string, desc: string, palette: string[]): EffectMeta {
  return {
    name,
    desc,
    size: [32, 40],
    origin: [16, 32],
    duration: 1.2,
    loop: true,
    options: { palette, seed: 1 },
  };
}

/** Phase 0 to 1 of something that repeats `n` times a loop, offset by `k`. */
export function phase(core: Core, t: number, duration: number, n: number, k: number): number {
  void core;
  const x = (t / duration) * n + k;
  return x - Math.floor(x);
}

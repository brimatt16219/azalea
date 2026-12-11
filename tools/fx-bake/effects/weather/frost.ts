import { colors, type Core, type EffectImpl, type EffectMeta } from "../../src/pixelfx";

/** Frost on a clear cold night: a few rime pixels that sparkle in turn. Loops. */
export const meta: EffectMeta = {
  name: "Frost",
  desc: "Rime pixels scattered on a top, one twinkling at a time.",
  size: [16, 16],
  origin: [8, 8],
  duration: 2.4,
  loop: true,
  options: {
    palette: ["water_3", "water_4", "sky_3", "sky_4", "sky_4"],
  },
};

const SPOTS: readonly [number, number][] = [
  [-5, -4],
  [3, -5],
  [-2, 0],
  [5, 2],
  [-6, 4],
  [1, 5],
];

export function make(core: Core): EffectImpl {
  return {
    draw(p, t, o) {
      const C = colors(core, o, "palette", 5);
      const lit = Math.floor((t / meta.duration) * SPOTS.length) % SPOTS.length;
      SPOTS.forEach(([x, y], i) => {
        p.px(x, y, C[i === lit ? 4 : 1] as number);
        if (i === lit) {
          p.px(x - 1, y, C[2] as number);
          p.px(x + 1, y, C[2] as number);
        }
      });
    },
  };
}

import { colors, type Core, type EffectImpl, type EffectMeta } from "../../src/pixelfx";

/** A Spark machine at work: a little arc jumps and crackles over it. Loops. */
export const meta: EffectMeta = {
  name: "Machine sparks",
  desc: "A short jagged arc flickering across the top of a machine, then two specks.",
  size: [18, 14],
  origin: [9, 10],
  duration: 0.6,
  loop: true,
  options: {
    palette: ["sky_2", "sky_3", "sky_4", "glow_2", "glow_3"],
    seed: 71,
  },
};

export function make(core: Core): EffectImpl {
  const { Rng } = core;
  return {
    draw(p, t, o) {
      const C = colors(core, o, "palette", 5);
      const k = t / meta.duration;
      const R = new Rng(o.seed + Math.floor(k * 4));
      if (k < 0.5) {
        let x = -6;
        let y = -4 + R.range(-1, 1);
        while (x < 6) {
          const nx = x + R.range(2, 4);
          const ny = -4 + R.range(-2.5, 2.5);
          p.line(x, y, nx, ny, C[k < 0.25 ? 4 : 2] as number);
          x = nx;
          y = ny;
        }
      } else {
        const u = (k - 0.5) / 0.5;
        p.px(-3 - u * 3, -5 - u * 3, C[3] as number);
        p.px(4 + u * 2, -4 - u * 4, C[4] as number);
      }
    },
  };
}

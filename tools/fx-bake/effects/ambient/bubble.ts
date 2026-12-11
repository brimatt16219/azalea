import { colors, type Core, type EffectImpl, type EffectMeta } from "../../src/pixelfx";

/** Magma or a brew bubbling: a bubble swells, pops and spits two specks. Loops. */
export const meta: EffectMeta = {
  name: "Ambient bubble",
  desc: "A bubble that swells on a hot surface and pops with two specks.",
  size: [14, 14],
  origin: [7, 10],
  duration: 1.6,
  loop: true,
  options: {
    palette: ["warm_1", "warm_2", "warm_3", "warm_4", "glow_3"],
  },
};

export function make(core: Core): EffectImpl {
  return {
    draw(p, t, o) {
      const C = colors(core, o, "palette", 5);
      const k = t / meta.duration;
      if (k < 0.5) {
        const r = 0.5 + k * 4;
        p.circle(0, 0, r, C[2] as number);
        p.px(-0.5, -r + 0.5, C[4] as number);
      } else if (k < 0.7) {
        const u = (k - 0.5) / 0.2;
        p.px(-2 - u * 2, -2 - u * 4, C[3] as number);
        p.px(2 + u * 2, -3 - u * 3, C[4] as number);
      }
    },
  };
}

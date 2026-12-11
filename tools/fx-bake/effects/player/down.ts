import { colors, type Core, type EffectImpl, type EffectMeta } from "../../src/pixelfx";

/** Going down in a fight: a soft slump of dust and three dizzy stars circling over the head. */
export const meta: EffectMeta = {
  name: "Down",
  desc: "A small dust slump at the feet, then three stars circling where the head was.",
  size: [32, 36],
  origin: [16, 30],
  duration: 1.2,
  loop: false,
  options: {
    palette: ["stone_3", "stone_4", "stone_5", "glow_2", "glow_3"],
  },
};

export function make(core: Core): EffectImpl {
  const { clamp } = core;
  return {
    draw(p, t, o) {
      const C = colors(core, o, "palette", 5);
      const u = clamp(t / meta.duration);
      if (u >= 1) return;
      if (u < 0.35) {
        const v = u / 0.35;
        for (const side of [-1, 1])
          p.disc(side * (4 + v * 6), -1, 2.5 * (1 - v) + 0.5, C[2] as number, 1);
      }
      if (u > 0.1) {
        const a0 = t * 7;
        for (let i = 0; i < 3; i++) {
          const a = a0 + (i * core.TAU) / 3;
          const x = Math.cos(a) * 6;
          const y = -18 + Math.sin(a) * 2;
          p.px(x, y, C[4] as number);
          if (u < 0.8) {
            p.px(x + 1, y, C[3] as number);
            p.px(x - 1, y, C[3] as number);
          }
        }
      }
    },
  };
}

import { colors, type Core, type EffectImpl, type EffectMeta } from "../../src/pixelfx";

/** A level up: a column of sparkles rises round a body and a ring opens at its feet. */
export const meta: EffectMeta = {
  name: "Rising column",
  desc: "Sparkles spiralling up a body from a ring at its feet.",
  size: [32, 52],
  origin: [16, 44],
  duration: 1.2,
  loop: false,
  options: {
    palette: ["grass_3", "grass_4", "grass_5", "glow_2", "glow_3"],
  },
};

export function make(core: Core): EffectImpl {
  const { clamp } = core;
  return {
    draw(p, t, o) {
      const C = colors(core, o, "palette", 5);
      const u = clamp(t / meta.duration);
      if (u >= 1) return;
      if (u < 0.5) {
        const r = 4 + 8 * (u / 0.5);
        const n = 20;
        for (let i = 0; i < n; i++) {
          const a = (i / n) * core.TAU;
          p.px(
            Math.round(Math.cos(a) * r),
            Math.round(Math.sin(a) * r * 0.4),
            C[u < 0.25 ? 4 : 2] as number,
          );
        }
      }
      for (let i = 0; i < 10; i++) {
        const k = u * 1.4 - i * 0.07;
        if (k < 0 || k > 1) continue;
        const a = i * 1.9 + k * 6;
        const x = Math.cos(a) * 7;
        const y = -k * 38;
        p.px(x, y, C[k < 0.5 ? 4 : 3] as number);
        if (i % 3 === 0) p.px(x, y - 1, C[2] as number);
      }
    },
  };
}

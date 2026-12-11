import { colors, type Core, type EffectImpl, type EffectMeta } from "../../src/pixelfx";

/** A creature soothed: hearts and petals puff up and drift away, a soft ring of light. */
export const meta: EffectMeta = {
  name: "Soothe",
  desc: "A puff of little hearts and petals rising and drifting, and a soft ring opening.",
  size: [36, 40],
  origin: [18, 30],
  duration: 1,
  loop: false,
  options: {
    palette: ["petal_2", "petal_3", "petal_4", "petal_5", "glow_3"],
    seed: 43,
  },
};

export function make(core: Core): EffectImpl {
  const { Rng, clamp, ease } = core;
  return {
    create(o) {
      const C = colors(core, o, "palette", 5);
      const R = new Rng(o.seed);
      const bits = Array.from({ length: 9 }, (_, i) => ({
        x: R.range(-4, 4),
        vx: R.range(-14, 14),
        rise: R.range(14, 26),
        delay: R.range(0, 0.15),
        heart: i % 3 === 0,
      }));
      let t = 0;
      return {
        update(dt) {
          t += dt;
        },
        draw(p) {
          const u = clamp(t / 0.35);
          if (u < 1)
            p.ellipse(
              0,
              0,
              3 + 10 * ease.outQuad(u),
              (3 + 10 * u) * 0.4,
              C[u < 0.5 ? 3 : 2] as number,
              1 - u * 0.5,
            );
          p.glow(0, -6, 10, C[3] as number, 0.3 * clamp(1 - t / 0.5));
          for (const b of bits) {
            const k = clamp((t - b.delay) / 0.85);
            if (k <= 0 || k >= 1) continue;
            const x = b.x + b.vx * k + Math.sin(k * 8 + b.x) * 1.5;
            const y = -6 - ease.outQuad(k) * b.rise;
            const c = C[k < 0.3 ? 4 : k < 0.7 ? 3 : 2] as number;
            if (b.heart && k < 0.8) {
              p.px(x - 1, y - 1, c);
              p.px(x + 1, y - 1, c);
              p.px(x, y, c);
              p.px(x - 1, y, c);
              p.px(x + 1, y, c);
              p.px(x, y + 1, c);
            } else p.px(x, y, c);
          }
        },
      };
    },
  };
}

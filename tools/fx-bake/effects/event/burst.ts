import { colors, type Core, type EffectImpl, type EffectMeta } from "../../src/pixelfx";

/** A small celebration: stars and petals burst out round a body and drift down. */
export const meta: EffectMeta = {
  name: "Celebration burst",
  desc: "Stars and petals thrown out in a ring that slow, twinkle and fall.",
  size: [48, 44],
  origin: [24, 30],
  duration: 1.1,
  loop: false,
  options: {
    palette: ["glow_1", "glow_2", "glow_3", "petal_4", "petal_5"],
    seed: 83,
  },
};

export function make(core: Core): EffectImpl {
  const { Rng, clamp, ease } = core;
  return {
    create(o) {
      const C = colors(core, o, "palette", 5);
      const R = new Rng(o.seed);
      const bits = Array.from({ length: 16 }, (_, i) => ({
        a: (i / 16) * core.TAU + R.range(-0.2, 0.2),
        d: R.range(10, 18),
        star: i % 3 === 0,
        tone: R.int(2, 4),
      }));
      let t = 0;
      return {
        update(dt) {
          t += dt;
        },
        draw(p) {
          const u = clamp(t / meta.duration);
          if (u >= 1) return;
          const out = ease.outQuad(Math.min(1, u * 1.8));
          for (const b of bits) {
            const x = Math.cos(b.a) * b.d * out;
            const y = -12 + Math.sin(b.a) * b.d * out * 0.7 + Math.max(0, u - 0.45) * 16;
            const c = C[u > 0.8 ? 1 : b.tone] as number;
            if (b.star && u < 0.85) {
              p.px(x, y, c);
              if (Math.sin(t * 30 + b.a) > 0) {
                p.px(x + 1, y, C[1] as number);
                p.px(x - 1, y, C[1] as number);
                p.px(x, y + 1, C[1] as number);
                p.px(x, y - 1, C[1] as number);
              }
            } else if (u < 0.9) {
              p.px(x, y, c);
              p.px(x + 1, y, C[3] as number);
            }
          }
          if (u < 0.15) core.sparkle(p, 0, -12, 5, C[2] as number, C[1], 0.5);
        },
      };
    },
  };
}

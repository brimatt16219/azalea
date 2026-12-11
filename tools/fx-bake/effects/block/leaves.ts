import { colors, type Core, type EffectImpl, type EffectMeta } from "../../src/pixelfx";

/** Leaves broken: bits of leaf flutter up and see-saw down. */
export const meta: EffectMeta = {
  name: "Break leaves",
  desc: "Leaf bits tossed up that rock from side to side as they fall.",
  size: [36, 36],
  origin: [18, 24],
  duration: 0.9,
  loop: false,
  options: {
    palette: ["leaf_1", "leaf_2", "leaf_3", "leaf_4", "grass_5"],
    seed: 63,
  },
};

export function make(core: Core): EffectImpl {
  const { Rng, clamp } = core;
  return {
    create(o) {
      const C = colors(core, o, "palette", 5);
      const R = new Rng(o.seed);
      const bits = Array.from({ length: 9 }, () => ({
        x: R.range(-6, 6),
        vx: R.range(-30, 30),
        up: R.range(14, 22),
        phase: R.range(0, core.TAU),
        tone: R.int(1, 4),
      }));
      let t = 0;
      return {
        update(dt) {
          t += dt;
        },
        draw(p) {
          for (const b of bits) {
            const k = clamp(t / meta.duration);
            if (k >= 1) continue;
            // up fast, then a slow rocking fall
            const y =
              -8 -
              b.up * Math.sin(Math.min(1, k * 2.2) * Math.PI * 0.5) +
              Math.max(0, k - 0.45) * 30;
            const x = b.x + b.vx * k * 0.6 + Math.sin(b.phase + t * 9) * 2;
            const c = C[b.tone] as number;
            p.px(x, y, c);
            p.px(x + (Math.sin(b.phase + t * 9) > 0 ? 1 : -1), y, c);
          }
        },
      };
    },
  };
}

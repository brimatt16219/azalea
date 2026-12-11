import { colors, type Core, type EffectImpl, type EffectMeta } from "../../src/pixelfx";

/** A heal landing: a soft green glow, little plus marks and petals that rise and wink out. */
export const meta: EffectMeta = {
  name: "Heal",
  desc: "A gentle rise of plus marks and leaf-green motes with a soft glow at the feet.",
  size: [24, 34],
  origin: [12, 26],
  duration: 0.8,
  loop: false,
  options: {
    palette: ["leaf_2", "grass_3", "grass_4", "grass_5", "glow_3"],
    seed: 19,
  },
};

export function make(core: Core): EffectImpl {
  const { Rng, clamp, ease } = core;
  return {
    create(o) {
      const C = colors(core, o, "palette", 5);
      const R = new Rng(o.seed);
      const marks = Array.from({ length: 5 }, (_, i) => ({
        x: R.range(-7, 7),
        delay: i * 0.08 + R.range(0, 0.05),
        rise: R.range(12, 20),
      }));
      let t = 0;
      return {
        update(dt) {
          t += dt;
        },
        draw(p) {
          const g = clamp(1 - t / 0.5);
          if (g > 0) p.ellipse(0, 0, 6, 2, C[2] as number, 0.5 * g);
          p.glow(0, -4, 8, C[3] as number, 0.3 * g);
          for (const m of marks) {
            const u = clamp((t - m.delay) / 0.5);
            if (u <= 0 || u >= 1) continue;
            const y = -ease.outQuad(u) * m.rise;
            const c = C[u < 0.3 ? 4 : u < 0.7 ? 3 : 2] as number;
            if (u < 0.75) {
              p.px(m.x, y, c);
              p.px(m.x - 1, y, c);
              p.px(m.x + 1, y, c);
              p.px(m.x, y - 1, c);
              p.px(m.x, y + 1, c);
            } else p.px(m.x, y, c);
          }
        },
      };
    },
  };
}

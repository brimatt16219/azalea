import { colors, type Core, type EffectImpl, type EffectMeta } from "../../src/pixelfx";

/** A trail laid down or a jab thrown: a streak of motes swept along the ground. */
export const meta: EffectMeta = {
  name: "Cast smear",
  desc: "A low smear of glowing motes left behind, for trails and thrusts.",
  size: [32, 20],
  origin: [16, 12],
  duration: 0.5,
  loop: false,
  options: {
    palette: ["metal_2", "metal_3", "metal_4", "metal_5", "glow_3"],
    seed: 31,
  },
};

export function make(core: Core): EffectImpl {
  const { P, Particles, Rng, clamp } = core;
  return {
    create(o) {
      const C = colors(core, o, "palette", 5);
      const R = new Rng(o.seed);
      const ps = new Particles({ rng: R });
      for (let i = 0; i < 8; i++) {
        ps.spawn(
          P.MOTE,
          -9 + i * 2.5,
          R.range(-1.5, 1.5),
          30,
          R.range(-6, -2),
          R.range(0.25, 0.4),
          C[i % 2 ? 3 : 2],
          0.5,
          i * 0.02,
        );
      }
      let t = 0;
      return {
        update(dt) {
          t += dt;
          ps.update(dt);
        },
        draw(p) {
          const u = clamp(t / 0.25);
          if (u < 1) p.beam(-10 + 6 * u, 1, 8 * u + 2, 1, 1, C[3] as number, 1 - u);
          ps.draw(p);
        },
      };
    },
  };
}

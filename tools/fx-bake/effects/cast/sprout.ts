import { colors, type Core, type EffectImpl, type EffectMeta } from "../../src/pixelfx";

/** Something called up: leaves spring from the ground in a little burst and settle. */
export const meta: EffectMeta = {
  name: "Cast sprout",
  desc: "A burst of leaf motes and a ring at the feet where a summon takes root.",
  size: [28, 28],
  origin: [14, 20],
  duration: 0.6,
  loop: false,
  options: {
    palette: ["metal_2", "metal_3", "metal_4", "metal_5", "glow_3"],
    leaves: ["leaf_2", "leaf_3", "grass_4"],
    seed: 27,
  },
};

export function make(core: Core): EffectImpl {
  const { P, Particles, Rng, clamp, ease } = core;
  return {
    create(o) {
      const C = colors(core, o, "palette", 5);
      const L = colors(core, o, "leaves", 3);
      const R = new Rng(o.seed);
      const ps = new Particles({ rng: R, ground: () => 2 });
      for (let i = 0; i < 7; i++) {
        ps.spawn(
          P.GRIT,
          R.range(-3, 3),
          0,
          R.range(-45, 45),
          R.range(-140, -80),
          R.range(0.35, 0.55),
          L[i % 3],
          2,
        );
      }
      let t = 0;
      return {
        update(dt) {
          t += dt;
          ps.update(dt);
        },
        draw(p) {
          const u = clamp(t / 0.3);
          if (u < 1)
            p.ellipse(
              0,
              0,
              3 + 7 * ease.outQuad(u),
              (3 + 7 * u) * 0.4,
              C[u < 0.5 ? 3 : 2] as number,
            );
          p.glow(0, -2, 8, C[3] as number, 0.3 * clamp(1 - t / 0.3));
          ps.draw(p);
        },
      };
    },
  };
}

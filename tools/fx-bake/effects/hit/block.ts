import { colors, type Core, type EffectImpl, type EffectMeta } from "../../src/pixelfx";

/** A blow stopped by a shield: a bright arc in front, ripples along it and a ping of sparks. */
export const meta: EffectMeta = {
  name: "Block",
  desc: "A curved flash of the shield where the blow met it, rippling out to its ends.",
  size: [30, 26],
  origin: [15, 15],
  duration: 0.4,
  loop: false,
  options: {
    palette: ["metal_2", "metal_3", "metal_4", "metal_5", "glow_3"],
    sparks: ["glow_3", "metal_5", "metal_4", "metal_3"],
    seed: 17,
  },
};

export function make(core: Core): EffectImpl {
  const { P, Particles, Rng, clamp } = core;
  return {
    create(o) {
      const C = colors(core, o, "palette", 5);
      const S = colors(core, o, "sparks", 4);
      const R = new Rng(o.seed);
      const ps = new Particles({ rng: R, sparks: S, ground: () => 10 });
      for (let i = 0; i < 4; i++) {
        const a = -Math.PI / 2 + R.range(-1, 1);
        ps.spawn(P.SPARK, 0, -6, Math.cos(a) * 80, Math.sin(a) * 80, R.range(0.1, 0.2));
      }
      let t = 0;
      return {
        update(dt) {
          t += dt;
          ps.update(dt);
        },
        draw(p) {
          const u = clamp(t / 0.3);
          if (u < 1) {
            const spread = 0.4 + 1.1 * u;
            p.arc(
              0,
              4,
              10,
              u < 0.4 ? 2 : 1,
              -Math.PI / 2 - spread,
              -Math.PI / 2 + spread,
              C[u < 0.3 ? 4 : u < 0.6 ? 3 : 2] as number,
            );
            p.glowRing(0, 4, 10, 2, C[3] as number, 0.3 * (1 - u));
          }
          ps.draw(p);
        },
      };
    },
  };
}

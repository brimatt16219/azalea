import { colors, type Core, type EffectImpl, type EffectMeta } from "../../src/pixelfx";

/** A sword's hit: a short bright cut across the blow, a flash, sparks thrown on. */
export const meta: EffectMeta = {
  name: "Slash hit",
  desc: "A bright diagonal cut that thins as it fades, a flash at its middle and a few sparks.",
  size: [32, 28],
  origin: [16, 16],
  duration: 0.4,
  loop: false,
  options: {
    palette: ["metal_2", "metal_3", "metal_4", "metal_5", "glow_3"],
    sparks: ["glow_3", "metal_5", "metal_4", "metal_3"],
    seed: 5,
  },
};

export function make(core: Core): EffectImpl {
  const { P, Particles, Rng, clamp, ease } = core;
  return {
    create(o) {
      const C = colors(core, o, "palette", 5);
      const S = colors(core, o, "sparks", 4);
      const R = new Rng(o.seed);
      const ps = new Particles({ rng: R, sparks: S, ground: () => 10 });
      for (let i = 0; i < 6; i++) {
        const a = -0.6 + R.range(-0.7, 0.7);
        const sp = R.range(60, 130);
        ps.spawn(
          P.SPARK,
          R.range(-3, 3),
          R.range(-3, 3),
          Math.cos(a) * sp,
          Math.sin(a) * sp - 15,
          R.range(0.1, 0.25),
        );
      }
      let t = 0;
      return {
        update(dt) {
          t += dt;
          ps.update(dt);
        },
        draw(p) {
          const u = clamp(t / 0.22);
          if (u < 1) {
            // the cut grows from its middle out, then thins
            const len = 3 + 8 * ease.outExpo(u);
            const w = u < 0.4 ? 2 : 1;
            const c = C[u < 0.3 ? 4 : u < 0.6 ? 3 : 2] as number;
            p.beam(-len, len * 0.55, len, -len * 0.55, w, c);
            if (u < 0.5)
              p.line(-len * 0.6, len * 0.33 + 1, len * 0.6, -len * 0.33 + 1, C[1] as number);
            p.glowLine(-len, len * 0.55, len, -len * 0.55, 3, C[3] as number, 0.3 * (1 - u));
          }
          if (t < 0.08) core.sparkle(p, 0, 0, 2, C[3] as number, C[2], 0.5);
          ps.draw(p);
        },
      };
    },
  };
}

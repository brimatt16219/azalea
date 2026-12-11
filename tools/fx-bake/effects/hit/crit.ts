import { colors, type Core, type EffectImpl, type EffectMeta } from "../../src/pixelfx";

/** A critical hit: an eight-ray flare that bursts and shrinks, a fat ring and a shower of sparks. */
export const meta: EffectMeta = {
  name: "Crit hit",
  desc: "A big eight-ray flare with a white heart, a thick ring snapping open and many sparks.",
  size: [44, 40],
  origin: [22, 22],
  duration: 0.5,
  loop: false,
  options: {
    palette: ["metal_2", "metal_3", "metal_4", "metal_5", "glow_3"],
    sparks: ["glow_3", "metal_5", "metal_4", "metal_3"],
    seed: 13,
  },
};

export function make(core: Core): EffectImpl {
  const { P, Particles, Rng, clamp, ease } = core;
  return {
    create(o) {
      const C = colors(core, o, "palette", 5);
      const S = colors(core, o, "sparks", 4);
      const R = new Rng(o.seed);
      const ps = new Particles({ rng: R, sparks: S, ground: () => 14 });
      for (let i = 0; i < 12; i++) {
        const a = R.range(0, core.TAU);
        const sp = R.range(90, 180);
        ps.spawn(P.SPARK, 0, 0, Math.cos(a) * sp, Math.sin(a) * sp - 30, R.range(0.15, 0.32));
      }
      let t = 0;
      return {
        update(dt) {
          t += dt;
          ps.update(dt);
        },
        draw(p) {
          const u = clamp(t / 0.25);
          if (u < 1) {
            core.flare(p, 0, 0, 10 * (1 - ease.inQuad(u)), 1, [
              C[1] as number,
              C[2] as number,
              C[3] as number,
              C[4] as number,
            ]);
            const r = 3 + 10 * ease.outExpo(u);
            p.ring(0, 0, r, u < 0.5 ? 2 : 1, C[u < 0.5 ? 3 : 2] as number);
          }
          p.glow(0, 0, 12, C[3] as number, 0.45 * clamp(1 - t / 0.3));
          ps.draw(p);
        },
      };
    },
  };
}

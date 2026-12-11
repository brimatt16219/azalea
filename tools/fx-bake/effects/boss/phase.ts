import { colors, type Core, type EffectImpl, type EffectMeta } from "../../src/pixelfx";

/** A boss changing phase: it flares, a hot ring bursts out and sparks shower round it. */
export const meta: EffectMeta = {
  name: "Boss phase",
  desc: "A bright flare at the boss, a thick ring bursting outward and a shower of sparks.",
  size: [80, 64],
  origin: [40, 44],
  duration: 0.9,
  loop: false,
  options: {
    palette: ["warm_1", "warm_2", "warm_3", "warm_4", "warm_5"],
    sparks: ["glow_3", "glow_2", "warm_4", "warm_2"],
    seed: 53,
  },
};

export function make(core: Core): EffectImpl {
  const { P, Particles, Rng, clamp, ease } = core;
  return {
    create(o) {
      const C = colors(core, o, "palette", 5);
      const S = colors(core, o, "sparks", 4);
      const R = new Rng(o.seed);
      const ps = new Particles({ rng: R, sparks: S, ground: () => 4 });
      for (let i = 0; i < 18; i++) {
        const a = R.range(0, core.TAU);
        const sp = R.range(80, 170);
        ps.spawn(
          P.SPARK,
          0,
          -12,
          Math.cos(a) * sp,
          Math.sin(a) * sp * 0.7 - 40,
          R.range(0.25, 0.5),
        );
      }
      let t = 0;
      return {
        update(dt) {
          t += dt;
          ps.update(dt);
        },
        draw(p) {
          const u = clamp(t / 0.5);
          if (u < 1) {
            core.band(p, 0, 0, 6 + 28 * ease.outExpo(u), 0.45, 3, 1 - u, [
              C[0] as number,
              C[1] as number,
              C[2] as number,
              C[4] as number,
            ]);
          }
          if (t < 0.35)
            core.flare(p, 0, -12, 16 * (1 - t / 0.35), 1, [
              C[2] as number,
              C[3] as number,
              C[4] as number,
            ]);
          p.glow(0, -12, 16, C[3] as number, 0.4 * clamp(1 - t / 0.5));
          ps.draw(p);
        },
      };
    },
  };
}

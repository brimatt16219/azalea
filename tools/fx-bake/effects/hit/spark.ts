import { colors, type Core, type EffectImpl, type EffectMeta } from "../../src/pixelfx";

/**
 * A weapon's hit, drawn for a 16 x 24 character (D-317): a white-hot pip,
 * a ring that snaps open and cools down its ramp, sparks flung away from the
 * blow and a few motes that drift and wink out. Recolored per element by its
 * ramps; `dir` turns the sparks away from where the blow came from.
 */
export const meta: EffectMeta = {
  name: "Hit spark",
  desc: "A small, sharp hit: a hot pip, a ring that snaps open, sparks thrown off the blow.",
  size: [36, 32],
  origin: [18, 18],
  duration: 0.42,
  loop: false,
  options: {
    palette: ["metal_2", "metal_3", "metal_4", "metal_5", "glow_3"],
    sparks: ["glow_3", "metal_5", "metal_4", "metal_3"],
    /** The way the blow travelled, in radians; sparks fly on along it. */
    dir: 0,
    /** 0 throws sparks all round, 1 only forward. */
    aim: 0.55,
    /** The ring's widest radius in pixels. */
    reach: 6,
    count: 7,
    seed: 3,
  },
};

export function make(core: Core): EffectImpl {
  const { P, Particles, Rng, clamp, ease, sparkle } = core;
  return {
    create(o) {
      const C = colors(core, o, "palette", 5);
      const S = colors(core, o, "sparks", 4);
      const R = new Rng(o.seed);
      const dir = Number(o["dir"] ?? 0);
      const aim = Number(o["aim"] ?? 0.5);
      const reach = Number(o["reach"] ?? 6);
      const count = Number(o["count"] ?? 7);
      const ps = new Particles({ rng: R, sparks: S, ground: () => 9 });
      for (let i = 0; i < count; i++) {
        const spread = Math.PI * (1 - aim * 0.75);
        const a = dir + R.range(-spread, spread);
        const sp = R.range(70, 150);
        ps.spawn(P.SPARK, 0, 0, Math.cos(a) * sp, Math.sin(a) * sp - 20, R.range(0.12, 0.28));
      }
      for (let i = 0; i < 3; i++) {
        const a = dir + R.range(-1.2, 1.2);
        const sp = R.range(14, 30);
        ps.spawn(
          P.MOTE,
          R.range(-1, 1),
          R.range(-1, 1),
          Math.cos(a) * sp,
          Math.sin(a) * sp - 8,
          R.range(0.25, 0.4),
          C[3],
          0.5,
        );
      }
      let t = 0;
      return {
        update(dt) {
          t += dt;
          ps.update(dt);
        },
        draw(p) {
          // the pip: white for two frames, then the brightest step, then gone
          if (t < 0.1) {
            const arm = t < 0.035 ? 3 : 2;
            sparkle(p, 0, 0, arm, C[3] as number, C[2], 0.5);
          }
          // the ring opens fast and thins as it cools
          const u = clamp(t / 0.2);
          if (u > 0 && u < 1) {
            const r = 1.5 + reach * ease.outExpo(u);
            const step = Math.min(3, Math.floor(u * 4));
            const c = C[3 - step] as number;
            p.ring(0, 0, r, u < 0.5 ? 1.5 : 1, c, u < 0.75 ? 1 : 0.7);
            p.glowRing(0, 0, r, 2, C[3] as number, 0.25 * (1 - u));
          }
          p.glow(0, 0, 6, C[3] as number, 0.35 * clamp(1 - t / 0.15));
          ps.draw(p);
        },
      };
    },
  };
}

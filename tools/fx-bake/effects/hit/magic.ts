import { colors, type Core, type EffectImpl, type EffectMeta } from "../../src/pixelfx";

/** A staff's hit: a soft pop, motes flung round in a ring, twinkles left behind. */
export const meta: EffectMeta = {
  name: "Magic hit",
  desc: "A round pop of light, motes thrown out evenly and a few twinkles that wink out.",
  size: [30, 30],
  origin: [15, 15],
  duration: 0.5,
  loop: false,
  options: {
    palette: ["metal_2", "metal_3", "metal_4", "metal_5", "glow_3"],
    seed: 11,
  },
};

export function make(core: Core): EffectImpl {
  const { P, Particles, Rng, clamp, ease } = core;
  return {
    create(o) {
      const C = colors(core, o, "palette", 5);
      const R = new Rng(o.seed);
      const ps = new Particles({ rng: R });
      const n = 8;
      for (let i = 0; i < n; i++) {
        const a = (i / n) * core.TAU;
        ps.spawn(P.MOTE, 0, 0, Math.cos(a) * 55, Math.sin(a) * 55, 0.28, C[3], 0.6);
      }
      for (let i = 0; i < 3; i++)
        ps.spawn(P.STAR, R.range(-6, 6), R.range(-6, 6), 0, -6, R.range(0.3, 0.45), C[3], 2, 0.1);
      let t = 0;
      return {
        update(dt) {
          t += dt;
          ps.update(dt);
        },
        draw(p) {
          const u = clamp(t / 0.18);
          if (u < 1) {
            p.disc(0, 0, 3.5 * (1 - u) + 1, C[u < 0.4 ? 4 : 3] as number, 1);
            p.ring(0, 0, 2 + 7 * ease.outQuad(u), 1, C[2] as number, 0.8);
          }
          p.glow(0, 0, 8, C[3] as number, 0.3 * clamp(1 - t / 0.25));
          ps.draw(p);
        },
      };
    },
  };
}

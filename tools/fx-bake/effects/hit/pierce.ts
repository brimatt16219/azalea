import { colors, type Core, type EffectImpl, type EffectMeta } from "../../src/pixelfx";

/** A dagger's hit: a thin four-point star that snaps out and a speck that pops off. */
export const meta: EffectMeta = {
  name: "Pierce hit",
  desc: "A small sharp star, long on its axis, and two specks thrown back.",
  size: [24, 24],
  origin: [12, 12],
  duration: 0.3,
  loop: false,
  options: {
    palette: ["metal_2", "metal_3", "metal_4", "metal_5", "glow_3"],
    sparks: ["glow_3", "metal_5", "metal_4", "metal_3"],
    seed: 7,
  },
};

export function make(core: Core): EffectImpl {
  const { P, Particles, Rng, clamp } = core;
  return {
    create(o) {
      const C = colors(core, o, "palette", 5);
      const S = colors(core, o, "sparks", 4);
      const R = new Rng(o.seed);
      const ps = new Particles({ rng: R, sparks: S, ground: () => 8 });
      for (let i = 0; i < 3; i++) {
        const a = Math.PI + R.range(-0.8, 0.8);
        ps.spawn(P.SPARK, 0, 0, Math.cos(a) * 90, Math.sin(a) * 90 - 10, R.range(0.1, 0.2));
      }
      let t = 0;
      return {
        update(dt) {
          t += dt;
          ps.update(dt);
        },
        draw(p) {
          const u = clamp(t / 0.18);
          if (u < 1) {
            const long = Math.round(6 * (1 - u * 0.6));
            const short = Math.round(3 * (1 - u));
            const c = C[u < 0.4 ? 4 : 3] as number;
            p.line(-long, 0, long, 0, c);
            p.line(0, -short, 0, short, c);
            p.line(-long + 2, 0, long - 2, 0, C[4] as number);
            p.glow(0, 0, 5, C[3] as number, 0.4 * (1 - u));
          }
          ps.draw(p);
        },
      };
    },
  };
}

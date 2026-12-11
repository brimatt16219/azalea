import { colors, type Core, type EffectImpl, type EffectMeta } from "../../src/pixelfx";

/** Power laid on the ground: a flat ring that opens, rune ticks around it and rising motes. */
export const meta: EffectMeta = {
  name: "Cast ring",
  desc: "A flat ring that spreads on the ground with eight ticks and motes rising off it.",
  size: [40, 26],
  origin: [20, 16],
  duration: 0.6,
  loop: false,
  options: {
    palette: ["metal_2", "metal_3", "metal_4", "metal_5", "glow_3"],
    seed: 23,
  },
};

export function make(core: Core): EffectImpl {
  const { P, Particles, Rng, clamp, ease, band } = core;
  return {
    create(o) {
      const C = colors(core, o, "palette", 5);
      const R = new Rng(o.seed);
      const ps = new Particles({ rng: R });
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * core.TAU;
        ps.spawn(
          P.MOTE,
          Math.cos(a) * 10,
          Math.sin(a) * 4,
          0,
          -R.range(18, 30),
          R.range(0.3, 0.5),
          C[3],
          0.5,
          R.range(0.05, 0.2),
        );
      }
      let t = 0;
      return {
        update(dt) {
          t += dt;
          ps.update(dt);
        },
        draw(p) {
          const u = clamp(t / 0.35);
          const fade = clamp(1 - (t - 0.35) / 0.25);
          const r = 4 + 12 * ease.outQuad(u);
          band(p, 0, 0, r, 0.4, 1.5, fade, [
            C[0] as number,
            C[1] as number,
            C[2] as number,
            C[3] as number,
          ]);
          if (u > 0.4) {
            for (let i = 0; i < 8; i++) {
              const a = (i / 8) * core.TAU + t * 2;
              p.dot(Math.cos(a) * (r - 3), Math.sin(a) * (r - 3) * 0.4, C[3] as number, fade);
            }
          }
          ps.draw(p);
        },
      };
    },
  };
}

import { colors, type Core, type EffectImpl, type EffectMeta } from "../../src/pixelfx";

/** A bow's hit: a dull thunk of dust, a flat ring and splinters that tumble down. */
export const meta: EffectMeta = {
  name: "Thunk hit",
  desc: "A puff where the shot struck, a flat ring and a few splinters falling.",
  size: [28, 26],
  origin: [14, 14],
  duration: 0.45,
  loop: false,
  options: {
    palette: ["metal_2", "metal_3", "metal_4", "metal_5", "glow_3"],
    bits: ["wood_3", "wood_4"],
    seed: 9,
  },
};

export function make(core: Core): EffectImpl {
  const { P, Particles, Rng, clamp, ease } = core;
  return {
    create(o) {
      const C = colors(core, o, "palette", 5);
      const B = colors(core, o, "bits", 2);
      const R = new Rng(o.seed);
      const ps = new Particles({ rng: R, ground: () => 9 });
      for (let i = 0; i < 4; i++) {
        ps.spawn(
          P.GRIT,
          R.range(-2, 2),
          R.range(-2, 1),
          R.range(-50, 50),
          R.range(-110, -50),
          R.range(0.3, 0.45),
          B[i % 2],
          1,
        );
      }
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * core.TAU + R.range(-0.3, 0.3);
        ps.spawn(
          P.DUST,
          0,
          0,
          Math.cos(a) * 25,
          Math.sin(a) * 12 - 6,
          R.range(0.25, 0.35),
          C[2],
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
          ps.draw(p, "back");
          const u = clamp(t / 0.25);
          if (u < 1) {
            const r = 2 + 6 * ease.outQuad(u);
            p.ellipse(0, 2, r, r * 0.45, C[u < 0.5 ? 3 : 2] as number, u < 0.6 ? 1 : 0.6);
          }
          if (t < 0.07) p.disc(0, 0, 2.5, C[4] as number, 1);
          ps.draw(p, "front");
        },
      };
    },
  };
}

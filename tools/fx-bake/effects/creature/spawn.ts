import { colors, type Core, type EffectImpl, type EffectMeta } from "../../src/pixelfx";

/** A creature arriving or leaving: a puff of dust low on the ground and a few sparkles. */
export const meta: EffectMeta = {
  name: "Spawn puff",
  desc: "A low ring of dust puffs with two sparkles, for creatures arriving and going.",
  size: [32, 24],
  origin: [16, 16],
  duration: 0.55,
  loop: false,
  options: {
    palette: ["stone_2", "stone_3", "stone_4", "stone_5", "glow_3"],
    seed: 45,
  },
};

export function make(core: Core): EffectImpl {
  const { clamp, ease } = core;
  return {
    create(o) {
      const C = colors(core, o, "palette", 5);
      let t = 0;
      return {
        update(dt) {
          t += dt;
        },
        draw(p) {
          const u = clamp(t / 0.45);
          if (u < 1) {
            for (let i = 0; i < 6; i++) {
              const a = (i / 6) * core.TAU;
              const r = 3 + 8 * ease.outQuad(u);
              p.disc(
                Math.cos(a) * r,
                Math.sin(a) * r * 0.45 - u * 2,
                2.2 * (1 - u) + 0.6,
                C[u < 0.5 ? 3 : 2] as number,
                1,
              );
            }
          }
          if (t > 0.1 && t < 0.4) {
            core.sparkle(p, -4, -9 - t * 10, 2, C[3] as number, C[2], 0.3);
            core.sparkle(p, 5, -6 - t * 12, 1, C[4] as number, C[3], 0.3);
          }
        },
      };
    },
  };
}

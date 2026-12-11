import { colors, type Core, type EffectImpl, type EffectMeta } from "../../src/pixelfx";

/** A voyage setting off or landing: soft clouds billow out on both sides and thin away. */
export const meta: EffectMeta = {
  name: "Cloud puff",
  desc: "White clouds puffing out sideways from under a boat and fading.",
  size: [64, 28],
  origin: [32, 18],
  duration: 1,
  loop: false,
  options: {
    palette: ["sky_2", "sky_3", "sky_4", "stone_5", "stone_5"],
  },
};

export function make(core: Core): EffectImpl {
  const { clamp, ease } = core;
  return {
    draw(p, t, o) {
      const C = colors(core, o, "palette", 5);
      const u = clamp(t / meta.duration);
      if (u >= 1) return;
      const d = 4 + 20 * ease.outQuad(u);
      for (const side of [-1, 1]) {
        for (let i = 0; i < 3; i++) {
          const x = side * (d - i * 6);
          const r = (4 - i) * (1 - u * 0.6) + 0.5;
          p.disc(x, -2 - i * 2 - u * 3, r, C[i === 0 ? 4 : 3] as number, u < 0.7 ? 1 : 0.6);
        }
      }
    },
  };
}

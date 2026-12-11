import { colors, type Core, type EffectImpl, type EffectMeta } from "../../src/pixelfx";

/** A wave beginning or a game starting: a ring runs out across the ground and two motes rise. */
export const meta: EffectMeta = {
  name: "Ground ring",
  desc: "A flat ring running outward over the ground, fading as it goes.",
  size: [64, 28],
  origin: [32, 14],
  duration: 0.8,
  loop: false,
  options: {
    palette: ["sky_2", "sky_3", "sky_4", "glow_2", "glow_3"],
  },
};

export function make(core: Core): EffectImpl {
  const { clamp, ease } = core;
  return {
    draw(p, t, o) {
      const C = colors(core, o, "palette", 5);
      const u = clamp(t / meta.duration);
      if (u >= 1) return;
      const r = 4 + 26 * ease.outQuad(u);
      const n = Math.round(12 + r * 2);
      for (let i = 0; i < n; i++) {
        const a = (i / n) * core.TAU;
        if (u > 0.6 && i % 2) continue;
        p.px(
          Math.round(Math.cos(a) * r),
          Math.round(Math.sin(a) * r * 0.4),
          C[u < 0.3 ? 4 : u < 0.6 ? 3 : 1] as number,
        );
      }
    },
  };
}

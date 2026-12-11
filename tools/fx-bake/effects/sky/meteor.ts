import { colors, type Core, type EffectImpl, type EffectMeta } from "../../src/pixelfx";

/** A shooting star: a bright head with a fading tail, crossing down and to the left. */
export const meta: EffectMeta = {
  name: "Shooting star",
  desc: "A bright point racing down-left across the sky with a tail that thins behind it.",
  size: [64, 32],
  origin: [56, 4],
  duration: 0.6,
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
      const go = ease.outQuad(u);
      const hx = -go * 50;
      const hy = go * 24;
      const len = 14 * (1 - Math.abs(u - 0.4) * 1.2);
      for (let i = 0; i <= len; i++) {
        const s = i / Math.max(1, len);
        const c = C[s < 0.2 ? 3 : s < 0.55 ? 2 : 1] as number;
        p.px(hx + i * 2, hy - i, c);
      }
      if (u < 0.85) p.px(hx, hy, C[4] as number);
    },
  };
}

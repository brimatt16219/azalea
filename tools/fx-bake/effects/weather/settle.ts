import { colors, type Core, type EffectImpl, type EffectMeta } from "../../src/pixelfx";

/** Snow settling on a top in winter rain: a flake lands and lies a moment. */
export const meta: EffectMeta = {
  name: "Snow settle",
  desc: "A flake drifting the last pixels onto a top and resting before it melts in.",
  size: [8, 10],
  origin: [4, 8],
  duration: 0.9,
  loop: false,
  options: {
    palette: ["stone_4", "stone_5", "sky_3", "sky_4", "sky_4"],
  },
};

export function make(core: Core): EffectImpl {
  const { clamp } = core;
  return {
    draw(p, t, o) {
      const C = colors(core, o, "palette", 5);
      const u = clamp(t / meta.duration);
      if (u >= 1) return;
      if (u < 0.35) p.px(Math.sin(u * 12), -6 + (u / 0.35) * 6, C[3] as number);
      else {
        p.px(0, 0, C[u < 0.75 ? 3 : 1] as number);
        if (u < 0.6) p.px(1, 0, C[2] as number);
      }
    },
  };
}

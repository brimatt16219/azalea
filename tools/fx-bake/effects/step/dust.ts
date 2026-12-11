import { colors, type Core, type EffectImpl, type EffectMeta } from "../../src/pixelfx";

/** A footstep: a tiny puff kicked back from the heel. Recolored per ground. */
export const meta: EffectMeta = {
  name: "Step dust",
  desc: "A tiny puff behind a footstep, two pixels of grit.",
  size: [12, 8],
  origin: [6, 6],
  duration: 0.3,
  loop: false,
  options: {
    palette: ["soil_1", "soil_2", "soil_3", "soil_4", "stone_5"],
  },
};

export function make(core: Core): EffectImpl {
  const { clamp } = core;
  return {
    draw(p, t, o) {
      const C = colors(core, o, "palette", 5);
      const u = clamp(t / meta.duration);
      if (u >= 1) return;
      p.disc(-1 - u * 2, -u * 2, 1.4 * (1 - u) + 0.5, C[u < 0.5 ? 3 : 2] as number, 1);
      if (u < 0.6) p.px(2 + u * 3, -1 - u * 3, C[2] as number);
    },
  };
}

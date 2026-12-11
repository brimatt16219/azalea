import { colors, type Core, type EffectImpl, type EffectMeta } from "../../src/pixelfx";

/** Rain on a block top: a drop hits and crowns into two specks. */
export const meta: EffectMeta = {
  name: "Rain splash",
  desc: "A raindrop crowning on a block top.",
  size: [10, 8],
  origin: [5, 6],
  duration: 0.3,
  loop: false,
  options: {
    palette: ["water_2", "water_3", "water_4", "sky_3", "sky_4"],
  },
};

export function make(core: Core): EffectImpl {
  const { clamp } = core;
  return {
    draw(p, t, o) {
      const C = colors(core, o, "palette", 5);
      const u = clamp(t / meta.duration);
      if (u >= 1) return;
      if (u < 0.25) p.px(0, 0, C[4] as number);
      else {
        const d = 1 + (u - 0.25) * 4;
        const y = -Math.sin(((u - 0.25) / 0.75) * Math.PI) * 2;
        p.px(-d, y, C[3] as number);
        p.px(d, y, C[3] as number);
      }
    },
  };
}

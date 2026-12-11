import { colors, type Core, type EffectImpl, type EffectMeta } from "../../src/pixelfx";

/** A drop gathering at a ledge and falling. Loops. */
export const meta: EffectMeta = {
  name: "Ambient drip",
  desc: "A drop swelling at the edge of water and falling away.",
  size: [6, 16],
  origin: [3, 2],
  duration: 2,
  loop: true,
  options: {
    palette: ["water_2", "water_3", "water_4", "sky_3", "sky_4"],
  },
};

export function make(core: Core): EffectImpl {
  return {
    draw(p, t, o) {
      const C = colors(core, o, "palette", 5);
      const k = t / meta.duration;
      if (k < 0.6) {
        if (k > 0.2) p.px(0, 0, C[3] as number);
        if (k > 0.45) p.px(0, 1, C[4] as number);
      } else if (k < 0.85) {
        const y = 1 + ((k - 0.6) / 0.25) ** 2 * 12;
        p.px(0, y, C[4] as number);
        p.px(0, y - 1, C[3] as number);
      }
    },
  };
}

import { colors, type Core, type EffectImpl } from "../../src/pixelfx";
import { phase, statusMeta } from "./_shared";

/** Soaked: drips fall from the body and splash at the feet. */
export const meta = statusMeta("Soaked", "Drops dripping off and splashing at the feet.", [
  "water_1",
  "water_2",
  "water_3",
  "water_4",
  "sky_4",
]);

export function make(core: Core): EffectImpl {
  return {
    draw(p, t, o) {
      const C = colors(core, o, "palette", 5);
      for (let i = 0; i < 3; i++) {
        const u = phase(core, t, meta.duration, 1, i / 3);
        const x = -5 + i * 5;
        if (u < 0.75) {
          const y = -14 + core.ease.inQuad(u / 0.75) * 14;
          p.px(x, y, C[3] as number);
          p.px(x, y - 1, C[4] as number);
        } else {
          p.px(x - 1, -1, C[3] as number);
          p.px(x + 1, -1, C[3] as number);
          if (u < 0.88) p.px(x, -2, C[4] as number);
        }
      }
    },
  };
}

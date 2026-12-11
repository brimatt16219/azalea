import { colors, type Core, type EffectImpl } from "../../src/pixelfx";
import { phase, statusMeta } from "./_shared";

/** Poisoned: green bubbles swell off the shoulders, pop at the top. */
export const meta = statusMeta("Poisoned", "Small green bubbles rising and popping.", [
  "leaf_1",
  "leaf_2",
  "grass_3",
  "grass_4",
  "grass_5",
]);

export function make(core: Core): EffectImpl {
  return {
    draw(p, t, o) {
      const C = colors(core, o, "palette", 5);
      for (let i = 0; i < 4; i++) {
        const u = phase(core, t, meta.duration, 1, i / 4);
        const x = (i % 2 ? 4 : -4) + Math.sin(u * 6 + i) * 1.5;
        const y = -12 - u * 14;
        if (u < 0.8) {
          const r = 1 + u * 1.5;
          p.circle(x, y, r, C[1] as number);
          p.px(x - 0.5, y - 0.5, C[4] as number);
        } else if (u < 0.9) {
          p.px(x - 2, y, C[3] as number);
          p.px(x + 2, y, C[3] as number);
          p.px(x, y - 2, C[3] as number);
        }
      }
    },
  };
}

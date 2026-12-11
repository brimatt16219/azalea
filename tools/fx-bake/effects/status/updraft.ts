import { colors, type Core, type EffectImpl } from "../../src/pixelfx";
import { phase, statusMeta } from "./_shared";

/** Updraft: wind lines sweep up past the body. */
export const meta = statusMeta("Updraft", "Pale wind lines sweeping upward past the body.", [
  "sky_1",
  "sky_2",
  "sky_3",
  "sky_4",
  "glow_3",
]);

export function make(core: Core): EffectImpl {
  return {
    draw(p, t, o) {
      const C = colors(core, o, "palette", 5);
      for (let i = 0; i < 4; i++) {
        const u = phase(core, t, meta.duration, 1, i / 4);
        const x = i % 2 ? 7 : -7;
        const y = -2 - u * 26;
        const len = 3 + Math.round(3 * Math.sin(u * Math.PI));
        p.line(x, y, x + (i % 2 ? -1 : 1), y - len, C[u < 0.5 ? 3 : 2] as number);
      }
    },
  };
}

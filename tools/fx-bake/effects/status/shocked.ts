import { colors, type Core, type EffectImpl } from "../../src/pixelfx";
import { statusMeta } from "./_shared";

/** Shocked: little zaps flick across the body and a flicker of light. */
export const meta = statusMeta("Shocked", "Short jagged zaps flicking across the body.", [
  "sky_1",
  "sky_2",
  "glow_1",
  "glow_2",
  "glow_3",
]);

export function make(core: Core): EffectImpl {
  return {
    draw(p, t, o) {
      const C = colors(core, o, "palette", 5);
      const step = Math.floor((t / meta.duration) * 12) % 12;
      // two zaps a beat, placed by the step so the loop repeats exactly
      for (let k = 0; k < 2; k++) {
        if ((step + k) % 3 === 2) continue;
        const R = new core.Rng(o.seed + step * 7 + k * 101);
        let x = R.range(-7, 7);
        let y = R.range(-20, -4);
        for (let j = 0; j < 3; j++) {
          const nx = x + R.range(-3, 3);
          const ny = y + R.range(1, 3);
          p.line(x, y, nx, ny, C[j === 0 ? 4 : 3] as number);
          x = nx;
          y = ny;
        }
        p.glow(x, y, 4, C[3] as number, 0.3);
      }
    },
  };
}

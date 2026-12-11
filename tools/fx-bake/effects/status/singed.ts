import { colors, type Core, type EffectImpl } from "../../src/pixelfx";
import { phase, statusMeta } from "./_shared";

/** Singed: embers lift off the body and wink out, a warm flicker at the feet. */
export const meta = statusMeta("Singed", "Embers rising off the body, a warm flicker below.", [
  "warm_1",
  "warm_2",
  "warm_3",
  "warm_4",
  "glow_3",
]);

export function make(core: Core): EffectImpl {
  return {
    draw(p, t, o) {
      const C = colors(core, o, "palette", 5);
      for (let i = 0; i < 6; i++) {
        const u = phase(core, t, meta.duration, 1, i / 6);
        const x = Math.sin(i * 2.3 + u * 4) * 5 + (i - 2.5) * 1.5;
        const y = -6 - u * 20;
        const c = C[u < 0.3 ? 4 : u < 0.6 ? 3 : u < 0.85 ? 2 : 1] as number;
        if (u < 0.9) p.px(x, y, c);
        if (u < 0.35) p.px(x, y + 1, C[2] as number);
      }
      const f = 0.5 + 0.5 * Math.sin((t / meta.duration) * core.TAU * 3);
      p.glow(0, -2, 7, C[3] as number, 0.18 + 0.1 * f);
    },
  };
}

import { colors, type Core, type EffectImpl } from "../../src/pixelfx";
import { phase, statusMeta } from "./_shared";

/** Chilled: frost flakes drift down round the body and a pale rime at the feet. */
export const meta = statusMeta("Chilled", "Slow flakes falling round the body, rime at the feet.", [
  "water_2",
  "water_3",
  "water_4",
  "sky_3",
  "sky_4",
]);

export function make(core: Core): EffectImpl {
  return {
    draw(p, t, o) {
      const C = colors(core, o, "palette", 5);
      for (let i = 0; i < 5; i++) {
        const u = phase(core, t, meta.duration, 1, i / 5);
        const x = -7 + i * 3.5 + Math.sin(u * core.TAU + i) * 1.5;
        const y = -24 + u * 22;
        const c = C[i % 2 ? 4 : 3] as number;
        p.px(x, y, c);
        if (i % 2 === 0) {
          p.px(x - 1, y, C[2] as number);
          p.px(x + 1, y, C[2] as number);
          p.px(x, y - 1, C[2] as number);
          p.px(x, y + 1, C[2] as number);
        }
      }
      p.line(-5, 0, 5, 0, C[3] as number);
      p.px(-6, -1, C[2] as number);
      p.px(6, -1, C[2] as number);
    },
  };
}

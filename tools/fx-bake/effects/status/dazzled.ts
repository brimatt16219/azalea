import { colors, type Core, type EffectImpl } from "../../src/pixelfx";
import { statusMeta } from "./_shared";

/** Dazzled: three little stars circle the head. */
export const meta = statusMeta("Dazzled", "Three twinkling stars going round the head.", [
  "glow_1",
  "glow_2",
  "glow_3",
  "sky_3",
  "sky_4",
]);

export function make(core: Core): EffectImpl {
  return {
    draw(p, t, o) {
      const C = colors(core, o, "palette", 5);
      const a0 = (t / meta.duration) * core.TAU;
      for (let i = 0; i < 3; i++) {
        const a = a0 + (i / 3) * core.TAU;
        const x = Math.cos(a) * 7;
        const y = -26 + Math.sin(a) * 2;
        const front = Math.sin(a) > 0;
        const c = C[front ? 2 : 0] as number;
        p.px(x, y, front ? (C[2] as number) : (C[1] as number));
        p.px(x - 1, y, c);
        p.px(x + 1, y, c);
        p.px(x, y - 1, c);
        p.px(x, y + 1, c);
      }
    },
  };
}

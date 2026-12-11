import { colors, type Core, type EffectImpl } from "../../src/pixelfx";
import { phase, statusMeta } from "./_shared";

/** Slowed: heavy drops ooze down and a slow ring turns at the feet. */
export const meta = statusMeta("Slowed", "Heavy drops sliding down and a slow ring at the feet.", [
  "ink_1",
  "ink_2",
  "ink_3",
  "stone_3",
  "stone_4",
]);

export function make(core: Core): EffectImpl {
  return {
    draw(p, t, o) {
      const C = colors(core, o, "palette", 5);
      for (let i = 0; i < 3; i++) {
        const u = phase(core, t, meta.duration, 1, i / 3);
        const x = -5 + i * 5;
        const y = -18 + core.ease.inQuad(u) * 16;
        p.px(x, y, C[2] as number);
        p.px(x, y - 1, C[3] as number);
        if (u > 0.2) p.px(x, y - 2, C[1] as number);
      }
      const a = (t / meta.duration) * core.TAU;
      p.ellipse(0, 0, 6, 2, C[1] as number);
      p.dot(Math.cos(a) * 6, Math.sin(a) * 2, C[4] as number);
      p.dot(Math.cos(a + Math.PI) * 6, Math.sin(a + Math.PI) * 2, C[3] as number);
    },
  };
}

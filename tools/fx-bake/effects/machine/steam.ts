import { colors, type Core, type EffectImpl, type EffectMeta } from "../../src/pixelfx";

/** A pot or a press at work: wisps of steam curl up and fade. Loops. */
export const meta: EffectMeta = {
  name: "Machine steam",
  desc: "Two soft wisps curling up from a working station, out of step.",
  size: [16, 26],
  origin: [8, 22],
  duration: 1.6,
  loop: true,
  options: {
    palette: ["stone_3", "stone_4", "stone_5", "sky_4", "sky_4"],
  },
};

export function make(core: Core): EffectImpl {
  return {
    draw(p, t, o) {
      const C = colors(core, o, "palette", 5);
      for (let i = 0; i < 2; i++) {
        const k = (t / meta.duration + i * 0.5) % 1;
        const y = -k * 18;
        const x = (i ? 2 : -2) + Math.sin(k * 7 + i * 2) * 2;
        const c = C[k < 0.4 ? 3 : k < 0.75 ? 2 : 1] as number;
        p.px(x, y, c);
        p.px(x, y - 1, c);
        if (k < 0.6) p.px(x + 1, y - 2, c);
      }
    },
  };
}

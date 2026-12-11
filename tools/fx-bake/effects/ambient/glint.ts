import { colors, type Core, type EffectImpl, type EffectMeta } from "../../src/pixelfx";

/** Ore or crystal catching the light: a twinkle now and then, quiet in between. Loops. */
export const meta: EffectMeta = {
  name: "Ambient glint",
  desc: "A small four-point twinkle that flares once a loop and rests.",
  size: [12, 12],
  origin: [6, 6],
  duration: 2,
  loop: true,
  options: {
    palette: ["glow_1", "glow_2", "glow_3", "sky_4", "sky_4"],
  },
};

export function make(core: Core): EffectImpl {
  return {
    draw(p, t, o) {
      const C = colors(core, o, "palette", 5);
      const k = t / meta.duration;
      if (k > 0.25) return;
      const arm = Math.round(3 * Math.sin((k / 0.25) * Math.PI));
      if (arm < 1) return;
      p.px(0, 0, C[2] as number);
      for (let d = 1; d <= arm; d++) {
        const c = C[d === 1 ? 1 : 0] as number;
        p.px(d, 0, c);
        p.px(-d, 0, c);
        p.px(0, d, c);
        p.px(0, -d, c);
      }
    },
  };
}

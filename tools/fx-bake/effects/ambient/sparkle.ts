import { colors, type Core, type EffectImpl, type EffectMeta } from "../../src/pixelfx";

/** A magic block alive: two motes drift up off it and wink. Loops. */
export const meta: EffectMeta = {
  name: "Ambient sparkle",
  desc: "Two motes rising off a magic block and winking out, out of step.",
  size: [16, 20],
  origin: [8, 16],
  duration: 2,
  loop: true,
  options: {
    palette: ["petal_2", "petal_3", "petal_4", "petal_5", "glow_3"],
  },
};

export function make(core: Core): EffectImpl {
  return {
    draw(p, t, o) {
      const C = colors(core, o, "palette", 5);
      for (let i = 0; i < 2; i++) {
        const k = (t / meta.duration + i * 0.5) % 1;
        if (k > 0.6) continue;
        const u = k / 0.6;
        const x = (i ? 3 : -3) + Math.sin(u * 6) * 1;
        const y = -u * 12;
        p.px(x, y, C[u < 0.3 ? 4 : u < 0.7 ? 3 : 2] as number);
      }
    },
  };
}

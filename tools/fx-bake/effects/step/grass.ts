import { colors, type Core, type EffectImpl, type EffectMeta } from "../../src/pixelfx";

/** A footstep in grass: two blades flick up and fall back. */
export const meta: EffectMeta = {
  name: "Step grass",
  desc: "Two short blades flicked up by a footstep.",
  size: [12, 10],
  origin: [6, 8],
  duration: 0.3,
  loop: false,
  options: {
    palette: ["grass_1", "grass_2", "grass_3", "grass_4", "grass_5"],
  },
};

export function make(core: Core): EffectImpl {
  const { clamp } = core;
  return {
    draw(p, t, o) {
      const C = colors(core, o, "palette", 5);
      const u = clamp(t / meta.duration);
      if (u >= 1) return;
      const h = Math.sin(u * Math.PI) * 4;
      p.line(-2, 0, -3, -h, C[3] as number);
      p.line(2, 0, 3, -h * 0.8, C[4] as number);
    },
  };
}

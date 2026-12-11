import { colors, type Core, type EffectImpl, type EffectMeta } from "../../src/pixelfx";

/** A leaf or a petal letting go and drifting down, rocking. Loops (the rest of the loop is empty). */
export const meta: EffectMeta = {
  name: "Ambient leaf",
  desc: "A leaf that rocks gently down from a canopy.",
  size: [16, 28],
  origin: [8, 2],
  duration: 3,
  loop: true,
  options: {
    palette: ["leaf_1", "leaf_2", "leaf_3", "leaf_4", "grass_5"],
  },
};

export function make(core: Core): EffectImpl {
  return {
    draw(p, t, o) {
      const C = colors(core, o, "palette", 5);
      const k = t / meta.duration;
      if (k > 0.7) return;
      const u = k / 0.7;
      const x = Math.sin(u * core.TAU * 1.5) * 4;
      const y = u * 24;
      const tilt = Math.cos(u * core.TAU * 1.5) > 0 ? 1 : -1;
      p.px(x, y, C[3] as number);
      p.px(x + tilt, y, C[2] as number);
    },
  };
}

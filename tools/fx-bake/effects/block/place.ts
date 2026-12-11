import { colors, type Core, type EffectImpl, type EffectMeta } from "../../src/pixelfx";

/** A block set down: a soft puff spreads from its foot on both sides. */
export const meta: EffectMeta = {
  name: "Place puff",
  desc: "Two little dust puffs pushed out from the foot of a block set down.",
  size: [32, 16],
  origin: [16, 10],
  duration: 0.35,
  loop: false,
  options: {
    palette: ["stone_1", "stone_2", "stone_3", "stone_4", "stone_5"],
  },
};

export function make(core: Core): EffectImpl {
  const { clamp, ease } = core;
  return {
    draw(p, t, o) {
      const C = colors(core, o, "palette", 5);
      const u = clamp(t / meta.duration);
      if (u >= 1) return;
      const d = 6 + 6 * ease.outQuad(u);
      for (const side of [-1, 1]) {
        p.disc(side * d, -1 - u * 2, 2 * (1 - u) + 0.6, C[u < 0.5 ? 4 : 3] as number, 1);
        p.disc(side * (d - 3), 0, 1.4 * (1 - u) + 0.4, C[3] as number, 1);
      }
    },
  };
}

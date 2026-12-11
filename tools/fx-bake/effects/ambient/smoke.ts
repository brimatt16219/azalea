import { colors, type Core, type EffectImpl, type EffectMeta } from "../../src/pixelfx";

/** Smoke from a chimney or a furnace: soft puffs that rise, lean and thin. Loops. */
export const meta: EffectMeta = {
  name: "Ambient smoke",
  desc: "Puffs of smoke rising and leaning with the air, thinning as they go.",
  size: [20, 36],
  origin: [6, 32],
  duration: 2.4,
  loop: true,
  options: {
    palette: ["ink_2", "ink_3", "stone_2", "stone_3", "stone_4"],
  },
};

export function make(core: Core): EffectImpl {
  return {
    draw(p, t, o) {
      const C = colors(core, o, "palette", 5);
      for (let i = 0; i < 3; i++) {
        const k = (t / meta.duration + i / 3) % 1;
        const y = -k * 28;
        const x = k * k * 8;
        const r = 1.5 + k * 2.5;
        const c = C[k < 0.3 ? 4 : k < 0.6 ? 3 : 2] as number;
        p.disc(x, y, r, c, k < 0.75 ? 1 : 0.5);
      }
    },
  };
}

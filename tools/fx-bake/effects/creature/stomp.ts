import { colors, type Core, type EffectImpl, type EffectMeta } from "../../src/pixelfx";

/** A creature crouching to leap or slam: dust kicked from the feet and a quiver of lines. */
export const meta: EffectMeta = {
  name: "Wind-up stomp",
  desc: "Little puffs of dust kicked out at the feet, looping, for slams, leaps, rolls and bounces.",
  size: [32, 18],
  origin: [16, 12],
  duration: 0.6,
  loop: true,
  options: {
    palette: ["soil_2", "soil_3", "soil_4", "stone_4", "stone_5"],
  },
};

export function make(core: Core): EffectImpl {
  return {
    draw(p, t, o) {
      const C = colors(core, o, "palette", 5);
      for (let i = 0; i < 4; i++) {
        const k = ((t / meta.duration) * 2 + i / 4) % 1;
        const side = i % 2 ? 1 : -1;
        const x = side * (5 + k * 7);
        const y = -k * 3;
        const r = 1 + k * 1.5;
        p.disc(x, y, r, C[k < 0.5 ? 3 : 2] as number, 1 - k);
      }
      const q = Math.sin((t / meta.duration) * core.TAU * 4) > 0 ? 1 : 0;
      p.line(-9 - q, -6, -9 - q, -3, C[4] as number);
      p.line(9 + q, -6, 9 + q, -3, C[4] as number);
    },
  };
}

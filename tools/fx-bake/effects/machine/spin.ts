import { colors, type Core, type EffectImpl, type EffectMeta } from "../../src/pixelfx";

/** A Torque piece at work: four bright notches turning round its hub. Loops. */
export const meta: EffectMeta = {
  name: "Machine spin",
  desc: "Four notches circling a hub, a quarter turn a beat.",
  size: [16, 12],
  origin: [8, 8],
  duration: 0.8,
  loop: true,
  options: {
    palette: ["wood_2", "wood_3", "wood_4", "wood_5", "glow_3"],
  },
};

export function make(core: Core): EffectImpl {
  return {
    draw(p, t, o) {
      const C = colors(core, o, "palette", 5);
      const a0 = (t / meta.duration) * core.TAU;
      for (let i = 0; i < 4; i++) {
        const a = a0 + (i * core.TAU) / 4;
        p.px(
          Math.round(Math.cos(a) * 4),
          Math.round(Math.sin(a) * 2.5),
          C[i === 0 ? 4 : 3] as number,
        );
      }
      p.px(0, 0, C[2] as number);
    },
  };
}

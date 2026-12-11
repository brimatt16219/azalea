import { colors, type Core, type EffectImpl, type EffectMeta } from "../../src/pixelfx";

/** A creature beating its wings up: air curling in round it, looping. */
export const meta: EffectMeta = {
  name: "Wind-up flap",
  desc: "Curls of air drawn round the creature, for wingbeats and gusts.",
  size: [40, 30],
  origin: [20, 22],
  duration: 0.6,
  loop: true,
  options: {
    palette: ["sky_1", "sky_2", "sky_3", "sky_4", "glow_3"],
  },
};

export function make(core: Core): EffectImpl {
  return {
    draw(p, t, o) {
      const C = colors(core, o, "palette", 5);
      const turn = (t / meta.duration) * core.TAU;
      for (let k = 0; k < 2; k++) {
        for (let j = 0; j < 7; j++) {
          const a = turn + k * Math.PI - j * 0.18;
          const r = 13 - j * 0.6;
          p.dot(
            Math.cos(a) * r,
            -8 + Math.sin(a) * r * 0.5,
            C[j < 2 ? 4 : j < 4 ? 3 : 2] as number,
          );
        }
      }
    },
  };
}

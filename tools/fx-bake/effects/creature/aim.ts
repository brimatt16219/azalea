import { colors, type Core, type EffectImpl, type EffectMeta } from "../../src/pixelfx";

/** A creature taking aim: chevrons pulse out in front of it, looping until it shoots or rushes. */
export const meta: EffectMeta = {
  name: "Wind-up aim",
  desc: "Three chevrons pulsing out to one side, for shots, fans, sweeps and charges.",
  size: [36, 20],
  origin: [8, 12],
  duration: 0.6,
  loop: true,
  options: {
    palette: ["warm_1", "warm_2", "warm_3", "warm_4", "glow_3"],
  },
};

export function make(core: Core): EffectImpl {
  return {
    draw(p, t, o) {
      const C = colors(core, o, "palette", 5);
      for (let i = 0; i < 3; i++) {
        const k = (t / meta.duration + i / 3) % 1;
        const x = 4 + k * 18;
        const c = C[k < 0.3 ? 4 : k < 0.7 ? 3 : 2] as number;
        p.line(x - 3, -4, x, -1, c, 1 - k * 0.5);
        p.line(x - 3, 2, x, -1, c, 1 - k * 0.5);
      }
      p.glow(4, -1, 6, C[3] as number, 0.25);
    },
  };
}

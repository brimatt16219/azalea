import { colors, type Core, type EffectImpl, type EffectMeta } from "../../src/pixelfx";

/** Wind or a turning blade: two curved streaks chasing round and a puff of motes thrown off. */
export const meta: EffectMeta = {
  name: "Cast swirl",
  desc: "Curved streaks that sweep round once for gusts, orbits and thrown blades.",
  size: [32, 28],
  origin: [16, 16],
  duration: 0.45,
  loop: false,
  options: {
    palette: ["metal_2", "metal_3", "metal_4", "metal_5", "glow_3"],
    seed: 25,
  },
};

export function make(core: Core): EffectImpl {
  const { clamp, ease } = core;
  return {
    draw(p, t, o) {
      const C = colors(core, o, "palette", 5);
      const u = clamp(t / 0.4);
      if (u >= 1) return;
      const head = ease.outQuad(u) * core.TAU;
      const r = 5 + 5 * u;
      // two comets chasing round: a bright head and a tail that fades behind it
      for (let k = 0; k < 2; k++) {
        for (let j = 0; j < 10; j++) {
          const a = head + k * Math.PI - j * 0.13;
          const c = C[j < 2 ? 4 : j < 5 ? 3 : 2] as number;
          p.dot(Math.cos(a) * r, Math.sin(a) * r * 0.7, c, j < 7 ? 1 : 0.6);
        }
      }
      p.glow(0, 0, 8, C[3] as number, 0.25 * (1 - u));
    },
  };
}

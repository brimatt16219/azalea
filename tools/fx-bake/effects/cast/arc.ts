import { colors, type Core, type EffectImpl, type EffectMeta } from "../../src/pixelfx";

/** Lightning leaving the hand: a crackle of short jagged forks and a hot core. */
export const meta: EffectMeta = {
  name: "Cast arc",
  desc: "A few short jagged forks crackling out of a bright core, for chains.",
  size: [30, 28],
  origin: [15, 15],
  duration: 0.35,
  loop: false,
  options: {
    palette: ["metal_2", "metal_3", "metal_4", "metal_5", "glow_3"],
    seed: 29,
  },
};

export function make(core: Core): EffectImpl {
  const { Rng, clamp } = core;
  return {
    create(o) {
      const C = colors(core, o, "palette", 5);
      let t = 0;
      return {
        update(dt) {
          t += dt;
        },
        draw(p) {
          const u = clamp(t / 0.3);
          if (u >= 1) return;
          // new forks every 1/12 s, from a seed per step so a bake repeats
          const step = Math.floor(t * 12);
          const R = new Rng(o.seed + step * 31);
          for (let k = 0; k < 3; k++) {
            let x = 0;
            let y = 0;
            const a = R.range(0, core.TAU);
            for (let j = 0; j < 4; j++) {
              const nx = x + Math.cos(a) * 3 + R.range(-2, 2);
              const ny = y + Math.sin(a) * 3 + R.range(-2, 2);
              p.line(x, y, nx, ny, C[j < 2 ? 4 : 3] as number);
              x = nx;
              y = ny;
            }
          }
          p.disc(0, 0, 2, C[4] as number, 1);
          p.glow(0, 0, 9, C[3] as number, 0.4 * (1 - u));
        },
      };
    },
  };
}

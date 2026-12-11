import { colors, type Core, type EffectImpl, type EffectMeta } from "../../src/pixelfx";

/** A block broken: chunks of it pop out, bounce once and settle, with a puff of its dust. */
export const meta: EffectMeta = {
  name: "Break chunks",
  desc: "Chunks of the block thrown up that bounce and settle, and a puff of its dust.",
  size: [36, 34],
  origin: [18, 24],
  duration: 0.6,
  loop: false,
  options: {
    palette: ["stone_1", "stone_2", "stone_3", "stone_4", "stone_5"],
    seed: 61,
  },
};

export function make(core: Core): EffectImpl {
  const { P, Particles, Rng } = core;
  return {
    create(o) {
      const C = colors(core, o, "palette", 5);
      const R = new Rng(o.seed);
      const ps = new Particles({ rng: R, ground: (x) => 4 + Math.abs(x) * 0.05 });
      for (let i = 0; i < 9; i++) {
        ps.spawn(
          P.GRIT,
          R.range(-6, 6),
          R.range(-10, -2),
          R.range(-70, 70),
          R.range(-170, -60),
          R.range(0.45, 0.6),
          C[R.int(1, 3)],
          i < 4 ? 2 : 1,
        );
      }
      for (let i = 0; i < 5; i++) {
        const a = R.range(0, core.TAU);
        ps.spawn(
          P.DUST,
          R.range(-5, 5),
          R.range(-8, 0),
          Math.cos(a) * 18,
          Math.sin(a) * 9 - 10,
          R.range(0.3, 0.45),
          C[3],
          2.5,
        );
      }
      return {
        update: (dt) => ps.update(dt),
        draw(p) {
          ps.draw(p, "back");
          ps.draw(p, "front");
        },
      };
    },
  };
}

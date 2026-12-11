import { colors, type Core, type EffectImpl, type EffectMeta } from "../../src/pixelfx";

/** A snowflake falling in winter rain (call 46): a soft cross that turns. Loops. */
export const meta: EffectMeta = {
  name: "Snowflake",
  desc: "A tiny flake, a plus that turns to an x and back as it falls.",
  size: [5, 5],
  origin: [2, 2],
  duration: 0.8,
  loop: true,
  options: {
    palette: ["stone_4", "stone_5", "sky_3", "sky_4", "sky_4"],
  },
};

export function make(core: Core): EffectImpl {
  return {
    draw(p, t, o) {
      const C = colors(core, o, "palette", 5);
      const plus = t / meta.duration < 0.5;
      p.px(0, 0, C[4] as number);
      for (const [dx, dy] of plus
        ? [
            [1, 0],
            [-1, 0],
            [0, 1],
            [0, -1],
          ]
        : [
            [1, 1],
            [-1, -1],
            [1, -1],
            [-1, 1],
          ])
        p.px(dx as number, dy as number, C[2] as number);
    },
  };
}

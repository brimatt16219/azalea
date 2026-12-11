import { colors, type Core, type EffectImpl, type EffectMeta } from "../../src/pixelfx";

/** A bee (v0.8, 10.4): a striped body with wings that beat. Loops; the engine flies it. */
export const meta: EffectMeta = {
  name: "Bee",
  desc: "A tiny striped bee whose pale wings flick up and down.",
  size: [7, 6],
  origin: [3, 3],
  duration: 0.2,
  loop: true,
  options: {
    palette: ["ink_1", "glow_2", "glow_3", "sky_4"],
  },
};

export function make(core: Core): EffectImpl {
  return {
    draw(p, t, o) {
      const C = colors(core, o, "palette", 4);
      const up = t / meta.duration < 0.5;
      // Body: two stripes of gold, one of ink.
      p.px(-2, 0, C[1] as number);
      p.px(-1, 0, C[0] as number);
      p.px(0, 0, C[2] as number);
      p.px(1, 0, C[0] as number);
      p.px(2, 0, C[1] as number);
      p.px(-1, 1, C[1] as number);
      p.px(0, 1, C[1] as number);
      p.px(1, 1, C[0] as number);
      // Wings.
      const wy = up ? -2 : -1;
      p.px(-1, wy, C[3] as number);
      p.px(0, wy, C[3] as number);
      if (up) p.px(0, -1, C[3] as number);
    },
  };
}

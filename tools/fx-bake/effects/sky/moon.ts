import { colors, type Core, type EffectImpl, type EffectMeta } from "../../src/pixelfx";

/**
 * The moon (5.3): eight frames, one for each phase from new to the last
 * crescent. The client shows the frame of tonight's phase; it is not played.
 */
export const meta: EffectMeta = {
  name: "Moon",
  desc: "A pale moon with a few craters, its lit part growing and shrinking over eight frames.",
  size: [24, 24],
  origin: [12, 12],
  duration: 0.8,
  loop: true,
  options: {
    palette: ["ink_1", "ink_2", "stone_4", "stone_5", "sky_4"],
  },
};

const R = 9;
const CRATERS: readonly (readonly [number, number, number])[] = [
  [-3, -3, 1.6],
  [3, 2, 2.2],
  [-2, 4, 1.2],
  [4, -4, 1],
];

export function make(core: Core): EffectImpl {
  return {
    draw(p, t, o) {
      const C = colors(core, o, "palette", 5);
      // 0 new, 0.5 full, back to 1.
      const phase = Math.floor((t / meta.duration) * 8 + 1e-6) / 8;
      // Where the terminator stands, from -R (all lit) to R (all dark), and which side is lit.
      const k = Math.cos(phase * core.TAU);
      const litRight = phase < 0.5;
      for (let y = -R; y <= R; y++) {
        for (let x = -R; x <= R; x++) {
          const d2 = x * x + y * y;
          if (d2 > R * R) continue;
          const half = Math.sqrt(R * R - y * y);
          const edge = k * half;
          const side = litRight ? x : -x;
          const lit = phase === 0 ? false : side > edge;
          if (!lit) {
            // The dark side shows faintly, as the old moon does.
            if (d2 > (R - 1) * (R - 1)) p.px(x, y, C[1] as number);
            continue;
          }
          const crater = CRATERS.some(([cx, cy, r]) => (x - cx) ** 2 + (y - cy) ** 2 <= r * r);
          const rim = d2 > (R - 1.2) * (R - 1.2);
          p.px(x, y, (crater ? C[2] : rim ? C[3] : x + y < -4 ? C[4] : C[3]) as number);
        }
      }
    },
  };
}

import { colors, type Core, type EffectImpl } from "../../src/pixelfx";
import { statusMeta } from "./_shared";

/** Rooted: vines curl up round the feet and sway. */
export const meta = statusMeta("Rooted", "Little vines curled round the feet, swaying.", [
  "leaf_1",
  "leaf_2",
  "leaf_3",
  "leaf_4",
  "grass_5",
]);

export function make(core: Core): EffectImpl {
  return {
    draw(p, t, o) {
      const C = colors(core, o, "palette", 5);
      const sway = Math.sin((t / meta.duration) * core.TAU);
      for (const side of [-1, 1]) {
        let x = side * 5;
        let y = 1;
        for (let j = 0; j < 5; j++) {
          const nx = x - side * 0.6 + sway * 0.4 * (j / 4);
          const ny = y - 1.6;
          p.line(x, y, nx, ny, C[j < 2 ? 1 : 2] as number);
          x = nx;
          y = ny;
        }
        p.px(x, y, C[4] as number);
        p.px(x + side, y + 1, C[3] as number);
      }
      p.line(-6, 1, 6, 1, C[0] as number);
    },
  };
}

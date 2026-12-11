import {
  colors,
  type Core,
  type EffectImpl,
  type EffectMeta,
  type Painter,
} from "../../src/pixelfx";

/** A puddle on a top in the rain: a flat pool whose shine slides across it. Loops. */
export const meta: EffectMeta = {
  name: "Puddle",
  desc: "A small flat pool on a top, a glint of sky sliding over it.",
  size: [14, 8],
  origin: [7, 4],
  duration: 2,
  loop: true,
  options: {
    palette: ["water_1", "water_2", "water_3", "water_4", "sky_4"],
  },
};

export function make(core: Core): EffectImpl {
  return {
    draw(p, t, o) {
      const C = colors(core, o, "palette", 5);
      p.ellipse(0, 0, 5, 1.6, C[1] as number);
      rim(p, 5, 1.6, C[2] as number);
      const k = t / meta.duration;
      const x = -4 + k * 8;
      p.px(x, -1, C[4] as number);
      p.px(x + 1, -1, C[3] as number);
    },
  };
}

/** The rim of an oval, a pixel at a time. */
function rim(p: Painter, rx: number, ry: number, c: number, y = 0): void {
  const n = Math.max(8, Math.round((rx + ry) * 3));
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    p.px(Math.round(Math.cos(a) * rx), Math.round(y + Math.sin(a) * ry), c);
  }
}

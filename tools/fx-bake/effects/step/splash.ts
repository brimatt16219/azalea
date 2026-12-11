import {
  colors,
  type Core,
  type EffectImpl,
  type EffectMeta,
  type Painter,
} from "../../src/pixelfx";

/** A footstep in shallow water: a ring and two drops. */
export const meta: EffectMeta = {
  name: "Step splash",
  desc: "A small ring and two drops where a foot goes into shallow water.",
  size: [16, 12],
  origin: [8, 8],
  duration: 0.4,
  loop: false,
  options: {
    palette: ["water_1", "water_2", "water_3", "water_4", "sky_4"],
  },
};

export function make(core: Core): EffectImpl {
  const { clamp } = core;
  return {
    draw(p, t, o) {
      const C = colors(core, o, "palette", 5);
      const u = clamp(t / meta.duration);
      if (u >= 1) return;
      rim(p, 2 + 4 * u, 1 + 1.5 * u, C[u < 0.5 ? 4 : 3] as number);
      if (u < 0.6) {
        const y = -4 * Math.sin((u / 0.6) * Math.PI);
        p.px(-2, y, C[4] as number);
        p.px(2, y - 1, C[3] as number);
      }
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

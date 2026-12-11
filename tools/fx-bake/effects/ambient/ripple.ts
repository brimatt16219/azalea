import {
  colors,
  type Core,
  type EffectImpl,
  type EffectMeta,
  type Painter,
} from "../../src/pixelfx";

/** Still water stirring: a ring that spreads and fades, then rests. Loops. */
export const meta: EffectMeta = {
  name: "Ambient ripple",
  desc: "A flat ring spreading on still water, then a rest.",
  size: [16, 8],
  origin: [8, 4],
  duration: 2.4,
  loop: true,
  options: {
    palette: ["water_2", "water_3", "water_4", "sky_3", "sky_4"],
  },
};

export function make(core: Core): EffectImpl {
  return {
    draw(p, t, o) {
      const C = colors(core, o, "palette", 5);
      const k = t / meta.duration;
      if (k > 0.5) return;
      const u = k / 0.5;
      rim(p, 1 + 6 * u, 0.5 + 2 * u, C[u < 0.4 ? 4 : u < 0.75 ? 3 : 2] as number);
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

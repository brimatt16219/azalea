import {
  colors,
  type Core,
  type EffectImpl,
  type EffectMeta,
  type Painter,
} from "../../src/pixelfx";

/**
 * A Keeper or mini-boss soothed (D-107): a pillar of soft light rises, a
 * ring breaks open across the floor, and its own motif (petals, leaves,
 * snow, embers, sand, sparks, pages, spores, feathers, gears, honey, stars)
 * spirals up round it and drifts away. One drawing, baked per boss in its
 * own colors and motif.
 */
export const meta: EffectMeta = {
  name: "Boss calm",
  desc: "A rising pillar of light, a ring across the floor and a spiral of the boss's own motif.",
  size: [84, 100],
  origin: [42, 80],
  duration: 1.8,
  loop: false,
  options: {
    palette: ["petal_1", "petal_2", "petal_3", "petal_4", "petal_5"],
    light: ["glow_1", "glow_2", "glow_3"],
    motif: "petals",
    seed: 51,
  },
};

type Motif = (p: Painter, x: number, y: number, c: number, k: number, spin: number) => void;

const MOTIFS: Record<string, Motif> = {
  petals: (p, x, y, c, _k, spin) => {
    p.px(x, y, c);
    p.px(x + (Math.cos(spin) > 0 ? 1 : -1), y, c);
  },
  leaves: (p, x, y, c, _k, spin) => {
    p.px(x, y, c);
    p.px(x + 1, y + (Math.sin(spin) > 0 ? 1 : -1), c);
  },
  snow: (p, x, y, c) => {
    p.px(x, y, c);
    p.px(x - 1, y, c);
    p.px(x + 1, y, c);
    p.px(x, y - 1, c);
    p.px(x, y + 1, c);
  },
  embers: (p, x, y, c, k) => {
    p.px(x, y, c);
    if (k < 0.5) p.px(x, y + 1, c);
  },
  sand: (p, x, y, c) => p.px(x, y, c),
  sparks: (p, x, y, c, _k, spin) => p.line(x, y, x + Math.cos(spin) * 2, y + Math.sin(spin) * 2, c),
  pages: (p, x, y, c, _k, spin) => {
    const w = Math.abs(Math.cos(spin)) > 0.5 ? 2 : 1;
    p.rect(x, y, w, 2, c);
  },
  spores: (p, x, y, c) => {
    p.px(x, y, c);
    p.px(x + 1, y + 1, c);
  },
  feathers: (p, x, y, c, _k, spin) => p.line(x, y, x + Math.cos(spin) * 3, y + 1, c),
  gears: (p, x, y, c) => {
    p.px(x - 1, y, c);
    p.px(x + 1, y, c);
    p.px(x, y - 1, c);
    p.px(x, y + 1, c);
  },
  honey: (p, x, y, c) => {
    p.px(x, y, c);
    p.px(x, y + 1, c);
    p.px(x + 1, y + 1, c);
  },
  stars: (p, x, y, c, k) => {
    p.px(x, y, c);
    if (k < 0.6) {
      p.px(x - 1, y, c);
      p.px(x + 1, y, c);
      p.px(x, y - 1, c);
      p.px(x, y + 1, c);
    }
  },
};

export function make(core: Core): EffectImpl {
  const { Rng, clamp, ease, band } = core;
  return {
    create(o) {
      const C = colors(core, o, "palette", 5);
      const L = colors(core, o, "light", 3);
      const motif = MOTIFS[String(o["motif"] ?? "petals")] ?? MOTIFS["petals"];
      const R = new Rng(o.seed);
      const bits = Array.from({ length: 56 }, () => ({
        a: R.range(0, core.TAU),
        r: R.range(5, 20),
        delay: R.range(0, 0.6),
        life: R.range(0.9, 1.15),
        rise: R.range(34, 64),
        spin: R.range(4, 9),
        tone: R.int(3, 4),
      }));
      let t = 0;
      return {
        update(dt) {
          t += dt;
        },
        draw(p) {
          // the floor: a ring opens and fades, a second follows it
          for (const [start, reach] of [
            [0, 26],
            [0.2, 36],
          ] as const) {
            const u = clamp((t - start) / 0.9);
            if (u > 0 && u < 1) {
              band(p, 0, 0, 6 + reach * ease.outQuad(u), 0.38, 2, 1 - u, [
                C[0] as number,
                C[1] as number,
                C[2] as number,
                C[3] as number,
              ]);
            }
          }
          // the pillar: rises fast, stands, narrows away
          const rise = clamp(t / 0.35);
          const fade = clamp(1 - (t - 0.45) / 0.6);
          if (fade > 0) {
            const top = -72 * ease.outQuad(rise);
            const w = 3 * fade + 0.5;
            p.beam(0, 0, 0, top, w, L[1] as number, 0.5 * fade);
            p.beam(0, 0, 0, top, 1, L[2] as number, fade);
            p.glowLine(0, 0, 0, top, 10, L[1] as number, 0.35 * fade);
          }
          // the motif spirals up and away
          for (const b of bits) {
            const k = clamp((t - b.delay) / b.life);
            if (k <= 0 || k >= 1) continue;
            const a = b.a + k * 3.2;
            const r = b.r * (1 - k * 0.4) + k * 10;
            const x = Math.cos(a) * r;
            const y = Math.sin(a) * r * 0.4 - ease.outQuad(k) * b.rise;
            const c = C[k < 0.3 ? 4 : k < 0.8 ? b.tone : 2] as number;
            motif?.(p, Math.round(x), Math.round(y), c, k, b.spin * k * 6);
          }
          // a flash at the heart as it calms
          if (t < 0.3)
            core.flare(p, 0, -10, 14 * (1 - t / 0.3), 1, [
              L[0] as number,
              L[1] as number,
              L[2] as number,
            ]);
        },
      };
    },
  };
}

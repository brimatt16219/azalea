import {
  colors,
  type Core,
  type EffectImpl,
  type EffectMeta,
  type Painter,
} from "../../src/pixelfx";

/**
 * A set piece of the magic and life systems (v0.7 10.3, v0.8 10.3, owed
 * since then and baked in v0.9 row 6): a ring opens over the ground, a soft
 * pillar may rise, a small emblem lifts out of the middle and its own motif
 * spirals up round it. One drawing, baked per piece with its own colors,
 * motif, emblem and pillar.
 */
export const meta: EffectMeta = {
  name: "Set piece",
  desc: "A ring over the ground, an optional pillar, an emblem lifting from the middle and a spiral of motif.",
  size: [64, 80],
  origin: [32, 64],
  duration: 1.4,
  loop: false,
  options: {
    palette: ["petal_1", "petal_2", "petal_3", "petal_4", "petal_5"],
    light: ["glow_1", "glow_2", "glow_3"],
    motif: "sparks",
    emblem: "none",
    pillar: 1,
    seed: 61,
  },
};

type Motif = (p: Painter, x: number, y: number, c: number, k: number, spin: number) => void;

const MOTIFS: Record<string, Motif> = {
  sparks: (p, x, y, c, _k, spin) => p.line(x, y, x + Math.cos(spin) * 2, y + Math.sin(spin) * 2, c),
  petals: (p, x, y, c, _k, spin) => {
    p.px(x, y, c);
    p.px(x + (Math.cos(spin) > 0 ? 1 : -1), y, c);
  },
  leaves: (p, x, y, c, _k, spin) => {
    p.px(x, y, c);
    p.px(x + 1, y + (Math.sin(spin) > 0 ? 1 : -1), c);
  },
  bubbles: (p, x, y, c, k) => {
    if (k < 0.5) {
      p.px(x - 1, y, c);
      p.px(x + 1, y, c);
      p.px(x, y - 1, c);
      p.px(x, y + 1, c);
    } else p.px(x, y, c);
  },
  pages: (p, x, y, c, _k, spin) => p.rect(x, y, Math.abs(Math.cos(spin)) > 0.5 ? 2 : 1, 2, c),
  threads: (p, x, y, c, _k, spin) => {
    p.px(x, y, c);
    p.px(x + Math.round(Math.sin(spin)), y + 1, c);
    p.px(x, y + 2, c);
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
  bees: (p, x, y, c, _k, spin) => {
    p.px(x, y, c);
    p.px(x + 1, y, c);
    p.px(x, y - (Math.sin(spin * 3) > 0 ? 1 : 0), c);
  },
  runes: (p, x, y, c) => {
    p.px(x, y, c);
    p.px(x, y + 1, c);
    p.px(x + 1, y + 1, c);
  },
};

/** Small emblems drawn at the heart of the piece, about 9 x 9, top-left lit. */
type Emblem = (p: Painter, x: number, y: number, C: number[], L: number[]) => void;

const EMBLEMS: Record<string, Emblem> = {
  none: () => {},
  crown: (p, x, y, C, L) => {
    p.rect(x - 4, y, 9, 3, C[3] as number);
    p.rect(x - 4, y + 2, 9, 1, C[2] as number);
    for (const dx of [-4, 0, 4]) {
      p.px(x + dx, y - 1, C[4] as number);
      p.px(x + dx, y - 2, L[2] as number);
    }
    p.px(x - 2, y - 1, C[3] as number);
    p.px(x + 2, y - 1, C[3] as number);
  },
  sprout: (p, x, y, C, L) => {
    p.line(x, y + 4, x, y - 2, C[2] as number);
    p.rect(x - 3, y - 2, 3, 2, C[3] as number);
    p.rect(x + 1, y - 4, 3, 2, C[4] as number);
    p.px(x - 3, y - 2, L[2] as number);
  },
  banner: (p, x, y, C, L) => {
    p.line(x - 3, y - 5, x - 3, y + 5, C[1] as number);
    p.rect(x - 2, y - 5, 6, 5, C[3] as number);
    p.rect(x - 2, y - 5, 6, 1, C[4] as number);
    p.px(x + 1, y, C[3] as number);
    p.px(x - 3, y - 6, L[2] as number);
  },
  book: (p, x, y, C, L) => {
    p.rect(x - 4, y - 2, 4, 5, C[3] as number);
    p.rect(x + 1, y - 2, 4, 5, C[4] as number);
    p.line(x, y - 2, x, y + 3, C[1] as number);
    p.px(x + 2, y, L[2] as number);
    p.px(x - 2, y, L[1] as number);
  },
  pot: (p, x, y, C, L) => {
    p.rect(x - 3, y - 1, 7, 4, C[2] as number);
    p.rect(x - 4, y - 2, 9, 1, C[3] as number);
    p.px(x - 1, y - 4, L[2] as number);
    p.px(x + 1, y - 5, L[1] as number);
  },
  key: (p, x, y, C, L) => {
    p.rect(x - 4, y - 2, 3, 3, C[3] as number);
    p.line(x - 1, y - 1, x + 4, y - 1, C[3] as number);
    p.px(x + 3, y, C[2] as number);
    p.px(x - 3, y - 1, L[2] as number);
  },
  // A heart given at the Font (v0.9, 10.4).
  heart: (p, x, y, C, L) => {
    p.rect(x - 3, y - 2, 3, 2, C[3] as number);
    p.rect(x + 1, y - 2, 3, 2, C[3] as number);
    p.rect(x - 4, y - 1, 9, 2, C[3] as number);
    p.rect(x - 3, y + 1, 7, 1, C[2] as number);
    p.rect(x - 2, y + 2, 5, 1, C[2] as number);
    p.px(x, y + 3, C[2] as number);
    p.px(x - 2, y - 2, L[2] as number);
  },
  eye: (p, x, y, C, L) => {
    p.line(x - 4, y, x + 4, y, C[2] as number);
    p.rect(x - 2, y - 1, 5, 3, C[3] as number);
    p.px(x, y, L[2] as number);
  },
};

export function make(core: Core): EffectImpl {
  const { Rng, clamp, ease, band } = core;
  return {
    create(o) {
      const C = colors(core, o, "palette", 5) as number[];
      const L = colors(core, o, "light", 3) as number[];
      const motif: Motif = MOTIFS[String(o["motif"] ?? "sparks")] ?? (() => {});
      const emblem: Emblem = EMBLEMS[String(o["emblem"] ?? "none")] ?? (() => {});
      const pillar = Number(o["pillar"] ?? 1) > 0;
      const R = new Rng(o.seed);
      const bits = Array.from({ length: 34 }, () => ({
        a: R.range(0, core.TAU),
        r: R.range(4, 15),
        delay: R.range(0, 0.45),
        life: R.range(0.7, 0.95),
        rise: R.range(26, 48),
        spin: R.range(4, 9),
        tone: R.int(3, 4),
      }));
      let t = 0;
      return {
        update(dt) {
          t += dt;
        },
        draw(p) {
          // The ground: a ring opens and fades.
          const u = clamp(t / 0.8);
          if (u < 1) {
            band(p, 0, 0, 5 + 22 * ease.outQuad(u), 0.38, 2, 1 - u, [
              C[0] as number,
              C[1] as number,
              C[2] as number,
              C[3] as number,
            ]);
          }
          // A soft pillar, rising and thinning.
          if (pillar) {
            const v = clamp(t / 1.1);
            if (v < 1) {
              const h = Math.round(56 * ease.outQuad(clamp(v * 1.6)));
              const w = Math.max(1, Math.round(3 * (1 - v)));
              for (let y = 0; y > -h; y--) {
                const fade = -y / Math.max(1, h);
                if (fade > 0.7 && (y & 1) === 0) continue;
                p.line(-w, y, w, y, (fade < 0.3 ? L[2] : fade < 0.6 ? L[1] : L[0]) as number);
              }
            }
          }
          // The emblem lifts from the middle, holds, and fades by dither.
          const e = clamp((t - 0.1) / 1.2);
          if (e > 0 && e < 1) {
            const y = Math.round(-10 - 16 * ease.outQuad(clamp(e * 2)));
            if (e < 0.8 || Math.round(t * 30) % 2 === 0) emblem(p, 0, y, C, L);
          }
          // The motif spirals up round it.
          for (const b of bits) {
            const k = clamp((t - b.delay) / b.life);
            if (k <= 0 || k >= 1) continue;
            const a = b.a + k * 2.4;
            const r = b.r * (1 - k * 0.4);
            const x = Math.round(Math.cos(a) * r);
            const y = Math.round(Math.sin(a) * r * 0.4 - b.rise * ease.outQuad(k));
            if (k > 0.75 && (b.spin * 10) % 2 < 1) continue;
            motif(p, x, y, C[b.tone] as number, k, b.spin * k);
          }
        },
      };
    },
  };
}

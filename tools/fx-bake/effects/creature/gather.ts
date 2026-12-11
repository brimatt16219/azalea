import { colors, type Core, type EffectImpl, type EffectMeta } from "../../src/pixelfx";

/** A creature winding up: motes drawn in toward it and a glow that swells, looping until it strikes. */
export const meta: EffectMeta = {
  name: "Wind-up gather",
  desc: "Motes pulled in from a ring round the creature and a heart that brightens.",
  size: [36, 32],
  origin: [18, 22],
  duration: 0.8,
  loop: true,
  options: {
    palette: ["warm_1", "warm_2", "warm_3", "warm_4", "glow_3"],
    seed: 41,
  },
};

export function make(core: Core): EffectImpl {
  const { Rng } = core;
  return {
    draw(p, t, o) {
      const C = colors(core, o, "palette", 5);
      const R = new Rng(o.seed);
      const n = 8;
      for (let i = 0; i < n; i++) {
        const a = (i / n) * core.TAU + R.range(-0.2, 0.2);
        const k = ((t / meta.duration) * 2 + i / n) % 1;
        const r = 13 * (1 - k) + 2;
        const x = Math.cos(a) * r;
        const y = -8 + Math.sin(a) * r * 0.6;
        const c = C[k < 0.4 ? 2 : k < 0.8 ? 3 : 4] as number;
        p.px(x, y, c);
        if (k > 0.3) p.px(x - Math.cos(a), y - Math.sin(a) * 0.6, C[1] as number);
      }
      const pulse = 0.5 + 0.5 * Math.sin((t / meta.duration) * core.TAU * 2);
      p.glow(0, -8, 9, C[3] as number, 0.2 + 0.2 * pulse);
    },
  };
}

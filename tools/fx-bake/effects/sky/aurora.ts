import { colors, type Core, type EffectImpl, type EffectMeta } from "../../src/pixelfx";

/** The winter aurora (5.3): a curtain of light that waves along the top of the sky. Loops. */
export const meta: EffectMeta = {
  name: "Aurora",
  desc: "Hanging ribbons of green and violet light that ripple sideways, brighter at their lower edge.",
  size: [128, 40],
  origin: [64, 0],
  duration: 4,
  loop: true,
  options: {
    palette: ["leaf_4", "grass_4", "grass_5", "petal_4", "sky_3"],
  },
};

export function make(core: Core): EffectImpl {
  return {
    draw(p, t, o) {
      const C = colors(core, o, "palette", 5);
      const w = t / meta.duration;
      for (let x = -62; x <= 62; x++) {
        const a = (x / 62) * core.TAU;
        // The curtain's lower edge, waving; its rays thinning at the ends.
        const bottom =
          24 + Math.sin(a * 1.5 + w * core.TAU) * 4 + Math.sin(a * 3.1 - w * core.TAU * 2) * 2;
        const fade = 1 - Math.abs(x / 62) ** 2;
        const ray = 0.55 + 0.45 * Math.sin(x * 0.7 + w * core.TAU * 2);
        const reach = Math.round(20 * fade * ray);
        const edge = Math.round(bottom);
        // The bright lower hem.
        p.px(x, edge, C[x % 5 === 0 ? 3 : 2] as number);
        if (x % 2 !== 0) continue;
        // Rays rise from the hem and thin out by height.
        for (let i = 1; i <= reach; i++) {
          const v = i / Math.max(1, reach);
          if (v > 0.5 && (i + x / 2) % 2 === 0) continue;
          if (v > 0.8 && (i + x / 2) % 3 !== 0) continue;
          p.px(x, edge - i, (v < 0.3 ? C[1] : v < 0.7 ? C[0] : C[4]) as number);
        }
      }
    },
  };
}

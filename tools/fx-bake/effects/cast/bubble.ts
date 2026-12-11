import { colors, type Core, type EffectImpl, type EffectMeta } from "../../src/pixelfx";

/** A shield going up: a bubble that blooms around the body, a glint running round its edge. */
export const meta: EffectMeta = {
  name: "Cast bubble",
  desc: "A round guard that swells to size with a bright rim and a glint that runs once round.",
  size: [32, 36],
  origin: [16, 24],
  duration: 0.5,
  loop: false,
  options: {
    palette: ["metal_2", "metal_3", "metal_4", "metal_5", "glow_3"],
  },
};

export function make(core: Core): EffectImpl {
  const { clamp, ease } = core;
  return {
    create(o) {
      const C = colors(core, o, "palette", 5);
      let t = 0;
      return {
        update(dt) {
          t += dt;
        },
        draw(p) {
          const u = clamp(t / 0.25);
          const fade = clamp(1 - (t - 0.3) / 0.2);
          const r = 4 + 9 * ease.outBack(u);
          p.ring(0, -8, r, 1, C[u < 0.5 ? 4 : 3] as number, fade);
          p.glowRing(0, -8, r, 2, C[3] as number, 0.3 * fade);
          const g = t * 14;
          p.dot(Math.cos(g) * r, -8 + Math.sin(g) * r, C[4] as number, fade);
        },
      };
    },
  };
}

import { colors, type Core, type EffectImpl, type EffectMeta } from "../../src/pixelfx";

/** A shot leaving: a small bright puff at the hand and a short burst of streaks forward. */
export const meta: EffectMeta = {
  name: "Cast flash",
  desc: "A muzzle-like flash for shots, volleys, lobs and throws: a pop and a few streaks.",
  size: [24, 22],
  origin: [12, 12],
  duration: 0.3,
  loop: false,
  options: {
    palette: ["metal_2", "metal_3", "metal_4", "metal_5", "glow_3"],
    seed: 21,
  },
};

export function make(core: Core): EffectImpl {
  const { clamp } = core;
  return {
    draw(p, t, o) {
      const C = colors(core, o, "palette", 5);
      const u = clamp(t / 0.25);
      if (u >= 1) return;
      // a pop, then four short rays that run out and thin
      if (u < 0.45) p.disc(0, 0, 3.5 * (1 - u) + 0.5, C[u < 0.2 ? 4 : 3] as number, 1);
      const reach = 2 + 6 * u;
      for (let k = 0; k < 4; k++) {
        const a = (k / 4) * core.TAU + Math.PI / 4;
        const c = C[u < 0.4 ? 4 : u < 0.7 ? 3 : 2] as number;
        p.line(
          Math.cos(a) * (reach - 2),
          Math.sin(a) * (reach - 2),
          Math.cos(a) * reach,
          Math.sin(a) * reach,
          c,
        );
      }
      p.glow(0, 0, 6, C[3] as number, 0.35 * (1 - u));
    },
  };
}

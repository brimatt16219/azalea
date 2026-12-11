import { colors, type Core, type EffectImpl, type EffectMeta } from "../../src/pixelfx";

/** A machine finishing a job: a round puff from its top and a wink of light. */
export const meta: EffectMeta = {
  name: "Machine done",
  desc: "A small puff rising off a machine as it finishes, and a glint at its heart.",
  size: [28, 28],
  origin: [14, 20],
  duration: 0.6,
  loop: false,
  options: {
    palette: ["stone_1", "stone_2", "stone_3", "stone_4", "stone_5"],
  },
};

export function make(core: Core): EffectImpl {
  const { clamp, ease } = core;
  return {
    draw(p, t, o) {
      const C = colors(core, o, "palette", 5);
      const u = clamp(t / meta.duration);
      if (u >= 1) return;
      const rise = ease.outQuad(u) * 10;
      for (const [dx, r] of [
        [-4, 2.6],
        [0, 3.4],
        [4, 2.6],
      ] as const) {
        p.disc(
          dx * (1 + u * 0.6),
          -8 - rise,
          r * (1 - u * 0.7) + 0.4,
          C[u < 0.4 ? 4 : 3] as number,
          1,
        );
      }
      if (u < 0.3) core.sparkle(p, 0, -6, 3 * (1 - u / 0.3) + 1, C[4] as number, C[3], 0.5);
    },
  };
}

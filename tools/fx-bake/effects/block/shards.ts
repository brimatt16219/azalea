import { colors, type Core, type EffectImpl, type EffectMeta } from "../../src/pixelfx";

/** Glass, crystal or something magic broken: bright shards fly and wink, and a glint flashes. */
export const meta: EffectMeta = {
  name: "Break shards",
  desc: "Bright angular shards thrown out that wink as they turn, and a quick glint.",
  size: [36, 34],
  origin: [18, 24],
  duration: 0.6,
  loop: false,
  options: {
    palette: ["sky_1", "sky_2", "sky_3", "sky_4", "glow_3"],
    seed: 65,
  },
};

export function make(core: Core): EffectImpl {
  const { Rng, clamp, ease } = core;
  return {
    create(o) {
      const C = colors(core, o, "palette", 5);
      const R = new Rng(o.seed);
      const shards = Array.from({ length: 8 }, () => ({
        a: R.range(0, core.TAU),
        sp: R.range(10, 18),
        spin: R.range(10, 20),
      }));
      let t = 0;
      return {
        update(dt) {
          t += dt;
        },
        draw(p) {
          const k = clamp(t / meta.duration);
          for (const s of shards) {
            const d = ease.outQuad(k) * s.sp;
            const x = Math.cos(s.a) * d;
            const y = -8 + Math.sin(s.a) * d * 0.7 + k * k * 10;
            const lit = Math.sin(t * s.spin) > 0;
            const c = C[lit ? 4 : 2] as number;
            if (k < 0.9) {
              p.px(x, y, c);
              p.px(x + (lit ? 1 : 0), y + (lit ? 0 : 1), C[3] as number);
            }
          }
          if (t < 0.12) core.sparkle(p, 0, -8, 3, C[3] as number, C[2], 0.4);
        },
      };
    },
  };
}

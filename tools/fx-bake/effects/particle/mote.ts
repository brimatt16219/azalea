import { colors, type Core, type EffectImpl, type EffectMeta } from "../../src/pixelfx";

/**
 * The small motes of v0.7 and v0.8 (v0.9 row 6c): a petal, an ash fleck, a sun
 * spark, a dew drop, a chime, a bubble, a curl of steam and a page. Each is a
 * few pixels in three tones of its ramp; the engine moves it.
 */
export const meta: EffectMeta = {
  name: "Mote",
  desc: "A tiny particle of a few pixels that turns, twinkles, pops or curls over four frames.",
  size: [7, 7],
  origin: [3, 3],
  duration: 0.4,
  loop: true,
  options: {
    kind: "petal",
    palette: ["petal_3", "petal_4", "petal_5"],
  },
};

type Px = (x: number, y: number, c: number) => void;
type Mote = (px: Px, f: number, C: number[]) => void;

const MOTES: Record<string, Mote> = {
  // A petal that turns as it drifts: broad, edge-on, broad the other way, edge-on.
  petal(px, f, [d, m, l]) {
    if (f % 2 === 0) {
      const s = f === 0 ? 1 : -1;
      px(0, 0, m as number);
      px(s, 0, l as number);
      px(-s, 0, d as number);
      px(0, -1, l as number);
      px(0, 1, d as number);
    } else {
      px(-1, 0, d as number);
      px(0, 0, m as number);
      px(1, 0, l as number);
    }
  },
  // An ash fleck that tumbles: two pixels that swap places.
  fleck(px, f, [d, m]) {
    px(0, 0, m as number);
    px(f % 2 === 0 ? 1 : 0, f < 2 ? -1 : 1, d as number);
  },
  // A sun spark that twinkles to a cross and back.
  sun(px, f, [d, m, l]) {
    px(0, 0, l as number);
    if (f === 1 || f === 2) {
      px(-1, 0, m as number);
      px(1, 0, m as number);
      px(0, -1, m as number);
      px(0, 1, m as number);
    }
    if (f === 2) {
      px(-2, 0, d as number);
      px(2, 0, d as number);
      px(0, -2, d as number);
      px(0, 2, d as number);
    }
  },
  // A dew drop that stretches as it falls.
  drop(px, f, [d, m, l]) {
    px(0, 0, m as number);
    px(0, 1, d as number);
    px(0, -1, l as number);
    if (f >= 2) px(0, -2, l as number);
    if (f === 3) px(0, 2, d as number);
  },
  // A ringing chime: a little bell with rings that open out.
  chime(px, f, [d, m, l]) {
    px(0, -1, l as number);
    px(-1, 0, m as number);
    px(0, 0, l as number);
    px(1, 0, m as number);
    px(0, 1, d as number);
    if (f % 2 === 1) {
      px(-2, -1, d as number);
      px(2, -1, d as number);
    }
    if (f >= 2) {
      px(-3, 0, d as number);
      px(3, 0, d as number);
    }
  },
  // A bubble that swells and pops.
  bubble(px, f, [d, m, l]) {
    if (f < 2) {
      const r = f + 1;
      for (let a = 0; a < 8; a++) {
        const x = Math.round(Math.cos((a * Math.PI) / 4) * r);
        const y = Math.round(Math.sin((a * Math.PI) / 4) * r);
        px(x, y, m as number);
      }
      px(-Math.ceil(r / 2), -Math.ceil(r / 2), l as number);
    } else if (f === 2) {
      px(-2, -2, l as number);
      px(2, -2, l as number);
      px(-2, 2, d as number);
      px(2, 2, d as number);
    } else {
      px(-3, 0, d as number);
      px(3, 0, d as number);
    }
  },
  // A soft curl of steam that sways side to side as it rises.
  steam(px, f, [d, m, l]) {
    const sway = [0, 1, 0, -1][f] as number;
    px(sway, 1, d as number);
    px(sway, 0, m as number);
    px(-sway, -1, m as number);
    px(-sway, -2, l as number);
  },
  // A page that flutters open and shut.
  page(px, f, [d, m, l]) {
    if (f % 2 === 0) {
      px(-1, 0, l as number);
      px(0, 0, l as number);
      px(1, 0, m as number);
      px(-1, 1, m as number);
      px(0, 1, d as number);
      px(1, 1, d as number);
    } else {
      px(0, -1, l as number);
      px(0, 0, m as number);
      px(0, 1, d as number);
      px(-1, f === 1 ? -1 : 1, l as number);
      px(1, f === 1 ? 1 : -1, d as number);
    }
  },
};

export function make(core: Core): EffectImpl {
  return {
    draw(p, t, o) {
      const C = colors(core, o, "palette", 3) as number[];
      const f = Math.min(3, Math.floor((t / meta.duration) * 4));
      const mote = MOTES[String(o["kind"] ?? "petal")] ?? (MOTES["petal"] as Mote);
      mote((x, y, c) => p.px(x, y, c), f, C);
    },
  };
}

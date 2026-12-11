/**
 * The part of pixelfx's core (github.com/patch-gg/pixelfx, MIT, src/core)
 * that our own effect files use, typed. The core itself is loaded from the
 * pinned checkout when the bake runs and handed to each effect's `make`, so
 * nothing of pixelfx is imported here or ever ships (D-317).
 */

/** A color as pixelfx keeps it: ABGR packed into a number. */
export type Color = number;

/** Everything a color can be given as: a packed color or a "#rrggbb" string. */
export type ColorIn = Color | string;

export interface Painter {
  dot(x: number, y: number, c: Color, a?: number): void;
  px(x: number, y: number, c: Color): void;
  line(x0: number, y0: number, x1: number, y1: number, c: Color, a?: number): void;
  beam(x0: number, y0: number, x1: number, y1: number, width: number, c: Color, a?: number): void;
  circle(cx: number, cy: number, r: number, c: Color, a?: number): void;
  disc(cx: number, cy: number, r: number, c: Color, a?: number): void;
  ellipse(cx: number, cy: number, rx: number, ry: number, c: Color, a?: number): void;
  ring(cx: number, cy: number, r: number, w: number, c: Color, a?: number): void;
  arc(
    cx: number,
    cy: number,
    r: number,
    w: number,
    a0: number,
    a1: number,
    c: Color,
    a?: number,
  ): void;
  rect(x: number, y: number, w: number, h: number, c: Color, a?: number): void;
  poly(pts: readonly (readonly [number, number])[], c: Color, a?: number): void;
  glow(x: number, y: number, r: number, c: Color, k?: number): void;
  glowLine(x0: number, y0: number, x1: number, y1: number, r: number, c: Color, k?: number): void;
  glowRing(x: number, y: number, R: number, r: number, c: Color, k?: number): void;
  /** Calls fn for every pixel of a box; set out.c (and out.a) to draw it. */
  shade(
    x0: number,
    y0: number,
    x1: number,
    y1: number,
    fn: (x: number, y: number, out: { c: Color; a: number }) => void,
  ): void;
}

export interface Rng {
  next(): number;
  range(a: number, b: number): number;
  int(a: number, b: number): number;
  chance(p: number): boolean;
  sign(): number;
  pick<T>(list: readonly T[]): T;
}

export interface ParticleSystem {
  spawn(
    kind: number,
    x: number,
    y: number,
    vx: number,
    vy: number,
    life: number,
    col?: ColorIn | 0,
    size?: number,
    delay?: number,
    flag?: number,
  ): void;
  update(dt: number): void;
  draw(p: Painter, layer?: "back" | "front"): void;
  readonly count: number;
}

export interface LightSystem {
  add(x: number, y: number, r: number, color: ColorIn, k: number, life: number): void;
  update(dt: number): void;
  draw(p: Painter): void;
}

export interface Ease {
  linear(t: number): number;
  inQuad(t: number): number;
  outQuad(t: number): number;
  inOutQuad(t: number): number;
  outCubic(t: number): number;
  outExpo(t: number): number;
  outBack(t: number): number;
  outElastic(t: number): number;
}

/** pixelfx's core, as an effect's `make` receives it. */
export interface Core {
  TAU: number;
  GRAVITY: number;
  /** Particle kinds. */
  P: {
    SPARK: number;
    MOTE: number;
    STREAK: number;
    FLAKE: number;
    VAPOUR: number;
    DUST: number;
    STAR: number;
    EMBER: number;
    SMOKE: number;
    FIRE: number;
    GRIT: number;
  };
  PF: { SMOKES: number; BIG: number; BACK: number };
  Particles: new (opts: {
    rng?: Rng;
    seed?: number;
    ground?: (x: number) => number;
    sparks?: readonly ColorIn[];
    haze?: ColorIn;
  }) => ParticleSystem;
  Lights: new () => LightSystem;
  Rng: new (seed?: number) => Rng;
  clamp(x: number, a?: number, b?: number): number;
  lerp(a: number, b: number, t: number): number;
  seg(t: number, t0: number, t1: number): number;
  smooth(e0: number, e1: number, x: number): number;
  bump(t: number, t0: number, t1: number): number;
  rand(...ns: number[]): number;
  ease: Ease;
  hex(h: string): Color;
  mix(a: Color, b: Color, t: number): Color;
  scale(c: Color, k: number): Color;
  /** A ramp of any length resampled to n colors, dark to bright. */
  fit(ramp: readonly ColorIn[], n: number): Color[];
  sparkle(p: Painter, x: number, y: number, arm: number, c: Color, tip?: Color, k?: number): void;
  flare(p: Painter, x: number, y: number, L: number, k: number, ramp: readonly ColorIn[]): void;
  band(
    p: Painter,
    cx: number,
    cy: number,
    r: number,
    sy: number,
    th: number,
    k: number,
    ramp: readonly ColorIn[],
    keep?: (angle: number) => boolean,
    hot?: boolean,
  ): void;
  crystal(
    p: Painter,
    x: number,
    base: number,
    h: number,
    w: number,
    lean: number,
    ramp: readonly ColorIn[],
    opts?: { a?: number; white?: boolean; glint?: number },
  ): void;
}

/** What an effect is, as pixelfx's own `meta` (docs/AUTHORING.md). */
export interface EffectMeta {
  name: string;
  desc: string;
  /** The canvas, in pixels, drawn for a 16 x 24 character on 16 pixel tiles. */
  size: readonly [number, number];
  /** Where (0, 0) of the effect sits on the canvas: the feet, the point of impact. */
  origin: readonly [number, number];
  duration: number;
  loop: boolean;
  fps?: number;
  /** Defaults handed to the effect, merged with a bake's own. Colors are names from the locked palette. */
  options: Record<string, unknown>;
}

/** Options as the effect receives them, colors already turned to "#rrggbb". */
export type Options = Record<string, unknown> & { seed: number };

/** A simulated effect (one-shots): state that steps. */
export interface Simulated {
  update(dt: number): void;
  draw(p: Painter): void;
  drawBack?(p: Painter): void;
}

/** What an effect file's `make` returns: one or both of pixelfx's two kinds. */
export interface EffectImpl {
  create?(o: Options): Simulated;
  draw?(p: Painter, t: number, o: Options): void;
}

/** An effect file: `export const meta` and `export function make(core)`. */
export interface EffectModule {
  meta: EffectMeta;
  make(core: Core): EffectImpl;
}

/** Reads a color option the bake turned into hex. */
export function colors(core: Core, o: Options, key: string, n: number): Color[] {
  const list = o[key];
  if (!Array.isArray(list) || list.length === 0) throw new Error(`option "${key}" is not a ramp`);
  return core.fit(list as string[], n);
}

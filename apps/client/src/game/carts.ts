import { balance } from "@azalea/content";
import type { PublicTileEntity } from "@azalea/protocol";
import {
  advanceTrain,
  cartSpot,
  cellKey,
  componentOf,
  exitOf,
  inBounds,
  nextCell,
  trainFrom,
  trainRules,
  type Cart,
  type TrackView,
  type ZoneBounds,
} from "@azalea/sim";
import type Phaser from "phaser";
import type { SyncedCart } from "../net/GameConnection";
import { lookups } from "../net/WorldMirror";
import { createTrack, type Track } from "./interpolation";
import { entityDepth, worldToPixel } from "./strips";

/**
 * Carts on screen (docs/26-milestone-v0.5-spec.md, 5.4 and 11.1, D-160).
 * Every cart is drawn a little in the past between patches, as other players
 * are. The driver's own train is run ahead with the host's pure step on the
 * mirror's track, so the lever answers at once (acceptance 228).
 */

/** Our own train is set back to the host's word when it is this far off, in tiles. */
const RESYNC_TILES = 1.5;
/** How far ahead the HUD looks for the next junction, in cells. */
const SWITCH_LOOKAHEAD = 24;

/** The track the mirror knows of, as the sim's step reads it. */
export function mirrorTrack(
  tileEntities: ReadonlyMap<string, PublicTileEntity>,
  bounds: ZoneBounds | null,
): TrackView {
  return {
    track(x, y, z) {
      const entity = tileEntities.get(cellKey(x, y, z));
      const def = componentOf(entity ? lookups.tileEntityDef(entity.def) : undefined, "track");
      if (!entity || !def) return undefined;
      return {
        shape: def.shape,
        facing: entity.state.facing ?? "s",
        branch: entity.state.branch === true,
      };
    },
    inBounds: (x, y, z) => bounds !== null && inBounds(bounds, x, y, z),
  };
}

/** A synced cart in the sim's shape, for the step and for `cartSpot`. */
export function cartOf(synced: SyncedCart): Cart {
  return {
    id: synced.id,
    item: synced.item,
    x: synced.cx,
    y: synced.cy,
    z: synced.cz,
    from: synced.from,
    t: synced.t,
    speed: synced.speed,
    wind: synced.wind,
    behind: synced.behind,
    slots: [],
    riders: synced.riders,
    throttle: synced.throttle,
  };
}

/** The kind of cart an item sets down, and its two looks. */
export function cartLook(item: string) {
  const use = lookups.item(item)?.use;
  return use?.kind === "cart" ? use : undefined;
}

/** The way a cart is heading right now: along the side it came in by, then the side it leaves by. */
export function cartHeading(view: TrackView, cart: Cart): "ew" | "ns" {
  const exit = exitOf(view.track(cart.x, cart.y, cart.z), cart.from) ?? cart.from;
  const way = cart.t < 0.5 ? cart.from : exit;
  return way === "e" || way === "w" ? "ew" : "ns";
}

/**
 * The next junction ahead of a cart, and the way its switch sends carts that
 * come in from behind it, or null with none in reach (the cart HUD, 11.1).
 */
export function nextSwitch(view: TrackView, cart: Cart): "straight" | "branch" | null {
  let cell = { x: cart.x, y: cart.y, z: cart.z };
  let from = cart.from;
  for (let i = 0; i < SWITCH_LOOKAHEAD; i++) {
    const track = view.track(cell.x, cell.y, cell.z);
    if (i > 0 && track?.shape === "junction") {
      // Only a cart coming in at its straight end is switched.
      const back = { n: "s", s: "n", e: "w", w: "e" } as const;
      if (from !== back[track.facing]) return null;
      return track.branch ? "branch" : "straight";
    }
    const exit = exitOf(track, from);
    if (exit === null) return null;
    const next = nextCell(view, cell, track, exit);
    if (!next) return null;
    cell = next.cell;
    from = next.from;
  }
  return null;
}

/**
 * The driver's train run ahead of the host: each input step moves it one
 * tick with our own lever, and a patch that disagrees by more than a tile
 * and a half puts it back where the host has it.
 */
export class TrainPrediction {
  private carts: Cart[] = [];

  constructor(private readonly head: number) {}

  get train(): readonly Cart[] {
    return this.carts;
  }

  /** A patch: start from the host's train if we have none yet or have drifted from it. */
  reconcile(view: TrackView, synced: readonly SyncedCart[]): void {
    const all = synced.map(cartOf);
    const head = all.find((cart) => cart.id === this.head);
    if (!head) {
      this.carts = [];
      return;
    }
    const ours = this.carts[0];
    const host = trainFrom(all, head);
    if (!ours || host.length !== this.carts.length) {
      this.carts = host;
      return;
    }
    const a = cartSpot(view, ours);
    const b = cartSpot(view, head);
    if (Math.hypot(a.x - b.x, a.y - b.y) > RESYNC_TILES) this.carts = host;
  }

  /**
   * One tick with the lever where we hold it. `accelMul` is our own
   * `cartAccel` (the Engineer's carts perk, v0.7, 5.1), as the host counts it.
   */
  step(view: TrackView, throttle: number, others: readonly SyncedCart[], accelMul = 1): void {
    const head = this.carts[0];
    if (!head) return;
    const train = this.carts.map((cart, i) => (i === 0 ? { ...cart, throttle } : cart));
    const mine = new Set(train.map((cart) => cart.id));
    const rest = others.filter((cart) => !mine.has(cart.id)).map(cartOf);
    const engine = cartLook(head.item)?.cart === "engine";
    const kind = cartLook(head.item)?.cart;
    const rules = trainRules(balance, kind, accelMul);
    this.carts = [...advanceTrain(view, train, rest, rules, engine).carts];
  }
}

interface CartView {
  image: Phaser.GameObjects.Image;
  track: Track;
  latest: SyncedCart;
}

export class CartLayer {
  private views = new Map<number, CartView>();
  /** Where our predicted train puts its carts, by id, while we drive. */
  private ahead = new Map<number, { x: number; y: number; h: number; heading: "ew" | "ns" }>();

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly atlas: string,
  ) {}

  sync(carts: readonly SyncedCart[], nowMs: number): void {
    const seen = new Set<number>();
    for (const cart of carts) {
      seen.add(cart.id);
      let view = this.views.get(cart.id);
      if (!view) {
        const image = this.scene.add.image(0, 0, this.atlas).setOrigin(0.5, 1);
        view = { image, track: createTrack(balance.net.interpolationMs), latest: cart };
        this.views.set(cart.id, view);
      }
      view.latest = cart;
      view.track.push(nowMs, cart.x, cart.y, cart.h);
    }
    for (const [id, view] of this.views) {
      if (seen.has(id)) continue;
      view.image.destroy();
      this.views.delete(id);
    }
  }

  /** Our own train, run ahead: drawn where the prediction has it. Empty when we do not drive. */
  predict(view: TrackView, train: readonly Cart[]): void {
    this.ahead.clear();
    for (const cart of train) {
      this.ahead.set(cart.id, { ...cartSpot(view, cart), heading: cartHeading(view, cart) });
    }
  }

  /** Where a cart is drawn this frame. */
  spotOf(id: number, nowMs: number): { x: number; y: number; h: number } | null {
    const ahead = this.ahead.get(id);
    if (ahead) return ahead;
    const view = this.views.get(id);
    return view ? view.track.at(nowMs) : null;
  }

  draw(view: TrackView, nowMs: number): void {
    const frames = this.scene.textures.get(this.atlas);
    for (const [id, cart] of this.views) {
      const at = this.spotOf(id, nowMs);
      const look = cartLook(cart.latest.item);
      if (!at || !look) {
        cart.image.setVisible(false);
        continue;
      }
      const heading = this.ahead.get(id)?.heading ?? cartHeading(view, cartOf(cart.latest));
      const frame = look.sprites[heading];
      if (!frames.has(frame)) {
        cart.image.setVisible(false);
        continue;
      }
      if (cart.image.frame.name !== frame) cart.image.setFrame(frame);
      const { px, py } = worldToPixel(at.x, at.y, at.h);
      // A cart sits under its riders, who stand in it.
      cart.image
        .setVisible(true)
        .setPosition(Math.round(px), Math.round(py + 2))
        .setDepth(entityDepth(at.y, at.h) - 0.01);
    }
  }

  /** The cart nearest the middle of a cell, within a tile of it and a layer of our feet. */
  cartAt(x: number, y: number, feet: number, nowMs: number): SyncedCart | null {
    let best: { cart: SyncedCart; far: number } | null = null;
    for (const [id, view] of this.views) {
      const at = this.spotOf(id, nowMs);
      if (!at || Math.abs(Math.floor(at.h / 2) - feet) > 1) continue;
      const far = Math.hypot(at.x - (x + 0.5), at.y - (y + 0.5));
      if (far <= 1 && (!best || far < best.far)) best = { cart: view.latest, far };
    }
    return best?.cart ?? null;
  }

  destroy(): void {
    for (const view of this.views.values()) view.image.destroy();
    this.views.clear();
    this.ahead.clear();
  }
}

/** The kind of cart an item sets down, if it is one. */
export function cartKindOf(item: string): string | undefined {
  const use = lookups.item(item)?.use;
  return use?.kind === "cart" ? use.cart : undefined;
}

/**
 * Which of two touching carts would lead once they are hooked up: an engine
 * always leads, and a cart already in a train is joined at its tail.
 */
export function leadOf(
  carts: readonly SyncedCart[],
  cart: SyncedCart,
  other: SyncedCart,
): { cart: number; other: number } {
  const pulled = (one: SyncedCart) =>
    one.behind !== null || carts.some((each) => each.behind === one.id);
  const otherLeads =
    cartKindOf(other.item) === "engine" ||
    (cartKindOf(cart.item) !== "engine" && pulled(other) && !pulled(cart));
  return otherLeads ? { cart: other.id, other: cart.id } : { cart: cart.id, other: other.id };
}

/** The product of every `mul` effect on a stat (a perk, D-246). */
export function statMul(
  effects: readonly { stat: string; op: string; value: number }[],
  stat: string,
): number {
  return effects.reduce(
    (product, one) => (one.stat === stat && one.op === "mul" ? product * one.value : product),
    1,
  );
}

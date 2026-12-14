import { BUGS, balance, familiarDef, golemBody } from "@azalea/content";
import type { Golems } from "@azalea/protocol";
import type Phaser from "phaser";
import type { SyncedAnimal, SyncedBug, SyncedPlayer } from "../net/GameConnection";
import { lookups } from "../net/WorldMirror";
import { createTrack, type Track } from "./interpolation";
import { entityDepth, worldToPixel } from "./strips";

/**
 * Barn animals and pets on screen (docs/25-milestone-v0.4-spec.md, 5.9 and
 * 11.1, D-137). Both are one frame each and the engine moves them, as the
 * creatures of a fight are (D-117): a hop while walking, a sleeping look at
 * night, and over an animal the product waiting on it.
 */

/** One animal or pet as the scene draws it. */
export interface Critter {
  id: string;
  sprite: string;
  /** The look while asleep, when it has one and sleeps. */
  sleep: string | null;
  x: number;
  y: number;
  h: number;
  /** An item sprite floating over it: a product waiting to be picked up. */
  mark: string | null;
  /** A young animal is drawn smaller (v0.8, 5.4). */
  scale?: number;
}

const SHADOW = "ui.shadow.s";
/** A bug is drawn at this size of its item sprite. */
const BUG_SCALE = 0.6;
/** A hop while it moves: how high and how long. */
const HOP_PX = 2;
const HOP_MS = 280;
/** How far it moves between frames to count as walking, in tiles. */
const WALKING = 0.002;
/** The product mark bobs gently over the animal. */
const MARK_BOB_MS = 900;
/** A young animal is drawn at this size until it grows up. */
const YOUNG_SCALE = 0.75;
/** A familiar is drawn small, at its character's shoulder and a little up. */
const FAMILIAR_SCALE = 0.75;
const FAMILIAR_SIDE = 0.6;
const FAMILIAR_LIFT = 2;
/** Milliseconds a tick lasts, to walk a golem over the ticks the host said. */
const TICK_MS = 50;

/**
 * Where each golem of a zone stands now (v0.9, 5.5): the host says where one
 * walks to and in how many ticks, and it walks there at an even pace from
 * where it was drawn when that was told.
 */
export class GolemWalks {
  private readonly from = new Map<string, { x: number; y: number; h: number }>();
  private readonly drawn = new Map<string, { x: number; y: number; h: number }>();
  private toldAt = -1;

  critters(list: Golems["list"], zoneId: string, toldAt: number, now: number): Critter[] {
    if (toldAt !== this.toldAt) {
      this.toldAt = toldAt;
      this.from.clear();
      for (const [id, at] of this.drawn) this.from.set(id, at);
    }
    const out: Critter[] = [];
    const seen = new Set<string>();
    for (const golem of list) {
      if (golem.zoneId !== zoneId) continue;
      const body = golemBody(golem.body);
      if (!body) continue;
      seen.add(golem.id);
      const to = { x: golem.x, y: golem.y, h: golem.h };
      const from = this.from.get(golem.id) ?? to;
      const span = (golem.arrive ?? 0) * TICK_MS;
      const t = span > 0 ? Math.min(1, Math.max(0, (now - toldAt) / span)) : 1;
      const at = {
        x: from.x + (to.x - from.x) * t,
        y: from.y + (to.y - from.y) * t,
        h: t < 1 ? from.h : to.h,
      };
      this.drawn.set(golem.id, at);
      out.push({
        id: `golem:${golem.id}`,
        sprite: `item.golem_body@${body.look}`,
        // A golem at rest with a reason, or worn out, sleeps where it stands.
        sleep: null,
        x: at.x,
        y: at.y,
        h: at.h,
        // What it carries floats over it, so a crew's harvest can be seen going home.
        mark: golem.carry.find((stack) => stack)?.item
          ? (lookups.item(golem.carry.find((stack) => stack)?.item ?? "")?.sprite ?? null)
          : null,
      });
    }
    for (const id of [...this.drawn.keys()]) if (!seen.has(id)) this.drawn.delete(id);
    return out;
  }
}

/** The critters a patch shows: the zone's barn animals and every player's pet that is out. */
export function crittersOf(
  animals: readonly SyncedAnimal[],
  players: readonly SyncedPlayer[],
  bugs: readonly SyncedBug[] = [],
): Critter[] {
  const out: Critter[] = [];
  // Bugs out near players (v0.8, 5.11), drawn small and moved by the engine like animals.
  for (const bug of bugs) {
    const def = BUGS.find((one) => one.id === bug.def);
    if (!def) continue;
    out.push({
      id: `bug:${bug.id}`,
      sprite: def.sprite,
      sleep: null,
      scale: BUG_SCALE,
      x: bug.x,
      y: bug.y,
      h: bug.h,
      mark: null,
    });
  }
  for (const animal of animals) {
    const def = lookups.animal(animal.def);
    if (!def) continue;
    const product = animal.ready ? lookups.item(def.product)?.sprite : undefined;
    // Its coat (v0.8, 5.4), the plain look when the index is past the list.
    const coat = def.coats?.[animal.coat ?? 0] ?? { sprite: def.sprite, sleep: def.sleep };
    out.push({
      id: `animal:${animal.id}`,
      sprite: coat.sprite,
      sleep: animal.asleep ? (coat.sleep ?? null) : null,
      ...(animal.young ? { scale: YOUNG_SCALE } : {}),
      x: animal.x,
      y: animal.y,
      h: animal.h,
      mark: product ?? null,
    });
  }
  // A familiar floats at its character's shoulder (v0.9, 5.5).
  for (const player of players) {
    const familiar = player.familiar ? familiarDef(player.familiar) : undefined;
    if (!familiar || player.down) continue;
    out.push({
      id: `familiar:${player.profileId}`,
      sprite: familiar.sprite,
      sleep: null,
      scale: FAMILIAR_SCALE,
      x: player.x - FAMILIAR_SIDE,
      y: player.y - FAMILIAR_SIDE / 2,
      h: player.h + FAMILIAR_LIFT,
      mark: null,
    });
  }
  for (const player of players) {
    const def = player.pet ? lookups.pet(player.pet) : undefined;
    if (!def || player.petX === undefined || player.petY === undefined) continue;
    out.push({
      id: `pet:${player.profileId}`,
      sprite: def.sprite,
      sleep: null,
      x: player.petX,
      y: player.petY,
      h: player.petH ?? player.h,
      mark: null,
    });
  }
  return out;
}

/** Whether an item is what an animal eats (one of its feed, by item or by tag). */
export function animalFeeds(
  def: { feed: readonly ({ item: string } | { tag: string })[] },
  item: string,
): boolean {
  return def.feed.some((ref) =>
    "item" in ref ? ref.item === item : lookups.item(item)?.tags.includes(ref.tag) === true,
  );
}

/** The pets that light the way (the firefly), where they are, and how far their light goes. */
export function petLights(
  players: readonly SyncedPlayer[],
): { x: number; y: number; h: number; value: number }[] {
  return players.flatMap((player) => {
    const def = player.pet ? lookups.pet(player.pet) : undefined;
    if (def?.perk !== "light" || player.petX === undefined || player.petY === undefined) return [];
    const value = def.light ?? balance.animals.fireflyLight;
    return [{ x: player.petX, y: player.petY, h: player.petH ?? player.h, value }];
  });
}

/** How high a critter is lifted this frame: a hop while it walks, nothing at rest or asleep. */
export function critterLift(
  walking: boolean,
  asleep: boolean,
  timeMs: number,
  seed: number,
): number {
  if (!walking || asleep) return 0;
  const phase = ((timeMs + seed * 97) % HOP_MS) / HOP_MS;
  return Math.round(HOP_PX * Math.sin(Math.PI * phase));
}

interface CritterView {
  image: Phaser.GameObjects.Image;
  shadow: Phaser.GameObjects.Image | null;
  mark: Phaser.GameObjects.Image;
  track: Track;
  latest: Critter;
  seed: number;
  last: { x: number; y: number } | null;
}

export class CritterLayer {
  private views = new Map<string, CritterView>();

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly atlas: string,
  ) {}

  /** The critters of the latest patch: new ones appear, gone ones are taken away. */
  sync(critters: readonly Critter[], nowMs: number): void {
    const seen = new Set<string>();
    for (const critter of critters) {
      seen.add(critter.id);
      let view = this.views.get(critter.id);
      if (!view) {
        view = this.make(critter);
        this.views.set(critter.id, view);
      }
      view.latest = critter;
      view.track.push(nowMs, critter.x, critter.y, critter.h);
    }
    for (const [id, view] of this.views) {
      if (seen.has(id)) continue;
      this.forget(view);
      this.views.delete(id);
    }
  }

  private has(frame: string): boolean {
    return this.scene.textures.get(this.atlas).has(frame);
  }

  private make(critter: Critter): CritterView {
    const image = this.scene.add.image(0, 0, this.atlas).setOrigin(0.5, 1);
    const shadow = this.has(SHADOW)
      ? this.scene.add.image(0, 0, this.atlas, SHADOW).setOrigin(0.5, 0.5).setAlpha(0.35)
      : null;
    const mark = this.scene.add.image(0, 0, this.atlas).setOrigin(0.5, 1).setVisible(false);
    const seed = [...critter.id].reduce((sum, char) => sum + char.charCodeAt(0), 0);
    return {
      image,
      shadow,
      mark,
      track: createTrack(balance.net.interpolationMs),
      latest: critter,
      seed,
      last: null,
    };
  }

  private forget(view: CritterView): void {
    view.image.destroy();
    view.shadow?.destroy();
    view.mark.destroy();
  }

  draw(nowMs: number, timeMs: number): void {
    for (const view of this.views.values()) {
      const at = view.track.at(nowMs);
      const walking =
        view.last !== null && Math.hypot(at.x - view.last.x, at.y - view.last.y) > WALKING;
      view.last = { x: at.x, y: at.y };
      const { sprite, sleep, mark } = view.latest;
      const frame = sleep && this.has(sleep) ? sleep : sprite;
      if (view.image.frame.name !== frame && this.has(frame)) view.image.setFrame(frame);
      view.image.setVisible(this.has(frame));
      const scale = view.latest.scale ?? 1;
      if (view.image.scaleX !== scale) view.image.setScale(scale);
      const { px, py } = worldToPixel(at.x, at.y, at.h);
      const depth = entityDepth(at.y, at.h);
      const lift = critterLift(walking, sleep !== null, timeMs, view.seed);
      view.image.setPosition(Math.round(px), Math.round(py - lift)).setDepth(depth);
      view.shadow?.setPosition(Math.round(px), Math.round(py)).setDepth(depth - 0.5);
      const showMark = mark !== null && this.has(mark);
      view.mark.setVisible(showMark);
      if (showMark) {
        if (view.mark.frame.name !== mark) view.mark.setFrame(mark);
        const bob = Math.sin((2 * Math.PI * timeMs) / MARK_BOB_MS) > 0 ? 1 : 0;
        view.mark
          .setPosition(Math.round(px), Math.round(py - view.image.displayHeight - 1 - bob))
          .setDepth(depth + 0.001);
      }
    }
  }

  /**
   * The barn animal nearest the middle of a cell, within a tile of it and a
   * layer of our feet: what the aim pets or feeds. Its cell is where the host
   * looks for it (5.9).
   */
  animalAt(
    x: number,
    y: number,
    feet: number,
    nowMs: number,
  ): { critter: Critter; x: number; y: number; h: number } | null {
    let best: { critter: Critter; x: number; y: number; h: number; far: number } | null = null;
    for (const view of this.views.values()) {
      if (!view.latest.id.startsWith("animal:")) continue;
      const at = view.track.at(nowMs);
      if (Math.abs(Math.floor(at.h / 2) - feet) > 1) continue;
      const far = Math.hypot(at.x - (x + 0.5), at.y - (y + 0.5));
      if (far <= 1 && (!best || far < best.far)) best = { critter: view.latest, ...at, far };
    }
    if (!best) return null;
    const { critter, x: ax, y: ay, h } = best;
    return { critter, x: ax, y: ay, h };
  }

  /** The bug nearest a cell, within a tile and a half of its middle (v0.8, 5.11). */
  bugAt(
    x: number,
    y: number,
    nowMs: number,
  ): { id: string; x: number; y: number; h: number } | null {
    let best: { id: string; x: number; y: number; h: number; far: number } | null = null;
    for (const view of this.views.values()) {
      if (!view.latest.id.startsWith("bug:")) continue;
      const at = view.track.at(nowMs);
      const far = Math.hypot(at.x - (x + 0.5), at.y - (y + 0.5));
      if (far <= 1.5 && (!best || far < best.far))
        best = { id: view.latest.id.slice(4), ...at, far };
    }
    if (!best) return null;
    const { id, x: bx, y: by, h } = best;
    return { id, x: bx, y: by, h };
  }

  destroy(): void {
    for (const view of this.views.values()) this.forget(view);
    this.views.clear();
  }
}

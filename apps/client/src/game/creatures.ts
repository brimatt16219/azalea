import { hexColor, numColor } from "@azalea/art";
import { balance } from "@azalea/content";
import { SIM_TICK_RATE } from "@azalea/sim";
import type Phaser from "phaser";
import { CREATURE_ACTIONS } from "@azalea/protocol";
import type { SyncedCreature } from "../net/GameConnection";
import { lookups, type FightMessage } from "../net/WorldMirror";
import {
  barFill,
  creaturePose,
  hitColor,
  hitText,
  lungeReach,
  numberRise,
  telegraphShare,
} from "./fightLooks";
import { createTrack, type Track } from "./interpolation";
import { parseStrands, strandSpot } from "./reachLooks";
import { TILE, entityDepth, worldToPixel } from "./strips";
import { StatusLoops } from "./statusLoops";
import { windupSprite } from "./creatureFx";
import { effectMode, stillFrame } from "./effectPlayer";
import { loopFrame, spriteOrigin } from "./looks";
import { effectsLevel } from "../settings";
import { aspectSprite } from "../ui/research";

/**
 * The fight as the scene draws it (docs/25-milestone-v0.4-spec.md, 11.1,
 * D-116): creatures with their health bars, the rings of their wind-ups,
 * the numbers of each hit and the calm Keepers who stay. Everything here is
 * drawn from what the host sent; nothing decides anything.
 */

const TICK_MS = 1000 / SIM_TICK_RATE;
/** Over everything in the world, under the marks of the aim. */
const OVERLAY = 1e6 - 3;
const BAR_W = 12;
const SHADOW = "ui.shadow.m";
/** The bubble round a shielded boss: the shield weapon's own ring. */
const GUARD = "fx.shield_ring";
const NUMBER_FONT = '"Pixelify Sans Variable", monospace';

interface CreatureView {
  image: Phaser.GameObjects.Image;
  shadow: Phaser.GameObjects.Image | null;
  bar: Phaser.GameObjects.Graphics;
  track: Track;
  latest: SyncedCreature;
  seed: number;
  /** When it was last hit, for a short blink. */
  hitAtMs: number;
  /** A lunge toward where its attack lands: when, and the way in pixels per unit. */
  lunge: { atMs: number; dx: number; dy: number } | null;
  /** Its strands, each its aspect's phial turning round it (the Unraveled, a thread wisp, D-268). */
  strands: Phaser.GameObjects.Image[];
  /** Its wind-up's loop while it winds up (row 2): turned toward where it lands. */
  windup?: {
    image: Phaser.GameObjects.Image;
    sprite: string;
    fromMs: number;
    untilMs: number;
    aim: number;
  } | null;
}

/** A moment of a boss of the Reach the scene marks: one out of its hiding place, one unravelled. */
export type CreatureMoment =
  | "out"
  | "unravel"
  /** Came into the room, went from it without being soothed, and a boss's next phase (row 2). */
  | "spawn"
  | "leave"
  | "phase";

interface Ring {
  graphics: Phaser.GameObjects.Graphics;
  creature: string;
  px: number;
  py: number;
  radiusPx: number;
  fromMs: number;
  landsAtMs: number;
  landed: boolean;
}

interface FloatingNumber {
  text: Phaser.GameObjects.Text;
  px: number;
  py: number;
  bornMs: number;
}

/** Where the top of the ground under a spot is, in world pixels: given by the scene, which has the blocks. */
export type GroundAt = (x: number, y: number) => { px: number; py: number };

export class CreatureLayer {
  private views = new Map<string, CreatureView>();
  private rings: Ring[] = [];
  private numbers: FloatingNumber[] = [];
  private calm = new Map<string, Phaser.GameObjects.Image>();
  /** Rings around everyone who is down, so a friend can find them (6.8). */
  private downRings: Phaser.GameObjects.Graphics | null = null;
  /** The creature whose shield is up (the Overseer while its pylons hold, D-224), and its bubble. */
  private guarded: string | null = null;
  private guard: Phaser.GameObjects.Image | null = null;
  /** True once the first patch has been seen. */
  private synced = false;
  /** Creatures soothed and not yet gone from the patch, so going is not shown twice. */
  private soothedIds = new Set<string>();
  /** Each status's loop on the creatures that hold it (D-337). */
  private statusLoops: StatusLoops;

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly atlas: string,
    private readonly groundAt: GroundAt,
    /** Told when a wind-up lands, for its shockwave. */
    private readonly onLand: (px: number, py: number, radiusPx: number) => void = () => {},
    /** Told when a hiding boss comes out, or the last of a creature's strands is undone. */
    private readonly onMoment: (
      moment: CreatureMoment,
      x: number,
      y: number,
      def: string,
    ) => void = () => {},
  ) {
    this.statusLoops = new StatusLoops(scene, atlas, () => !swayAllowed());
  }

  /** The creatures of the latest patch: new ones appear, gone ones are taken away. */
  sync(creatures: readonly SyncedCreature[], nowMs: number): void {
    const seen = new Set<string>();
    // Creatures already here when we came in are not arriving.
    const arriving = this.synced;
    this.synced = true;
    for (const creature of creatures) {
      seen.add(creature.id);
      let view = this.views.get(creature.id);
      if (!view) {
        const made = this.make(creature);
        if (!made) continue;
        view = made;
        this.views.set(creature.id, view);
        if (arriving) this.onMoment("spawn", creature.x, creature.y, creature.def);
      }
      this.moments(view.latest, creature);
      view.latest = creature;
      view.track.push(nowMs, creature.x, creature.y, creature.h);
    }
    for (const [id, view] of this.views) {
      if (seen.has(id)) continue;
      // Gone without being soothed: it went home (a zone that froze, a wave's end).
      if (!this.soothedIds.delete(id)) {
        this.onMoment("leave", view.latest.x, view.latest.y, view.latest.def);
      }
      this.forget(view);
      this.views.delete(id);
    }
  }

  /** What changed on a creature that the scene marks (the stand-ins for `fx.bookwyrm_rise` and `fx.unravel`). */
  private moments(before: SyncedCreature, after: SyncedCreature): void {
    if (before === after) return;
    const wasHidden = CREATURE_ACTIONS[before.action] === "hidden";
    const isHidden = CREATURE_ACTIONS[after.action] === "hidden";
    if (wasHidden && !isHidden && lookups.creature(after.def)?.hides) {
      this.onMoment("out", after.x, after.y, after.def);
    }
    const was = parseStrands(before.strands);
    const now = parseStrands(after.strands);
    const allUndone = (list: readonly { undone: boolean }[]) =>
      list.length > 1 && list.every((one) => one.undone);
    if (!allUndone(was) && allUndone(now)) this.onMoment("unravel", after.x, after.y, after.def);
    // A boss's next phase: its health has fallen past where a phase begins.
    const phases = lookups.creature(after.def)?.phases;
    if (phases && phaseOf(phases, after.health) > phaseOf(phases, before.health)) {
      this.onMoment("phase", after.x, after.y, after.def);
    }
  }

  private make(creature: SyncedCreature): CreatureView | null {
    const def = lookups.creature(creature.def);
    if (!def) return null;
    const textures = this.scene.textures.get(this.atlas);
    // A bramble's thorns stand in its wall, which is drawn already: only its bar shows.
    const sprite = def.brittle ? null : def.sprite;
    const image = this.scene.add.image(
      0,
      0,
      this.atlas,
      sprite && textures.has(sprite) ? sprite : undefined,
    );
    image.setOrigin(0.5, 1).setVisible(sprite !== null && textures.has(sprite));
    const shadow =
      sprite && textures.has(SHADOW)
        ? this.scene.add.image(0, 0, this.atlas, SHADOW).setOrigin(0.5, 0.5).setAlpha(0.35)
        : null;
    const bar = this.scene.add.graphics().setDepth(OVERLAY);
    const seed = [...creature.id].reduce((sum, char) => sum + char.charCodeAt(0), 0);
    return {
      image,
      shadow,
      bar,
      track: createTrack(balance.net.interpolationMs),
      latest: creature,
      seed,
      hitAtMs: -1e9,
      lunge: null,
      strands: [],
    };
  }

  /** A wind-up's loop on the creature until its attack lands, then gone. */
  private drawWindup(
    view: CreatureView,
    px: number,
    py: number,
    hidden: boolean,
    depth: number,
    nowMs: number,
  ): void {
    const windup = view.windup;
    if (!windup) return;
    const mode = effectMode(effectsLevel(), !swayAllowed());
    if (nowMs >= windup.untilMs || mode === "none") {
      windup.image.destroy();
      view.windup = null;
      return;
    }
    const frame =
      mode === "full" ? loopFrame(windup.sprite, nowMs - windup.fromMs) : stillFrame(windup.sprite);
    if (windup.image.frame.name !== frame) windup.image.setFrame(frame);
    // An aim turns toward where it lands, flipped rather than turned so it stays crisp.
    const west = Math.cos(windup.aim) < 0;
    const origin = spriteOrigin(windup.sprite);
    windup.image
      .setFlipX(west)
      .setOrigin(west ? 1 - origin.x : origin.x, origin.y)
      .setVisible(!hidden)
      .setPosition(Math.round(px), Math.round(py))
      .setDepth(depth + 0.0004);
  }

  private forget(view: CreatureView): void {
    view.windup?.image.destroy();
    this.statusLoops.draw(view.latest.id, [], { px: 0, py: 0, depth: 0 }, 0);
    view.image.destroy();
    view.shadow?.destroy();
    view.bar.destroy();
    for (const strand of view.strands) strand.destroy();
  }

  /** What a fight message shows: a number, a ring, a creature calming. Returns where a puff belongs. */
  fight(
    message: FightMessage,
    nowMs: number,
    tick: number,
  ): { x: number; y: number; def: string } | null {
    switch (message.type) {
      case "hit": {
        const { payload } = message;
        if (payload.target.kind === "creature") {
          const view = this.views.get(String(payload.target.id));
          if (view && !payload.heal) view.hitAtMs = nowMs;
        }
        const onPlayer = payload.target.kind !== "creature";
        this.number(payload.x, payload.y, hitText(payload.amount, payload.heal), {
          color: hitColor(payload.heal, payload.crit, onPlayer),
          big: payload.crit,
          nowMs,
        });
        return null;
      }
      case "telegraph": {
        const { payload } = message;
        const { px, py } = this.groundAt(payload.x, payload.y);
        const graphics = this.scene.add.graphics().setDepth(OVERLAY - 1);
        this.rings.push({
          graphics,
          creature: String(payload.creature),
          px,
          py,
          radiusPx: Math.max(TILE / 2, payload.radius * TILE),
          fromMs: nowMs,
          landsAtMs: nowMs + Math.max(0, payload.landsAtTick - tick) * TICK_MS,
          landed: false,
        });
        const view = this.views.get(String(payload.creature));
        const sprite = windupSprite(payload.attack);
        if (view && sprite && this.scene.textures.get(this.atlas).has(`${sprite}#0`)) {
          view.windup?.image.destroy();
          const origin = spriteOrigin(sprite);
          view.windup = {
            image: this.scene.add
              .image(0, 0, this.atlas, `${sprite}#0`)
              .setOrigin(origin.x, origin.y),
            sprite,
            fromMs: nowMs,
            untilMs: nowMs + Math.max(0, payload.landsAtTick - tick) * TICK_MS,
            aim: Math.atan2(payload.y - view.latest.y, payload.x - view.latest.x),
          };
        }
        return null;
      }
      case "dizzy": {
        // Stopped mid wind-up (a bell rung, D-184): what had not landed never will.
        const creature = String(message.payload.creature);
        this.rings = this.rings.filter((ring) => {
          if (ring.creature !== creature || ring.landed || ring.landsAtMs <= nowMs) return true;
          ring.graphics.destroy();
          return false;
        });
        return null;
      }
      case "soothed": {
        const { payload } = message;
        // Its ring goes with it: nothing lands from a calm creature.
        this.rings = this.rings.filter((ring) => {
          if (ring.creature !== String(payload.creature)) return true;
          ring.graphics.destroy();
          return false;
        });
        this.soothedIds.add(String(payload.creature));
        return { x: payload.x, y: payload.y, def: payload.def };
      }
      default:
        return null;
    }
  }

  private number(
    x: number,
    y: number,
    value: string,
    { color, big, nowMs }: { color: string; big: boolean; nowMs: number },
  ): void {
    const { px, py } = this.groundAt(x, y);
    const text = this.scene.add
      .text(px, py - TILE, value, {
        fontFamily: NUMBER_FONT,
        fontSize: big ? "10px" : "8px",
        color: hexColor(color),
        stroke: hexColor("ink_1"),
        strokeThickness: 2,
      })
      .setOrigin(0.5, 1)
      .setDepth(OVERLAY + 1);
    this.numbers.push({ text, px, py: py - TILE, bornMs: nowMs });
  }

  /**
   * Bosses soothed in this dungeon stay where they were met, calm (D-107).
   * `spots` is each one's sprite and where it stands, from the dungeon's map.
   */
  showCalm(spots: readonly { def: string; x: number; y: number }[]): void {
    const wanted = new Set(spots.map((spot) => spot.def));
    for (const [def, image] of this.calm) {
      if (wanted.has(def)) continue;
      image.destroy();
      this.calm.delete(def);
    }
    for (const spot of spots) {
      if (this.calm.has(spot.def)) continue;
      const sprite = lookups.creature(spot.def)?.sprite;
      if (!sprite || !this.scene.textures.get(this.atlas).has(sprite)) continue;
      const { px, py } = this.groundAt(spot.x, spot.y);
      const image = this.scene.add
        .image(Math.round(px), Math.round(py), this.atlas, sprite)
        .setOrigin(0.5, 1)
        .setDepth(entityDepth(spot.y, 0));
      this.calm.set(spot.def, image);
    }
  }

  /** Shows a bubble round a creature whose shield is up, or none. */
  shield(id: string | null): void {
    this.guarded = id;
  }

  draw(nowMs: number, timeMs: number): void {
    this.drawGuard(nowMs);
    for (const view of this.views.values()) {
      const at = view.track.at(nowMs);
      const { px, py } = worldToPixel(at.x, at.y, at.h);
      const pose = creaturePose(view.latest.action, timeMs, view.seed);
      const reach = view.lunge ? lungeReach(nowMs - view.lunge.atMs) : 0;
      if (view.lunge && nowMs - view.lunge.atMs > 400) view.lunge = null;
      const lx = view.lunge ? view.lunge.dx * reach : 0;
      const ly = view.lunge ? view.lunge.dy * reach : 0;
      // A short blink when struck: on and off twice.
      const struck =
        nowMs - view.hitAtMs < 240 && Math.floor((nowMs - view.hitAtMs) / 60) % 2 === 0;
      // Hidden in a cap (the Mycelial Mother, D-182): nothing of it shows.
      const hidden = CREATURE_ACTIONS[view.latest.action] === "hidden";
      view.image
        .setPosition(Math.round(px + lx), Math.round(py - pose.lift + ly))
        .setScale(pose.scaleX, pose.scaleY)
        .setRotation(pose.angle)
        .setAlpha(hidden ? 0 : struck ? 0.4 : 1)
        .setDepth(entityDepth(at.y, at.h));
      view.shadow
        ?.setVisible(!hidden)
        .setPosition(Math.round(px), Math.round(py))
        .setDepth(entityDepth(at.y, at.h) - 0.5);

      this.drawStrands(view, px, py, hidden, at.y, at.h, timeMs);
      this.drawWindup(view, px, py, hidden, entityDepth(at.y, at.h), nowMs);
      this.statusLoops.draw(
        view.latest.id,
        view.latest.statuses ?? [],
        { px, py, depth: entityDepth(at.y, at.h) },
        timeMs,
        hidden,
      );

      // A bar only once it has been hurt, over its head.
      view.bar.clear();
      if (view.latest.health < 255 && !hidden) {
        const height = view.image.visible ? view.image.displayHeight : TILE;
        const left = Math.round(px - BAR_W / 2);
        const top = Math.round(py - height - 4);
        view.bar.fillStyle(numColor("ink_1"), 1).fillRect(left - 1, top - 1, BAR_W + 2, 4);
        view.bar
          .fillStyle(numColor("warm_2"), 1)
          .fillRect(left, top, barFill(view.latest.health, BAR_W), 2);
      }
    }

    this.rings = this.rings.filter((ring) => {
      const share = telegraphShare(nowMs, ring.fromMs, ring.landsAtMs);
      // It lingers a moment after it lands, then goes.
      if (!ring.landed && nowMs >= ring.landsAtMs) {
        ring.landed = true;
        this.onLand(ring.px, ring.py, ring.radiusPx);
        const view = this.views.get(ring.creature);
        if (view) {
          const at = view.track.at(nowMs);
          const from = worldToPixel(at.x, at.y, at.h);
          const dist = Math.hypot(ring.px - from.px, ring.py - from.py);
          view.lunge =
            dist > 1
              ? { atMs: nowMs, dx: (ring.px - from.px) / dist, dy: (ring.py - from.py) / dist }
              : { atMs: nowMs, dx: 0, dy: -1 };
        }
      }
      if (nowMs > ring.landsAtMs + 150) {
        ring.graphics.destroy();
        return false;
      }
      const { graphics } = ring;
      graphics.clear();
      graphics.lineStyle(1, numColor("warm_2"), 0.9).strokeCircle(ring.px, ring.py, ring.radiusPx);
      graphics
        .fillStyle(numColor("warm_3"), 0.15 + 0.25 * share)
        .fillCircle(ring.px, ring.py, ring.radiusPx * share);
      return true;
    });

    this.numbers = this.numbers.filter((number) => {
      const rise = numberRise(nowMs - number.bornMs);
      if (!rise) {
        number.text.destroy();
        return false;
      }
      number.text
        .setPosition(Math.round(number.px), Math.round(number.py - rise.rise))
        .setAlpha(rise.alpha);
      return true;
    });
  }

  /**
   * Its strands turn round its middle as its aspects' phials (5.10, D-268): an
   * undone one faint, all of them gone while it hides.
   */
  private drawStrands(
    view: CreatureView,
    px: number,
    py: number,
    hidden: boolean,
    y: number,
    h: number,
    timeMs: number,
  ): void {
    const strands = parseStrands(view.latest.strands);
    while (view.strands.length > strands.length) view.strands.pop()?.destroy();
    const textures = this.scene.textures.get(this.atlas);
    const height = view.image.visible ? view.image.displayHeight : TILE;
    strands.forEach((strand, i) => {
      const sprite = aspectSprite(strand.aspect);
      if (!textures.has(sprite)) return;
      let image = view.strands[i];
      if (!image) {
        image = this.scene.add.image(0, 0, this.atlas, sprite).setOrigin(0.5, 0.5);
        view.strands[i] = image;
      }
      const spot = strandSpot(i, strands.length, timeMs + view.seed * 97, swayAllowed());
      image
        .setFrame(sprite)
        .setVisible(!hidden)
        .setPosition(Math.round(px + spot.dx), Math.round(py - height / 2 + spot.dy))
        .setAlpha(strand.undone ? 0.3 : 1)
        .setDepth(entityDepth(y, h) + (spot.dy > 0 ? 0.02 : -0.02));
    });
  }

  /** A pulsing ring at the feet of each player who is down, in world pixels. */
  markDown(spots: readonly { px: number; py: number }[], timeMs: number): void {
    if (spots.length === 0 && !this.downRings) return;
    this.downRings ??= this.scene.add.graphics().setDepth(OVERLAY - 1);
    const rings = this.downRings;
    rings.clear();
    const pulse = 0.5 + 0.5 * Math.sin((2 * Math.PI * timeMs) / 900);
    for (const { px, py } of spots) {
      rings.lineStyle(1, numColor("glow_1"), 0.5 + 0.5 * pulse);
      rings.strokeCircle(Math.round(px), Math.round(py), Math.round(TILE * (0.7 + 0.15 * pulse)));
    }
  }

  /** The boss of the fight we are in, for the HUD's bar: the first creature that has phases or a gift. */
  boss(): SyncedCreature | null {
    for (const view of this.views.values()) {
      const def = lookups.creature(view.latest.def);
      if (def?.phases || def?.soothed) return view.latest;
    }
    return null;
  }

  private drawGuard(nowMs: number): void {
    const view = this.guarded ? this.views.get(this.guarded) : undefined;
    const hidden = view ? CREATURE_ACTIONS[view.latest.action] === "hidden" : true;
    if (!view || hidden || !this.scene.textures.get(this.atlas).has(GUARD)) {
      this.guard?.setVisible(false);
      return;
    }
    this.guard ??= this.scene.add.image(0, 0, this.atlas, GUARD).setOrigin(0.5, 0.5);
    const at = view.track.at(nowMs);
    const { px, py } = worldToPixel(at.x, at.y, at.h);
    const height = view.image.visible ? view.image.displayHeight : TILE;
    const size = Math.max(view.image.displayWidth, height) + 8;
    // A slow pulse, held still when less motion is asked for.
    const pulse = swayAllowed() ? 0.55 + 0.2 * Math.sin(nowMs / 300) : 0.65;
    this.guard
      .setVisible(true)
      .setPosition(Math.round(px), Math.round(py - height / 2))
      .setScale(size / this.guard.width)
      .setAlpha(pulse)
      .setDepth(entityDepth(at.y, at.h) + 0.01);
  }

  destroy(): void {
    this.statusLoops.destroy();
    this.guard?.destroy();
    this.guard = null;
    for (const view of this.views.values()) this.forget(view);
    this.views.clear();
    for (const ring of this.rings) ring.graphics.destroy();
    this.rings = [];
    for (const number of this.numbers) number.text.destroy();
    this.numbers = [];
    for (const image of this.calm.values()) image.destroy();
    this.calm.clear();
    this.downRings?.destroy();
    this.downRings = null;
  }
}

/** Whether things may move for show: not for anyone who asked their system for less motion. */
function swayAllowed(): boolean {
  return (
    typeof matchMedia !== "function" || !matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

/**
 * How far into its phases a boss is, from its synced health (0 to 255): the
 * number of phases whose start it has fallen past. It only grows as the
 * boss is hurt, so a rise means a new phase began.
 */
export function phaseOf(phases: readonly { below: number }[], health: number): number {
  const share = health / 255;
  return phases.filter((phase) => share < phase.below).length;
}

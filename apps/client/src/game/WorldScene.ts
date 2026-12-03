import { balance } from "@azalea/content";
import { FACINGS, PLAYER_ACTIONS, codeOf } from "@azalea/protocol";
import { cellKey, chunkCoord, moveConfig } from "@azalea/sim";
import Phaser from "phaser";
import { gameBus } from "../bus";
import { ATLAS } from "./atlas";
import type { MoveSource } from "../input/keyboard";
import type { RoomSnapshot, SyncedPlayer } from "../net/GameConnection";
import type { WorldLink } from "../net/WorldLink";
import { chunkRows, lookups, type CellRef, type MirrorChange } from "../net/WorldMirror";
import { CharacterView } from "./CharacterView";
import { createTrack, type Track } from "./interpolation";
import { characterPose, frameAt, tileEntityLook } from "./looks";
import { INPUT_STEP_MS, createPrediction, type Prediction } from "./prediction";
import {
  TILE,
  buildStrip,
  entityDepth,
  stripDepth,
  stripKey,
  stripsTouchedBy,
  worldToPixel,
  zoomFor,
  type Face,
} from "./strips";

export const WORLD_SCENE = "world";

export interface WorldSceneData {
  link: WorldLink;
  input: MoveSource;
  /** Shows frames a second and draw calls, for the renderer check (11.2). */
  debug: boolean;
}

interface Strip {
  blitter: Phaser.GameObjects.Blitter;
  faces: Face[];
  bobs: Phaser.GameObjects.Bob[];
  y: number;
}

interface EntityView {
  image: Phaser.GameObjects.Image;
  mark: Phaser.GameObjects.Image | null;
  sprite: string;
}

interface OtherPlayer {
  view: CharacterView;
  track: Track;
  latest: SyncedPlayer;
}

/** Faces this close in front of the player are thinned so the player stays visible (11.2). */
const HIDE_ROWS = 2;
const HIDE_ALPHA = 0.4;
/** Never run more than this many input steps in one frame (a tab that was asleep). */
const MAX_BACKLOG_MS = 250;

const config = moveConfig(balance);

/**
 * The world on screen: terrain as row strips (D-043), tile entities, drops
 * and characters sorted between the rows, and the local player moved ahead of
 * the host by the shared movement rules. It only draws. Every change to the
 * world arrives through the mirror.
 */
export class WorldScene extends Phaser.Scene {
  private link!: WorldLink;
  private moveSource!: MoveSource;
  private debug = false;

  private strips = new Map<string, Strip>();
  private entities = new Map<string, EntityView>();
  private drops = new Map<string, Phaser.GameObjects.Image>();
  private others = new Map<string, OtherPlayer>();
  private self: { view: CharacterView; latest: SyncedPlayer } | null = null;
  private prediction: Prediction | null = null;
  private backlogMs = 0;
  private facing: (typeof FACINGS)[number] = "down";
  private faded: Phaser.GameObjects.Bob[] = [];
  private fadedAt = "";
  private cleanups: (() => void)[] = [];
  private drawCalls = 0;
  private statsAtMs = 0;

  constructor() {
    super(WORLD_SCENE);
  }

  init(data: WorldSceneData): void {
    this.link = data.link;
    this.moveSource = data.input;
    this.debug = data.debug;
    this.strips = new Map();
    this.entities = new Map();
    this.drops = new Map();
    this.others = new Map();
    this.self = null;
    this.prediction = null;
    this.backlogMs = 0;
    this.faded = [];
    this.fadedAt = "";
    this.cleanups = [];
  }

  create(): void {
    const { mirror } = this.link;
    for (const { cx, cy } of mirror.chunkCoords()) this.rebuildChunk(cx, cy);
    this.cleanups.push(mirror.onChange((change) => this.onMirrorChange(change)));
    this.cleanups.push(this.link.onSnapshot((snapshot) => this.onSnapshot(snapshot)));
    const snapshot = this.link.snapshot();
    if (snapshot) this.onSnapshot(snapshot);

    this.layout();
    this.scale.on(Phaser.Scale.Events.RESIZE, this.layout, this);
    this.cleanups.push(() => this.scale.off(Phaser.Scale.Events.RESIZE, this.layout, this));
    if (this.debug) this.countDrawCalls();
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      for (const cleanup of this.cleanups) cleanup();
      this.cleanups = [];
    });
  }

  override update(timeMs: number, deltaMs: number): void {
    this.stepSelf(deltaMs);
    this.drawSelf(timeMs);
    this.drawOthers(timeMs);
    this.drawDrops(timeMs);
    this.animateEntities(timeMs);
    if (this.debug && timeMs - this.statsAtMs > 500) {
      this.statsAtMs = timeMs;
      let faces = 0;
      for (const strip of this.strips.values()) faces += strip.faces.length;
      gameBus.emit("world:stats", {
        fps: Math.round(this.game.loop.actualFps),
        drawCalls: this.drawCalls,
        faces,
      });
    }
  }

  // Terrain

  private rebuildChunk(cx: number, cy: number): void {
    const rows = chunkRows(cy);
    for (let y = rows.from; y <= rows.to; y++) this.rebuildStrip(cx, y);
    // The row north of the chunk may have gained or lost front faces.
    this.rebuildStrip(cx, rows.from - 1);
    this.syncEntitiesIn(cx, cy);
  }

  private rebuildStrip(cx: number, y: number): void {
    const key = stripKey(cx, y);
    const faces = buildStrip(this.link.mirror.grid, lookups.blockTable, cx, y);
    let strip = this.strips.get(key);
    if (faces.length === 0) {
      strip?.blitter.destroy();
      this.strips.delete(key);
      return;
    }
    if (!strip) {
      strip = {
        blitter: this.add.blitter(0, 0, ATLAS).setDepth(stripDepth(y)),
        faces: [],
        bobs: [],
        y,
      };
      this.strips.set(key, strip);
    }
    strip.blitter.clear();
    strip.faces = faces;
    strip.bobs = faces.map((face) => strip.blitter.create(face.px, face.py, face.frame));
    // Bobs were replaced, so what was thinned is gone. Work it out again.
    this.fadedAt = "";
  }

  private onMirrorChange(change: MirrorChange): void {
    switch (change.kind) {
      case "chunk":
        this.rebuildChunk(change.cx, change.cy);
        this.prediction?.settle(this.link.mirror.view);
        return;
      case "blocks":
        for (const key of stripsTouchedBy(change.cells)) {
          const [cx = 0, y = 0] = key.split(",").map(Number);
          this.rebuildStrip(cx, y);
        }
        // The host re-seats a body when the ground under it changes. So do we.
        this.prediction?.settle(this.link.mirror.view);
        return;
      case "tileEntities":
        for (const cell of change.cells) this.syncEntity(cell);
        return;
      default:
        return;
    }
  }

  // Tile entities

  private syncEntitiesIn(cx: number, cy: number): void {
    for (const key of [...this.entities.keys()]) {
      const [x = 0, y = 0, z = 0] = key.split(",").map(Number);
      if (chunkCoord(x) === cx && chunkCoord(y) === cy) this.syncEntity({ x, y, z });
    }
    for (const entity of this.link.mirror.tileEntities.values()) {
      if (chunkCoord(entity.x) === cx && chunkCoord(entity.y) === cy) this.syncEntity(entity);
    }
  }

  private syncEntity({ x, y, z }: CellRef): void {
    const key = cellKey(x, y, z);
    const entity = this.link.mirror.tileEntities.get(key);
    const def = entity ? lookups.tileEntityDef(entity.def) : undefined;
    let view = this.entities.get(key);
    if (!entity || !def) {
      view?.image.destroy();
      view?.mark?.destroy();
      this.entities.delete(key);
      return;
    }

    const look = tileEntityLook(def, entity.state);
    // It stands on the floor of its cell, in the middle of its row.
    const px = (x + 0.5) * TILE;
    const py = (y + 1 - z) * TILE;
    const depth = entityDepth(y + 0.5, 2 * z);
    if (!view) {
      const image = this.add.image(px, py, ATLAS, frameAt(look.sprite, this.time.now));
      view = { image: image.setOrigin(0.5, 1).setDepth(depth), mark: null, sprite: look.sprite };
      this.entities.set(key, view);
    }
    view.sprite = look.sprite;
    view.image.setFrame(frameAt(look.sprite, this.time.now));

    if (look.mark && !view.mark) {
      view.mark = this.add
        .image(px, py - TILE - 2, ATLAS, look.mark)
        .setOrigin(0.5, 1)
        .setDepth(depth + 0.0005);
    } else if (!look.mark && view.mark) {
      view.mark.destroy();
      view.mark = null;
    }
  }

  private animateEntities(timeMs: number): void {
    for (const view of this.entities.values()) {
      const frame = frameAt(view.sprite, timeMs);
      if (view.image.frame.name !== frame) view.image.setFrame(frame);
    }
  }

  // Characters and drops

  private onSnapshot(snapshot: RoomSnapshot): void {
    const now = this.time.now;
    const seen = new Set<string>();
    for (const player of snapshot.players) {
      seen.add(player.sessionId);
      if (player.sessionId === this.link.sessionId) {
        this.onSelf(player);
        continue;
      }
      let other = this.others.get(player.sessionId);
      if (!other) {
        other = {
          view: new CharacterView(this, ATLAS),
          track: createTrack(balance.net.interpolationMs),
          latest: player,
        };
        this.others.set(player.sessionId, other);
      }
      other.latest = player;
      other.track.push(now, player.x, player.y, player.h);
    }
    for (const [sessionId, other] of this.others) {
      if (seen.has(sessionId)) continue;
      other.view.destroy();
      this.others.delete(sessionId);
    }

    const drops = new Set(snapshot.drops.map((drop) => drop.id));
    for (const [id, image] of this.drops) {
      if (drops.has(id)) continue;
      image.destroy();
      this.drops.delete(id);
    }
    for (const drop of snapshot.drops) {
      if (this.drops.has(drop.id) || !this.textures.get(ATLAS).has(drop.item)) continue;
      this.drops.set(drop.id, this.add.image(0, 0, ATLAS, drop.item).setOrigin(0.5, 1));
    }
  }

  private onSelf(player: SyncedPlayer): void {
    const host = {
      x: player.x,
      y: player.y,
      h: player.h,
      lastSeq: player.lastSeq,
      falling: PLAYER_ACTIONS[player.action] === "falling",
    };
    if (!this.self || !this.prediction) {
      this.self = { view: new CharacterView(this, ATLAS), latest: player };
      this.prediction = createPrediction(host, config);
      this.facing = FACINGS[player.facing] ?? "down";
      return;
    }
    this.self.latest = player;
    this.prediction.reconcile(host, this.link.mirror.view);
  }

  private stepSelf(deltaMs: number): void {
    if (!this.prediction) return;
    this.backlogMs = Math.min(this.backlogMs + deltaMs, MAX_BACKLOG_MS);
    while (this.backlogMs >= INPUT_STEP_MS) {
      this.backlogMs -= INPUT_STEP_MS;
      const held = this.moveSource.held();
      // The same rule the host uses, so everyone sees us face the same way.
      if (held.dx !== 0 || held.dy !== 0) {
        this.facing = held.dx < 0 ? "left" : held.dx > 0 ? "right" : held.dy < 0 ? "up" : "down";
      }
      const message = this.prediction.step(held, this.link.mirror.view);
      if (message) this.link.send(message);
    }
  }

  private drawSelf(timeMs: number): void {
    if (!this.self || !this.prediction) return;
    const { body, previous } = this.prediction;
    // Draw between the last two steps, unless the step was a jump (a respawn).
    const jumped = Math.hypot(body.x - previous.x, body.y - previous.y) > 1;
    const t = jumped ? 1 : this.backlogMs / INPUT_STEP_MS;
    const x = previous.x + (body.x - previous.x) * t;
    const y = previous.y + (body.y - previous.y) * t;
    const moving = body.x !== previous.x || body.y !== previous.y;
    const hostAction = PLAYER_ACTIONS[this.self.latest.action] ?? "idle";
    const action = body.fallMs > 0 ? "falling" : moving ? "walk" : hostAction;

    const { px, py } = this.snap(worldToPixel(x, y, body.h));
    const pose = characterPose(
      this.self.latest,
      codeOf(FACINGS, this.facing),
      codeOf(PLAYER_ACTIONS, action === "walk" && !moving ? "idle" : action),
      timeMs,
    );
    this.self.view.draw(pose, this.self.latest.held, px, py, entityDepth(y, body.h));
    this.self.view.setAlpha(body.fallMs > 0 ? 0.5 : 1);
    this.follow(px, py - TILE);
    this.thinFacesOver(x, y, px, py);
  }

  private drawOthers(timeMs: number): void {
    for (const other of this.others.values()) {
      const at = other.track.at(this.time.now);
      const { px, py } = this.snap(worldToPixel(at.x, at.y, at.h));
      const { latest } = other;
      const pose = characterPose(latest, latest.facing, latest.action, timeMs);
      other.view.draw(pose, latest.held, px, py, entityDepth(at.y, at.h));
      other.view.setAlpha(PLAYER_ACTIONS[latest.action] === "falling" ? 0.5 : 1);
    }
  }

  private drawDrops(timeMs: number): void {
    const snapshot = this.link.snapshot();
    if (!snapshot) return;
    for (const drop of snapshot.drops) {
      const image = this.drops.get(drop.id);
      if (!image) continue;
      const { px, py } = this.snap(worldToPixel(drop.x, drop.y, drop.h));
      // A slow float, in whole pixels. A drop about to go blinks.
      const lift = Math.round(Math.sin(timeMs / 300 + drop.x * 3) * 1.5) + 3;
      image.setPosition(px, py - lift).setDepth(entityDepth(drop.y, drop.h));
      image.setAlpha(drop.blink && Math.floor(timeMs / 150) % 2 === 0 ? 0.3 : 1);
    }
  }

  /** Thins the faces drawn after the player and over the player's sprite (11.2). */
  private thinFacesOver(x: number, y: number, px: number, py: number): void {
    const at = `${Math.round(px)},${Math.round(py)}`;
    if (at === this.fadedAt) return;
    this.fadedAt = at;
    for (const bob of this.faded) bob.setAlpha(1);
    this.faded = [];

    const left = px - TILE / 2;
    const right = px + TILE / 2;
    const top = py - TILE * 1.5;
    const row = Math.floor(y);
    for (const cx of new Set([chunkCoord(Math.floor(x - 1)), chunkCoord(Math.floor(x + 1))])) {
      for (let stripY = row + 1; stripY <= row + HIDE_ROWS; stripY++) {
        const strip = this.strips.get(stripKey(cx, stripY));
        if (!strip) continue;
        strip.faces.forEach((face, i) => {
          const overlaps =
            face.px < right &&
            face.px + face.width > left &&
            face.py < py &&
            face.py + face.height > top;
          const bob = strip.bobs[i];
          if (!overlaps || !bob) return;
          bob.setAlpha(HIDE_ALPHA);
          this.faded.push(bob);
        });
      }
    }
  }

  // Camera

  private layout(): void {
    const { width, height } = this.scale;
    this.cameras.main.setZoom(zoomFor(width, height));
  }

  /**
   * Centers the camera on a point, nudged so that every world pixel lands on
   * whole screen pixels. Half a pixel off and thin lines show between tiles.
   */
  private follow(px: number, py: number): void {
    const camera = this.cameras.main;
    const { zoom, width, height } = camera;
    // The camera zooms around its middle: screen = (world - scroll - half) * zoom + half.
    const snapped = (target: number, size: number) => {
      const half = size / 2;
      return (Math.round(target * zoom - half) + half) / zoom - half;
    };
    camera.setScroll(snapped(px, width), snapped(py, height));
  }

  /** Whole screen pixels only, so sprites never shimmer while the camera moves. */
  private snap({ px, py }: { px: number; py: number }): { px: number; py: number } {
    const zoom = this.cameras.main.zoom;
    return { px: Math.round(px * zoom) / zoom, py: Math.round(py * zoom) / zoom };
  }

  /** Counts the draw calls of each frame by listening in on the renderer. Debug only. */
  private countDrawCalls(): void {
    const renderer = this.game.renderer;
    if (!("drawElements" in renderer)) return;
    let running = 0;
    const drawElements = renderer.drawElements;
    const drawInstancedArrays = renderer.drawInstancedArrays;
    renderer.drawElements = function (...args) {
      running += 1;
      drawElements.apply(this, args);
    };
    renderer.drawInstancedArrays = function (...args) {
      running += 1;
      drawInstancedArrays.apply(this, args);
    };
    const onPost = () => {
      this.drawCalls = running;
      running = 0;
    };
    this.game.events.on(Phaser.Core.Events.POST_RENDER, onPost);
    this.cleanups.push(() => {
      this.game.events.off(Phaser.Core.Events.POST_RENDER, onPost);
      renderer.drawElements = drawElements;
      renderer.drawInstancedArrays = drawInstancedArrays;
    });
  }
}

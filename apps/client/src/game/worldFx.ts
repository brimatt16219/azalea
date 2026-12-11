import {
  blockAmbient,
  blockFamily,
  effectFor,
  groundFamily,
  machineFamily,
  type BlockAmbient,
  type EventEffect,
} from "@azalea/content";
import { lookups } from "../net/WorldMirror";

/**
 * Effects on blocks (v0.9 row 3, D-339): what a block shows when broken or
 * set down, the footstep its top gives, what it does now and then at rest,
 * and where weather settles on tops. Pure functions of content and the
 * time, so every client draws the same and the scene keeps nothing.
 */

const defOf = (id: string) => lookups.blockTable.defOf(lookups.blockTable.numberOf(id));

/** The burst a block breaks with, in its family's ramp, or none (water). */
export function breakSprite(block: string): string | null {
  const def = defOf(block);
  const family = def ? blockFamily(def) : null;
  return family ? (effectFor(`break:${family}`)?.sprite ?? null) : null;
}

/** The puff a block is set down with. */
export function placeSprite(): string | null {
  return effectFor("place:*")?.sprite ?? null;
}

/** The footstep a top gives. */
export function stepSprite(block: string): string | null {
  const def = defOf(block);
  return def ? (effectFor(`step:${groundFamily(def)}`)?.sprite ?? null) : null;
}

/** What a block does now and then at rest, and the sprite it shows. */
export function ambientOf(block: string): { ambient: BlockAmbient; sprite: string } | null {
  const def = defOf(block);
  const ambient = def ? blockAmbient(def) : null;
  const sprite = ambient ? effectFor(`ambient:${ambient}`)?.sprite : undefined;
  return ambient && sprite ? { ambient, sprite } : null;
}

/** A weather mark's sprite (call 46): splash, settle, frost, puddle or flake. */
export function weatherSprite(what: string): string | null {
  return effectFor(`weather:${what}`)?.sprite ?? null;
}

/** How far a body walks between footsteps, in tiles. */
export const STEP_TILES = 0.55;

/**
 * Counts each walker's steps from where they are drawn: a step every
 * `STEP_TILES` walked. A jump of more than 2 tiles (a link, a respawn) is not
 * walking and starts the count again.
 */
export class StepTracker {
  private readonly walkers = new Map<string, { x: number; y: number; walked: number }>();

  /** True when this walker has just put a foot down. */
  walked(key: string, x: number, y: number): boolean {
    const last = this.walkers.get(key);
    if (!last) {
      this.walkers.set(key, { x, y, walked: 0 });
      return false;
    }
    const step = Math.hypot(x - last.x, y - last.y);
    last.x = x;
    last.y = y;
    if (step > 2) {
      last.walked = 0;
      return false;
    }
    last.walked += step;
    if (last.walked < STEP_TILES) return false;
    last.walked -= STEP_TILES;
    return true;
  }

  /** Forgets walkers not seen this frame. */
  keep(seen: ReadonlySet<string>): void {
    for (const key of this.walkers.keys()) if (!seen.has(key)) this.walkers.delete(key);
  }
}

/** A small hash of whole numbers, the same on every client. */
export function hashCell(x: number, y: number, salt = 0): number {
  let h =
    Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ Math.imul(salt | 0, 1442695041);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return (h ^ (h >>> 16)) >>> 0;
}

/** A view in whole tiles. */
export interface TileView {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

/**
 * The columns asked to show an ambient effect in one slot of time: `count`
 * picked by a hash of the slot, so a block twinkles now and then and never
 * two slots running in the same place.
 */
export function ambientPicks(
  view: TileView,
  slot: number,
  count: number,
): { x: number; y: number }[] {
  const w = Math.max(1, view.x1 - view.x0 + 1);
  const h = Math.max(1, view.y1 - view.y0 + 1);
  const picks: { x: number; y: number }[] = [];
  for (let i = 0; i < count; i++) {
    const r = hashCell(slot, i, 7919);
    picks.push({ x: view.x0 + (r % w), y: view.y0 + (Math.floor(r / w) % h) });
  }
  return picks;
}

/** One cell in this many holds a puddle in rain or frost on a cold clear night. */
export const WEATHER_EVERY = 13;

/** The cells of a view where weather settles on tops: the same cells every time. */
export function weatherCells(view: TileView, salt: number): { x: number; y: number }[] {
  const cells: { x: number; y: number }[] = [];
  for (let y = view.y0; y <= view.y1; y++) {
    for (let x = view.x0; x <= view.x1; x++) {
      if (hashCell(x, y, salt) % WEATHER_EVERY === 0) cells.push({ x, y });
    }
  }
  return cells;
}

/** Frost lies on a clear night in autumn or winter (call 46). */
export function frosty(season: string | undefined, raining: boolean, night: boolean): boolean {
  return night && !raining && (season === "season.autumn" || season === "season.winter");
}

/** Winter rain is drawn as snow (call 46). */
export function snowing(season: string | undefined, raining: boolean): boolean {
  return raining && season === "season.winter";
}

/** Water dripping over an edge with nothing in front of it. */
export function dripSprite(): string | null {
  return effectFor("ambient:drip")?.sprite ?? null;
}

/** A piece's work as the client sees it: a machine or a Foundry working, a dish on the heat. */
export interface WorkState {
  processor?: { working?: boolean } | null;
  foundry?: { working?: boolean } | null;
  cooking?: { doneAtTick: number | null } | null;
}

/** True while a piece is at work. */
export function isWorking(state: WorkState | undefined): boolean {
  return (
    state?.processor?.working === true ||
    state?.foundry?.working === true ||
    (state?.cooking !== undefined && state.cooking !== null && state.cooking.doneAtTick !== null)
  );
}

const pieceOf = (def: string) => lookups.tileEntityDef(def);

/** The puff a machine or station gives as a job finishes, in its family's ramp (row 4). */
export function machineDoneSprite(def: string): string | null {
  const piece = pieceOf(def);
  return piece ? (effectFor(`machine:done_${machineFamily(piece)}`)?.sprite ?? null) : null;
}

/** What a machine or station shows now and then while it works, or nothing. */
export function machineWorkSprite(def: string): string | null {
  const piece = pieceOf(def);
  return piece ? (effectFor(`machine:work_${machineFamily(piece)}`)?.sprite ?? null) : null;
}

/** A moment of play's effect. */
export function eventSprite(event: EventEffect): string | null {
  return effectFor(`event:${event}`)?.sprite ?? null;
}

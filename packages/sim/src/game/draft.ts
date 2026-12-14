import { markSeeds } from "./genetics";
import type { Ghost } from "./blueprints";
import {
  DISTRICTS,
  type BlockDef,
  type ComponentDef,
  type CookNeed,
  type LootTable,
  type TileEntityDef,
} from "@azalea/content";
import { SIM_TICK_RATE, type Balance } from "../context";
import { moveConfig, settleBody, type MoveConfig } from "../movement";
import type { Rng } from "../rng";
import { ZONE_LAYERS, blockAt, cellKey, setBlocks, type Grid } from "../world/grid";
import { type ItemStack, type TileEntities, type TileEntity } from "../world/tileEntities";
import { zoneViewOf, type ZoneBounds, type ZoneView } from "../world/zone";
import { addStacks, canMerge, makeStacks } from "./inventory";
import { freshTool } from "./tools";
import { gameLookups, type GameContent, type GameLookups } from "./lookups";
import type {
  BrewBook,
  GentleRain,
  SeasonArea,
  Bug,
  Cart,
  BreakProgress,
  Clock,
  Drop,
  GameEvent,
  GameState,
  Player,
  Rite,
  Golem,
  PlotState,
  QuestDone,
  ScheduledEvent,
  SleepState,
  Payout,
  Requests,
  Villager,
  Weather,
  ZoneCombat,
  DungeonState,
  VoyageState,
  EddyRun,
  ZoneState,
} from "./state";
import { conditionHolds, seasonOf } from "./skills";

/** What a step of the game is allowed to know about the outside. `SimContext` fits. */
export interface GameContext {
  readonly rng: Rng;
  readonly content: GameContent;
  readonly balance: Balance;
}

/** Blocks with this tag keep leaves alive. */
export const LOG_TAG = "log";
/** Blocks with this tag fade when no log is near. */
export const LEAVES_TAG = "leaves";

const EMPTY_LOOT: LootTable = { rolls: [] };
/** A zone with no creatures and nothing left behind. */
export const NO_COMBAT: ZoneCombat = { creatures: [], nextId: 1, lasting: [], companions: [] };

/**
 * The kinds of event that go on working through a catch-up (v0.2 spec, 6.3):
 * growing and machines. Every other timer waits the catch-up out.
 */
export const LIVE_EVENTS: ReadonlySet<string> = new Set([
  "grow",
  "processDone",
  "generate",
  "accumulatorDone",
  "ripen",
  "planterDone",
  "nap",
  "cookDone",
  // A villager's job works through banked time, to the end of their work block (6.7).
  "job",
  // Torque: cranks stop, flywheels fill and empty, belts and funnels move (v0.5, 6.1, 6.2).
  "torque",
  "belt",
  "funnel",
  // Spark: capacitors fill and empty, stirlings burn their fuel (v0.6, 6.1).
  "spark",
  // Ducts: extractors pull and stacks arrive (v0.6, 6.4).
  "extract",
  "duct",
  "pump",
  "arm",
  // Nectar: stores fill and empty, flowers burn and eat, the Purifying Daisy turns (v0.7, 6.2).
  "nectar",
  // A cauldron's brew settles and a ritual runs on (v0.7, 6.4, 6.6).
  "brew",
  "rite",
  // Crop sticks breed through banked time like the crops beside them (v0.8, 6.1).
  "sticks",
  "hive",
  // Taps and the totem fill through banked time (v0.9, test 378).
  "vitality",
  // A golem crew keeps its field through banked time (v0.9, test 396).
  "golem",
  // A Nectar Dynamo turns through banked time, as a transformer's networks do.
  "dynamo",
]);

/** Seconds as whole ticks. Anything that takes time takes at least one tick. */
export function ticks(sec: number): number {
  return Math.max(1, Math.round(sec * SIM_TICK_RATE));
}

type ComponentOf<K extends ComponentDef["kind"]> = Extract<ComponentDef, { kind: K }>;

/** The component of one kind on a tile entity definition, if it has one. */
export function componentOf<K extends ComponentDef["kind"]>(
  def: TileEntityDef | undefined,
  kind: K,
): ComponentOf<K> | undefined {
  return def?.components.find((c): c is ComponentOf<K> => c.kind === kind);
}

/**
 * One zone while a step is being worked out. Rules change it through the
 * methods here, which keep the event queue, the idle timers and the list of
 * things to tell clients in step with every change. The zone it was made from
 * is never touched: each change swaps in a new grid, map or list.
 */
/** The block tags any district counts (v0.8, 5.8). */
const DISTRICT_BLOCK_TAGS: readonly string[] = [
  ...new Set(
    Object.values(DISTRICTS).flatMap((one) =>
      one.counts.flatMap((count) => ("block" in count ? [count.block] : [])),
    ),
  ),
];

/** What districts count of pieces, by id, tag or component (v0.8, 5.8). */
const DISTRICT_PIECE_COUNTS = Object.values(DISTRICTS).flatMap((one) => one.counts);
const districtPieceDefs = new WeakMap<TileEntityDef, boolean>();

/** Which of the district block tags a block has, as one string to compare. */
function districtTagsOf(def: BlockDef | undefined): string {
  if (!def) return "";
  return DISTRICT_BLOCK_TAGS.filter((tag) => def.tags.includes(tag)).join(",");
}

export class ZoneDraft {
  grid: Grid;
  /**
   * The tile entities as the step began, and what the step changed since
   * (null for one taken away). A step that changes many pieces (a Torque
   * network of 200, v0.5 spec 14) writes each change in place here, and the
   * whole map is made once, when something reads all of it. A map handed out
   * is never changed afterwards, so a loop over it sees the step as it was.
   */
  private entitiesBase: TileEntities;
  private readonly entityChanges = new Map<string, TileEntity | null>();
  private entitiesMerged: TileEntities | null = null;
  bounds: ZoneBounds;
  readonly spawn: ZoneState["spawn"];
  events: readonly ScheduledEvent[];
  drops: readonly Drop[];
  nextDropId: number;
  breaking: ReadonlyMap<string, BreakProgress>;
  /** The tick it froze at, while nobody is in it (D-110). Home never freezes. */
  pausedAt: number | undefined;
  /** Creatures and what weapons left in it (v0.4, 6.8). Set with `setCombat`. */
  combat: ZoneCombat;
  /** A dungeon's progress (6.9). Set with `setDungeon`. */
  dungeon: DungeonState | undefined;
  /** Carts on its track (5.4). Set with `setCarts`. */
  carts: readonly Cart[];
  nextCartId: number;
  /** Bugs out near its players (v0.8, 5.11). Set with `setBugs`. */
  bugs: readonly Bug[];
  nextBugId: number;
  /** Winders turning an engine right now, by cell key. */
  winding: ReadonlySet<string>;
  /** A voyage's boat, for a voyage zone (v0.5, 6.5). Set with `setVoyage`. */
  voyage: VoyageState | undefined;
  /** An Eddy run, for its arena zone (5.10). Set with `setEddy`. */
  eddy: EddyRun | undefined;
  /** Reads this draft as it is right now, not as it was when the step began. */
  readonly view: ZoneView;
  dirty = false;
  blocksChanged = false;
  /**
   * Cells whose block or tile entity came or went in this step. A multiblock
   * near one of them looks at its pattern again when the step settles (6.2).
   */
  readonly reshaped: { x: number; y: number; z: number }[] = [];
  /**
   * Counts the times a tile entity came, went or changed kind in this draft,
   * so what is worked out from which pieces stand where (a Torque network's
   * members) can be kept until it changes.
   */
  entityShapes = 0;
  /**
   * Counts block writes that change which block tags a district counts (v0.8,
   * 6.5), so farmland drying out or getting wet never recounts the districts.
   */
  districtBlocks = 0;
  /** Counts pieces coming or going that a district counts, or a banner changing kind (v0.8, 6.5). */
  districtPieces = 0;
  /**
   * Counts Nectar pieces (flowers, spreaders, pools) coming or going (v0.7,
   * 6.2), so what is found from them is kept while only crops are planted and
   * harvested.
   */
  nectarShapes = 0;
  /** The zone's districts, kept while no piece, block or home changes (v0.8, 6.5). */
  districtsKept: { readonly key: unknown[]; readonly list: unknown } | undefined;
  /**
   * The store each golem bench last drew from (v0.9, 6.5), used again while
   * it still holds a step's worth, so a crew does not search round its bench
   * on every step of work.
   */
  readonly golemStores = new Map<
    string,
    { readonly x: number; readonly y: number; readonly z: number }
  >();
  /** The zone this draft began from, never changed (a key for what lasts across steps). */
  get source(): ZoneState {
    return this.base;
  }
  /** Every cell whose block or tile entity changed in this step, for the undo lists (6.12). */
  readonly edited = new Set<string>();

  constructor(
    readonly id: string,
    private readonly base: ZoneState,
    private readonly draft: Draft,
  ) {
    this.grid = base.grid;
    this.entitiesBase = base.tileEntities;
    this.bounds = base.bounds;
    this.spawn = base.spawn;
    this.events = base.events;
    this.drops = base.drops;
    this.nextDropId = base.nextDropId;
    this.breaking = base.breaking;
    this.pausedAt = base.pausedAt;
    this.combat = base.combat ?? NO_COMBAT;
    this.dungeon = base.dungeon;
    this.carts = base.carts ?? [];
    this.nextCartId = base.nextCartId ?? 1;
    this.bugs = base.bugs ?? [];
    this.nextBugId = base.nextBugId ?? 1;
    this.winding = new Set(base.winding ?? []);
    this.voyage = base.voyage;
    this.eddy = base.eddy;
    // Pieces are read by key, never through the whole map, which a write would
    // make the draft merge again for every path planned after it.
    this.view = zoneViewOf({
      defAt: (x, y, z) => draft.lookups.blockTable.defOf(blockAt(this.grid, x, y, z)),
      entityAt: (x, y, z) => this.entity(x, y, z),
      tileEntityDef: draft.lookups.tileEntityDef,
      spawn: this.spawn,
    });
  }

  toState(): ZoneState {
    if (!this.dirty) return this.base;
    return {
      template: this.base.template,
      bounds: this.bounds,
      spawn: this.spawn,
      grid: this.grid,
      tileEntities: this.tileEntities,
      events: this.events,
      drops: this.drops,
      nextDropId: this.nextDropId,
      breaking: this.breaking,
      ...(this.pausedAt !== undefined ? { pausedAt: this.pausedAt } : {}),
      ...(this.combat !== NO_COMBAT ? { combat: this.combat } : {}),
      ...(this.dungeon ? { dungeon: this.dungeon } : {}),
      ...(this.carts.length > 0 ? { carts: this.carts } : {}),
      ...(this.nextCartId > 1 ? { nextCartId: this.nextCartId } : {}),
      ...(this.bugs.length > 0 ? { bugs: this.bugs } : {}),
      ...(this.nextBugId > 1 ? { nextBugId: this.nextBugId } : {}),
      ...(this.winding.size > 0 ? { winding: [...this.winding] } : {}),
      ...(this.base.island ? { island: this.base.island } : {}),
      ...(this.base.drift ? { drift: this.base.drift } : {}),
      ...(this.voyage ? { voyage: this.voyage } : {}),
      ...(this.eddy ? { eddy: this.eddy } : {}),
    };
  }

  setEddy(eddy: EddyRun): void {
    this.eddy = eddy;
    this.dirty = true;
  }

  setVoyage(voyage: VoyageState): void {
    this.voyage = voyage;
    this.dirty = true;
  }

  /** The biome island this zone is, if it is one (v0.5, 3.2). */
  get island(): string | undefined {
    return this.base.island;
  }

  /** The drifting island this zone is, if it is one. */
  get drift(): string | undefined {
    return this.base.drift;
  }

  setCarts(carts: readonly Cart[]): void {
    this.carts = carts;
    this.dirty = true;
  }

  setBugs(bugs: readonly Bug[]): void {
    this.bugs = bugs;
    this.dirty = true;
  }

  setCombat(combat: ZoneCombat): void {
    this.combat = combat;
    this.dirty = true;
  }

  /** Grows the zone's columns (the second Blooming). Nothing in it moves. */
  setBounds(bounds: ZoneBounds): void {
    this.bounds = bounds;
    this.dirty = true;
  }

  setDungeon(dungeon: DungeonState): void {
    this.dungeon = dungeon;
    this.dirty = true;
  }

  /** True for a zone where weapons fire and creatures fight: a dungeon (6.8). */
  get fights(): boolean {
    const kind = this.draft.lookups.zoneTemplate(this.base.template)?.kind;
    return kind === "dungeon" || kind === "island" || kind === "eddy";
  }

  get template(): string {
    return this.base.template;
  }

  // Reading

  blockDef(x: number, y: number, z: number): BlockDef | undefined {
    return this.draft.lookups.blockTable.defOf(blockAt(this.grid, x, y, z));
  }

  /** The id of the block in a cell, facing included, or undefined for an empty one. */
  blockId(x: number, y: number, z: number): string | undefined {
    return this.draft.lookups.blockTable.idOf(blockAt(this.grid, x, y, z));
  }

  /** Every tile entity of the zone as it is now. */
  get tileEntities(): TileEntities {
    if (this.entityChanges.size === 0) return this.entitiesBase;
    if (this.entitiesMerged) return this.entitiesMerged;
    const merged = new Map(this.entitiesBase);
    for (const [key, entity] of this.entityChanges) {
      if (entity) merged.set(key, entity);
      else merged.delete(key);
    }
    this.entitiesMerged = merged;
    return merged;
  }

  entity(x: number, y: number, z: number): TileEntity | undefined {
    return this.entityAt(cellKey(x, y, z));
  }

  /** The tile entity at a cell key (`cellKey`). */
  entityAt(key: string): TileEntity | undefined {
    const changed = this.entityChanges.get(key);
    if (changed !== undefined) return changed ?? undefined;
    return this.entitiesBase.get(key);
  }

  /** Sets or takes away one tile entity, without copying the map (see `tileEntities`). */
  private writeEntity(key: string, entity: TileEntity | null): void {
    this.entityChanges.set(key, entity);
    this.entitiesMerged = null;
  }

  private isNectarPiece(entity: TileEntity | undefined): boolean {
    if (!entity) return false;
    return (
      this.entityDef(entity)?.components.some(
        (component) =>
          component.kind === "magicFlower" ||
          (component.kind === "networkNode" && component.network === "network.nectar"),
      ) === true
    );
  }

  entityDef(entity: TileEntity): TileEntityDef | undefined {
    return this.draft.lookups.tileEntityDef(entity.def);
  }

  /** True when no block is anywhere above a cell: rain reaches it. */
  openSky(x: number, y: number, z: number): boolean {
    for (let above = z + 1; above < ZONE_LAYERS; above++) {
      if (blockAt(this.grid, x, y, above) !== 0) return false;
    }
    return true;
  }

  /** No block and no tile entity. */
  isEmpty(x: number, y: number, z: number): boolean {
    return blockAt(this.grid, x, y, z) === 0 && !this.entity(x, y, z);
  }

  // Scheduled events (docs/20-milestone-v0.1-spec.md, 6.1)

  /** The tick that is `sec` seconds from now. */
  after(sec: number): number {
    return this.draft.tick + ticks(sec);
  }

  /**
   * Adds an event, after any others due at the same tick. An event with the
   * same key is replaced. During a catch-up a timer that is not growth or a
   * machine starts counting only when the catch-up is over.
   */
  schedule(given: ScheduledEvent): void {
    const wait = LIVE_EVENTS.has(given.kind) ? 0 : this.draft.owed;
    const event = wait > 0 ? { ...given, atTick: given.atTick + wait } : given;
    const keyed = this.keyed();
    const next = keyed.has(event.key)
      ? this.events.filter((other) => other.key !== event.key)
      : this.events.slice();
    let index = next.length;
    while (index > 0 && (next[index - 1]?.atTick ?? 0) > event.atTick) index--;
    next.splice(index, 0, event);
    keyed.set(event.key, event);
    this.events = next;
    this.keyedFor = next;
    this.dirty = true;
  }

  /**
   * The events by key, kept beside the queue while only `schedule`, `cancel`
   * and `takeDueEvent` change it, and made again from the queue otherwise, so a
   * look for one key is not a walk of every timer in the zone (v0.7, D-271).
   */
  private keyedMap = new Map<string, ScheduledEvent>();
  private keyedFor: readonly ScheduledEvent[] | null = null;
  private keyed(): Map<string, ScheduledEvent> {
    if (this.keyedFor !== this.events) {
      const map = new Map<string, ScheduledEvent>();
      for (const event of this.events) if (!map.has(event.key)) map.set(event.key, event);
      this.keyedMap = map;
      this.keyedFor = this.events;
    }
    return this.keyedMap;
  }

  /** Takes out every timer of one cell, to be put back elsewhere with `putEvents`. */
  takeEventsAt(cell: { x: number; y: number; z: number }): ScheduledEvent[] {
    const here = (event: ScheduledEvent) =>
      event.x === cell.x && event.y === cell.y && event.z === cell.z;
    const taken = this.events.filter(here);
    if (taken.length === 0) return [];
    this.events = this.events.filter((event) => !here(event));
    this.dirty = true;
    return taken;
  }

  /** Puts timers back as they were, each at its own tick. */
  putEvents(events: readonly ScheduledEvent[]): void {
    if (events.length === 0) return;
    const next = this.events.filter((other) => !events.some((one) => one.key === other.key));
    for (const event of events) {
      let index = next.length;
      while (index > 0 && (next[index - 1]?.atTick ?? 0) > event.atTick) index--;
      next.splice(index, 0, event);
    }
    this.events = next;
    this.dirty = true;
  }

  cancel(key: string): void {
    const keyed = this.keyed();
    if (!keyed.has(key)) return;
    keyed.delete(key);
    this.events = this.events.filter((event) => event.key !== key);
    this.keyedFor = this.events;
    this.dirty = true;
  }

  hasEvent(key: string): boolean {
    return this.keyed().has(key);
  }

  /** Removes and returns the next event that is due, if there is one. */
  takeDueEvent(): ScheduledEvent | undefined {
    const first = this.events[0];
    if (!first || first.atTick > this.draft.tick) return undefined;
    const keyed = this.keyed();
    this.events = this.events.slice(1);
    if (keyed.get(first.key) === first) {
      keyed.delete(first.key);
      this.keyedFor = this.events;
    }
    this.dirty = true;
    return first;
  }

  // Blocks

  /** Sets or clears cells. Does not pop what stands on them: see `removeBlock` for that. */
  setBlocks(changes: readonly { x: number; y: number; z: number; block: string | null }[]): void {
    if (changes.length === 0) return;
    const table = this.draft.lookups.blockTable;
    for (const c of changes) {
      const before = districtTagsOf(this.blockDef(c.x, c.y, c.z));
      const after = districtTagsOf(
        c.block === null ? undefined : this.draft.lookups.blockDef(c.block),
      );
      if (before !== after) this.districtBlocks++;
    }
    this.grid = setBlocks(
      this.grid,
      changes.map((c) => ({
        x: c.x,
        y: c.y,
        z: c.z,
        block: c.block === null ? 0 : table.numberOf(c.block),
      })),
    );
    this.dirty = true;
    this.blocksChanged = true;
    for (const c of changes) {
      this.reshaped.push({ x: c.x, y: c.y, z: c.z });
      this.edited.add(cellKey(c.x, c.y, c.z));
      this.draft.out.push({ type: "block", zoneId: this.id, ...c });
      this.clearBreaking(cellKey(c.x, c.y, c.z));
      this.refreshIdle(c.x, c.y, c.z);
      this.refreshRipe(c.x, c.y, c.z);
    }
  }

  setBlock(x: number, y: number, z: number, block: string | null): void {
    this.setBlocks([{ x, y, z, block }]);
  }

  /**
   * Takes a block out of the world. A small thing standing on it pops with its
   * own drops, and leaves that lose their last log start to fade (6.4, 6.8).
   */
  removeBlock(x: number, y: number, z: number): void {
    const def = this.blockDef(x, y, z);
    if (!def) return;
    this.setBlock(x, y, z, null);
    const above = this.entity(x, y, z + 1);
    if (above) this.popEntity(above);
    if (def.tags.includes(LOG_TAG)) this.scheduleLeafChecks(x, y, z);
  }

  /**
   * Starts, keeps or stops the "left alone" timer of a block (idle farmland
   * settling back into dirt). It runs only while nothing stands on the block.
   */
  refreshIdle(x: number, y: number, z: number): void {
    const key = `idle:${cellKey(x, y, z)}`;
    const idle = this.blockDef(x, y, z)?.becomes?.idle;
    if (!idle || this.entity(x, y, z + 1)) {
      this.cancel(key);
    } else if (!this.hasEvent(key)) {
      this.schedule({ atTick: this.after(idle.sec), key, kind: "idle", x, y, z });
    }
  }

  /**
   * Starts or stops the timer of a block that ripens by itself (the leaves of
   * a resource tree, 6.6). The wait is drawn once, and is shorter near what the
   * tree likes, looked at when the timer starts.
   */
  refreshRipe(x: number, y: number, z: number): void {
    const key = `ripe:${cellKey(x, y, z)}`;
    const def = this.blockDef(x, y, z);
    const ripe = def?.becomes?.ripe;
    // Out of its season it rests, and starts again on the morning its season begins (6.6).
    const season = seasonOf(this.draft)?.id;
    if (!def || !ripe || (ripe.seasons && (!season || !ripe.seasons.includes(season)))) {
      this.cancel(key);
      return;
    }
    if (this.hasEvent(key)) return;
    const wait = this.draft.rng.int(ticks(ripe.minSec), ticks(ripe.maxSec));
    const likes = this.draft.lookups.likesOf(def.id);
    const factor = likes && this.tagNear(x, y, z, likes.near, likes.within) ? likes.factor : 1;
    const atTick = this.draft.tick + Math.max(1, Math.round(wait / factor));
    this.schedule({ atTick, key, kind: "ripen", x, y, z });
  }

  /** Whether a block or a tile entity with a tag is within `range` cells, on any layer in range. */
  tagNear(x: number, y: number, z: number, tag: string, range: number): boolean {
    for (let cz = z - range; cz <= z + range; cz++) {
      for (let cy = y - range; cy <= y + range; cy++) {
        for (let cx = x - range; cx <= x + range; cx++) {
          if (this.blockDef(cx, cy, cz)?.tags.includes(tag)) return true;
          const entity = this.entity(cx, cy, cz);
          if (entity && this.entityDef(entity)?.tags.includes(tag)) return true;
        }
      }
    }
    return false;
  }

  /** When an event is due, if it is scheduled. */
  eventTick(key: string): number | undefined {
    return this.keyed().get(key)?.atTick;
  }

  private scheduleLeafChecks(x: number, y: number, z: number): void {
    const rules = this.draft.balance.rules;
    const range = rules.leafLogRange;
    for (let cz = z - range; cz <= z + range; cz++) {
      for (let cy = y - range; cy <= y + range; cy++) {
        for (let cx = x - range; cx <= x + range; cx++) {
          if (!this.blockDef(cx, cy, cz)?.tags.includes(LEAVES_TAG)) continue;
          if (this.logNear(cx, cy, cz)) continue;
          const wait = this.draft.rng.int(
            ticks(rules.leafDecayMinSec),
            ticks(rules.leafDecayMaxSec),
          );
          this.schedule({
            atTick: this.draft.tick + wait,
            key: `leaf:${cellKey(cx, cy, cz)}`,
            kind: "leafDecay",
            x: cx,
            y: cy,
            z: cz,
          });
        }
      }
    }
  }

  /** True when a log is within range of a cell (largest of the three axis distances). */
  logNear(x: number, y: number, z: number): boolean {
    const range = this.draft.balance.rules.leafLogRange;
    for (let cz = z - range; cz <= z + range; cz++) {
      for (let cy = y - range; cy <= y + range; cy++) {
        for (let cx = x - range; cx <= x + range; cx++) {
          if (this.blockDef(cx, cy, cz)?.tags.includes(LOG_TAG)) return true;
        }
      }
    }
    return false;
  }

  // Tile entities

  /** Whether any district counts this piece, a banner included (v0.8, 5.8). */
  private countsForDistrict(entity: TileEntity | undefined): boolean {
    const def = entity && this.entityDef(entity);
    if (!def) return false;
    let kept = districtPieceDefs.get(def);
    if (kept === undefined) {
      kept =
        def.tags.includes("district_banner") ||
        DISTRICT_PIECE_COUNTS.some((count) =>
          "id" in count
            ? count.id === def.id
            : "tag" in count
              ? def.tags.includes(count.tag)
              : "component" in count
                ? def.components.some((c) => c.kind === count.component)
                : false,
        );
      districtPieceDefs.set(def, kept);
    }
    return kept;
  }

  /**
   * Adds a tile entity or replaces the one in its cell. Changes to what a
   * container holds are reported as `container`, so the host can keep them to
   * the players who have it open.
   */
  putEntity(entity: TileEntity, report: "tileEntity" | "container" = "tileEntity"): void {
    const { x, y, z } = entity;
    const before = this.entity(x, y, z);
    if (before?.def !== entity.def) {
      this.reshaped.push({ x, y, z });
      this.entityShapes++;
      if (this.countsForDistrict(before) || this.countsForDistrict(entity)) this.districtPieces++;
      if (this.isNectarPiece(before) || this.isNectarPiece(entity)) this.nectarShapes++;
    } else if (before.state.banner !== entity.state.banner) {
      // A banner's kind is what its district is made of (v0.8, 6.5).
      this.entityShapes++;
      this.districtPieces++;
    }
    this.edited.add(cellKey(x, y, z));
    this.writeEntity(cellKey(x, y, z), entity);
    this.dirty = true;
    if (report === "container") {
      this.draft.out.push({ type: "container", zoneId: this.id, x, y, z });
    } else {
      this.draft.out.push({ type: "tileEntity", zoneId: this.id, x, y, z, entity });
    }
    this.refreshIdle(x, y, z - 1);
  }

  removeEntity(x: number, y: number, z: number): void {
    const gone = this.entity(x, y, z);
    if (!gone) return;
    // A helper that lived in it is never lost: it waits on the ground.
    if (gone.state.helper) {
      this.spawnDrops(this.draft.stacksOf(gone.state.helper.id, 1), x + 0.5, y + 0.5, 2 * z);
    }
    this.writeEntity(cellKey(x, y, z), null);
    this.dirty = true;
    this.reshaped.push({ x, y, z });
    this.entityShapes++;
    if (this.countsForDistrict(gone)) this.districtPieces++;
    if (this.isNectarPiece(gone)) this.nectarShapes++;
    this.edited.add(cellKey(x, y, z));
    this.draft.out.push({ type: "tileEntity", zoneId: this.id, x, y, z, entity: null });
    const key = cellKey(x, y, z);
    this.cancel(`grow:${key}`);
    this.cancel(`acc:${key}`);
    this.cancel(`proc:${key}`);
    this.cancel(`gen:${key}`);
    this.cancel(`pot:${key}`);
    this.cancel(`nap:${key}`);
    this.cancel(`cook:${key}`);
    this.clearBreaking(key);
    this.refreshIdle(x, y, z - 1);
  }

  /**
   * Takes a tile entity out of the world whole, for a contraption that moves
   * it (v0.5, 6.3): its helper, timers and breaking stay with whoever lifts it.
   */
  liftEntity(x: number, y: number, z: number): void {
    const lifted = this.entity(x, y, z);
    if (!lifted) return;
    this.writeEntity(cellKey(x, y, z), null);
    this.dirty = true;
    this.reshaped.push({ x, y, z });
    this.entityShapes++;
    if (this.countsForDistrict(lifted)) this.districtPieces++;
    if (this.isNectarPiece(lifted)) this.nectarShapes++;
    this.edited.add(cellKey(x, y, z));
    this.draft.out.push({ type: "tileEntity", zoneId: this.id, x, y, z, entity: null });
    this.clearBreaking(cellKey(x, y, z));
    this.refreshIdle(x, y, z - 1);
  }

  /** What a tile entity gives when it is broken or harvested right now. */
  entityLoot(entity: TileEntity): { table: LootTable; source: string; ripe: boolean } {
    const def = this.entityDef(entity);
    const growable = componentOf(def, "growable");
    const species = growable ? this.draft.lookups.species(growable.species) : undefined;
    if (species?.kind === "crop") {
      const ripe = (entity.state.growable?.stage ?? 1) >= species.stages;
      return { table: ripe ? species.harvest : species.unripeDrops, source: species.id, ripe };
    }
    return { table: def?.breakable?.drops ?? EMPTY_LOOT, source: entity.def, ripe: false };
  }

  /**
   * Rolls what a broken tile entity gives. What it kept from the item it was
   * placed from (a craft's stars) goes back on that item (D-132).
   */
  entityDrops(entity: TileEntity, loot: { table: LootTable; source: string }): ItemStack[] {
    // A plant broken gives back its seeds with its genome (v0.8, 5.1).
    const stacks = markSeeds(
      this.draft,
      this.roll(loot.table, loot.source),
      loot.source,
      entity.state.growable?.genome,
    );
    const kept = entity.state.kept;
    if (!kept) return stacks;
    const own = this.entityDef(entity)?.breakable?.drops.rolls[0]?.item;
    const at = stacks.findIndex((stack) => stack.item === own && stack.count === 1);
    return at < 0
      ? stacks
      : stacks.map((stack, i) => (i === at ? { ...stack, inst: kept } : stack));
  }

  /** Removes a tile entity and leaves its drops on the ground. */
  popEntity(entity: TileEntity): void {
    const loot = this.entityLoot(entity);
    this.removeEntity(entity.x, entity.y, entity.z);
    this.spawnDrops(this.entityDrops(entity, loot), entity.x + 0.5, entity.y + 0.5, 2 * entity.z);
  }

  // Breaking progress

  setBreaking(key: string, progress: BreakProgress): void {
    const next = new Map(this.breaking);
    next.set(key, progress);
    this.breaking = next;
    this.dirty = true;
  }

  clearBreaking(key: string): void {
    if (!this.breaking.has(key)) return;
    const next = new Map(this.breaking);
    next.delete(key);
    this.breaking = next;
    this.dirty = true;
  }

  // Loot and drops

  /**
   * Rolls a loot table once. A roll with a pity count is sure to hit after
   * that many misses in a row, counted per world (6.9).
   */
  roll(table: LootTable, source: string, rng: Rng = this.draft.rng): ItemStack[] {
    const stacks: ItemStack[] = [];
    for (const roll of table.rolls) {
      if (roll.requires && !conditionHolds(this.draft, roll.requires)) continue;
      let hit: boolean;
      if (roll.pity === undefined) {
        hit = roll.chance >= 1 || rng.chance(roll.chance);
      } else {
        const key = `${source}>${roll.item}`;
        const misses = this.draft.pity[key] ?? 0;
        hit = misses >= roll.pity || rng.chance(roll.chance);
        this.draft.pity = { ...this.draft.pity, [key]: hit ? 0 : misses + 1 };
      }
      if (!hit) continue;
      const count = roll.min === roll.max ? roll.min : rng.int(roll.min, roll.max);
      // A crystal found rolls its stats, 1 to `crystals.found` each (v0.9, 5.3).
      if (this.draft.lookups.item(roll.item)?.tags.includes("crystal")) {
        const most = this.draft.balance.crystals.found;
        for (let i = 0; i < count; i++) {
          const crystal = {
            size: rng.int(1, most),
            purity: rng.int(1, most),
            collectivity: rng.int(1, most),
          };
          stacks.push({ item: roll.item, count: 1, inst: { crystal } });
        }
        continue;
      }
      stacks.push(...this.draft.stacksOf(roll.item, count));
    }
    return stacks;
  }

  /**
   * The highest walkable top in a column at or below `h + up` (half layers),
   * or null when the column has none there.
   */
  surface(x: number, y: number, h: number, up: number): number | null {
    const cx = Math.floor(x);
    const cy = Math.floor(y);
    for (let z = ZONE_LAYERS - 1; z >= 0; z--) {
      const top = this.view.walkableTop(cx, cy, z);
      if (top !== null && top <= h + up) return top;
    }
    return null;
  }

  /**
   * Puts items on the ground. They settle onto whatever is below, or hover
   * where they are over the void, and join a same-item drop close by (6.6).
   */
  spawnDrop(
    stack: ItemStack,
    x: number,
    y: number,
    h: number,
    heldFrom?: Drop["heldFrom"],
    owner?: string,
  ): void {
    if (stack.count < 1) return;
    const rules = this.draft.balance.drops;
    const rest = this.surface(x, y, h, 0) ?? h;
    const despawnAtTick = this.after(rules.despawnSec) + this.draft.owed;
    this.dirty = true;

    if (!heldFrom) {
      const index = this.drops.findIndex(
        (other) =>
          !other.heldFrom &&
          other.for === owner &&
          canMerge(other.stack, stack) &&
          Math.hypot(other.x - x, other.y - y) <= rules.mergeRadius &&
          Math.abs(other.h - rest) <= 2,
      );
      const other = this.drops[index];
      if (other) {
        const next = this.drops.slice();
        next[index] = {
          ...other,
          stack: { ...other.stack, count: other.stack.count + stack.count },
          despawnAtTick,
        };
        this.drops = next;
        return;
      }
    }

    const drop: Drop = {
      id: this.nextDropId,
      stack,
      x,
      y,
      h: rest,
      despawnAtTick,
      ...(heldFrom ? { heldFrom } : {}),
      ...(owner ? { for: owner } : {}),
    };
    this.nextDropId += 1;
    this.drops = [...this.drops, drop];
  }

  spawnDrops(stacks: readonly ItemStack[], x: number, y: number, h: number): void {
    for (const stack of stacks) this.spawnDrop(stack, x, y, h);
  }

  setDrops(drops: readonly Drop[]): void {
    this.drops = drops;
    this.dirty = true;
  }

  /**
   * Moves every timer that waits out a catch-up later by `by` ticks: events
   * that are not growth or a machine, drops, and things part-way broken.
   * `everything` moves growth and machines too, for a zone that was frozen.
   */
  pushLater(by: number, everything = false): void {
    const moved = this.events.map((event) =>
      LIVE_EVENTS.has(event.kind) && !everything ? event : { ...event, atTick: event.atTick + by },
    );
    // A stable sort keeps events of one tick in the order they were scheduled.
    this.events = moved
      .map((event, index) => ({ event, index }))
      .sort((a, b) => a.event.atTick - b.event.atTick || a.index - b.index)
      .map(({ event }) => event);
    this.drops = this.drops.map((drop) => ({
      ...drop,
      despawnAtTick: drop.despawnAtTick + by,
      ...(drop.heldFrom
        ? { heldFrom: { ...drop.heldFrom, untilTick: drop.heldFrom.untilTick + by } }
        : {}),
    }));
    const breaking = new Map<string, BreakProgress>();
    for (const [key, entry] of this.breaking) {
      breaking.set(key, { ...entry, lastTouchedTick: entry.lastTouchedTick + by });
    }
    this.breaking = breaking;
    this.dirty = true;
  }

  /** Removes and returns the first growth or machine event due by `tick`, if there is one. */
  takeLiveEvent(tick: number): ScheduledEvent | undefined {
    const index = this.events.findIndex((event) => LIVE_EVENTS.has(event.kind));
    const found = this.events[index];
    if (!found || found.atTick > tick) return undefined;
    const keyed = this.keyed();
    this.events = this.events.filter((_, at) => at !== index);
    if (keyed.get(found.key) === found) {
      keyed.delete(found.key);
      this.keyedFor = this.events;
    }
    this.dirty = true;
    return found;
  }

  /** When the next growth or machine event is due. */
  nextLiveTick(): number | undefined {
    return this.events.find((event) => LIVE_EVENTS.has(event.kind))?.atTick;
  }
}

/**
 * A whole world while one step is being worked out. Throwing a draft away
 * leaves the state it was made from exactly as it was, which is how a refused
 * action changes nothing.
 */
export class Draft {
  readonly lookups: GameLookups;
  readonly config: MoveConfig;
  /** What to tell clients about, in the order it happened. */
  readonly out: GameEvent[] = [];
  players: ReadonlyMap<string, Player>;
  pity: Readonly<Record<string, number>>;
  flags: Readonly<Record<string, true>>;
  counters: Readonly<Record<string, number>>;
  seen: Readonly<Record<string, readonly string[]>>;
  quests: Readonly<Record<string, QuestDone>>;
  progress: Readonly<Record<string, readonly number[]>>;
  clock: Clock;
  weather: Weather;
  daily: Readonly<Record<string, number>>;
  blooms: number;
  assist: boolean;
  filter: boolean;
  plots: Readonly<Record<string, PlotState>>;
  sleep: SleepState;
  villagers: Readonly<Record<string, Villager>>;
  /** The villagers as the step began, to tell whether any moved home (v0.8, 6.5). */
  get villagersBefore(): Readonly<Record<string, Villager>> {
    return this.base.villagers;
  }
  sold: Readonly<Record<string, number>>;
  unpaid: Readonly<Record<string, Payout>>;
  requests: Requests;
  projects: GameState["projects"];
  orders: GameState["orders"];
  animals: GameState["animals"];
  nextOrder: number;
  festival: GameState["festival"];
  rating: GameState["rating"];
  caravan: GameState["caravan"];
  sky: GameState["sky"];
  islands: GameState["islands"];
  drifting: GameState["drifting"];
  pins: GameState["pins"];
  /** Blueprints placed as ghosts (v0.6, 6.7). */
  ghosts: readonly Ghost[];
  /** Lasting rites (v0.9, 5.2). */
  rites: readonly Rite[];
  /** Golems (v0.9, 5.5). */
  golems: readonly Golem[];
  /** The world's brew book (v0.7, 3.1). */
  brewBook: BrewBook;
  /** Everything donated to the museum, by item id (v0.8, 3.1). */
  museum: readonly string[];
  /** The day the Eclipse Tonic was last drunk (v0.7, 5.4). */
  eclipseDay: number | undefined;
  /** Canopy buds opened (v0.7, 6.10). */
  buds: number;
  /** The day each wild hive was last scooped (v0.8, 5.3). */
  wildHives: Readonly<Record<string, number>>;
  gentleRain: GentleRain | undefined;
  seasonAreas: readonly SeasonArea[];
  /** The tick being worked out. Only a catch-up moves it within a step. */
  tick: number;
  /** While a catch-up runs: the tick it ends at. */
  catchUpEnd: number | null = null;
  /** While a catch-up runs: the tick it began at, so a villager's job knows the hour (6.7). */
  catchUpFrom: number | null = null;
  /** While a catch-up runs: what it did so far. */
  summary: {
    grown: Record<string, number>;
    trees: number;
    made: Record<string, number>;
    caught: Record<string, number>;
    rainMb: number;
  } | null = null;
  /** Set when something a quest can depend on changed without an event of its own. */
  almanacDirty = false;
  /** True for the step that moves time forward. */
  ticked = false;
  /** With a `missing` refusal: what a kitchen lacks (6.7). */
  missing: readonly CookNeed[] | null = null;
  private readonly zones = new Map<string, ZoneDraft>();
  /** Zones made during this step. */
  private readonly added = new Map<string, ZoneState>();
  /** Zones taken away during this step (a voyage that landed, a drift that left). */
  private readonly removed = new Set<string>();

  constructor(
    private readonly base: GameState,
    private readonly ctx: GameContext,
    tick: number,
  ) {
    this.tick = tick;
    this.lookups = gameLookups(ctx.content);
    this.config = moveConfig(ctx.balance);
    this.players = base.players;
    this.pity = base.pity;
    this.flags = base.flags;
    this.counters = base.counters;
    this.seen = base.seen;
    this.quests = base.quests;
    this.progress = base.progress;
    this.clock = base.clock;
    this.weather = base.weather;
    this.daily = base.daily;
    this.blooms = base.blooms;
    this.assist = base.assist;
    this.filter = base.filter;
    this.plots = base.plots;
    this.sleep = base.sleep;
    this.villagers = base.villagers;
    this.sold = base.sold;
    this.unpaid = base.unpaid;
    this.requests = base.requests;
    this.projects = base.projects;
    this.orders = base.orders;
    this.animals = base.animals;
    this.nextOrder = base.nextOrder;
    this.festival = base.festival;
    this.rating = base.rating;
    this.caravan = base.caravan;
    this.sky = base.sky;
    this.islands = base.islands;
    this.drifting = base.drifting;
    this.pins = base.pins;
    this.ghosts = base.ghosts ?? [];
    this.rites = base.rites ?? [];
    this.golems = base.golems ?? [];
    this.brewBook = base.brewBook ?? { known: [], hints: [] };
    this.museum = base.museum ?? [];
    this.eclipseDay = base.eclipseDay;
    this.buds = base.buds ?? 0;
    this.wildHives = base.wildHives ?? {};
    this.gentleRain = base.gentleRain;
    this.seasonAreas = base.seasonAreas ?? [];
  }

  /** Ticks of a catch-up still to come: how much later a waiting timer must start. */
  get owed(): number {
    return this.catchUpEnd === null ? 0 : Math.max(0, this.catchUpEnd - this.tick);
  }

  /** True while the weather is one that wets the ground. */
  get raining(): boolean {
    return this.lookups.weather(this.weather.today)?.wetsFarmland === true;
  }

  /** Notes something for the catch-up summary. Nothing outside a catch-up. */
  note(list: "grown" | "made" | "caught", id: string, by = 1): void {
    if (!this.summary || by <= 0) return;
    this.summary[list][id] = (this.summary[list][id] ?? 0) + by;
  }

  /** Adds to a world counter, under its kind and under the kind with the id. */
  count(kind: string, id: string, by = 1): void {
    if (by <= 0) return;
    const counters = this.ownCounters();
    const key = `${kind}:${id}`;
    counters[kind] = (counters[kind] ?? 0) + by;
    counters[key] = (counters[key] ?? 0) + by;
    this.almanacDirty = true;
  }

  /** Adds to one world counter by its whole key, and to nothing else. */
  tally(key: string, by = 1): void {
    if (by <= 0) return;
    const counters = this.ownCounters();
    counters[key] = (counters[key] ?? 0) + by;
    this.almanacDirty = true;
  }

  /**
   * The counters, copied once a step and then counted into in place: the world
   * keeps hundreds of them, and a copy per count made a banked hour slow (v0.8, 14).
   */
  private ownCounters(): Record<string, number> {
    if (!this.countersOwned) {
      this.counters = { ...this.counters };
      this.countersOwned = true;
    }
    return this.counters as Record<string, number>;
  }
  private countersOwned = false;

  /** Remembers that the world has seen a thing, once. */
  see(list: string, id: string): void {
    const known = this.seen[list] ?? [];
    if (known.includes(id)) return;
    this.seen = { ...this.seen, [list]: [...known, id] };
    this.almanacDirty = true;
  }

  get rng(): Rng {
    return this.ctx.rng;
  }

  get balance(): Balance {
    return this.ctx.balance;
  }

  get content(): GameContext["content"] {
    return this.ctx.content;
  }

  /** Adds a zone made during this step (a dungeon island docking). One already there is kept. */
  addZone(id: string, zone: ZoneState): void {
    if ((this.base.zones[id] && !this.removed.has(id)) || this.added.has(id)) return;
    this.removed.delete(id);
    this.zones.delete(id);
    this.added.set(id, zone);
  }

  /** Takes a zone away for good (v0.5, 3.2). Whoever is in it must be moved first. */
  removeZone(id: string): void {
    this.removed.add(id);
    this.added.delete(id);
    this.zones.delete(id);
  }

  zone(id: string): ZoneDraft | undefined {
    if (this.removed.has(id)) return undefined;
    let zone = this.zones.get(id);
    if (!zone) {
      const base = this.added.get(id) ?? this.base.zones[id];
      if (!base) return undefined;
      zone = new ZoneDraft(id, base, this);
      this.zones.set(id, zone);
    }
    return zone;
  }

  /** The zones this step has looked at or changed, in the fixed order. */
  touchedZones(): ZoneDraft[] {
    return [...this.zones.values()].sort((a, b) => a.id.localeCompare(b.id));
  }

  /** Zone ids in the one fixed order every rule uses. */
  zoneIds(): string[] {
    return [...new Set([...Object.keys(this.base.zones), ...this.added.keys()])]
      .filter((id) => !this.removed.has(id))
      .sort();
  }

  /** The zones that are not frozen, in the same order: only these tick (D-110). */
  liveZoneIds(): string[] {
    return this.zoneIds().filter((id) => this.zone(id)?.pausedAt === undefined);
  }

  player(profileId: string): Player | undefined {
    return this.players.get(profileId);
  }

  /** A player as the step began, to see what it changed. */
  playerBefore(profileId: string): Player | undefined {
    return this.base.players.get(profileId);
  }

  setPlayer(player: Player): void {
    const next = new Map(this.players);
    next.set(player.profileId, player);
    this.players = next;
  }

  removePlayer(profileId: string): void {
    const next = new Map(this.players);
    next.delete(profileId);
    this.players = next;
  }

  /** Players in a fixed order (by profile id), in one zone or in all of them. */
  sortedPlayers(zoneId?: string): Player[] {
    return [...this.players.values()]
      .filter((player) => zoneId === undefined || player.zoneId === zoneId)
      .sort((a, b) => (a.profileId < b.profileId ? -1 : a.profileId > b.profileId ? 1 : 0));
  }

  /** New stacks of an item. Nothing for an id that does not exist. */
  stacksOf(item: string, count: number): ItemStack[] {
    const def = this.lookups.item(item);
    return def && count > 0
      ? makeStacks(def, count, (tool) => freshTool(this.lookups, this.balance.tools, tool))
      : [];
  }

  /** Adds items to a player's inventory. Whatever does not fit lands at their feet. */
  give(profileId: string, stacks: readonly ItemStack[]): void {
    const player = this.player(profileId);
    if (!player || stacks.length === 0) return;
    const result = addStacks(player.inventory, stacks, this.lookups.item);
    if (result.slots !== player.inventory) {
      this.setPlayer({ ...player, inventory: result.slots });
      this.out.push({ type: "inventory", profileId });
    }
    const zone = this.zone(player.zoneId);
    for (const left of result.left) {
      zone?.spawnDrop(left, player.body.x, player.body.y, player.body.h);
    }
  }

  /**
   * A placement leaves its player's undo list once its cell changes, by
   * anyone (6.12). One made in this tick stays: the change was the placing.
   */
  private forgetEdited(): void {
    for (const player of this.sortedPlayers()) {
      if (player.placed.length === 0) continue;
      const kept = player.placed.filter((done) => {
        if (done.tick === this.tick) return true;
        const edited = this.zones.get(done.zoneId)?.edited;
        return !edited?.has(cellKey(done.x, done.y, done.z));
      });
      if (kept.length !== player.placed.length) this.setPlayer({ ...player, placed: kept });
    }
  }

  /** The state after this step. Players whose ground changed are re-seated (6.2). */
  finish(): GameState {
    let zones = this.base.zones;
    if (this.removed.size > 0) {
      zones = Object.fromEntries(Object.entries(zones).filter(([id]) => !this.removed.has(id)));
    }
    for (const [id, zone] of this.added) zones = { ...zones, [id]: zone };
    this.forgetEdited();
    for (const [id, zone] of this.zones) {
      if (zone.blocksChanged) {
        for (const player of this.sortedPlayers(id)) {
          const body = settleBody(player.body, zone.view, this.config);
          if (body !== player.body) this.setPlayer({ ...player, body });
        }
      }
      if (zone.dirty) zones = { ...zones, [id]: zone.toState() };
    }
    return {
      tick: this.tick,
      zones,
      players: this.players,
      pity: this.pity,
      flags: this.flags,
      counters: this.counters,
      seen: this.seen,
      quests: this.quests,
      progress: this.progress,
      clock: this.clock,
      weather: this.weather,
      daily: this.daily,
      blooms: this.blooms,
      assist: this.assist,
      filter: this.filter,
      plots: this.plots,
      sleep: this.sleep,
      villagers: this.villagers,
      sold: this.sold,
      unpaid: this.unpaid,
      requests: this.requests,
      projects: this.projects,
      orders: this.orders,
      animals: this.animals,
      nextOrder: this.nextOrder,
      festival: this.festival,
      rating: this.rating,
      caravan: this.caravan,
      sky: this.sky,
      islands: this.islands,
      drifting: this.drifting,
      pins: this.pins,
      ...(this.ghosts.length > 0 ? { ghosts: this.ghosts } : {}),
      ...(this.rites.length > 0 ? { rites: this.rites } : {}),
      ...(this.golems.length > 0 ? { golems: this.golems } : {}),
      ...(this.brewBook.known.length > 0 || this.brewBook.hints.length > 0
        ? { brewBook: this.brewBook }
        : {}),
      ...(this.eclipseDay !== undefined ? { eclipseDay: this.eclipseDay } : {}),
      ...(this.museum.length > 0 ? { museum: this.museum } : {}),
      ...(this.buds > 0 ? { buds: this.buds } : {}),
      ...(Object.keys(this.wildHives).length > 0 ? { wildHives: this.wildHives } : {}),
      ...(this.gentleRain ? { gentleRain: this.gentleRain } : {}),
      ...(this.seasonAreas.length > 0 ? { seasonAreas: this.seasonAreas } : {}),
    };
  }
}

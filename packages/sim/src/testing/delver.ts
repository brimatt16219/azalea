import {
  BEAM_WAYS,
  GROUND_Z,
  balance,
  columnOf,
  constellationDef,
  statueWay,
  traceBeam,
  type BeamCell,
  type BeamWay,
  type DungeonDef,
  type IslandDef,
  type PlacedRoom,
} from "@azalea/content";
import { roomAt, roomsOf } from "../game/dungeons";
import type { Creature, Player, ZoneState } from "../game/state";
import { blockAt } from "../world/grid";
import type { TileEntity } from "../world/tileEntities";
import { defs, type World } from "./game";

/**
 * A player who clears a dungeon by its own rules, for the scripted solo run
 * (docs/25-milestone-v0.4-spec.md, section 14 and build order 21): it steps
 * only where it could walk (solid ground, nothing standing in the way, a
 * door only when it is open), goes between floors only by a link, opens a
 * locked door only with a key the group holds, and does every room's work
 * with the game's own verbs. Like the rest of the solo run it does not walk
 * step by step: it stands at once on any cell its feet could reach.
 *
 * It fights with the weapons it carries, which attack by themselves, and a
 * scripted dodge rule: it rolls away whenever a creature's wind-up will land
 * within 2 tiles of it. It eats from its bag when a hit has left it below
 * half its health, and it keeps to light in a dark room by holding the
 * dungeon item (the Ember Lantern glows) or lighting a brazier.
 */

const FEET = 2 * GROUND_Z + 2;
const Z = GROUND_Z + 1;
const SIDES = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
] as const;

export interface DelveReport {
  /** Ticks spent in the dungeon. */
  ticks: number;
  rolls: number;
  /** Times the player was down (a solo player wakes at once, at the last rest). */
  downs: number;
  eaten: number;
  /** Rooms in the order they were first stood in. */
  rooms: string[];
}

interface DelverOptions {
  /** The dungeon item, once found: held to see in the dark and used on its puzzles. */
  item?: string;
  /** A full block put on plates, from the bag. */
  plateBlock?: string;
  /** The tool that breaks a cracked wall. */
  pickaxe?: string;
  /** Things in the bag that heal when eaten. */
  food?: readonly string[];
  /** How long one fight may take before the run stops, in ticks. */
  fightTicks?: number;
  /** A sling (v0.5): rings bells, grows sockets, plugs vents and opens gates locked for an item. */
  sling?: string;
  /** A lantern (v0.5): lights braziers, wakes moss, melts ice pillars. The item when left out. */
  lantern?: string;
  /** How many tiles of gap a glide crosses (the Gust Cloak worn, D-195); none when left out. */
  glide?: number;
  /** The island this map is the surface and dungeon of (v0.5): its landmarks are walked to. */
  island?: IslandDef;
  /** The grappling hook (v0.5, 5.8): over a wall to a chest walled in, and back out. */
  hook?: string;
  /** What may be set down when the bag is full and a hand must be empty (v0.7). None when left out. */
  spare?: (item: string) => boolean;
}

type Cell = readonly [number, number];
const key = (x: number, y: number) => `${x},${y}`;

export class Delver {
  readonly rooms: PlacedRoom[];
  readonly report: DelveReport = { ticks: 0, rolls: 0, downs: 0, eaten: 0, rooms: [] };
  private readonly used = new Set<string>();
  private readonly options: Required<DelverOptions>;
  /** Rooms this run need not walk into (a captive's cell, a room shut for good). */
  readonly skip = new Set<string>();

  constructor(
    readonly world: World,
    readonly who: string,
    readonly dungeon: DungeonDef,
    options: DelverOptions = {},
  ) {
    this.rooms = roomsOf(dungeon, defs);
    this.options = {
      item: options.item ?? "",
      plateBlock: options.plateBlock ?? "item.cobblestone",
      pickaxe: options.pickaxe ?? "item.stone_pickaxe",
      food: options.food ?? [],
      fightTicks: options.fightTicks ?? 20 * 240,
      sling: options.sling ?? "",
      lantern: options.lantern ?? options.item ?? "",
      glide: options.glide ?? 0,
      island: options.island ?? (undefined as unknown as IslandDef),
      hook: options.hook ?? "",
      spare: options.spare ?? (() => false),
    };
  }

  // What is where

  get me(): Player {
    return this.world.player(this.who);
  }

  zone(): ZoneState {
    const zone = this.world.state.zones[this.dungeon.template];
    if (!zone) throw new Error(`${this.dungeon.id} is not docked`);
    return zone;
  }

  private entity(x: number, y: number): TileEntity | undefined {
    return this.zone().tileEntities.get(`${x},${y},${Z}`);
  }

  /** Steps onto the nearest cell that can be stood on, if the feet are over none. */
  private offSinkingSand(): void {
    const x = Math.floor(this.me.body.x);
    const y = Math.floor(this.me.body.y);
    if (this.standable(x, y)) return;
    for (let r = 1; r <= 8; r++) {
      for (let dy = -r; dy <= r; dy++) {
        for (let dx = -r; dx <= r; dx++) {
          if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
          if (this.standable(x + dx, y + dy) && !this.shifting(x + dx, y + dy)) {
            this.standAt([x + dx, y + dy]);
            return;
          }
        }
      }
    }
  }

  private shifting(x: number, y: number): boolean {
    return this.role(this.entity(x, y)) === "shifting";
  }

  /** True when the zone has shifting sand, which can cut a way off for a moment. */
  private hasShiftingSand(): boolean {
    for (const entity of (
      this.world.state.zones[this.dungeon.template]?.tileEntities ?? new Map()
    ).values()) {
      if (this.role(entity) === "shifting") return true;
    }
    return false;
  }

  private role(entity: TileEntity | undefined): string | undefined {
    if (!entity) return undefined;
    const fixture = defs.tileEntityDef(entity.def)?.components.find((c) => c.kind === "fixture");
    return fixture?.kind === "fixture" ? fixture.role : undefined;
  }

  /** Whether feet can stand on a cell, as the movement rules see it. */
  private standable(x: number, y: number): boolean {
    const zone = this.zone();
    const ground = defs.blockTable.idOf(blockAt(zone.grid, x, y, GROUND_Z));
    if (!ground || !defs.blockDef(ground)?.solid) return false;
    if (blockAt(zone.grid, x, y, Z) !== 0) return false;
    const entity = this.entity(x, y);
    if (!entity || entity.state.door?.open) return true;
    return defs.tileEntityDef(entity.def)?.blocksMovement !== true;
  }

  /** Whether a cell's ground is ice (D-187): a step onto it slides on. */
  private icy(x: number, y: number): boolean {
    const ground = defs.blockTable.idOf(blockAt(this.zone().grid, x, y, GROUND_Z));
    return ground !== undefined && defs.blockDef(ground)?.slippery === true;
  }

  /** A cell of open sky: no ground under it and nothing standing in it. */
  private chasm(x: number, y: number): boolean {
    const zone = this.zone();
    return blockAt(zone.grid, x, y, GROUND_Z) === 0 && blockAt(zone.grid, x, y, Z) === 0;
  }

  /**
   * Where a step from a cell one way ends: on the next cell, or slid on over
   * ice to where the slide stops (D-187), or across a gap a glide crosses
   * (D-195). Undefined when the way is shut.
   */
  private stepFrom(cell: Cell, dx: number, dy: number): Cell | undefined {
    let next: Cell = [cell[0] + dx, cell[1] + dy];
    if (this.standable(...next)) {
      while (this.icy(...next) && this.standable(next[0] + dx, next[1] + dy)) {
        next = [next[0] + dx, next[1] + dy];
      }
      return next;
    }
    const glide = this.options.glide;
    if (glide <= 0 || !this.chasm(...next)) return undefined;
    for (let k = 2; k <= glide + 1; k++) {
      const there: Cell = [cell[0] + dx * k, cell[1] + dy * k];
      if (this.standable(...there)) return there;
      if (!this.chasm(...there)) return undefined;
    }
    return undefined;
  }

  /** The last reach worked out, kept while nothing in the zone has changed. */
  private reached?: {
    grid: unknown;
    entities: unknown;
    glide: number;
    cells: Map<string, Cell>;
  };

  /**
   * Every cell the player's feet can reach from where they stand. Kept while
   * the zone's blocks and pieces are the same and the player is still in it.
   */
  reach(): Map<string, Cell> {
    const { x, y } = this.me.body;
    const start: Cell = [Math.floor(x), Math.floor(y)];
    const zone = this.zone();
    const kept = this.reached;
    if (
      kept &&
      kept.grid === zone.grid &&
      kept.entities === zone.tileEntities &&
      kept.glide === this.options.glide &&
      kept.cells.has(key(...start))
    ) {
      return kept.cells;
    }
    const cells = this.walk(start);
    this.reached = {
      grid: zone.grid,
      entities: zone.tileEntities,
      glide: this.options.glide,
      cells,
    };
    return cells;
  }

  private walk(start: Cell): Map<string, Cell> {
    // Mid-glide or mid-ride the feet are over no cell to stand on: start from it, never keep it.
    const seen = new Map<string, Cell>(this.standable(...start) ? [[key(...start), start]] : []);
    const queue: Cell[] = [start];
    for (let at = 0; at < queue.length; at++) {
      const cell = queue[at] as Cell;
      for (const [dx, dy] of SIDES) {
        const next = this.stepFrom(cell, dx, dy);
        if (!next) continue;
        const k = key(...next);
        if (seen.has(k)) continue;
        seen.set(k, next);
        queue.push(next);
      }
    }
    return seen;
  }

  private roomOf(x: number, y: number): PlacedRoom | undefined {
    return roomAt(this.rooms, x, y);
  }

  private dungeonState() {
    const state = this.zone().dungeon;
    if (!state) throw new Error("no dungeon state");
    return state;
  }

  /** The pieces of a role in reach: standing beside a cell the feet can reach. */
  private piecesInReach(reach: Map<string, Cell>, roles: readonly string[]): TileEntity[] {
    const out: TileEntity[] = [];
    for (const entity of this.zone().tileEntities.values()) {
      if (entity.z !== Z) continue;
      const role = this.role(entity);
      if (!role || !roles.includes(role)) continue;
      if (this.besideIn(reach, entity.x, entity.y)) out.push(entity);
    }
    return out.sort((a, b) => a.y - b.y || a.x - b.x);
  }

  /** A reachable cell beside a cell (or the cell itself when it can be stood on). */
  private besideIn(reach: Map<string, Cell>, x: number, y: number): Cell | undefined {
    if (reach.has(key(x, y))) return [x, y];
    for (const [dx, dy] of SIDES) {
      const found = reach.get(key(x + dx, y + dy));
      if (found) return found;
    }
    return undefined;
  }

  // Moving and acting

  /** Stands on a reachable cell, facing a way. */
  standAt(cell: Cell, aim?: { dx: number; dy: number }): void {
    const body = { ...this.me.body, x: cell[0] + 0.5, y: cell[1] + 0.5, h: FEET, fallMs: 0 };
    this.world.patch(this.who, { body, ...(aim ? { aim } : {}) });
  }

  private act(intent: Parameters<World["act"]>[1]): string | undefined {
    return this.world.act(this.who, intent);
  }

  private tick(count = 1): void {
    for (let i = 0; i < count; i++) {
      this.world.tick(1);
      this.report.ticks += 1;
      if (this.me.combat.down) this.report.downs += 1;
    }
  }

  private hold(item: string): boolean {
    const inventory = [...this.me.inventory];
    const slot = inventory.findIndex((stack) => stack?.item === item);
    if (slot < 0) return false;
    if (slot !== 0) {
      const there = inventory[0] ?? null;
      inventory[0] = inventory[slot] ?? null;
      inventory[slot] = there;
    }
    this.world.patch(this.who, { inventory, selected: 0 });
    return true;
  }

  private activate(x: number, y: number): string | undefined {
    return this.act({ type: "interact", verb: "activate", x, y, z: Z });
  }

  // Fighting

  private creaturesAround(reach: Map<string, Cell>): Creature[] {
    const creatures = this.zone().combat?.creatures ?? [];
    return creatures.filter(
      // Bramble walls grow back: they are cut on the way, never fought down.
      (one) =>
        one.health > 0 &&
        defs.creature(one.def)?.brittle !== true &&
        this.besideIn(reach, Math.floor(one.x), Math.floor(one.y)),
    );
  }

  /** A creature's wind-up that will land within 2 tiles. */
  private threat(): { x: number; y: number } | undefined {
    const { x, y } = this.me.body;
    for (const one of this.zone().combat?.creatures ?? []) {
      if (one.health > 0 && one.windup && Math.hypot(one.windup.x - x, one.windup.y - y) < 2) {
        return one.windup;
      }
    }
    return undefined;
  }

  private dodgeFrom(at: { x: number; y: number }): void {
    const { x, y } = this.me.body;
    const away = (n: number) => (n > 0.2 ? 1 : n < -0.2 ? -1 : 0);
    let dx: -1 | 0 | 1 = away(x - at.x);
    let dy: -1 | 0 | 1 = away(y - at.y);
    if (dx === 0 && dy === 0) dx = 1;
    // Roll along open ground: a roll into a wall would go nowhere.
    if (!this.standable(Math.floor(x + dx), Math.floor(y + dy))) {
      [dx, dy] = dy === 0 ? [0, 1] : [1, 0];
    }
    const before = this.world.state.counters["dodged"] ?? 0;
    this.act({ type: "move", input: { dx, dy, leap: false, dodge: true, dtMs: 50 } });
    if ((this.world.state.counters["dodged"] ?? 0) > before) this.report.rolls += 1;
  }

  private eatIfHurt(): void {
    const max = maxHealth(this.me);
    if (this.me.health >= max / 2) return;
    for (const food of this.options.food) {
      const slot = this.me.inventory.findIndex((stack) => stack?.item === food);
      if (slot < 0) continue;
      const refused = this.act({ type: "useItem", slot });
      if (!refused) {
        this.report.eaten += 1;
        return;
      }
    }
  }

  /**
   * Fights what is awake around the player until it is all soothed: it
   * stands beside the nearest creature it can reach, rolls from wind-ups and
   * eats when hurt. In a dark room it holds the dungeon item for its glow.
   */
  fight(extra?: () => void): void {
    const from = this.report.ticks;
    for (;;) {
      const reach = this.reach();
      const foes = this.creaturesAround(reach);
      if (foes.length === 0) return;
      if (this.report.ticks - from > this.options.fightTicks) {
        const left = foes.map((one) => `${one.def} ${one.health}/${one.maxHealth}`).join(", ");
        const here = this.roomOf(Math.floor(this.me.body.x), Math.floor(this.me.body.y))?.def.id;
        const lit = this.me.inventory[this.me.selected]?.item ?? "nothing";
        throw new Error(
          `a fight in ${here} went on too long, holding ${lit}: ${left}; rooms ${this.report.rooms.join(" ")};` +
            ` soothed ${this.dungeonState().soothed.join(" ")}; awake ${(
              this.zone().combat?.creatures ?? []
            )
              .filter((one) => one.health > 0)
              .map((one) => `${one.def}@${one.x.toFixed(1)},${one.y.toFixed(1)}`)
              .join(" ")}`,
        );
      }
      const glow = this.options.lantern || this.options.item;
      if (glow) this.hold(glow);
      const { x, y } = this.me.body;
      const nearest = [...foes].sort(
        (a, b) => Math.hypot(a.x - x, a.y - y) - Math.hypot(b.x - x, b.y - y),
      )[0];
      if (!nearest) return;
      const threat = this.threat();
      if (threat) this.dodgeFrom(threat);
      else if (Math.hypot(nearest.x - x, nearest.y - y) > 1.5) {
        const spot = this.besideIn(reach, Math.floor(nearest.x), Math.floor(nearest.y));
        if (spot)
          this.standAt(spot, { dx: nearest.x - spot[0] - 0.5, dy: nearest.y - spot[1] - 0.5 });
      }
      // Face the nearest creature: a slash only reaches what is in its arc.
      const here = this.me.body;
      const d = Math.hypot(nearest.x - here.x, nearest.y - here.y);
      if (d > 0.01) {
        this.world.patch(this.who, {
          aim: { dx: (nearest.x - here.x) / d, dy: (nearest.y - here.y) / d },
        });
      }
      extra?.();
      this.traceOpenings(foes);
      this.eatIfHurt();
      this.tick();
    }
  }

  /** A boss that opens a constellation (the Fallen Star, D-370) has it traced while it is open. */
  private traceOpenings(foes: readonly Creature[]): void {
    const tick = this.world.state.tick;
    for (const foe of foes) {
      const open = foe.open;
      if (!open || open.untilTick <= tick) continue;
      const pairs = constellationDef(open.constellation)?.lines ?? [];
      this.act({ type: "trace", constellation: open.constellation, pairs, creature: foe.id });
    }
  }

  // The rooms' work

  /** Steps into every room in reach not yet stood in, and fights what comes out. */
  private visitRooms(reach: Map<string, Cell>): boolean {
    const byRoom = new Map<PlacedRoom, Cell[]>();
    for (const cell of reach.values()) {
      const room = this.roomOf(...cell);
      if (!room || this.report.rooms.includes(room.def.id)) continue;
      const list = byRoom.get(room) ?? [];
      list.push(cell);
      byRoom.set(room, list);
    }
    for (const room of this.rooms) {
      if (this.report.rooms.includes(room.def.id) || this.skip.has(room.def.id)) continue;
      const cells = byRoom.get(room) ?? [];
      if (cells.length === 0) continue;
      // Into the room, toward its middle.
      const mx = room.x + room.w / 2;
      const my = room.y + room.h / 2;
      cells.sort((a, b) => Math.hypot(a[0] - mx, a[1] - my) - Math.hypot(b[0] - mx, b[1] - my));
      const cell = cells[0];
      if (!cell) continue;
      this.standAt(cell);
      this.report.rooms.push(room.def.id);
      this.tick();
      this.fight(() => {
        this.mossback();
        this.updraft();
        this.pylons();
      });
      return true;
    }
    return false;
  }

  /**
   * A Keeper whose armor falls away for a hitter in an updraft (the Squall
   * Matron, D-195): with no updraft, a glide over a gap toward her, landing
   * in one. The weapons then hit while it lasts.
   */
  private updraft(): void {
    if (this.options.glide <= 0) return;
    const boss = (this.zone().combat?.creatures ?? []).find(
      (one) => one.health > 0 && defs.creature(one.def)?.armor?.unlessFoe === "status.updraft",
    );
    if (!boss || this.me.statuses.some((one) => one.id === "status.updraft")) return;
    if (this.threat()) return;
    let best: { from: Cell; dx: number; dy: number; d: number } | undefined;
    for (const cell of this.reach().values()) {
      for (const [dx, dy] of SIDES) {
        if (!this.chasm(cell[0] + dx, cell[1] + dy)) continue;
        const to = this.stepFrom(cell, dx, dy);
        if (!to) continue;
        const d = Math.hypot(to[0] + 0.5 - boss.x, to[1] + 0.5 - boss.y);
        if (!best || d < best.d) best = { from: cell, dx, dy, d };
      }
    }
    if (!best) return;
    this.standAt(best.from, { dx: best.dx, dy: best.dy });
    const input = {
      dx: best.dx as -1 | 0 | 1,
      dy: best.dy as -1 | 0 | 1,
      leap: false,
      dodge: false,
      dtMs: 50,
    };
    let glided = false;
    for (let i = 0; i < 60; i++) {
      this.act({ type: "move", input });
      this.tick();
      if (this.me.body.glide) glided = true;
      else if (glided) break;
    }
  }

  /** Old Mossback's armor drops on awake moss: wake the moss beside him with the item. */
  private mossback(): void {
    if (!this.options.lantern) return;
    const boss = (this.zone().combat?.creatures ?? []).find(
      (one) => one.health > 0 && defs.creature(one.def)?.armor !== undefined,
    );
    if (!boss) return;
    const zone = this.zone();
    for (const [dx, dy] of [[0, 0], ...SIDES] as const) {
      const cx = Math.floor(boss.x) + dx;
      const cy = Math.floor(boss.y) + dy;
      const moss = zone.tileEntities.get(`${cx},${cy},${Z}`);
      if (this.role(moss) === "moss" && moss?.state.fixture?.look !== "awake") {
        this.flame(cx, cy);
        return;
      }
    }
  }

  /** Uses the lantern at a piece from a reachable cell in line with it, within its range. */
  private flame(x: number, y: number): boolean {
    return this.shoot(this.options.lantern, x, y);
  }

  /**
   * Shoots an item that flies (a sling's seed, a lantern's flame) at a piece:
   * from a reachable cell in line with it, within its range, with nothing in
   * the way. `way` may ask for the shot to go one way (a socket grows its pad
   * beyond it, the way the seed flew).
   */
  private shoot(
    item: string,
    x: number,
    y: number,
    way?: (dx: number, dy: number) => boolean,
  ): boolean {
    if (!item || !this.hold(item)) return false;
    const reach = this.reach();
    const use = defs.item(item)?.use;
    const range = Math.floor(use?.kind === "lantern" || use?.kind === "sling" ? use.range : 4);
    for (let d = 1; d <= range; d++) {
      for (const [dx, dy] of SIDES) {
        if (way && !way(dx, dy)) continue;
        const cell = reach.get(key(x - dx * d, y - dy * d));
        if (!cell || !this.clearLine(cell, [x, y])) continue;
        this.standAt(cell, { dx, dy });
        return this.act({ type: "useItem", slot: 0 }) === undefined;
      }
    }
    return false;
  }

  /** Nothing solid between two cells in a straight line. */
  private clearLine(from: Cell, to: Cell): boolean {
    const dx = Math.sign(to[0] - from[0]);
    const dy = Math.sign(to[1] - from[1]);
    let [x, y] = [from[0] + dx, from[1] + dy];
    while (x !== to[0] || y !== to[1]) {
      if (blockAt(this.zone().grid, x, y, Z) !== 0) return false;
      const entity = this.entity(x, y);
      if (entity && defs.tileEntityDef(entity.def)?.blocksMovement && !entity.state.door?.open) {
        if (this.role(entity) !== "moss" && this.role(entity) !== "brazier") return false;
      }
      // A seed or a flame stops at the first piece that answers it.
      if (
        ["bell", "socket", "vent", "pod", "statue", "ice_pillar", "pylon", "socket_power"].includes(
          this.role(entity) ?? "",
        )
      )
        return false;
      x += dx;
      y += dy;
    }
    return true;
  }

  private openChests(reach: Map<string, Cell>): boolean {
    const solved = this.dungeonState().solved;
    for (const chest of this.piecesInReach(reach, ["chest"])) {
      if (chest.state.fixture?.look === "open") continue;
      const room = this.roomOf(chest.x, chest.y);
      const def = room?.def.chests?.find(
        (one) => room && one.at[0] === chest.x - room.x && one.at[1] === chest.y - room.y,
      );
      if (def?.afterPuzzle && room && !solved.includes(room.def.id)) continue;
      const spot = this.besideIn(reach, chest.x, chest.y);
      if (!spot) continue;
      this.standAt(spot);
      if (this.activate(chest.x, chest.y) === undefined) return true;
    }
    return false;
  }

  /** The highest solid layer of a column above the ground, if any. */
  private wallTop(x: number, y: number): number | undefined {
    let top: number | undefined;
    for (let z = Z; z < Z + 6; z++) {
      const id = defs.blockTable.idOf(blockAt(this.zone().grid, x, y, z));
      if (id && defs.blockDef(id)?.solid) top = z;
    }
    return top;
  }

  /**
   * Grapples onto a wall and walks off it the other way (5.8): a pull onto the
   * wall's top, then steps down. True once the feet are back on the ground.
   */
  private overWall(from: Cell, wall: Cell, dx: number, dy: number): boolean {
    const top = this.wallTop(...wall);
    if (top === undefined || !this.hold(this.options.hook)) return false;
    this.standAt(from, { dx, dy });
    if (
      this.act({ type: "interact", verb: "grapple", x: wall[0], y: wall[1], z: top }) !== undefined
    )
      return false;
    for (let i = 0; i < 40 && this.me.riding; i++) this.tick();
    for (let i = 0; i < 40 && this.me.body.h !== FEET; i++) {
      const input = {
        dx: dx as -1 | 0 | 1,
        dy: dy as -1 | 0 | 1,
        leap: false,
        dodge: false,
        dtMs: 50,
      };
      this.act({ type: "move", input });
      this.tick();
    }
    this.tick(2);
    return this.me.body.h === FEET;
  }

  /**
   * A chest walled in (the Ruins' Clock Tower): over the wall with the hook,
   * open it, and back over the same wall.
   */
  private grappleChests(reach: Map<string, Cell>): boolean {
    if (!this.options.hook) return false;
    const zone = this.zone();
    for (const chest of zone.tileEntities.values()) {
      if (chest.z !== Z || this.role(chest) !== "chest" || chest.state.fixture?.look === "open")
        continue;
      const room = this.roomOf(chest.x, chest.y);
      if (!room || !this.report.rooms.includes(room.def.id)) continue;
      if (this.besideIn(reach, chest.x, chest.y)) continue;
      // A chest that waits for its room's puzzle is behind a door the puzzle opens, not a wall.
      const def = room.def.chests?.find(
        (one) => one.at[0] === chest.x - room.x && one.at[1] === chest.y - room.y,
      );
      if (def?.afterPuzzle && !this.dungeonState().solved.includes(room.def.id)) continue;
      const k = `hook:${chest.x},${chest.y}`;
      if (this.used.has(k)) continue;
      for (const [dx, dy] of SIDES) {
        // The first wall out from the chest this way, and ground beyond it in reach.
        let wall: Cell | undefined;
        for (let d = 1; d <= 6 && !wall; d++) {
          const cell: Cell = [chest.x + dx * d, chest.y + dy * d];
          if (this.wallTop(...cell) !== undefined) wall = cell;
        }
        if (!wall) continue;
        const outside = [2, 3, 4]
          .map((d): Cell => [wall[0] + dx * d, wall[1] + dy * d])
          .find((cell) => reach.has(key(...cell)));
        if (!outside) continue;
        this.used.add(k);
        if (!this.overWall(outside, wall, -dx, -dy)) continue;
        const inside = this.reach();
        const spot = this.besideIn(inside, chest.x, chest.y);
        if (spot) {
          this.standAt(spot);
          this.activate(chest.x, chest.y);
        }
        // Back out the same way.
        const back = [1, 2]
          .map((d): Cell => [wall[0] - dx * d, wall[1] - dy * d])
          .find((cell) => inside.has(key(...cell)));
        if (back) this.overWall(back, wall, dx, dy);
        // Left on the wall top, step back down where we started.
        const { x, y } = this.me.body;
        if (!this.standable(Math.floor(x), Math.floor(y))) this.standAt(outside);
        return true;
      }
    }
    return false;
  }

  /** Touches what is worth touching once: benches to wake at, and the mural's stones. */
  private touch(reach: Map<string, Cell>): boolean {
    for (const piece of this.piecesInReach(reach, ["rest", "mural", "waystone"])) {
      const k = `touch:${piece.x},${piece.y}`;
      if (this.used.has(k)) continue;
      this.used.add(k);
      const spot = this.besideIn(reach, piece.x, piece.y);
      if (!spot) continue;
      this.standAt(spot);
      this.activate(piece.x, piece.y);
      return true;
    }
    return false;
  }

  private solvePuzzles(reach: Map<string, Cell>): boolean {
    const state = this.dungeonState();
    for (const room of this.rooms) {
      const puzzle = room.def.puzzle;
      if (!puzzle || state.solved.includes(room.def.id)) continue;
      if (!this.report.rooms.includes(room.def.id)) continue;
      const inRoom = (piece: TileEntity) => this.roomOf(piece.x, piece.y) === room;
      switch (puzzle.kind) {
        case "plates": {
          for (const plate of this.piecesInReach(reach, ["plate"]).filter(inRoom)) {
            if (plate.state.fixture?.block !== undefined) continue;
            const spot = this.besideIn(reach, plate.x, plate.y);
            if (!spot || !this.hold(this.options.plateBlock)) continue;
            this.standAt(spot);
            if (this.activate(plate.x, plate.y) === undefined) return true;
          }
          break;
        }
        case "braziers":
        case "moss": {
          const role = puzzle.kind === "braziers" ? "brazier" : "moss";
          const done = role === "brazier" ? "lit" : "awake";
          for (const piece of this.piecesInReach(reach, [role]).filter(inRoom)) {
            if (piece.state.fixture?.look === done) continue;
            if (this.flame(piece.x, piece.y)) {
              this.tick();
              return true;
            }
          }
          break;
        }
        case "vine": {
          const seed = puzzle.gives?.[0]?.item;
          for (const root of this.piecesInReach(reach, ["socket"]).filter(inRoom)) {
            if (root.state.fixture?.look === "grown" || !seed || !this.hold(seed)) continue;
            const spot = this.besideIn(reach, root.x, root.y);
            if (!spot) continue;
            this.standAt(spot);
            if (this.activate(root.x, root.y) === undefined) {
              this.tick();
              return true;
            }
          }
          break;
        }
        case "cracked": {
          for (let y = room.y; y < room.y + room.h; y++) {
            for (let x = room.x; x < room.x + room.w; x++) {
              const id = defs.blockTable.idOf(blockAt(this.zone().grid, x, y, Z));
              if (!id || !defs.blockDef(id)?.tags.includes("cracked")) continue;
              const spot = this.besideIn(reach, x, y);
              if (!spot) continue;
              this.standAt(spot);
              this.breakBlock(x, y, Z);
              return true;
            }
          }
          break;
        }
        case "trial": {
          for (const totem of this.piecesInReach(reach, ["totem"]).filter(inRoom)) {
            if (totem.state.fixture?.look !== null) continue;
            const spot = this.besideIn(reach, totem.x, totem.y);
            if (!spot) continue;
            this.standAt(spot);
            if (this.activate(totem.x, totem.y) !== undefined) continue;
            // Every wave until the last, staying in the room.
            for (
              let wave = 0;
              wave < 8 && !this.dungeonState().solved.includes(room.def.id);
              wave++
            ) {
              this.tick();
              this.fight();
            }
            return true;
          }
          break;
        }
        case "bells":
        case "vents": {
          const role = puzzle.kind === "bells" ? "bell" : "vent";
          for (const piece of this.piecesInReach(reach, [role]).filter(inRoom)) {
            if (piece.state.fixture?.look === (role === "bell" ? "rung" : "plugged")) continue;
            if (this.shoot(this.options.sling, piece.x, piece.y)) {
              this.tick();
              return true;
            }
          }
          break;
        }
        case "sockets": {
          for (const piece of this.piecesInReach(reach, ["socket"]).filter(inRoom)) {
            if (piece.state.fixture?.look === "grown") continue;
            // The pad grows over the gap beyond the socket, the way the seed flew.
            const beyond = (dx: number, dy: number) => this.chasm(piece.x + dx, piece.y + dy);
            if (this.shoot(this.options.sling, piece.x, piece.y, beyond)) {
              this.tick();
              return true;
            }
          }
          break;
        }
        case "thaw": {
          for (const piece of this.piecesInReach(reach, ["ice_pillar"]).filter(inRoom)) {
            if (piece.state.fixture?.look === "melted") continue;
            if (this.flame(piece.x, piece.y)) {
              this.tick();
              return true;
            }
          }
          break;
        }
        case "beam": {
          if (this.turnStatues(room, reach)) return true;
          break;
        }
        // Starwatch (v0.9, 5.8): valves set as the legend says, gears to their painted hour,
        // plates traced, and star sockets charged together with the Starbeam Lens.
        case "sap": {
          for (const valve of this.piecesInReach(reach, ["sap_valve"]).filter(inRoom)) {
            const open = valve.state.fixture?.look === "open";
            if (open === (this.column(room, valve)?.feeds === true)) continue;
            const spot = this.besideIn(reach, valve.x, valve.y);
            if (!spot || !this.emptyHand()) continue;
            this.standAt(spot);
            if (this.activate(valve.x, valve.y) === undefined) return true;
          }
          break;
        }
        case "clock": {
          for (const gear of this.piecesInReach(reach, ["gear"]).filter(inRoom)) {
            const want = this.column(room, gear)?.time ?? "n";
            if ((gear.state.fixture?.look ?? "n") === want) continue;
            const spot = this.besideIn(reach, gear.x, gear.y);
            if (!spot || !this.emptyHand()) continue;
            this.standAt(spot);
            if (this.activate(gear.x, gear.y) === undefined) return true;
          }
          break;
        }
        case "trace": {
          for (const plate of this.piecesInReach(reach, ["trace_plate"]).filter(inRoom)) {
            const constellation = this.column(room, plate)?.constellation;
            if (plate.state.fixture?.look === "traced" || !constellation) continue;
            const spot = this.besideIn(reach, plate.x, plate.y);
            if (!spot) continue;
            this.standAt(spot);
            const pairs = constellationDef(constellation)?.lines ?? [];
            const at = { x: plate.x, y: plate.y, z: plate.z };
            if (this.act({ type: "trace", constellation, pairs, ...at }) === undefined) return true;
          }
          break;
        }
        case "stars": {
          // Every socket charged at once: each shot in turn, while the first still holds.
          const sockets = this.piecesInReach(reach, ["star_socket"]).filter(inRoom);
          if (sockets.length === 0) break;
          let shot = false;
          for (const socket of sockets) {
            if (this.shoot(this.options.sling, socket.x, socket.y)) shot = true;
          }
          if (shot) {
            this.tick();
            return true;
          }
          break;
        }
        case "gust": {
          const vane = this.piecesInReach(reach, ["vane"]).find(inRoom);
          const spot = vane && this.besideIn(reach, vane.x, vane.y);
          if (!vane || !spot) break;
          const k = `vane:${room.def.id}`;
          const turns = this.turns.get(k) ?? 0;
          if (turns >= 4) break;
          this.turns.set(k, turns + 1);
          this.standAt(spot);
          if (this.activate(vane.x, vane.y) === undefined) {
            this.tick();
            return true;
          }
          break;
        }
        case "power": {
          // Cable from the room's own gift on every cell it lets us build in (D-224).
          if (this.build(room, reach, puzzle.gives?.[0]?.item ?? "", () => true)) return true;
          break;
        }
        case "logic": {
          if (this.wireLogic(room, reach, puzzle.gives ?? [])) return true;
          break;
        }
        case "cool": {
          // Every vent cooled at once, with the bucket the room hands out (D-193).
          const vents = this.piecesInReach(reach, ["cool_vent"])
            .filter(inRoom)
            .filter((vent) => vent.state.fixture?.look !== "cooled");
          const bucket = this.me.inventory.find((one) =>
            defs.item(one?.item ?? "")?.tags.includes("bucket_water"),
          )?.item;
          if (vents.length === 0 || !bucket || !this.hold(bucket)) break;
          let cooled = false;
          for (const vent of vents) {
            const spot = this.besideIn(reach, vent.x, vent.y);
            if (!spot) continue;
            this.standAt(spot);
            if (this.activate(vent.x, vent.y) === undefined) cooled = true;
          }
          if (cooled) {
            this.tick();
            return true;
          }
          break;
        }
        case "aspect": {
          if (this.openLocks(room, reach)) return true;
          break;
        }
        case "brew": {
          if (this.brewHere(room, reach, puzzle.recipe ?? "")) return true;
          break;
        }
        case "pollen": {
          if (this.pollenLocks(room, reach)) return true;
          break;
        }
        case "honey": {
          if (this.honeyDoors(room, reach)) return true;
          break;
        }
        case "cross": {
          if (this.growCross(room, reach)) return true;
          break;
        }
        default:
          break;
      }
    }
    return false;
  }

  /**
   * A pollen room of the Ark (5.15): the Bellows loaded at a bloom of a
   * lock's species and puffed at it, or, for a crossed species, at a bloom
   * of each of its parents in turn.
   */
  private pollenLocks(room: PlacedRoom, reach: Map<string, Cell>): boolean {
    const sling = this.options.sling;
    if (!sling) return false;
    const inRoom = (piece: TileEntity) => this.roomOf(piece.x, piece.y) === room;
    const blooms = this.piecesInReach(reach, ["pollen_source"]).filter(inRoom);
    const bloomOf = (species: string) =>
      blooms.find((one) => this.column(room, one)?.species === species);
    for (const lock of this.piecesInReach(reach, ["cross_lock"]).filter(inRoom)) {
      if (lock.state.fixture?.look === "open") continue;
      const want = this.column(room, lock)?.species;
      if (!want) continue;
      const own = bloomOf(want);
      const species = defs.species(want);
      const crosses = species && "crosses" in species ? (species.crosses ?? []) : [];
      const parents = crosses.find((cross) => bloomOf(cross.a) && bloomOf(cross.b));
      const loads = own ? [want] : parents ? [parents.a, parents.b] : [];
      let puffed = 0;
      for (const species of loads) {
        const bloom = bloomOf(species);
        const at = bloom && this.besideIn(reach, bloom.x, bloom.y);
        if (!bloom || !at || !this.hold(sling)) break;
        this.standAt(at);
        if (this.activate(bloom.x, bloom.y) !== undefined) break;
        if (this.shoot(sling, lock.x, lock.y)) puffed += 1;
      }
      if (puffed > 0) {
        this.tick();
        return true;
      }
    }
    return false;
  }

  /** A honey room of the Ark (5.15): one honey from its tap, held to every honey door. */
  private honeyDoors(room: PlacedRoom, reach: Map<string, Cell>): boolean {
    const inRoom = (piece: TileEntity) => this.roomOf(piece.x, piece.y) === room;
    const doors = this.piecesInReach(reach, ["honey_door"])
      .filter(inRoom)
      .filter((one) => !one.state.door?.open);
    if (doors.length === 0) return false;
    if (!this.me.inventory.some((one) => one?.item === "item.honey")) {
      const tap = this.piecesInReach(reach, ["honey_tap"]).find(inRoom);
      const at = tap && this.besideIn(reach, tap.x, tap.y);
      if (!tap || !at || !this.emptyHand()) return false;
      this.standAt(at);
      this.activate(tap.x, tap.y);
    }
    for (const door of doors) {
      const spot = this.besideIn(reach, door.x, door.y);
      if (!spot || !this.hold("item.honey")) continue;
      this.standAt(spot);
      if (this.activate(door.x, door.y) === undefined) return true;
    }
    return false;
  }

  /**
   * A cross room of the Ark (5.15): a seed of each parent of the room's
   * cross from its shelves, put in the old crop sticks, which sprout it.
   */
  private growCross(room: PlacedRoom, reach: Map<string, Cell>): boolean {
    const inRoom = (piece: TileEntity) => this.roomOf(piece.x, piece.y) === room;
    const sticks = this.piecesInReach(reach, ["cross"]).find(inRoom);
    const spot = sticks && this.besideIn(reach, sticks.x, sticks.y);
    if (!sticks || !spot || sticks.state.fixture?.look) return false;
    let put = 0;
    for (const shelf of this.piecesInReach(reach, ["reagent"]).filter(inRoom)) {
      const seed = this.column(room, shelf)?.gives;
      const at = this.besideIn(reach, shelf.x, shelf.y);
      if (!seed || !at) continue;
      if (!this.me.inventory.some((one) => one?.item === seed)) {
        if (!this.emptyHand()) return false;
        this.standAt(at);
        this.activate(shelf.x, shelf.y);
      }
      if (!this.hold(seed)) continue;
      this.standAt(spot);
      if (this.activate(sticks.x, sticks.y) === undefined) put += 1;
    }
    if (put === 0) return false;
    this.tick(20 * 8);
    return true;
  }

  /** What a piece of a room's map names: its aspect (a well, a lock) or what it gives (a shelf). */
  private column(room: PlacedRoom, piece: TileEntity) {
    const char = room.def.rows[piece.y - room.y]?.[piece.x - room.x];
    const column = char === undefined ? undefined : columnOf(room.def, char);
    return typeof column === "object" ? column : undefined;
  }

  /** Keeps a few slots free for what a room hands out, by setting down what the run can spare. */
  private makeRoom(): void {
    const free = () => this.me.inventory.filter((stack) => stack === null).length;
    while (free() < 3) {
      const slot = this.me.inventory.findIndex(
        (stack) => !!stack && this.options.spare(stack.item),
      );
      if (slot < 0) return;
      if (this.act({ type: "dropItem", slot, count: this.me.inventory[slot]?.count ?? 0 })) return;
    }
  }

  /** An empty hand: the first empty slot of the bag, selected. */
  private emptyHand(): boolean {
    let slot = this.me.inventory.findIndex((stack) => stack === null);
    if (slot < 0) {
      // A full bag: set down a stack the run can spare (it goes to the lost and found in time).
      slot = this.me.inventory.findIndex((stack) => !!stack && this.options.spare(stack.item));
      if (slot < 0) return false;
      this.act({ type: "dropItem", slot, count: this.me.inventory[slot]?.count ?? 0 });
    }
    this.world.patch(this.who, { selected: slot });
    return true;
  }

  /**
   * An aspect room (5.10): a lock of a well's aspect is opened by hand with
   * the phial the well gives; a compound's lock by two shots of the Phial
   * Sling, loaded at the wells of its parents.
   */
  private openLocks(room: PlacedRoom, reach: Map<string, Cell>): boolean {
    const inRoom = (piece: TileEntity) => this.roomOf(piece.x, piece.y) === room;
    const wells = this.piecesInReach(reach, ["jar_source"]).filter(inRoom);
    const wellOf = (aspect: string) =>
      wells.find((one) => this.column(room, one)?.aspect === aspect);
    for (const lock of this.piecesInReach(reach, ["aspect_lock"]).filter(inRoom)) {
      if (lock.state.fixture?.look === "open") continue;
      const want = this.column(room, lock)?.aspect;
      if (!want) continue;
      const phial = `item.phial_${want.slice("aspect.".length)}`;
      const well = wellOf(want);
      const spot = this.besideIn(reach, lock.x, lock.y);
      if (well && spot && !this.me.inventory.some((one) => one?.item === phial)) {
        const at = this.besideIn(reach, well.x, well.y);
        if (at && this.emptyHand()) {
          this.standAt(at);
          this.activate(well.x, well.y);
        }
      }
      if (spot && this.hold(phial)) {
        this.standAt(spot);
        if (this.activate(lock.x, lock.y) === undefined) return true;
      }
      // A compound: a shot of each parent, loaded at its well, close together.
      const parents = defs.aspect(want)?.parents ?? [];
      const sling = this.options.sling;
      if (parents.length !== 2 || !sling) continue;
      let shot = 0;
      for (const parent of parents) {
        const source = wellOf(parent);
        const at = source && this.besideIn(reach, source.x, source.y);
        if (!source || !at || !this.hold(sling)) break;
        this.standAt(at);
        if (this.activate(source.x, source.y) !== undefined) break;
        if (this.shoot(sling, lock.x, lock.y)) shot += 1;
      }
      if (shot > 0) {
        this.tick();
        return true;
      }
    }
    return false;
  }

  /**
   * A brew room (5.10): the room's recipe brewed in its cauldron from what
   * its shelves give (the base, each reagent in its order, three bottles),
   * stirred as it asks, and what it made taken out.
   */
  private brewHere(room: PlacedRoom, reach: Map<string, Cell>, recipeId: string): boolean {
    const recipe = defs.recipe(recipeId);
    const inRoom = (piece: TileEntity) => this.roomOf(piece.x, piece.y) === room;
    const cauldron = this.piecesInReach(reach, ["brew"]).find(inRoom);
    if (!recipe?.brew || !cauldron || cauldron.state.fixture?.look === "brewed") return false;
    const shelves = this.piecesInReach(reach, ["reagent"]).filter(inRoom);
    const gives = (shelf: TileEntity) => this.column(room, shelf)?.gives ?? "";
    const shelfFor = (ref: { item?: string; tag?: string }) =>
      shelves.find((shelf) =>
        ref.item
          ? gives(shelf) === ref.item
          : defs.item(gives(shelf))?.tags.includes(ref.tag ?? ""),
      );
    const wanted: { shelf: TileEntity; count: number }[] = [];
    for (const input of recipe.inputs) {
      const shelf = shelfFor(input.ref as { item?: string; tag?: string });
      if (!shelf) return false;
      wanted.push({ shelf, count: input.count });
    }
    const bottles = shelfFor({ item: "item.bottle" });
    if (!bottles) return false;
    wanted.push({ shelf: bottles, count: 3 });
    // Take each from its shelf, a reagent at a time.
    for (const { shelf, count } of wanted) {
      const at = this.besideIn(reach, shelf.x, shelf.y);
      if (!at || !this.emptyHand()) return false;
      this.standAt(at);
      for (let i = 0; i < count; i++) this.activate(shelf.x, shelf.y);
    }
    const spot = this.besideIn(reach, cauldron.x, cauldron.y);
    if (!spot) return false;
    this.standAt(spot);
    const put = (item: string, slot: number, count: number) => {
      const from = this.me.inventory.findIndex((stack) => stack?.item === item);
      if (from < 0) return;
      this.act({
        type: "moveItem",
        from: { c: "inv", slot: from },
        to: { c: "container", slot },
        count,
      });
    };
    this.act({ type: "interact", verb: "open", x: cauldron.x, y: cauldron.y, z: Z });
    wanted.forEach(({ shelf, count }, i) =>
      put(gives(shelf), i === wanted.length - 1 ? 5 : i, count),
    );
    this.act({ type: "containerClose" });
    for (let i = 0; i < recipe.brew.stirs; i++) {
      this.act({ type: "interact", verb: "work", x: cauldron.x, y: cauldron.y, z: Z });
    }
    this.tick(20 * balance.brewing.settleSec + 2);
    // What it made (and anything left) back into the bag.
    this.act({ type: "interact", verb: "open", x: cauldron.x, y: cauldron.y, z: Z });
    const slots = this.entity(cauldron.x, cauldron.y)?.state.container?.slots ?? [];
    slots.forEach((stack, slot) => {
      if (stack)
        this.act({
          type: "moveItem",
          from: { c: "container", slot },
          to: { c: "inv", slot: -1 },
          count: stack.count,
        });
    });
    this.act({ type: "containerClose" });
    return true;
  }

  /**
   * Lays `item` on the room's build cells that `which` picks and nothing
   * stands in yet, each from a reachable cell beside it. A facing is the way
   * a piece is set down (a gate's output). True when something was laid.
   */
  private build(
    room: PlacedRoom,
    reach: Map<string, Cell>,
    item: string,
    which: (x: number, y: number) => boolean,
    facing?: "n" | "e" | "s" | "w",
  ): boolean {
    let laid = false;
    for (const [bx, by] of room.def.build ?? []) {
      const x = room.x + bx;
      const y = room.y + by;
      if (!which(x, y) || this.entity(x, y)) continue;
      const slot = this.me.inventory.findIndex((one) => one?.item === item);
      const spot = this.besideIn(reach, x, y) ?? reach.get(key(x, y + 1));
      if (slot < 0 || !spot) continue;
      this.standAt(spot);
      if (
        this.act({ type: "place", slot, x, y, z: Z, ...(facing ? { facing } : {}) }) === undefined
      )
        laid = true;
    }
    return laid;
  }

  /**
   * A logic room (D-224): its gate goes on the build cell beside the logic
   * door, facing it, and its wire on the rows beside the gate's own line, from
   * each lever to the gate's sides. Then every lever is thrown.
   */
  private wireLogic(
    room: PlacedRoom,
    reach: Map<string, Cell>,
    gives: readonly { item: string; count: number }[],
  ): boolean {
    const door = this.piecesInReach(reach, ["logic_door"]).find(
      (one) => this.roomOf(one.x, one.y) === room,
    );
    const gate = gives.find((one) => one.item.endsWith("_gate"))?.item;
    const wire = gives.find((one) => one.item !== gate)?.item;
    if (!door || !gate || !wire) return false;
    const cells = (room.def.build ?? []).map(([bx, by]) => [room.x + bx, room.y + by] as const);
    let at: readonly [number, number] | undefined;
    let facing: "n" | "e" | "s" | "w" = "e";
    for (const [way, dx, dy] of [
      ["e", 1, 0],
      ["w", -1, 0],
      ["s", 0, 1],
      ["n", 0, -1],
    ] as const) {
      const found = cells.find(([x, y]) => x + dx === door.x && y + dy === door.y);
      if (found) {
        at = found;
        facing = way;
        break;
      }
    }
    if (!at) return false;
    const [gx, gy] = at;
    const across = facing === "e" || facing === "w";
    let laid = this.build(room, reach, gate, (x, y) => x === gx && y === gy, facing);
    laid = this.build(room, reach, wire, (x, y) => (across ? y !== gy : x !== gx)) || laid;
    const levers = [...this.zone().tileEntities.values()].filter(
      (one) => one.def === "te.works_lever" && this.roomOf(one.x, one.y) === room,
    );
    for (const lever of levers) {
      if ((lever.state.signal?.mem ?? 0) > 0) continue;
      const spot = this.besideIn(reach, lever.x, lever.y);
      if (!spot) continue;
      this.standAt(spot);
      if (
        this.act({ type: "interact", verb: "toggle", x: lever.x, y: lever.y, z: Z }) === undefined
      )
        laid = true;
    }
    if (laid) this.tick(20 * 3);
    return laid;
  }

  /**
   * A boss shielded by pylons (the Overseer, 6.11): the glove cuts the
   * pylons of its room one after another until enough are off at once.
   */
  private pylons(): void {
    if (!this.options.sling) return;
    const boss = (this.zone().combat?.creatures ?? []).find(
      (one) => one.health > 0 && defs.creature(one.def)?.shield,
    );
    const shield = boss ? defs.creature(boss.def)?.shield : undefined;
    if (!boss || !shield || this.threat()) return;
    const pieces = [...this.zone().tileEntities.values()].filter(
      (one) => this.role(one) === shield.role && this.roomOf(one.x, one.y)?.def.id === boss.room,
    );
    const off = pieces.filter((one) => one.state.fixture?.look === "off").length;
    if (off >= shield.down) return;
    const next = pieces.find((one) => one.state.fixture?.look !== "off");
    if (!next) return;
    // The Hive Mother's wards are quieted by smoke, loaded at a smoker in her room (5.15).
    const smoker = [...this.zone().tileEntities.values()].find(
      (one) => this.role(one) === "smoker" && this.roomOf(one.x, one.y)?.def.id === boss.room,
    );
    if (smoker) {
      const at = this.besideIn(this.reach(), smoker.x, smoker.y);
      const stack = this.me.inventory.find((one) => one?.item === this.options.sling);
      const loaded = stack?.inst && "loaded" in stack.inst ? stack.inst.loaded : undefined;
      if (loaded !== "smoke") {
        if (!at || !this.hold(this.options.sling)) return;
        this.standAt(at);
        if (this.activate(smoker.x, smoker.y) !== undefined) return;
      }
    }
    this.shoot(this.options.sling, next.x, next.y);
  }

  /** How often a piece has been turned, so a puzzle with no answer here is not turned forever. */
  private readonly turns = new Map<string, number>();

  /** What a beam meets in a cell of a room, as the sim reads it (D-184). */
  private beamCell(room: PlacedRoom, faces: Map<string, BeamWay>, x: number, y: number): BeamCell {
    if (x < room.x || y < room.y || x >= room.x + room.w || y >= room.y + room.h)
      return { kind: "stop" };
    const entity = this.entity(x, y);
    const role = this.role(entity);
    if (role === "statue") {
      return {
        kind: "statue",
        faces: faces.get(key(x, y)) ?? statueWay(entity?.state.fixture?.look),
      };
    }
    if (role === "crystal") return { kind: "crystal" };
    if (entity && defs.tileEntityDef(entity.def)?.blocksMovement && !entity.state.door?.open)
      return { kind: "stop" };
    const id = defs.blockTable.idOf(blockAt(this.zone().grid, x, y, Z));
    return id && defs.blockDef(id)?.solid ? { kind: "stop" } : { kind: "open" };
  }

  /**
   * The facings of a room's statues that light every crystal, found by
   * trying them all, then one turn of the first statue not yet facing its way.
   */
  private turnStatues(room: PlacedRoom, reach: Map<string, Cell>): boolean {
    const inRoom = (one: TileEntity) => this.roomOf(one.x, one.y) === room;
    const pieces = [...this.zone().tileEntities.values()].filter(
      (one) => one.z === Z && inRoom(one),
    );
    const statues = pieces.filter((one) => this.role(one) === "statue");
    const windows = pieces.filter((one) => this.role(one) === "beam");
    const crystals = pieces.filter((one) => this.role(one) === "crystal");
    let answer: Map<string, BeamWay> | undefined;
    const total = 4 ** statues.length;
    for (let n = 0; n < total && !answer; n++) {
      const faces = new Map<string, BeamWay>();
      statues.forEach((one, i) =>
        faces.set(key(one.x, one.y), BEAM_WAYS[Math.floor(n / 4 ** i) % 4] as BeamWay),
      );
      const lit = new Set<string>();
      for (const window of windows) {
        const trace = traceBeam([window.x, window.y], (x, y) => this.beamCell(room, faces, x, y));
        if (trace.lit) lit.add(key(...trace.lit));
      }
      if (crystals.every((one) => lit.has(key(one.x, one.y)))) answer = faces;
    }
    if (!answer) return false;
    for (const statue of statues) {
      const want = answer.get(key(statue.x, statue.y));
      if (statueWay(statue.state.fixture?.look) === want) continue;
      const spot = this.besideIn(reach, statue.x, statue.y);
      if (!spot) continue;
      this.standAt(spot);
      if (this.activate(statue.x, statue.y) === undefined) {
        this.tick();
        return true;
      }
    }
    return false;
  }

  /** Breaks a block with the pickaxe, as long as it takes. */
  private breakBlock(x: number, y: number, z: number): void {
    if (!this.hold(this.options.pickaxe))
      throw new Error(`no ${this.options.pickaxe} to break a cracked wall`);
    for (let layer = z + 1; layer >= z; layer--) {
      if (blockAt(this.zone().grid, x, y, layer) === 0) continue;
      const refused = this.act({ type: "breakStart", x, y, z: layer });
      if (refused) throw new Error(`breaking ${x},${y},${layer} was refused: ${refused}`);
      for (let i = 0; i < 20 * 30 && blockAt(this.zone().grid, x, y, layer) !== 0; i++) this.tick();
    }
    this.tick();
  }

  /** Opens a locked door in reach with a key of its floor, or the Keeper's door with his key. */
  private unlock(reach: Map<string, Cell>): boolean {
    const state = this.dungeonState();
    for (const door of this.piecesInReach(reach, ["door", "gate", "keeperDoor"])) {
      if (door.state.door?.open) continue;
      const lock = door.state.fixture?.lock;
      const room = this.roomOf(door.x, door.y);
      if (!room) continue;
      const can =
        (lock === "key" && (state.keys[room.floor] ?? 0) > 0) ||
        (lock === "keeper" && state.keeperKey);
      if (lock === "item" && this.options.sling && this.shoot(this.options.sling, door.x, door.y)) {
        this.tick();
        if (this.entity(door.x, door.y)?.state.door?.open) return true;
      }
      if (lock === "item" && this.flame(door.x, door.y)) {
        this.tick();
        if (this.entity(door.x, door.y)?.state.door?.open) return true;
      }
      if (!can) continue;
      const spot = this.besideIn(reach, door.x, door.y);
      if (!spot) continue;
      this.standAt(spot);
      if (this.activate(door.x, door.y) === undefined) return true;
    }
    return false;
  }

  /** A bramble wall in reach: the weapons cut it, then the way is open for a while. */
  private cutBrambles(): boolean {
    const reach = this.reach();
    for (const wall of this.piecesInReach(reach, ["bramble"])) {
      if (wall.state.door?.open) continue;
      // Only a wall that leads somewhere new is worth the cut.
      const beyond = SIDES.some(([dx, dy]) => {
        const cx = wall.x + dx;
        const cy = wall.y + dy;
        return this.standable(cx, cy) && !reach.has(key(cx, cy));
      });
      if (!beyond) continue;
      const spot = this.besideIn(reach, wall.x, wall.y);
      if (!spot) continue;
      // The lantern burns it at once; a weapon takes a few hits.
      if (this.flame(wall.x, wall.y)) {
        this.tick();
      } else {
        this.standAt(spot, { dx: wall.x - spot[0], dy: wall.y - spot[1] });
        for (let i = 0; i < 20 * 20 && !this.entity(wall.x, wall.y)?.state.door?.open; i++)
          this.tick();
      }
      if (!this.entity(wall.x, wall.y)?.state.door?.open) continue;
      // Through it at once, before it grows back.
      this.standAt([wall.x, wall.y]);
      const next = SIDES.map(([dx, dy]) => [wall.x + dx, wall.y + dy] as const).find(
        ([cx, cy]) => this.standable(cx, cy) && !reach.has(key(cx, cy)),
      );
      if (next) this.standAt(next);
      this.tick();
      return true;
    }
    return false;
  }

  /** Walks to an island's landmarks not yet found (v0.5, 5.6): each counts once stood near. */
  private landmarks(reach: Map<string, Cell>): boolean {
    const island = this.options.island;
    if (!island) return false;
    const found = new Set(this.world.state.islands[island.id]?.found ?? []);
    for (const mark of island.landmarks) {
      const k = `landmark:${mark.id}`;
      if (found.has(k) || this.used.has(k)) continue;
      const [mx, my] = mark.at;
      const near = [...reach.values()]
        .filter(([x, y]) => Math.hypot(x + 0.5 - (mx + 0.5), y + 0.5 - (my + 0.5)) <= mark.radius)
        .sort((a, b) => Math.hypot(a[0] - mx, a[1] - my) - Math.hypot(b[0] - mx, b[1] - my))[0];
      if (!near) continue;
      this.used.add(k);
      this.standAt(near);
      this.tick(21);
      return true;
    }
    return false;
  }

  /**
   * Rides the one open wind vent of a solved vent room over its gap (5.12),
   * when that leads somewhere new. A vent left open that leads nowhere new is
   * plugged and another unplugged: a solved room stays solved.
   */
  private rideVents(reach: Map<string, Cell>): boolean {
    const solved = this.dungeonState().solved;
    for (const room of this.rooms) {
      if (room.def.puzzle?.kind !== "vents" || !solved.includes(room.def.id)) continue;
      const vents = [...this.zone().tileEntities.values()].filter(
        (one) => one.z === Z && this.role(one) === "vent" && this.roomOf(one.x, one.y) === room,
      );
      for (const vent of vents) {
        const k = `vent:${vent.x},${vent.y}`;
        const times = this.turns.get(k) ?? 0;
        if (times >= 3 || !reach.has(key(vent.x, vent.y))) continue;
        this.turns.set(k, times + 1);
        // Only this one open.
        for (const other of vents) {
          const now = this.entity(other.x, other.y);
          const plugged = now?.state.fixture?.look === "plugged";
          const want = other !== vent;
          if (plugged !== want && !this.shoot(this.options.sling, other.x, other.y)) return false;
        }
        this.standAt([vent.x, vent.y]);
        this.tick(2);
        const at: Cell = [Math.floor(this.me.body.x), Math.floor(this.me.body.y)];
        if (!reach.has(key(...at))) return true;
      }
    }
    return false;
  }

  /**
   * Across a gap too wide to walk or glide, with the hook (5.8): the ground on
   * the far side is pulled to, when it is somewhere new and within the line.
   */
  private grappleGaps(reach: Map<string, Cell>): boolean {
    if (!this.options.hook) return false;
    const use = defs.item(this.options.hook)?.use;
    const range = use?.kind === "grapple" ? Math.floor(use.range) : 8;
    for (const cell of reach.values()) {
      for (const [dx, dy] of SIDES) {
        if (!this.chasm(cell[0] + dx, cell[1] + dy)) continue;
        for (let d = 2; d <= range; d++) {
          const there: Cell = [cell[0] + dx * d, cell[1] + dy * d];
          if (this.chasm(...there)) continue;
          const k = `gap:${key(...cell)}:${key(...there)}`;
          const times = this.turns.get(k) ?? 0;
          if (this.standable(...there) && !reach.has(key(...there)) && times < 3) {
            this.turns.set(k, times + 1);
            if (!this.hold(this.options.hook)) return false;
            this.standAt(cell, { dx, dy });
            const pulled = this.act({
              type: "interact",
              verb: "grapple",
              x: there[0],
              y: there[1],
              z: GROUND_Z,
            });
            if (pulled !== undefined) break;
            for (let i = 0; i < 60 && this.me.riding; i++) this.tick();
            this.tick();
            return true;
          }
          break;
        }
      }
    }
    return false;
  }

  /** Bounces off a bounce cap in reach (5.6) when the landing is somewhere new. */
  private bounceCaps(reach: Map<string, Cell>): boolean {
    for (const cap of this.piecesInReach(reach, ["bounce"])) {
      for (const [dx, dy] of SIDES) {
        const k = `bounce:${cap.x},${cap.y},${dx},${dy}`;
        if (this.used.has(k)) continue;
        this.used.add(k);
        const from = reach.get(key(cap.x - dx, cap.y - dy));
        if (!from) continue;
        this.standAt(from, { dx, dy });
        if (this.activate(cap.x, cap.y) !== undefined) continue;
        this.tick(20);
        const at: Cell = [Math.floor(this.me.body.x), Math.floor(this.me.body.y)];
        if (!reach.has(key(...at))) return true;
      }
    }
    return false;
  }

  /** Goes by a link in reach that leads somewhere not yet stood in. */
  private takeLink(reach: Map<string, Cell>): boolean {
    for (const link of this.piecesInReach(reach, ["link"])) {
      const to = link.state.link?.to;
      if (!to || to.zoneId !== this.dungeon.template) continue;
      const there = this.roomOf(Math.floor(to.x), Math.floor(to.y));
      if (!there || this.report.rooms.includes(there.def.id)) continue;
      const k = `link:${link.x},${link.y}`;
      if (this.used.has(k)) continue;
      const spot = this.besideIn(reach, link.x, link.y);
      if (!spot) continue;
      this.standAt(spot);
      if (
        this.act({ type: "interact", verb: "travel", x: link.x, y: link.y, z: Z }) === undefined
      ) {
        this.used.add(k);
        this.tick();
        return true;
      }
    }
    return false;
  }

  /**
   * Back down after waking on a floor above (a downed player wakes at a rest
   * room or the dock): any link in reach to a deeper floor, used or not.
   */
  private goDeeper(reach: Map<string, Cell>): boolean {
    const depth = (x: number, y: number) => {
      const floor = this.roomOf(x, y)?.floor;
      return this.dungeon.floors.findIndex((one) => one.id === floor);
    };
    const here = depth(Math.floor(this.me.body.x), Math.floor(this.me.body.y));
    for (const link of this.piecesInReach(reach, ["link"])) {
      const to = link.state.link?.to;
      if (!to || to.zoneId !== this.dungeon.template) continue;
      if (depth(Math.floor(to.x), Math.floor(to.y)) <= here) continue;
      const spot = this.besideIn(reach, link.x, link.y);
      if (!spot) continue;
      this.standAt(spot);
      if (
        this.act({ type: "interact", verb: "travel", x: link.x, y: link.y, z: Z }) === undefined
      ) {
        this.tick();
        return true;
      }
    }
    return false;
  }

  /**
   * Back to a floor that still has a chest shut (one walled in, say), by any
   * link in reach that goes there, each at most twice.
   */
  private goBack(reach: Map<string, Cell>): boolean {
    const floorOf = (x: number, y: number) => this.roomOf(x, y)?.floor;
    const here = floorOf(Math.floor(this.me.body.x), Math.floor(this.me.body.y));
    const wanted = new Set<string>();
    for (const chest of this.zone().tileEntities.values()) {
      if (chest.z !== Z || this.role(chest) !== "chest" || chest.state.fixture?.look === "open")
        continue;
      const floor = floorOf(chest.x, chest.y);
      if (floor && floor !== here && !this.used.has(`hook:${chest.x},${chest.y}`))
        wanted.add(floor);
    }
    if (wanted.size === 0) return false;
    const order = this.dungeon.floors.map((one) => one.id);
    for (const link of this.piecesInReach(reach, ["link"])) {
      const to = link.state.link?.to;
      if (!to || to.zoneId !== this.dungeon.template) continue;
      const there = floorOf(Math.floor(to.x), Math.floor(to.y));
      if (!there || there === here) continue;
      // Toward a wanted floor: the link's floor is one, or lies between here and one.
      const toward = [...wanted].some((floor) => {
        const [a, b, c] = [order.indexOf(here ?? ""), order.indexOf(there), order.indexOf(floor)];
        return there === floor || (b - a) * (c - a) > 0;
      });
      const k = `back:${link.x},${link.y}`;
      const times = this.turns.get(k) ?? 0;
      if (!toward || times >= 2) continue;
      const spot = this.besideIn(reach, link.x, link.y);
      if (!spot) continue;
      this.turns.set(k, times + 1);
      this.standAt(spot);
      if (
        this.act({ type: "interact", verb: "travel", x: link.x, y: link.y, z: Z }) === undefined
      ) {
        this.tick();
        return true;
      }
    }
    return false;
  }

  /**
   * Plays the dungeon until `done` holds: each turn it does the first thing it
   * can, in the order a player would. Stops with what it saw when nothing is
   * left to do.
   */
  run(done: () => boolean, maxTurns = 2000): DelveReport {
    let waits = 0;
    for (let turn = 0; turn < maxTurns; turn++) {
      if (done()) return this.report;
      if (this.me.zoneId !== this.dungeon.template) throw new Error("left the dungeon");
      // Down: wait to wake (at a rest room, or where a friend helps).
      for (let i = 0; i < 20 * 60 && this.me.combat.down; i++) this.tick();
      this.fight(() => {
        this.mossback();
        this.updraft();
        this.pylons();
      });
      this.makeRoom();
      const reach = this.reach();
      const did =
        this.visitRooms(reach) ||
        this.openChests(reach) ||
        this.grappleChests(reach) ||
        this.solvePuzzles(reach) ||
        this.unlock(reach) ||
        this.cutBrambles() ||
        this.takeLink(reach) ||
        this.touch(reach) ||
        this.landmarks(reach) ||
        this.rideVents(reach) ||
        this.bounceCaps(reach) ||
        this.grappleGaps(reach) ||
        this.goDeeper(reach) ||
        this.goBack(reach);
      // Shifting sand (D-183) comes back up: a player waits a breath and looks again.
      if (!did && waits < 4 && this.hasShiftingSand()) {
        waits += 1;
        // Left standing where sand sank (a step the delver set down, not walked),
        // it steps onto the nearest ground as a player would have.
        this.offSinkingSand();
        // Wait for the sand to rise, so a whole crossing fits before it sinks again.
        const rules = balance.dungeon;
        const period = Math.round(
          (rules.shiftUpSec + rules.shiftDownSec) * (balance.time.ticksPerHour / 60),
        );
        this.tick(period - (this.world.state.tick % period) + 1);
        continue;
      }
      if (did) waits = 0;
      if (!did) {
        const state = this.dungeonState();
        const shut = this.piecesInReach(reach, ["door", "gate", "keeperDoor", "bramble"])
          .filter((one) => !one.state.door?.open)
          .map(
            (one) =>
              `${this.role(one)} ${one.state.fixture?.lock ?? "-"} at ${one.x},${one.y} (${this.roomOf(one.x, one.y)?.def.id})`,
          );
        throw new Error(
          `nothing left to do in ${this.roomOf(Math.floor(this.me.body.x), Math.floor(this.me.body.y))?.def.id}:` +
            ` keys ${JSON.stringify(state.keys)}, solved ${state.solved.join(" ")},` +
            ` rooms ${this.report.rooms.join(" ")}; shut in reach: ${shut.join("; ")};` +
            ` soothed ${state.soothed.join(" ")}, keeper's key ${state.keeperKey ? "yes" : "no"};` +
            ` links in reach: ${this.piecesInReach(reach, ["link"])
              .map((one) => `${one.def} ${one.x},${one.y} to ${JSON.stringify(one.state.link?.to)}`)
              .join("; ")}`,
        );
      }
      this.tick();
    }
    throw new Error("the dungeon took too many turns");
  }
}

/** Full health for a character, from their hearts. */
function maxHealth(player: Player): number {
  return player.maxHearts * balance.character.hpPerHeart;
}

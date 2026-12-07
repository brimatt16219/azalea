import { GROUND_Z, balance, type DungeonDef, type PlacedRoom } from "@azalea/content";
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
}

type Cell = readonly [number, number];
const key = (x: number, y: number) => `${x},${y}`;

export class Delver {
  readonly rooms: PlacedRoom[];
  readonly report: DelveReport = { ticks: 0, rolls: 0, downs: 0, eaten: 0, rooms: [] };
  private readonly used = new Set<string>();
  private readonly options: Required<DelverOptions>;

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

  /** Every cell the player's feet can reach from where they stand, and the cell itself first. */
  reach(): Map<string, Cell> {
    const { x, y } = this.me.body;
    const start: Cell = [Math.floor(x), Math.floor(y)];
    const seen = new Map<string, Cell>([[key(...start), start]]);
    const queue: Cell[] = [start];
    while (queue.length > 0) {
      const cell = queue.shift();
      if (!cell) break;
      for (const [dx, dy] of SIDES) {
        const next: Cell = [cell[0] + dx, cell[1] + dy];
        const k = key(...next);
        if (seen.has(k) || !this.standable(...next)) continue;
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
      if (!this.act({ type: "useItem", slot })) {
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
      if (this.options.item) this.hold(this.options.item);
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
      this.eatIfHurt();
      this.tick();
    }
  }

  // The rooms' work

  /** Steps into every room in reach not yet stood in, and fights what comes out. */
  private visitRooms(reach: Map<string, Cell>): boolean {
    for (const room of this.rooms) {
      if (this.report.rooms.includes(room.def.id)) continue;
      const cells = [...reach.values()].filter(([x, y]) => this.roomOf(x, y) === room);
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
      this.fight(() => this.mossback());
      return true;
    }
    return false;
  }

  /** Old Mossback's armor drops on awake moss: wake the moss beside him with the item. */
  private mossback(): void {
    if (!this.options.item) return;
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

  /** Uses the dungeon item at a piece from a reachable cell in line with it, within its range. */
  private flame(x: number, y: number): boolean {
    if (!this.options.item || !this.hold(this.options.item)) return false;
    const reach = this.reach();
    const use = defs.item(this.options.item)?.use;
    const range = Math.floor(use?.kind === "lantern" ? use.range : 4);
    for (let d = 1; d <= range; d++) {
      for (const [dx, dy] of SIDES) {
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

  /** Touches what is worth touching once: benches to wake at, and the mural's stones. */
  private touch(reach: Map<string, Cell>): boolean {
    for (const piece of this.piecesInReach(reach, ["rest", "mural"])) {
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
        default:
          break;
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
   * Plays the dungeon until `done` holds: each turn it does the first thing it
   * can, in the order a player would. Stops with what it saw when nothing is
   * left to do.
   */
  run(done: () => boolean, maxTurns = 2000): DelveReport {
    for (let turn = 0; turn < maxTurns; turn++) {
      if (done()) return this.report;
      if (this.me.zoneId !== this.dungeon.template) throw new Error("left the dungeon");
      this.fight(() => this.mossback());
      const reach = this.reach();
      const did =
        this.visitRooms(reach) ||
        this.openChests(reach) ||
        this.solvePuzzles(reach) ||
        this.unlock(reach) ||
        this.cutBrambles() ||
        this.takeLink(reach) ||
        this.touch(reach) ||
        this.goDeeper(reach);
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
            ` soothed ${state.soothed.join(" ")}, keeper's key ${state.keeperKey ? "yes" : "no"}`,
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

import { BEAM_WAYS, traceBeam, type BeamCell, type BeamWay } from "./beam";
import { blownDoors, type GustCell } from "./gust";
import {
  ITEM_PUZZLES,
  SCREEN,
  type DoorLock,
  type DungeonDef,
  type FixtureRole,
  type RoomColumn,
  type RoomDef,
  type Side,
} from "./schema";

/**
 * Reading and checking a dungeon map (D-106, 5.12). Pure: the validator uses
 * it to prove a map can be finished, and the host (PR 7) to build the zone.
 */

/** What a cell of a room is, as far as walking goes. */
export type CellKind = "ground" | "wall" | "chasm";

export interface MapLookups {
  room: (id: string) => RoomDef | undefined;
  /** The fixture role of a tile entity, if it is a dungeon piece. */
  role: (te: string) => FixtureRole | undefined;
  /** Whether a tile entity is in the way of walking. */
  blocksMovement: (te: string) => boolean;
  /**
   * For a biome island's map (v0.5, 5.6): whether a tile entity is a sky-boat
   * dock. An island is reached by boat, so its dock room holds a dock where
   * another map's holds the gangplank.
   */
  isDock?: (te: string) => boolean;
  /** Whether a block is ice a body slides on (D-187). Absent: no ice anywhere. */
  slippery?: (block: string) => boolean;
  /**
   * Tiles the dungeon's item glides over a gap (the Gust Cloak, D-195). With
   * it, a room whose ways out meet only across chasms that short is crossed
   * once the item is held.
   */
  glide?: number;
  /**
   * The two parents of a compound aspect (v0.7, 5.10): a lock of a compound
   * also opens to its parents shot together, which takes the dungeon item.
   */
  parents?: (aspect: string) => readonly [string, string] | undefined;
  /**
   * The parent pairs a species is crossed from (v0.8, 5.15): a cross lock of
   * it also opens to both parents' pollen, and a cross room grows it from
   * their seeds.
   */
  crosses?: (species: string) => readonly (readonly [string, string])[];
  /** The seed item a species grows from (a cross room's shelves give its parents'). */
  seedOf?: (species: string) => string | undefined;
}

export interface MapProblem {
  path: string;
  message: string;
}

export interface WalkResult {
  problems: MapProblem[];
  /** Rooms in the order the walk first reached them. */
  order: string[];
}

/** The column a character of a room's rows stands for. */
export function columnOf(room: RoomDef, char: string): RoomColumn | "ground" | "wall" | "chasm" {
  if (char === ".") return "ground";
  if (char === "#") return "wall";
  if (char === "_") return "chasm";
  return room.legend[char] ?? "ground";
}

/** Whether a player can stand on a cell (a door, a plate or a chest still counts as a place). */
export function cellKind(room: RoomDef, x: number, y: number): CellKind {
  const char = room.rows[y]?.[x];
  if (char === undefined) return "wall";
  const column = columnOf(room, char);
  if (column === "ground" || column === "wall" || column === "chasm") return column;
  if (column.blocks !== undefined) {
    if (column.blocks.length === 0) return "chasm";
    if (column.blocks.length >= 2) return "wall";
  }
  return "ground";
}

/** The tile entity standing on a cell, if any. */
export function teAt(room: RoomDef, x: number, y: number): string | undefined {
  const char = room.rows[y]?.[x];
  if (char === undefined) return undefined;
  const column = columnOf(room, char);
  return typeof column === "string" ? undefined : column.te;
}

/**
 * How a dungeon's floors lie in its zone (D-109): side by side, each this many
 * screens wide, the surface first. Every floor's ground is at `GROUND_Z`, its
 * walls the two layers above.
 */
export const FLOOR_SCREENS = 4;
export const GROUND_Z = 8;

/** The zone cell where a floor's top left corner is. */
export function floorOrigin(index: number): [number, number] {
  return [index * FLOOR_SCREENS * SCREEN.w, 0];
}

/** One room as it lies in the zone. */
export interface PlacedRoom {
  readonly def: RoomDef;
  readonly floor: string;
  readonly floorIndex: number;
  /** The zone cell of its top left corner. */
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}

/** Every room of a dungeon where it lies in the zone, floor by floor. Unknown rooms are left out. */
export function layoutOf(
  dungeon: DungeonDef,
  room: (id: string) => RoomDef | undefined,
): PlacedRoom[] {
  const placed: PlacedRoom[] = [];
  dungeon.floors.forEach((floor, floorIndex) => {
    const [fx, fy] = floorOrigin(floorIndex);
    for (const { room: id, at } of floor.rooms) {
      const def = room(id);
      if (!def) continue;
      placed.push({
        def,
        floor: floor.id,
        floorIndex,
        x: fx + at[0] * SCREEN.w,
        y: fy + at[1] * SCREEN.h,
        w: def.screens[0] * SCREEN.w,
        h: def.screens[1] * SCREEN.h,
      });
    }
  });
  return placed;
}

const sizeOf = (room: RoomDef) => ({
  w: room.screens[0] * SCREEN.w,
  h: room.screens[1] * SCREEN.h,
});

/** The cell of a door, inside its room. */
export function doorCell(room: RoomDef, side: Side, at: number): [number, number] {
  const { w, h } = sizeOf(room);
  if (side === "n") return [at, 0];
  if (side === "s") return [at, h - 1];
  if (side === "w") return [0, at];
  return [w - 1, at];
}

/** A key naming a place on a boundary between screens, the same from either side. */
function edgeKey(
  floor: string,
  side: Side,
  origin: [number, number],
  room: RoomDef,
  at: number,
): string {
  const { w, h } = sizeOf(room);
  const [ox, oy] = origin;
  if (side === "n") return `${floor}:h:${oy}:${ox + at}`;
  if (side === "s") return `${floor}:h:${oy + h}:${ox + at}`;
  if (side === "w") return `${floor}:v:${ox}:${oy + at}`;
  return `${floor}:v:${ox + w}:${oy + at}`;
}

interface Edge {
  from: string;
  to: string;
  lock?: DoorLock | undefined;
  /** The door pair, for spending one key on it once. */
  door?: string;
  floor: string;
  /** Rooms whose puzzle opens a `puzzle` lock. */
  puzzleRooms: string[];
}

/** Checks a room's own shape: size, legend, doors, links, chests, spawns and its puzzle's pieces. */
function checkRoom(room: RoomDef, look: MapLookups, report: (p: string, m: string) => void) {
  const path = `rooms[${room.id}]`;
  const { w, h } = sizeOf(room);
  if (room.rows.length !== h) report(`${path}.rows`, `needs ${h} rows, has ${room.rows.length}`);
  room.rows.forEach((row, y) => {
    if (row.length !== w) report(`${path}.rows[${y}]`, `needs ${w} cells, has ${row.length}`);
    for (const char of row) {
      if (char !== "." && char !== "#" && char !== "_" && room.legend[char] === undefined) {
        report(`${path}.rows[${y}]`, `"${char}" is not in the legend`);
      }
    }
  });
  const inside = (x: number, y: number) => x >= 0 && y >= 0 && x < w && y < h;
  room.doors.forEach((door, i) => {
    const span = door.side === "n" || door.side === "s" ? w : h;
    if (door.at >= span) {
      report(`${path}.doors[${i}]`, `is past the end of the ${door.side} side`);
      return;
    }
    const [x, y] = doorCell(room, door.side, door.at);
    if (cellKind(room, x, y) !== "ground") {
      report(`${path}.doors[${i}]`, "opens onto a wall or a chasm");
    }
  });
  const fixturesAt = (role: FixtureRole) => {
    const cells: string[] = [];
    room.rows.forEach((row, y) =>
      [...row].forEach((_, x) => {
        const te = teAt(room, x, y);
        if (te !== undefined && look.role(te) === role) cells.push(`${x},${y}`);
      }),
    );
    return cells;
  };
  const expect = (role: FixtureRole, at: readonly [number, number][], what: string) => {
    const there = new Set(fixturesAt(role));
    at.forEach(([x, y]) => {
      if (!there.has(`${x},${y}`)) report(path, `${what} at ${x},${y} has no ${role} there`);
    });
    if (there.size !== at.length) {
      report(path, `has ${there.size} ${role} pieces for ${at.length} ${what}s`);
    }
  };
  expect(
    "chest",
    (room.chests ?? []).map((one) => one.at),
    "chest",
  );
  expect(
    "link",
    (room.links ?? []).map((one) => one.at),
    "link",
  );
  for (const chest of room.chests ?? []) {
    if (!chest.items?.length && !chest.loot && !chest.key) {
      report(`${path}.chests`, `the chest at ${chest.at.join(",")} holds nothing`);
    }
    if (chest.afterPuzzle && !room.puzzle) {
      report(`${path}.chests`, "a chest opens after a puzzle the room does not have");
    }
  }
  for (const spawn of room.spawns ?? []) {
    const [x, y] = spawn.at;
    if (!inside(x, y) || cellKind(room, x, y) !== "ground") {
      report(`${path}.spawns`, `${spawn.creature} at ${x},${y} is not on the ground`);
    }
  }
  for (const [x, y] of room.build ?? []) {
    if (cellKind(room, x, y) !== "ground" || teAt(room, x, y) !== undefined) {
      report(`${path}.build`, `${x},${y} is not open ground to build on`);
    }
  }
  if (room.mural !== undefined && fixturesAt("mural").length !== 1) {
    report(`${path}.mural`, "needs exactly one mural stone");
  }
  checkIce(room, look, report);
  for (const [x, y] of piecesOf(room, look, "wind_golem")) {
    if (!golemWalk(room, look, x, y)) {
      report(path, `the stalled golem at ${x},${y} walks onto no plate`);
    }
  }
  if (room.puzzle) {
    const kind = room.puzzle.kind;
    const pieces: Partial<Record<typeof kind, FixtureRole>> = {
      plates: "plate",
      braziers: "brazier",
      bells: "bell",
      sockets: "socket",
      vents: "vent",
      vine: "socket",
      moss: "moss",
      beam: "crystal",
      thaw: "ice_pillar",
      cool: "cool_vent",
      gust: "gust_door",
      power: "socket_power",
      logic: "logic_door",
      aspect: "aspect_lock",
      brew: "brew",
      pollen: "cross_lock",
      honey: "honey_door",
      cross: "cross",
      sap: "root_bridge",
      trace: "trace_plate",
      clock: "gear",
      stars: "star_socket",
    };
    const piece = pieces[kind];
    if (piece !== undefined && fixturesAt(piece).length === 0) {
      report(`${path}.puzzle`, `a ${kind} puzzle needs a ${piece}`);
    }
    const given = (room.puzzle.gives ?? []).reduce((sum, one) => sum + one.count, 0);
    if (kind === "plates") {
      // One player stands on one plate; a block, or a stalled golem's, holds every other (rule 7).
      const plates = fixturesAt("plate").length;
      const golems = fixturesAt("wind_golem").length;
      if (given + golems < plates - 1) {
        report(`${path}.puzzle`, `${plates} plates need ${plates - 1} blocks for one player`);
      }
    }
    if (kind === "gust" && !gustSolvable(room, look)) {
      report(`${path}.puzzle`, "no way the weather vane points blows every gust door open");
    }
    if (kind === "beam" && !beamSolvable(room, look)) {
      report(`${path}.puzzle`, "no way of turning the statues lights every crystal");
    }
    if (kind === "vine" && given === 0) report(`${path}.puzzle`, "a vine puzzle gives the seed");
    // A power or logic room hands out what a player lays in its build cells (D-224).
    if ((kind === "power" || kind === "logic") && (given === 0 || !room.build?.length)) {
      report(`${path}.puzzle`, `a ${kind} puzzle gives its pieces and has cells to build in`);
    }
    if (kind === "aspect") {
      for (const problem of aspectProblems(room, look)) report(`${path}.puzzle`, problem);
    }
    if (kind === "pollen" || kind === "honey" || kind === "cross") {
      for (const problem of arkProblems(room, look)) report(`${path}.puzzle`, problem);
    }
    if (kind === "sap" || kind === "trace" || kind === "clock") {
      for (const problem of starwatchProblems(room, look)) report(`${path}.puzzle`, problem);
    }
    if (kind === "bridge") {
      const need = bridgeCost(room, look);
      if (need > given) {
        report(`${path}.puzzle`, `the gap needs ${need} blocks and the room gives ${given}`);
      }
    }
  }
}

/** Whether a cell's ground is ice (D-187): its column's first block is slippery. */
function icy(room: RoomDef, look: MapLookups, x: number, y: number): boolean {
  const char = room.rows[y]?.[x];
  if (char === undefined || !look.slippery) return false;
  const column = columnOf(room, char);
  const ground = typeof column === "string" ? undefined : column.blocks?.[0];
  return ground !== undefined && column !== "ground" && look.slippery(ground);
}

/**
 * The cells a body can come to rest on from `start` in a room with ice, and
 * every cell it passes over on the way (D-187). A move enters the next cell;
 * on ice it slides on until the next cell cannot be walked into (it stops) or
 * is not ice (it steps onto it and stops), as `stepMovement` does.
 */
export function slideReach(
  room: RoomDef,
  look: MapLookups,
  start: readonly [number, number],
): { stops: Set<string>; passed: Set<string> } {
  const { w, h } = sizeOf(room);
  const walkable = (x: number, y: number) => {
    if (x < 0 || y < 0 || x >= w || y >= h || cellKind(room, x, y) !== "ground") return false;
    const te = teAt(room, x, y);
    return te === undefined || !look.blocksMovement(te);
  };
  const key = (x: number, y: number) => `${x},${y}`;
  const stops = new Set([key(start[0], start[1])]);
  const passed = new Set(stops);
  const queue: [number, number][] = [[start[0], start[1]]];
  for (let next = queue.shift(); next; next = queue.shift()) {
    const [x, y] = next;
    for (const [dx, dy] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ] as const) {
      let cx = x + dx;
      let cy = y + dy;
      if (!walkable(cx, cy)) continue;
      passed.add(key(cx, cy));
      while (icy(room, look, cx, cy) && walkable(cx + dx, cy + dy)) {
        cx += dx;
        cy += dy;
        passed.add(key(cx, cy));
      }
      if (!stops.has(key(cx, cy))) {
        stops.add(key(cx, cy));
        queue.push([cx, cy]);
      }
    }
  }
  return { stops, passed };
}

/**
 * A room with ice must keep every way through it open (D-187, rule 5): it has
 * doors only, never an open side, nothing but snow just inside each door, and
 * from every door every other door, link, plate and chest can be reached by
 * sliding, and from every place the slides can come to rest a door can be
 * reached again, so nobody is ever stuck on the ice.
 */
function checkIce(room: RoomDef, look: MapLookups, report: (p: string, m: string) => void) {
  const path = `rooms[${room.id}]`;
  const { w, h } = sizeOf(room);
  let any = false;
  for (let y = 0; y < h && !any; y++)
    for (let x = 0; x < w && !any; x++) any = icy(room, look, x, y);
  if (!any) return;
  if ((room.open ?? []).length > 0) {
    report(path, "a room with ice has doors only, no open sides");
    return;
  }
  const inward: Record<Side, [number, number]> = { n: [0, 1], s: [0, -1], w: [1, 0], e: [-1, 0] };
  const entries = room.doors.map((door) => {
    const cell = doorCell(room, door.side, door.at);
    const [dx, dy] = inward[door.side];
    if (icy(room, look, cell[0] + dx, cell[1] + dy) || icy(room, look, cell[0], cell[1])) {
      report(path, `the ${door.side} door opens straight onto ice`);
    }
    return cell;
  });
  const key = (c: readonly [number, number]) => `${c[0]},${c[1]}`;
  const near = (c: readonly [number, number]) =>
    [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ].map(([dx, dy]) => key([c[0] + (dx ?? 0), c[1] + (dy ?? 0)]));
  const plates = piecesOf(room, look, "plate");
  const everywhere = new Set<string>();
  for (const entry of entries) {
    const { stops, passed } = slideReach(room, look, entry);
    stops.forEach((one) => everywhere.add(one));
    for (const other of entries) {
      if (!stops.has(key(other))) report(path, `the door at ${key(other)} cannot be slid to`);
    }
    for (const plate of plates) {
      if (!passed.has(key(plate))) report(path, `the plate at ${key(plate)} cannot be slid to`);
    }
    for (const chest of room.chests ?? []) {
      if (!near(chest.at).some((one) => stops.has(one))) {
        report(path, `the chest at ${key(chest.at)} cannot be slid to`);
      }
    }
    for (const link of room.links ?? []) {
      if (!near(link.at).some((one) => stops.has(one))) {
        report(path, `the link at ${key(link.at)} cannot be slid to`);
      }
    }
  }
  for (const one of everywhere) {
    const [x, y] = one.split(",").map(Number);
    const { stops } = slideReach(room, look, [x ?? 0, y ?? 0]);
    if (!entries.some((entry) => stops.has(key(entry)))) {
      report(path, `a slide that ends at ${one} leaves no way back to a door`);
      return;
    }
  }
}

/** The legend column a cell of a room stands in, if it is not plain ground, wall or chasm. */
function legendAt(room: RoomDef, x: number, y: number) {
  const char = room.rows[y]?.[x];
  const column = char === undefined ? undefined : columnOf(room, char);
  return typeof column === "object" ? column : undefined;
}

const WAY_STEPS = { n: [0, -1], e: [1, 0], s: [0, 1], w: [-1, 0] } as const;

/**
 * Where a stalled golem's walk ends (Starwatch, v0.9, 5.8): it walks the way it
 * faces over open ground, and stops beside a plate (setting its block on it),
 * or before anything else. The cell of the plate it reaches, if any.
 */
export function golemWalk(
  room: RoomDef,
  look: MapLookups,
  x: number,
  y: number,
): [number, number] | undefined {
  const [dx, dy] = WAY_STEPS[legendAt(room, x, y)?.facing ?? "s"];
  const { w, h } = sizeOf(room);
  let cx = x;
  let cy = y;
  for (let step = 0; step < w + h; step++) {
    const nx = cx + dx;
    const ny = cy + dy;
    if (nx < 0 || ny < 0 || nx >= w || ny >= h) return undefined;
    const te = teAt(room, nx, ny);
    if (te !== undefined && look.role(te) === "plate") return [nx, ny];
    if (te !== undefined || cellKind(room, nx, ny) !== "ground") return undefined;
    cx = nx;
    cy = ny;
  }
  return undefined;
}

/** What is wrong with a Starwatch puzzle room (v0.9, 5.8): its valves, plates or gears. */
function starwatchProblems(room: RoomDef, look: MapLookups): string[] {
  const out: string[] = [];
  const kind = room.puzzle?.kind;
  if (kind === "sap") {
    const bridges = piecesOf(room, look, "root_bridge");
    if (bridges.length !== 1) out.push("a sap room has exactly one root bridge");
    const valves = piecesOf(room, look, "sap_valve");
    if (!valves.some(([x, y]) => legendAt(room, x, y)?.feeds === true)) {
      out.push("a sap room needs a valve that feeds its bridge");
    }
    if (valves.some(([x, y]) => legendAt(room, x, y)?.feeds === undefined)) {
      out.push("every sap valve says whether it feeds the bridge");
    }
    for (const [x, y] of bridges) {
      const gap = Object.values(WAY_STEPS).some(
        ([dx, dy]) => cellKind(room, x + dx, y + dy) === "chasm",
      );
      if (!gap) out.push(`the root bridge at ${x},${y} has no gap beside it`);
    }
  }
  if (kind === "trace") {
    for (const [x, y] of piecesOf(room, look, "trace_plate")) {
      if (!legendAt(room, x, y)?.constellation) {
        out.push(`the trace plate at ${x},${y} names no constellation`);
      }
    }
  }
  if (kind === "clock") {
    const gears = piecesOf(room, look, "gear");
    if (gears.some(([x, y]) => legendAt(room, x, y)?.time === undefined)) {
      out.push("every clock gear names the hour it must show");
    }
    if (gears.every(([x, y]) => (legendAt(room, x, y)?.time ?? "n") === "n")) {
      out.push("a clock room's gears already show their hour");
    }
  }
  return out;
}

/** The cells of a room's pieces of one role. */
function piecesOf(room: RoomDef, look: MapLookups, role: FixtureRole): [number, number][] {
  const out: [number, number][] = [];
  room.rows.forEach((row, y) =>
    [...row].forEach((_, x) => {
      const te = teAt(room, x, y);
      if (te !== undefined && look.role(te) === role) out.push([x, y]);
    }),
  );
  return out;
}

/**
 * Whether some way of turning a beam room's statues lights every crystal at
 * once (D-184). A room has a few statues, so every turn of each is tried.
 */
export function beamSolvable(room: RoomDef, look: MapLookups): boolean {
  const windows = piecesOf(room, look, "beam");
  const statues = piecesOf(room, look, "statue");
  const crystals = piecesOf(room, look, "crystal");
  if (windows.length === 0 || statues.length === 0 || crystals.length === 0) return false;
  if (statues.length > 6) return false;
  const { w, h } = sizeOf(room);
  const facing = new Map<string, BeamWay>();
  const cellAt = (x: number, y: number): BeamCell => {
    if (x < 0 || y < 0 || x >= w || y >= h) return { kind: "stop" };
    const faces = facing.get(`${x},${y}`);
    if (faces) return { kind: "statue", faces };
    const te = teAt(room, x, y);
    const role = te === undefined ? undefined : look.role(te);
    if (role === "crystal") return { kind: "crystal" };
    if (te !== undefined && look.blocksMovement(te)) return { kind: "stop" };
    return cellKind(room, x, y) === "wall" ? { kind: "stop" } : { kind: "open" };
  };
  for (let combo = 0; combo < 4 ** statues.length; combo++) {
    statues.forEach(([x, y], i) => {
      facing.set(`${x},${y}`, BEAM_WAYS[Math.floor(combo / 4 ** i) % 4] ?? "n");
    });
    const lit = new Set(
      windows.flatMap((one) => {
        const at = traceBeam(one, cellAt).lit;
        return at ? [`${at[0]},${at[1]}`] : [];
      }),
    );
    if (crystals.every(([x, y]) => lit.has(`${x},${y}`))) return true;
  }
  return false;
}

/** The aspect of each aspect lock and aspect well of a room, by role (v0.7, 5.10). */
function aspectsOf(room: RoomDef, look: MapLookups, role: FixtureRole): string[] {
  const out: string[] = [];
  room.rows.forEach((row, y) =>
    [...row].forEach((_, x) => {
      const te = teAt(room, x, y);
      if (te === undefined || look.role(te) !== role) return;
      const char = room.rows[y]?.[x];
      const column = char === undefined ? undefined : room.legend[char];
      out.push(column?.aspect ?? "");
    }),
  );
  return out;
}

/**
 * Every aspect lock of a room has its way open in the room (5.10): a well of
 * its own aspect, or wells of both parents of a compound (shot together, which
 * takes the dungeon item). Every lock and well names its aspect.
 */
function aspectProblems(room: RoomDef, look: MapLookups): string[] {
  const problems: string[] = [];
  const wells = new Set(aspectsOf(room, look, "jar_source"));
  if (wells.has("")) problems.push("an aspect well names no aspect");
  for (const lock of aspectsOf(room, look, "aspect_lock")) {
    if (lock === "") {
      problems.push("an aspect lock names no aspect");
      continue;
    }
    const parents = look.parents?.(lock);
    if (!wells.has(lock) && !(parents && parents.every((one) => wells.has(one)))) {
      problems.push(`no well of ${lock} or of both its parents`);
    }
  }
  return problems;
}

/** The species of each piece of a role in a room, from its legend column (v0.8, 5.15). */
function speciesOf(room: RoomDef, look: MapLookups, role: FixtureRole): string[] {
  const out: string[] = [];
  room.rows.forEach((row, y) =>
    [...row].forEach((_, x) => {
      const te = teAt(room, x, y);
      if (te === undefined || look.role(te) !== role) return;
      const char = room.rows[y]?.[x];
      out.push((char === undefined ? undefined : room.legend[char])?.species ?? "");
    }),
  );
  return out;
}

/**
 * The Overgrown Ark's puzzles (v0.8, 5.15) have their way open in the room:
 * every cross lock a pollen bloom of its species or of both parents of one of
 * its crosses; a honey room a tap; a cross room its crop sticks, a cross it
 * names, and shelves giving the seeds of both parents of that cross.
 */
function arkProblems(room: RoomDef, look: MapLookups): string[] {
  const problems: string[] = [];
  const kind = room.puzzle?.kind;
  if (kind === "pollen") {
    const blooms = new Set(speciesOf(room, look, "pollen_source"));
    if (blooms.has("")) problems.push("a pollen bloom names no species");
    for (const lock of speciesOf(room, look, "cross_lock")) {
      if (lock === "") {
        problems.push("a cross lock names no species");
        continue;
      }
      const pairs = look.crosses?.(lock) ?? [];
      if (!blooms.has(lock) && !pairs.some((pair) => pair.every((one) => blooms.has(one)))) {
        problems.push(`no pollen bloom of ${lock} or of both parents of a cross of it`);
      }
    }
  }
  if (kind === "honey" && piecesOf(room, look, "honey_tap").length === 0) {
    problems.push("a honey puzzle needs a honey tap");
  }
  if (kind === "cross") {
    const species = room.puzzle?.species;
    if (!species) {
      problems.push("a cross puzzle names the species it grows");
      return problems;
    }
    if (piecesOf(room, look, "cross").length !== 1) {
      problems.push("a cross puzzle needs exactly one crop sticks");
    }
    const shelves = new Set<string>();
    room.rows.forEach((row, y) =>
      [...row].forEach((_, x) => {
        const te = teAt(room, x, y);
        if (te === undefined || look.role(te) !== "reagent") return;
        const gives = room.legend[room.rows[y]?.[x] ?? ""]?.gives;
        if (gives) shelves.add(gives);
      }),
    );
    const pairs = look.crosses?.(species) ?? [];
    const seeded = pairs.some((pair) =>
      pair.every((one) => {
        const seed = look.seedOf?.(one);
        return seed !== undefined && shelves.has(seed);
      }),
    );
    if (!seeded) problems.push(`no shelves give the seeds of both parents of ${species}`);
  }
  return problems;
}

/**
 * Whether every aspect lock of a room opens without the dungeon item: each
 * has a well of its own aspect, so a phial from it opens it by hand.
 */
export function aspectByHand(room: RoomDef, look: MapLookups): boolean {
  const wells = new Set(aspectsOf(room, look, "jar_source"));
  return aspectsOf(room, look, "aspect_lock").every((one) => wells.has(one));
}

/**
 * Whether a room's ways out (doors, open sides, links) all meet on foot, or
 * meet only once a glide of `glide` tiles crosses its chasms (D-195): a glide
 * goes straight, from ground over at most `glide` chasm cells to ground.
 * Anything else (a gap too wide, a room with no glide) counts as on foot, as
 * the walker always has: other puzzles (a vine, a bridge) cross those.
 */
export function needsGlide(room: RoomDef, glide: number): boolean {
  if (glide <= 0) return false;
  const { w, h } = sizeOf(room);
  const ground = (x: number, y: number) =>
    x >= 0 && y >= 0 && x < w && y < h && cellKind(room, x, y) === "ground";
  const exits: [number, number][] = [
    ...room.doors.map((door) => doorCell(room, door.side, door.at)),
    ...(room.links ?? []).map((link) => link.at),
  ];
  for (const side of room.open ?? []) {
    const span = side === "n" || side === "s" ? w : h;
    for (let at = 0; at < span; at++) {
      const cell = doorCell(room, side, at);
      if (ground(...cell)) exits.push(cell);
    }
  }
  if (exits.length < 2) return false;
  const STEPS = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ] as const;
  const fill = (withGlide: boolean): Set<string> => {
    const [sx, sy] = exits[0] ?? [0, 0];
    const seen = new Set<string>([`${sx},${sy}`]);
    const queue: [number, number][] = [[sx, sy]];
    for (let next = queue.pop(); next; next = queue.pop()) {
      const [x, y] = next;
      for (const [dx, dy] of STEPS) {
        const ahead: [number, number][] = [[x + dx, y + dy]];
        if (withGlide && !ground(x + dx, y + dy)) {
          for (let k = 1; k <= glide + 1; k++) {
            const cx = x + dx * k;
            const cy = y + dy * k;
            if (ground(cx, cy)) {
              if (k > 1) ahead.push([cx, cy]);
              break;
            }
            if (cellKind(room, cx, cy) !== "chasm") break;
          }
        }
        for (const [cx, cy] of ahead) {
          const key = `${cx},${cy}`;
          if (!ground(cx, cy) || seen.has(key)) continue;
          seen.add(key);
          queue.push([cx, cy]);
        }
      }
    }
    return seen;
  };
  const meets = (seen: Set<string>) => exits.every(([x, y]) => seen.has(`${x},${y}`));
  return !meets(fill(false)) && meets(fill(true));
}

/**
 * Whether one way of a gust room's wind blows every gust door open at once
 * (D-195): the room needs a vane and a fan, and the four ways are tried.
 */
export function gustSolvable(room: RoomDef, look: MapLookups): boolean {
  const fans = piecesOf(room, look, "gust_fan");
  const doors = piecesOf(room, look, "gust_door");
  if (fans.length === 0 || doors.length === 0 || piecesOf(room, look, "vane").length === 0) {
    return false;
  }
  const { w, h } = sizeOf(room);
  const cellAt = (x: number, y: number): GustCell => {
    if (x < 0 || y < 0 || x >= w || y >= h) return "stop";
    const te = teAt(room, x, y);
    const role = te === undefined ? undefined : look.role(te);
    if (role === "gust_door") return "door";
    if (te !== undefined && look.blocksMovement(te)) return "stop";
    return cellKind(room, x, y) === "wall" ? "stop" : "open";
  };
  return BEAM_WAYS.some((way) => {
    const blown = blownDoors(fans, way, cellAt);
    return doors.every(([x, y]) => blown.has(`${x},${y}`));
  });
}

/**
 * The fewest blocks to place so that every door, link and chest of a room can
 * be reached from its first door (0-1 search: a chasm cell costs one block).
 */
export function bridgeCost(room: RoomDef, look: MapLookups): number {
  const { w, h } = sizeOf(room);
  const starts = room.doors.map((door) => doorCell(room, door.side, door.at));
  const first = starts[0] ?? room.links?.[0]?.at;
  if (!first) return 0;
  const cost = new Map<string, number>();
  const deque: [number, number, number][] = [[first[0], first[1], 0]];
  cost.set(`${first[0]},${first[1]}`, 0);
  while (deque.length > 0) {
    const next = deque.shift();
    if (!next) break;
    const [x, y, c] = next;
    if ((cost.get(`${x},${y}`) ?? Infinity) < c) continue;
    for (const [dx, dy] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ] as const) {
      const nx = x + dx;
      const ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
      const kind = cellKind(room, nx, ny);
      const te = teAt(room, nx, ny);
      const blocked =
        kind === "wall" ||
        (te !== undefined && look.role(te) === undefined && look.blocksMovement(te));
      if (blocked) continue;
      const step = kind === "chasm" ? 1 : 0;
      const key = `${nx},${ny}`;
      if (c + step < (cost.get(key) ?? Infinity)) {
        cost.set(key, c + step);
        if (step === 0) deque.unshift([nx, ny, c]);
        else deque.push([nx, ny, c + 1]);
      }
    }
  }
  const targets = [
    ...starts,
    ...(room.links ?? []).map((l) => l.at),
    ...(room.chests ?? []).map((c) => c.at),
  ];
  return Math.max(0, ...targets.map(([x, y]) => cost.get(`${x},${y}`) ?? Infinity));
}

/**
 * Checks a dungeon map and walks it from the dock as a player would (5.12):
 * every door and link is matched, every puzzle can be solved with what its
 * room gives, and a walk that picks up keys and the dungeon item as it goes
 * reaches every room and the Keeper. Whenever the walk can only go on through
 * locked doors, the keys of that floor in reach must be at least the locked
 * doors in reach, so no order of opening them can waste a key.
 */
export function walkDungeon(dungeon: DungeonDef, look: MapLookups): WalkResult {
  const problems: MapProblem[] = [];
  const report = (path: string, message: string) => problems.push({ path, message });
  const where = `dungeons[${dungeon.id}]`;

  const placed = new Map<string, { floor: string; origin: [number, number]; def: RoomDef }>();
  for (const floor of dungeon.floors) {
    const taken = new Map<string, string>();
    for (const { room: id, at } of floor.rooms) {
      const def = look.room(id);
      if (!def) {
        report(`${where}.floors[${floor.id}]`, `room "${id}" is not defined`);
        continue;
      }
      if (placed.has(id)) {
        report(`${where}.floors[${floor.id}]`, `room "${id}" is placed twice`);
        continue;
      }
      if (at[0] + def.screens[0] > FLOOR_SCREENS) {
        report(
          `${where}.floors[${floor.id}]`,
          `${id} is past the floor's ${FLOOR_SCREENS} screens`,
        );
      }
      for (let sx = 0; sx < def.screens[0]; sx++) {
        for (let sy = 0; sy < def.screens[1]; sy++) {
          const key = `${at[0] + sx},${at[1] + sy}`;
          const other = taken.get(key);
          if (other) report(`${where}.floors[${floor.id}]`, `${id} overlaps ${other}`);
          taken.set(key, id);
        }
      }
      placed.set(id, {
        floor: floor.id,
        origin: [at[0] * SCREEN.w, at[1] * SCREEN.h],
        def,
      });
      checkRoom(def, look, report);
    }
  }

  // Doors and open sides meet their match across the boundary.
  const edges: Edge[] = [];
  const ends = new Map<string, { room: string; lock?: DoorLock | undefined }[]>();
  for (const [id, { floor, origin, def }] of placed) {
    for (const door of def.doors) {
      const key = edgeKey(floor, door.side, origin, def, door.at);
      ends.set(key, [...(ends.get(key) ?? []), { room: id, lock: door.lock }]);
    }
    const { w, h } = sizeOf(def);
    for (const side of def.open ?? []) {
      const span = side === "n" || side === "s" ? w : h;
      for (let at = 0; at < span; at++) {
        if (cellKind(def, ...doorCell(def, side, at)) !== "ground") continue;
        const key = `open:${edgeKey(floor, side, origin, def, at)}`;
        ends.set(key, [...(ends.get(key) ?? []), { room: id }]);
      }
    }
  }
  for (const [key, pair] of ends) {
    const [a, b] = pair;
    if (pair.length !== 2 || !a || !b) {
      const room = pair[0]?.room ?? "?";
      report(
        `rooms[${room}]`,
        `a ${key.startsWith("open:") ? "open side" : "door"} leads nowhere (${key})`,
      );
      continue;
    }
    if (a.lock !== b.lock) {
      report(`rooms[${a.room}]`, `its door to ${b.room} is locked differently on each side`);
    }
    const floor = placed.get(a.room)?.floor ?? "";
    const puzzleRooms = [a.room, b.room].filter((r) => placed.get(r)?.def.puzzle);
    if (a.lock === "puzzle" && puzzleRooms.length === 0) {
      report(`rooms[${a.room}]`, `a puzzle door to ${b.room} with no puzzle on either side`);
    }
    for (const [from, to] of [
      [a.room, b.room],
      [b.room, a.room],
    ] as const) {
      edges.push({ from, to, lock: a.lock, door: key, floor, puzzleRooms });
    }
  }

  // Links: two ends to a pair, walked from an end that can be left to one that can be reached.
  // The gangplank is the one link whose other end is the home island's (6.9).
  const linkEnds = new Map<string, { room: string; way: string; shortcut: boolean }[]>();
  const gangplanks: string[] = [];
  for (const [id, { def }] of placed) {
    for (const link of def.links ?? []) {
      if (link.kind === "gangplank") {
        gangplanks.push(id);
        continue;
      }
      const list = linkEnds.get(link.pair) ?? [];
      list.push({ room: id, way: link.way, shortcut: link.shortcut === true });
      linkEnds.set(link.pair, list);
    }
  }
  for (const [pair, list] of linkEnds) {
    const [a, b] = list;
    if (list.length !== 2 || !a || !b) {
      report(`${where}.links[${pair}]`, `needs two ends, has ${list.length}`);
      continue;
    }
    if (a.shortcut || b.shortcut) continue; // never needed to finish
    const leaves = (way: string) => way !== "in";
    const arrives = (way: string) => way !== "out";
    if (leaves(a.way) && arrives(b.way)) {
      edges.push({ from: a.room, to: b.room, floor: "", puzzleRooms: [] });
    }
    if (leaves(b.way) && arrives(a.way)) {
      edges.push({ from: b.room, to: a.room, floor: "", puzzleRooms: [] });
    }
  }

  // The rooms the map must have.
  const rooms = [...placed.values()];
  const withRole = (role: RoomDef["role"]) => rooms.filter((one) => one.def.role === role);
  const docks = withRole("dock");
  const surface = dungeon.floors[0]?.id;
  if (docks.length !== 1 || docks[0]?.floor !== surface) {
    report(where, "needs exactly one dock room, on the surface");
  }
  if (dungeon.floors[0]?.kind !== "surface") report(where, "its first floor is the surface");
  const isDock = look.isDock;
  if (isDock) {
    const dockRoom = docks[0]?.def;
    const boatDocks = dockRoom
      ? dockRoom.rows.flatMap((row, y) =>
          [...row].filter((_, x) => {
            const te = teAt(dockRoom, x, y);
            return te !== undefined && isDock(te);
          }),
        )
      : [];
    if (gangplanks.length > 0) report(where, "an island is reached by boat, not a gangplank");
    if (boatDocks.length !== 1) report(where, "needs exactly one sky-boat dock, in the dock room");
  } else if (gangplanks.length !== 1 || placed.get(gangplanks[0] ?? "")?.def.role !== "dock") {
    report(where, "needs exactly one gangplank, in the dock room");
  }
  for (const floor of dungeon.floors.slice(1)) {
    if (floor.kind !== "below")
      report(`${where}.floors[${floor.id}]`, "only the first floor is the surface");
    if (!rooms.some((one) => one.floor === floor.id && one.def.role === "rest")) {
      report(`${where}.floors[${floor.id}]`, "needs a rest room");
    }
  }
  const spawnsOf = (def: RoomDef) => (def.spawns ?? []).map((one) => one.creature);
  const keeperRooms = rooms.filter((one) => spawnsOf(one.def).includes(dungeon.keeper));
  if (keeperRooms.length !== 1 || keeperRooms[0]?.def.role !== "keeper") {
    report(where, "the Keeper stands in exactly one room, of role keeper");
  }
  const miniRooms = rooms.filter((one) => spawnsOf(one.def).includes(dungeon.miniBoss));
  if (miniRooms.length !== 1 || miniRooms[0]?.def.role !== "miniBoss") {
    report(where, "the mini-boss stands in exactly one room, of role miniBoss");
  }
  const keeperKeys = rooms.flatMap((one) =>
    (one.def.chests ?? []).filter((c) => c.key === "keeper"),
  );
  if (keeperKeys.length !== 1) report(where, "needs exactly one chest with the Keeper's key");
  const murals = rooms.flatMap((one) => (one.def.mural === undefined ? [] : [one.def.mural]));
  for (const n of [1, 2, 3, 4]) {
    const found = murals.filter((m) => m === n).length;
    if (found !== 1) report(where, `mural fragment ${n} is on ${found} stones (one is right)`);
  }

  // The walk.
  const reached = new Set<string>();
  const order: string[] = [];
  const keysFound = new Map<string, number>();
  const keysSpent = new Map<string, number>();
  const opened = new Set<string>();
  let hasItem = false;
  let hasKeeperKey = false;
  // Rooms crossed only by the dungeon item's glide (D-195).
  const gliding = new Set(
    [...placed].filter(([, { def }]) => needsGlide(def, look.glide ?? 0)).map(([id]) => id),
  );

  const solvable = (id: string): boolean => {
    const puzzle = placed.get(id)?.def.puzzle;
    if (!puzzle) return false;
    if (ITEM_PUZZLES.includes(puzzle.kind)) return hasItem;
    if (puzzle.kind === "braziers") return hasItem || (puzzle.gives?.length ?? 0) > 0;
    const def = placed.get(id)?.def;
    if (puzzle.kind === "aspect" && def) return hasItem || aspectByHand(def, look);
    return true;
  };
  const collected = new Set<string>();
  const collect = () => {
    for (const id of reached) {
      const room = placed.get(id);
      if (!room) continue;
      if (spawnsOf(room.def).includes(dungeon.miniBoss)) hasItem = true;
      (room.def.chests ?? []).forEach((chest, i) => {
        const key = `${id}#${i}`;
        if (collected.has(key) || (chest.afterPuzzle && !solvable(id))) return;
        collected.add(key);
        if (chest.key === "small") keysFound.set(room.floor, (keysFound.get(room.floor) ?? 0) + 1);
        if (chest.key === "keeper") hasKeeperKey = true;
      });
    }
  };
  // A clear door opens when a room beside it is soothed clear, so it lets a
  // player through only from a room with creatures (or a trial's waves).
  const clears = (id: string) => {
    const def = placed.get(id)?.def;
    return (def?.spawns?.length ?? 0) > 0 || (def?.waves?.length ?? 0) > 0;
  };
  const passable = (edge: Edge): boolean => {
    if (gliding.has(edge.from) && !hasItem) return false;
    switch (edge.lock) {
      case undefined:
        return true;
      case "clear":
        return clears(edge.from);
      case "puzzle":
        return edge.puzzleRooms.some((r) => reached.has(r) && solvable(r));
      case "item":
        return hasItem;
      case "keeper":
        return hasKeeperKey;
      case "key":
        return edge.door !== undefined && opened.has(edge.door);
      default:
        return false;
    }
  };

  const start = docks[0];
  if (start) {
    const startId = [...placed].find(([, value]) => value === start)?.[0];
    if (startId) {
      reached.add(startId);
      order.push(startId);
    }
  }
  for (;;) {
    let grew = true;
    while (grew) {
      grew = false;
      collect();
      for (const edge of edges) {
        if (reached.has(edge.from) && !reached.has(edge.to) && passable(edge)) {
          reached.add(edge.to);
          order.push(edge.to);
          grew = true;
        }
      }
    }
    // Only locked doors are left: the keys in reach must cover every one in reach.
    const frontier = new Map<string, Set<string>>();
    for (const edge of edges) {
      if (edge.lock !== "key" || !edge.door || opened.has(edge.door)) continue;
      if (reached.has(edge.from) && !reached.has(edge.to)) {
        const set = frontier.get(edge.floor) ?? new Set<string>();
        set.add(edge.door);
        frontier.set(edge.floor, set);
      }
    }
    if (frontier.size === 0) break;
    for (const [floor, doors] of frontier) {
      const left = (keysFound.get(floor) ?? 0) - (keysSpent.get(floor) ?? 0);
      if (left < doors.size) {
        report(
          `${where}.floors[${floor}]`,
          left === 0
            ? `${doors.size} locked door(s) in reach and no key: the way is stuck`
            : `${doors.size} locked doors in reach and only ${left} key(s): a key could be wasted`,
        );
      }
      keysSpent.set(floor, (keysSpent.get(floor) ?? 0) + doors.size);
      for (const door of doors) opened.add(door);
    }
  }

  for (const id of placed.keys()) {
    if (!reached.has(id)) report(`rooms[${id}]`, "cannot be reached from the dock");
  }
  return { problems, order };
}

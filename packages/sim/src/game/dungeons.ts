import {
  GROUND_Z,
  HOME_ZONE,
  blownDoors,
  checkTrace,
  columnOf,
  doorCell,
  statueWay,
  traceBeam,
  turnedLook,
  type BeamCell,
  type GustCell,
  layoutOf,
  type DungeonDef,
  type PlacedRoom,
  type RoomDef,
  type ZoneTemplateDef,
} from "@azalea/content";
import { EMPTY_GRID, cellKey, setBlocks, type BlockChange } from "../world/grid";
import {
  createTileEntity,
  type LinkEnd,
  type TileEntity,
  type TileEntityState,
} from "../world/tileEntities";
import { bodyAt } from "../movement";
import { createRng, hashText } from "../rng";
import { foundGear } from "./gear";
import { spawnCreature } from "./combat";
import { bounce } from "./traversal";
import { ruleEvents } from "./tick";
import { componentOf, ticks, type Draft, type ZoneDraft } from "./draft";
import { addXp, reaches } from "./skills";
import { islandBossSoothed, wakeWaystone } from "./sky";
import { addStack, addStacks, hasRoomFor, takeFromSlot, withSlot } from "./inventory";
import type { GameLookups } from "./lookups";
import type { Cell, DungeonState, GameReject, Player, Spot, ZoneState } from "./state";

/**
 * Dungeons (docs/25-milestone-v0.4-spec.md, 5.12 and 6.9, D-106, D-113). A
 * dungeon island is built once from its hand-made map, the same in every
 * world, and nothing in it ever resets: cleared rooms, open doors, the
 * group's keys, looted chests and opened shortcuts are kept in the save.
 * Creatures of a room come out when a player walks into it, and a room whose
 * creatures were all soothed stays clear.
 */

type Lock = NonNullable<NonNullable<TileEntityState["fixture"]>["lock"]>;

/** Feet on a floor's ground, in half layers. */
const FEET_H = 2 * GROUND_Z + 2;

const DOOR_ROLES: readonly string[] = ["door", "keeperDoor", "gate", "gust_door", "logic_door"];

const layouts = new WeakMap<DungeonDef, PlacedRoom[]>();

/** A dungeon's rooms where they lie in its zone, worked out once. */
export function roomsOf(dungeon: DungeonDef, lookups: Pick<GameLookups, "room">): PlacedRoom[] {
  const cached = layouts.get(dungeon);
  if (cached) return cached;
  const placed = layoutOf(dungeon, (id) => lookups.room(id));
  layouts.set(dungeon, placed);
  return placed;
}

/** The room a zone cell is in, if any. */
export function roomAt(rooms: readonly PlacedRoom[], x: number, y: number): PlacedRoom | undefined {
  const cx = Math.floor(x);
  const cy = Math.floor(y);
  return rooms.find(
    (one) => cx >= one.x && cy >= one.y && cx < one.x + one.w && cy < one.y + one.h,
  );
}

/** A dungeon with nothing done in it. */
export function freshDungeon(id: string): DungeonState {
  return {
    id,
    cleared: [],
    solved: [],
    given: [],
    keys: {},
    keeperKey: false,
    shortcuts: [],
    murals: [],
    rests: {},
    entries: {},
    soothed: [],
    thanked: {},
    restockDay: 0,
  };
}

// Building the island (6.9)

/** The lock on each door piece of the map, by its zone cell. */
function locksOf(rooms: readonly PlacedRoom[], lookups: GameLookups): Map<string, Lock | null> {
  const locks = new Map<string, Lock | null>();
  for (const room of rooms) {
    for (const door of room.def.doors) {
      const [dx, dy] = doorCell(room.def, door.side, door.at);
      const char = room.def.rows[dy]?.[dx];
      const column = char === undefined ? "wall" : columnOf(room.def, char);
      if (typeof column === "string" || !column.te) continue;
      const role = fixtureRole(lookups, column.te);
      if (role && DOOR_ROLES.includes(role)) {
        locks.set(`${room.x + dx},${room.y + dy}`, door.lock ?? null);
      }
    }
  }
  return locks;
}

/** What a dungeon piece is for: a door, a chest, a bell, a vent... */
export function fixtureRoleOf(draft: Draft, te: string): string | undefined {
  return fixtureRole(draft.lookups, te);
}

export function fixtureRole(lookups: GameLookups, te: string): string | undefined {
  const def = lookups.tileEntityDef(te);
  const fixture = def?.components.find((one) => one.kind === "fixture");
  return fixture?.kind === "fixture" ? fixture.role : undefined;
}

/**
 * A dungeon's zone, built from its map: each floor's ground, its walls two
 * layers high, chasms left open, every piece of the legend in its place and
 * every link pointing at its pair. The gangplank leads to `home`.
 */
export function buildDungeonZone(
  dungeon: DungeonDef,
  template: ZoneTemplateDef,
  lookups: GameLookups,
  home: LinkEnd | null,
  tick: number,
): Omit<ZoneState, "events"> {
  const { blockTable } = lookups;
  const block = (id: string): number => {
    const number = blockTable.numberOf(id);
    if (number === 0) throw new Error(`dungeon ${dungeon.id} uses unknown block ${id}`);
    return number;
  };
  const rooms = roomsOf(dungeon, lookups);
  const locks = locksOf(rooms, lookups);
  const changes: BlockChange[] = [];
  const pieces: { te: string; x: number; y: number; z: number; room: PlacedRoom }[] = [];

  for (const room of rooms) {
    const floor = dungeon.floors[room.floorIndex];
    if (!floor) continue;
    // A room may lay its own ground (Wisteria Reach's rings, D-269).
    const groundId = room.def.ground ?? floor.ground;
    const ground = block(groundId);
    const wall = block(floor.wall);
    room.def.rows.forEach((row, ry) => {
      [...row].forEach((char, rx) => {
        const x = room.x + rx;
        const y = room.y + ry;
        const column = columnOf(room.def, char);
        if (column === "chasm") return;
        if (column === "ground" || column === "wall") {
          changes.push({ x, y, z: GROUND_Z, block: ground });
          if (column === "wall") {
            changes.push({ x, y, z: GROUND_Z + 1, block: wall });
            changes.push({ x, y, z: GROUND_Z + 2, block: wall });
          }
          return;
        }
        const stack = column.blocks ?? [groundId];
        stack.forEach((id, i) => changes.push({ x, y, z: GROUND_Z + i, block: block(id) }));
        if (column.te && stack.length > 0) {
          pieces.push({ te: column.te, x, y, z: GROUND_Z + stack.length, room });
        }
      });
    });
  }

  // Links: each end knows its pair, and leads to the other end unless it only arrives.
  const linkEnds = new Map<string, { x: number; y: number; z: number }[]>();
  const linkOf = (room: PlacedRoom, x: number, y: number) =>
    (room.def.links ?? []).find((one) => one.at[0] === x - room.x && one.at[1] === y - room.y);
  for (const piece of pieces) {
    const link = linkOf(piece.room, piece.x, piece.y);
    if (link && link.kind !== "gangplank") {
      linkEnds.set(link.pair, [...(linkEnds.get(link.pair) ?? []), piece]);
    }
  }

  const tileEntities = new Map<string, TileEntity>();
  for (const piece of pieces) {
    const def = lookups.tileEntityDef(piece.te);
    if (!def) throw new Error(`dungeon ${dungeon.id} uses unknown ${piece.te}`);
    let entity = createTileEntity(def, piece.x, piece.y, piece.z);
    const role = fixtureRole(lookups, piece.te);
    if (role !== undefined) {
      let state: TileEntityState = { ...entity.state, fixture: { look: null } };
      if (DOOR_ROLES.includes(role)) {
        // A door with no lock stands open; a gate inside a room waits for its puzzle.
        const lock = locks.has(`${piece.x},${piece.y}`)
          ? (locks.get(`${piece.x},${piece.y}`) ?? null)
          : "puzzle";
        state = { ...state, door: { open: lock === null }, fixture: { look: null, lock } };
      }
      // A bramble wall stands shut until a weapon cuts it (row 7c), a honey door until honey
      // softens it (v0.8, 5.15).
      if (role === "bramble" || role === "honey_door") state = { ...state, door: { open: false } };
      const link = role === "link" ? linkOf(piece.room, piece.x, piece.y) : undefined;
      if (link) {
        const other = (linkEnds.get(link.pair) ?? []).find((end) => end !== piece);
        const to =
          link.kind === "gangplank"
            ? home
            : link.way === "in" || !other
              ? null
              : { zoneId: template.id, x: other.x + 0.5, y: other.y + 0.5, h: FEET_H };
        state = {
          ...state,
          link: { to },
          fixture: {
            look: null,
            pair: link.pair,
            ...(link.shortcut ? { shortcut: link.way === "in" ? "in" : "out" } : {}),
          },
        };
      }
      entity = { ...entity, state };
    }
    tileEntities.set(cellKey(piece.x, piece.y, piece.z), entity);
  }

  return {
    template: template.id,
    bounds: template.bounds,
    spawn: template.spawn,
    grid: setBlocks(EMPTY_GRID, changes),
    tileEntities,
    drops: [],
    nextDropId: 1,
    breaking: new Map(),
    pausedAt: tick,
    dungeon: freshDungeon(dungeon.id),
  };
}

// The rules (6.9)

function dungeonOf(draft: Draft, zone: ZoneDraft) {
  const state = zone.dungeon;
  const def = state ? draft.lookups.dungeon(state.id) : undefined;
  return state && def ? { state, def, rooms: roomsOf(def, draft.lookups) } : undefined;
}

/** Where a fall into a chasm puts a player back: the door they came into the room by (call 47). */
export function fallBack(zone: ZoneDraft, profileId: string): Spot | undefined {
  const entry = zone.dungeon?.entries[profileId];
  return entry ? { x: entry.x, y: entry.y, h: entry.h } : undefined;
}

/** Where a player down and not revived wakes: the last rest room they touched here (call 47). */
export function restOf(zone: ZoneDraft, profileId: string): Spot | undefined {
  return zone.dungeon?.rests[profileId];
}

/**
 * Once a tick in a dungeon with players in it: note the room each player
 * stands in and where they came into it, and bring out the creatures of a
 * room a player walks into that is not clear yet.
 */
export function dungeonTick(draft: Draft): void {
  for (const zoneId of draft.liveZoneIds()) {
    const zone = draft.zone(zoneId);
    const found = zone ? dungeonOf(draft, zone) : undefined;
    if (!zone || !found) continue;
    let { state } = found;
    const occupied = new Set<PlacedRoom>();
    const arrived: { player: Player; room: PlacedRoom }[] = [];
    for (const player of draft.sortedPlayers(zoneId)) {
      const { body } = player;
      if (body.fallMs > 0 || player.combat.down) continue;
      const room = roomAt(found.rooms, body.x, body.y);
      if (!room) continue;
      occupied.add(room);
      if (state.entries[player.profileId]?.room !== room.def.id) {
        const entry = { room: room.def.id, x: body.x, y: body.y, h: body.h };
        state = { ...state, entries: { ...state.entries, [player.profileId]: entry } };
        arrived.push({ player, room });
      }
    }
    // Once the Keeper is soothed the island is a calm place, and its creatures come back each
    // morning (D-095). A camp fills again each morning whatever the Keeper did (5.6).
    if (draft.clock.day > state.restockDay) {
      const calm = state.soothed.includes(found.def.keeper);
      const cleared = state.cleared.filter((id) => {
        const room = found.rooms.find((one) => one.def.id === id);
        if (!calm && !room?.def.camp) return true;
        return (room?.def.spawns ?? []).every((spawn) => state.soothed.includes(spawn.creature));
      });
      state = { ...state, cleared, restockDay: draft.clock.day };
    }
    if (state !== found.state) zone.setDungeon(state);
    for (const { player, room } of arrived) {
      // A room nobody had walked into is Exploration (v0.5, 6.10).
      if ((draft.counters[`entered:${room.def.id}`] ?? 0) === 0) {
        addXp(draft, player.profileId, {
          skill: "skill.exploration",
          amount: draft.balance.skillXp.newRoom,
        });
      }
      if ((draft.counters[`entered:${room.def.id}`] ?? 0) === 0) {
        draft.out.push({ type: "roomFound", zoneId: zone.id, room: room.def.id });
      }
      draft.count("entered", room.def.id);
      // What a puzzle needs, handed to whoever first comes in (rule 7: one player can solve it).
      handOut(draft, zone, player, room);
      // A friend who missed a boss finds what it gave where it was soothed (D-115).
      for (const spawn of room.def.spawns ?? [])
        thank(draft, zone, player.profileId, spawn.creature);
    }
    const soothed = zone.dungeon?.soothed ?? [];
    for (const room of occupied) {
      const spawns = (room.def.spawns ?? []).filter((one) => !soothed.includes(one.creature));
      if (spawns.length === 0 || state.cleared.includes(room.def.id)) continue;
      if (zone.combat.creatures.some((one) => one.room === room.def.id)) continue;
      for (const spawn of spawns) {
        const at = { x: room.x + spawn.at[0] + 0.5, y: room.y + spawn.at[1] + 0.5, h: FEET_H };
        spawnCreature(draft, zone, spawn.creature, at, room.def.id);
      }
    }
    for (const room of occupied) {
      // The Silent Foundry's pieces (6.11), before the puzzle is looked at.
      powerSockets(draft, zone, room);
      logicDoors(draft, zone, room);
      restorePylons(draft, zone, room);
      sproutCrosses(draft, zone, room);
      pressPlates(draft, zone, room);
      checkPuzzle(draft, zone, room);
      growBrambles(draft, zone, room);
      shiftSand(draft, zone, found.def, room);
      if (room.def.puzzle?.kind === "beam") shine(draft, zone, room);
      if (room.def.puzzle?.kind === "gust") blowGusts(draft, zone, room);
      thawPillars(draft, zone, room);
      warmVents(draft, zone, room);
      dimSockets(draft, zone, room);
    }
    // A trial nobody is in any more ends where it was, with nothing lost (D-115).
    for (const room of found.rooms) {
      if (!occupied.has(room) && room.def.waves) endTrial(draft, zone, room);
    }
    blowVents(draft, zone, found.rooms);
  }
}

// Thaw pillars (Frost Spire, D-187)

/**
 * Melts an ice pillar for good: it shows its melted look and stops blocking,
 * and its room's puzzle is checked.
 */
export function meltPillar(draft: Draft, zone: ZoneDraft, entity: TileEntity): boolean {
  const fixture = entity.state.fixture;
  if (!fixture || fixture.look === "melted") return false;
  const { until, ...rest } = fixture;
  void until;
  zone.putEntity({ ...entity, state: { ...entity.state, fixture: { ...rest, look: "melted" } } });
  const room = roomOfCell(draft, zone, entity.x, entity.y);
  if (room) checkPuzzle(draft, zone, room);
  return true;
}

/**
 * A warm light (a torch, the Ember Lantern) held within `thawTiles` of an ice
 * pillar for `thawSec` melts it. Taken away before then, the thaw starts over.
 */
function thawPillars(draft: Draft, zone: ZoneDraft, room: PlacedRoom): void {
  const rules = draft.balance.dungeon;
  const pillars = roomPieces(draft, zone, room.def.id, "ice_pillar").filter(
    (one) => one.state.fixture?.look !== "melted",
  );
  if (pillars.length === 0) return;
  const warm = draft.sortedPlayers(zone.id).filter((one) => {
    const held = one.inventory[one.selected];
    const light = held ? draft.lookups.item(held.item)?.light : undefined;
    return light?.color === "warm" && one.body.fallMs <= 0 && !one.combat.down;
  });
  for (const pillar of pillars) {
    const fixture = pillar.state.fixture;
    if (!fixture) continue;
    const near = warm.some(
      (one) =>
        Math.hypot(one.body.x - (pillar.x + 0.5), one.body.y - (pillar.y + 0.5)) <= rules.thawTiles,
    );
    if (!near) {
      if (fixture.until !== undefined) {
        const { until, ...rest } = fixture;
        void until;
        zone.putEntity({ ...pillar, state: { ...pillar.state, fixture: rest } });
      }
      continue;
    }
    if (fixture.until === undefined) {
      const until = draft.tick + ticks(rules.thawSec);
      zone.putEntity({ ...pillar, state: { ...pillar.state, fixture: { ...fixture, until } } });
    } else if (draft.tick >= fixture.until) {
      meltPillar(draft, zone, pillar);
    }
  }
}

// Cooling vents (Ember Crag, 5.6)

/**
 * A water bucket cools a lava vent to stone for `coolSec`, and nothing is
 * spent: the bucket stays full (rule 5). Cooling one again starts its time
 * over. A room's `cool` puzzle is checked at once.
 */
function coolVent(
  draft: Draft,
  zone: ZoneDraft,
  player: Player,
  room: PlacedRoom,
  entity: TileEntity,
): GameReject | undefined {
  const held = player.inventory[player.selected];
  if (!held || !draft.lookups.item(held.item)?.tags.includes("bucket_water")) {
    return "wrong_target";
  }
  const fixture = entity.state.fixture;
  if (!fixture) return "not_allowed";
  const until = draft.tick + ticks(draft.balance.dungeon.coolSec);
  zone.putEntity({
    ...entity,
    state: { ...entity.state, fixture: { ...fixture, look: "cooled", until } },
  });
  checkPuzzle(draft, zone, room);
  return undefined;
}

/**
 * A cooled vent warms again when its time is up, unless its room's puzzle is
 * solved: then it stays stone for good (D-095).
 */
function warmVents(draft: Draft, zone: ZoneDraft, room: PlacedRoom): void {
  const solved = (zone.dungeon?.solved ?? []).includes(room.def.id);
  for (const vent of roomPieces(draft, zone, room.def.id, "cool_vent")) {
    const fixture = vent.state.fixture;
    if (fixture?.look !== "cooled" || fixture.until === undefined) continue;
    if (!solved && draft.tick < fixture.until) continue;
    const { until, ...rest } = fixture;
    void until;
    const look = solved ? "cooled" : null;
    zone.putEntity({ ...vent, state: { ...vent.state, fixture: { ...rest, look } } });
  }
}

// Starwatch (v0.9, 5.8, D-368)

/** What a stalled golem sets down on the plate it walks onto. */
const GOLEM_BLOCK = "te.stalled_golem";

/** The root a sap room's bridge grows of (5.8). */
const ROOT_SPAN = "block.root_span";

const WAY_STEPS = { n: [0, -1], e: [1, 0], s: [0, 1], w: [-1, 0] } as const;

/**
 * A stalled golem wound by hand walks the way its map faces it, over open
 * ground, and stops beside the first plate it meets with its block set down
 * on it for good (rule 7: one player holds one plate, the golem the other).
 * It walks once; someone standing in its way holds it up (`blocked`), and a
 * golem that has walked is done.
 */
function windGolem(
  draft: Draft,
  zone: ZoneDraft,
  room: PlacedRoom,
  entity: TileEntity,
): GameReject | undefined {
  const fixture = entity.state.fixture;
  if (!fixture || fixture.look === "done") return "not_allowed";
  const [dx, dy] = WAY_STEPS[columnAt(room, entity)?.facing ?? "s"];
  let x = entity.x;
  let y = entity.y;
  for (let step = 0; step < room.w + room.h; step++) {
    const nx = x + dx;
    const ny = y + dy;
    if (!inRoom(room, nx, ny)) return "blocked";
    const next = zone.entity(nx, ny, entity.z);
    const plate = next?.state.fixture;
    if (next && plate && fixtureRole(draft.lookups, next.def) === "plate") {
      zone.putEntity({
        ...next,
        state: { ...next.state, fixture: { ...plate, block: GOLEM_BLOCK, look: "pressed" } },
      });
      zone.removeEntity(entity.x, entity.y, entity.z);
      zone.putEntity({
        ...entity,
        x,
        y,
        state: { ...entity.state, fixture: { ...fixture, look: "done" } },
      });
      checkPuzzle(draft, zone, room);
      return undefined;
    }
    if (next || standsIn(draft, zone, nx, ny) || !standable(zone, nx, ny)) return "blocked";
    x = nx;
    y = ny;
  }
  return "blocked";
}

/**
 * A sap valve is turned open or shut by hand (5.8), and the room's root
 * bridge grows over its gap once every valve that feeds it is open and
 * every valve that leaks is shut. A grown bridge stays (D-095).
 */
function turnValve(
  draft: Draft,
  zone: ZoneDraft,
  room: PlacedRoom,
  entity: TileEntity,
): GameReject | undefined {
  const fixture = entity.state.fixture;
  if (!fixture) return "not_allowed";
  const look = fixture.look === "open" ? null : "open";
  zone.putEntity({ ...entity, state: { ...entity.state, fixture: { ...fixture, look } } });
  const valves = piecesOfRole(draft, zone, room, "sap_valve");
  const right = valves.every(
    (one) => (one.state.fixture?.look === "open") === (columnAt(room, one)?.feeds === true),
  );
  if (right) {
    for (const bridge of piecesOfRole(draft, zone, room, "root_bridge")) {
      const own = bridge.state.fixture;
      if (!own || own.look === "grown") continue;
      zone.putEntity({ ...bridge, state: { ...bridge.state, fixture: { ...own, look: "grown" } } });
      const way = CARDINALS.find(([sx, sy]) => chasmAt(zone, bridge.x + sx, bridge.y + sy));
      if (way) growPad(draft, zone, bridge.x, bridge.y, bridge.z - 1, way[0], way[1], ROOT_SPAN);
    }
  }
  checkPuzzle(draft, zone, room);
  return undefined;
}

/** A sap spring fills the empty bucket in hand with sap, endlessly (5.8). */
function drawSap(draft: Draft, player: Player): GameReject | undefined {
  const held = player.inventory[player.selected];
  const full = held ? draft.lookups.item(held.item)?.fills?.["fluid.sap"] : undefined;
  if (!held || !full) return "wrong_target";
  const filled = draft.stacksOf(full, 1)[0] ?? null;
  const left = held.count > 1 ? { ...held, count: held.count - 1 } : null;
  let inventory = withSlot(player.inventory, player.selected, left);
  if (filled) {
    if (!left) inventory = withSlot(inventory, player.selected, filled);
    else if (!hasRoomFor(inventory, filled, draft.lookups.item)) return "inventory_full";
    else inventory = addStack(inventory, filled, draft.lookups.item).slots;
  }
  draft.setPlayer({ ...player, inventory });
  draft.out.push({ type: "inventory", profileId: player.profileId });
  return undefined;
}

/** Whether a clock gear shows the hour painted for it (5.8): north is where it starts. */
function gearShows(room: PlacedRoom, gear: TileEntity): boolean {
  const time = columnAt(room, gear)?.time ?? "n";
  return (gear.state.fixture?.look ?? "n") === time;
}

/**
 * A trace plate in reach traced with the constellation painted over it (5.8):
 * by day as well, since the vault's ceiling is painted. It shows it is traced
 * for good, and its room's puzzle is looked at.
 */
export function tracePlate(
  draft: Draft,
  player: Player,
  zone: ZoneDraft,
  cell: Cell,
  constellation: string,
  pairs: readonly (readonly [number, number])[],
): GameReject | undefined {
  const entity = zone.entity(cell.x, cell.y, cell.z);
  const fixture = entity?.state.fixture;
  const room = entity ? roomOfCell(draft, zone, cell.x, cell.y) : undefined;
  if (!entity || !fixture || !room) return "wrong_target";
  if (fixtureRole(draft.lookups, entity.def) !== "trace_plate") return "wrong_target";
  if (!reaches(draft, player, cell)) return "too_far";
  if (fixture.look === "traced") return "already_claimed";
  if (columnAt(room, entity)?.constellation !== constellation) return "wrong_trace";
  if (!checkTrace(constellation, pairs)) return "wrong_trace";
  zone.putEntity({
    ...entity,
    state: { ...entity.state, fixture: { ...fixture, look: "traced" } },
  });
  checkPuzzle(draft, zone, room);
  return undefined;
}

/** Whether a cell holds a trace plate (5.8), for the `trace` action. */
export function isTracePlate(draft: Draft, zone: ZoneDraft, cell: Cell): boolean {
  const entity = zone.entity(cell.x, cell.y, cell.z);
  return !!entity && fixtureRole(draft.lookups, entity.def) === "trace_plate";
}

/**
 * The Starbeam Lens on a star socket (5.8): charged for `socketSec`. Charging
 * it again starts its time over. Returns false for anything else.
 */
export function chargeStarSocket(draft: Draft, zone: ZoneDraft, entity: TileEntity): boolean {
  const fixture = entity.state.fixture;
  if (!fixture || fixtureRole(draft.lookups, entity.def) !== "star_socket") return false;
  const until = draft.tick + ticks(draft.balance.starwatch.socketSec);
  zone.putEntity({
    ...entity,
    state: { ...entity.state, fixture: { ...fixture, look: "charged", until } },
  });
  return true;
}

/**
 * The Starbeam Lens on a mirror (5.8): it turns to face the way the lens's
 * holder faces. Returns false for anything that is not a turning statue.
 */
export function aimMirror(
  draft: Draft,
  zone: ZoneDraft,
  entity: TileEntity,
  way: readonly [number, number],
): boolean {
  const fixture = entity.state.fixture;
  if (!fixture || fixtureRole(draft.lookups, entity.def) !== "statue") return false;
  const [dx, dy] = way;
  const look = dx > 0 ? "e" : dx < 0 ? "w" : dy > 0 ? "s" : null;
  zone.putEntity({ ...entity, state: { ...entity.state, fixture: { ...fixture, look } } });
  const room = roomOfCell(draft, zone, entity.x, entity.y);
  if (room?.def.puzzle?.kind === "beam") shine(draft, zone, room);
  return true;
}

/**
 * A charged star socket goes dark when its time is up, unless its room's
 * puzzle is solved: then it stays charged for good (D-095).
 */
function dimSockets(draft: Draft, zone: ZoneDraft, room: PlacedRoom): void {
  const solved = (zone.dungeon?.solved ?? []).includes(room.def.id);
  for (const socket of piecesOfRole(draft, zone, room, "star_socket")) {
    const fixture = socket.state.fixture;
    if (fixture?.look !== "charged" || fixture.until === undefined) continue;
    if (!solved && draft.tick < fixture.until) continue;
    const { until, ...rest } = fixture;
    void until;
    const look = solved ? "charged" : null;
    zone.putEntity({ ...socket, state: { ...socket.state, fixture: { ...rest, look } } });
  }
}

// Wisteria Reach (v0.7, 5.10)

/** The legend column a piece of a room stands in: its aspect, or the reagent it gives. */
function columnAt(room: PlacedRoom, cell: Cell) {
  const char = room.def.rows[cell.y - room.y]?.[cell.x - room.x];
  const column = char === undefined ? undefined : columnOf(room.def, char);
  return typeof column === "object" ? column : undefined;
}

/** The phial of an aspect: `aspect.stone` is held as `item.phial_stone`. */
function phialOf(aspect: string): string {
  return `item.phial_${aspect.slice("aspect.".length)}`;
}

/**
 * An aspect lock opens with a phial of its aspect in hand (5.10, test 326). A
 * dungeon's locks take nothing, so a phial is never spent on a puzzle. A shot
 * of the Phial Sling, and a compound's two parents, come with the sling.
 */
function openAspectLock(
  draft: Draft,
  zone: ZoneDraft,
  player: Player,
  room: PlacedRoom,
  entity: TileEntity,
): GameReject | undefined {
  const fixture = entity.state.fixture;
  const aspect = columnAt(room, entity)?.aspect;
  if (!fixture || !aspect || fixture.look === "open") return "not_allowed";
  if (player.inventory[player.selected]?.item !== phialOf(aspect)) return "wrong_target";
  zone.putEntity({ ...entity, state: { ...entity.state, fixture: { ...fixture, look: "open" } } });
  checkPuzzle(draft, zone, room);
  return undefined;
}

/**
 * An aspect well loads the Phial Sling in hand with its aspect, or gives a
 * phial of it to an empty hand, once a character (5.10), so a lock can always
 * be opened by hand.
 */
function drawFromWell(
  draft: Draft,
  zone: ZoneDraft,
  player: Player,
  room: PlacedRoom,
  entity: TileEntity,
): GameReject | undefined {
  const fixture = entity.state.fixture;
  const aspect = columnAt(room, entity)?.aspect;
  if (!fixture || !aspect) return "not_allowed";
  const held = player.inventory[player.selected];
  if (held && draft.lookups.item(held.item)?.use?.kind === "sling") {
    const use = draft.lookups.item(held.item)?.use;
    if (use?.kind !== "sling" || !use.phial) return "wrong_target";
    const inventory = [...player.inventory];
    inventory[player.selected] = { ...held, inst: { loaded: aspect } };
    draft.setPlayer({ ...player, inventory });
    draft.out.push({ type: "inventory", profileId: player.profileId });
    return undefined;
  }
  if (held) return "wrong_target";
  const opened = fixture.opened ?? [];
  if (opened.includes(player.profileId)) return "already_claimed";
  zone.putEntity({
    ...entity,
    state: { ...entity.state, fixture: { ...fixture, opened: [...opened, player.profileId] } },
  });
  hand(draft, zone, player, [{ item: phialOf(aspect), count: 1 }]);
  return undefined;
}

/** The aspects of a room's wells, in cell order (the Unraveled's strands are drawn from them). */
export function wellAspects(draft: Draft, zone: ZoneDraft, roomId: string): string[] {
  const room = dungeonOf(draft, zone)?.rooms.find((one) => one.def.id === roomId);
  if (!room) return [];
  return roomPieces(draft, zone, roomId, "jar_source").flatMap((well) => {
    const aspect = columnAt(room, well)?.aspect;
    return aspect ? [aspect] : [];
  });
}

/**
 * Whether a Phial Sling shot of `aspect` opens this: a strand or a lock of
 * that aspect, or of a compound whose other parent was shot within
 * `balance.phialSling.partsSec` (5.10). Returns the shots still counting
 * with this one, and whether they open it.
 */
export function shotOpens(
  draft: Draft,
  want: string,
  aspect: string,
  parts: readonly { readonly aspect: string; readonly atTick: number }[],
): { opens: boolean; parts: { aspect: string; atTick: number }[] } {
  const since = draft.tick - ticks(draft.balance.phialSling.partsSec);
  const earlier = parts.filter((one) => one.atTick >= since);
  const recent = [...earlier, { aspect, atTick: draft.tick }];
  // Its own aspect opens it, and the shots before still count for the rest.
  if (want === aspect) return { opens: true, parts: earlier };
  const parents = draft.lookups.aspect(want)?.parents ?? [];
  const opens =
    parents.length === 2 && parents.every((one) => recent.some((part) => part.aspect === one));
  if (!opens) return { opens, parts: recent };
  // A compound uses up one shot of each parent.
  const left = [...recent];
  for (const parent of parents)
    left.splice(
      left.findIndex((one) => one.aspect === parent),
      1,
    );
  return { opens, parts: left };
}

/**
 * A Phial Sling shot of an aspect on an aspect lock (5.10, test 326): its own
 * aspect opens it, and a compound's opens to its two parents shot within 4 s.
 * True when the shot did anything (the lock keeps the shot for its pair).
 */
export function shootLock(
  draft: Draft,
  zone: ZoneDraft,
  entity: TileEntity,
  aspect: string,
): boolean {
  const fixture = entity.state.fixture;
  const room = roomOfCell(draft, zone, entity.x, entity.y);
  const want = room ? columnAt(room, entity)?.aspect : undefined;
  if (!fixture || !room || !want || fixture.look === "open") return false;
  const shot = shotOpens(draft, want, aspect, fixture.parts ?? []);
  const { parts, ...rest } = fixture;
  void parts;
  const next = shot.opens
    ? { ...rest, look: "open" }
    : { ...rest, ...(shot.parts.length > 0 ? { parts: shot.parts } : {}) };
  zone.putEntity({ ...entity, state: { ...entity.state, fixture: next } });
  if (shot.opens) checkPuzzle(draft, zone, room);
  return true;
}

/**
 * A brew settled in a cauldron of a brew room: its own recipe solves the
 * room (5.10, test 327), and with it frees whoever dozes there.
 */
export function brewedInRoom(draft: Draft, zone: ZoneDraft, cell: Cell, recipe: string): void {
  const found = dungeonOf(draft, zone);
  const room = found ? roomAt(found.rooms, cell.x, cell.y) : undefined;
  const entity = zone.entity(cell.x, cell.y, cell.z);
  const fixture = entity?.state.fixture;
  if (!room || !entity || !fixture || room.def.puzzle?.kind !== "brew") return;
  if (room.def.puzzle.recipe !== recipe || fixtureRole(draft.lookups, entity.def) !== "brew")
    return;
  zone.putEntity({
    ...entity,
    state: { ...entity.state, fixture: { ...fixture, look: "brewed" } },
  });
  checkPuzzle(draft, zone, room);
}

// The Overgrown Ark (v0.8, 5.15, D-312)

/** The species a cross is made from: the two parents its def names. */
function crossParents(draft: Draft, species: string): string[] {
  const def = draft.lookups.species(species);
  const cross = def && "crosses" in def ? def.crosses?.[0] : undefined;
  return cross ? [cross.a, cross.b] : [];
}

/** The species a seed item plants, if it is a seed. */
function seedSpecies(draft: Draft, item: string): string | undefined {
  const def = draft.lookups.item(item);
  const te = def?.places ? draft.lookups.tileEntityDef(def.places) : undefined;
  return te ? componentOf(te, "growable")?.species : undefined;
}

/**
 * A puff of pollen from the Bellows on a seed lock (5.15, test 361): its own
 * species opens it, and a crossed species opens once both its parents' pollen
 * has reached it, in either order. A lock keeps the pollen it was given until
 * it opens, so nobody has to hurry between blooms. True when the puff did anything.
 */
export function pollinateLock(
  draft: Draft,
  zone: ZoneDraft,
  entity: TileEntity,
  species: string,
): boolean {
  const fixture = entity.state.fixture;
  const room = roomOfCell(draft, zone, entity.x, entity.y);
  const want = room ? columnAt(room, entity)?.species : undefined;
  if (!fixture || !room || !want || fixture.look === "open") return false;
  const parents = crossParents(draft, want);
  if (species !== want && !parents.includes(species)) return false;
  const given = fixture.parts ?? [];
  const parts = given.some((one) => one.aspect === species)
    ? given
    : [...given, { aspect: species, atTick: draft.tick }];
  const opens =
    species === want ||
    (parents.length === 2 && parents.every((one) => parts.some((part) => part.aspect === one)));
  const { parts: was, ...rest } = fixture;
  void was;
  const next = opens ? { ...rest, look: "open" } : { ...rest, parts };
  zone.putEntity({ ...entity, state: { ...entity.state, fixture: next } });
  if (opens) checkPuzzle(draft, zone, room);
  return true;
}

/** Smoke from the Bellows quiets a comb ward for `ark.wardSec` (5.15, test 362). */
export function smokeWard(draft: Draft, zone: ZoneDraft, entity: TileEntity): boolean {
  const fixture = entity.state.fixture;
  if (!fixture || fixture.look === "off") return false;
  if (fixtureRole(draft.lookups, entity.def) !== "comb_ward") return false;
  const until = draft.tick + ticks(draft.balance.ark.wardSec);
  zone.putEntity({
    ...entity,
    state: { ...entity.state, fixture: { ...fixture, look: "off", until } },
  });
  return true;
}

/** The Bellows in hand takes a load: a species' pollen or smoke (5.15). */
function loadBellows(draft: Draft, player: Player, load: string): GameReject | undefined {
  const held = player.inventory[player.selected];
  const use = held ? draft.lookups.item(held.item)?.use : undefined;
  if (!held || use?.kind !== "sling" || !use.bellows) return "wrong_target";
  const inventory = [...player.inventory];
  inventory[player.selected] = { ...held, inst: { loaded: load } };
  draft.setPlayer({ ...player, inventory });
  draft.out.push({ type: "inventory", profileId: player.profileId });
  return undefined;
}

/** A honey door softens to honey in hand and stays open (5.15). The honey is kept. */
function softenHoneyDoor(
  draft: Draft,
  zone: ZoneDraft,
  player: Player,
  room: PlacedRoom,
  entity: TileEntity,
): GameReject | undefined {
  const fixture = entity.state.fixture;
  if (!fixture || entity.state.door?.open) return "not_allowed";
  if (player.inventory[player.selected]?.item !== "item.honey") return "wrong_target";
  zone.putEntity({
    ...entity,
    state: { ...entity.state, door: { open: true }, fixture: { ...fixture, look: "open" } },
  });
  checkPuzzle(draft, zone, room);
  return undefined;
}

/** A honey tap gives one honey to each character (5.15), so a honey door can always be opened. */
function drawHoney(
  draft: Draft,
  zone: ZoneDraft,
  player: Player,
  entity: TileEntity,
): GameReject | undefined {
  const fixture = entity.state.fixture;
  if (!fixture) return "not_allowed";
  const opened = fixture.opened ?? [];
  if (opened.includes(player.profileId)) return "already_claimed";
  zone.putEntity({
    ...entity,
    state: { ...entity.state, fixture: { ...fixture, opened: [...opened, player.profileId] } },
  });
  hand(draft, zone, player, [{ item: "item.honey", count: 1 }]);
  return undefined;
}

/**
 * Old crop sticks in a cross room (5.15): a seed of each of the room's
 * cross's two parents is set in them, by hand, and nothing is used up. With
 * both set the cross grows, and sprouts `ark.crossSec` later.
 */
function sowCross(
  draft: Draft,
  zone: ZoneDraft,
  player: Player,
  room: PlacedRoom,
  entity: TileEntity,
): GameReject | undefined {
  const fixture = entity.state.fixture;
  const want = room.def.puzzle?.kind === "cross" ? room.def.puzzle.species : undefined;
  if (!fixture || !want || fixture.look !== null) return "not_allowed";
  const parents = crossParents(draft, want);
  const held = player.inventory[player.selected];
  const species = held ? seedSpecies(draft, held.item) : undefined;
  if (!species || !parents.includes(species)) return "wrong_target";
  const sown = fixture.parts ?? [];
  if (sown.some((one) => one.aspect === species)) return "already_claimed";
  const parts = [...sown, { aspect: species, atTick: draft.tick }];
  const both = parents.every((one) => parts.some((part) => part.aspect === one));
  const next = both
    ? { ...fixture, parts, look: "growing", until: draft.tick + ticks(draft.balance.ark.crossSec) }
    : { ...fixture, parts };
  zone.putEntity({ ...entity, state: { ...entity.state, fixture: next } });
  return undefined;
}

/** A growing cross sprouts when its time is up, and its room is looked at. */
function sproutCrosses(draft: Draft, zone: ZoneDraft, room: PlacedRoom): void {
  for (const sticks of piecesOfRole(draft, zone, room, "cross")) {
    const fixture = sticks.state.fixture;
    if (fixture?.look !== "growing" || (fixture.until ?? 0) > draft.tick) continue;
    zone.putEntity({
      ...sticks,
      state: { ...sticks.state, fixture: { ...fixture, look: "sprouted" } },
    });
  }
}

// The Silent Foundry (v0.6, 6.11, D-224)

/** Whether a power socket has power: Spark reaches it, or a glove hit is still warm. */
function socketPowered(draft: Draft, socket: TileEntity): boolean {
  return (socket.state.spark?.share ?? 0) > 0 || (socket.state.fixture?.until ?? -1) > draft.tick;
}

/**
 * A socket shows it is powered while it has power; in a solved room it stays
 * so. A room's `power` puzzle is solved when every socket has power at once.
 */
function powerSockets(draft: Draft, zone: ZoneDraft, room: PlacedRoom): void {
  const solved = zone.dungeon?.solved.includes(room.def.id) ?? false;
  for (const socket of piecesOfRole(draft, zone, room, "socket_power")) {
    const fixture = socket.state.fixture;
    if (!fixture) continue;
    const look = solved || socketPowered(draft, socket) ? "powered" : null;
    if (fixture.look === look) continue;
    zone.putEntity({ ...socket, state: { ...socket.state, fixture: { ...fixture, look } } });
  }
}

/**
 * A logic door is a signal door: the signal pass opens it while its input is
 * above 0. Once open it shows so and stays open (the signal door never shuts
 * it again), and a room's `logic` puzzle is solved when every one has opened.
 */
function logicDoors(draft: Draft, zone: ZoneDraft, room: PlacedRoom): void {
  for (const door of piecesOfRole(draft, zone, room, "logic_door")) {
    const fixture = door.state.fixture;
    if (!fixture || fixture.look === "open" || !door.state.door?.open) continue;
    zone.putEntity({ ...door, state: { ...door.state, fixture: { ...fixture, look: "open" } } });
  }
}

/**
 * A pylon the Charge Glove cut comes back on when its time is up, and a comb
 * ward the Bellows' smoke quieted wakes again (v0.8, 5.15).
 */
function restorePylons(draft: Draft, zone: ZoneDraft, room: PlacedRoom): void {
  const pieces = [
    ...piecesOfRole(draft, zone, room, "pylon"),
    ...piecesOfRole(draft, zone, room, "comb_ward"),
  ];
  for (const pylon of pieces) {
    const fixture = pylon.state.fixture;
    if (fixture?.look !== "off" || (fixture.until ?? 0) > draft.tick) continue;
    const { until, ...rest } = fixture;
    void until;
    zone.putEntity({ ...pylon, state: { ...pylon.state, fixture: { ...rest, look: null } } });
  }
}

/**
 * What a Charge Glove throw does to a piece (6.11): a socket has power for
 * `socketSec`, a pylon is cut for `pylonSec`. Returns false for anything else.
 */
export function chargePiece(draft: Draft, zone: ZoneDraft, entity: TileEntity): boolean {
  const role = fixtureRole(draft.lookups, entity.def);
  const fixture = entity.state.fixture;
  if (!fixture || (role !== "socket_power" && role !== "pylon")) return false;
  const rules = draft.balance.foundryIsland;
  const sec = role === "pylon" ? rules.pylonSec : rules.socketSec;
  const look = role === "pylon" ? "off" : "powered";
  const until = draft.tick + ticks(sec);
  zone.putEntity({ ...entity, state: { ...entity.state, fixture: { ...fixture, look, until } } });
  return true;
}

/** How many pieces of a role in a creature's room are cut, for a shield (the Overseer). */
export function cutPieces(draft: Draft, zone: ZoneDraft, roomId: string, role: string): number {
  return roomPieces(draft, zone, roomId, role).filter((one) => one.state.fixture?.look === "off")
    .length;
}

/**
 * Whether a player may build in a cell of a dungeon: only in a room's build
 * cells (a cable to a socket, a logic room's gates, D-224).
 */
export function buildsIn(draft: Draft, zone: ZoneDraft, x: number, y: number): boolean {
  const found = dungeonOf(draft, zone);
  const room = found ? roomAt(found.rooms, x, y) : undefined;
  if (!room) return false;
  return (room.def.build ?? []).some(([bx, by]) => room.x + bx === x && room.y + by === y);
}

// Shifting sand (Dune Atoll, 5.6, D-183)

/**
 * Shifting sand in a room someone is in: the ground under every piece is
 * there for `shiftUpSec`, then gone for `shiftDownSec`, all together on the
 * world's tick, and the piece looks to be sinking for the last `shiftWarnSec`
 * before it goes. Whoever stands on it as it goes falls, and is set back where
 * they came into the room with no harm done (D-106).
 */
function shiftSand(draft: Draft, zone: ZoneDraft, dungeon: DungeonDef, room: PlacedRoom): void {
  const rules = draft.balance.dungeon;
  const up = ticks(rules.shiftUpSec);
  const period = up + ticks(rules.shiftDownSec);
  const phase = draft.tick % period;
  const low = phase >= up;
  const look = low ? "low" : phase >= up - ticks(rules.shiftWarnSec) ? "sinking" : null;
  const ground = room.def.ground ?? dungeon.floors[room.floorIndex]?.ground;
  if (!ground) return;
  for (const entity of roomPieces(draft, zone, room.def.id, "shifting")) {
    const fixture = entity.state.fixture;
    if (fixture && fixture.look !== look) {
      zone.putEntity({ ...entity, state: { ...entity.state, fixture: { ...fixture, look } } });
    }
    const z = entity.z - 1;
    const there = zone.blockDef(entity.x, entity.y, z) !== undefined;
    if (low && there) zone.setBlock(entity.x, entity.y, z, null);
    if (!low && !there) zone.setBlock(entity.x, entity.y, z, ground);
  }
}

// Gust doors (the Gale Roost, 5.12, D-195)

/** What a gust finds in a cell of the zone, inside its room. */
function gustCellAt(
  draft: Draft,
  zone: ZoneDraft,
  room: PlacedRoom,
  x: number,
  y: number,
): GustCell {
  if (!inRoom(room, x, y)) return "stop";
  const z = GROUND_Z + 1;
  const entity = zone.entity(x, y, z);
  if (entity && fixtureRole(draft.lookups, entity.def) === "gust_door") return "door";
  if (entity && zone.entityDef(entity)?.blocksMovement && !entity.state.door?.open) return "stop";
  return zone.blockDef(x, y, z)?.solid ? "stop" : "open";
}

/** The way a room's wind blows: where its first weather vane points (north with no look). */
export function roomWind(draft: Draft, zone: ZoneDraft, room: PlacedRoom) {
  return statueWay(piecesOfRole(draft, zone, room, "vane")[0]?.state.fixture?.look);
}

/**
 * Opens the gust doors a room's wind blows on and shuts the rest, until the
 * puzzle is solved: then they stand open for good (D-095). A door shuts only
 * once nobody stands in it, so nobody is ever caught in one.
 */
function blowGusts(draft: Draft, zone: ZoneDraft, room: PlacedRoom): void {
  if (zone.dungeon?.solved.includes(room.def.id)) return;
  const fans = piecesOfRole(draft, zone, room, "gust_fan").map((one) => [one.x, one.y] as const);
  const blown = blownDoors(fans, roomWind(draft, zone, room), (x, y) =>
    gustCellAt(draft, zone, room, x, y),
  );
  for (const entity of piecesOfRole(draft, zone, room, "gust_door")) {
    const fixture = entity.state.fixture;
    if (!fixture) continue;
    const open = blown.has(`${entity.x},${entity.y}`);
    if (!open && entity.state.door?.open && standsIn(draft, zone, entity.x, entity.y)) continue;
    if ((entity.state.door?.open ?? false) === open) continue;
    zone.putEntity({
      ...entity,
      state: {
        ...entity.state,
        door: { open },
        fixture: { ...fixture, look: open ? "open" : null },
      },
    });
  }
}

/** Whether a player stands in a cell of a zone. */
function standsIn(draft: Draft, zone: ZoneDraft, x: number, y: number): boolean {
  return draft
    .sortedPlayers(zone.id)
    .some((one) => Math.floor(one.body.x) === x && Math.floor(one.body.y) === y);
}

// Turning statues (the Ancient Ruins, 5.6, D-184)

/** What a beam finds in a cell of the zone, inside its room. */
function beamCellAt(
  draft: Draft,
  zone: ZoneDraft,
  room: PlacedRoom,
  x: number,
  y: number,
): BeamCell {
  if (!inRoom(room, x, y)) return { kind: "stop" };
  const z = GROUND_Z + 1;
  const entity = zone.entity(x, y, z);
  const role = entity ? fixtureRole(draft.lookups, entity.def) : undefined;
  if (entity && role === "statue")
    return { kind: "statue", faces: statueWay(entity.state.fixture?.look) };
  if (role === "crystal") return { kind: "crystal" };
  if (entity && zone.entityDef(entity)?.blocksMovement && !entity.state.door?.open) {
    return { kind: "stop" };
  }
  return zone.blockDef(x, y, z)?.solid ? { kind: "stop" } : { kind: "open" };
}

/** The beams of a room's sun windows, each followed to where it stops. */
export function roomBeams(draft: Draft, zone: ZoneDraft, room: PlacedRoom) {
  return piecesOfRole(draft, zone, room, "beam").map((one) =>
    traceBeam([one.x, one.y], (x, y) => beamCellAt(draft, zone, room, x, y)),
  );
}

/**
 * Lights the crystals a room's beams reach and puts out the others, until
 * the puzzle is solved: then they stay lit for good (D-095).
 */
function shine(draft: Draft, zone: ZoneDraft, room: PlacedRoom): void {
  if (zone.dungeon?.solved.includes(room.def.id)) return;
  const lit = new Set(
    roomBeams(draft, zone, room).flatMap((one) => (one.lit ? [`${one.lit[0]},${one.lit[1]}`] : [])),
  );
  for (const entity of piecesOfRole(draft, zone, room, "crystal")) {
    const fixture = entity.state.fixture;
    const look = lit.has(`${entity.x},${entity.y}`) ? "lit" : null;
    if (fixture && fixture.look !== look) {
      zone.putEntity({ ...entity, state: { ...entity.state, fixture: { ...fixture, look } } });
    }
  }
}

/** The tile entities of one role in a room. */
function piecesOfRole(draft: Draft, zone: ZoneDraft, room: PlacedRoom, role: string): TileEntity[] {
  return [...zone.tileEntities.values()].filter(
    (one) =>
      one.state.fixture !== undefined &&
      inRoom(room, one.x, one.y) &&
      fixtureRole(draft.lookups, one.def) === role,
  );
}

// Brambles and the trial (5.12, row 7c, D-115)

/** The thorns a weapon cuts: one creature per bramble wall that stands. */
const BRAMBLE = "creature.bramble";

/**
 * Bramble walls in a room someone is in: a standing one has its thorns out
 * for a weapon to cut, and a cut one grows back once its time is up and
 * nobody stands in it.
 */
function growBrambles(draft: Draft, zone: ZoneDraft, room: PlacedRoom): void {
  for (const entity of [...zone.tileEntities.values()]) {
    const fixture = entity.state.fixture;
    if (!fixture || !inRoom(room, entity.x, entity.y)) continue;
    if (fixtureRole(draft.lookups, entity.def) !== "bramble") continue;
    const cx = entity.x + 0.5;
    const cy = entity.y + 0.5;
    if (fixture.look === "cut") {
      if ((fixture.until ?? 0) > draft.tick) continue;
      const inside = draft
        .sortedPlayers(zone.id)
        .some((one) => Math.floor(one.body.x) === entity.x && Math.floor(one.body.y) === entity.y);
      if (inside) continue;
      const rest = { ...fixture };
      delete rest.until;
      zone.putEntity({
        ...entity,
        state: { ...entity.state, door: { open: false }, fixture: { ...rest, look: null } },
      });
    }
    const out = zone.combat.creatures.some(
      (one) =>
        one.def === BRAMBLE && Math.floor(one.x) === entity.x && Math.floor(one.y) === entity.y,
    );
    if (!out) spawnCreature(draft, zone, BRAMBLE, { x: cx, y: cy, h: FEET_H });
  }
}

/** A bramble's thorns were cut: its wall opens, and grows back after a while (5.12). */
export function brambleCut(draft: Draft, zone: ZoneDraft, x: number, y: number): void {
  const entity = zone.entity(Math.floor(x), Math.floor(y), GROUND_Z + 1);
  const fixture = entity?.state.fixture;
  if (!entity || !fixture || fixtureRole(draft.lookups, entity.def) !== "bramble") return;
  const until = draft.tick + ticks(draft.balance.dungeon.brambleRegrowSec);
  zone.putEntity({
    ...entity,
    state: { ...entity.state, door: { open: true }, fixture: { ...fixture, look: "cut", until } },
  });
}

/** A room's trial totem. */
function totemOf(draft: Draft, zone: ZoneDraft, room: PlacedRoom): TileEntity | undefined {
  return piecesOf(draft, zone, room).find((one) => one.role === "totem")?.entity;
}

/** Brings out a wave of a trial, its creatures counted as the room's. */
function startWave(draft: Draft, zone: ZoneDraft, room: PlacedRoom, wave: number): void {
  for (const spawn of room.def.waves?.[wave] ?? []) {
    const at = { x: room.x + spawn.at[0] + 0.5, y: room.y + spawn.at[1] + 0.5, h: FEET_H };
    spawnCreature(draft, zone, spawn.creature, at, room.def.id);
  }
  draft.out.push({ type: "trialWave", zoneId: zone.id, room: room.def.id, wave });
}

/** A lit totem in a room everyone left goes out, and its wave goes home. */
function endTrial(draft: Draft, zone: ZoneDraft, room: PlacedRoom): void {
  const totem = totemOf(draft, zone, room);
  const fixture = totem?.state.fixture;
  if (!totem || !fixture || fixture.look !== "lit") return;
  const rest = { ...fixture };
  delete rest.wave;
  zone.putEntity({ ...totem, state: { ...totem.state, fixture: { ...rest, look: null } } });
  zone.setCombat({
    ...zone.combat,
    creatures: zone.combat.creatures.filter((one) => one.room !== room.def.id),
  });
}

// Bosses soothed (D-107, row 7c)

/**
 * What a soothed boss gives, to one character, once: the dungeon item from
 * the mini-boss, the Keystone Seed and the rest from the Keeper (D-115).
 */
function thank(draft: Draft, zone: ZoneDraft, profileId: string, creature: string): void {
  const state = zone.dungeon;
  const def = draft.lookups.creature(creature);
  const gives = def?.soothed?.gives ?? [];
  const player = draft.player(profileId);
  if (!state || !player || gives.length === 0 || !state.soothed.includes(creature)) return;
  const already = state.thanked[creature] ?? [];
  if (already.includes(profileId)) return;
  zone.setDungeon({ ...state, thanked: { ...state.thanked, [creature]: [...already, profileId] } });
  hand(draft, zone, player, gives);
  draft.out.push({ type: "gave", zoneId: zone.id, profileId, creature, items: gives });
}

/**
 * A boss was soothed: it never comes back, and everyone on the island gets
 * what it gives. The Keeper also gives the mural's last fragment, and from
 * the next morning the island's creatures come back each day (D-095).
 */
export function bossSoothed(draft: Draft, zone: ZoneDraft, creature: string): void {
  const found = dungeonOf(draft, zone);
  if (!found || found.state.soothed.includes(creature)) return;
  let state: DungeonState = { ...found.state, soothed: [...found.state.soothed, creature] };
  if (creature === found.def.keeper) {
    state = { ...state, restockDay: draft.clock.day };
    // An island's boss counts for its completion (v0.5, 5.6).
    islandBossSoothed(draft, zone);
    if (!state.murals.includes(KEEPER_FRAGMENT)) {
      state = { ...state, murals: [...state.murals, KEEPER_FRAGMENT].sort((a, b) => a - b) };
      draft.out.push({
        type: "mural",
        zoneId: zone.id,
        dungeon: state.id,
        fragment: KEEPER_FRAGMENT,
      });
    }
  }
  zone.setDungeon(state);
  for (const player of draft.sortedPlayers(zone.id)) thank(draft, zone, player.profileId, creature);
}

/** The mural fragment only the Keeper gives (5.12). */
const KEEPER_FRAGMENT = 5;

// Puzzles (5.12, row 7b, D-114)

/** The pieces a puzzle is made of. */
const PIECE_ROLES: readonly string[] = [
  "crystal",
  "plate",
  "bell",
  "socket",
  "vent",
  "totem",
  "brazier",
  "moss",
  "ice_pillar",
  "cool_vent",
  "gust_door",
  "socket_power",
  "logic_door",
  "aspect_lock",
  "brew",
  "cross_lock",
  "honey_door",
  "cross",
  "root_bridge",
  "trace_plate",
  "gear",
  "star_socket",
];

/** What each piece shows when it is done. */
const DONE_LOOK: Readonly<Record<string, string>> = {
  plate: "pressed",
  bell: "rung",
  socket: "grown",
  vent: "plugged",
  totem: "done",
  brazier: "lit",
  moss: "awake",
  crystal: "lit",
  ice_pillar: "melted",
  cool_vent: "cooled",
  gust_door: "open",
  socket_power: "powered",
  logic_door: "open",
  aspect_lock: "open",
  brew: "brewed",
  cross_lock: "open",
  honey_door: "open",
  cross: "sprouted",
  root_bridge: "grown",
  trace_plate: "traced",
  star_socket: "charged",
};

/** The leaf pad a vine root grows over a gap (5.12). */
const VINE_PAD = "block.leaf_pad";

/** Whether a piece shows its done look: a brazier lit, moss awake, a bell rung. */
export function pieceDone(draft: Draft, entity: TileEntity): boolean {
  const role = fixtureRole(draft.lookups, entity.def);
  return role !== undefined && entity.state.fixture?.look === DONE_LOOK[role];
}

/** A dark room with a brazier lit in it is lit (5.12). */
export function roomLit(draft: Draft, zone: ZoneDraft, room: PlacedRoom): boolean {
  if (!room.def.dark) return true;
  return piecesOf(draft, zone, room).some(
    (one) => one.role === "brazier" && one.entity.state.fixture?.look === "lit",
  );
}

/**
 * A leaf pad grows from a socket (or a vine from its root) one way, over
 * every cell of the gap beyond it, and stays (5.12).
 */
export function growPad(
  draft: Draft,
  zone: ZoneDraft,
  x: number,
  y: number,
  ground: number,
  dx: number,
  dy: number,
  pad: string,
): void {
  // The way, to the nearest of the four sides.
  const [sx, sy] = Math.abs(dx) >= Math.abs(dy) ? [Math.sign(dx), 0] : [0, Math.sign(dy)];
  if (!draft.lookups.blockDef(pad)) return;
  for (let step = 1; step <= 16; step++) {
    const cx = x + sx * step;
    const cy = y + sy * step;
    if (zone.blockDef(cx, cy, ground) !== undefined) return;
    zone.setBlock(cx, cy, ground, pad);
  }
}

function inRoom(room: PlacedRoom, x: number, y: number): boolean {
  return x >= room.x && y >= room.y && x < room.x + room.w && y < room.y + room.h;
}

/** A room's puzzle pieces, each with its role. */
function piecesOf(
  draft: Draft,
  zone: ZoneDraft,
  room: PlacedRoom,
): { role: string; entity: TileEntity }[] {
  const out: { role: string; entity: TileEntity }[] = [];
  for (const entity of zone.tileEntities.values()) {
    if (!entity.state.fixture || !inRoom(room, entity.x, entity.y)) continue;
    const role = fixtureRole(draft.lookups, entity.def);
    if (role && PIECE_ROLES.includes(role)) out.push({ role, entity });
  }
  return out;
}

/** The pieces of one role in a room of the zone's dungeon, by the room's id, in cell order. */
export function roomPieces(
  draft: Draft,
  zone: ZoneDraft,
  roomId: string,
  role: string,
): TileEntity[] {
  const room = dungeonOf(draft, zone)?.rooms.find((one) => one.def.id === roomId);
  if (!room) return [];
  const out: TileEntity[] = [];
  for (const entity of zone.tileEntities.values()) {
    if (!entity.state.fixture || !inRoom(room, entity.x, entity.y)) continue;
    if (fixtureRole(draft.lookups, entity.def) === role) out.push(entity);
  }
  return out.sort((a, b) => a.y - b.y || a.x - b.x);
}

/** The room a piece stands in. */
export function roomOfCell(draft: Draft, zone: ZoneDraft, x: number, y: number) {
  const found = dungeonOf(draft, zone);
  return found ? roomAt(found.rooms, x, y) : undefined;
}

function handOut(draft: Draft, zone: ZoneDraft, player: Player, room: PlacedRoom): void {
  const gives = room.def.puzzle?.gives ?? [];
  const state = zone.dungeon;
  if (gives.length === 0 || !state || state.given.includes(room.def.id)) return;
  zone.setDungeon({ ...state, given: [...state.given, room.def.id] });
  const fresh = draft.player(player.profileId) ?? player;
  hand(draft, zone, fresh, gives);
}

/**
 * Plates under a foot (a player's or a companion's) are down; one a foot
 * left stays down for the puzzle's `holdSec`, one with a block on it for good.
 */
function pressPlates(draft: Draft, zone: ZoneDraft, room: PlacedRoom): void {
  const plates = piecesOf(draft, zone, room).filter((one) => one.role === "plate");
  if (plates.length === 0) return;
  const feet = new Set<string>();
  for (const one of draft.sortedPlayers(zone.id)) {
    if (one.body.fallMs <= 0) feet.add(`${Math.floor(one.body.x)},${Math.floor(one.body.y)}`);
  }
  for (const one of zone.combat.companions) feet.add(`${Math.floor(one.x)},${Math.floor(one.y)}`);
  const holdSec = room.def.puzzle?.holdSec;
  for (const { entity } of plates) {
    const fixture = entity.state.fixture;
    if (!fixture) continue;
    const stood = feet.has(`${entity.x},${entity.y}`);
    const until = stood && holdSec !== undefined ? draft.tick + ticks(holdSec) : fixture.until;
    const down = fixture.block !== undefined || stood || (until ?? -1) >= draft.tick;
    const look = down ? "pressed" : null;
    if (look !== fixture.look || until !== fixture.until) {
      const next = { ...fixture, look, ...(until !== undefined ? { until } : {}) };
      zone.putEntity({ ...entity, state: { ...entity.state, fixture: next } });
    }
  }
}

/** Whether a room's puzzle is done now: every piece done, or its cracked wall broken. */
function puzzleDone(draft: Draft, zone: ZoneDraft, room: PlacedRoom): boolean {
  const kind = room.def.puzzle?.kind;
  if (!kind || kind === "bridge") return false;
  if (kind === "cracked") {
    for (let y = room.y; y < room.y + room.h; y++) {
      for (let x = room.x; x < room.x + room.w; x++) {
        for (let z = GROUND_Z + 1; z <= GROUND_Z + 2; z++) {
          if (zone.blockDef(x, y, z)?.tags.includes("cracked")) return false;
        }
      }
    }
    return true;
  }
  // Braziers and moss are pieces only of their own puzzle: elsewhere they are light and decor.
  const pieces = piecesOf(draft, zone, room).filter(
    (one) =>
      (one.role !== "brazier" || kind === "braziers") &&
      (one.role !== "moss" || kind === "moss") &&
      (one.role !== "ice_pillar" || kind === "thaw") &&
      (one.role !== "cool_vent" || kind === "cool") &&
      (one.role !== "gust_door" || kind === "gust") &&
      (one.role !== "socket_power" || kind === "power") &&
      (one.role !== "logic_door" || kind === "logic") &&
      (one.role !== "brew" || kind === "brew") &&
      (one.role !== "cross_lock" || kind === "pollen") &&
      (one.role !== "honey_door" || kind === "honey") &&
      (one.role !== "cross" || kind === "cross") &&
      (one.role !== "root_bridge" || kind === "sap") &&
      (one.role !== "trace_plate" || kind === "trace") &&
      (one.role !== "gear" || kind === "clock") &&
      (one.role !== "star_socket" || kind === "stars"),
  );
  if (pieces.length === 0) return false;
  const vents = pieces.filter((one) => one.role === "vent");
  const plugged = vents.filter((one) => one.entity.state.fixture?.look === "plugged").length;
  if (vents.length > 0 && plugged < vents.length - 1) return false;
  return pieces
    .filter((one) => one.role !== "vent")
    .every((one) =>
      // A clock gear is done when it shows the hour painted for it (Starwatch, 5.8).
      one.role === "gear"
        ? gearShows(room, one.entity)
        : one.entity.state.fixture?.look === DONE_LOOK[one.role],
    );
}

/**
 * Solves a room's puzzle when it is done: for good (D-095). Its doors and
 * gates locked `puzzle` open, and chests that waited for it can be opened.
 */
export function checkPuzzle(draft: Draft, zone: ZoneDraft, room: PlacedRoom): void {
  const state = zone.dungeon;
  if (!state || state.solved.includes(room.def.id) || !puzzleDone(draft, zone, room)) return;
  zone.setDungeon({ ...state, solved: [...state.solved, room.def.id] });
  const pieces = [
    ...doorPiecesOf(zone, room),
    ...[...zone.tileEntities.values()].filter(
      (one) => one.state.door && one.state.fixture && inRoom(room, one.x, one.y),
    ),
  ];
  for (const entity of new Set(pieces)) {
    if (entity.state.fixture?.lock === "puzzle" && !entity.state.door?.open) {
      openDoor(zone, entity);
    }
  }
  draft.out.push({ type: "puzzleSolved", zoneId: zone.id, room: room.def.id });
  if (room.def.captive) freeCaptive(draft, zone, room.def.captive.villager);
}

/**
 * A trapped villager freed (D-152, test 236): the world's for good. They thank
 * whoever is in the zone, sail home on their own and come at the next 6:00
 * like any newcomer, through their arrival's `freed.<villager>` flag.
 */
function freeCaptive(draft: Draft, zone: ZoneDraft, villager: string): void {
  const flag = `freed.${villager}`;
  if (draft.flags[flag]) return;
  draft.flags = { ...draft.flags, [flag]: true };
  draft.almanacDirty = true;
  draft.count("freed", villager);
  const by = draft.sortedPlayers(zone.id).map((one) => one.profileId);
  draft.out.push({ type: "freed", zoneId: zone.id, villager, by });
}

/** A cell of plain ground on a dungeon floor, with room to stand. */
function standable(zone: ZoneDraft, x: number, y: number): boolean {
  if (!zone.blockDef(x, y, GROUND_Z)?.solid || zone.blockDef(x, y, GROUND_Z + 1)) return false;
  const entity = zone.entity(x, y, GROUND_Z + 1);
  return !entity || zone.entityDef(entity)?.blocksMovement !== true;
}

const chasmAt = (zone: ZoneDraft, x: number, y: number) =>
  zone.blockDef(x, y, GROUND_Z) === undefined;

const CARDINALS = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
] as const;

/**
 * A wind vent that is the only one left open in its room carries whoever
 * stands on it over the gap beside it, to the ground on the far side (5.12).
 */
function blowVents(draft: Draft, zone: ZoneDraft, rooms: readonly PlacedRoom[]): void {
  for (const player of draft.sortedPlayers(zone.id)) {
    const { body } = player;
    if (body.fallMs > 0 || player.combat.down) continue;
    const x = Math.floor(body.x);
    const y = Math.floor(body.y);
    const vent = zone.entity(x, y, GROUND_Z + 1);
    if (!vent?.state.fixture || vent.state.fixture.look === "plugged") continue;
    if (fixtureRole(draft.lookups, vent.def) !== "vent") continue;
    const room = roomAt(rooms, x, y);
    if (!room) continue;
    const open = piecesOf(draft, zone, room).filter(
      (one) => one.role === "vent" && one.entity.state.fixture?.look !== "plugged",
    );
    if (open.length !== 1) continue;
    const to = across(zone, x, y);
    if (!to) continue;
    draft.setPlayer({ ...player, body: bodyAt(to.x + 0.5, to.y + 0.5, FEET_H) });
    draft.out.push({
      type: "carried",
      zoneId: zone.id,
      profileId: player.profileId,
      x: to.x + 0.5,
      y: to.y + 0.5,
    });
  }
}

/** The ground on the far side of the gap nearest a cell, along a straight line. */
function across(zone: ZoneDraft, x: number, y: number): { x: number; y: number } | undefined {
  for (const [dx, dy] of CARDINALS) {
    let cx = x + dx;
    let cy = y + dy;
    // A step or two of ground before the gap.
    for (let step = 0; step < 2 && !chasmAt(zone, cx, cy); step++) {
      cx += dx;
      cy += dy;
    }
    if (!chasmAt(zone, cx, cy)) continue;
    for (let step = 0; step < 32 && chasmAt(zone, cx, cy); step++) {
      cx += dx;
      cy += dy;
    }
    if (standable(zone, cx, cy)) return { x: cx, y: cy };
  }
  return undefined;
}

/** Opens a door piece for good. */
function openDoor(zone: ZoneDraft, entity: TileEntity): void {
  zone.putEntity({ ...entity, state: { ...entity.state, door: { open: true } } });
}

/** The door pieces on a room's doors: on its own side or just across. */
function doorPiecesOf(zone: ZoneDraft, room: PlacedRoom): TileEntity[] {
  const out: TileEntity[] = [];
  for (const door of room.def.doors) {
    const [dx, dy] = doorCell(room.def, door.side, door.at);
    const x = room.x + dx;
    const y = room.y + dy;
    const steps = { n: [0, -1], s: [0, 1], w: [-1, 0], e: [1, 0] } as const;
    const [sx, sy] = steps[door.side];
    for (const [cx, cy] of [
      [x, y],
      [x + sx, y + sy],
    ] as const) {
      const entity = zone.entity(cx, cy, GROUND_Z + 1);
      if (entity?.state.door && entity.state.fixture) out.push(entity);
    }
  }
  return out;
}

/**
 * A room whose creatures were all soothed is clear for good: its doors that
 * wait for that open, and its creatures never come back (D-095).
 */
export function roomCleared(draft: Draft, zone: ZoneDraft, roomId: string): void {
  const found = dungeonOf(draft, zone);
  const room = found?.rooms.find((one) => one.def.id === roomId);
  if (!found || !room || found.state.cleared.includes(roomId)) return;
  // A trial: the next wave, until the last is soothed and the totem is done (D-115).
  const waves = room.def.waves;
  if (waves) {
    const totem = totemOf(draft, zone, room);
    const fixture = totem?.state.fixture;
    if (!totem || !fixture || fixture.look !== "lit") return;
    const wave = (fixture.wave ?? 0) + 1;
    if (wave < waves.length) {
      zone.putEntity({ ...totem, state: { ...totem.state, fixture: { ...fixture, wave } } });
      startWave(draft, zone, room, wave);
      return;
    }
    const rest = { ...fixture };
    delete rest.wave;
    zone.putEntity({ ...totem, state: { ...totem.state, fixture: { ...rest, look: "done" } } });
    checkPuzzle(draft, zone, room);
  }
  const now = zone.dungeon ?? found.state;
  zone.setDungeon({ ...now, cleared: [...now.cleared, roomId] });
  // A camp fills again each morning, so the island's count keeps that it was once cleared (5.6).
  if (room.def.camp) draft.count("camp", roomId);
  for (const entity of doorPiecesOf(zone, room)) {
    if (entity.state.fixture?.lock === "clear" && !entity.state.door?.open) openDoor(zone, entity);
  }
  draft.out.push({ type: "roomCleared", zoneId: zone.id, room: roomId });
}

/** Hands things to a player; what does not fit drops at their feet, for them alone. */
function hand(
  draft: Draft,
  zone: ZoneDraft,
  player: Player,
  items: readonly { item: string; count: number }[],
) {
  const added = addStacks(player.inventory, items, draft.lookups.item);
  draft.setPlayer({ ...player, inventory: added.slots });
  draft.out.push({ type: "inventory", profileId: player.profileId });
  const { x, y, h } = player.body;
  for (const stack of added.left) zone.spawnDrop(stack, x, y, h, undefined, player.profileId);
}

/**
 * `activate` on a dungeon piece: a locked door with a key the group holds, a chest,
 * a rest bench, a mural stone (6.9).
 */
export function useFixture(
  draft: Draft,
  player: Player,
  zone: ZoneDraft,
  cell: Cell,
): GameReject | undefined {
  const entity = zone.entity(cell.x, cell.y, cell.z);
  const found = dungeonOf(draft, zone);
  const fixture = entity?.state.fixture;
  const role = entity ? fixtureRole(draft.lookups, entity.def) : undefined;
  if (!entity || !found || !fixture || !role) return "wrong_target";
  const room = roomAt(found.rooms, cell.x, cell.y);
  if (!room) return "wrong_target";
  const { state } = found;

  if (DOOR_ROLES.includes(role)) {
    if (entity.state.door?.open) return "not_allowed";
    if (fixture.lock === "key") {
      const held = state.keys[room.floor] ?? 0;
      if (held <= 0) return "shut";
      zone.setDungeon({ ...state, keys: { ...state.keys, [room.floor]: held - 1 } });
    } else if (fixture.lock !== "keeper" || !state.keeperKey) {
      return "shut";
    }
    openDoor(zone, entity);
    draft.out.push({ type: "unlocked", zoneId: zone.id, ...cell, by: player.profileId });
    return undefined;
  }

  switch (role) {
    case "chest": {
      // Each character opens a chest once, for a roll of their own (call 43, D-203).
      const opened = fixture.opened ?? (fixture.look === "open" ? null : []);
      if (opened === null || opened.includes(player.profileId)) return "not_allowed";
      const chest = chestOf(room, cell);
      if (!chest) return "wrong_target";
      if (chest.afterPuzzle && !state.solved.includes(room.def.id)) return "shut";
      const first = opened.length === 0;
      const items = [...(chest.items ?? [])];
      if (chest.loot) {
        const source = `${room.def.id}:chest:${cell.x},${cell.y},${cell.z}:${player.profileId}`;
        const rolled = zone.roll(chest.loot, source, createRng(hashText(`${zone.id}:${source}`)));
        // Found gear rolls its rarity from the chest's own seed per character (5.11, D-239).
        items.push(...foundGear(draft, player, rolled, `${zone.id}:${source}`));
      }
      // Keys belong to the group, so only the first to open the chest finds them.
      let next = state;
      if (first && chest.key === "small") {
        next = { ...next, keys: { ...next.keys, [room.floor]: (next.keys[room.floor] ?? 0) + 1 } };
      }
      if (first && chest.key === "keeper") next = { ...next, keeperKey: true };
      if (next !== state) zone.setDungeon(next);
      zone.putEntity({
        ...entity,
        state: {
          ...entity.state,
          fixture: { ...fixture, look: "open", opened: [...opened, player.profileId] },
        },
      });
      if (items.length > 0) hand(draft, zone, player, items);
      draft.out.push({
        type: "chestOpened",
        zoneId: zone.id,
        ...cell,
        by: player.profileId,
        items,
        key: first ? (chest.key ?? null) : null,
      });
      if (first) draft.count("looted", draft.lookups.dungeon(state.id)?.id ?? state.id);
      // The dungeon's map, once found, is the group's: everyone sees its layout (issue #180).
      if (items.some(({ item }) => draft.lookups.item(item)?.tags?.includes("map"))) {
        draft.count("mapFound", state.id);
      }
      return undefined;
    }
    case "rest": {
      const { x, y, h } = player.body;
      zone.setDungeon({ ...state, rests: { ...state.rests, [player.profileId]: { x, y, h } } });
      draft.out.push({ type: "rested", zoneId: zone.id, profileId: player.profileId, ...cell });
      return undefined;
    }
    case "plate": {
      // A block laid on a plate holds it down for good (rule 7).
      if (fixture.block !== undefined) return "not_allowed";
      const held = player.inventory[player.selected];
      const places = held ? draft.lookups.item(held.item)?.places : undefined;
      const block = places ? draft.lookups.blockDef(places) : undefined;
      if (!held || !block?.solid || block.shape !== "cube") return "wrong_target";
      const taken = takeFromSlot(player.inventory, player.selected, 1);
      if (!taken) return "missing_items";
      draft.setPlayer({ ...player, inventory: taken.slots });
      draft.out.push({ type: "inventory", profileId: player.profileId });
      zone.putEntity({
        ...entity,
        state: { ...entity.state, fixture: { ...fixture, block: held.item, look: "pressed" } },
      });
      checkPuzzle(draft, zone, room);
      return undefined;
    }
    case "socket": {
      // A vine root takes the seed its room gave, and the vine climbs over the gap.
      const seed = room.def.puzzle?.kind === "vine" ? room.def.puzzle.gives?.[0]?.item : undefined;
      if (!seed || fixture.look === "grown") return "not_allowed";
      const held = player.inventory[player.selected];
      if (held?.item !== seed) return "wrong_target";
      const taken = takeFromSlot(player.inventory, player.selected, 1);
      if (!taken) return "missing_items";
      draft.setPlayer({ ...player, inventory: taken.slots });
      draft.out.push({ type: "inventory", profileId: player.profileId });
      zone.putEntity({
        ...entity,
        state: { ...entity.state, fixture: { ...fixture, look: "grown" } },
      });
      const ground = cell.z - 1;
      const sides: [number, number][] = [
        [cell.x + 0.5 - player.body.x, cell.y + 0.5 - player.body.y],
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ];
      // The way from the player through the root, or else the first side with a gap.
      const way = sides.find(([dx, dy]) => {
        const [sx, sy] = Math.abs(dx) >= Math.abs(dy) ? [Math.sign(dx), 0] : [0, Math.sign(dy)];
        return zone.blockDef(cell.x + sx, cell.y + sy, ground) === undefined;
      });
      if (way) growPad(draft, zone, cell.x, cell.y, ground, way[0], way[1], VINE_PAD);
      checkPuzzle(draft, zone, room);
      return undefined;
    }
    case "totem": {
      // The trial starts: three waves, one after another (D-115).
      if (fixture.look !== null || !room.def.waves) return "not_allowed";
      zone.putEntity({
        ...entity,
        state: { ...entity.state, fixture: { ...fixture, look: "lit", wave: 0 } },
      });
      startWave(draft, zone, room, 0);
      return undefined;
    }
    case "statue": {
      // A turn clockwise: the beam follows at once.
      zone.putEntity({
        ...entity,
        state: { ...entity.state, fixture: { ...fixture, look: turnedLook(fixture.look) } },
      });
      shine(draft, zone, room);
      checkPuzzle(draft, zone, room);
      return undefined;
    }
    case "vane": {
      // The wind turns a quarter clockwise, and every vane of the room with it (D-195).
      const look = turnedLook(fixture.look);
      for (const vane of piecesOfRole(draft, zone, room, "vane")) {
        const own = vane.state.fixture;
        if (own) zone.putEntity({ ...vane, state: { ...vane.state, fixture: { ...own, look } } });
      }
      blowGusts(draft, zone, room);
      checkPuzzle(draft, zone, room);
      return undefined;
    }
    case "waystone":
      return wakeWaystone(draft, zone, player, entity);
    case "bounce":
      return bounce(draft, player, zone, cell);
    case "cool_vent":
      return coolVent(draft, zone, player, room, entity);
    case "aspect_lock":
      return openAspectLock(draft, zone, player, room, entity);
    case "jar_source":
      return drawFromWell(draft, zone, player, room, entity);
    case "pollen_source": {
      const species = columnAt(room, cell)?.species;
      return species ? loadBellows(draft, player, species) : "not_allowed";
    }
    case "smoker":
      return loadBellows(draft, player, "smoke");
    case "honey_door":
      return softenHoneyDoor(draft, zone, player, room, entity);
    case "honey_tap":
      return drawHoney(draft, zone, player, entity);
    case "cross":
      return sowCross(draft, zone, player, room, entity);
    case "wind_golem":
      return windGolem(draft, zone, room, entity);
    case "sap_valve":
      return turnValve(draft, zone, room, entity);
    case "sap_spring":
      return drawSap(draft, player);
    case "gear": {
      // A quarter clockwise; the clock is looked at at once (5.8).
      zone.putEntity({
        ...entity,
        state: { ...entity.state, fixture: { ...fixture, look: turnedLook(fixture.look) } },
      });
      checkPuzzle(draft, zone, room);
      return undefined;
    }
    case "reagent": {
      // A reagent shelf gives one of its reagent each time, endlessly (5.10).
      const gives = columnAt(room, cell)?.gives;
      if (!gives) return "not_allowed";
      hand(draft, zone, player, [{ item: gives, count: 1 }]);
      return undefined;
    }
    case "mural": {
      const fragment = room.def.mural;
      if (fragment === undefined || fixture.look === "found") return "not_allowed";
      zone.putEntity({
        ...entity,
        state: { ...entity.state, fixture: { ...fixture, look: "found" } },
      });
      zone.setDungeon({ ...state, murals: [...state.murals, fragment].sort((a, b) => a - b) });
      draft.out.push({ type: "mural", zoneId: zone.id, dungeon: state.id, fragment });
      return undefined;
    }
    default:
      return "not_allowed";
  }
}

function chestOf(room: PlacedRoom, cell: Cell): NonNullable<RoomDef["chests"]>[number] | undefined {
  return (room.def.chests ?? []).find(
    (one) => one.at[0] === cell.x - room.x && one.at[1] === cell.y - room.y,
  );
}

/**
 * Before a link is taken: a shortcut opens only from its far side, the end
 * that leaves, once its room is clear and its puzzle solved (the Root Chute
 * waits for its bell), and then stays open for everyone (call 46).
 */
export function throughShortcut(
  draft: Draft,
  zone: ZoneDraft,
  entity: TileEntity,
): GameReject | undefined {
  const fixture = entity.state.fixture;
  const found = dungeonOf(draft, zone);
  // A lift in a power room runs once the room has power (Nell's lift, 6.11).
  const own = found ? roomAt(found.rooms, entity.x, entity.y) : undefined;
  if (own?.def.puzzle?.kind === "power" && !found?.state.solved.includes(own.def.id)) {
    return "shut";
  }
  if (!fixture?.shortcut || !fixture.pair) return undefined;
  if (!found) return undefined;
  if (found.state.shortcuts.includes(fixture.pair)) return undefined;
  if (fixture.shortcut === "in") return "shut";
  const room = roomAt(found.rooms, entity.x, entity.y);
  if (room) {
    const { cleared, solved } = found.state;
    if ((room.def.spawns ?? []).length > 0 && !cleared.includes(room.def.id)) return "shut";
    if (room.def.puzzle && !solved.includes(room.def.id)) return "shut";
    // The way up beside the Keeper's door waits for the Keeper (5.12).
    const keeperDoor = room.def.doors.some((door) => door.lock === "keeper");
    if (keeperDoor && !found.state.soothed.includes(found.def.keeper)) return "shut";
  }
  zone.setDungeon({ ...found.state, shortcuts: [...found.state.shortcuts, fixture.pair] });
  // Both ends show it open.
  for (const one of zone.tileEntities.values()) {
    if (one.state.fixture?.pair === fixture.pair) {
      zone.putEntity({
        ...one,
        state: { ...one.state, fixture: { ...one.state.fixture, look: "open" } },
      });
    }
  }
  draft.out.push({ type: "shortcutOpened", zoneId: zone.id, pair: fixture.pair });
  return undefined;
}

// Docking (6.9, D-070)

/** The tile entity a docked island's gangplank is at home. */
const GANGPLANK = "te.gangplank";

/**
 * At 6:00: a dungeon island whose `docksAfter` quests are done drifts in.
 * Its zone is built from its map, frozen until someone walks in, and at
 * home a pier runs from its dock cell toward the island until it meets
 * ground, with the gangplank at its end. Only empty cells take the pier, so
 * nothing anyone built is touched (rule 5).
 */
export function dockIslands(draft: Draft): void {
  const home = draft.zone(HOME_ZONE);
  if (!home) return;
  for (const dungeon of draft.content.dungeons ?? []) {
    const template = draft.lookups.zoneTemplate(dungeon.template);
    // A biome island's map has no dock: a sky-boat goes there (v0.5, 5.6).
    if (!dungeon.dock || !template || draft.zone(template.id)) continue;
    if (!dungeon.docksAfter.every((quest) => draft.quests[quest])) continue;
    if (!draft.lookups.tileEntityDef(GANGPLANK)) continue;
    // The gangplank leads to the island's dock, and the island's back to the pier beside it.
    const landing = layPier(home, dungeon.dock.at, dungeon.dock.pier);
    const zone: ZoneState = {
      ...buildDungeonZone(dungeon, template, draft.lookups, landing, draft.tick),
      events: ruleEvents(draft.tick, draft.balance.rules),
    };
    draft.addZone(template.id, zone);
    putGangplank(draft, home, dungeon.dock.at, { zoneId: template.id, ...template.spawn });
    draft.out.push({ type: "docked", dungeon: dungeon.id, zoneId: template.id });
  }
}

/**
 * Lays a pier at home from a dock cell toward home's spawn until it meets
 * ground, on empty cells only (rule 5), and says where someone coming back
 * over the gangplank stands.
 */
export function layPier(home: ZoneDraft, at: readonly [number, number], pier: string): LinkEnd {
  const [x, y] = at;
  const toX = home.spawn.x - (x + 0.5);
  const toY = home.spawn.y - (y + 0.5);
  const [sx, sy] = Math.abs(toX) >= Math.abs(toY) ? [Math.sign(toX), 0] : [0, Math.sign(toY)];
  for (let step = 0; step < 64; step++) {
    const cx = x + sx * step;
    const cy = y + sy * step;
    if (home.blockDef(cx, cy, GROUND_Z)?.solid) break;
    if (!home.isEmpty(cx, cy, GROUND_Z) || !home.isEmpty(cx, cy, GROUND_Z + 1)) break;
    home.setBlock(cx, cy, GROUND_Z, pier);
  }
  return { zoneId: HOME_ZONE, x: x + sx + 0.5, y: y + sy + 0.5, h: FEET_H };
}

/** Sets a gangplank on a zone's ground at a cell, leading to `to`. */
export function putGangplank(
  draft: Draft,
  zone: ZoneDraft,
  at: readonly [number, number],
  to: LinkEnd,
): void {
  const plank = draft.lookups.tileEntityDef(GANGPLANK);
  if (!plank) return;
  const entity = createTileEntity(plank, at[0], at[1], GROUND_Z + 1);
  zone.putEntity({
    ...entity,
    state: { ...entity.state, link: { to }, fixture: { look: null } },
  });
}

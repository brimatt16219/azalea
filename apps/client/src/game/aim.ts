import { PLACEABLE_SHAPES, recipes, type RecipeDef, type StringKey } from "@azalea/content";
import type { InteractVerb, ItemStack, PublicTileEntity, RejectReason } from "@azalea/protocol";
import {
  ZONE_LAYERS,
  blockAt,
  bodyOverlapsCell,
  cellKey,
  inBounds,
  inReach,
  type GameLookups,
  type Grid,
  type MoveConfig,
  type ZoneBounds,
} from "@azalea/sim";
import { TILE, faceAt } from "./strips";

/**
 * Whether a station has a list to craft from. A station whose recipes are all
 * worked by hand (a sieve) has none, so there is no screen to open at it.
 */
export function hasCraftList(station: string): boolean {
  const all: readonly RecipeDef[] = recipes;
  return all.some((recipe) => recipe.station === station && !recipe.loot);
}

export interface Cell {
  x: number;
  y: number;
  z: number;
}

/**
 * What the aim rests on (11.3): a face of a block, or open sky. Sky has no
 * depth, so it is kept as a column and a row of the picture, and becomes a
 * cell once a layer is chosen.
 */
export type Pick = ({ kind: "top" | "front" } & Cell) | { kind: "sky"; x: number; row: number };

/** The parts of the world the aim rules read. A `WorldMirror` fits. */
export interface AimWorld {
  readonly grid: Grid;
  readonly tileEntities: ReadonlyMap<string, PublicTileEntity>;
  readonly bounds: ZoneBounds | null;
}

export interface Actor {
  body: { x: number; y: number; h: number };
  /** The stack in the selected slot. */
  held: ItemStack | null;
  busy: boolean;
  /** Every body in the zone, ours included: nobody may be built into. */
  bodies: readonly { x: number; y: number; h: number }[];
}

export interface Prompt {
  key: StringKey;
  vars?: Record<string, string | number>;
}

export type UseAction =
  | { kind: "place"; cell: Cell }
  | { kind: "interact"; verb: InteractVerb; cell: Cell }
  /** Opens the workbench screen. The host is only asked when something is crafted. */
  | { kind: "station"; cell: Cell };

export interface Target {
  /** What the primary action would break, if anything is there. */
  break: {
    cell: Cell;
    /** The id of the block or tile entity. */
    what: string;
    /** Where to draw the cracks, in world pixels. */
    px: number;
    py: number;
    reject: RejectReason | null;
    /** How long it takes with what is in hand, alone. */
    seconds: number;
  } | null;
  /** What the secondary action would do, if anything. */
  use: {
    action: UseAction;
    /** Where to draw the ghost, in world pixels. */
    px: number;
    py: number;
    reject: RejectReason | null;
    prompt: Prompt;
  } | null;
}

const SIDES = [
  [1, 0, 0],
  [-1, 0, 0],
  [0, 1, 0],
  [0, -1, 0],
  [0, 0, 1],
  [0, 0, -1],
] as const;

/** The layer of the ground a body stands on. */
export function footLayer(h: number): number {
  return Math.floor(h / 2) - 1;
}

/** What is under a point of the flat picture, in world pixels. */
export function pickAt(world: AimWorld, lookups: GameLookups, px: number, py: number): Pick {
  const face = faceAt(world.grid, lookups.blockTable, px, py);
  if (face) return { kind: face.kind, x: face.x, y: face.y, z: face.z };
  return { kind: "sky", x: Math.floor(px / TILE), row: Math.floor(py / TILE) };
}

/**
 * The aim when nothing points: the cell in front of the body. A wall in
 * front, else the ground in front, else the open sky past the edge (so a
 * bridge can be built by walking and pressing).
 */
export function pickInFront(
  world: AimWorld,
  body: { x: number; y: number; h: number },
  facing: "down" | "up" | "left" | "right",
): Pick {
  const x = Math.floor(body.x) + (facing === "left" ? -1 : facing === "right" ? 1 : 0);
  const y = Math.floor(body.y) + (facing === "up" ? -1 : facing === "down" ? 1 : 0);
  const ground = footLayer(body.h);
  if (blockAt(world.grid, x, y, ground + 1) !== 0) return { kind: "front", x, y, z: ground + 1 };
  if (blockAt(world.grid, x, y, ground) !== 0) return { kind: "top", x, y, z: ground };
  return { kind: "sky", x, row: y - ground - 1 };
}

function isEmpty(world: AimWorld, { x, y, z }: Cell): boolean {
  return blockAt(world.grid, x, y, z) === 0 && !world.tileEntities.has(cellKey(x, y, z));
}

function touchesBlock(world: AimWorld, { x, y, z }: Cell): boolean {
  return SIDES.some(([dx, dy, dz]) => blockAt(world.grid, x + dx, y + dy, z + dz) !== 0);
}

/**
 * Whether the host would accept placing what `places` names in a cell (6.5).
 * The same checks in the same order, read from the mirror. The host still
 * has the last word.
 */
export function checkPlace(
  world: AimWorld,
  lookups: GameLookups,
  config: MoveConfig,
  actor: Actor,
  places: string,
  cell: Cell,
): RejectReason | null {
  if (!world.bounds || !inBounds(world.bounds, cell.x, cell.y, cell.z)) return "out_of_bounds";
  if (!inReach(actor.body, cell.x, cell.y, cell.z, config)) return "too_far";
  if (!isEmpty(world, cell)) return "blocked";
  const someoneIn = () =>
    actor.bodies.some((body) => bodyOverlapsCell(body, cell.x, cell.y, cell.z, config));

  const block = lookups.blockDef(places);
  if (block) {
    if (!PLACEABLE_SHAPES.includes(block.shape)) return "not_allowed";
    if (!touchesBlock(world, cell)) return "no_support";
    return block.solid && someoneIn() ? "blocked" : null;
  }
  const def = lookups.tileEntityDef(places);
  if (!def) return "not_allowed";
  const below = lookups.blockTable.defOf(blockAt(world.grid, cell.x, cell.y, cell.z - 1));
  if (!below?.solid || below.shape !== "cube" || !below.walkableTop) return "no_support";
  if (def.placeOn && !def.placeOn.some((tag) => below.tags.includes(tag))) return "wrong_target";
  return def.blocksMovement && someoneIn() ? "blocked" : null;
}

/** Where a thing in a cell is drawn: a block by its top face, a tile entity standing on the floor. */
function drawnAt(cell: Cell, standing: boolean): { px: number; py: number } {
  return { px: cell.x * TILE, py: (cell.y - cell.z - (standing ? 0 : 1)) * TILE };
}

function breakTarget(
  world: AimWorld,
  lookups: GameLookups,
  config: MoveConfig,
  balance: { handPower: number; wrongToolFactor: number },
  actor: Actor,
  pick: Pick,
): Target["break"] {
  if (pick.kind === "sky") return null;
  const block: Cell = { x: pick.x, y: pick.y, z: pick.z };
  const above: Cell = { ...block, z: block.z + 1 };
  const entity =
    pick.kind === "top" ? world.tileEntities.get(cellKey(above.x, above.y, above.z)) : undefined;

  let cell = block;
  let reject: RejectReason | null = null;
  let hardness: number;
  let wants: string;
  let what: string;
  if (entity) {
    cell = above;
    what = entity.def;
    const breakable = lookups.tileEntityDef(entity.def)?.breakable;
    if (!breakable) reject = "not_allowed";
    // What a chest holds is not ours to know. A barrel says when its dirt is waiting.
    else if (breakable.requiresEmpty && entity.state.accumulator?.hasOutput) reject = "not_empty";
    hardness = breakable?.hardness ?? 1;
    wants = breakable?.tool ?? "any";
  } else {
    const def = lookups.blockTable.defOf(blockAt(world.grid, block.x, block.y, block.z));
    if (!def) return null;
    const onTop = world.tileEntities.get(cellKey(above.x, above.y, above.z));
    if (def.unbreakable) reject = "not_allowed";
    else if (onTop && lookups.tileEntityDef(onTop.def)?.blocksMovement)
      reject = "supports_something";
    hardness = def.hardness;
    wants = def.tool;
    what = def.id;
  }
  if (!inReach(actor.body, cell.x, cell.y, cell.z, config)) reject = "too_far";

  const tool = actor.held ? lookups.item(actor.held.item)?.tool : undefined;
  const worn =
    actor.held?.inst && "durability" in actor.held.inst && actor.held.inst.durability < 1;
  const inHand = tool && !worn ? tool : undefined;
  const power = inHand?.power ?? balance.handPower;
  const factor = wants !== "any" && inHand?.kind !== wants ? balance.wrongToolFactor : 1;
  const at = entity
    ? drawnAt(cell, true)
    : { px: block.x * TILE, py: (block.y - block.z - (pick.kind === "top" ? 1 : 0)) * TILE };
  return { cell, what, ...at, reject, seconds: (hardness * factor) / power };
}

function useTarget(
  world: AimWorld,
  lookups: GameLookups,
  config: MoveConfig,
  actor: Actor,
  pick: Pick,
  layerShift: number,
): Target["use"] {
  const held = actor.held;
  const item = held ? lookups.item(held.item) : undefined;
  const reach = (cell: Cell): RejectReason | null =>
    inReach(actor.body, cell.x, cell.y, cell.z, config) ? null : "too_far";

  // First, the thing standing on the face we point at.
  if (pick.kind === "top") {
    const cell: Cell = { x: pick.x, y: pick.y, z: pick.z + 1 };
    const entity = world.tileEntities.get(cellKey(cell.x, cell.y, cell.z));
    const def = entity ? lookups.tileEntityDef(entity.def) : undefined;
    if (entity && def) {
      const at = drawnAt(cell, true);
      const interact = (
        verb: InteractVerb,
        prompt: Prompt,
        reject: RejectReason | null = null,
      ) => ({
        action: { kind: "interact" as const, verb, cell },
        ...at,
        reject: reject ?? reach(cell),
        prompt,
      });
      for (const component of def.components) {
        if (component.kind === "container") return interact("open", { key: "ui.prompt.open" });
        // A machine has its own screen, which arrives with its rules.
        if (component.kind === "processor" && !component.auto && hasCraftList(component.station)) {
          return {
            action: { kind: "station", cell },
            ...at,
            reject: reach(cell),
            prompt: { key: "ui.prompt.craft" },
          };
        }
        if (component.kind === "accumulator") {
          const state = entity.state.accumulator;
          if (state?.hasOutput) return interact("collect", { key: "ui.prompt.collect" });
          const value = held ? component.values[held.item] : undefined;
          if (value && state) {
            const full = state.working || state.units + value > component.threshold;
            return interact(
              "deposit",
              {
                key: "ui.prompt.deposit",
                vars: { units: state.units, threshold: component.threshold },
              },
              full ? "not_empty" : null,
            );
          }
        }
        if (component.kind === "growable") {
          const species = lookups.species(component.species);
          const stage = entity.state.growable?.stage ?? 1;
          if (species?.kind === "crop" && stage >= species.stages) {
            return interact("harvest", { key: "ui.prompt.harvest" });
          }
        }
      }
    }
  }

  // Then what the thing in hand does to the block we point at.
  if (item?.use && pick.kind !== "sky") {
    const cell: Cell = { x: pick.x, y: pick.y, z: pick.z };
    const def = lookups.blockTable.defOf(blockAt(world.grid, cell.x, cell.y, cell.z));
    const at = { px: cell.x * TILE, py: (cell.y - cell.z - 1) * TILE };
    if (item.use.kind === "till" && pick.kind === "top" && def?.becomes?.hoe) {
      const above = world.tileEntities.get(cellKey(cell.x, cell.y, cell.z + 1));
      const blocked =
        above !== undefined && lookups.tileEntityDef(above.def)?.blocksMovement === true;
      return {
        action: { kind: "interact", verb: "till", cell },
        ...at,
        reject: blocked ? "blocked" : reach(cell),
        prompt: { key: "ui.prompt.till" },
      };
    }
    if (item.use.kind === "water" && def?.becomes?.water) {
      return {
        action: { kind: "interact", verb: "water", cell },
        ...at,
        reject: reach(cell),
        prompt: { key: "ui.prompt.water" },
      };
    }
  }
  if (item?.use?.kind === "fill" && pick.kind === "sky") {
    // Water is scooped out of the open sky: the whole column must be empty.
    const z = Math.max(0, footLayer(actor.body.h));
    const cell: Cell = { x: pick.x, y: pick.row + z + 1, z };
    let open = true;
    for (let layer = 0; layer < ZONE_LAYERS; layer++) {
      if (blockAt(world.grid, cell.x, cell.y, layer) !== 0) open = false;
    }
    if (open) {
      return {
        action: { kind: "interact", verb: "fill", cell },
        ...drawnAt(cell, false),
        reject: actor.busy ? "busy" : reach(cell),
        prompt: { key: "ui.prompt.fill" },
      };
    }
  }

  // Last, placing what is in hand.
  const places = item?.places;
  if (!places) return null;
  const standing = lookups.blockDef(places) === undefined;
  const check = (cell: Cell) => checkPlace(world, lookups, config, actor, places, cell);
  let cell: Cell;
  if (pick.kind === "sky") {
    // Bridge mode: the cell at foot level under the pointer, or the nearest one that would hold.
    const z = footLayer(actor.body.h) + layerShift;
    cell = { x: pick.x, y: pick.row + z + 1, z };
    if (check(cell) !== null) {
      let best: { cell: Cell; far: number } | null = null;
      for (let dy = -2; dy <= 2; dy++) {
        for (let dx = -2; dx <= 2; dx++) {
          const near: Cell = { x: cell.x + dx, y: cell.y + dy, z };
          const far = Math.hypot(dx, dy);
          if ((!best || far < best.far) && check(near) === null) best = { cell: near, far };
        }
      }
      if (best) cell = best.cell;
    }
  } else if (pick.kind === "top") {
    cell = { x: pick.x, y: pick.y, z: pick.z + 1 + layerShift };
  } else {
    cell = { x: pick.x, y: pick.y + 1, z: pick.z + layerShift };
  }
  return {
    action: { kind: "place", cell },
    ...drawnAt(cell, standing),
    reject: check(cell),
    prompt: { key: "ui.prompt.place" },
  };
}

/** Everything the two action buttons would do right now (11.3). */
export function resolveTarget(
  world: AimWorld,
  lookups: GameLookups,
  config: MoveConfig,
  tools: { handPower: number; wrongToolFactor: number },
  actor: Actor,
  pick: Pick,
  layerShift: number,
): Target {
  return {
    break: breakTarget(world, lookups, config, tools, actor, pick),
    use: useTarget(world, lookups, config, actor, pick, layerShift),
  };
}

import type { TileEntityDef } from "@azalea/content";
import { cellKey } from "./grid";

/** One stack of items. Stacks with `inst` never merge (docs/03-data-model.md). */
export interface ItemStack {
  readonly item: string;
  readonly count: number;
  readonly inst?: { readonly durability: number } | { readonly charges: number };
}

/** One entry per component that keeps state (docs/20-milestone-v0.1-spec.md, 3.3). */
export interface TileEntityState {
  readonly container?: { readonly slots: readonly (ItemStack | null)[] };
  readonly accumulator?: {
    readonly units: number;
    readonly readyAtTick: number | null;
    readonly output: ItemStack | null;
  };
  readonly growable?: { readonly stage: number; readonly thirsty: boolean };
}

/** A thing standing in one air cell. Its cell is its identity. */
export interface TileEntity {
  readonly def: string;
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly state: TileEntityState;
}

/** The tile entities of one zone, keyed by `cellKey`. Immutable like the grid. */
export type TileEntities = ReadonlyMap<string, TileEntity>;

/** A freshly placed tile entity: empty slots, nothing composted, first growth stage. */
export function createTileEntity(def: TileEntityDef, x: number, y: number, z: number): TileEntity {
  let state: TileEntityState = {};
  for (const component of def.components) {
    if (component.kind === "container") {
      state = { ...state, container: { slots: Array<null>(component.slots).fill(null) } };
    } else if (component.kind === "accumulator") {
      state = { ...state, accumulator: { units: 0, readyAtTick: null, output: null } };
    } else if (component.kind === "growable") {
      state = { ...state, growable: { stage: 1, thirsty: false } };
    }
  }
  return { def: def.id, x, y, z, state };
}

export function tileEntityAt(
  entities: TileEntities,
  x: number,
  y: number,
  z: number,
): TileEntity | undefined {
  return entities.get(cellKey(x, y, z));
}

export function withTileEntity(entities: TileEntities, entity: TileEntity): TileEntities {
  const next = new Map(entities);
  next.set(cellKey(entity.x, entity.y, entity.z), entity);
  return next;
}

export function withoutTileEntity(
  entities: TileEntities,
  x: number,
  y: number,
  z: number,
): TileEntities {
  const key = cellKey(x, y, z);
  if (!entities.has(key)) return entities;
  const next = new Map(entities);
  next.delete(key);
  return next;
}

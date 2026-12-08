import type { BlockDef, StructureDef, TileEntityDef, ZoneTemplateDef } from "@azalea/content";
import {
  EMPTY_GRID,
  ZONE_LAYERS,
  blockAt,
  cellKey,
  createBlockTable,
  setBlocks,
  type BlockChange,
  type BlockTable,
  type Grid,
} from "./grid";
import { createTileEntity, tileEntityAt, type TileEntities, type TileEntity } from "./tileEntities";

/** The content a zone needs to answer questions about itself. */
export interface ZoneContent {
  readonly blocks: readonly BlockDef[];
  readonly tileEntities: readonly TileEntityDef[];
  readonly structures: readonly StructureDef[];
}

/** Lookups built once from content and shared by everything that reads a zone. */
export interface ZoneLookups {
  readonly blockTable: BlockTable;
  tileEntityDef(id: string): TileEntityDef | undefined;
  structure(id: string): StructureDef | undefined;
}

export function createZoneLookups(content: ZoneContent): ZoneLookups {
  const tileEntityDefs = new Map(content.tileEntities.map((def) => [def.id, def]));
  const structures = new Map(content.structures.map((def) => [def.id, def]));
  return {
    blockTable: createBlockTable(content.blocks),
    tileEntityDef: (id) => tileEntityDefs.get(id),
    structure: (id) => structures.get(id),
  };
}

export interface ZoneBounds {
  readonly minX: number;
  readonly minY: number;
  readonly maxX: number;
  readonly maxY: number;
}

/** The blocks and tile entities of one zone, with its limits and spawn point. */
export interface Zone {
  readonly grid: Grid;
  readonly tileEntities: TileEntities;
  readonly bounds: ZoneBounds;
  readonly spawn: { readonly x: number; readonly y: number; readonly h: number };
}

/** True for cells that may ever hold something: inside the columns and the layers. */
export function inBounds(bounds: ZoneBounds, x: number, y: number, z: number): boolean {
  return (
    x >= bounds.minX &&
    x <= bounds.maxX &&
    y >= bounds.minY &&
    y <= bounds.maxY &&
    Number.isInteger(z) &&
    z >= 0 &&
    z < ZONE_LAYERS
  );
}

/**
 * Builds a zone from its template. Fixed, not random: the same template
 * always gives the same zone. Fills go in order, then structures, then tile
 * entities.
 */
export function generateZone(template: ZoneTemplateDef, lookups: ZoneLookups): Zone {
  const { blockTable } = lookups;
  const changes: BlockChange[] = [];
  const numberOf = (id: string): number => {
    const block = blockTable.numberOf(id);
    if (block === 0) throw new Error(`zone template ${template.id} uses unknown block ${id}`);
    return block;
  };

  for (const fill of template.fills) {
    const block = numberOf(fill.block);
    const [x0, y0, z0] = fill.from;
    const [x1, y1, z1] = fill.to;
    for (let z = z0; z <= z1; z++) {
      for (let y = y0; y <= y1; y++) {
        for (let x = x0; x <= x1; x++) changes.push({ x, y, z, block });
      }
    }
  }

  for (const placed of template.structures) {
    const structure = lookups.structure(placed.structure);
    if (!structure) {
      throw new Error(`zone template ${template.id} uses unknown ${placed.structure}`);
    }
    const [x, y, z] = placed.at;
    for (const cell of structure.cells) {
      changes.push({ x: x + cell.dx, y: y + cell.dy, z: z + cell.dz, block: numberOf(cell.block) });
    }
  }

  const tileEntities = new Map<string, TileEntity>();
  for (const placed of template.tileEntities) {
    const def = lookups.tileEntityDef(placed.def);
    if (!def) throw new Error(`zone template ${template.id} uses unknown ${placed.def}`);
    const [x, y, z] = placed.at;
    tileEntities.set(cellKey(x, y, z), createTileEntity(def, x, y, z));
  }

  return {
    grid: setBlocks(EMPTY_GRID, changes),
    tileEntities,
    bounds: template.bounds,
    spawn: template.spawn,
  };
}

/** What fills a cell, as far as bodies are concerned. Stairs stand like a slab (v0.2 spec, 6.2). */
export type Solidity = "empty" | "cube" | "slab";

/**
 * The questions movement, reach and placement ask about a zone. Built once
 * per step from a zone, so the rules never touch chunk arrays directly.
 */
export interface ZoneView {
  /** How a cell blocks a body. Non-solid blocks and cells outside the layers are empty. */
  solidity(x: number, y: number, z: number): Solidity;
  /** The half-layer height of a cell's walkable top, or null if it has none. */
  walkableTop(x: number, y: number, z: number): number | null;
  /** True when a tile entity that blocks movement (a chest, a closed door) is in the cell. */
  blockedByEntity(x: number, y: number, z: number): boolean;
  /** True when the cell holds a ladder: air that can be stood in and climbed. */
  ladder(x: number, y: number, z: number): boolean;
  /**
   * A moving belt in the cell (v0.5, 6.2): which way it carries, in tiles a
   * second at full share times its share. Undefined for no belt or a still one.
   */
  belt(x: number, y: number, z: number): { readonly dx: number; readonly dy: number } | undefined;
  /** True when the block in the cell is slippery ice (v0.5, D-187): a step on it starts a slide. */
  slippery?(x: number, y: number, z: number): boolean;
  readonly spawn: Zone["spawn"];
}

/** What a view needs to read. The host reads a zone, the client its mirror of one. */
export interface ZoneViewSource {
  defAt(x: number, y: number, z: number): BlockDef | undefined;
  /** The tile entity in a cell. Only whether its door is open matters here. */
  entityAt(
    x: number,
    y: number,
    z: number,
  ):
    | {
        readonly def: string;
        readonly state: {
          readonly door?: { readonly open: boolean } | undefined;
          /** A belt's way and its network's share (v0.5). */
          readonly facing?: string | undefined;
          readonly torque?: { readonly share: number } | undefined;
        };
      }
    | undefined;
  tileEntityDef(id: string): TileEntityDef | undefined;
  readonly spawn: Zone["spawn"];
}

/** The way a belt facing each side carries. */
function beltWay(facing: string | undefined): readonly [number, number] {
  switch (facing) {
    case "n":
      return [0, -1];
    case "e":
      return [1, 0];
    case "w":
      return [-1, 0];
    default:
      return [0, 1];
  }
}

const half = (def: BlockDef) => def.shape === "slab" || def.shape === "stairs";

/** The one place that says how blocks and tile entities stop, carry and lift a body. */
export function zoneViewOf(source: ZoneViewSource): ZoneView {
  return {
    solidity(x, y, z) {
      const def = source.defAt(x, y, z);
      // Still water stops a body like a wall: nobody swims yet.
      if (def?.shape === "liquid") return "cube";
      if (!def?.solid) return "empty";
      return half(def) ? "slab" : "cube";
    },
    walkableTop(x, y, z) {
      const def = source.defAt(x, y, z);
      if (!def?.solid || !def.walkableTop) return null;
      return half(def) ? 2 * z + 1 : 2 * z + 2;
    },
    blockedByEntity(x, y, z) {
      const entity = source.entityAt(x, y, z);
      if (!entity || entity.state.door?.open) return false;
      const def = source.tileEntityDef(entity.def);
      return def?.blocksMovement === true && def.walkThrough !== true;
    },
    ladder(x, y, z) {
      return source.defAt(x, y, z)?.shape === "ladder";
    },
    belt(x, y, z) {
      const entity = source.entityAt(x, y, z);
      const share = entity?.state.torque?.share ?? 0;
      if (!entity || share <= 0) return undefined;
      if (!source.tileEntityDef(entity.def)?.components.some((one) => one.kind === "belt")) {
        return undefined;
      }
      const way = beltWay(entity.state.facing);
      return { dx: way[0] * share, dy: way[1] * share };
    },
    slippery(x, y, z) {
      return source.defAt(x, y, z)?.slippery === true;
    },
    spawn: source.spawn,
  };
}

export function viewZone(zone: Zone, lookups: ZoneLookups): ZoneView {
  const { blockTable } = lookups;
  return zoneViewOf({
    defAt: (x, y, z) => blockTable.defOf(blockAt(zone.grid, x, y, z)),
    entityAt: (x, y, z) => tileEntityAt(zone.tileEntities, x, y, z),
    tileEntityDef: lookups.tileEntityDef,
    spawn: zone.spawn,
  });
}

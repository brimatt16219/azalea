import { balance, content } from "@azalea/content";
import { moveConfig } from "../movement";
import { EMPTY_GRID, cellKey, setBlocks } from "../world/grid";
import { createTileEntity, type TileEntity } from "../world/tileEntities";
import { createZoneLookups, viewZone, type Zone } from "../world/zone";

/** Test helpers: small hand-built zones made of real v0.1 content. */
export const lookups = createZoneLookups(content);
export const config = moveConfig(balance);

const BOUNDS = { minX: -22, minY: -22, maxX: 25, maxY: 25 };

export interface Box {
  block: string;
  from: readonly [number, number, number];
  to?: readonly [number, number, number];
}

export function makeZone(
  boxes: readonly Box[],
  entities: readonly { def: string; at: readonly [number, number, number] }[] = [],
): Zone {
  const changes = boxes.flatMap((box) => {
    const block = lookups.blockTable.numberOf(box.block);
    if (block === 0) throw new Error(`unknown block ${box.block}`);
    const [x0, y0, z0] = box.from;
    const [x1, y1, z1] = box.to ?? box.from;
    const cells = [];
    for (let z = z0; z <= z1; z++) {
      for (let y = y0; y <= y1; y++) {
        for (let x = x0; x <= x1; x++) cells.push({ x, y, z, block });
      }
    }
    return cells;
  });
  const tileEntities = new Map<string, TileEntity>();
  for (const { def, at } of entities) {
    const found = lookups.tileEntityDef(def);
    if (!found) throw new Error(`unknown tile entity ${def}`);
    tileEntities.set(cellKey(...at), createTileEntity(found, ...at));
  }
  return {
    grid: setBlocks(EMPTY_GRID, changes),
    tileEntities,
    bounds: BOUNDS,
    spawn: { x: 0.5, y: 0.5, h: 18 },
  };
}

export function makeView(...args: Parameters<typeof makeZone>) {
  return viewZone(makeZone(...args), lookups);
}

/** A grass strip at layer 8 (so feet stand at h = 18), 3 rows deep. */
export function strip(fromX: number, toX: number, z = 8): Box {
  return { block: "block.grass", from: [fromX, 0, z], to: [toX, 2, z] };
}

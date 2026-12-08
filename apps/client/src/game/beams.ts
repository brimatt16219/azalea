import {
  statueWay,
  teAt,
  traceBeam,
  layoutOf,
  type BeamCell,
  type PlacedRoom,
} from "@azalea/content";
import type { DungeonView, PublicTileEntity } from "@azalea/protocol";
import { lookups } from "../net/WorldMirror";

/**
 * The light of the Ancient Ruins' sun windows (D-184), traced from what the
 * mirror holds by the same rule the host lights its crystals by: a statue
 * sends the beam the way it faces, a crystal or anything solid stops it, and
 * it never leaves its room.
 */

/** One beam: its sun window, then every cell it passes, in world cells. */
export type BeamLine = readonly (readonly [number, number])[];

/** The ground layer of every dungeon floor (D-109), and the layer pieces stand on. */
const PIECE_Z = 9;

export function beamLines(
  view: DungeonView | null,
  entityAt: (x: number, y: number, z: number) => PublicTileEntity | undefined,
  solidAt: (x: number, y: number, z: number) => boolean,
): BeamLine[] {
  const def = view ? lookups.dungeon(view.dungeon) : undefined;
  if (!def) return [];
  const out: BeamLine[] = [];
  for (const placed of layoutOf(def, lookups.room)) {
    if (placed.def.puzzle?.kind !== "beam") continue;
    const cellAt = (x: number, y: number) => beamCell(placed, entityAt, solidAt, x, y);
    placed.def.rows.forEach((row, ry) =>
      [...row].forEach((_, rx) => {
        const te = teAt(placed.def, rx, ry);
        if (te === undefined || roleOf(te) !== "beam") return;
        const from: [number, number] = [placed.x + rx, placed.y + ry];
        out.push([from, ...traceBeam(from, cellAt).path]);
      }),
    );
  }
  return out;
}

function roleOf(te: string): string | undefined {
  const piece = lookups.tileEntityDef(te)?.components.find((one) => one.kind === "fixture");
  return piece?.kind === "fixture" ? piece.role : undefined;
}

function beamCell(
  room: PlacedRoom,
  entityAt: (x: number, y: number, z: number) => PublicTileEntity | undefined,
  solidAt: (x: number, y: number, z: number) => boolean,
  x: number,
  y: number,
): BeamCell {
  if (x < room.x || y < room.y || x >= room.x + room.w || y >= room.y + room.h) {
    return { kind: "stop" };
  }
  const entity = entityAt(x, y, PIECE_Z);
  const role = entity ? roleOf(entity.def) : undefined;
  if (role === "statue") return { kind: "statue", faces: statueWay(entity?.state.fixture?.look) };
  if (role === "crystal") return { kind: "crystal" };
  if (entity && lookups.tileEntityDef(entity.def)?.blocksMovement && !entity.state.door?.open) {
    return { kind: "stop" };
  }
  return solidAt(x, y, PIECE_Z) ? { kind: "stop" } : { kind: "open" };
}

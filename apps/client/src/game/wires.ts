import type { TileEntityDef } from "@azalea/content";
import type { PublicTileEntity } from "@azalea/protocol";
import { nectarNodeOf } from "./nectar";

/**
 * Spark on screen (docs/27-milestone-v0.6-spec.md, 5.2 and 11.1, D-212):
 * the wires between connectors, the spool's reach, and the overlay that
 * shows every Torque and Spark piece's share. Drawing only: the host keeps
 * the networks.
 */

export interface Cell {
  readonly x: number;
  readonly y: number;
  readonly z: number;
}

/** One wire, drawn once: from the connector that sorts first to the other, and its tier. */
export interface Wire {
  readonly a: Cell;
  readonly b: Cell;
  readonly tier: number;
}

type DefOf = (id: string) => Pick<TileEntityDef, "components" | "tags"> | undefined;

const key = (cell: Cell) => `${cell.x},${cell.y},${cell.z}`;
const before = (a: Cell, b: Cell) =>
  a.z !== b.z ? a.z < b.z : a.y !== b.y ? a.y < b.y : a.x < b.x;

/** The Spark node of a piece, if it has one (a dynamo also has a Torque one). */
export function sparkNodeOf(def: ReturnType<DefOf>) {
  for (const one of def?.components ?? []) {
    if (one.kind === "networkNode" && one.network === "network.spark") return one;
  }
  return undefined;
}

/** The network a piece is on, Spark first (a dynamo is shown by what it gives), then Nectar (v0.7). */
export function networkOf(def: ReturnType<DefOf>): "torque" | "spark" | "nectar" | undefined {
  if (sparkNodeOf(def)) return "spark";
  if (nectarNodeOf(def)) return "nectar";
  const torque = def?.components.some(
    (one) => one.kind === "networkNode" && one.network === "network.torque",
  );
  return torque ? "torque" : undefined;
}

/** Every wire among some tile entities, each once. */
export function wiresOf(entities: Iterable<PublicTileEntity>, defOf: DefOf): Wire[] {
  const out: Wire[] = [];
  const seen = new Set<string>();
  for (const entity of entities) {
    const wires = entity.state.wires;
    if (!wires?.length) continue;
    const tier = sparkNodeOf(defOf(entity.def))?.tier ?? 1;
    for (const end of wires) {
      const [a, b] = before(entity, end) ? [entity, end] : [end, entity];
      const id = `${key(a)}|${key(b)}`;
      if (seen.has(id)) continue;
      seen.add(id);
      out.push({ a: { x: a.x, y: a.y, z: a.z }, b: { x: b.x, y: b.y, z: b.z }, tier });
    }
  }
  return out;
}

/**
 * Points along a wire from one screen point to another, sagging a pixel for
 * every 4 tiles of its length at its middle (5.2).
 */
export function sagPoints(
  from: { x: number; y: number },
  to: { x: number; y: number },
  tiles: number,
  steps = 8,
): { x: number; y: number }[] {
  const sag = Math.max(1, Math.round(tiles / 4));
  const points: { x: number; y: number }[] = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    points.push({
      x: from.x + (to.x - from.x) * t,
      y: from.y + (to.y - from.y) * t + 4 * sag * t * (1 - t),
    });
  }
  return points;
}

/** The palette tone a wire of a tier is drawn in: copper, iron, skysilver. */
export function wireTone(tier: number): "warm_2" | "stone_2" | "sky_3" {
  return tier >= 3 ? "sky_3" : tier === 2 ? "stone_2" : "warm_2";
}

/** A connector the spool can reach from another: same tier, within its span. */
export function wireReject(
  from: { cell: Cell; tier: number; span: number },
  to: { cell: Cell; tier: number },
  heldTier: number,
): "wrong_tier" | "too_far" | null {
  if (from.tier !== heldTier || to.tier !== heldTier) return "wrong_tier";
  const far = Math.hypot(from.cell.x - to.cell.x, from.cell.y - to.cell.y, from.cell.z - to.cell.z);
  return far > from.span ? "too_far" : null;
}

/** How the overlay marks a piece by its share: full, part or none. */
export function overlayTone(share: number | undefined): "leaf_3" | "warm_4" | "petal_2" {
  if (share === undefined || share <= 0) return "petal_2";
  return share >= 1 ? "leaf_3" : "warm_4";
}

/**
 * The share the overlay shows for a piece: its Spark share, else its Torque
 * share, else its Nectar share (a pool with Nectar in it counts as full).
 */
export function pieceShare(state: PublicTileEntity["state"]): number | undefined {
  // A flower that gives says so by its `gives`; a pool still holding Nectar is not waiting.
  const nectar = state.nectar
    ? state.nectar.share > 0 || state.nectar.gives !== undefined
      ? state.nectar.share
      : (state.store?.stored ?? 0) > 0
        ? 1
        : 0
    : undefined;
  return state.spark?.share ?? state.torque?.share ?? nectar;
}

/**
 * How the overlay marks a piece of the item or fluid lines (v0.6, 11.1):
 * ducts in sky blue, lit green while an extractor sends something, pipes
 * and what they join in water blue, and a shut valve in pink. The note is
 * what the aim tells of it: a priority, the stacks on the way, a tank's fill.
 */
export function flowMark(
  def: Pick<TileEntityDef, "components"> | undefined,
  state: PublicTileEntity["state"],
):
  | {
      tone: "sky_3" | "leaf_3" | "water_3" | "petal_2";
      note:
        | { key: "ui.overlay.duct"; vars: { priority: number } }
        | { key: "ui.overlay.transit"; vars: { n: number } }
        | { key: "ui.overlay.fluid"; vars: { mb: number } }
        | { key: "ui.overlay.signal"; vars: { n: number } }
        | null;
    }
  | undefined {
  const kinds = new Set(def?.components.map((one) => one.kind) ?? []);
  if (kinds.has("extractor")) {
    const n = state.transit ?? 0;
    return { tone: n > 0 ? "leaf_3" : "sky_3", note: { key: "ui.overlay.transit", vars: { n } } };
  }
  if (kinds.has("duct")) {
    return {
      tone: "sky_3",
      note: { key: "ui.overlay.duct", vars: { priority: state.priority ?? 0 } },
    };
  }
  if (kinds.has("pipe")) return { tone: state.valveShut ? "petal_2" : "water_3", note: null };
  if (kinds.has("pump")) return { tone: state.pumping ? "leaf_3" : "water_3", note: null };
  // A signal piece shows its value from the last pass (v0.6, 5.5).
  if (kinds.has("signal")) {
    const n = state.signal ?? 0;
    return { tone: n > 0 ? "leaf_3" : "sky_3", note: { key: "ui.overlay.signal", vars: { n } } };
  }
  if (kinds.has("tank") && state.tank) {
    return { tone: "water_3", note: { key: "ui.overlay.fluid", vars: { mb: state.tank.mb } } };
  }
  return undefined;
}

import { bodyAt, standsAt } from "../movement";
import { ticks, type Draft, type ZoneDraft } from "./draft";
import type { Cell, GameReject, Player } from "./state";
import { facedWay } from "./sling";

// The grappling hook (v0.5, 5.8, test 235)

const SIDES = [
  [0, 0],
  [0, 1],
  [-1, 0],
  [1, 0],
  [0, -1],
] as const;

/**
 * `grapple` with the hook in hand at a solid block up to its range away (from
 * the body to the block's middle, with half a tile of grace, as reach is):
 * the line from head height to the block must meet nothing solid on the way,
 * and the player is pulled onto the nearest cell on top of it or beside it
 * where they can stand. Gaps are what it is for, so the void under the line
 * never matters. The pull is a ride, like a zipline's (D-176).
 */
export function grapple(
  draft: Draft,
  player: Player,
  zone: ZoneDraft,
  cell: Cell,
): GameReject | undefined {
  const held = player.inventory[player.selected];
  const use = held ? draft.lookups.item(held.item)?.use : undefined;
  if (use?.kind !== "grapple") return "not_allowed";
  if (player.riding || player.activity) return "busy";
  if (!zone.blockDef(cell.x, cell.y, cell.z)?.solid) return "wrong_target";
  const { body } = player;
  const flat = Math.hypot(cell.x + 0.5 - body.x, cell.y + 0.5 - body.y);
  const feet = Math.floor(body.h / 2);
  if (flat > use.range + 0.5 || Math.abs(cell.z - feet) > use.range) return "too_far";
  if (!clearLine(zone, body.x, body.y, feet + 1, cell)) return "no_line";

  let best: { x: number; y: number; h: number; d: number } | undefined;
  for (const [dx, dy] of SIDES) {
    const x = cell.x + dx + 0.5;
    const y = cell.y + dy + 0.5;
    for (const h of dx === 0 && dy === 0 ? [2 * cell.z + 2] : [2 * cell.z, 2 * cell.z + 2]) {
      if (!standsAt(bodyAt(x, y, h), zone.view, draft.config)) continue;
      const d = Math.hypot(x - body.x, y - body.y);
      if (!best || d < best.d) best = { x, y, h, d };
    }
  }
  if (!best) return "no_line";
  const from = { x: body.x, y: body.y, h: body.h };
  const to = { x: best.x, y: best.y, h: best.h };
  const startTick = draft.tick;
  const endTick = startTick + Math.max(1, ticks(best.d / draft.balance.traversal.grappleSpeed));
  draft.setPlayer({
    ...player,
    breaking: null,
    riding: { base: null, from, to, startTick, endTick },
  });
  draft.count("grapples", held?.item ?? "");
  return undefined;
}

/** Nothing solid on the way from the head to the block, the block itself and the start left out. */
function clearLine(zone: ZoneDraft, x: number, y: number, head: number, cell: Cell): boolean {
  const tx = cell.x + 0.5;
  const ty = cell.y + 0.5;
  const length = Math.hypot(tx - x, ty - y);
  const steps = Math.max(1, Math.ceil(length * 4));
  const startX = Math.floor(x);
  const startY = Math.floor(y);
  for (let step = 1; step < steps; step++) {
    const t = step / steps;
    const cx = Math.floor(x + (tx - x) * t);
    const cy = Math.floor(y + (ty - y) * t);
    if ((cx === cell.x && cy === cell.y) || (cx === startX && cy === startY)) continue;
    const z = Math.round(head + (cell.z - head) * t);
    if (zone.blockDef(cx, cy, z)?.solid) return false;
  }
  return true;
}

/**
 * A bounce cap (5.6, D-182): used from beside it, it throws the player
 * `bounceTiles` past it the way they face, onto ground at its layer or one
 * up or down. Over a gap is what it is for; with nowhere to land it refuses.
 */
export function bounce(
  draft: Draft,
  player: Player,
  zone: ZoneDraft,
  cell: Cell,
): GameReject | undefined {
  if (player.riding || player.activity) return "busy";
  const { body } = player;
  if (Math.hypot(cell.x + 0.5 - body.x, cell.y + 0.5 - body.y) > 1.6) return "too_far";
  const [dx, dy] = facedWay(player.aim);
  const rules = draft.balance.traversal;
  const x = cell.x + 0.5 + dx * rules.bounceTiles;
  const y = cell.y + 0.5 + dy * rules.bounceTiles;
  const h = [body.h, body.h + 2, body.h - 2].find((one) =>
    standsAt(bodyAt(x, y, one), zone.view, draft.config),
  );
  if (h === undefined) return "blocked";
  const from = { x: body.x, y: body.y, h: body.h };
  const d = Math.hypot(x - body.x, y - body.y);
  const startTick = draft.tick;
  const endTick = startTick + Math.max(1, ticks(d / rules.bounceSpeed));
  draft.setPlayer({
    ...player,
    breaking: null,
    riding: { base: null, from, to: { x, y, h }, startTick, endTick },
  });
  draft.count("bounces", "");
  return undefined;
}

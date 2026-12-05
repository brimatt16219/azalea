import { ZONE_LAYERS, blockAt } from "../world/grid";
import { hold } from "./days";
import { ticks, type Draft, type ZoneDraft } from "./draft";
import { fertilizeAt } from "./growing";
import type { Player } from "./state";

/** How far a drop moves at a time when the wind pushes it. */
const STEP = 0.25;

function hasGround(zone: ZoneDraft, x: number, y: number): boolean {
  const [cx, cy] = [Math.floor(x), Math.floor(y)];
  for (let z = 0; z < ZONE_LAYERS; z++) if (blockAt(zone.grid, cx, cy, z) !== 0) return true;
  return false;
}

/** Loose drops nearby slide away from the player. One stops where the ground ends. */
function gust(zone: ZoneDraft, player: Player, radius: number, slide: number): void {
  const { x: px, y: py } = player.body;
  zone.setDrops(
    zone.drops.map((drop) => {
      const [dx, dy] = [drop.x - px, drop.y - py];
      const far = Math.hypot(dx, dy);
      if (far > radius) return drop;
      const [ux, uy] = far < 0.01 ? [1, 0] : [dx / far, dy / far];
      let { x, y } = drop;
      for (let moved = 0; moved < slide; moved += STEP) {
        const [nx, ny] = [x + ux * STEP, y + uy * STEP];
        if (!hasGround(zone, nx, ny)) break;
        [x, y] = [nx, ny];
      }
      return x === drop.x && y === drop.y ? drop : { ...drop, x, y };
    }),
  );
}

/**
 * A mystery pod opens (6.8): one outcome, by weight, among those the world's
 * petals allow. None of them changes a block or takes anything away.
 */
export function openPod(draft: Draft, player: Player, zone: ZoneDraft): void {
  const outcomes = draft.lookups.podOutcomes.filter((def) => def.minBloom <= draft.blooms);
  const total = outcomes.reduce((sum, def) => sum + def.weight, 0);
  let at = draft.rng.next() * total;
  const outcome = outcomes.find((def) => (at -= def.weight) < 0) ?? outcomes.at(-1);
  if (!outcome) return;
  const { x, y, h } = player.body;
  const { effect } = outcome;
  if (effect.kind === "items") {
    zone.spawnDrops(zone.roll(effect.loot, outcome.id), x, y, h);
  } else if (effect.kind === "buff") {
    const untilTick = draft.tick + ticks(effect.sec);
    for (const other of draft.sortedPlayers()) hold(draft, other, effect.modifier, untilTick);
  } else if (effect.kind === "grow") {
    for (const entity of [...zone.tileEntities.values()]) {
      if (Math.hypot(entity.x + 0.5 - x, entity.y + 0.5 - y) > effect.radius) continue;
      fertilizeAt(draft, zone, entity);
    }
  } else if (effect.kind === "gust") {
    gust(zone, player, effect.radius, effect.slide);
  }
  draft.out.push({ type: "pod", zoneId: player.zoneId, outcome: outcome.id, x, y });
}

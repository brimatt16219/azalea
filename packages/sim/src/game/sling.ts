import { place } from "./actions";
import { throwInto } from "./combat";
import type { Draft, ZoneDraft } from "./draft";
import { checkPuzzle, fixtureRoleOf, roomOfCell } from "./dungeons";
import { pick } from "./growing";
import type { GameReject, Player, SlingHit } from "./state";

/**
 * The Seed Sling (docs/25-milestone-v0.4-spec.md, 5.12, D-114): a seed flies
 * from the player the way they last walked, up to the sling's range, and does
 * what the first thing in its way asks. In a dungeon it rings a bellflower,
 * grows a leaf pad from a socket over the gap beyond it, pops a puff pod,
 * plugs (or unplugs) a wind vent, opens a gate that waits for the dungeon's
 * item, and goes into a yawning Keeper's mouth. At home it plants the first
 * seed in the bag on empty farmland, and knocks ripe fruit from leaves. It
 * never does damage, and only a planted seed is used up.
 */

/** How far a seed moves between looks, in tiles. */
const STEP = 0.25;
/** How close a seed passes to a creature to hit it, in tiles. */
const HIT = 0.6;
/** How high above the ground a tree's fruit can hang, in layers. */
const CANOPY = 6;

export function slingShot(
  draft: Draft,
  player: Player,
  zone: ZoneDraft,
  item: string,
  use: { range: number; pad: string },
): GameReject | undefined {
  const { body } = player;
  const length = Math.hypot(player.aim.dx, player.aim.dy);
  const [dx, dy] = length > 0 ? [player.aim.dx / length, player.aim.dy / length] : [0, 1];
  const ground = Math.ceil(body.h / 2) - 1;
  const own = `${Math.floor(body.x)},${Math.floor(body.y)}`;
  const seen = new Set<string>([own]);
  let tx = body.x;
  let ty = body.y;
  let hit: SlingHit = null;
  let puzzleCell: { x: number; y: number } | undefined;

  for (let travelled = STEP; travelled <= use.range && hit === null; travelled += STEP) {
    tx = body.x + dx * travelled;
    ty = body.y + dy * travelled;
    // A creature in the way: a Keeper's open mouth takes the seed, anything else shrugs it off.
    const creature = zone.combat.creatures.find(
      (one) =>
        one.health > 0 && Math.abs(one.h - body.h) < 2 && Math.hypot(one.x - tx, one.y - ty) <= HIT,
    );
    if (creature) {
      if (throwInto(draft, zone, creature.id, item)) hit = "creature";
      break;
    }
    const x = Math.floor(tx);
    const y = Math.floor(ty);
    const key = `${x},${y}`;
    if (seen.has(key)) continue;
    seen.add(key);

    const entity = zone.entity(x, y, ground + 1);
    const fixture = entity?.state.fixture;
    const role = entity ? fixtureRoleOf(draft, entity.def) : undefined;
    if (entity && fixture && role) {
      if (role === "bell" && fixture.look !== "rung") {
        zone.putEntity({
          ...entity,
          state: { ...entity.state, fixture: { ...fixture, look: "rung" } },
        });
        hit = "bell";
      } else if (role === "socket" && fixture.look !== "grown") {
        zone.putEntity({
          ...entity,
          state: { ...entity.state, fixture: { ...fixture, look: "grown" } },
        });
        growPad(draft, zone, x, y, ground, dx, dy, use.pad);
        hit = "socket";
      } else if (role === "pod") {
        zone.removeEntity(x, y, ground + 1);
        hit = "pod";
      } else if (role === "vent") {
        const plugged = fixture.look === "plugged";
        const look = plugged ? null : "plugged";
        zone.putEntity({ ...entity, state: { ...entity.state, fixture: { ...fixture, look } } });
        hit = plugged ? "unplug" : "vent";
      } else if (entity.state.door && fixture.lock === "item" && !entity.state.door.open) {
        zone.putEntity({ ...entity, state: { ...entity.state, door: { open: true } } });
        hit = "gate";
      }
      if (hit !== null) {
        puzzleCell = { x, y };
        break;
      }
    }
    if (!zone.dungeon) {
      // At home: ripe fruit hanging over the line, then empty farmland.
      if (knockFruit(draft, player, zone, x, y, ground)) {
        hit = "fruit";
        break;
      }
      if (plantSeed(draft, player, zone, x, y, ground)) {
        hit = "planted";
        break;
      }
    }
    // A wall, or something standing, stops the seed. A gap does not.
    if (zone.blockDef(x, y, ground + 1)?.solid) break;
    if (entity && zone.entityDef(entity)?.blocksMovement && !entity.state.door?.open) break;
  }

  draft.out.push({
    type: "slung",
    zoneId: zone.id,
    profileId: player.profileId,
    x: body.x,
    y: body.y,
    tx,
    ty,
    hit,
  });
  if (puzzleCell) {
    const room = roomOfCell(draft, zone, puzzleCell.x, puzzleCell.y);
    if (room) checkPuzzle(draft, zone, room);
  }
  return undefined;
}

/**
 * A leaf pad grows from a socket along the seed's way, over every cell of the
 * gap beyond it, and stays (5.12).
 */
function growPad(
  draft: Draft,
  zone: ZoneDraft,
  x: number,
  y: number,
  ground: number,
  dx: number,
  dy: number,
  pad: string,
): void {
  // The way the seed went, to the nearest of the four sides.
  const [sx, sy] = Math.abs(dx) >= Math.abs(dy) ? [Math.sign(dx), 0] : [0, Math.sign(dy)];
  if (!draft.lookups.blockDef(pad)) return;
  for (let step = 1; step <= 16; step++) {
    const cx = x + sx * step;
    const cy = y + sy * step;
    if (zone.blockDef(cx, cy, ground) !== undefined) return;
    zone.setBlock(cx, cy, ground, pad);
  }
}

/** Ripe fruit in the column over a cell falls to the one who shot (picked as by hand). */
function knockFruit(
  draft: Draft,
  player: Player,
  zone: ZoneDraft,
  x: number,
  y: number,
  ground: number,
): boolean {
  for (let z = ground + 1; z <= ground + CANOPY; z++) {
    if (zone.blockDef(x, y, z)?.harvest) {
      return pick(draft, player, zone, { x, y, z }) === undefined;
    }
  }
  return false;
}

/** Empty farmland takes the first seed in the bag. */
function plantSeed(
  draft: Draft,
  player: Player,
  zone: ZoneDraft,
  x: number,
  y: number,
  ground: number,
): boolean {
  if (!zone.blockDef(x, y, ground)?.tags.includes("farmland")) return false;
  if (!zone.isEmpty(x, y, ground + 1)) return false;
  const slot = player.inventory.findIndex((stack) => {
    const item = stack ? draft.lookups.item(stack.item) : undefined;
    return item?.tags.includes("seed") === true && item.places !== undefined;
  });
  if (slot < 0) return false;
  const action = { type: "place", profileId: player.profileId, slot, x, y, z: ground + 1 } as const;
  return place(draft, player, zone, action, false) === undefined;
}

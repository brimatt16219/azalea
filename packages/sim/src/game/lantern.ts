import { burnBramble, burnCap } from "./combat";
import type { Draft, ZoneDraft } from "./draft";
import { checkPuzzle, fixtureRoleOf, meltPillar, roomOfCell } from "./dungeons";
import type { GameReject, Player, SlingHit } from "./state";
import { facedWay } from "./sling";

/**
 * The Ember Lantern (docs/25-milestone-v0.4-spec.md, 5.12, D-142): its flame
 * goes from the player the way they last walked, up to the lantern's range,
 * and lights the first piece in its way. It lights a brazier, wakes glowing
 * moss and burns a bramble wall. Walls and standing things stop it; other
 * creatures it passes by, and it never does them harm. At home it is a
 * light carried in the hand: campfires and furnaces there are warm by their
 * own rules. Nothing is used up.
 */

/** How far the flame moves between looks, in tiles. */
const STEP = 0.25;
/** How close the flame passes to a bramble to burn it, in tiles. */
const HIT = 0.6;

export function lanternShot(
  draft: Draft,
  player: Player,
  zone: ZoneDraft,
  use: { range: number },
): GameReject | undefined {
  const { body } = player;
  const [dx, dy] = facedWay(player.aim);
  const ground = Math.ceil(body.h / 2) - 1;
  const seen = new Set<string>([`${Math.floor(body.x)},${Math.floor(body.y)}`]);
  let tx = body.x;
  let ty = body.y;
  let hit: SlingHit = null;
  let puzzleCell: { x: number; y: number } | undefined;

  for (let travelled = STEP; travelled <= use.range && hit === null; travelled += STEP) {
    tx = body.x + dx * travelled;
    ty = body.y + dy * travelled;
    const bramble = zone.combat.creatures.find(
      (one) =>
        one.health > 0 &&
        draft.lookups.creature(one.def)?.brittle === true &&
        Math.abs(one.h - body.h) < 2 &&
        Math.hypot(one.x - tx, one.y - ty) <= HIT,
    );
    if (bramble && burnBramble(draft, zone, bramble.id, player.profileId)) {
      hit = "bramble";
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
    if (entity && fixture && (role === "brazier" || role === "moss")) {
      const look = role === "brazier" ? "lit" : "awake";
      if (fixture.look !== look) {
        zone.putEntity({ ...entity, state: { ...entity.state, fixture: { ...fixture, look } } });
        hit = role === "brazier" ? "brazier" : "moss";
        puzzleCell = { x, y };
        break;
      }
    }
    // An ice pillar melts in the flame (Frost Spire, D-187).
    if (entity && fixture && role === "ice_pillar") {
      if (meltPillar(draft, zone, entity)) hit = "pillar";
      break;
    }
    // A spore cap: a boss hiding in it comes out dizzy, another has its spores burnt (D-182).
    if (entity && role === "spore_cap") {
      if (burnCap(draft, zone, x, y)) hit = "cap";
      break;
    }
    // A root gate locked for the dungeon's item burns open, as a seed opens it.
    if (
      entity &&
      fixture &&
      entity.state.door &&
      fixture.lock === "item" &&
      !entity.state.door.open
    ) {
      zone.putEntity({ ...entity, state: { ...entity.state, door: { open: true } } });
      hit = "gate";
      puzzleCell = { x, y };
      break;
    }
    if (zone.blockDef(x, y, ground + 1)?.solid) break;
    if (entity && zone.entityDef(entity)?.blocksMovement && !entity.state.door?.open) break;
  }

  draft.out.push({
    type: "slung",
    zoneId: zone.id,
    profileId: player.profileId,
    tool: "lantern",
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

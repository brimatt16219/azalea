import { defineItem, defineStatus, defineTileEntity } from "../define";
import type { FixtureRole } from "../schema";

/**
 * v0.5 stage F, the Roost (docs/26-milestone-v0.5-spec.md, 5.12, D-195): the
 * pieces and the gear the Gale Roost's rules need. The Gust Cloak glides over
 * a gap, the wind a glide lands on lifts the player (`updraft`), and the gust
 * doors open only while a fan's wind reaches them, the way the room's weather
 * vane points. Storm Reef's map, creatures and Keeper build on these.
 */

/**
 * Lifted by the wind a glide landed on: a light step, and the Squall Matron's
 * armor falls away for whoever has it.
 */
export const roostStatuses = [
  defineStatus({
    id: "status.updraft",
    name: "status.updraft.name",
    icon: "ui.status.updraft",
    sec: 3,
    effects: [{ stat: "moveSpeed", op: "add", value: 0.1 }],
    perSec: 0,
  }),
] as const;

/**
 * The Roost's dungeon item (5.12): worn, it glides 4 tiles over a gap past an
 * edge. It joins the item list with the Storm Reef's map (row 20b), whose
 * chest holds it, so it is never in the game unreachable.
 */
export const roostItems = [
  defineItem({
    id: "item.gust_cloak",
    name: "item.gust_cloak.name",
    description: "item.gust_cloak.desc",
    maxStack: 1,
    sprite: "item.gust_cloak",
    tags: ["accessory"] as string[],
    accessory: { effects: [{ stat: "glide", op: "add", value: 4 }] },
  }),
] as const;

const piece = (
  name: string,
  role: FixtureRole,
  blocksMovement: boolean,
  looks: Record<string, string> = {},
) =>
  defineTileEntity({
    id: `te.${name}`,
    name: `te.${name}.name`,
    footprint: [1, 1],
    blocksMovement,
    components: [{ kind: "fixture", role }],
    sprite: `te.${name}.idle`,
    looks,
    tags: ["dungeon"],
  });

export const roostTileEntities = [
  piece("gust_fan", "gust_fan", true),
  piece("roost_vane", "vane", true, {
    e: "te.roost_vane.e",
    s: "te.roost_vane.s",
    w: "te.roost_vane.w",
  }),
  // Shut, it stands in the way; blown open, it is walked through (D-195).
  piece("gust_door", "gust_door", true, { open: "te.gust_door.open" }),
] as const;

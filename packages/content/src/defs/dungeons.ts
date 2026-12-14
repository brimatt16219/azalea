import { defineBlock, defineTileEntity } from "../define";
import type { FixtureRole } from "../schema";
import { hollowBurrow, hollowBurrowMural, hollowBurrowRooms, meadowCreatures } from "./meadowShelf";
import { eddyCreatures } from "./eddy";
import { ruinsCreatures, ruinsMural, ruinsRooms, sealedVault } from "./ancientRuins";
import { cinderDeep, emberCreatures, emberMural, emberRooms } from "./emberCrag";
import { silentCreatures, silentMural, silentRooms, silentWorks } from "./silentFoundry";
import { reachCreatures, reachMural, reachRooms, reachStudy } from "./wisteriaReach";
import { arkCreatures, arkHold, arkMural, arkRooms } from "./overgrownArk";
import { starwatchCreatures, starwatchDeep, starwatchMural, starwatchRooms } from "./starwatch";
import { galeRoost, roostCreatures, roostMural, roostRooms } from "./galeRoost";
import { frostCreatures, frostMural, frostRooms, glacierHalls } from "./frostSpire";
import { buriedObservatory, duneCreatures, duneMural, duneRooms } from "./duneAtoll";
import { hollowCreatures, hollowMural, hollowRooms, rootweb } from "./mushroomHollow";
import { mosswoodCreatures, rootcellar, rootcellarMural, rootcellarRooms } from "./mosswood";

/**
 * v0.4 stage B, Adventure: the dungeon islands (docs/25-milestone-v0.4-spec.md,
 * 5.12, D-106). This file holds the pieces every dungeon is built from: the
 * Meadow Shelf's blocks and the fixtures (doors, plates, bells, sockets,
 * vents, chests, links). The Hollow Burrow itself, its creatures and its map
 * are in `meadowShelf.ts`.
 */

const nothing = { rolls: [] };

/**
 * A block of a dungeon's walls and floors: nobody can break it (D-095, rule 5).
 * A floor is seen from above, so it borrows the front of a home block.
 */
const dungeonBlock = <const Name extends string>(name: Name, front?: string) =>
  defineBlock({
    id: `block.${name}`,
    name: `block.${name}.name`,
    hardness: 0,
    tool: "any",
    minTier: 0,
    solid: true,
    walkableTop: true,
    shape: "cube",
    drops: nothing,
    unbreakable: true,
    sprite: `block.${name}`,
    ...(front ? { faces: { front } } : {}),
    tags: ["dungeon"],
  });

export const dungeonBlocks = [
  // The surface of the Meadow Shelf, and its standing stones.
  dungeonBlock("meadow_turf", "block.grass.front"),
  dungeonBlock("standing_stone"),
  // Floor 1, the Nursery Warren: soft earth.
  dungeonBlock("burrow_earth", "block.dirt.front"),
  dungeonBlock("burrow_wall"),
  // Floor 2, the Root Archive: a hall of roots.
  dungeonBlock("root_floor", "block.dirt.front"),
  dungeonBlock("root_wall"),
  // Floor 3, the Wind Vault: hollow roots that hold the island's winds.
  dungeonBlock("vault_floor", "block.heartwood_planks.front"),
  dungeonBlock("vault_wall"),
  // A leaf pad: what the Seed Sling grows from a socket over a gap. It stays (5.12).
  dungeonBlock("leaf_pad", "block.grass.front"),
  // A cracked wall: a pickaxe opens it (a `cracked` puzzle, a secret).
  defineBlock({
    id: "block.cracked_burrow",
    name: "block.cracked_burrow.name",
    hardness: 1.5,
    tool: "pickaxe",
    minTier: 0,
    solid: true,
    walkableTop: true,
    shape: "cube",
    drops: nothing,
    sprite: "block.cracked_burrow",
    tags: ["dungeon", "cracked"],
  }),
] as const;

/** A dungeon piece (5.12): placed by the map, never broken, its rules are its role. */
const fixture = <const Name extends string>(
  name: Name,
  role: FixtureRole,
  options: { blocksMovement: boolean; looks?: Record<string, string> },
) =>
  defineTileEntity({
    id: `te.${name}`,
    name: `te.${name}.name`,
    footprint: [1, 1],
    blocksMovement: options.blocksMovement,
    components: [{ kind: "fixture", role }],
    sprite: `te.${name}.idle`,
    ...(options.looks ? { looks: options.looks } : {}),
    tags: ["dungeon"],
  });

export const dungeonTileEntities = [
  // Doors: shut until their lock is undone, then open for good.
  fixture("burrow_door", "door", {
    blocksMovement: true,
    looks: { open: "te.burrow_door.open" },
  }),
  fixture("acorn_door", "keeperDoor", {
    blocksMovement: true,
    looks: { open: "te.acorn_door.open" },
  }),
  fixture("root_gate", "gate", { blocksMovement: true, looks: { open: "te.root_gate.open" } }),
  // Puzzle pieces.
  fixture("pressure_plate", "plate", {
    blocksMovement: false,
    looks: { pressed: "te.pressure_plate.pressed" },
  }),
  fixture("bellflower", "bell", { blocksMovement: true, looks: { rung: "te.bellflower.rung" } }),
  fixture("sprout_socket", "socket", {
    blocksMovement: false,
    looks: { grown: "te.sprout_socket.grown" },
  }),
  fixture("wind_vent", "vent", {
    blocksMovement: false,
    looks: { plugged: "te.wind_vent.plugged" },
  }),
  fixture("puff_pod", "pod", { blocksMovement: true }),
  fixture("bramble_wall", "bramble", { blocksMovement: true }),
  fixture("trial_totem", "totem", {
    blocksMovement: true,
    looks: { lit: "te.trial_totem.lit", done: "te.trial_totem.lit" },
  }),
  // Treasure, rest and the story.
  fixture("burrow_chest", "chest", {
    blocksMovement: true,
    looks: { open: "te.burrow_chest.open" },
  }),
  fixture("rest_bench", "rest", { blocksMovement: true }),
  fixture("burrow_board", "board", { blocksMovement: true }),
  fixture("mural_stone", "mural", {
    blocksMovement: true,
    looks: { found: "te.mural_stone.found" },
  }),
  // Ways between places that are not side by side.
  fixture("burrow_stairs", "link", { blocksMovement: false }),
  fixture("burrow_hole", "link", { blocksMovement: false }),
  fixture("root_chute", "link", { blocksMovement: false, looks: { open: "te.root_chute.open" } }),
  fixture("root_lift", "link", { blocksMovement: false, looks: { open: "te.root_lift.open" } }),
  fixture("gangplank", "link", { blocksMovement: false }),
] as const;

/** The creatures of the dungeon islands (5.11). */
export const creatures = [
  ...meadowCreatures,
  ...mosswoodCreatures,
  ...eddyCreatures,
  ...hollowCreatures,
  ...duneCreatures,
  ...ruinsCreatures,
  ...frostCreatures,
  ...emberCreatures,
  ...roostCreatures,
  ...silentCreatures,
  ...reachCreatures,
  ...arkCreatures,
  ...starwatchCreatures,
] as const;
/** Rooms of the dungeon maps (5.12). */
export const rooms = [
  ...hollowBurrowRooms,
  ...rootcellarRooms,
  ...hollowRooms,
  ...duneRooms,
  ...ruinsRooms,
  ...frostRooms,
  ...emberRooms,
  ...roostRooms,
  ...silentRooms,
  ...reachRooms,
  ...arkRooms,
  ...starwatchRooms,
] as const;
/** The capstone dungeons (D-106). */
export const dungeons = [
  hollowBurrow,
  rootcellar,
  rootweb,
  buriedObservatory,
  sealedVault,
  glacierHalls,
  cinderDeep,
  galeRoost,
  silentWorks,
  reachStudy,
  arkHold,
  starwatchDeep,
] as const;
/** The murals of the dungeons (D-106, D-107). */
export const murals = [
  hollowBurrowMural,
  rootcellarMural,
  hollowMural,
  duneMural,
  ruinsMural,
  frostMural,
  emberMural,
  roostMural,
  silentMural,
  reachMural,
  arkMural,
  starwatchMural,
] as const;

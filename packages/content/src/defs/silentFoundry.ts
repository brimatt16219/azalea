import { defineTileEntity } from "../define";
import type { ComponentDef, FixtureRole } from "../schema";
import { SPARK } from "./spark";

/**
 * v0.6 stage G, the Silent Foundry (docs/27-milestone-v0.6-spec.md, 5.8,
 * 6.11, D-224): the pieces its rooms are built from. A power socket works
 * while Spark reaches it, a logic door is a signal door that stays open once
 * it has opened, a pylon powers the Overseer's shield until the Charge Glove
 * cuts it, and the Foundry's old generators give Spark to whoever lays a
 * cable from them. The island and its dungeon are drawn in their own rows.
 */

/** A piece of the Foundry: placed by the map, never broken, its rules are its role. */
const piece = (
  name: string,
  role: FixtureRole | undefined,
  blocksMovement: boolean,
  sprite: string,
  looks: Record<string, string> = {},
  extra: ComponentDef[] = [],
) =>
  defineTileEntity({
    id: `te.${name}`,
    name: `te.${name}.name`,
    footprint: [1, 1],
    blocksMovement,
    components: [...(role ? [{ kind: "fixture" as const, role }] : []), ...extra],
    sprite,
    looks,
    tags: ["dungeon", "spark"],
  });

export const foundryPieces = [
  // A socket asks a little Spark; while it has some its door, lift or bridge works.
  piece(
    "power_socket",
    "socket_power",
    true,
    "te.transformer@socket",
    { powered: "te.transformer@socket_on" },
    [{ kind: "networkNode", network: SPARK, role: "consumer", rate: 1 }],
  ),
  // Opens while its input is above 0, as a signal door does, and then stays open.
  piece(
    "logic_door",
    "logic_door",
    true,
    "te.gust_door.idle@logic",
    { open: "te.gust_door.open@logic" },
    [{ kind: "signal", role: "actuator", acts: "door" }],
  ),
  piece("pylon", "pylon", true, "te.lightning_rod.idle@pylon", {
    off: "te.lightning_rod.idle@pylon_off",
  }),
  // An old generator of the works: still turning, it gives Spark to a cable laid beside it.
  piece("foundry_generator", undefined, true, "te.dynamo.working@turbine", {}, [
    { kind: "networkNode", network: SPARK, role: "producer", rate: 64 },
  ]),
] as const;

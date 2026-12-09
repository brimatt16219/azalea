/**
 * Rails on home (docs/27-milestone-v0.6-spec.md, 5.7, 6.8): stations, the
 * charging station, rail signals, the station driver and the Spark engine
 * cart. Every look is a ramp swap of track, a cart, a lamp or a transformer.
 */
import { balance } from "../balance";
import { defineItem, defineRecipe, defineTileEntity } from "../define";
import type { ComponentDef } from "../schema";

const TAGS: readonly string[] = ["works", "rails"];
const AFTER_GALE = { flag: "bloom.3" } as const;
const one = (item: string) => ({ rolls: [{ item, min: 1, max: 1, chance: 1 }] });
const breakable = (item: string) => ({
  hardness: 1,
  tool: "any" as const,
  minTier: 0,
  drops: one(item),
});

/** A station looks like brake track, recolored, the same both ways along its line. */
const stationLooks = (look: string) => ({
  n: `te.track_brake.ns@${look}`,
  e: `te.track_brake.ew@${look}`,
  s: `te.track_brake.ns@${look}`,
  w: `te.track_brake.ew@${look}`,
});

function station(name: string, look: string, extra: ComponentDef[] = []) {
  const looks = stationLooks(look);
  return defineTileEntity({
    id: `te.${name}`,
    name: `te.${name}.name`,
    footprint: [1, 1],
    blocksMovement: false,
    breakable: breakable(`item.${name}`),
    components: [{ kind: "track", shape: "station" }, ...extra],
    faces: true,
    sprite: looks.s,
    looks,
    tags: [...TAGS, "track", "station"],
  });
}

export const railTileEntities = [
  station("station", "station"),
  station("charging_station", "charging", [
    {
      kind: "networkNode",
      network: "network.spark",
      role: "consumer",
      rate: balance.rails.chargeRate,
    },
  ]),
  defineTileEntity({
    id: "te.rail_signal",
    name: "te.rail_signal.name",
    footprint: [1, 1],
    blocksMovement: true,
    breakable: breakable("item.rail_signal"),
    components: [{ kind: "railSignal" }],
    sprite: "te.stone_lamp.idle@rail_green",
    looks: { red: "te.stone_lamp.idle@rail_red" },
    tags: [...TAGS],
  }),
  defineTileEntity({
    id: "te.station_driver",
    name: "te.station_driver.name",
    footprint: [1, 1],
    blocksMovement: true,
    breakable: breakable("item.station_driver"),
    components: [{ kind: "signal", role: "actuator", acts: "station" }],
    sprite: "te.transformer@station_driver",
    tags: ["signal", "actuator"],
  }),
] as const;

const placed = (name: string, sprite: string, tags: readonly string[] = TAGS) =>
  defineItem({
    id: `item.${name}`,
    name: `item.${name}.name`,
    description: `item.${name}.desc`,
    maxStack: 99,
    sprite,
    tags: [...tags],
    places: `te.${name}`,
  });

export const railItems = [
  placed("station", "te.track_brake.ew@station"),
  placed("charging_station", "te.track_brake.ew@charging"),
  placed("rail_signal", "te.stone_lamp.idle@rail_green"),
  placed("station_driver", "te.transformer@station_driver", ["signal"]),
  defineItem({
    id: "item.spark_engine_cart",
    name: "item.spark_engine_cart.name",
    description: "item.spark_engine_cart.desc",
    maxStack: 1,
    sprite: "te.cart_engine.ew@spark",
    tags: [...TAGS],
    use: {
      kind: "cart",
      cart: "engine",
      spark: true,
      sprites: { ew: "te.cart_engine.ew@spark", ns: "te.cart_engine.ns@spark" },
    },
  }),
];

const workbench = (
  id: string,
  from: readonly (readonly [string, number])[],
  makes: string,
  count = 1,
) =>
  defineRecipe({
    id,
    station: "station.workbench",
    inputs: from.map(([item, n]) => ({ ref: { item }, count: n })),
    outputs: [{ item: makes, count }],
    timeSec: 2,
    requires: AFTER_GALE,
    xp: { skill: "skill.engineering", amount: 4 },
  });

export const railRecipes = [
  workbench(
    "recipe.station",
    [
      ["item.track_straight", 2],
      ["item.heartwood_planks", 2],
    ],
    "item.station",
  ),
  workbench(
    "recipe.charging_station",
    [
      ["item.station", 1],
      ["item.charger", 1],
    ],
    "item.charging_station",
  ),
  workbench(
    "recipe.rail_signal",
    [
      ["item.track_straight", 1],
      ["item.spark_dust", 1],
      ["item.lamp", 1],
    ],
    "item.rail_signal",
  ),
  workbench(
    "recipe.station_driver",
    [
      ["item.spark_dust", 1],
      ["item.station", 1],
    ],
    "item.station_driver",
  ),
  workbench(
    "recipe.spark_engine_cart",
    [
      ["item.engine_cart", 1],
      ["item.copper_capacitor", 1],
    ],
    "item.spark_engine_cart",
  ),
];

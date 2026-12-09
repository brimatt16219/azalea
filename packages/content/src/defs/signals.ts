/**
 * Signals and logic (docs/27-milestone-v0.6-spec.md, 5.5, 6.5, D-218): signal
 * wire, sensors, gates and actuators. Every look is a ramp swap of a piece
 * already drawn. A gate faces the way its output goes.
 */
import { balance } from "../balance";
import { defineItem, defineRecipe, defineTileEntity } from "../define";
import type { ComponentDef } from "../schema";

/** Tags as plain strings, so the item list keeps its wide type. */
const TAGS: readonly string[] = ["signal"];
const AFTER_GALE = { flag: "bloom.3" } as const;
const one = (item: string) => ({ rolls: [{ item, min: 1, max: 1, chance: 1 }] });
const breakable = (item: string) => ({
  hardness: 1,
  tool: "any" as const,
  minTier: 0,
  drops: one(item),
});

type Signal = Extract<ComponentDef, { kind: "signal" }>;

interface Piece {
  readonly name: string;
  readonly signal: Omit<Signal, "kind">;
  readonly sprite: string;
  readonly looks?: Readonly<Record<string, string>>;
  readonly walked?: true;
  readonly faces?: true;
  readonly solid?: true;
  readonly from: readonly (readonly [string, number])[];
  readonly makes?: number;
}

const SENSORS = [
  ["container", "item.wood_chest"],
  ["items", "item.filter_duct"],
  ["clock", "item.copper_gear"],
  ["weather", "item.weather_vane"],
  ["player", "item.cobblestone"],
  ["network", "item.copper_cable"],
  ["crop", "item.turnip_seeds"],
  ["cart", "item.track_straight"],
] as const;

const GATES = [
  ["and", "item.cobblestone"],
  ["or", "item.cobblestone"],
  ["not", "item.cobblestone"],
  ["compare", "item.glass"],
  ["latch", "item.iron_ingot"],
  ["timer", "item.copper_gear"],
  ["counter", "item.iron_ingot"],
  ["pulse", "item.copper_ingot"],
] as const;

const gateLooks = (gate: string) =>
  Object.fromEntries(["n", "e", "s", "w"].map((way) => [way, `te.funnel.${way}@${gate}_gate`]));

const PIECES: readonly Piece[] = [
  {
    name: "signal_wire",
    signal: { role: "wire" },
    sprite: "te.cable@signal",
    walked: true,
    from: [
      ["item.copper_ingot", 1],
      ["item.spark_dust", 1],
    ],
    makes: 8,
  },
  {
    name: "lever",
    signal: { role: "sensor", reads: "lever" },
    sprite: "te.handle.idle@lever",
    looks: { on: "te.handle.on@lever" },
    from: [
      ["item.heartwood_planks", 1],
      ["item.cobblestone", 1],
    ],
  },
  {
    name: "button",
    signal: { role: "sensor", reads: "button" },
    sprite: "te.pressure_plate.idle@button",
    looks: { on: "te.pressure_plate.pressed@button" },
    walked: true,
    from: [
      ["item.heartwood_planks", 1],
      ["item.cobblestone", 1],
    ],
  },
  ...SENSORS.map(([reads, item]): Piece => ({
    name: `${reads}_sensor`,
    signal: { role: "sensor", reads },
    sprite: `te.transformer@${reads}_sensor`,
    solid: true,
    from: [
      ["item.spark_dust", 2],
      [item, 1],
    ],
  })),
  ...GATES.map(([gate, item]): Piece => ({
    name: `${gate}_gate`,
    signal: { role: "gate", gate },
    sprite: `te.funnel.s@${gate}_gate`,
    looks: gateLooks(gate),
    faces: true,
    solid: true,
    from: [
      ["item.spark_dust", 1],
      [item, 1],
    ],
  })),
  {
    name: "machine_switch",
    signal: { role: "actuator", acts: "machine" },
    sprite: "te.transformer@machine_switch",
    solid: true,
    from: [
      ["item.spark_dust", 1],
      ["item.steel_ingot", 1],
    ],
  },
  {
    name: "reverser",
    signal: { role: "actuator", acts: "reverse" },
    sprite: "te.gearbox.idle@reverser",
    looks: { on: "te.gearbox.working@reverser" },
    solid: true,
    from: [
      ["item.spark_dust", 1],
      ["item.gearbox", 1],
    ],
  },
  {
    name: "signal_door",
    signal: { role: "actuator", acts: "door" },
    sprite: "te.door.closed@signal",
    looks: { open: "te.door.open@signal" },
    solid: true,
    from: [
      ["item.door", 1],
      ["item.spark_dust", 1],
    ],
  },
  {
    name: "lamp",
    signal: { role: "actuator", acts: "lamp" },
    sprite: "te.stone_lamp.idle@unlit",
    looks: { on: "te.stone_lamp.idle" },
    solid: true,
    from: [
      ["item.glass", 1],
      ["item.spark_dust", 1],
    ],
  },
  {
    name: "note_block",
    signal: { role: "actuator", acts: "note" },
    sprite: "te.gearbox.idle@note",
    looks: { on: "te.gearbox.working@note" },
    solid: true,
    from: [
      ["item.heartwood_planks", 2],
      ["item.spark_dust", 1],
    ],
  },
  {
    name: "handle_driver",
    signal: { role: "actuator", acts: "handle" },
    sprite: "te.handle.idle@driver",
    looks: { on: "te.handle.on@driver" },
    solid: true,
    from: [
      ["item.spark_dust", 1],
      ["item.handle", 1],
    ],
  },
  {
    name: "switch_driver",
    signal: { role: "actuator", acts: "switch" },
    sprite: "te.transformer@switch_driver",
    solid: true,
    from: [
      ["item.spark_dust", 1],
      ["item.track_straight", 1],
    ],
  },
];

export const signalTileEntities = PIECES.map((piece) =>
  defineTileEntity({
    id: `te.${piece.name}`,
    name: `te.${piece.name}.name`,
    footprint: [1, 1],
    blocksMovement: piece.solid === true,
    breakable: breakable(`item.${piece.name}`),
    components: [
      { kind: "signal", ...piece.signal },
      // A lamp lights while its input is on (5.5).
      ...(piece.signal.acts === "lamp"
        ? [
            {
              kind: "light" as const,
              value: balance.signals.lampRadius,
              color: "warm" as const,
              when: "signal" as const,
            },
          ]
        : []),
    ],
    sprite: piece.sprite,
    ...(piece.looks ? { looks: piece.looks } : {}),
    ...(piece.faces ? { faces: true } : {}),
    // By role too, so a quest can ask for any sensor or any gate.
    tags: [...TAGS, piece.signal.role],
  }),
);

export const signalItems = [
  ...PIECES.map((piece) =>
    defineItem({
      id: `item.${piece.name}`,
      name: `item.${piece.name}.name`,
      description: `item.${piece.name}.desc`,
      maxStack: 99,
      sprite: piece.sprite,
      tags: [...TAGS],
      places: `te.${piece.name}`,
    }),
  ),
  defineItem({
    id: "item.probe",
    name: "item.probe.name",
    description: "item.probe.desc",
    maxStack: 1,
    sprite: "item.spool@probe",
    tags: [...TAGS, "tool"],
    use: { kind: "probe" },
  }),
];

const workbench = (id: string, from: Piece["from"], makes: string, count = 1) =>
  defineRecipe({
    id,
    station: "station.workbench",
    inputs: from.map(([item, n]) => ({ ref: { item }, count: n })),
    outputs: [{ item: makes, count }],
    timeSec: 2,
    requires: AFTER_GALE,
    xp: { skill: "skill.engineering", amount: 4 },
  });

export const signalRecipes = [
  ...PIECES.map((piece) =>
    workbench(`recipe.${piece.name}`, piece.from, `item.${piece.name}`, piece.makes ?? 1),
  ),
  workbench(
    "recipe.probe",
    [
      ["item.spark_dust", 2],
      ["item.copper_ingot", 1],
    ],
    "item.probe",
  ),
];

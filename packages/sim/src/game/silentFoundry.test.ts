import {
  balance,
  content,
  GROUND_Z,
  type CreatureDef,
  type DungeonDef,
  type IslandDef,
  type ItemDef,
  type RoomDef,
  type ZoneTemplateDef,
} from "@azalea/content";
import { describe, expect, test } from "vitest";
import { LAWN, World } from "../testing/game";
import type { ItemStack } from "../world/tileEntities";
import { ticks } from "./draft";
import { gameLookups, type GameContent } from "./lookups";
import { buildIslandZone } from "./sky";
import type { GameEvent, ZoneState } from "./state";
import { ruleEvents } from "./tick";

/**
 * The Silent Foundry's pieces (docs/27-milestone-v0.6-spec.md, 6.11, D-224):
 * acceptance 291 to 294 on a small island made for the test, four rooms side
 * by side: a dock, a power room with a captive, a logic room and a hall whose
 * boss is shielded by pylons.
 */

const Z = GROUND_Z + 1;
const FEET = 2 * GROUND_Z + 2;
const NELL = "villager.test_nell";
const OVERSEER = "creature.test_overseer";
const ARM = "creature.test_arm";
const GLOVE = "item.test_glove";

const row = (text = "") => text.padEnd(15, ".");
const rows = (lines: Record<number, string>) =>
  Array.from({ length: 11 }, (_, y) => row(lines[y] ?? ""));

const legend: RoomDef["legend"] = {
  D: { te: "te.sky_dock" },
  G: { te: "te.foundry_generator" },
  S: { te: "te.power_socket" },
  L: { te: "te.lever" },
  Z: { te: "te.logic_door" },
  P: { te: "te.pylon" },
};

const room = (id: string, extra: Partial<RoomDef>): RoomDef => ({
  id: `room.test_works_${id}`,
  name: "ui.ok",
  role: "field",
  screens: [1, 1],
  legend,
  rows: rows({}),
  doors: [],
  ...extra,
});

const span = (from: number, to: number, y: number) =>
  Array.from({ length: to - from + 1 }, (_, i) => [from + i, y] as [number, number]);

const ROOMS = [
  room("dock", { rows: rows({ 1: "..D" }), open: ["e"] }),
  // A generator, two sockets and a lane of build cells between them (6.11).
  room("power", {
    role: "puzzle",
    rows: rows({ 4: "..........S", 5: "...G", 6: "..........S" }),
    open: ["w", "e"],
    build: span(4, 10, 5),
    puzzle: { kind: "power", gives: [{ item: "item.copper_cable", count: 7 }] },
    captive: { villager: NELL as never, at: [12, 5] },
  }),
  // Two levers, a logic door, and room for wire and a gate between them.
  room("logic", {
    role: "puzzle",
    rows: rows({ 4: "...L", 5: "...........Z", 6: "...L" }),
    open: ["w", "e"],
    build: [...span(4, 10, 4), ...span(4, 10, 5), ...span(4, 10, 6)],
    puzzle: {
      kind: "logic",
      gives: [
        { item: "item.and_gate", count: 1 },
        { item: "item.signal_wire", count: 14 },
      ],
    },
  }),
  // The Overseer's hall: two pylons in a row with the boss below them.
  room("hall", {
    rows: rows({ 5: "...P.......P" }),
    open: ["w"],
    spawns: [{ creature: OVERSEER as never, at: [7, 8] }],
  }),
];

const TEMPLATE: ZoneTemplateDef = {
  id: "zone.test_works",
  kind: "island",
  bounds: { minX: 0, minY: 0, maxX: 59, maxY: 10 },
  spawn: { x: 3.5, y: 3.5, h: FEET },
  fills: [],
  structures: [],
  tileEntities: [],
  gifts: [],
};
const burrow = content.dungeons[0];
if (!burrow) throw new Error("no dungeon");
const { dock: _dock, ...rest } = burrow;
void _dock;
const DUNGEON: DungeonDef = {
  ...rest,
  id: "dungeon.test_works",
  template: TEMPLATE.id,
  docksAfter: [],
  floors: [
    {
      id: "surface",
      name: "ui.ok",
      kind: "surface",
      ground: "block.grass",
      wall: "block.cobblestone",
      rooms: ROOMS.map((one, i) => ({ room: one.id, at: [i, 0] as [number, number] })),
    },
    ...rest.floors.slice(1),
  ],
};
const ISLAND: IslandDef = {
  id: "island.test_works",
  name: "ui.ok",
  text: "ui.ok",
  region: "region.home_skies",
  chart: [0.5, 0.5],
  dungeon: DUNGEON.id,
  outpost: { from: [0, 8], to: [2, 10] },
  seeded: [],
  landmarks: [],
  relics: [],
};

const puffbun = content.creatures.find((one) => one.id === "creature.great_puffbun");
const fern = content.villagers.find((one) => one.id === "villager.fern");
const sling = content.items.find((one) => one.id === "item.seed_sling");
if (!puffbun || !fern || !sling) throw new Error("missing test content");
const overseer: CreatureDef = {
  ...puffbun,
  id: OVERSEER as never,
  health: 1000,
  defense: 0,
  speed: 0,
  behavior: "rooted",
  attacks: [],
  phases: undefined,
  hides: undefined,
  shield: { role: "pylon", down: 2 },
  tags: ["machine"],
};
const arm: CreatureDef = {
  ...overseer,
  id: ARM as never,
  shield: undefined,
  pausedBySignal: true,
  attacks: [{ kind: "ring", windupSec: 0.5, cooldownSec: 1, range: 4, damage: 5, radius: 2 }],
};
const glove: ItemDef = {
  ...sling,
  id: GLOVE as never,
  use: { kind: "sling", range: 8, pad: "block.leaf_pad", charge: true },
  tags: ["tool"],
};

const CONTENT: GameContent = {
  ...content,
  creatures: [...content.creatures, overseer, arm],
  items: [...content.items, glove],
  villagers: [
    ...content.villagers,
    { ...fern, id: NELL as never, arrival: [{ flag: `freed.${NELL}` }] },
  ],
  rooms: [...content.rooms, ...ROOMS],
  dungeons: [...content.dungeons, DUNGEON],
  zoneTemplates: [...content.zoneTemplates, TEMPLATE],
  islands: [...content.islands, ISLAND],
};

/** The room's left edge in the zone: rooms lie side by side, a screen each. */
const X = { dock: 0, power: 15, logic: 30, hall: 45 } as const;

const zoneOf = (world: World): ZoneState => {
  const found = world.state.zones[TEMPLATE.id];
  if (!found) throw new Error("no island");
  return found;
};
const piece = (world: World, x: number, y: number) =>
  zoneOf(world).tileEntities.get(`${x},${y},${Z}`);

/** The test island built, with Ada standing at a cell of it facing a way. */
function works(x: number, y: number, items: ItemStack[] = []): World {
  const world = World.of([LAWN], [], { content: CONTENT });
  const built = buildIslandZone(ISLAND, DUNGEON, TEMPLATE, gameLookups(CONTENT), 1, 0);
  const zone: ZoneState = { ...built, events: ruleEvents(0, balance.rules) };
  delete (zone as { pausedAt?: number }).pausedAt;
  world.state = {
    ...world.state,
    zones: { ...world.state.zones, [TEMPLATE.id]: zone },
    blooms: 3,
    flags: { "bloom.1": true, "bloom.2": true, "bloom.3": true },
  };
  world.join("ada", 0.5, 0.5, items);
  stand(world, x, y);
  return world;
}

function stand(world: World, x: number, y: number, aim = { dx: 0, dy: 0 }): void {
  world.patch("ada", {
    zoneId: TEMPLATE.id,
    body: { ...world.player("ada").body, x: x + 0.5, y: y + 0.5, h: FEET },
    aim,
  });
}

const slotOf = (world: World, item: string) =>
  world.player("ada").inventory.findIndex((one) => one?.item === item);

function place(world: World, item: string, x: number, y: number, facing?: string) {
  stand(world, x, y + 1);
  return world.act("ada", {
    type: "place",
    seq: 1,
    slot: slotOf(world, item),
    x,
    y,
    z: Z,
    ...(facing ? { facing } : {}),
  } as never);
}

function throwGlove(world: World, x: number, y: number, dx: number): readonly GameEvent[] {
  stand(world, x, y, { dx, dy: 0 });
  world.events = [];
  expect(world.act("ada", { type: "useItem", slot: slotOf(world, GLOVE) })).toBeUndefined();
  return world.events;
}

const solved = (world: World, id: string) =>
  (zoneOf(world).dungeon?.solved ?? []).includes(`room.test_works_${id}`);

describe("power sockets (test 291, 294)", () => {
  const A = [X.power + 10, 4] as const;
  const B = [X.power + 10, 6] as const;

  test("291: a glove hit powers a socket for 10 s; a cable from the generator powers them for good", () => {
    const world = works(X.power + 12, 4, [{ item: GLOVE, count: 1 }]);
    world.tick(1);
    // The room handed out its cables to the first one in.
    expect(world.has("ada", "item.copper_cable")).toBe(7);
    const slung = throwGlove(world, X.power + 12, 4, -1);
    expect(slung).toContainEqual(expect.objectContaining({ type: "slung", hit: "powered" }));
    world.tick(1);
    expect(piece(world, ...A)?.state.fixture?.look).toBe("powered");
    expect(piece(world, ...B)?.state.fixture?.look ?? null).toBeNull();
    expect(solved(world, "power")).toBe(false);
    world.tick(ticks(balance.foundryIsland.socketSec));
    expect(piece(world, ...A)?.state.fixture?.look ?? null).toBeNull();

    // Only the room's build cells take a cable.
    expect(place(world, "item.copper_cable", X.power + 4, 7)).toBe("outpost");
    for (let x = X.power + 4; x <= X.power + 10; x++) {
      expect(place(world, "item.copper_cable", x, 5), `${x}`).toBeUndefined();
    }
    world.tick(2);
    expect(piece(world, ...A)?.state.spark?.share).toBe(1);
    expect(piece(world, ...A)?.state.fixture?.look).toBe("powered");
    expect(piece(world, ...B)?.state.fixture?.look).toBe("powered");
    expect(solved(world, "power")).toBe(true);
  });

  test("294: powering the room frees its captive, for good", () => {
    const world = works(X.power + 12, 4, [{ item: GLOVE, count: 1 }]);
    world.tick(1);
    expect(world.state.flags[`freed.${NELL}`]).toBeUndefined();
    for (let x = X.power + 4; x <= X.power + 10; x++) place(world, "item.copper_cable", x, 5);
    world.tick(2);
    expect(world.state.flags[`freed.${NELL}`]).toBe(true);
    expect(world.state.counters[`freed:${NELL}`]).toBe(1);
  });
});

describe("logic doors (test 292)", () => {
  const DOOR = [X.logic + 11, 5] as const;
  const LEVERS = [
    [X.logic + 3, 4],
    [X.logic + 3, 6],
  ] as const;
  const flip = (world: World, [x, y]: readonly [number, number]) => {
    stand(world, x + 1, y);
    expect(world.act("ada", { type: "interact", verb: "toggle", x, y, z: Z })).toBeUndefined();
  };

  test("292: the door opens through the gate a player wired, solves the room and stays open", () => {
    const world = works(X.logic + 5, 8);
    world.tick(1);
    expect(world.has("ada", "item.and_gate")).toBe(1);
    // Two wires from the levers to the gate's sides, the gate facing the door.
    for (const y of [4, 6]) {
      for (let x = X.logic + 4; x <= X.logic + 10; x++) {
        expect(place(world, "item.signal_wire", x, y), `${x},${y}`).toBeUndefined();
      }
    }
    expect(place(world, "item.and_gate", X.logic + 10, 5, "e")).toBeUndefined();
    const open = () => piece(world, ...DOOR)?.state.door?.open ?? false;
    world.tick(ticks(2));
    expect(open()).toBe(false);
    flip(world, LEVERS[0]);
    world.tick(ticks(2));
    expect(open()).toBe(false);
    flip(world, LEVERS[1]);
    world.tick(ticks(2));
    expect(open()).toBe(true);
    expect(solved(world, "logic")).toBe(true);
    // A lever thrown back: the door stays open.
    flip(world, LEVERS[0]);
    world.tick(ticks(2));
    expect(open()).toBe(true);
  });
});

describe("the Overseer's shield (test 293)", () => {
  const hitsOn = (events: readonly GameEvent[]) =>
    events.flatMap((event) =>
      event.type === "hit" && event.target.kind === "creature" ? [event.amount] : [],
    );

  test("293: no hit lands until two pylons are cut at once", () => {
    const world = works(X.hall + 7, 7, [{ item: GLOVE, count: 1 }]);
    world.patch("ada", {
      weapons: [{ item: "item.twig_blade", count: 1 }, null, null],
      aim: { dx: 0, dy: 1 },
    });
    world.tick(1);
    const boss = zoneOf(world).combat?.creatures.find((one) => one.def === OVERSEER);
    if (!boss) throw new Error("no boss");
    const health = () =>
      zoneOf(world).combat?.creatures.find((one) => one.id === boss.id)?.health ?? 0;
    world.tick(ticks(2));
    expect(health()).toBe(1000);

    // One pylon cut is not enough.
    expect(throwGlove(world, X.hall + 7, 5, 1)).toContainEqual(
      expect.objectContaining({ hit: "pylon" }),
    );
    stand(world, X.hall + 7, 7, { dx: 0, dy: 1 });
    world.tick(ticks(2));
    expect(health()).toBe(1000);

    // Two at once: the shield drops and the blade lands.
    throwGlove(world, X.hall + 7, 5, -1);
    stand(world, X.hall + 7, 7, { dx: 0, dy: 1 });
    world.events = [];
    world.tick(ticks(2));
    expect(hitsOn(world.events).length).toBeGreaterThan(0);
    expect(health()).toBeLessThan(1000);
  });

  test("a machine creature is stunned by the glove, and an arm holds while a signal reaches it", () => {
    const world = works(X.hall + 7, 5, [{ item: GLOVE, count: 1 }]);
    world.tick(1);
    const boss = zoneOf(world).combat?.creatures.find((one) => one.def === OVERSEER);
    if (!boss) throw new Error("no boss");
    // Thrown down at the Overseer, who is tagged `machine`.
    stand(world, X.hall + 7, 6, { dx: 0, dy: 1 });
    world.events = [];
    world.act("ada", { type: "useItem", slot: slotOf(world, GLOVE) });
    expect(world.events).toContainEqual(expect.objectContaining({ hit: "stunned" }));
    const after = zoneOf(world).combat?.creatures.find((one) => one.id === boss.id);
    expect(after?.dizzyUntilTick).toBeGreaterThan(world.state.tick);
  });
});

describe("assembly arms (6.11)", () => {
  test("an arm holds its attacks while a lever beside it is on", () => {
    const world = works(X.hall + 2, 8);
    const player = world.player("ada");
    world.patch("ada", { combat: { ...player.combat, safeUntilTick: 1e9 } });
    world.tick(1);
    // A lever on the arm's cell's side, turned on.
    const lever = [X.hall + 4, 9] as const;
    const zone = zoneOf(world);
    const def = CONTENT.tileEntities.find((one) => one.id === "te.lever");
    if (!def) throw new Error("no lever");
    const tileEntities = new Map(zone.tileEntities);
    tileEntities.set(`${lever[0]},${lever[1]},${Z}`, {
      def: def.id,
      x: lever[0],
      y: lever[1],
      z: Z,
      state: { signal: { value: 15 } },
    } as never);
    world.state = {
      ...world.state,
      zones: { ...world.state.zones, [TEMPLATE.id]: { ...zone, tileEntities } },
    };
    const reject = world.step({
      type: "spawnCreature",
      zoneId: TEMPLATE.id,
      creature: ARM,
      x: X.hall + 3.5,
      y: 9.5,
      h: FEET,
    });
    expect(reject).toBeUndefined();
    world.events = [];
    world.tick(ticks(3));
    expect(world.events.filter((one) => one.type === "telegraph")).toEqual([]);
  });
});

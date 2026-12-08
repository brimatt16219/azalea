import {
  balance,
  content,
  GROUND_Z,
  type CreatureAttackDef,
  type CreatureDef,
  type DungeonDef,
  type PlacedRoom,
} from "@azalea/content";
import { describe, expect, test } from "vitest";
import type { Rng } from "../rng";
import { HOME, LAWN, World, defs } from "../testing/game";
import type { Box } from "../testing/zones";
import { sweepSpots, throwInto } from "./combat";
import { Draft, ticks } from "./draft";
import { roomBeams, roomsOf } from "./dungeons";
import type { GameContent } from "./lookups";
import { openDungeon } from "./step";
import type { Creature, GameEvent, ZoneState } from "./state";

/**
 * The Ancient Ruins' rules (docs/26-milestone-v0.5-spec.md, 5.6, D-184): turning
 * statues send a sun window's beam to a crystal, the Ruin Sentinel sweeps a line
 * of the floor spot by spot, and any sling rings its shoulder bells.
 */

const Z = GROUND_Z + 1;
const FEET = 2 * GROUND_Z + 2;

function vaultDef(): DungeonDef {
  const found = content.dungeons.find((one) => one.id === "dungeon.sealed_vault");
  if (!found) throw new Error("no Sealed Vault");
  return found;
}
const VAULT = vaultDef();
const ROOMS = roomsOf(VAULT, defs);
const ZONE = VAULT.template;

function room(id: string): PlacedRoom {
  const found = ROOMS.find((one) => one.def.id === id);
  if (!found) throw new Error(`no ${id}`);
  return found;
}

function cellsOf(placed: PlacedRoom, char: string): [number, number][] {
  const out: [number, number][] = [];
  placed.def.rows.forEach((row, y) =>
    [...row].forEach((one, x) => {
      if (one === char) out.push([placed.x + x, placed.y + y]);
    }),
  );
  return out;
}

const zoneOf = (world: World): ZoneState => {
  const zone = world.state.zones[ZONE];
  if (!zone) throw new Error("no Ruins");
  return zone;
};
const look = (world: World, x: number, y: number) =>
  zoneOf(world).tileEntities.get(`${x},${y},${Z}`)?.state.fixture?.look ?? null;

/** The Ruins opened, with Ada standing at a cell. */
function ruins(x: number, y: number): World {
  const world = World.of([LAWN], []);
  const back = { zoneId: HOME, x: 0.5, y: 0.5, h: FEET };
  world.state = openDungeon(world.state, VAULT, { content, balance }, back);
  world.join("ada", 0.5, 0.5);
  world.patch("ada", {
    zoneId: ZONE,
    body: { ...world.player("ada").body, x: x + 0.5, y: y + 0.5, h: FEET },
  });
  const awake = { ...zoneOf(world) };
  delete awake.pausedAt;
  world.state = { ...world.state, zones: { ...world.state.zones, [ZONE]: awake } };
  return world;
}

const solved = (world: World, id: string) => zoneOf(world).dungeon?.solved.includes(id) ?? false;

describe("turning statues and the sun window's beam (5.6, D-184)", () => {
  const GARDEN = room("room.ruins_statue_garden");
  const STATUES = cellsOf(GARDEN, "Q");
  const CRYSTALS = cellsOf(GARDEN, "K");

  /** Ada beside the garden's west statue. */
  function garden(): World {
    const [sx, sy] = STATUES[0] ?? [0, 0];
    const world = ruins(sx, sy + 1);
    world.tick(1);
    return world;
  }

  const turn = (world: World, x: number, y: number) =>
    world.act("ada", { type: "interact", verb: "activate", x, y, z: Z });

  test("the garden has two statues and a crystal, and starts unlit", () => {
    expect(STATUES).toHaveLength(2);
    expect(CRYSTALS).toHaveLength(1);
    const world = garden();
    const [cx, cy] = CRYSTALS[0] ?? [0, 0];
    expect(look(world, cx, cy)).toBe(null);
    expect(solved(world, GARDEN.def.id)).toBe(false);
  });

  test("a statue turns a quarter clockwise each use, back to north after four", () => {
    const world = garden();
    const [sx, sy] = STATUES[0] ?? [0, 0];
    const seen: (string | null)[] = [];
    for (let n = 0; n < 4; n++) {
      expect(turn(world, sx, sy)).toBeUndefined();
      seen.push(look(world, sx, sy));
    }
    // Solved on the first turn, the statue still turns after.
    expect(seen).toEqual(["e", "s", "w", null]);
  });

  test("turning the west statue east sends the beam on to the crystal, and the garden is solved", () => {
    const world = garden();
    const [sx, sy] = STATUES[0] ?? [0, 0];
    const [cx, cy] = CRYSTALS[0] ?? [0, 0];
    expect(turn(world, sx, sy)).toBeUndefined();
    world.tick(1);
    expect(look(world, cx, cy)).toBe("lit");
    expect(solved(world, GARDEN.def.id)).toBe(true);
    const draft = new Draft(world.state, world.ctx, world.state.tick);
    const zone = draft.zone(ZONE);
    if (!zone) throw new Error("no Ruins");
    const beams = roomBeams(draft, zone, GARDEN);
    expect(beams.some((one) => one.lit?.[0] === cx && one.lit[1] === cy)).toBe(true);
  });

  test("lighting the sealed cell frees Fennick for good, and he comes home on its flag", () => {
    const cell = room("room.deep_sealed_cell");
    const world = ruins(cell.x + 1, cell.y + 5);
    world.tick(1);
    // Every statue turned until both crystals are lit, one quarter at a time.
    const statues = cellsOf(cell, "Q");
    const crystals = cellsOf(cell, "K");
    const lit = () => crystals.every(([x, y]) => look(world, x, y) === "lit");
    const turns = statues.map(() => 0);
    for (let tries = 0; tries < 256 && !solved(world, cell.def.id); tries++) {
      // Count through every facing of every statue, like an odometer.
      let i = 0;
      for (; i < statues.length; i++) {
        const [sx, sy] = statues[i] ?? [0, 0];
        world.patch("ada", { body: { ...world.player("ada").body, x: sx + 0.5, y: sy + 1.5 } });
        expect(turn(world, sx, sy)).toBeUndefined();
        turns[i] = ((turns[i] ?? 0) + 1) % 4;
        if (turns[i] !== 0) break;
      }
      world.tick(1);
    }
    expect(lit()).toBe(true);
    expect(solved(world, cell.def.id)).toBe(true);
    expect(world.state.flags["freed.villager.fennick"]).toBe(true);
  });

  test("the sealed cell's two crystals need both windows' beams", () => {
    const cell = room("room.deep_sealed_cell");
    expect(cellsOf(cell, "I")).toHaveLength(2);
    expect(cellsOf(cell, "K")).toHaveLength(2);
    const world = ruins(cell.x + 1, cell.y + 5);
    world.tick(1);
    expect(solved(world, cell.def.id)).toBe(false);
  });
});

/** Luck that never crits. */
const steady: Rng = {
  next: () => 0.5,
  int: (min) => min,
  chance: () => false,
  pick: (items) => {
    const [first] = items;
    if (first === undefined) throw new Error("empty pick");
    return first;
  },
  state: 1,
};

const SWEEP: CreatureAttackDef = {
  kind: "sweep",
  windupSec: 2,
  cooldownSec: 60,
  range: 8,
  damage: 10,
  radius: 1,
  count: 4,
  weakTo: "item.seed_sling",
  dizzySec: 4,
  dizzyDamageMul: 1.5,
};
const SWEEPER: CreatureDef = {
  id: "creature.t_sweeper",
  name: "creature.ruin_sentinel.name",
  health: 100,
  defense: 0,
  speed: 0,
  size: [1, 1],
  behavior: "boss",
  attacks: [SWEEP],
  drops: { rolls: [] },
  xp: { skill: "skill.combat", amount: 1 },
  sprite: "creature.ruin_sentinel",
  tags: [],
};
const FIELD: Box = { block: "block.grass", from: [-12, -12, 8], to: [12, 12, 8] };
const TEST_CONTENT: GameContent = { ...content, creatures: [...content.creatures, SWEEPER] };

const of = <T extends GameEvent["type"]>(world: World, type: T) =>
  world.events.filter((event): event is Extract<GameEvent, { type: T }> => event.type === type);

function creatureOf(world: World): Creature {
  const found = world.state.zones[HOME]?.combat?.creatures.find((one) => one.def === SWEEPER.id);
  if (!found) throw new Error("no sweeper");
  return found;
}

/** A sweeper at the middle of a meadow and Ada south of it, its sweep begun. */
function sweeping(): World {
  const world = World.of([FIELD], [], { content: TEST_CONTENT, rng: steady });
  const home = world.state.zones[HOME];
  if (!home) throw new Error("no home");
  world.state = {
    ...world.state,
    zones: { ...world.state.zones, [HOME]: { ...home, template: "zone.meadow_shelf" } },
  };
  world.join("ada", 0.5, 4.5);
  const reject = world.step({
    type: "spawnCreature",
    zoneId: HOME,
    creature: SWEEPER.id,
    x: 0.5,
    y: 0.5,
    h: 18,
  });
  if (reject) throw new Error(`spawn refused: ${reject}`);
  world.ticksUntil(() => of(world, "telegraph").length > 0, 50);
  return world;
}

const throwing = (world: World, item: string): boolean => {
  const draft = new Draft(world.state, world.ctx, world.state.tick);
  const zone = draft.zone(HOME);
  if (!zone) throw new Error("no home");
  const hit = throwInto(draft, zone, creatureOf(world).id, item);
  world.state = draft.finish();
  world.events.push(...draft.out);
  return hit;
};

describe("the Ruin Sentinel's sweep (5.6, D-184)", () => {
  test("the sweep's spots lie evenly along the line out to its range", () => {
    const spots = sweepSpots({ x: 0, y: 0 }, { x: 0, y: 5 }, SWEEP);
    expect(spots).toHaveLength(4);
    expect(spots.map((one) => one.y)).toEqual([2, 4, 6, 8]);
    for (const one of spots) expect(one.x).toBeCloseTo(0);
  });

  test("each spot is telegraphed, and the line hurts whoever stands on it", () => {
    const world = sweeping();
    const rings = of(world, "telegraph");
    expect(rings).toHaveLength(4);
    const health = world.player("ada").health;
    world.tick(ticks(SWEEP.windupSec) + 1);
    expect(world.player("ada").health).toBeLessThan(health);
  });

  test("standing off the line, nobody is hurt", () => {
    const world = sweeping();
    world.patch("ada", { body: { ...world.player("ada").body, x: 6.5, y: -6.5 } });
    const health = world.player("ada").health;
    world.tick(ticks(SWEEP.windupSec) + 1);
    expect(world.player("ada").health).toBe(health);
  });

  test("a seed rung off its bell while it winds up leaves it dizzy, and the sweep never lands", () => {
    const world = sweeping();
    expect(throwing(world, "item.stick")).toBe(false);
    expect(throwing(world, "item.seed_sling")).toBe(true);
    expect(creatureOf(world)).toMatchObject({ windup: null, opening: null, dizzyMul: 1.5 });
    const health = world.player("ada").health;
    world.tick(ticks(SWEEP.windupSec) + 1);
    expect(world.player("ada").health).toBe(health);
  });

  test("any sling does what the Seed Sling does", () => {
    expect(throwing(sweeping(), "item.clockwork_sling")).toBe(true);
    expect(throwing(sweeping(), "item.spore_puffer")).toBe(true);
  });
});

describe("the ruin seal (D-184)", () => {
  /** How long Ada's tome ward lasts, with or without the seal. */
  function ward(seal: boolean): number {
    const world = World.of([FIELD], [], { content: TEST_CONTENT, rng: steady });
    const home = world.state.zones[HOME];
    if (!home) throw new Error("no home");
    world.state = {
      ...world.state,
      zones: { ...world.state.zones, [HOME]: { ...home, template: "zone.meadow_shelf" } },
    };
    world.join("ada", 0.5, 2.5);
    world.patch("ada", {
      weapons: [{ item: "item.ruin_tome", count: 1 }, null, null],
      accessories: seal ? [{ item: "item.ruin_seal", count: 1 }, null, null] : [null, null, null],
    });
    world.step({
      type: "spawnCreature",
      zoneId: HOME,
      creature: SWEEPER.id,
      x: 0.5,
      y: 0.5,
      h: 18,
    });
    let length = 0;
    world.ticksUntil(() => {
      const shield = world.state.zones[HOME]?.combat?.lasting.find(
        (one) => one.pattern === "shield",
      );
      if (shield) length = shield.untilTick - world.state.tick;
      return shield !== undefined;
    }, 200);
    return length;
  }

  test("a shield holds half again as long with the seal on", () => {
    const plain = ward(false);
    expect(plain).toBeGreaterThan(0);
    expect(ward(true)).toBeCloseTo(plain * 1.5, -1);
  });
});

describe("buried treasure (D-186)", () => {
  const ISLAND = "island.ancient_ruins";
  const MAP = "item.treasure_map_ancient_ruins";
  const def = content.islands.find((one) => one.id === ISLAND);
  if (!def?.treasure) throw new Error("the Ruins bury nothing");
  const SEED = 5;
  const [tx, ty] = def.treasure.cells[SEED % def.treasure.cells.length] ?? [0, 0];

  /** Ada on the Ruins beside the buried spot, with the map and a shovel. */
  function digging(): World {
    const world = ruins(tx + 1, ty);
    const zone = zoneOf(world);
    world.state = {
      ...world.state,
      islands: {
        [ISLAND]: { seed: SEED, waystone: false, bossSoothed: false, found: [] },
      },
      zones: { ...world.state.zones, [ZONE]: { ...zone, island: ISLAND } },
    };
    world.patch("ada", {
      inventory: [
        { item: "item.stone_shovel", count: 1 },
        { item: MAP, count: 1 },
      ],
      selected: 0,
    });
    return world;
  }
  const dig = (world: World, x: number, y: number) =>
    world.act("ada", { type: "interact", verb: "dig", x, y, z: GROUND_Z });
  const found = (world: World) => world.state.islands[ISLAND]?.found ?? [];

  test("nothing is dug up before the map is read", () => {
    const world = digging();
    expect(dig(world, tx, ty)).toBe("wrong_target");
  });

  test("the map, read on its island, marks the spot; a shovel there digs up the chest once", () => {
    const world = digging();
    expect(world.act("ada", { type: "useItem", slot: 1 })).toBeUndefined();
    expect(world.has("ada", MAP)).toBe(0);
    expect(found(world)).toContain("treasure:map");
    expect(dig(world, tx + 1, ty)).toBe("wrong_target");
    expect(dig(world, tx, ty)).toBeUndefined();
    expect(world.has("ada", "item.satchel_rare")).toBe(1);
    expect(found(world)).toContain("treasure:dug");
    expect(world.state.counters["buried"]).toBe(1);
    expect(dig(world, tx, ty)).toBe("wrong_target");
  });

  test("a map read on another island, or with no shovel, does nothing", () => {
    const world = digging();
    world.patch("ada", {
      inventory: [
        { item: "item.twig", count: 1 },
        { item: "item.treasure_map_dune_atoll", count: 1 },
      ],
    });
    expect(world.act("ada", { type: "useItem", slot: 1 })).toBe("wrong_target");
    expect(dig(world, tx, ty)).toBe("missing");
  });
});

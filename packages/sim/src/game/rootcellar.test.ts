import {
  balance,
  content,
  GROUND_Z,
  type CreatureDef,
  type DungeonDef,
  type PlacedRoom,
} from "@azalea/content";
import { describe, expect, test } from "vitest";
import type { Rng } from "../rng";
import { HOME, LAWN, World, defs, type WorldOptions } from "../testing/game";
import { blockAt } from "../world/grid";
import type { ItemStack } from "../world/tileEntities";
import { Draft, ticks } from "./draft";
import { roomsOf } from "./dungeons";
import { canSee, lightOf } from "./light";
import type { GameContent } from "./lookups";
import { openDungeon } from "./step";
import type { Creature, GameEvent, ZoneState } from "./state";

/**
 * The Rootcellar's rules (docs/25-milestone-v0.4-spec.md, 5.11 and 5.12,
 * D-142): the Ember Lantern, braziers, glowing moss, the vine, dark rooms,
 * Old Mossback's moss armor and the four accessories that change a stat.
 */

const ZONE = "zone.mosswood";
const Z = GROUND_Z + 1;
const FEET = 2 * GROUND_Z + 2;
const LANTERN = "item.ember_lantern";
const PLANK = "te.gangplank";
const HOME_PLANK = [3, 1, Z] as const;

function rootcellarDef(): DungeonDef {
  const found = content.dungeons.find((one) => one.id === "dungeon.rootcellar");
  if (!found) throw new Error("no Rootcellar");
  return found;
}
const ROOTCELLAR = rootcellarDef();
const ROOMS = roomsOf(ROOTCELLAR, defs);

function room(id: string): PlacedRoom {
  const found = ROOMS.find((one) => one.def.id === id);
  if (!found) throw new Error(`no ${id}`);
  return found;
}

/** Every cell of a room drawn with a character, in zone cells. */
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
  if (!zone) throw new Error("no Mosswood");
  return zone;
};
const look = (world: World, x: number, y: number) =>
  zoneOf(world).tileEntities.get(`${x},${y},${Z}`)?.state.fixture?.look ?? null;
const blockIdAt = (world: World, x: number, y: number) =>
  defs.blockTable.idOf(blockAt(zoneOf(world).grid, x, y, GROUND_Z));
const of = (world: World, type: GameEvent["type"]) =>
  world.events.filter((event) => event.type === type);

/** Home with a gangplank to Mosswood, and Ada walked over it. */
function rootcellar(): World {
  const world = World.of([LAWN], [{ def: PLANK, at: HOME_PLANK }]);
  const back = { zoneId: HOME, x: 4.5, y: 1.5, h: FEET };
  world.state = openDungeon(world.state, ROOTCELLAR, { content, balance }, back);
  const home = world.zone;
  const key = HOME_PLANK.join(",");
  const plank = home.tileEntities.get(key);
  if (!plank) throw new Error("no plank");
  const tileEntities = new Map(home.tileEntities);
  tileEntities.set(key, {
    ...plank,
    state: { ...plank.state, link: { to: { zoneId: ZONE, ...zoneOf(world).spawn } } },
  });
  world.state = {
    ...world.state,
    zones: { ...world.state.zones, [HOME]: { ...home, tileEntities } },
  };
  world.join("ada", 2.5, 1.5);
  const [x, y, z] = HOME_PLANK;
  expect(world.act("ada", { type: "interact", verb: "travel", x, y, z })).toBeUndefined();
  return world;
}

function put(world: World, x: number, y: number, aim: { dx: number; dy: number }): void {
  const player = world.player("ada");
  world.patch("ada", { body: { ...player.body, x, y, h: FEET }, aim });
}

/** Puts one of an item in Ada's first slot, in her hand. */
function holding(world: World, item: string): void {
  const inventory = [...world.player("ada").inventory];
  inventory[0] = { item, count: 1 };
  world.patch("ada", { inventory, selected: 0 });
}

const swing = (world: World) => world.act("ada", { type: "useItem", slot: 0 });
const activate = (world: World, x: number, y: number) =>
  world.act("ada", { type: "interact", verb: "activate", x, y, z: Z });

/** Lights (or wakes) a piece from the cell west of it, or east when west is taken. */
function flame(world: World, x: number, y: number): void {
  const west = !zoneOf(world).tileEntities.has(`${x - 1},${y},${Z}`);
  put(world, west ? x - 0.5 : x + 1.5, y + 0.5, { dx: west ? 1 : -1, dy: 0 });
  expect(swing(world)).toBeUndefined();
}

describe("the Ember Lantern (5.12)", () => {
  test("it lights the greenhouse braziers one by one, and with all lit the puzzle is solved", () => {
    const world = rootcellar();
    holding(world, LANTERN);
    const greenhouse = room("room.mosswood_greenhouse");
    const braziers = cellsOf(greenhouse, "E");
    expect(braziers.length).toBeGreaterThan(1);
    world.events = [];
    braziers.forEach(([x, y], i) => {
      expect(of(world, "puzzleSolved")).toHaveLength(0);
      flame(world, x, y);
      expect(look(world, x, y)).toBe("lit");
      expect(of(world, "slung")[i]).toMatchObject({ tool: "lantern", hit: "brazier" });
    });
    expect(of(world, "puzzleSolved")).toEqual([
      { type: "puzzleSolved", zoneId: ZONE, room: "room.mosswood_greenhouse" },
    ]);
    // Nothing was used up.
    expect(world.has("ada", LANTERN)).toBe(1);
  });

  test("it wakes every patch of moss on the moss walk, which opens its door", () => {
    const world = rootcellar();
    holding(world, LANTERN);
    const walk = room("room.hearth_moss_walk");
    world.events = [];
    for (const [x, y] of cellsOf(walk, "K")) {
      flame(world, x, y);
      expect(look(world, x, y)).toBe("awake");
    }
    expect(of(world, "puzzleSolved")).toEqual([
      { type: "puzzleSolved", zoneId: ZONE, room: "room.hearth_moss_walk" },
    ]);
  });

  test("a flame out of reach or behind a wall lights nothing, and a lit brazier stays lit", () => {
    const world = rootcellar();
    holding(world, LANTERN);
    const [first] = cellsOf(room("room.mosswood_greenhouse"), "E");
    if (!first) throw new Error("no brazier");
    const [x, y] = first;
    put(world, x - 6.5, y + 0.5, { dx: 1, dy: 0 });
    world.events = [];
    swing(world);
    expect(look(world, x, y)).toBeNull();
    flame(world, x, y);
    flame(world, x, y);
    expect(look(world, x, y)).toBe("lit");
    expect(of(world, "slung").at(-1)).toMatchObject({ hit: null });
  });
});

describe("the vine of the Hearth Below (5.12)", () => {
  test("the room's seed planted in the root climbs over the gap and opens the way", () => {
    const world = rootcellar();
    const gap = room("room.hearth_vine_gap");
    const [root] = cellsOf(gap, "O");
    if (!root) throw new Error("no root");
    const [x, y] = root;
    const seed = gap.def.puzzle?.gives?.[0]?.item;
    if (!seed) throw new Error("no seed");

    // The Seed Sling does not grow a vine.
    holding(world, "item.seed_sling");
    put(world, x - 0.5, y + 0.5, { dx: 1, dy: 0 });
    expect(swing(world)).toBeUndefined();
    expect(look(world, x, y)).toBeNull();
    // Nor does an empty hand.
    world.patch("ada", { inventory: world.player("ada").inventory.map(() => null) });
    expect(activate(world, x, y)).toBe("wrong_target");

    holding(world, seed);
    world.events = [];
    expect(activate(world, x, y)).toBeUndefined();
    expect(look(world, x, y)).toBe("grown");
    expect(world.has("ada", seed)).toBe(0);
    for (const cx of [x + 1, x + 2, x + 3]) expect(blockIdAt(world, cx, y)).toBe("block.leaf_pad");
    expect(blockIdAt(world, x + 4, y)).not.toBe("block.leaf_pad");
    expect(of(world, "puzzleSolved")).toEqual([
      { type: "puzzleSolved", zoneId: ZONE, room: "room.hearth_vine_gap" },
    ]);
    // Across the vine, the chest that waited for it opens.
    const [chest] = cellsOf(gap, "C");
    if (!chest) throw new Error("no chest");
    put(world, chest[0] - 0.5, chest[1] + 0.5, { dx: 1, dy: 0 });
    expect(activate(world, chest[0], chest[1])).toBeUndefined();
    expect(world.has("ada", "item.little_almanac")).toBe(1);
    // A second seed does nothing more.
    holding(world, seed);
    expect(activate(world, x, y)).toBe("not_allowed");
  });
});

describe("the dark (5.12)", () => {
  const found = ROOMS.find((one) => one.def.dark && one.def.puzzle?.kind === "braziers");
  if (!found) throw new Error("no dark brazier room");
  const dark: PlacedRoom = found;

  /** A creature four tiles east of Ada in the dark room. */
  function scene(): { world: World; shade: Creature; seen: () => boolean } {
    const world = rootcellar();
    const [x, y] = [dark.x + 3, dark.y + 5];
    put(world, x + 0.5, y + 0.5, { dx: 1, dy: 0 });
    const shade = { x: x + 4.5, y: y + 0.5 } as Creature;
    const seen = () => {
      const draft = new Draft(world.state, world.ctx, world.state.tick);
      const zone = draft.zone(ZONE);
      if (!zone) throw new Error("no zone");
      return canSee(draft, zone, world.player("ada").body, shade);
    };
    return { world, shade, seen };
  }

  test("a creature four tiles off cannot be seen with no light, and can with the lantern held", () => {
    const { world, seen } = scene();
    expect(seen()).toBe(false);
    holding(world, LANTERN);
    const draft = new Draft(world.state, world.ctx, world.state.tick);
    expect(lightOf(draft, world.player("ada"))).toBe(balance.combat.darkSight + 4);
    expect(seen()).toBe(true);
  });

  test("a brazier lit in the room lights all of it, and a glow bead adds to a character's light", () => {
    const { world, seen } = scene();
    world.patch("ada", { accessories: [{ item: "item.glow_bead", count: 1 }, null, null] });
    const draft = new Draft(world.state, world.ctx, world.state.tick);
    expect(lightOf(draft, world.player("ada"))).toBe(balance.combat.darkSight + 2);
    expect(seen()).toBe(true);
    world.patch("ada", { accessories: [null, null, null] });
    expect(seen()).toBe(false);
    holding(world, LANTERN);
    const [brazier] = cellsOf(dark, "E");
    if (!brazier) throw new Error("no brazier");
    flame(world, brazier[0], brazier[1]);
    world.patch("ada", { inventory: world.player("ada").inventory.map(() => null) });
    put(world, dark.x + 3.5, dark.y + 5.5, { dx: 1, dy: 0 });
    expect(seen()).toBe(true);
  });
});

// Old Mossback and the accessories, in a grass field that fights.

const FIELD = { block: "block.grass", from: [-10, -10, 8], to: [10, 10, 8] } as const;
const ARMORED = "creature.t_armored";
const EMBER = "creature.t_ember";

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

const target: CreatureDef = {
  id: ARMORED,
  name: "creature.puffbun.name",
  health: 1000,
  defense: 0,
  speed: 0,
  size: [1, 1],
  behavior: "rooted",
  attacks: [],
  armor: { mul: 0.5, unlessOn: "moss" },
  drops: { rolls: [] },
  xp: { skill: "skill.combat", amount: 1 },
  sprite: "creature.puffbun",
  tags: [],
};
const ember: CreatureDef = {
  ...target,
  id: EMBER,
  armor: undefined,
  attacks: [
    {
      kind: "slam",
      windupSec: 0.5,
      cooldownSec: 2,
      range: 4,
      damage: 1,
      radius: 1.5,
      effect: "status.singed",
    },
  ],
};
const TEST_CONTENT: GameContent = { ...content, creatures: [...content.creatures, target, ember] };

function arena(options: WorldOptions = {}): World {
  const world = World.of([FIELD], [{ def: "te.glow_moss", at: [0, 1, Z] }], {
    content: TEST_CONTENT,
    rng: steady,
    ...options,
  });
  const home = world.state.zones[HOME];
  if (!home) throw new Error("no home");
  world.state = {
    ...world.state,
    zones: { ...world.state.zones, [HOME]: { ...home, template: "zone.meadow_shelf" } },
  };
  world.join("a", 0.5, -1.5);
  return world;
}

function spawn(world: World, creature: string, x: number, y: number): number {
  const before = world.zone.combat?.creatures.length ?? 0;
  const reject = world.step({ type: "spawnCreature", zoneId: HOME, creature, x, y, h: FEET });
  if (reject) throw new Error(`spawn refused: ${reject}`);
  const made = world.zone.combat?.creatures[before];
  if (!made) throw new Error("no creature");
  return made.id;
}

function setMoss(world: World, look: string | null): void {
  const home = world.zone;
  const key = `0,1,${Z}`;
  const moss = home.tileEntities.get(key);
  if (!moss) throw new Error("no moss");
  const tileEntities = new Map(home.tileEntities);
  tileEntities.set(key, { ...moss, state: { ...moss.state, fixture: { look } } });
  world.state = {
    ...world.state,
    zones: { ...world.state.zones, [HOME]: { ...home, tileEntities } },
  };
}

const hitsOn = (events: readonly GameEvent[], id: number) =>
  events.flatMap((event) =>
    event.type === "hit" && event.target.kind === "creature" && event.target.id === id
      ? [event.amount]
      : [],
  );
const own = (item: string): ItemStack => ({ item, count: 1 });

describe("moss armor (Old Mossback, 5.12)", () => {
  test("damage is halved unless the creature stands on awake glowing moss", () => {
    const world = arena();
    world.patch("a", { weapons: [own("item.twig_blade"), null, null] });
    world.patch("a", { body: { ...world.player("a").body, x: 0.5, y: 0.5 } });
    const id = spawn(world, ARMORED, 0.5, 1.5);
    world.events = [];
    world.tick(1);
    // The twig blade's 12, halved.
    expect(hitsOn(world.events, id)).toEqual([6]);
    setMoss(world, "awake");
    world.events = [];
    world.tick(ticks(balance.weaponClass.sword.cooldownSec));
    expect(hitsOn(world.events, id)).toEqual([12]);
  });

  test("Old Mossback's slam tramples the awake moss under him back to sleep", () => {
    const world = arena();
    setMoss(world, "awake");
    spawn(world, "creature.old_mossback", 0.5, 1.5);
    world.events = [];
    world.tick(ticks(3));
    expect(of(world, "telegraph").length).toBeGreaterThan(0);
    expect(world.zone.tileEntities.get(`0,1,${Z}`)?.state.fixture?.look).toBeNull();
  });
});

describe("the Rootcellar's accessories (5.11)", () => {
  test("the Ember pin keeps singed off", () => {
    const singedAfter = (pinned: boolean) => {
      const world = arena();
      if (pinned) world.patch("a", { accessories: [own("item.ember_pin"), null, null] });
      spawn(world, EMBER, 0.5, 0.5);
      world.tick(ticks(1.5));
      expect(world.player("a").health).toBeLessThan(100);
      return world.player("a").statuses.some((one) => one.id === "status.singed");
    };
    expect(singedAfter(false)).toBe(true);
    expect(singedAfter(true)).toBe(false);
  });

  test("the Dew pendant heals 1 a second once no hit has landed for a while", () => {
    const world = arena();
    world.patch("a", { health: 50, accessories: [own("item.dew_pendant"), null, null] });
    world.tick(ticks(balance.combat.regenAfterSec) + ticks(3));
    const health = world.player("a").health;
    expect(health).toBeGreaterThan(50);
    expect(health).toBeLessThanOrEqual(50 + balance.combat.regenAfterSec + 3);
    // Not where nothing fights: home heals by food.
    const home = World.of([FIELD], []);
    home.join("a", 0.5, 0.5);
    home.patch("a", { health: 50, accessories: [own("item.dew_pendant"), null, null] });
    home.tick(ticks(10));
    expect(home.player("a").health).toBe(50);
  });

  test("the Root band cools a roll faster, and every roll counts", () => {
    const rolled = (banded: boolean) => {
      const world = arena();
      if (banded) world.patch("a", { accessories: [own("item.root_band"), null, null] });
      const reject = world.act("a", {
        type: "move",
        input: { dx: 1, dy: 0, dtMs: 50, leap: false, dodge: true },
      });
      expect(reject).toBeUndefined();
      expect(world.state.counters["dodged"]).toBe(1);
      return world.player("a").body.dodgeCooldownMs ?? 0;
    };
    const plain = balance.combat.dodge.cooldownSec * 1000;
    expect(rolled(false)).toBeCloseTo(plain, 0);
    expect(rolled(true)).toBeCloseTo(plain * 0.8, 0);
  });
});

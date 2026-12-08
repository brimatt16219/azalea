import { balance, content, GROUND_Z, type CreatureDef } from "@azalea/content";
import { describe, expect, test } from "vitest";
import type { Rng } from "../rng";
import { HOME, World, type WorldOptions } from "../testing/game";
import type { ItemStack } from "../world/tileEntities";
import { ticks } from "./draft";
import type { GameContent } from "./lookups";
import type { GameEvent } from "./state";

/**
 * The Roost's rules (docs/26-milestone-v0.5-spec.md, 5.12, D-195): the Gust
 * Cloak's glide and the updraft it lands in, the Squall Matron's wingbeat
 * that cover breaks, and armor that falls for a foe in an updraft.
 */

const Z = GROUND_Z + 1;
const FEET = 2 * GROUND_Z + 2;
const FIELD = { block: "block.grass", from: [-10, -10, GROUND_Z], to: [10, 10, GROUND_Z] } as const;
const WINDY = "creature.t_windy";
const GUARDED = "creature.t_guarded";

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

const base: CreatureDef = {
  id: GUARDED,
  name: "creature.puffbun.name",
  health: 1000,
  defense: 0,
  speed: 0,
  size: [1, 1],
  behavior: "rooted",
  attacks: [],
  armor: { mul: 0.5, unlessFoe: "status.updraft" },
  drops: { rolls: [] },
  xp: { skill: "skill.combat", amount: 1 },
  sprite: "creature.puffbun",
  tags: [],
};
const windy: CreatureDef = {
  ...base,
  id: WINDY,
  armor: undefined,
  attacks: [
    {
      kind: "wingbeat",
      windupSec: 0.5,
      cooldownSec: 5,
      range: 4,
      damage: 5,
      radius: 3,
      effect: "push",
      pushTiles: 2,
    },
  ],
};
const CLOAK = {
  id: "item.gust_cloak",
  name: "item.gust_cloak.name",
  description: "item.gust_cloak.desc",
  maxStack: 1,
  sprite: "item.gust_cloak",
  tags: ["accessory"],
  accessory: { effects: [{ stat: "glide" as const, op: "add" as const, value: 4 }] },
};
// The cloak joins the item list with the Storm Reef's map (20b).
const TEST_CONTENT: GameContent = {
  ...content,
  items: [...content.items, CLOAK],
  creatures: [...content.creatures, base, windy],
};

function arena(
  blocks: { block: string; from: readonly [number, number, number] }[] = [],
  options: WorldOptions = {},
) {
  const world = World.of([FIELD, ...blocks], [], {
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
  world.join("a", 0.5, 2.5);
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

const own = (item: string): ItemStack => ({ item, count: 1 });
const hitsOn = (events: readonly GameEvent[], id: number) =>
  events.flatMap((event) =>
    event.type === "hit" && event.target.kind === "creature" && event.target.id === id
      ? [event.amount]
      : [],
  );

describe("the Squall Matron's wingbeat (5.12, D-195)", () => {
  test("hits every foe around it and shoves them away, never over an edge", () => {
    const world = arena();
    spawn(world, WINDY, 0.5, 0.5);
    world.tick(ticks(1));
    const player = world.player("a");
    expect(player.health).toBeLessThan(100);
    expect(player.body.y).toBeGreaterThan(3.5);
    expect(player.body.fallMs).toBe(0);
  });

  test("a block of cover between breaks the wind", () => {
    const world = arena([{ block: "block.cobblestone", from: [0, 1, Z] }]);
    spawn(world, WINDY, 0.5, 0.5);
    world.tick(ticks(1));
    const player = world.player("a");
    expect(player.health).toBe(100);
    expect(player.body.y).toBeCloseTo(2.5, 6);
  });

  test("at the island's edge the shove stops where the ground ends", () => {
    const world = arena();
    world.patch("a", { body: { ...world.player("a").body, x: 0.5, y: 9.5 } });
    spawn(world, WINDY, 0.5, 7.5);
    world.tick(ticks(1));
    const player = world.player("a");
    expect(player.body.fallMs).toBe(0);
    expect(player.body.y).toBeLessThan(11);
  });
});

describe("the Gust Cloak and the updraft (5.12, D-195)", () => {
  test("a glide over the gap lands in an updraft", () => {
    const world = World.of(
      [FIELD, { block: "block.grass", from: [14, -2, GROUND_Z], to: [18, 2, GROUND_Z] }],
      [],
      { content: TEST_CONTENT },
    );
    world.join("a", 9.6, 0.5);
    world.patch("a", { accessories: [own("item.gust_cloak"), null, null] });
    for (let i = 0; i < 40; i++) {
      const reject = world.act("a", {
        type: "move",
        input: { dx: 1, dy: 0, dtMs: 50, leap: false },
      });
      expect(reject).toBeUndefined();
    }
    const player = world.player("a");
    expect(player.body.x).toBeGreaterThan(14);
    expect(player.body.fallMs).toBe(0);
    expect(player.statuses.some((one) => one.id === "status.updraft")).toBe(true);
  });

  test("armor that falls for a foe in an updraft takes the whole hit", () => {
    const world = arena();
    world.patch("a", { weapons: [own("item.twig_blade"), null, null] });
    world.patch("a", { body: { ...world.player("a").body, x: 0.5, y: 0.5 } });
    const id = spawn(world, GUARDED, 0.5, 1.5);
    world.events = [];
    world.tick(1);
    expect(hitsOn(world.events, id)).toEqual([6]);
    const updraft = {
      id: "status.updraft",
      sinceTick: world.state.tick,
      untilTick: world.state.tick + 1000,
    };
    world.patch("a", { statuses: [updraft] });
    world.events = [];
    world.tick(ticks(balance.weaponClass.sword.cooldownSec));
    expect(hitsOn(world.events, id)).toEqual([12]);
  });
});

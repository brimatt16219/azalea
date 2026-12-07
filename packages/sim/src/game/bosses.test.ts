import { balance, content, type CreatureAttackDef, type CreatureDef } from "@azalea/content";
import { describe, expect, test } from "vitest";
import type { Rng } from "../rng";
import { HOME, World, type WorldOptions } from "../testing/game";
import type { Box } from "../testing/zones";
import { throwInto } from "./combat";
import { Draft, ticks } from "./draft";
import type { GameContent } from "./lookups";
import type { Creature, GameEvent } from "./state";

/** Boss rules (docs/25-milestone-v0.4-spec.md, 5.12 and 6.8, acceptance test 161). */

const FIELD: Box = { block: "block.grass", from: [-10, -10, 8], to: [10, 10, 8] };

/** Luck that never crits, so a hit is exactly the formula. */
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

function boss(name: string, attacks: CreatureAttackDef[]): CreatureDef {
  return {
    id: `creature.t_${name}`,
    name: "creature.great_puffbun.name",
    health: 100,
    defense: 0,
    speed: 0,
    size: [1, 1],
    behavior: "boss",
    attacks,
    drops: { rolls: [] },
    xp: { skill: "skill.combat", amount: 1 },
    sprite: "creature.puffbun",
    tags: [],
  };
}

const BUMP: CreatureAttackDef = {
  kind: "bump",
  windupSec: 1,
  cooldownSec: 5,
  range: 1,
  damage: 10,
};
const BOSS = boss("boss", [BUMP]);
const YAWNER = boss("yawner", [
  {
    kind: "yawn",
    windupSec: 1.5,
    cooldownSec: 9,
    range: 0,
    damage: 0,
    weakTo: "item.pebble",
    dizzySec: 4,
    dizzyDamageMul: 2,
  },
]);
const ROLLER = boss("roller", [
  {
    kind: "roll",
    windupSec: 1,
    cooldownSec: 60,
    range: 30,
    damage: 12,
    count: 3,
    thenDizzySec: 3,
  },
]);

const TEST_CONTENT: GameContent = {
  ...content,
  creatures: [...content.creatures, BOSS, YAWNER, ROLLER],
};

function arena(boxes: Box[] = [FIELD], options: WorldOptions = {}): World {
  const world = World.of(boxes, [], { content: TEST_CONTENT, rng: steady, ...options });
  const home = world.state.zones[HOME];
  if (!home) throw new Error("no home");
  world.state = {
    ...world.state,
    zones: { ...world.state.zones, [HOME]: { ...home, template: "zone.meadow_shelf" } },
  };
  return world;
}

function spawn(world: World, creature: string, x: number, y: number): number {
  const reject = world.step({ type: "spawnCreature", zoneId: HOME, creature, x, y, h: 18 });
  if (reject) throw new Error(`spawn refused: ${reject}`);
  const made = creaturesOf(world).at(-1);
  if (!made) throw new Error("no creature");
  return made.id;
}

function creaturesOf(world: World): readonly Creature[] {
  return world.state.zones[HOME]?.combat?.creatures ?? [];
}

function creature(world: World, id: number): Creature {
  const found = creaturesOf(world).find((one) => one.id === id);
  if (!found) throw new Error(`no creature ${id}`);
  return found;
}

/** Sets a creature's numbers directly. */
function patchCreature(world: World, id: number, change: Partial<Creature>): void {
  const zone = world.state.zones[HOME];
  if (!zone?.combat) throw new Error("no fight");
  const creatures = zone.combat.creatures.map((one) =>
    one.id === id ? { ...one, ...change } : one,
  );
  world.state = {
    ...world.state,
    zones: { ...world.state.zones, [HOME]: { ...zone, combat: { ...zone.combat, creatures } } },
  };
}

const of = <T extends GameEvent["type"]>(world: World, type: T) =>
  world.events.filter((event): event is Extract<GameEvent, { type: T }> => event.type === type);

describe("boss scaling and Assist (test 161)", () => {
  test("a boss's health follows the players in its zone, and keeps how hurt it is", () => {
    const world = arena().join("a", 0.5, 5.5);
    const id = spawn(world, BOSS.id, 0.5, 0.5);
    expect(creature(world, id)).toMatchObject({ health: 100, maxHealth: 100 });
    world.join("b", 1.5, 5.5).tick(1);
    // One more player: 60 percent more.
    expect(creature(world, id)).toMatchObject({ health: 160, maxHealth: 160 });
    patchCreature(world, id, { health: 80 });
    world.step({ type: "leave", profileId: "b" });
    world.tick(1);
    expect(creature(world, id)).toMatchObject({ health: 50, maxHealth: 100 });
  });

  test("Assist halves a boss's damage and stretches its wind-ups; other creatures are as they were", () => {
    const bite = (assist: boolean, id: string) => {
      const world = arena().join("a", 0.5, 1.5);
      if (assist) expect(world.act("a", { type: "setAssist", on: true })).toBeUndefined();
      spawn(world, id, 0.5, 0.5);
      world.events = [];
      world.tick(1);
      const [telegraph] = of(world, "telegraph");
      if (!telegraph) throw new Error("no telegraph");
      const windup = telegraph.landsAtTick - world.state.tick;
      world.ticksUntil(() => world.player("a").health < 100, 200);
      return { windup, damage: 100 - world.player("a").health };
    };
    expect(bite(false, BOSS.id)).toEqual({ windup: ticks(1), damage: 10 });
    expect(bite(true, BOSS.id)).toEqual({
      windup: ticks(1 * balance.combat.assist.windupMul),
      damage: 10 * balance.combat.assist.damageMul,
    });
    // A snapdragon is no boss: its bite is the same either way.
    expect(bite(true, "creature.snapdragon")).toEqual(bite(false, "creature.snapdragon"));
  });

  test("Assist is a world setting: told to everyone, kept in the state", () => {
    const world = arena().join("a", 0.5, 1.5);
    world.act("a", { type: "setAssist", on: true });
    expect(world.state.assist).toBe(true);
    expect(of(world, "assist")).toEqual([{ type: "assist", on: true }]);
    world.act("a", { type: "setAssist", on: true });
    expect(of(world, "assist")).toHaveLength(1);
    world.act("a", { type: "setAssist", on: false });
    expect(world.state.assist).toBe(false);
  });
});

describe("the yawn and dizzy (5.12)", () => {
  /** A yawner a step from the player, its yawn begun. */
  function yawning() {
    const world = arena().join("a", 0.5, 3.5);
    const id = spawn(world, YAWNER.id, 0.5, 0.5);
    world.ticksUntil(() => of(world, "telegraph").length > 0, 50);
    return { world, id };
  }

  const throwing = (world: World, id: number, item: string): boolean => {
    const draft = new Draft(world.state, world.ctx, world.state.tick);
    const zone = draft.zone(HOME);
    if (!zone) throw new Error("no home");
    const hit = throwInto(draft, zone, id, item);
    world.state = draft.finish();
    world.events.push(...draft.out);
    return hit;
  };

  test("what it is weak to, thrown in during the yawn, leaves it dizzy", () => {
    const { world, id } = yawning();
    expect(of(world, "telegraph")[0]).toMatchObject({ attack: "yawn" });
    expect(throwing(world, id, "item.stick")).toBe(false);
    expect(throwing(world, id, "item.pebble")).toBe(true);
    const until = world.state.tick + ticks(4);
    expect(of(world, "dizzy")).toEqual([
      { type: "dizzy", zoneId: HOME, creature: id, untilTick: until },
    ]);
    expect(creature(world, id)).toMatchObject({ windup: null, opening: null, dizzyMul: 2 });
    // Dizzy, it does nothing at all.
    world.events = [];
    world.tick(ticks(4) - 1);
    expect(of(world, "telegraph")).toEqual([]);
  });

  test("the opening closes a moment after the yawn ends", () => {
    const { world, id } = yawning();
    world.tick(ticks(1.5 + balance.combat.yawnSec) + 1);
    expect(throwing(world, id, "item.pebble")).toBe(false);
  });

  test("a dizzy creature takes its multiplier of every hit", () => {
    const world = arena()
      .join("a", 0.5, 1.5)
      .patch("a", {
        weapons: [{ item: "item.twig_blade", count: 1 }, null, null],
      });
    // South of the player, where a slash goes first.
    const id = spawn(world, BOSS.id, 0.5, 2.5);
    patchCreature(world, id, { dizzyUntilTick: 1e9, dizzyMul: 2 });
    world.events = [];
    world.tick(1);
    // Twig blade: 12, doubled.
    expect(of(world, "hit").filter((hit) => hit.target.kind === "creature")[0]).toMatchObject({
      amount: 24,
    });
  });
});

describe("the roll (5.12)", () => {
  /** A walled pen 10 tiles wide, with a roller at one end and the player at the other. */
  test("it rolls leg after leg off the walls, hits each player once, then sits dizzy", () => {
    const walls: Box[] = [
      { block: "block.grass", from: [0, 0, 8], to: [10, 4, 8] },
      { block: "block.cobblestone", from: [-1, -1, 9], to: [11, -1, 9] },
      { block: "block.cobblestone", from: [-1, 5, 9], to: [11, 5, 9] },
      { block: "block.cobblestone", from: [-1, 0, 9], to: [-1, 4, 9] },
      { block: "block.cobblestone", from: [11, 0, 9], to: [11, 4, 9] },
    ];
    const world = arena(walls).join("a", 8.5, 2.5);
    const id = spawn(world, ROLLER.id, 2.5, 2.5);
    world.ticksUntil(() => of(world, "dizzy").length > 0, 100);
    // One hit for the player however often it passed.
    expect(of(world, "hit").filter((hit) => hit.target.kind === "player")).toHaveLength(1);
    const rolled = creature(world, id);
    // Three legs, each to a wall: it ended in the pen, not 90 tiles off.
    expect(rolled.x).toBeGreaterThanOrEqual(0);
    expect(rolled.x).toBeLessThan(11);
    expect(of(world, "dizzy")[0]).toMatchObject({
      creature: id,
      untilTick: world.state.tick + ticks(3),
    });
  });
});

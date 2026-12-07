import { balance } from "@azalea/content";
import { describe, expect, test } from "vitest";
import { HOME, LAWN, World } from "../testing/game";
import { makeZone, type Box } from "../testing/zones";
import type { LinkEnd } from "../world/tileEntities";
import type { Companion, GameEvent, Villager, ZoneState } from "./state";
import { VILLAGER_MOOD, villagerAt } from "./villagers";
import { Draft } from "./draft";

/** Companions (docs/25-milestone-v0.4-spec.md, 6.8, call 40, acceptance test 201). */

const DUNGEON = "zone.t_dungeon";
const PLANK = "te.gangplank";
const BRAM = "villager.bram";
const HEART = balance.villagers.pointsPerHeart;
/** The gangplank on home's lawn, and the one in the dungeon. */
const HOME_PLANK = [3, 1, 9] as const;
const DUNGEON_PLANK = [1, 1, 9] as const;
const MEADOW: Box = { block: "block.grass", from: [-4, -4, 8], to: [12, 8, 8] };

function link(world: World, zoneId: string, at: readonly number[], to: LinkEnd): void {
  const zone = world.state.zones[zoneId];
  const key = at.join(",");
  const entity = zone?.tileEntities.get(key);
  if (!zone || !entity) throw new Error(`no link at ${key} in ${zoneId}`);
  const tileEntities = new Map(zone.tileEntities);
  tileEntities.set(key, { ...entity, state: { ...entity.state, link: { to } } });
  world.state = {
    ...world.state,
    zones: { ...world.state.zones, [zoneId]: { ...zone, tileEntities } },
  };
}

/** Home with Bram on the lawn and a gangplank to a meadow that fights, and Ada by the plank. */
function withDungeon(hearts = 4): World {
  const world = World.of([LAWN], [{ def: PLANK, at: HOME_PLANK }]);
  const dungeon: ZoneState = {
    template: "zone.meadow_shelf",
    ...makeZone([MEADOW], [{ def: PLANK, at: DUNGEON_PLANK }]),
    events: [],
    drops: [],
    nextDropId: 1,
    breaking: new Map(),
    pausedAt: 0,
  };
  const bram: Villager = {
    arrivedOnDay: 1,
    home: null,
    pos: { x: 5.5, y: 3.5, h: 18 },
    goal: "home",
    facing: "down",
    path: null,
    asleep: false,
    ...VILLAGER_MOOD,
  };
  world.state = {
    ...world.state,
    blooms: 1,
    zones: { ...world.state.zones, [DUNGEON]: dungeon },
    villagers: { [BRAM]: bram },
  };
  link(world, HOME, HOME_PLANK, { zoneId: DUNGEON, x: 2.5, y: 1.5, h: 18 });
  link(world, DUNGEON, DUNGEON_PLANK, { zoneId: HOME, x: 4.5, y: 1.5, h: 18 });
  world.join("ada", 2.5, 1.5);
  const points = hearts * HEART;
  return world.patch("ada", {
    friendship: {
      [BRAM]: { points, talkedDay: 0, giftWeek: -1, gifts: 0, scenes: [] },
    },
  });
}

const invite = (villager: string | null) => ({ type: "companionInvite", villager }) as const;
const travel = (at: readonly [number, number, number]) => {
  const [x, y, z] = at;
  return { type: "interact", verb: "travel", seq: 1, x, y, z } as const;
};

const companions = (world: World): readonly Companion[] =>
  world.state.zones[DUNGEON]?.combat?.companions ?? [];

const of = <T extends GameEvent["type"]>(world: World, type: T) =>
  world.events.filter((event): event is Extract<GameEvent, { type: T }> => event.type === type);

/** Whether Bram can be found at home, standing where he stands. */
function atHome(world: World): boolean {
  const draft = new Draft(world.state, world.ctx, world.state.tick);
  const bram = world.state.villagers[BRAM];
  if (!bram) return false;
  const cell = { x: Math.floor(bram.pos.x), y: Math.floor(bram.pos.y), z: 9 };
  return villagerAt(draft, cell) !== undefined;
}

describe("asking a villager along (call 40)", () => {
  test("only at 4 hearts, only by a gangplank, and one at a time", () => {
    expect(withDungeon(3).act("ada", invite(BRAM))).toBe("few_hearts");
    // With no gangplank in reach.
    const noPlank = World.of([LAWN]);
    noPlank.state = { ...noPlank.state, villagers: withDungeon().state.villagers };
    noPlank.join("ada", 0.5, 0.5).patch("ada", {
      friendship: {
        [BRAM]: { points: 4 * HEART, talkedDay: 0, giftWeek: -1, gifts: 0, scenes: [] },
      },
    });
    expect(noPlank.act("ada", invite(BRAM))).toBe("too_far");
    expect(withDungeon().act("ada", invite("villager.nobody"))).toBe("not_allowed");

    const world = withDungeon();
    expect(world.act("ada", invite(BRAM))).toBeUndefined();
    expect(of(world, "companion")).toEqual([
      { type: "companion", profileId: "ada", villager: BRAM, worn: false },
    ]);
    expect(world.state.villagers[BRAM]?.companionOf).toBe("ada");
    // Someone else cannot take him.
    world.join("bo", 2.5, 2.5).patch("bo", {
      friendship: {
        [BRAM]: { points: 4 * HEART, talkedDay: 0, giftWeek: -1, gifts: 0, scenes: [] },
      },
    });
    expect(world.act("bo", invite(BRAM))).toBe("busy");
    // Sent home with null.
    expect(world.act("ada", invite(null))).toBeUndefined();
    expect(world.state.villagers[BRAM]?.companionOf).toBeNull();
    expect(world.act("ada", invite(null))).toBe("not_allowed");
  });
});

describe("a companion in a dungeon (test 201)", () => {
  test("211: a companion swings by itself while its player fights by hand (D-151)", () => {
    const world = withDungeon();
    world.act("ada", invite(BRAM));
    world.act("ada", travel(HOME_PLANK));
    world.tick(1);
    expect(world.act("ada", { type: "setCombatMode", mode: "manual" })).toBeUndefined();
    const [bram] = companions(world);
    if (!bram) throw new Error("no companion");
    world.patch("ada", { combat: { ...world.player("ada").combat, safeUntilTick: 1e9 } });
    world.step({
      type: "spawnCreature",
      zoneId: DUNGEON,
      creature: "creature.snapdragon",
      x: bram.x,
      y: bram.y + 1,
      h: 18,
    });
    world.events = [];
    world.ticksUntil(() => of(world, "fired").length > 0, 200);
    expect(of(world, "fired")[0]).toMatchObject({ villager: BRAM });
  });

  test("follows, fights with the signature weapon, is worn out at 0 health and is home by the next 6:00", () => {
    const world = withDungeon();
    expect(world.act("ada", invite(BRAM))).toBeUndefined();
    expect(world.act("ada", travel(HOME_PLANK))).toBeUndefined();
    world.tick(1);
    // He came in beside her, and is gone from home while he is away.
    expect(companions(world)).toEqual([
      expect.objectContaining({ villager: BRAM, owner: "ada", health: balance.companion.health }),
    ]);
    expect(atHome(world)).toBe(false);

    // He follows her within 4 tiles.
    world.walk("ada", 1, 0, 40);
    world.tick(40);
    const ada = world.player("ada").body;
    const [bram] = companions(world);
    if (!bram) throw new Error("no companion");
    expect(Math.hypot(bram.x - ada.x, bram.y - ada.y)).toBeLessThanOrEqual(
      balance.companion.follow,
    );

    // A creature beside him: his mason's maul swings by itself.
    world.patch("ada", { combat: { ...world.player("ada").combat, safeUntilTick: 1e9 } });
    world.step({
      type: "spawnCreature",
      zoneId: DUNGEON,
      creature: "creature.snapdragon",
      x: bram.x,
      y: bram.y + 1,
      h: 18,
    });
    world.events = [];
    world.ticksUntil(() => of(world, "fired").length > 0, 200);
    expect(of(world, "fired")[0]).toMatchObject({
      profileId: "ada",
      villager: BRAM,
      weapon: "weapon.masons_maul",
    });

    // Worn out: at 0 health he leaves and walks home.
    const zone = world.state.zones[DUNGEON];
    if (!zone?.combat) throw new Error("no fight");
    world.state = {
      ...world.state,
      zones: {
        ...world.state.zones,
        [DUNGEON]: {
          ...zone,
          combat: {
            ...zone.combat,
            companions: zone.combat.companions.map((one) => ({ ...one, health: 1 })),
          },
        },
      },
    };
    const [now] = companions(world);
    if (!now) throw new Error("no companion");
    world.patch("ada", { body: { ...world.player("ada").body, x: now.x + 1.5, y: now.y } });
    world.step({
      type: "spawnCreature",
      zoneId: DUNGEON,
      creature: "creature.thistle_imp",
      x: now.x - 4,
      y: now.y,
      h: 18,
    });
    world.ticksUntil(() => of(world, "companion").length > 0, 400);
    expect(of(world, "companion")).toEqual([
      { type: "companion", profileId: "ada", villager: null, worn: true },
    ]);
    expect(world.events).toContainEqual(
      expect.objectContaining({ type: "hit", target: { kind: "companion", villager: BRAM } }),
    );
    expect(companions(world)).toEqual([]);
    expect(world.state.villagers[BRAM]).toMatchObject({ companionOf: null, restsUntilDay: 2 });
    expect(atHome(world)).toBe(true);
    // Not again today; from the next 6:00 he will.
    world.patch("ada", { body: { ...world.player("ada").body, x: 1.5, y: 1.5 } });
    expect(world.act("ada", travel(DUNGEON_PLANK))).toBeUndefined();
    expect(world.act("ada", invite(BRAM))).toBe("busy");
    world.state = { ...world.state, clock: { day: 2, tickOfDay: 0 } };
    expect(world.act("ada", invite(BRAM))).toBeUndefined();
  });

  test("he leaves the dungeon with his player, and with a player who leaves the world", () => {
    const world = withDungeon();
    world.act("ada", invite(BRAM));
    world.act("ada", travel(HOME_PLANK));
    world.tick(1);
    expect(companions(world)).toHaveLength(1);
    world.act("ada", travel(DUNGEON_PLANK));
    expect(world.state.villagers[BRAM]?.companionOf).toBeNull();
    expect(companions(world)).toEqual([]);
    expect(atHome(world)).toBe(true);

    world.act("ada", invite(BRAM));
    world.act("ada", travel(HOME_PLANK));
    world.tick(1);
    world.step({ type: "leave", profileId: "ada" });
    expect(world.state.villagers[BRAM]?.companionOf).toBeNull();
    expect(companions(world)).toEqual([]);
  });

  test("creatures go for a companion as they go for a player", () => {
    const world = withDungeon();
    world.act("ada", invite(BRAM));
    world.act("ada", travel(HOME_PLANK));
    world.tick(1);
    // Ada a step to one side, a thistle imp further off the other: Bram is nearer.
    const [bram] = companions(world);
    if (!bram) throw new Error("no companion");
    world.patch("ada", { body: { ...world.player("ada").body, x: bram.x + 1.5, y: bram.y } });
    world.step({
      type: "spawnCreature",
      zoneId: DUNGEON,
      creature: "creature.thistle_imp",
      x: bram.x - 4,
      y: bram.y,
      h: 18,
    });
    world.events = [];
    world.ticksUntil(() => of(world, "telegraph").length > 0, 100);
    const [bite] = of(world, "telegraph");
    expect(bite).toMatchObject({ x: bram.x, y: bram.y });
  });
});

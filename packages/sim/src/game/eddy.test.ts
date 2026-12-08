import { balance, eddies, GROUND_Z } from "@azalea/content";
import { describe, expect, test } from "vitest";
import { HOME, World } from "../testing/game";
import type { GameEvent, ZoneState } from "./state";

/**
 * The Eddy (docs/26-milestone-v0.5-spec.md, 5.10 and 6.8): acceptance test
 * 241, and the islet docking at dawn.
 */

const EDDY = eddies[0];
const ISLET = EDDY.islet;
const DAY = balance.time.hoursPerDay * balance.time.ticksPerHour;
const sec = (n: number) => Math.round(n * 20);
const RULES = balance.eddy;
/** Beside the islet's whirl stone, at (6, 6). */
const AT_STONE = { x: 6.5, y: 7.5, h: 2 * GROUND_Z + 2 };

function of<T extends GameEvent["type"]>(world: World, type: T) {
  return world.events.filter(
    (event): event is Extract<GameEvent, { type: T }> => event.type === type,
  );
}

/** A world whose Eddy has docked, with players standing at the stone. */
function docked(players: readonly string[] = ["ada"], blooms = 2): World {
  const world = World.starter();
  for (const one of players) world.join(one, 2.5, 2.5);
  world.state = { ...world.state, blooms };
  world.step({ type: "finishQuests", quests: [...EDDY.docksAfter] });
  world.step({ type: "setClock", day: world.state.clock.day, tickOfDay: DAY - 1 });
  world.tick(1);
  for (const one of players) {
    world.patch(one, { zoneId: ISLET, body: { ...world.player(one).body, ...AT_STONE } });
  }
  world.events = [];
  return world;
}

function arena(world: World): [string, ZoneState] {
  const found = Object.entries(world.state.zones).find(([id]) => id.startsWith("eddy:"));
  if (!found) throw new Error("no run");
  return found;
}

/** Soothes every creature in the run at once, the way a strong group would. */
function clearWave(world: World): void {
  const [id, zone] = arena(world);
  const combat = zone.combat;
  if (!combat) return;
  world.state = {
    ...world.state,
    zones: {
      ...world.state.zones,
      [id]: {
        ...zone,
        combat: { ...combat, creatures: combat.creatures.map((one) => ({ ...one, health: 0 })) },
      },
    },
  };
}

function alive(world: World): number {
  return (arena(world)[1].combat?.creatures ?? []).filter((one) => one.health > 0).length;
}

describe("the Eddy (test 241)", () => {
  test("the islet docks at dawn once a biome Keeper is soothed, with a pier and gangplanks both ways", () => {
    const world = docked([]);
    expect(world.state.zones[ISLET]).toBeDefined();
    const home = world.state.zones[HOME];
    const plank = home?.tileEntities.get(`${EDDY.dock.at[0]},${EDDY.dock.at[1]},${GROUND_Z + 1}`);
    expect(plank?.state.link?.to?.zoneId).toBe(ISLET);
    const back = world.state.zones[ISLET]?.tileEntities.get(`0,6,${GROUND_Z + 1}`);
    expect(back?.state.link?.to?.zoneId).toBe(HOME);
  });

  test("a run takes everyone in the circle, others join until wave 1, and depth is capped by Blooms", () => {
    const world = docked(["ada", "bea", "cal"]);
    world.patch("cal", { body: { ...world.player("cal").body, x: 1.5, y: 6.5 } });
    expect(world.act("ada", { type: "eddy", op: { kind: "start", depth: 4 } })).toBe("locked");
    expect(world.act("ada", { type: "eddy", op: { kind: "start", depth: 3 } })).toBeUndefined();
    const [id] = arena(world);
    expect(world.player("ada").zoneId).toBe(id);
    expect(world.player("bea").zoneId).toBe(id);
    // Cal stood outside the circle, walks up and joins while the run gathers.
    expect(world.player("cal").zoneId).toBe(ISLET);
    world.patch("cal", { body: { ...world.player("cal").body, ...AT_STONE } });
    expect(world.act("cal", { type: "eddy", op: { kind: "start", depth: 1 } })).toBeUndefined();
    expect(world.player("cal").zoneId).toBe(id);
    expect(arena(world)[1].eddy?.depth).toBe(3);
    expect(arena(world)[1].eddy?.players).toEqual(["ada", "bea", "cal"]);
  });

  test("ten waves spawn by players and depth, boons on six of them, and the Gustling on the tenth", () => {
    const solo = docked(["ada"]);
    solo.act("ada", { type: "eddy", op: { kind: "start", depth: 1 } });
    solo.tick(sec(RULES.gatherSec) + 1);
    expect(arena(solo)[1].eddy?.wave).toBe(1);
    expect(alive(solo)).toBe(RULES.base);

    const group = docked(["ada", "bea", "cal", "dot"], 2);
    group.act("ada", { type: "eddy", op: { kind: "start", depth: 3 } });
    group.tick(sec(RULES.gatherSec) + 1);
    const plain = RULES.base;
    expect(alive(group)).toBe(Math.round(plain * (1 + RULES.perExtraPlayer * 3)));
    const creature = arena(group)[1].combat?.creatures[0];
    const def = creature ? EDDY.waves.find((one) => one.depth === 3) : undefined;
    expect(def?.creatures).toContain(creature?.def);
    expect(creature?.mul).toBe(RULES.health[2]);

    const offers: number[] = [];
    for (let wave = 1; wave < RULES.waves; wave++) {
      group.events = [];
      clearWave(group);
      group.tick(sec(RULES.minWaveSec) + 1);
      expect(arena(group)[1].eddy?.wave).toBe(wave + 1);
      const offered = of(group, "eddyOffer").filter((one) => one.profileId === "ada");
      if (offered.length > 0) {
        offers.push(wave);
        expect(offered[0]?.boons).toHaveLength(RULES.offer[2] ?? 0);
        expect(new Set(offered[0]?.boons).size).toBe(offered[0]?.boons.length);
      }
    }
    expect(offers).toEqual(RULES.boonWaves);
    expect(
      arena(group)[1]
        .combat?.creatures.filter((one) => one.health > 0)
        .map((one) => one.def),
    ).toEqual([EDDY.boss]);
    // The boss wave waits for the boss, however long it takes.
    group.tick(sec(RULES.waveSec) + 1);
    expect(arena(group)[1].eddy?.wave).toBe(RULES.waves);

    group.events = [];
    clearWave(group);
    group.tick(sec(RULES.minWaveSec) + 1);
    expect(of(group, "eddyEnded")[0]).toMatchObject({ cleared: true, wave: RULES.waves });
    expect(Object.keys(group.state.zones).some((id) => id.startsWith("eddy:"))).toBe(false);
    expect(group.player("ada").zoneId).toBe(ISLET);
    expect(group.state.counters["eddy_cleared"]).toBe(1);
    // Tokens for every wave at depth 3, and the chest's handful.
    const paid = RULES.waves * (RULES.tokens[2] ?? 0);
    expect(group.has("ada", EDDY.token)).toBeGreaterThanOrEqual(paid + 5);
  }, 30_000);

  test("a boon holds for the run only, and a borrowed weapon fights beside the others", () => {
    const world = docked(["ada"]);
    world.act("ada", { type: "eddy", op: { kind: "start", depth: 1 } });
    world.tick(sec(RULES.gatherSec) + 1);
    clearWave(world);
    world.tick(sec(RULES.minWaveSec) + 1);
    const offer = arena(world)[1].eddy?.offers["ada"]?.[0] ?? [];
    expect(offer.length).toBe(3);
    expect(world.act("ada", { type: "eddy", op: { kind: "boon", boon: "nope" } })).toBe(
      "not_allowed",
    );
    // Pick whatever was offered; then pin the run's next offer to the two that do the most.
    const first = offer[0] ?? "";
    expect(world.act("ada", { type: "eddy", op: { kind: "boon", boon: first } })).toBeUndefined();
    expect(world.act("ada", { type: "eddy", op: { kind: "boon", boon: first } })).toBe(
      "not_allowed",
    );
    const [id, zone] = arena(world);
    const run = zone.eddy;
    if (!run) throw new Error("no run");
    world.state = {
      ...world.state,
      zones: {
        ...world.state.zones,
        [id]: { ...zone, eddy: { ...run, offers: { ada: [["might", "borrow"], ["borrow"]] } } },
      },
    };
    world.act("ada", { type: "eddy", op: { kind: "boon", boon: "might" } });
    world.act("ada", { type: "eddy", op: { kind: "boon", boon: "borrow" } });
    expect(world.player("ada").modifiers.map((one) => one.id)).toContain("modifier.boon_might");
    expect(world.player("ada").borrowed).toBe("item.stormcaller");
    expect(world.player("ada").weapons.some((one) => one?.item === "item.stormcaller")).toBe(false);

    // Down with nobody left standing ends the run; the boons and the weapon stay behind.
    world.patch("ada", {
      combat: {
        ...world.player("ada").combat,
        down: { untilTick: world.state.tick + 9999, revive: 0 },
      },
    });
    world.events = [];
    world.tick(1);
    expect(of(world, "eddyEnded")[0]).toMatchObject({ cleared: false, wave: 2 });
    const ada = world.player("ada");
    expect(ada.zoneId).toBe(ISLET);
    expect(ada.combat.down).toBeNull();
    expect(ada.modifiers.some((one) => one.from === "eddy")).toBe(false);
    expect(ada.borrowed).toBeUndefined();
  });

  test("a run that ends early still pays the tokens of the waves done", () => {
    const world = docked(["ada"], 0);
    world.act("ada", { type: "eddy", op: { kind: "start", depth: 1 } });
    // Nothing lands on her: the test is about the clock, not the fight.
    world.patch("ada", { combat: { ...world.player("ada").combat, safeUntilTick: 1e9 } });
    world.tick(sec(RULES.gatherSec) + 1);
    for (let i = 0; i < 3; i++) {
      clearWave(world);
      world.tick(sec(RULES.minWaveSec) + 1);
    }
    // Out of time on wave 4 is no loss: the wave just moves on with its creatures still there.
    world.tick(sec(RULES.waveSec) + 1);
    expect(arena(world)[1].eddy?.wave).toBe(5);
    const [id] = arena(world);
    world.events = [];
    world.step({ type: "leave", profileId: "ada" });
    expect(world.state.zones[id]).toBeUndefined();
    expect(of(world, "eddyEnded")[0]).toMatchObject({ wave: 5, cleared: false });
    expect(world.state.counters["eddy_waves"]).toBe(4);
  });
});

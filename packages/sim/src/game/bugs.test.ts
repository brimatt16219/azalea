import { BUGS, balance } from "@azalea/content";
import { describe, expect, test } from "vitest";
import { BIG_LAWN, HOME, World, calendarDay } from "../testing/game";
import type { Bug } from "./state";

/**
 * Bugs (docs/29-milestone-v0.8-spec.md, 5.11, call 41, D-309), acceptance 359.
 */

const Z = 8;
const spawnTicks = balance.bugs.spawnSec * 20;
const NET = { item: "item.bug_net", count: 1 };

function withBugs(world: World, bugs: Bug[]): void {
  const zone = world.state.zones[HOME];
  if (!zone) throw new Error("no home");
  world.state = {
    ...world.state,
    zones: { ...world.state.zones, [HOME]: { ...zone, bugs, nextBugId: bugs.length + 1 } },
  };
}

const bugsOf = (world: World) => world.state.zones[HOME]?.bugs ?? [];
const swing = (x: number, y: number) => ({ type: "interact", verb: "catch", x, y, z: Z }) as const;

describe("bugs (acceptance 359)", () => {
  test("359: bugs of the season come out near a player, and none in an empty world", () => {
    const world = World.of([BIG_LAWN], [], { hour: 12, day: calendarDay("season.spring", 3) });
    world.tick(spawnTicks * 2);
    expect(bugsOf(world)).toHaveLength(0);
    world.join("ada", 6.5, 5.5, []);
    world.tick(spawnTicks * 6);
    const out = bugsOf(world);
    expect(out.length).toBeGreaterThan(0);
    for (const bug of out) {
      const def = BUGS.find((one) => one.id === bug.def);
      expect(def?.seasons ?? ["season.spring"]).toContain("season.spring");
      expect(def?.island).toBeUndefined();
      expect(def?.region).toBeUndefined();
      expect(def?.time).not.toBe("night");
      expect(Math.hypot(bug.x - 6.5, bug.y - 5.5)).toBeLessThanOrEqual(balance.bugs.radius + 1);
    }
  });

  test("359: a bug goes when its time is up, and near one player there are never too many", () => {
    const world = World.of([BIG_LAWN], [], { hour: 12 });
    world.join("ada", 6.5, 5.5, []);
    world.tick(spawnTicks * 40);
    expect(bugsOf(world).length).toBeLessThanOrEqual(balance.bugs.perPlayer);
    expect(bugsOf(world).every((bug) => bug.untilTick > world.state.tick)).toBe(true);
  });

  test("359: the net catches a calm bug in reach into the bag, with Foraging XP", () => {
    const world = World.of([BIG_LAWN], [], { hour: 12 });
    world.join("ada", 4.5, 4.5, [NET]);
    withBugs(world, [{ id: 1, def: "bug.ladybug", x: 5.5, y: 4.5, h: 18, untilTick: 1e9 }]);
    expect(world.act("ada", swing(5, 4))).toBeUndefined();
    expect(world.has("ada", "item.ladybug")).toBe(1);
    expect(bugsOf(world)).toHaveLength(0);
    expect(world.player("ada").skills["skill.foraging"]?.xp ?? 0).toBeGreaterThan(0);
    expect(world.state.counters["bugs_caught:bug.ladybug"]).toBe(1);
    expect(world.player("ada").codex).toContain("item.ladybug");
  });

  test("359: no net, no bug, or a bug out of reach is refused", () => {
    const world = World.of([BIG_LAWN], [], { hour: 12 });
    world.join("ada", 4.5, 4.5, []);
    withBugs(world, [
      { id: 1, def: "bug.ladybug", x: 5.5, y: 4.5, h: 18, untilTick: 1e9 },
      { id: 2, def: "bug.ladybug", x: 10.5, y: 4.5, h: 18, untilTick: 1e9 },
    ]);
    expect(world.act("ada", swing(5, 4))).toBe("not_allowed");
    world.patch("ada", { inventory: [NET, ...world.player("ada").inventory.slice(1)] });
    expect(world.act("ada", swing(2, 2))).toBe("wrong_target");
    expect(world.act("ada", swing(10, 4))).toBe("too_far");
  });

  test("359: a skittish bug may hop away, and nothing is lost by missing", () => {
    let missed = false;
    for (let seed = 1; seed <= 30 && !missed; seed++) {
      const world = World.of([BIG_LAWN], [], { hour: 12, seed });
      world.join("ada", 4.5, 4.5, [NET]);
      withBugs(world, [
        { id: 1, def: "bug.starlight_beetle", x: 5.5, y: 4.5, h: 18, untilTick: 1e9 },
      ]);
      expect(world.act("ada", swing(5, 4))).toBeUndefined();
      if (world.has("ada", "item.starlight_beetle") === 0) {
        missed = true;
        const [bug] = bugsOf(world);
        expect(bug?.x).toBeGreaterThan(5.5 + balance.bugs.missHop - 0.1);
        expect(world.has("ada", "item.bug_net")).toBe(1);
      }
    }
    expect(missed).toBe(true);
  });
});

describe("bug cages and terrariums (v0.8, 5.11, 5.13)", () => {
  const store = (x: number, y: number) =>
    ({ type: "interact", verb: "store", x, y, z: 9 }) as const;

  test("a terrarium keeps up to four bugs and nothing else; a bug cage keeps one", () => {
    const world = World.of(
      [BIG_LAWN],
      [
        { def: "te.terrarium", at: [5, 4, 9] },
        { def: "te.bug_cage", at: [4, 5, 9] },
      ],
      { hour: 12 },
    );
    world.join("ada", 4.5, 4.5, [{ item: "item.pebble", count: 3 }]);
    expect(world.act("ada", store(5, 4))).toBe("wrong_target");
    world.patch("ada", { inventory: [{ item: "item.ladybug", count: 6 }] });
    expect(world.act("ada", store(5, 4))).toBeUndefined();
    expect(world.entity(5, 4, 9)?.state.drawer).toMatchObject({ item: "item.ladybug", count: 4 });
    expect(world.has("ada", "item.ladybug")).toBe(2);
    expect(world.act("ada", store(4, 5))).toBeUndefined();
    expect(world.entity(4, 5, 9)?.state.drawer).toMatchObject({ count: 1 });
    expect(world.has("ada", "item.ladybug")).toBe(1);
  });
});

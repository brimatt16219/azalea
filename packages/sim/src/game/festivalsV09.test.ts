import { balance, CONSTELLATIONS, starfallList } from "@azalea/content";
import { describe, expect, test } from "vitest";
import { festivalDay, World } from "../testing/game";
import type { Box } from "../testing/zones";
import { mazeWalls } from "./festivals";
import type { GameEvent, Villager } from "./state";
import { VILLAGER_MOOD } from "./villagers";

/**
 * Starfall and Hollow Eve (docs/30-milestone-v0.9-spec.md, 5.10, D-367),
 * acceptance 402: Starfall's trace contest and Hollow Eve's maze place, score
 * and prize as the spec says, and a slept-through festival plays nothing.
 */

const Z = 9;
const { ticksPerHour, hoursPerDay, dayStartHour } = balance.time;
const DAY = hoursPerDay * ticksPerHour;
const STARFALL = festivalDay("festival.starfall");
const HOLLOW_EVE = festivalDay("festival.hollow_eve");
const LAWN: Box = { block: "block.grass", from: [-12, -12, 8], to: [12, 12, 8] };
const POST: Box = { block: "block.cobblestone", from: [-2, -4, 9], to: [-2, -4, 10] };

const of = <T extends GameEvent["type"]>(world: World, type: T) =>
  world.events.filter((event): event is Extract<GameEvent, { type: T }> => event.type === type);

const villager = (x: number, y: number): Villager => ({
  arrivedOnDay: 1,
  home: { x, y, z: Z },
  pos: { x: x + 0.5, y: y + 0.5, h: 18 },
  goal: "home",
  facing: "down",
  path: null,
  asleep: false,
  ...VILLAGER_MOOD,
});

function island(): World {
  const world = World.of([LAWN, POST], [], { hour: 12 });
  world.state = {
    ...world.state,
    blooms: 3,
    buds: 2,
    flags: { "bloom.1": true, "bloom.2": true, "bloom.3": true, "bud.2": true },
    villagers: { "villager.mabel": villager(9, 9), "villager.fern": villager(10, 9) },
  };
  world.join("ada", 10.5, 10.5);
  return world;
}

/** Sets the clock one tick before an hour of a day, and lets that tick pass. */
function reach(world: World, day: number, hour: number): void {
  const tickOfDay = (hour - dayStartHour) * ticksPerHour - 1;
  world.state =
    tickOfDay < 0
      ? { ...world.state, clock: { day: day - 1, tickOfDay: DAY - 1 } }
      : { ...world.state, clock: { day, tickOfDay } };
  world.tick();
}

const traceOf = (id: string) => {
  const def = CONSTELLATIONS.find((one) => one.id === id);
  if (!def) throw new Error(id);
  return def.lines.map(([a, b]) => [a, b] as [number, number]);
};

describe("Starfall's trace contest (acceptance 402)", () => {
  test("402: from 21:00 the list is traced with no glass, 25 a trace and 5 a second left for all of it", () => {
    const world = island();
    reach(world, STARFALL, 6);
    expect(world.state.festival?.id).toBe("festival.starfall");
    const list = starfallList(STARFALL);
    expect(list).toHaveLength(balance.festival.starfall.list);
    const first = list[0] ?? "";
    // Before the contest nothing of the list can be traced without a glass.
    reach(world, STARFALL, 20);
    expect(world.act("ada", { type: "trace", constellation: first, pairs: traceOf(first) })).toBe(
      "missing",
    );
    reach(world, STARFALL, 21);
    // A wrong trace scores nothing.
    expect(world.act("ada", { type: "trace", constellation: first, pairs: [] })).toBe(
      "wrong_trace",
    );
    for (const id of list.slice(0, -1)) {
      expect(world.act("ada", { type: "trace", constellation: id, pairs: traceOf(id) })).toBe(
        undefined,
      );
    }
    const rules = balance.festival.starfall;
    const found = () => world.state.festival?.hunt?.found["ada"] ?? 0;
    expect(found()).toBe(rules.perTrace * (list.length - 1));
    // Tracing one again scores nothing more.
    world.act("ada", { type: "trace", constellation: first, pairs: traceOf(first) });
    expect(found()).toBe(rules.perTrace * (list.length - 1));
    // The last of the list: every second left counts too.
    const last = list.at(-1) ?? "";
    const left = Math.floor(
      ((world.state.festival?.hunt?.endsAtTick ?? 0) - world.state.tick) / 20,
    );
    world.act("ada", { type: "trace", constellation: last, pairs: traceOf(last) });
    expect(found()).toBe(rules.perTrace * list.length + rules.perSecondLeft * left);
    // When time is up the villagers are judged against it, and first place takes the prize.
    const stars = world.has("ada", "item.shifting_star");
    world.tick(rules.sec * 20);
    const result = of(world, "festivalResult").at(-1);
    expect(result?.places[0]).toMatchObject({ profileId: "ada", prize: 0 });
    expect(world.has("ada", "item.shifting_star")).toBe(stars + 1);
  });

  test("402: at its close everyone who came takes home a scroll of the world's year", () => {
    const world = island();
    world.state = {
      ...world.state,
      counters: { ...world.state.counters, harvested: 40, fished: 7, "cooked:item.pumpkin_pie": 3 },
    };
    reach(world, STARFALL, 6);
    reach(world, STARFALL, 19);
    reach(world, STARFALL, 26);
    expect(world.state.festival).toBeNull();
    const scroll = world.player("ada").inventory.find((one) => one?.item === "item.year_scroll");
    expect(scroll?.inst).toMatchObject({
      year: { harvested: 40, fished: 7, blooms: 3, dish: "item.pumpkin_pie" },
    });
  });
});

describe("Hollow Eve's maze and treats (acceptance 402)", () => {
  test("402: a maze has a way from its door to every room", () => {
    const n = balance.festival.maze.size;
    const walls = mazeWalls(n, 12345);
    const side = 2 * n + 1;
    const start: [number, number] = [n, side - 1];
    expect(walls[start[1]]?.[start[0]]).toBe(false);
    const seen = new Set([start.join(",")]);
    const queue = [start];
    for (let at = queue.shift(); at; at = queue.shift()) {
      for (const [dx, dy] of [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ] as const) {
        const x = at[0] + dx;
        const y = at[1] + dy;
        if (walls[y]?.[x] !== false || seen.has(`${x},${y}`)) continue;
        seen.add(`${x},${y}`);
        queue.push([x, y]);
      }
    }
    for (let y = 0; y < n; y++) {
      for (let x = 0; x < n; x++) expect(seen.has(`${2 * x + 1},${2 * y + 1}`)).toBe(true);
    }
  });

  test("402: at 20:00 hay goes up in empty cells only, the chest gives a place once, and it all goes", () => {
    const world = island();
    reach(world, HOLLOW_EVE, 6);
    expect(world.state.festival?.id).toBe("festival.hollow_eve");
    reach(world, HOLLOW_EVE, 20);
    const maze = world.state.festival?.maze;
    expect(maze?.cells.length).toBeGreaterThan(0);
    // The cobblestone post was left as it was.
    const blockAt = (x: number, y: number, z: number) => world.block(x, y, z);
    expect(blockAt(-2, -4, 9)).toBe("block.cobblestone");
    expect(blockAt(-2, -4, 10)).toBe("block.cobblestone");
    const chest = maze?.chest;
    expect(chest).not.toBeNull();
    const [cx, cy, cz] = chest ?? [0, 0, 0];
    world.patch("ada", { body: { ...world.player("ada").body, x: cx + 0.5, y: cy + 1.5 } });
    const open = () =>
      world.act("ada", { type: "interact", verb: "activate", x: cx, y: cy, z: cz });
    expect(open()).toBe(undefined);
    expect(world.has("ada", "item.hollow_treat")).toBe(3);
    expect(open()).toBe("already_claimed");
    world.tick(balance.festival.maze.sec * 20);
    expect(of(world, "festivalResult").at(-1)?.places[0]).toMatchObject({
      profileId: "ada",
      prize: 0,
    });
    // The hay and the chest are gone, the post stays.
    for (const [x, y, z] of maze?.cells ?? []) expect(blockAt(x, y, z)).toBeUndefined();
    expect(world.entity(cx, cy, cz)).toBeUndefined();
    expect(blockAt(-2, -4, 9)).toBe("block.cobblestone");
  });

  test("402: a villager hands a treat to a costume once, and none to a plain outfit", () => {
    const world = island();
    reach(world, HOLLOW_EVE, 6);
    reach(world, HOLLOW_EVE, 13);
    world.patch("ada", { body: { ...world.player("ada").body, x: 9.5, y: 10.5 } });
    const talk = () => world.act("ada", { type: "interact", verb: "talk", x: 9, y: 9, z: Z });
    talk();
    expect(world.has("ada", "item.hollow_treat")).toBe(0);
    world.patch("ada", { costume: true });
    talk();
    talk();
    expect(world.has("ada", "item.hollow_treat")).toBe(1);
  });

  test("402: Hollow Eve slept through plays no maze and takes nothing", () => {
    const world = island();
    reach(world, HOLLOW_EVE, 6);
    world.state = { ...world.state, clock: { day: HOLLOW_EVE, tickOfDay: 13 * ticksPerHour } };
    world.catchUp(5 * ticksPerHour, { calendar: true });
    expect(world.state.festival?.maze).toBeUndefined();
    expect(of(world, "festivalResult")).toHaveLength(0);
    reach(world, HOLLOW_EVE + 1, 6);
    expect(world.state.festival).toBeNull();
  });
});

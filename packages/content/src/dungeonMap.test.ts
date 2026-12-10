import { describe, expect, test } from "vitest";
import { dungeonTileEntities } from "./defs/dungeons";
import { mosswoodTileEntities } from "./defs/mosswood";
import { hollowTileEntities } from "./defs/mushroomHollow";
import { meadowShelfZone } from "./defs/meadowShelf";
import { bridgeCost, walkDungeon, type MapLookups } from "./dungeonMap";
import { checkReachability } from "./reachability";
import { content } from "./registry";
import { SCREEN, type CreatureDef, type DungeonDef, type RoomDef, type Side } from "./schema";
import { validateContent } from "./validate";

/**
 * The dungeon map format (D-106, 5.12): the checks that prove a hand-made
 * map can be finished. The maps here are small and made up; the Hollow
 * Burrow is checked by content:validate like all content.
 */

const W = SCREEN.w;
const H = SCREEN.h;

/** Pieces by legend character. */
const legend = {
  C: { te: "te.burrow_chest" },
  G: { te: "te.gangplank" },
  L: { te: "te.burrow_stairs" },
  M: { te: "te.mural_stone" },
  P: { te: "te.pressure_plate" },
  S: { te: "te.sprout_socket" },
  R: { te: "te.rest_bench" },
} as const;

interface Sketch {
  id: string;
  role: RoomDef["role"];
  doors?: RoomDef["doors"];
  /** Characters to put at cells. */
  put?: [x: number, y: number, char: string][];
  links?: RoomDef["links"];
  chests?: RoomDef["chests"];
  spawns?: RoomDef["spawns"];
  puzzle?: RoomDef["puzzle"];
  mural?: number;
}

/** A one-screen room: a wall around, ground inside, an opening at each door. */
function room(sketch: Sketch): RoomDef {
  const grid: string[][] = Array.from({ length: H }, (_, y) =>
    Array.from({ length: W }, (_, x) =>
      x === 0 || y === 0 || x === W - 1 || y === H - 1 ? "#" : ".",
    ),
  );
  const at = (side: Side, n: number): [number, number] =>
    side === "n" ? [n, 0] : side === "s" ? [n, H - 1] : side === "w" ? [0, n] : [W - 1, n];
  for (const door of sketch.doors ?? []) {
    const [x, y] = at(door.side, door.at);
    const row = grid[y];
    if (row) row[x] = ".";
  }
  for (const [x, y, char] of sketch.put ?? []) {
    const row = grid[y];
    if (row) row[x] = char;
  }
  return {
    id: sketch.id,
    name: "test.room.name",
    role: sketch.role,
    screens: [1, 1],
    legend,
    rows: grid.map((row) => row.join("")),
    doors: sketch.doors ?? [],
    ...(sketch.links ? { links: sketch.links } : {}),
    ...(sketch.chests ? { chests: sketch.chests } : {}),
    ...(sketch.spawns ? { spawns: sketch.spawns } : {}),
    ...(sketch.puzzle ? { puzzle: sketch.puzzle } : {}),
    ...(sketch.mural ? { mural: sketch.mural } : {}),
  };
}

const fixtures = [...dungeonTileEntities, ...mosswoodTileEntities, ...hollowTileEntities];
const look = (rooms: readonly RoomDef[]): MapLookups => ({
  room: (id) => rooms.find((one) => one.id === id),
  role: (te) =>
    fixtures.find((one) => one.id === te)?.components.find((c) => c.kind === "fixture")?.role,
  blocksMovement: (te) => fixtures.find((one) => one.id === te)?.blocksMovement ?? false,
});

const MID = 5; // the middle row of a screen
const CENTER = 7; // the middle column

/**
 * A small dungeon that can be finished:
 *
 *   surface:  [dock]  (stairs down)
 *   below:    [entrance] -e- [rest, small key]
 *                 | key lock
 *             [mini-boss] -e (item lock)- [vault, Keeper's key]
 *                                              | keeper lock
 *                                          [keeper]
 */
function sample(change: (rooms: RoomDef[]) => RoomDef[] = (r) => r) {
  const rooms = change([
    room({
      id: "room.t_dock",
      role: "dock",
      put: [
        [CENTER, MID, "L"],
        [3, 3, "M"],
        [CENTER, 9, "G"],
      ],
      links: [
        { at: [CENTER, MID], kind: "stairs", pair: "down", way: "both" },
        { at: [CENTER, 9], kind: "gangplank", pair: "home", way: "both" },
      ],
      mural: 1,
    }),
    room({
      id: "room.t_entrance",
      role: "entrance",
      doors: [
        { side: "e", at: MID },
        { side: "s", at: CENTER, lock: "key" },
      ],
      put: [
        [3, MID, "L"],
        [3, 3, "M"],
      ],
      links: [{ at: [3, MID], kind: "stairs", pair: "down", way: "both" }],
      mural: 2,
    }),
    room({
      id: "room.t_rest",
      role: "rest",
      doors: [{ side: "w", at: MID }],
      put: [
        [CENTER, MID, "C"],
        [3, 3, "M"],
        [10, 3, "R"],
      ],
      chests: [{ at: [CENTER, MID], key: "small" }],
      mural: 3,
    }),
    room({
      id: "room.t_mini",
      role: "miniBoss",
      doors: [
        { side: "n", at: CENTER, lock: "key" },
        { side: "e", at: MID, lock: "item" },
      ],
      spawns: [{ creature: "creature.t_mini", at: [CENTER, MID] }],
    }),
    room({
      id: "room.t_vault",
      role: "treasure",
      doors: [
        { side: "w", at: MID, lock: "item" },
        { side: "s", at: CENTER, lock: "keeper" },
      ],
      put: [
        [CENTER, MID, "C"],
        [3, 3, "M"],
      ],
      chests: [{ at: [CENTER, MID], key: "keeper" }],
      mural: 4,
    }),
    room({
      id: "room.t_keeper",
      role: "keeper",
      doors: [{ side: "n", at: CENTER, lock: "keeper" }],
      spawns: [{ creature: "creature.t_keeper", at: [CENTER, MID] }],
    }),
  ]);
  const dungeon: DungeonDef = {
    id: "dungeon.t",
    name: "test.dungeon.name",
    theme: "test.dungeon.theme",
    template: "zone.t_island",
    docksAfter: [],
    dock: { at: [0, 0], pier: "block.heartwood_planks" },
    floors: [
      {
        id: "top",
        name: "test.floor.name",
        kind: "surface",
        ground: "block.meadow_turf",
        wall: "block.standing_stone",
        rooms: [{ room: "room.t_dock", at: [0, 0] }],
      },
      {
        id: "one",
        name: "test.floor.name",
        kind: "below",
        ground: "block.burrow_earth",
        wall: "block.burrow_wall",
        rooms: (
          [
            { room: "room.t_entrance", at: [0, 0] },
            { room: "room.t_rest", at: [1, 0] },
            { room: "room.t_mini", at: [0, 1] },
            { room: "room.t_vault", at: [1, 1] },
            { room: "room.t_keeper", at: [1, 2] },
          ] as { room: string; at: [number, number] }[]
        ).filter((one) => rooms.some((r) => r.id === one.room)),
      },
    ],
    keeper: "creature.t_keeper",
    miniBoss: "creature.t_mini",
    item: "item.twig",
    keystone: "item.leaves",
    mural: "mural.t",
  };
  return { rooms, dungeon };
}

const messages = (result: ReturnType<typeof walkDungeon>) => result.problems.map((p) => p.message);

describe("dungeon maps (D-106, 5.12, acceptance test 159)", () => {
  test("a map that can be finished: keys, the item and the Keeper's key are picked up on the way", () => {
    const { rooms, dungeon } = sample();
    const result = walkDungeon(dungeon, look(rooms));
    expect(result.problems).toEqual([]);
    // The mini-boss's item opens the vault, whose key opens the Keeper's door.
    expect(result.order).toEqual([
      "room.t_dock",
      "room.t_entrance",
      "room.t_rest",
      "room.t_mini",
      "room.t_vault",
      "room.t_keeper",
    ]);
  });

  test("a locked door with no key in reach is stuck", () => {
    const { rooms, dungeon } = sample((all) =>
      all.map((one) =>
        one.id === "room.t_rest"
          ? { ...one, chests: [{ at: [CENTER, MID], items: [{ item: "item.twig", count: 1 }] }] }
          : one,
      ),
    );
    expect(messages(walkDungeon(dungeon, look(rooms)))).toContain(
      "1 locked door(s) in reach and no key: the way is stuck",
    );
  });

  test("two locked doors in reach and one key could waste the key", () => {
    const { rooms, dungeon } = sample((all) =>
      all.map((one) =>
        one.id === "room.t_rest"
          ? room({
              id: "room.t_rest",
              role: "rest",
              doors: [
                { side: "w", at: MID },
                { side: "s", at: CENTER, lock: "key" },
              ],
              put: [
                [CENTER, MID, "C"],
                [3, 3, "M"],
              ],
              chests: [{ at: [CENTER, MID], key: "small" }],
              mural: 3,
            })
          : one.id === "room.t_vault"
            ? {
                ...one,
                doors: [...one.doors, { side: "n" as const, at: CENTER, lock: "key" as const }],
              }
            : one,
      ),
    );
    const found = messages(walkDungeon(dungeon, look(rooms)));
    expect(found).toContain("2 locked doors in reach and only 1 key(s): a key could be wasted");
  });

  test("a door must meet a door with the same lock", () => {
    const { rooms, dungeon } = sample((all) =>
      all.map((one) =>
        one.id === "room.t_rest"
          ? { ...one, doors: [{ side: "w" as const, at: MID, lock: "clear" as const }] }
          : one,
      ),
    );
    expect(messages(walkDungeon(dungeon, look(rooms)))).toContain(
      "its door to room.t_rest is locked differently on each side",
    );
    const lonely = sample((all) =>
      all.map((one) =>
        one.id === "room.t_dock"
          ? {
              ...one,
              doors: [{ side: "e" as const, at: MID }],
              rows: one.rows.map((row, y) => (y === MID ? `${row.slice(0, W - 1)}.` : row)),
            }
          : one,
      ),
    );
    expect(
      messages(walkDungeon(lonely.dungeon, look(lonely.rooms))).some((m) =>
        m.includes("leads nowhere"),
      ),
    ).toBe(true);
  });

  test("every room must be reached, the Keeper last of all", () => {
    const { rooms, dungeon } = sample((all) => all.filter((one) => one.id !== "room.t_vault"));
    const found = messages(walkDungeon(dungeon, look(rooms)));
    expect(found).toContain("needs exactly one chest with the Keeper's key");
    expect(found).toContain("cannot be reached from the dock");
  });

  test("the dock has exactly one gangplank, the end that meets home (6.9)", () => {
    const { rooms, dungeon } = sample((all) =>
      all.map((one) =>
        one.id === "room.t_dock"
          ? {
              ...one,
              rows: one.rows.map((row, y) =>
                y === 9 ? row.slice(0, CENTER) + "." + row.slice(CENTER + 1) : row,
              ),
              links: (one.links ?? []).filter((link) => link.kind !== "gangplank"),
            }
          : one,
      ),
    );
    expect(messages(walkDungeon(dungeon, look(rooms)))).toContain(
      "needs exactly one gangplank, in the dock room",
    );
  });

  test("an item puzzle opens only once the mini-boss has given the item", () => {
    // A socket puzzle in the rest room opens the way down instead of a key.
    const { rooms, dungeon } = sample((all) =>
      all.map((one) =>
        one.id === "room.t_entrance"
          ? {
              ...one,
              doors: one.doors.map((d) => (d.side === "s" ? { ...d, lock: "puzzle" as const } : d)),
            }
          : one.id === "room.t_mini"
            ? {
                ...one,
                doors: one.doors.map((d) =>
                  d.side === "n" ? { ...d, lock: "puzzle" as const } : d,
                ),
              }
            : one,
      ),
    );
    const withSocket = rooms.map((one) =>
      one.id === "room.t_mini"
        ? {
            ...one,
            puzzle: { kind: "sockets" as const },
            rows: one.rows.map((row, y) => (y === 2 ? `#S${row.slice(2)}` : row)),
          }
        : one,
    );
    // The socket is beyond the door it would open, and the item is behind it too: stuck.
    expect(messages(walkDungeon(dungeon, look(withSocket)))).toContain(
      "cannot be reached from the dock",
    );
  });

  test("a plate puzzle gives one block fewer than its plates, for one player (rule 7)", () => {
    const plates = (gives: number) =>
      room({
        id: "room.t_plates",
        role: "puzzle",
        doors: [{ side: "w", at: MID }],
        put: [
          [4, 4, "P"],
          [6, 4, "P"],
          [8, 4, "P"],
        ],
        puzzle: { kind: "plates", gives: [{ item: "item.dirt", count: gives }] },
      });
    const check = (gives: number) => {
      const { rooms, dungeon } = sample();
      const all = [
        ...rooms.map((one) =>
          one.id === "room.t_rest"
            ? {
                ...one,
                doors: [...one.doors, { side: "e" as const, at: MID }],
                rows: one.rows.map((row, y) => (y === MID ? `${row.slice(0, W - 1)}.` : row)),
              }
            : one,
        ),
        plates(gives),
      ];
      const floor = dungeon.floors[1];
      if (floor) floor.rooms.push({ room: "room.t_plates", at: [2, 0] });
      return messages(walkDungeon(dungeon, look(all)));
    };
    expect(check(1)).toContain("3 plates need 2 blocks for one player");
    expect(check(2)).toEqual([]);
  });

  test("a bridge needs as many blocks as the widest gap on the way", () => {
    const gap = room({
      id: "room.t_gap",
      role: "puzzle",
      doors: [
        { side: "w", at: MID },
        { side: "e", at: MID },
      ],
      put: Array.from({ length: H - 2 }, (_, i) => [
        [6, i + 1, "_"],
        [7, i + 1, "_"],
        [8, i + 1, "_"],
      ]).flat() as [number, number, string][],
    });
    expect(bridgeCost(gap, look([gap]))).toBe(3);
  });
});

describe("dungeons in content validation (D-106, D-107)", () => {
  const creature = (id: string, extra: Partial<CreatureDef> = {}): CreatureDef => ({
    id,
    name: "test.creature.name",
    health: 10,
    defense: 0,
    speed: 1,
    size: [1, 1],
    behavior: "boss",
    attacks: [],
    phases: [
      {
        below: 1,
        attacks: [{ kind: "bump", windupSec: 0.6, cooldownSec: 1, range: 1, damage: 1 }],
      },
    ],
    drops: { rolls: [] },
    xp: { skill: "skill.foraging", amount: 1 },
    sprite: "item.twig",
    tags: [],
    ...extra,
  });

  const raw = (changes: { creatures?: CreatureDef[] } = {}) => {
    const { rooms, dungeon } = sample();
    return {
      ...content,
      zoneTemplates: [...content.zoneTemplates, { ...meadowShelfZone, id: "zone.t_island" }],
      // The test island joins the real ones.
      creatures: [
        ...content.creatures,
        ...(changes.creatures ?? [
          creature("creature.t_mini", {
            soothed: { gives: [{ item: "item.twig", count: 1 }], stays: false },
          }),
          creature("creature.t_keeper", {
            soothed: { gives: [{ item: "item.leaves", count: 1 }], stays: true },
          }),
        ]),
      ],
      rooms: [...content.rooms, ...rooms],
      dungeons: [...content.dungeons, dungeon],
      murals: [
        ...content.murals,
        {
          id: "mural.t",
          name: "test.mural.name",
          lines: ["test.mural.1", "test.mural.2", "test.mural.3", "test.mural.4", "test.mural.5"],
          sprite: "item.twig",
        },
      ],
      strings: {
        ...content.strings,
        "test.room.name": "Room",
        "test.dungeon.name": "Dungeon",
        "test.dungeon.theme": "Theme",
        "test.floor.name": "Floor",
        "test.creature.name": "Creature",
        "test.mural.name": "Mural",
        "test.mural.1": "1",
        "test.mural.2": "2",
        "test.mural.3": "3",
        "test.mural.4": "4",
        "test.mural.5": "5",
      },
    };
  };

  test("a finishable dungeon with its Keeper and mini-boss passes", () => {
    const result = validateContent(raw());
    expect(result.issues).toEqual([]);
    expect(result.counts.dungeons).toBe(12);
  });

  test("a Keeper must give the Keystone Seed and stay; every wind-up is shown long enough", () => {
    const result = validateContent(
      raw({
        creatures: [
          creature("creature.t_mini", {
            soothed: { gives: [{ item: "item.twig", count: 1 }], stays: false },
            phases: [
              {
                below: 1,
                attacks: [{ kind: "bump", windupSec: 0.1, cooldownSec: 1, range: 1, damage: 1 }],
              },
            ],
          }),
          creature("creature.t_keeper", {
            soothed: { gives: [{ item: "item.dirt", count: 1 }], stays: true },
          }),
        ],
      }),
    );
    const found = result.issues.map((issue) => issue.message);
    expect(found).toContain("gives the Keystone Seed when soothed");
    expect(found.some((m) => m.startsWith("is shown for at least"))).toBe(true);
  });
});

describe("what a dungeon island gives (reachability)", () => {
  test("its chests once it docks, and its creatures' drops to a player with a weapon", () => {
    const { rooms, dungeon } = sample();
    const withLoot = rooms.map((one) =>
      one.id === "room.t_rest"
        ? {
            ...one,
            chests: [
              { at: [CENTER, MID] as [number, number], items: [{ item: "item.t_gem", count: 1 }] },
            ],
          }
        : one,
    );
    const item = (id: string, weapon?: string) => ({
      id,
      name: "n",
      description: "d",
      maxStack: 1,
      sprite: "s",
      tags: [],
      ...(weapon ? { weapon } : {}),
    });
    const keeper = {
      id: "creature.t_keeper",
      name: "n",
      health: 1,
      defense: 0,
      speed: 1,
      size: [1, 1] as [number, number],
      behavior: "wander" as const,
      attacks: [],
      drops: { rolls: [{ item: "item.t_fluff", min: 1, max: 1, chance: 1 }] },
      xp: { skill: "skill.foraging", amount: 1 },
      sprite: "s",
      tags: [],
    };
    const run = (docksAfter: string[], starterItems: string[]) =>
      checkReachability({
        blocks: [],
        items: [item("item.t_gem"), item("item.t_fluff"), item("item.t_blade", "weapon.t")],
        recipes: [],
        tileEntities: [],
        quests: [],
        dungeons: [{ ...dungeon, docksAfter }],
        rooms: withLoot,
        creatures: [keeper],
        starter: { blocks: [], tileEntities: [], items: starterItems },
      }).unreachableItems;
    expect(run(["quest.never"], ["item.t_blade"])).toEqual(["item.t_gem", "item.t_fluff"]);
    expect(run([], [])).toEqual(["item.t_fluff", "item.t_blade"]);
    expect(run([], ["item.t_blade"])).toEqual([]);
  });
});

describe("the Hollow Burrow (5.12, D-106)", () => {
  const burrow = content.dungeons.find((one) => one.id === "dungeon.hollow_burrow");
  const at = (order: string[], id: string) => order.indexOf(`room.${id}`);

  test("its map walks clean from the dock to the Hollow Heart, through all 33 rooms", () => {
    expect(burrow).toBeDefined();
    if (!burrow) return;
    const result = walkDungeon(burrow, look(content.rooms));
    expect(result.problems).toEqual([]);
    expect(result.order).toHaveLength(33);
    expect(result.order[0]).toBe("room.meadow_dock");
    // The surface, then 27 rooms below it (5.12).
    expect(burrow.floors[0]?.rooms).toHaveLength(6);
    expect(burrow.floors.slice(1).flatMap((floor) => floor.rooms)).toHaveLength(27);
  });

  test("the Seed Sling comes before every place only it reaches, the Acorn Key before the Keeper", () => {
    if (!burrow) return;
    const { order } = walkDungeon(burrow, look(content.rooms));
    const prickle = at(order, "archive_prickles_den");
    for (const id of ["archive_hidden_archive", "archive_root_chute", "vault_pollen_hall"]) {
      expect(at(order, id)).toBeGreaterThan(prickle);
    }
    expect(at(order, "vault_hollow_heart")).toBeGreaterThan(at(order, "vault_seed_vault"));
  });
});

describe("the Rootcellar (5.12, D-138)", () => {
  const cellar = content.dungeons.find((one) => one.id === "dungeon.rootcellar");
  const at = (order: string[], id: string) => order.indexOf(`room.${id}`);

  test("its map walks clean from the dock to the Hearthstone, through all 36 rooms", () => {
    expect(cellar).toBeDefined();
    if (!cellar) return;
    const result = walkDungeon(cellar, look(content.rooms));
    expect(result.problems).toEqual([]);
    expect(result.order).toHaveLength(36);
    expect(result.order[0]).toBe("room.mosswood_dock");
    // The surface, then 30 rooms below it (5.12: about 30).
    expect(cellar.floors[0]?.rooms).toHaveLength(6);
    expect(cellar.floors.slice(1).flatMap((floor) => floor.rooms)).toHaveLength(30);
  });

  test("the Ember Lantern comes before every room it lights, the Keeper's key before the Keeper", () => {
    if (!cellar) return;
    const { order } = walkDungeon(cellar, look(content.rooms));
    const thief = at(order, "pantry_thief_den");
    for (const id of ["cellar_brazier_hall", "hearth_moss_walk", "hearth_vault", "hearth_heart"]) {
      expect(at(order, id)).toBeGreaterThan(thief);
    }
    expect(at(order, "hearth_heart")).toBeGreaterThan(at(order, "hearth_vault"));
  });

  test("Old Mossback's moss armor has glowing moss in his room to lead him onto", () => {
    const mossback = content.creatures.find((one) => one.id === "creature.old_mossback");
    expect(mossback?.armor).toEqual({ mul: 0.5, unlessOn: "moss" });
    const heart = content.rooms.find((one) => one.id === "room.hearth_heart");
    const moss = Object.entries(heart?.legend ?? {}).find(
      ([, column]) => column.te === "te.glow_moss",
    );
    expect(moss).toBeDefined();
    expect(heart?.rows.some((row) => row.includes(moss?.[0] ?? "?"))).toBe(true);
  });
});

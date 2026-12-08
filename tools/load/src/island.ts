import { GROUND_Z, HOME_ZONE, balance, content, type PlacedRoom } from "@azalea/content";
import type { CharacterState } from "@azalea/host";
import {
  VILLAGER_MOOD,
  NEW_CHARACTER,
  blockAt,
  gameLookups,
  openDungeon,
  roomsOf,
  type GameState,
  type ItemStack,
  type Cart,
  type TileEntity,
  type Villager,
} from "@azalea/sim";
import { World, house, type House } from "@azalea/sim/testing";

const LOOKUPS = gameLookups(content);

type Box = Parameters<typeof World.of>[0][number];
type Entity = { def: string; at: readonly [number, number, number] };

/** The lawn of the load island: most of the zone, a dirt layer under grass. */
const LAWN = { from: -20, to: 23 } as const;
const GROUND = 8;
const ON = GROUND + 1;

const CROPS = ["turnip", "carrot", "potato", "bean", "flax", "onion", "strawberry"] as const;
const FLOWERS = ["daisy", "clover", "bluebell", "poppy", "marigold", "buttercup"] as const;
const GRAFTS = ["claybark", "flintthorn", "sandwillow"] as const;
const VILLAGERS = ["villager.fern", "villager.bram", "villager.pip", "villager.wren"] as const;
/** Every machine and station of v0.2, each with a campfire beside it for those that need heat. */
const MACHINES = [
  "te.kiln",
  "te.crucible",
  "te.rain_barrel",
  "te.stone_spring",
  "te.compost_barrel",
  "te.bonsai_pot",
  "te.sieve",
  "te.workbench",
  "te.grafting_bench",
  "te.wood_chest",
] as const;

export interface IslandCounts {
  machines: number;
  /** The v0.5 Torque line: its machines, and the trains on their loop. */
  torque: number;
  trains: number;
  crops: number;
  nets: number;
  villagers: number;
  kitchen: number;
  sprinklers: number;
}

type Cell = readonly [number, number];

/** Where the bots with a job stand, and what they aim at (v0.3 spec, 8). */
export interface Jobs {
  /** A bot ships turnips into it. */
  crate: Cell;
  /** A bot cooks turnip soup here from the kitchen's pantry, takes it out and eats it. */
  pot: Cell;
  /** A bot casts from the east edge into the open sky beyond it. */
  fishFrom: Cell;
  fishAt: Cell;
  /** The dungeon's zone, and a spot in each of its busiest fight rooms, one per fighting bot. */
  dungeonZone: string;
  fights: readonly Fight[];
}

/** Where a fighting bot stands, and the creatures its room brings out. */
export interface Fight {
  at: Cell;
  creatures: readonly string[];
}

export type Job = "wander" | "ship" | "cook" | "fish" | "fight";
/**
 * Among eight, four stay home at a job each and four fight in the dungeon
 * (v0.4 spec, 14). Fewer bots take the home jobs first.
 */
export const JOBS: readonly Job[] = [
  "wander",
  "ship",
  "cook",
  "fish",
  "fight",
  "fight",
  "fight",
  "fight",
];

/** The docked dungeon of the load island. */
export const LOAD_DUNGEON = "dungeon.hollow_burrow";

/** The v0.3 corner of the island (v0.3 spec, 8): a Foundry, two furnaces, a kitchen, a crate. */
const V3 = {
  foundry: [13, 13],
  table: [13, 10],
  furnaces: [
    [6, 10],
    [8, 10],
  ],
  /** Six kitchen pieces in a row, with a campfire under the pot and the skillet. */
  kitchen: ["te.pot", "te.skillet", "te.mixing_bowl", "te.sink", "te.counter", "te.pantry"],
  kitchenAt: [6, 16],
  crate: [16, 16],
  sprinklers: [
    [-16, 12],
    [-11, 12],
    [-6, 12],
    [-1, 12],
  ],
} as const;

/**
 * The v0.5 works (v0.5 spec, 14): a Torque line of 40 machines along the
 * south edge, turned by two waterwheels, and a loop of track north of the
 * plaza with two trains of four rolling round it, kept going by boosters.
 */
const V5 = {
  line: { from: -18, to: 21, machines: 21, shafts: 22 },
  machines: ["te.auto_sieve", "te.crusher", "te.press"],
  wheels: [
    [-19, 22],
    [-19, 20],
  ],
  wheelShaft: [-19, 21],
  water: [
    [-20, 22],
    [-19, 23],
    [-20, 20],
    [-19, 19],
  ],
  loop: { x0: -18, x1: -4, y0: -11, y1: -7 },
  boosters: [
    [-15, -11],
    [-7, -7],
    [-18, -9],
    [-4, -9],
  ],
} as const;

type Way = "n" | "e" | "s" | "w";

/** The loop's track, piece by piece with the way each faces (D-157). */
function loopTrack(): { def: string; at: Cell; facing: Way }[] {
  const { x0, x1, y0, y1 } = V5.loop;
  const out: { def: string; at: Cell; facing: Way }[] = [];
  const boosted = (x: number, y: number) => V5.boosters.some(([bx, by]) => bx === x && by === y);
  const piece = (x: number, y: number, facing: Way, curve = false) =>
    out.push({
      def: curve ? "te.track_curve" : boosted(x, y) ? "te.track_booster" : "te.track_straight",
      at: [x, y],
      facing,
    });
  piece(x0, y0, "e", true);
  piece(x1, y0, "s", true);
  piece(x1, y1, "w", true);
  piece(x0, y1, "n", true);
  for (let x = x0 + 1; x < x1; x++) {
    piece(x, y0, "e");
    piece(x, y1, "e");
  }
  for (let y = y0 + 1; y < y1; y++) {
    piece(x0, y, "n");
    piece(x1, y, "n");
  }
  return out;
}

/** Two trains of four rider carts, one on each long side, already rolling. */
function loopTrains(): Cart[] {
  const { y0, y1 } = V5.loop;
  const train = (first: number, xs: number[], y: number, from: Way): Cart[] =>
    xs.map((x, i) => ({
      id: first + i,
      item: "item.rider_cart",
      x,
      y,
      z: ON,
      from,
      t: 0.5,
      speed: 4,
      wind: 0,
      behind: i < xs.length - 1 ? first + i + 1 : null,
      slots: [],
      riders: [],
      throttle: 0,
    }));
  return [...train(1, [-9, -10, -11, -12], y0, "w"), ...train(5, [-13, -12, -11, -10], y1, "e")];
}

export const ISLAND_JOBS: Omit<Jobs, "dungeonZone" | "fights"> = {
  crate: V3.crate,
  pot: V3.kitchenAt,
  fishFrom: [LAWN.to, 7],
  fishAt: [LAWN.to + 1, 7],
};

/**
 * The fight rooms with the most creatures, not the trial or a boss's room, and
 * in each the first spawn cell with open ground under it: where a fighting
 * bot stands, so the room brings its creatures out around it.
 */
function fightSpots(state: GameState): { zoneId: string; spots: Fight[] } {
  const dungeon = content.dungeons.find((one) => one.id === LOAD_DUNGEON);
  if (!dungeon) throw new Error(`no ${LOAD_DUNGEON}`);
  const zone = state.zones[dungeon.template];
  if (!zone) throw new Error("the dungeon did not open");
  const fighters = (room: PlacedRoom) =>
    (room.def.spawns ?? []).filter((one) => {
      const def = LOOKUPS.creature(one.creature);
      return def && def.behavior !== "boss" && !def.brittle;
    });
  const rooms = roomsOf(dungeon, LOOKUPS)
    .filter((room) =>
      (room.def.spawns ?? []).every((one) => LOOKUPS.creature(one.creature)?.behavior !== "boss"),
    )
    .sort((a, b) => fighters(b).length - fighters(a).length || a.x - b.x);
  const spots: Fight[] = [];
  for (const room of rooms) {
    for (const spawn of fighters(room)) {
      const x = room.x + spawn.at[0];
      const y = room.y + spawn.at[1] + 1;
      const open =
        blockAt(zone.grid, x, y, GROUND_Z) !== 0 && blockAt(zone.grid, x, y, GROUND_Z + 1) === 0;
      if (open) {
        spots.push({ at: [x, y], creatures: fighters(room).map((one) => one.creature) });
        break;
      }
    }
  }
  return { zoneId: dungeon.template, spots };
}

/**
 * A full v0.2 island for the load check (docs/23-milestone-v0.2-spec.md, 14):
 * every machine stocked with a recipe's worth of inputs, 40 crops, six flowers
 * and three grafted saplings, six sky nets on the edge, a silk moth, four
 * homes with their villagers, and the first Blooming done. The bots arrive in
 * the middle of it, at the zone's spawn.
 */
export function fullIsland(seed: number): {
  state: GameState;
  counts: IslandCounts;
  jobs: Jobs;
} {
  const boxes: Box[] = [
    {
      block: "block.dirt",
      from: [LAWN.from, LAWN.from, GROUND - 1],
      to: [LAWN.to, LAWN.to, GROUND - 1],
    },
    { block: "block.grass", from: [LAWN.from, LAWN.from, GROUND], to: [LAWN.to, LAWN.to, GROUND] },
  ];
  const entities: Entity[] = [{ def: "te.azalea", at: [2, -3, ON] }];

  // Four homes along the north side.
  const homes: House[] = [-18, -10, -2, 6].map((x) => house({ at: [x, -18] }));
  for (const home of homes) {
    boxes.push(...home.boxes);
    entities.push(...home.entities);
  }

  // Machines in a row, a campfire to the east of each.
  MACHINES.forEach((def, i) => {
    const x = -18 + i * 3;
    entities.push({ def, at: [x, 8, ON] }, { def: "te.campfire", at: [x + 1, 8, ON] });
  });

  // Forty crops on wet farmland, two rows of twenty.
  let crops = 0;
  for (let row = 0; row < 2; row++) {
    for (let i = 0; i < 20; i++) {
      const at = [-18 + i, 13 + row, GROUND] as const;
      boxes.push({ block: "block.farmland_wet", from: at });
      entities.push({ def: `te.crop_${CROPS[crops % CROPS.length]}`, at: [at[0], at[1], ON] });
      crops += 1;
    }
  }
  FLOWERS.forEach((name, i) => entities.push({ def: `te.flower_${name}`, at: [-18 + i, 18, ON] }));
  GRAFTS.forEach((name, i) =>
    entities.push({ def: `te.sapling_${name}`, at: [-10 + i * 2, 18, ON] }),
  );

  // Six nets on the east edge, open to the sky beyond.
  const nets = 6;
  for (let i = 0; i < nets; i++) {
    entities.push({ def: i % 2 ? "te.silk_net" : "te.twine_net", at: [LAWN.to, -6 + i * 2, ON] });
  }
  // A silk moth on a leaf block.
  boxes.push({ block: "block.heartwood_leaves", from: [20, 20, ON] });
  entities.push({ def: "te.silk_moth", at: [20, 20, ON + 1] });

  // The Foundry: a brick floor in the lawn, its ring on top, a casting table at the faucet.
  const [fx, fy] = V3.foundry;
  for (let dy = -2; dy <= 0; dy++) {
    for (let dx = -1; dx <= 1; dx++) {
      boxes.push({ block: "block.foundry_brick", from: [fx + dx, fy + dy, GROUND] });
      if (dx === 0 && dy >= -1) continue;
      if (dx === 1 && dy === -1)
        entities.push({ def: "te.foundry_drain", at: [fx + dx, fy + dy, ON] });
      else if (dx === 0) entities.push({ def: "te.foundry_faucet", at: [fx, fy + dy, ON] });
      else boxes.push({ block: "block.foundry_brick", from: [fx + dx, fy + dy, ON] });
    }
  }
  entities.push({ def: "te.foundry", at: [fx, fy, ON] });
  entities.push({ def: "te.casting_table", at: [V3.table[0], V3.table[1], ON] });
  for (const [x, y] of V3.furnaces) entities.push({ def: "te.furnace", at: [x, y, ON] });
  V3.kitchen.forEach((def, i) =>
    entities.push({ def, at: [V3.kitchenAt[0] + i, V3.kitchenAt[1], ON] }),
  );
  for (const dx of [0, 1]) {
    entities.push({ def: "te.campfire", at: [V3.kitchenAt[0] + dx, V3.kitchenAt[1] + 1, ON] });
  }
  entities.push({ def: "te.shipping_crate", at: [V3.crate[0], V3.crate[1], ON] });
  for (const [x, y] of V3.sprinklers) entities.push({ def: "te.sprinkler_copper", at: [x, y, ON] });

  // The v0.5 works: the Torque line and the loop of track.
  const { line } = V5;
  for (let x = line.from; x <= line.to; x++) {
    const def = V5.machines[(x - line.from) % V5.machines.length] ?? "te.auto_sieve";
    entities.push(
      { def, at: [x, line.machines, ON] },
      { def: "te.shaft", at: [x, line.shafts, ON] },
    );
  }
  for (const [x, y] of V5.wheels) entities.push({ def: "te.waterwheel", at: [x, y, ON] });
  entities.push({ def: "te.shaft", at: [V5.wheelShaft[0], V5.wheelShaft[1], ON] });
  for (const [x, y] of V5.water) boxes.push({ block: "block.water", from: [x, y, ON] });
  const track = loopTrack();
  for (const piece of track) entities.push({ def: piece.def, at: [piece.at[0], piece.at[1], ON] });

  const world = World.of(boxes, entities, { rules: true, seed });
  const zoneId = Object.keys(world.state.zones)[0] ?? "home";
  const zone = world.state.zones[zoneId];
  if (!zone) throw new Error("no zone");

  // Stock every machine that works by itself with the inputs of its first recipe.
  const stocked = new Map(zone.tileEntities);
  for (const [key, entity] of zone.tileEntities) stocked.set(key, stock(entity));
  const patch = (x: number, y: number, change: (entity: TileEntity) => TileEntity) => {
    const key = `${x},${y},${ON}`;
    const entity = stocked.get(key);
    if (!entity) throw new Error(`nothing at ${key}`);
    stocked.set(key, change(entity));
  };
  // Formed and fed: copper chunks melting on magma, the faucet open onto an ingot cast.
  patch(fx, fy, (entity) => ({
    ...entity,
    state: {
      ...entity.state,
      foundry: {
        formed: true,
        rotation: 0,
        tank: [],
        magmaMb: balance.foundry.magmaMb,
        melting: [],
        doneAtTick: null,
        pausedTicks: null,
      },
      ...(entity.state.processor
        ? {
            processor: {
              ...entity.state.processor,
              in: entity.state.processor.in.map(() => ({ item: "item.copper_chunk", count: 16 })),
            },
          }
        : {}),
    },
  }));
  patch(fx, fy - 2, (entity) => ({
    ...entity,
    state: { ...entity.state, faucet: { open: true } },
  }));
  for (const piece of track) {
    patch(piece.at[0], piece.at[1], (entity) => ({
      ...entity,
      state: { ...entity.state, facing: piece.facing },
    }));
  }
  patch(V3.table[0], V3.table[1], (entity) =>
    entity.state.processor
      ? {
          ...entity,
          state: {
            ...entity.state,
            processor: { ...entity.state.processor, in: [{ item: "item.cast_ingot", count: 1 }] },
          },
        }
      : entity,
  );
  // The pantry holds what the soup takes.
  patch(V3.kitchenAt[0] + V3.kitchen.indexOf("te.pantry"), V3.kitchenAt[1], (entity) => {
    const slots = entity.state.container?.slots ?? [];
    const filled = slots.map((_, i) =>
      i % 2 === 0 ? { item: "item.turnip", count: 64 } : { item: "item.water_cup", count: 64 },
    );
    return { ...entity, state: { ...entity.state, container: { slots: filled } } };
  });

  const villagers: Record<string, Villager> = {};
  VILLAGERS.forEach((id, i) => {
    const home = homes[i];
    if (!home) return;
    const [x, y, z] = home.bed;
    villagers[id] = {
      arrivedOnDay: 1,
      home: { x, y, z },
      pos: { x: 2.5 + i, y: -1.5, h: 2 * ON },
      goal: "home",
      facing: "down",
      path: null,
      asleep: false,
      ...VILLAGER_MOOD,
    };
  });

  const island: GameState = {
    ...world.state,
    zones: {
      ...world.state.zones,
      [zoneId]: { ...zone, tileEntities: stocked, carts: loopTrains(), nextCartId: 9 },
    },
    blooms: 1,
    flags: { ...world.state.flags, "bloom.1": true },
    villagers,
  };
  // The Hollow Burrow docked at the island's edge (v0.4 spec, 14).
  const dungeon = content.dungeons.find((one) => one.id === LOAD_DUNGEON);
  if (!dungeon) throw new Error(`no ${LOAD_DUNGEON}`);
  const state = openDungeon(
    island,
    dungeon,
    { content, balance },
    { zoneId, x: LAWN.from + 0.5, y: 0.5, h: 2 * ON },
  );
  const fights = fightSpots(state);
  return {
    state,
    jobs: { ...ISLAND_JOBS, dungeonZone: fights.zoneId, fights: fights.spots },
    counts: {
      machines: MACHINES.length + 1 + V3.furnaces.length,
      torque: line.to - line.from + 1,
      trains: 2,
      crops,
      nets,
      villagers: Object.keys(villagers).length,
      kitchen: V3.kitchen.length,
      sprinklers: V3.sprinklers.length,
    },
  };
}

/** A machine that works by itself, filled with what its first all-item recipe needs, many times over. */
function stock(entity: TileEntity): TileEntity {
  const def = LOOKUPS.tileEntityDef(entity.def);
  const processor = def?.components.find((c) => c.kind === "processor");
  if (!processor || processor.kind !== "processor" || !processor.auto || !entity.state.processor) {
    return entity;
  }
  const { inSlots } = processor.auto;
  // A tag (fuel) is filled with the first thing that has it.
  const itemFor = (ref: { item: string } | { tag: string }) =>
    "item" in ref ? ref.item : content.items.find((item) => item.tags.includes(ref.tag))?.id;
  const recipe = LOOKUPS.recipesAt(processor.station).find(
    (one) => one.inputs.length > 0 && one.inputs.length <= inSlots && !one.fluidIn,
  );
  if (!recipe) return entity;
  const slots = entity.state.processor.in.map((_, slot) => {
    const input = recipe.inputs[slot];
    const item = input && itemFor(input.ref);
    if (!item) return null;
    return { item, count: LOOKUPS.item(item)?.maxStack ?? 1 };
  });
  return {
    ...entity,
    state: { ...entity.state, processor: { ...entity.state.processor, in: slots } },
  };
}

/**
 * A bot's saved character, so it comes in where its job is, with what the job
 * takes: turnips to ship, a rod to fish, soup already in its cookbook.
 */
export function botCharacter(profileId: string, job: Job, jobs: Jobs, index = 0): CharacterState {
  const fightAt = jobs.fights[index % Math.max(1, jobs.fights.length)];
  if (job === "fight" && !fightAt) throw new Error("the dungeon has no fight room to stand in");
  const at: Cell =
    job === "fight" && fightAt
      ? fightAt.at
      : job === "ship"
        ? [jobs.crate[0], jobs.crate[1] - 1]
        : job === "cook"
          ? [jobs.pot[0], jobs.pot[1] - 1]
          : job === "fish"
            ? jobs.fishFrom
            : [2, 0];
  const size = balance.inventory.hotbarSlots + balance.inventory.bagSlots;
  const items: ItemStack[] = [
    { item: "item.wood_rod", count: 1 },
    { item: "item.turnip", count: 64 },
    { item: "item.cobblestone", count: 64 },
  ];
  // A shipper's bag is full of turnips, a stack for each trip to the crate.
  if (job === "ship") {
    while (items.length < size) items.push({ item: "item.turnip", count: 64 });
  }
  // A fighter carries the twig blade and stands in a room of the dungeon.
  const weapons = NEW_CHARACTER.weapons.map((slot, i) =>
    job === "fight" && i === 0 ? { item: "item.twig_blade", count: 1 } : slot,
  );
  return {
    ...NEW_CHARACTER,
    profileId,
    name: profileId,
    appearance: { hair: 0, outfit: 0 },
    zoneId: job === "fight" ? jobs.dungeonZone : HOME_ZONE,
    weapons,
    pos: { x: at[0] + 0.5, y: at[1] + 0.5, h: 2 * ON },
    inventory: Array.from({ length: size }, (_, slot) => items[slot] ?? null),
    selected: 0,
    activity: null,
    cookbook: ["item.turnip_soup"],
  };
}

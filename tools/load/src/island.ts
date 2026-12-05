import { content } from "@azalea/content";
import { gameLookups, type GameState, type TileEntity, type Villager } from "@azalea/sim";
import { World, house, type House } from "@azalea/sim/testing";

const LOOKUPS = gameLookups(content);

type Box = Parameters<typeof World.of>[0][number];
type Entity = { def: string; at: readonly [number, number, number] };

/** The lawn of the load island: most of the zone, a dirt layer under grass. */
const LAWN = { from: -20, to: 23 } as const;
const GROUND = 8;
const ON = GROUND + 1;

const CROPS = ["turnip", "carrot", "potato", "bean", "flax"] as const;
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
  crops: number;
  nets: number;
  villagers: number;
}

/**
 * A full v0.2 island for the load check (docs/23-milestone-v0.2-spec.md, 14):
 * every machine stocked with a recipe's worth of inputs, 40 crops, six flowers
 * and three grafted saplings, six sky nets on the edge, a silk moth, four
 * homes with their villagers, and the first Blooming done. The bots arrive in
 * the middle of it, at the zone's spawn.
 */
export function fullIsland(seed: number): { state: GameState; counts: IslandCounts } {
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

  const world = World.of(boxes, entities, { rules: true, seed });
  const zoneId = Object.keys(world.state.zones)[0] ?? "home";
  const zone = world.state.zones[zoneId];
  if (!zone) throw new Error("no zone");

  // Stock every machine that works by itself with the inputs of its first recipe.
  const stocked = new Map(zone.tileEntities);
  for (const [key, entity] of zone.tileEntities) stocked.set(key, stock(entity));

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
    };
  });

  const state: GameState = {
    ...world.state,
    zones: { ...world.state.zones, [zoneId]: { ...zone, tileEntities: stocked } },
    blooms: 1,
    flags: { ...world.state.flags, "bloom.1": true },
    villagers,
  };
  return {
    state,
    counts: { machines: MACHINES.length, crops, nets, villagers: Object.keys(villagers).length },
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
  const recipe = LOOKUPS.recipesAt(processor.station).find(
    (one) => one.inputs.length <= inSlots && one.inputs.every((input) => "item" in input.ref),
  );
  if (!recipe) return entity;
  const slots = entity.state.processor.in.map((_, slot) => {
    const input = recipe.inputs[slot];
    if (!input || !("item" in input.ref)) return null;
    const item = input.ref.item;
    return { item, count: LOOKUPS.item(item)?.maxStack ?? 1 };
  });
  return {
    ...entity,
    state: { ...entity.state, processor: { ...entity.state.processor, in: slots } },
  };
}

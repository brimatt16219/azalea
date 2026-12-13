import {
  GROUND_Z,
  HOME_ZONE,
  REGION_CLIMATE,
  WILD_HIVES,
  activeAllele,
  beeSpecies,
  beeTraits,
  breedBees,
  pureBee,
  suitsClimate,
} from "@azalea/content";
import {
  createTileEntity,
  type BeeInstance,
  type ItemStack,
  type TileEntity,
} from "../world/tileEntities";
import type { Draft, ZoneDraft } from "./draft";
import { blockAt } from "../world/grid";
import { huntCells } from "./festivals";
import { addStacks } from "./inventory";
import { isNight, statOf } from "./skills";
import type { Cell, GameReject, Player } from "./state";

type Outcome = GameReject | undefined;

/**
 * Bees (docs/29-milestone-v0.8-spec.md, 5.3 and 6.2, D-275, D-292). A princess
 * and a drone in an apiary become a queen; she works on one live event per
 * apiary while her flowers grow near, it is day, dry and her climate, and her
 * lifespan runs only while she works. At its end she leaves a princess and
 * her drones. Nothing is lost while she waits.
 */

export const QUEEN = "item.queen";
export const PRINCESS = "item.princess";
export const DRONE = "item.drone";
export const APIARY_TAG = "apiary";

export const beeOf = (stack: ItemStack | null | undefined): BeeInstance | undefined =>
  stack?.inst && "bee" in stack.inst ? stack.inst.bee : undefined;

/** A pure bee of a species in a role, its genes unread. */
export function beeStack(species: string, role: "princess" | "drone"): ItemStack | undefined {
  const def = beeSpecies(species);
  if (!def) return undefined;
  return {
    item: role === "princess" ? PRINCESS : DRONE,
    count: 1,
    inst: { bee: { role, genes: pureBee(def) } },
  };
}

/** The slots of an apiary or a bee house: the two bees, its frames and its combs. */
function layout(entity: TileEntity, zone: ZoneDraft) {
  const house = zone.entityDef(entity)?.tags.includes("bee_house") ?? false;
  return house ? { frames: [] as number[], out: 2 } : { frames: [2, 3, 4], out: 5 };
}

const hiveKey = (cell: Cell) => `hive:${cell.x},${cell.y},${cell.z}`;

function slotsOf(entity: TileEntity): (ItemStack | null)[] {
  return [...(entity.state.container?.slots ?? [])];
}

function putSlots(
  zone: ZoneDraft,
  entity: TileEntity,
  slots: readonly (ItemStack | null)[],
  hive?: TileEntity["state"]["hive"],
): void {
  const container = entity.state.container;
  if (!container) return;
  const state = { ...entity.state, container: { ...container, slots } };
  zone.putEntity(
    { ...entity, state: hive === undefined ? state : { ...state, hive } },
    "container",
  );
}

/**
 * After anything moves in or out of an apiary: a princess and a drone become a
 * queen, and a queen's cycle is set going if it is not.
 */
export function wakeApiary(draft: Draft, zone: ZoneDraft, cell: Cell): void {
  const entity = zone.entity(cell.x, cell.y, cell.z);
  if (!entity || !zone.entityDef(entity)?.tags.includes(APIARY_TAG)) return;
  const slots = slotsOf(entity);
  const princess = beeOf(slots[0]);
  const drone = beeOf(slots[1]);
  if (princess?.role === "princess" && drone?.role === "drone") {
    const life = beeTraits(princess.genes).lifespan;
    slots[0] = {
      item: QUEEN,
      count: 1,
      inst: {
        bee: {
          role: "queen",
          genes: princess.genes,
          mate: drone.genes,
          cycles: life,
          ...(princess.known ? { known: true } : {}),
        },
      },
    };
    const left = slots[1];
    slots[1] = left && left.count > 1 ? { ...left, count: left.count - 1 } : null;
    putSlots(zone, entity, slots);
    draft.count("queens", activeAllele(princess.genes, "species"));
  }
  const queen = beeOf(slots[0]);
  if (queen?.role !== "queen") {
    zone.cancel(hiveKey(cell));
    const now = zone.entity(cell.x, cell.y, cell.z);
    if (now?.state.hive) putSlots(zone, now, slotsOf(now), undefined);
    return;
  }
  if (!zone.hasEvent(hiveKey(cell))) scheduleHive(draft, zone, cell, queen);
}

function scheduleHive(draft: Draft, zone: ZoneDraft, cell: Cell, queen: BeeInstance): void {
  // The bumble familiar: bees near its character work a little faster (v0.9, 5.5).
  const speed = beeTraits(queen.genes).speed * bumbleNear(draft, zone, cell);
  zone.schedule({
    atTick: zone.after(draft.balance.bees.cycleSec / speed),
    key: hiveKey(cell),
    kind: "hive",
    ...cell,
  });
}

/** Why a queen is not working now, or undefined when she can. */
export function hiveWait(
  draft: Draft,
  zone: ZoneDraft,
  cell: Cell,
  queen: BeeInstance,
): string | undefined {
  const traits = beeTraits(queen.genes);
  const own = beeSpecies(traits.species);
  if (!traits.nocturnal && isNight(draft)) return "night";
  if (!traits.rainproof && draft.weather.today === "weather.rain") return "rain";
  const region = zoneRegion(draft, zone);
  const here = REGION_CLIMATE[region ?? ""] ?? "temperate";
  if (own && !suitsClimate(own.climate, traits.tolerance, here)) return "climate";
  if (!flowerNear(draft, zone, cell, traits.flower)) return "no_flower";
  return undefined;
}

function zoneRegion(draft: Draft, zone: ZoneDraft): string | undefined {
  return zone.island
    ? draft.lookups.island(zone.island)?.region
    : zone.drift
      ? draft.drifting.find((drift) => drift.id === zone.drift)?.region
      : draft.sky.region;
}

/** A crop or flower of the type within reach (`any`: anything that grows). */
/**
 * What `flowerNear` found, kept per zone draft while no piece comes, goes or
 * changes kind: it reads only which pieces stand (v0.8, 14).
 */
const flowersFound = new WeakMap<ZoneDraft, { shapes: number; found: Map<string, boolean> }>();

function flowerNear(draft: Draft, zone: ZoneDraft, cell: Cell, type: string): boolean {
  let known = flowersFound.get(zone);
  if (!known || known.shapes !== zone.entityShapes) {
    known = { shapes: zone.entityShapes, found: new Map() };
    flowersFound.set(zone, known);
  }
  const key = `${cell.x},${cell.y},${cell.z}:${type}`;
  const kept = known.found.get(key);
  if (kept !== undefined) return kept;
  const found = lookForFlower(draft, zone, cell, type);
  known.found.set(key, found);
  return found;
}

function lookForFlower(draft: Draft, zone: ZoneDraft, cell: Cell, type: string): boolean {
  const reach = draft.balance.bees.flowerTiles;
  for (let dy = -reach; dy <= reach; dy++) {
    for (let dx = -reach; dx <= reach; dx++) {
      for (let dz = -2; dz <= 2; dz++) {
        const entity = zone.entity(cell.x + dx, cell.y + dy, cell.z + dz);
        if (!entity) continue;
        const def = zone.entityDef(entity);
        if (!def) continue;
        const growable = def.components.find((c) => c.kind === "growable");
        const magic = def.components.some((c) => c.kind === "magicFlower");
        if (!growable && !magic) continue;
        if (type === "any") return true;
        const tag = `flower_${type}`;
        if (def.tags.includes(tag)) return true;
        if (growable?.kind === "growable") {
          const species = draft.lookups.species(growable.species);
          const first =
            species && species.kind !== "tree" ? species.harvest.rolls[0]?.item : undefined;
          if (first && draft.lookups.item(first)?.tags.includes(tag)) return true;
        }
      }
    }
  }
  return false;
}

/** One cycle of a queen (6.2): combs and a cycle if she works, her offspring at her end. */
export function hiveEvent(draft: Draft, zone: ZoneDraft, cell: Cell): void {
  const entity = zone.entity(cell.x, cell.y, cell.z);
  if (!entity || !zone.entityDef(entity)?.tags.includes(APIARY_TAG)) return;
  const slots = slotsOf(entity);
  const queen = beeOf(slots[0]);
  if (queen?.role !== "queen") return;
  const rules = draft.balance.bees;
  const { frames, out } = layout(entity, zone);
  const traits = beeTraits(queen.genes);
  const outputs = slots.slice(out);
  const frameStacks = frames
    .map((at) => slots[at])
    .filter((s): s is ItemStack => s !== null && s !== undefined);
  const has = (tag: string) =>
    frameStacks.some((stack) => draft.lookups.item(stack.item)?.tags.includes(tag));

  // Her life is done: a princess and her drones, each with one allele per gene from each.
  if ((queen.cycles ?? 0) <= 0) {
    const mate = queen.mate ?? queen.genes;
    const options = {
      region: zoneRegion(draft, zone),
      mutationMul: has("frame_mutation") ? rules.frameMutation : 1,
    };
    const dice = { next: () => draft.rng.next() };
    const born: ItemStack[] = [];
    const drones = rules.drones + (has("frame_proven") ? 1 : 0);
    // The first bee of a mutated kind is sure by the `mutationPity`th child of its pair that
    // could have turned and did not, so bad luck never holds a line back (D-313).
    const sure = (result: string) =>
      !draft.counters[`bees_bred:${result}`] &&
      (draft.counters[`bee_tries:${result}`] ?? 0) + 1 >= rules.mutationPity;
    for (let n = 0; n <= drones; n++) {
      const child = breedBees(queen.genes, mate, dice, { ...options, sure });
      if (child.tried) draft.count("bee_tries", child.tried);
      const role = n === 0 ? "princess" : "drone";
      born.push({
        item: role === "princess" ? PRINCESS : DRONE,
        count: 1,
        inst: { bee: { role, genes: child.genes } },
      });
      const species = activeAllele(child.genes, "species");
      draft.count("bees_bred", species);
      if (child.mutated) draft.count("bee_mutations", species);
    }
    const added = addStacks(outputs, born, draft.lookups.item);
    if (added.left.length > 0) {
      // No room: she waits, with nothing lost, until the combs are taken out.
      putSlots(zone, entity, slots, {
        species: traits.species,
        cycles: 0,
        working: false,
        why: "full",
      });
      scheduleHive(draft, zone, cell, queen);
      return;
    }
    const next = [null, ...slots.slice(1, out), ...added.slots];
    putSlots(zone, entity, next, undefined);
    zone.cancel(hiveKey(cell));
    draft.out.push({ type: "hive", zoneId: zone.id, ...cell, done: true });
    return;
  }

  const why = hiveWait(draft, zone, cell, queen);
  if (why) {
    putSlots(zone, entity, slots, {
      species: traits.species,
      cycles: queen.cycles ?? 0,
      working: false,
      why,
    });
    scheduleHive(draft, zone, cell, queen);
    return;
  }
  // Combs: her speed times the frames, the fraction by the dice.
  let mul = traits.speed;
  if (has("frame_plain")) mul *= 1 + rules.framePlain;
  if (has("frame_proven")) mul *= 1 + rules.frameProven;
  const whole = Math.floor(mul);
  const count = whole + (draft.rng.chance(mul - whole) ? 1 : 0);
  const comb = `item.comb_${traits.species.slice("bee.".length)}`;
  const added =
    count > 0
      ? addStacks(outputs, [{ item: comb, count }], draft.lookups.item)
      : { slots: outputs, left: [] };
  if (added.left.length > 0) {
    putSlots(zone, entity, slots, {
      species: traits.species,
      cycles: queen.cycles ?? 0,
      working: false,
      why: "full",
    });
    scheduleHive(draft, zone, cell, queen);
    return;
  }
  const worn = slots.slice(0, out).map((stack, at) => {
    if (!frames.includes(at) || !stack) return stack ?? null;
    const max = draft.lookups.item(stack.item)?.charges?.max ?? 1;
    const left = (stack.inst && "charges" in stack.inst ? stack.inst.charges : max) - 1;
    return left > 0 ? { ...stack, inst: { charges: left } } : null;
  });
  const cycles = (queen.cycles ?? 0) - 1;
  worn[0] = { item: QUEEN, count: 1, inst: { bee: { ...queen, cycles } } };
  const next = [...worn, ...added.slots];
  putSlots(zone, entity, next, { species: traits.species, cycles, working: true });
  // A worn frame breaks into its wood, beside the apiary.
  for (const at of frames) {
    if (slots[at] && !next[at]) {
      const empty = draft.lookups.item(slots[at]?.item ?? "")?.charges?.emptyItem;
      if (empty) zone.spawnDrops(draft.stacksOf(empty, 1), cell.x + 0.5, cell.y + 0.5, 2 * cell.z);
    }
  }
  draft.count("bee_cycles", traits.species);
  scheduleHive(draft, zone, cell, { ...queen, cycles });
}

/** A queen may not be lifted out of a working apiary by hand: Clover calms her (5.14). */
export function queenHeld(
  zone: ZoneDraft,
  open: Cell | null,
  from: { c: string; slot: number },
): boolean {
  if (!open || from.c !== "container" || from.slot !== 0) return false;
  const entity = zone.entity(open.x, open.y, open.z);
  if (!entity || !zone.entityDef(entity)?.tags.includes(APIARY_TAG)) return false;
  return beeOf(entity.state.container?.slots[0])?.role === "queen";
}

/** Clover's calm a hive (5.14): the queen of an apiary goes to the bag, her cycles kept. */
export function calmHive(draft: Draft, player: Player, zone: ZoneDraft, cell: Cell): Outcome {
  const entity = zone.entity(cell.x, cell.y, cell.z);
  if (!entity || !zone.entityDef(entity)?.tags.includes(APIARY_TAG)) return "wrong_target";
  const slots = slotsOf(entity);
  const queen = slots[0];
  if (beeOf(queen)?.role !== "queen" || !queen) return "missing";
  const added = addStacks(player.inventory, [queen], draft.lookups.item);
  if (added.left.length > 0) return "inventory_full";
  slots[0] = null;
  putSlots(zone, entity, slots, undefined);
  zone.cancel(hiveKey(cell));
  draft.setPlayer({ ...player, inventory: added.slots });
  draft.out.push({ type: "inventory", profileId: player.profileId });
  return undefined;
}

/** Reads the bee in hand (the Analyzer, Clover's read a bee): its genes become known. */
export function readBee(draft: Draft, player: Player): Outcome {
  const held = player.inventory[player.selected];
  const bee = beeOf(held);
  if (!held || !bee) return "missing";
  if (bee.known) return "already_known";
  const inventory = player.inventory.slice();
  inventory[player.selected] = { ...held, inst: { bee: { ...bee, known: true } } };
  draft.setPlayer({ ...player, inventory });
  draft.out.push({ type: "inventory", profileId: player.profileId });
  draft.count("analyzed", activeAllele(bee.genes, "species"));
  return undefined;
}

// Wild hives (5.3)

/** True when a scoop in hand breaks a wild hive: it gives its princess and drone. */
export function scoopHive(
  draft: Draft,
  player: Player,
  zone: ZoneDraft,
  entity: TileEntity,
): boolean {
  const def = zone.entityDef(entity);
  if (!def?.tags.includes("wild_hive")) return false;
  const species = def.tags.find((tag) => tag.startsWith("bee."));
  const held = player.inventory[player.selected];
  if (!species || !held || !draft.lookups.item(held.item)?.tags.includes("scoop")) return false;
  const bees = [beeStack(species, "princess"), beeStack(species, "drone")].filter(
    (s): s is ItemStack => s !== undefined,
  );
  draft.give(player.profileId, bees);
  draft.wildHives = { ...draft.wildHives, [species]: draft.clock.day };
  draft.count("hives_scooped", species);
  return true;
}

/** The zone a wild species' hive appears in, if it is built (home, or its island). */
function hiveZone(draft: Draft, where: string): ZoneDraft | undefined {
  if (where === "home") return draft.zone(HOME_ZONE);
  const island = draft.lookups.island(where);
  const dungeon = island ? draft.lookups.dungeon(island.dungeon) : undefined;
  return dungeon ? draft.zone(dungeon.template) : undefined;
}

/** At 6:00, each wild hive that is gone and has grown back appears again (5.3). */
export function hivesMorning(draft: Draft): void {
  const rules = draft.balance.bees;
  for (const [species, where] of Object.entries(WILD_HIVES)) {
    const zone = hiveZone(draft, where);
    if (!zone) continue;
    const te = `te.wild_hive_${species.slice("bee.".length)}`;
    const def = draft.lookups.tileEntityDef(te);
    if (!def) continue;
    if ([...zone.tileEntities.values()].some((one) => one.def === te)) continue;
    const taken = draft.wildHives[species];
    if (taken !== undefined && draft.clock.day < taken + rules.hiveDays) continue;
    // The meadow hive comes home once Clover lives on the island.
    if (where === "home" && !draft.villagers["villager.clover"]?.home) continue;
    const cells = hiveCells(draft, zone, where).map((cell) => ({
      cell,
      at: hashCell(`${species}:${draft.clock.day}:${cell.x},${cell.y}`),
    }));
    cells.sort((a, b) => a.at - b.at);
    const chosen = cells[0]?.cell;
    if (!chosen) continue;
    zone.putEntity(createTileEntity(def, chosen.x, chosen.y, chosen.z));
  }
}

/** Where a hive may appear: open ground; at home near flowers, on an island by its outpost. */
function hiveCells(draft: Draft, zone: ZoneDraft, where: string): Cell[] {
  const all = huntCells(draft, zone);
  if (where === "home") {
    // A flower is a growing flower species (its piece is tagged decor, not
    // flower, D-313) or a magic flower.
    const isFlower = (one: TileEntity) => {
      const def = zone.entityDef(one);
      if (!def) return false;
      if (def.tags.includes("flower")) return true;
      return def.components.some(
        (c) =>
          c.kind === "magicFlower" ||
          (c.kind === "growable" && draft.lookups.species(c.species)?.kind === "flower"),
      );
    };
    const flowers = [...zone.tileEntities.values()].filter(isFlower);
    const need = draft.balance.bees.meadowFlowers;
    return all.filter(
      (cell) =>
        flowers.filter((one) => Math.abs(one.x - cell.x) <= 4 && Math.abs(one.y - cell.y) <= 4)
          .length >= need,
    );
  }
  const outpost = draft.lookups.island(where)?.outpost;
  if (!outpost) return all;
  // An island's ground is its own turf, sand or moss (none of it soil): any
  // walkable top on its ground layer with nothing standing on it or over it.
  const pad = 8;
  const cells: Cell[] = [];
  for (let y = outpost.from[1] - pad; y <= outpost.to[1] + pad; y++) {
    for (let x = outpost.from[0] - pad; x <= outpost.to[0] + pad; x++) {
      // Never inside the outpost players build on.
      const inOutpost =
        x >= outpost.from[0] && x <= outpost.to[0] && y >= outpost.from[1] && y <= outpost.to[1];
      if (inOutpost) continue;
      const ground = blockAt(zone.grid, x, y, GROUND_Z);
      if (ground === 0 || !draft.lookups.blockTable.defOf(ground)?.walkableTop) continue;
      if (blockAt(zone.grid, x, y, GROUND_Z + 1) !== 0) continue;
      if (blockAt(zone.grid, x, y, GROUND_Z + 2) !== 0) continue;
      if (zone.entity(x, y, GROUND_Z + 1)) continue;
      cells.push({ x, y, z: GROUND_Z + 1 });
    }
  }
  return cells;
}

function hashCell(text: string): number {
  let hash = 2166136261;
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

/** The fastest a bumble familiar near a hive makes it work: 1 with none. */
function bumbleNear(draft: Draft, zone: ZoneDraft, cell: Cell): number {
  let best = 1;
  for (const player of draft.sortedPlayers()) {
    if (player.zoneId !== zone.id) continue;
    const far = Math.hypot(player.body.x - cell.x - 0.5, player.body.y - cell.y - 0.5);
    if (far > draft.balance.familiars.beeTiles) continue;
    best = Math.max(best, statOf(draft, player, ["beeSpeed"]).mul);
  }
  return best;
}

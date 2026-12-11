import { nightRitualAt } from "./starlight";
import { districtBonus } from "./districts";
import { APIARY_TAG, beeOf, wakeApiary } from "./bees";
import { settleFluidsAround } from "./fluids";
import type {
  ComponentDef,
  Condition,
  RecipeDef,
  TileEntityDef,
  WeightedTable,
} from "@azalea/content";
import { bodyOverlapsCell } from "../movement";
import { SIM_TICK_RATE } from "../context";
import { ZONE_LAYERS, blockAt } from "../world/grid";
import {
  completeTileEntity,
  type ItemStack,
  type Stars,
  type TileEntity,
} from "../world/tileEntities";
import { componentOf, type Draft, type ZoneDraft } from "./draft";
import {
  addStack,
  addStacks,
  canMerge,
  chargesOf,
  countWhere,
  hasRoomFor,
  takeFromSlot,
  takeWhere,
  withSlot,
  type Slots,
} from "./inventory";
import { cardMove, cardSpeed } from "./cards";
import { feedFromFaucets, foundryDone, startFoundry } from "./foundry";
import { addXp, conditionHolds, itemMatcher, workSpeedOf } from "./skills";
import { onSpark, solveAllSpark, solveSparkAround } from "./spark";
import { refreshNectar } from "./nectar";
import { logicControls } from "./signals";
import { distillable, distilled } from "./infusion";
import { onTorque, solveAllTorque, solveTorqueAround } from "./torque";
import type { Cell, GameReject, MachineSlotRef, Player } from "./state";

/**
 * Machines, tanks, generators, hand-worked stations and doors
 * (docs/23-milestone-v0.2-spec.md, 6.4 and 6.5, D-056). Nothing here polls:
 * a machine looks at what it holds when something about it changes, and what
 * it starts ends on the event queue.
 */

type Outcome = GameReject | undefined;
type ProcessorDef = Extract<ComponentDef, { kind: "processor" }>;
type ProcessorState = NonNullable<TileEntity["state"]["processor"]>;
type TankState = NonNullable<TileEntity["state"]["tank"]>;

const FLAT_SIDES = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
] as const;

const EMPTY_TANK: TankState = { fluid: null, mb: 0 };

function setInventory(draft: Draft, player: Player, inventory: Slots): void {
  draft.setPlayer({ ...player, inventory });
  draft.out.push({ type: "inventory", profileId: player.profileId });
}

function validSlot(slots: Slots, slot: number): boolean {
  return Number.isInteger(slot) && slot >= 0 && slot < slots.length;
}

/** What one craft gives. Outputs with a chance are rolled, or all counted when `roll` is false. */
export function craftOutputs(draft: Draft, recipe: RecipeDef, count: number, roll: boolean) {
  const stacks: ItemStack[] = [];
  for (const output of recipe.outputs) {
    let total = 0;
    for (let i = 0; i < count; i++) {
      if (!roll || output.chance === undefined || draft.rng.chance(output.chance)) {
        total += output.count;
      }
    }
    stacks.push(...draft.stacksOf(output.item, total));
  }
  return stacks;
}

/** A tile entity with state for everything its definition has, and that definition. */
function whole(
  zone: ZoneDraft,
  cell: Cell,
): { entity: TileEntity; def: TileEntityDef } | undefined {
  const found = zone.entity(cell.x, cell.y, cell.z);
  const def = found ? zone.entityDef(found) : undefined;
  return found && def ? { entity: completeTileEntity(def, found), def } : undefined;
}

interface Machine {
  readonly entity: TileEntity;
  readonly def: TileEntityDef;
  readonly processor: ProcessorDef;
  readonly state: ProcessorState;
}

/** The machine in a cell: a tile entity whose processor runs by itself. */
export function machineAt(zone: ZoneDraft, cell: Cell): Machine | undefined {
  // Only a machine is completed: ducts and funnels ask this of every chest they pass.
  const raw = zone.entity(cell.x, cell.y, cell.z);
  if (!raw || !componentOf(zone.entityDef(raw), "processor")?.auto) return undefined;
  const found = whole(zone, cell);
  const processor = componentOf(found?.def, "processor");
  const state = found?.entity.state.processor;
  if (!found || !processor?.auto || !state) return undefined;
  return { ...found, processor, state };
}

/** The most heat any source within range gives a cell. */
export function heatAt(draft: Draft, zone: ZoneDraft, cell: Cell): number {
  let best = 0;
  for (const [dx, dy] of FLAT_SIDES) {
    for (let far = 1; far <= draft.balance.machines.heatRange; far++) {
      const source = zone.entity(cell.x + dx * far, cell.y + dy * far, cell.z);
      const heat = source ? componentOf(zone.entityDef(source), "heat") : undefined;
      if (heat) best = Math.max(best, heat.value);
    }
  }
  return best;
}

/** The first recipe of a machine's station that what it holds can make, with its slots afterwards. */
function fit(
  draft: Draft,
  machine: Machine,
): { recipe: RecipeDef; slots: Slots; distilling?: string } | undefined {
  if (machine.processor.distills) return fitDistill(draft, machine);
  const tankDef = componentOf(machine.def, "tank");
  const tank = machine.entity.state.tank ?? EMPTY_TANK;
  for (const recipe of draft.lookups.recipesAt(machine.processor.station)) {
    if (recipe.requires && !conditionHolds(draft, recipe.requires)) continue;
    let slots: Slots | null = machine.state.in;
    for (const input of recipe.inputs) {
      if (!slots) break;
      const matches = itemMatcher(draft, input.ref);
      if (input.consumed === false) {
        if (countWhere(slots, matches) < input.count) slots = null;
      } else {
        slots = takeWhere(slots, matches, input.count);
      }
    }
    if (!slots) continue;
    const { fluidIn, fluidOut } = recipe;
    if (fluidIn && (tank.fluid !== fluidIn.fluid || tank.mb < fluidIn.mb)) continue;
    if (fluidOut) {
      // What is left once the job takes its fluid: a mixer turns all its water to brine (v0.6).
      const leftMb = tank.mb - (fluidIn?.mb ?? 0);
      if (!tankDef?.accepts.includes(fluidOut.fluid)) continue;
      if (leftMb > 0 && tank.fluid !== fluidOut.fluid) continue;
      if (leftMb + fluidOut.mb > tankDef.capacityMb) continue;
    }
    // An aging cask takes only a good below the top (v0.8, 5.5).
    if (recipe.ages && firstStars(machine.state.in, draft, recipe) >= recipe.ages.upTo) continue;
    // Everything it could make must have somewhere to go.
    const made = craftOutputs(draft, recipe, 1, false);
    if (addStacks(machine.state.out, made, draft.lookups.item).left.length > 0) continue;
    return { recipe, slots };
  }
  return undefined;
}

/**
 * An Alembic (v0.7, 5.6, D-256): the first thing in its input that carries
 * aspects goes in, one at a time, under its station's one recipe, if the
 * phials it makes have room.
 */
function fitDistill(
  draft: Draft,
  machine: Machine,
): { recipe: RecipeDef; slots: Slots; distilling: string } | undefined {
  const recipe = draft.lookups.recipesAt(machine.processor.station).find((one) => one.distill);
  if (!recipe) return undefined;
  for (const [slot, stack] of machine.state.in.entries()) {
    if (!stack || !distillable(draft, stack.item)) continue;
    const made = distilled(draft, stack.item);
    if (addStacks(machine.state.out, made, draft.lookups.item).left.length > 0) continue;
    const taken = takeFromSlot(machine.state.in, slot, 1);
    if (taken) return { recipe, slots: taken.slots, distilling: stack.item };
  }
  return undefined;
}

function withoutDistilling<T extends { readonly distilling?: string }>(
  state: T,
): Omit<T, "distilling"> {
  const { distilling, ...rest } = state;
  void distilling;
  return rest;
}

const starsOf = (stars: Stars | undefined) => (stars === undefined ? {} : { stars });

function withoutStars<T extends { readonly stars?: Stars }>(state: T): Omit<T, "stars"> {
  const { stars, ...rest } = state;
  void stars;
  return rest;
}

function withoutBonus<T extends { readonly bonus?: number }>(state: T): Omit<T, "bonus"> {
  const { bonus, ...rest } = state;
  void bonus;
  return rest;
}

/** A recipe's `mutated` more of its output when a mutated flower goes in (v0.7, 5.4). */
function mutatedBonus(recipe: RecipeDef, slots: Slots): { bonus?: number } {
  if (!recipe.mutated) return {};
  const mutated = slots.some(
    (stack) => stack?.inst && "mutation" in stack.inst && stack.inst.mutation,
  );
  return mutated ? { bonus: recipe.mutated } : {};
}

/** Adds a bonus to the first stack made. */
function withBonus(stacks: ItemStack[], bonus: number): ItemStack[] {
  if (bonus <= 0 || !stacks[0]) return stacks;
  const [first, ...rest] = stacks;
  return [{ ...first, count: first.count + bonus }, ...rest];
}

/**
 * The stars a recipe carries from what goes in to what comes out: when one
 * of its inputs names an item with quality and an output has quality too,
 * the stars of the first such stack in the slots (a pot fired in the kiln
 * keeps the stars the wheel gave it, 6.10). Undefined when nothing carries.
 */
export function carriedStars(draft: Draft, recipe: RecipeDef, slots: Slots): Stars | undefined {
  if (!recipe.outputs.some((output) => draft.lookups.item(output.item)?.hasQuality)) {
    return undefined;
  }
  // An aging cask brings a good to its top (v0.8, 5.5).
  if (recipe.ages) return recipe.ages.upTo as Stars;
  // An artisan good keeps the stars of what went in, whatever its kind.
  if (recipe.keepStars) {
    const stars = firstStars(slots, draft, recipe);
    return stars > 0 ? (stars as Stars) : undefined;
  }
  for (const input of recipe.inputs) {
    if (!("item" in input.ref) || !draft.lookups.item(input.ref.item)?.hasQuality) continue;
    const id = input.ref.item;
    const stack = slots.find((held) => held?.item === id);
    const inst = stack?.inst;
    if (inst && "stars" in inst) return inst.stars;
    return undefined;
  }
  return undefined;
}

/** The stars of the first stack in the slots that a recipe's first input takes, 0 for none. */
function firstStars(slots: Slots, draft: Draft, recipe: RecipeDef): number {
  const first = recipe.inputs[0];
  if (!first) return 0;
  const matches = itemMatcher(draft, first.ref);
  const stack = slots.find((held) => held !== null && matches(held.item));
  const inst = stack?.inst;
  return inst && "stars" in inst ? inst.stars : 0;
}

/** What a recipe makes, with the stars it carries put on everything that can hold them. */
export function withStars(
  draft: Draft,
  stacks: ItemStack[],
  stars: Stars | undefined,
): ItemStack[] {
  if (stars === undefined) return stacks;
  return stacks.map((stack) =>
    draft.lookups.item(stack.item)?.hasQuality ? { ...stack, inst: { stars } } : stack,
  );
}

const eventOf = (kind: "proc" | "gen", cell: Cell) => `${kind}:${cell.x},${cell.y},${cell.z}`;

/** How many times faster a thing works for the tiny helper living in it (a compost worm). */
export function helperSpeed(draft: Draft, entity: TileEntity): number {
  const helper = entity.state.helper
    ? draft.lookups.item(entity.state.helper.id)?.helper
    : undefined;
  return helper && "speed" in helper ? helper.speed : 1;
}

/** North, east, south, west: the order of the edges the drift can come from (`weather.current`). */
const COMPASS = [
  [0, -1],
  [1, 0],
  [0, 1],
  [-1, 0],
] as const;

/**
 * For each side of a cell, north first: whether the column beside it is open
 * sky from top to bottom, so the drift can reach it (a sky net).
 */
export function openSides(zone: ZoneDraft, cell: Cell): boolean[] {
  return COMPASS.map(([dx, dy]) => {
    for (let z = 0; z < ZONE_LAYERS; z++) {
      if (blockAt(zone.grid, cell.x + dx, cell.y + dy, z) !== 0) return false;
    }
    return true;
  });
}

/** How close something with a tag must be to count for a `near` boost. */
const NEAR_RANGE = 3;

/** One entry of a weighted table, as stacks (what drifts into a net). */
function pickFrom(draft: Draft, table: WeightedTable): ItemStack[] {
  const total = table.entries.reduce((sum, entry) => sum + entry.weight, 0);
  let at = draft.rng.next() * total;
  const entry = table.entries.find((one) => (at -= one.weight) < 0) ?? table.entries.at(-1);
  if (!entry) return [];
  const count = entry.min === entry.max ? entry.min : draft.rng.int(entry.min, entry.max);
  return draft.stacksOf(entry.item, count);
}

/**
 * Starts a machine that is resting, if it holds what a recipe needs, has room
 * for what that makes, and is warm enough. The inputs are taken at once.
 */
export function startMachine(draft: Draft, zone: ZoneDraft, cell: Cell): void {
  const at = zone.entity(cell.x, cell.y, cell.z);
  if (at && componentOf(zone.entityDef(at), "foundry")) {
    startFoundry(draft, zone, cell);
    return;
  }
  let machine = machineAt(zone, cell);
  if (!machine || machine.state.recipe !== null) return;
  // A machine switch with no signal keeps it from starting (v0.6, 5.5).
  if (machine.entity.state.switchedOff) return;
  // A casting machine takes metal from an open faucet beside it first (6.2).
  if (machine.entity.state.tank && feedFromFaucets(draft, zone, cell)) {
    machine = machineAt(zone, cell);
    if (!machine) return;
  }
  const { needsHeat, needsWater } = machine.processor;
  if (needsHeat !== undefined && heatAt(draft, zone, cell) < needsHeat) return;
  // A fan washes only with water on one of its sides (D-154).
  if (needsWater && !waterBeside(zone, cell)) return;
  const found = fit(draft, machine);
  if (!found) return;

  const { x, y, z } = machine.entity;
  // A processor's own speed (the electric sieve) and its speed cards (v0.6, 6.3).
  // An aging cask's job lasts a period for each star still to come.
  const ages = found.recipe.ages;
  const base = ages
    ? (ages.upTo - firstStars(machine.state.in, draft, found.recipe)) *
      ages.everyDays *
      draft.balance.time.hoursPerDay *
      (draft.balance.time.ticksPerHour / 20)
    : found.recipe.timeSec;
  const sec =
    base /
    helperSpeed(draft, machine.entity) /
    (machine.processor.speed ?? 1) /
    cardSpeed(draft, machine.entity) /
    // A workshop district around it (v0.8, 5.8).
    (1 + districtBonus(draft, zone, "workshop", machine.entity)) /
    // The Hourglass's and the Kiln's night rituals (v0.9, D-357).
    ritualSpeed(draft, zone, machine.entity);
  // A machine on Torque waits for its share: the network sets its finish (6.1).
  // A machine on Spark the same, from its Spark network (v0.6, 6.1).
  const spark = onSpark(zone, machine.entity);
  const torque = onTorque(zone, machine.entity) || spark;
  const doneAtTick = torque ? null : zone.after(sec);
  let tank = machine.entity.state.tank;
  if (found.recipe.fluidIn && tank) {
    const mb = tank.mb - found.recipe.fluidIn.mb;
    tank = { fluid: mb > 0 ? tank.fluid : null, mb };
  }
  zone.putEntity({
    ...machine.entity,
    state: {
      ...machine.entity.state,
      ...(tank ? { tank } : {}),
      processor: {
        ...withoutDistilling(withoutBonus(withoutStars(machine.state))),
        in: found.slots,
        recipe: found.recipe.id,
        ...(found.distilling ? { distilling: found.distilling } : {}),
        doneAtTick,
        ...starsOf(carriedStars(draft, found.recipe, machine.state.in)),
        ...mutatedBonus(found.recipe, machine.state.in),
        ...(torque ? { left: Math.max(1, Math.round(sec * SIM_TICK_RATE)) } : {}),
      },
    },
  });
  // A tank it drew from fills again from its pipes (v0.6, 6.4).
  if (found.recipe.fluidIn && tank) settleFluidsAround(draft, zone, [cell]);
  if (spark) solveSparkAround(draft, zone, [cell]);
  else if (doneAtTick === null) solveTorqueAround(draft, zone, [cell]);
  else
    zone.schedule({ atTick: doneAtTick, key: eventOf("proc", cell), kind: "processDone", x, y, z });
}

/** True when water stands on one of a cell's four sides. */
function waterBeside(zone: ZoneDraft, cell: Cell): boolean {
  return FLAT_SIDES.some(([dx, dy]) =>
    zone.blockDef(cell.x + dx, cell.y + dy, cell.z)?.tags.includes("water"),
  );
}

/** A machine finishes: what it made goes into its output, and it tries to go again. */
export function processDone(draft: Draft, zone: ZoneDraft, cell: Cell): void {
  const at = zone.entity(cell.x, cell.y, cell.z);
  if (at && componentOf(zone.entityDef(at), "foundry")) {
    foundryDone(draft, zone, cell);
    return;
  }
  const machine = machineAt(zone, cell);
  if (!machine) return;
  const recipe = machine.state.recipe ? draft.lookups.recipe(machine.state.recipe) : undefined;
  const { x, y, z } = machine.entity;
  let out: Slots = machine.state.out;
  let tank = machine.entity.state.tank;
  if (recipe) {
    const distilling = machine.state.distilling;
    const made = distilling
      ? distilled(draft, distilling)
      : [
          ...withBonus(
            withStars(draft, craftOutputs(draft, recipe, 1, true), machine.state.stars),
            machine.state.bonus ?? 0,
          ),
          ...(recipe.loot ? zone.roll(recipe.loot, recipe.id) : []),
        ];
    const added = addStacks(out, made, draft.lookups.item);
    out = added.slots;
    // Room was kept for it when it began. Should that ever fail, nothing is lost.
    zone.spawnDrops(added.left, x + 0.5, y + 0.5, 2 * z);
    for (const stack of made) {
      draft.count("crafted", stack.item, stack.count);
      draft.note("made", stack.item, stack.count);
      // Artisan goods, and those an aging cask brought to the top (v0.8, 5.5).
      if (recipe.ages) draft.count("aged", stack.item, stack.count);
      else if (draft.lookups.item(stack.item)?.tags.includes("artisan")) {
        draft.count("artisan_goods", stack.item, stack.count);
      }
    }
    // A machine on Torque has run: what Ember waits for, and the Wind chapter counts (5.1).
    if (onTorque(zone, machine.entity)) {
      draft.count("torque_runs", machine.def.id);
      // A sieve line that runs with nobody near: what the Gale capstone counts (5.13, D-195).
      const near = draft.balance.torque.unattendedTiles;
      const alone = draft
        .sortedPlayers(zone.id)
        .every((one) => Math.hypot(one.body.x - (x + 0.5), one.body.y - (y + 0.5)) > near);
      if (alone && recipe.station === "station.sieve") {
        const things = made.reduce((sum, one) => sum + one.count, 0);
        draft.count("unattended_sieved", machine.def.id, things);
      }
    }
    // The Logistics capstone (5.11): an ore line laddering chunks through the
    // washer or the bath, run by logic, with nobody near.
    if (recipe.station === "station.washer" || recipe.station === "station.chemical_bath") {
      const near = draft.balance.signals.capstoneTiles;
      const alone = draft
        .sortedPlayers(zone.id)
        .every((one) => Math.hypot(one.body.x - (x + 0.5), one.body.y - (y + 0.5)) > near);
      if (alone && logicControls(zone, { x, y, z })) {
        const chunks = recipe.inputs.reduce((sum, one) => sum + one.count, 0);
        draft.count("laddered", machine.def.id, chunks);
      }
    }
    const capacity = componentOf(machine.def, "tank")?.capacityMb ?? 0;
    if (recipe.fluidOut && tank) {
      tank = {
        fluid: recipe.fluidOut.fluid,
        mb: Math.min(capacity, tank.mb + recipe.fluidOut.mb),
      };
    }
  }
  zone.putEntity({
    ...machine.entity,
    state: {
      ...machine.entity.state,
      ...(tank ? { tank } : {}),
      processor: {
        ...withoutDistilling(withoutStars(machine.state)),
        out,
        recipe: null,
        doneAtTick: null,
        ...(machine.state.left !== undefined ? { left: 0 } : {}),
      },
    },
  });
  // What it made of a fluid goes along its pipes (v0.6, 6.4).
  if (recipe?.fluidOut && tank) settleFluidsAround(draft, zone, [cell]);
  startMachine(draft, zone, cell);
  // A machine on Torque that did not go again draws nothing now.
  if (onTorque(zone, machine.entity) && machineAt(zone, cell)?.state.recipe === null) {
    solveTorqueAround(draft, zone, [cell]);
  }
  if (onSpark(zone, machine.entity) && machineAt(zone, cell)?.state.recipe === null) {
    solveSparkAround(draft, zone, [cell]);
  }
}

/** True when some recipe of the machine's station uses the item. */
/** True when a machine takes an item into its input: a villager's job asks too (6.7). */
export function machineTakes(draft: Draft, machine: Machine, item: string): boolean {
  return takes(draft, machine, item);
}

function takes(draft: Draft, machine: Machine, item: string): boolean {
  // A Foundry takes anything that melts (6.2).
  if (componentOf(machine.def, "foundry")) return draft.lookups.item(item)?.melts !== undefined;
  // An Alembic takes anything with aspects that is not already a phial (v0.7, 5.6).
  if (machine.processor.distills) return distillable(draft, item);
  return draft.lookups
    .recipesAt(machine.processor.station)
    .some((recipe) => recipe.inputs.some((input) => itemMatcher(draft, input.ref)(item)));
}

/** Whoever takes what a machine made learns from it, as if they had made it. */
function teach(draft: Draft, profileId: string, station: string, item: string, count: number) {
  for (const recipe of draft.lookups.recipesAt(station)) {
    const output = recipe.outputs.find((one) => one.item === item);
    if (!recipe.xp || !output) continue;
    addXp(draft, profileId, recipe.xp, count / output.count);
    return;
  }
}

/** Moves items between a player and a machine's slots: in to fill it, out to empty it. */
export function machineMove(
  draft: Draft,
  player: Player,
  zone: ZoneDraft,
  cell: Cell,
  move: { from: MachineSlotRef; to: MachineSlotRef; count: number },
): Outcome {
  // A card goes in and out of its own slots (v0.6, 6.3).
  if (move.from.c === "cards" || move.to.c === "cards") {
    const done = cardMove(draft, player, zone, cell, move, (bag) =>
      setInventory(draft, player, bag),
    );
    if (done === undefined) {
      if (onSpark(zone, zone.entity(cell.x, cell.y, cell.z))) solveSparkAround(draft, zone, [cell]);
      startMachine(draft, zone, cell);
    }
    return done;
  }
  const machine = machineAt(zone, cell);
  if (!machine) return "wrong_target";
  const { from: a, to: b, count } = move;
  if (!Number.isInteger(count) || count < 1) return "not_allowed";
  // Things go in through the input and come out of either side. Nothing is put in the output.
  if (!["inv>in", "in>inv", "out>inv"].includes(`${a.c}>${b.c}`)) return "not_allowed";

  const slotsOf = (side: MachineSlotRef["c"]): Slots =>
    side === "inv" ? player.inventory : side === "in" ? machine.state.in : machine.state.out;
  let from = slotsOf(a.c);
  let to = slotsOf(b.c);
  if (!validSlot(from, a.slot)) return "not_allowed";
  if (b.slot !== -1 && !validSlot(to, b.slot)) return "not_allowed";
  const source = from[a.slot];
  if (!source || source.count < count) return "missing_items";
  if (b.c === "in" && !takes(draft, machine, source.item)) return "wrong_target";

  let moved: number;
  if (b.slot === -1) {
    const added = addStack(to, { ...source, count }, draft.lookups.item);
    moved = count - added.left;
    to = added.slots;
  } else {
    const target = to[b.slot] ?? null;
    if (target && !canMerge(target, source)) return "not_allowed";
    const maxStack = draft.lookups.item(source.item)?.maxStack ?? 1;
    moved = Math.min(count, maxStack - (target?.count ?? 0));
    if (moved >= 1) to = withSlot(to, b.slot, { ...source, count: (target?.count ?? 0) + moved });
  }
  if (moved < 1) return "inventory_full";
  from = takeFromSlot(from, a.slot, moved)?.slots ?? from;

  setInventory(draft, player, a.c === "inv" ? from : to);
  zone.putEntity({
    ...machine.entity,
    state: {
      ...machine.entity.state,
      processor: {
        ...machine.state,
        in: a.c === "in" ? from : b.c === "in" ? to : machine.state.in,
        out: a.c === "out" ? from : machine.state.out,
      },
    },
  });
  if (a.c === "out") {
    teach(draft, player.profileId, machine.processor.station, source.item, moved);
  }
  startMachine(draft, zone, cell);
  return undefined;
}

/** The quick way in: the whole held stack goes into the first input slot that takes it. */
export function machineDeposit(draft: Draft, player: Player, zone: ZoneDraft, cell: Cell): Outcome {
  const held = player.inventory[player.selected];
  if (!held) return "wrong_target";
  // A cold machine says so, instead of quietly swallowing things it will not cook.
  const needsHeat = machineAt(zone, cell)?.processor.needsHeat;
  if (needsHeat !== undefined && heatAt(draft, zone, cell) < needsHeat) return "needs_heat";
  return machineMove(draft, player, zone, cell, {
    from: { c: "inv", slot: player.selected },
    to: { c: "in", slot: -1 },
    count: held.count,
  });
}

/** The quick way out: everything a machine has made, as far as it fits in the bag. */
export function machineCollect(draft: Draft, player: Player, zone: ZoneDraft, cell: Cell): Outcome {
  const machine = machineAt(zone, cell);
  const ready = machine?.state.out.filter((stack): stack is ItemStack => stack !== null) ?? [];
  if (!machine || ready.length === 0) return "wrong_target";
  const added = addStacks(player.inventory, ready, draft.lookups.item);
  if (added.slots === player.inventory) return "inventory_full";

  // What did not fit stays in the machine.
  const left = addStacks(
    machine.state.out.map(() => null),
    added.left,
    draft.lookups.item,
  ).slots;
  setInventory(draft, player, added.slots);
  zone.putEntity({
    ...machine.entity,
    state: { ...machine.entity.state, processor: { ...machine.state, out: left } },
  });
  for (const stack of ready) {
    const kept = added.left.find((one) => one.item === stack.item)?.count ?? 0;
    teach(draft, player.profileId, machine.processor.station, stack.item, stack.count - kept);
  }
  startMachine(draft, zone, cell);
  return undefined;
}

// Generators

/** Schedules a resting generator's next roll, while its buffer has room. */
export function startGenerator(draft: Draft, zone: ZoneDraft, cell: Cell): void {
  const found = whole(zone, cell);
  const generator = componentOf(found?.def, "generator");
  const slots = found?.entity.state.container?.slots;
  if (!found || !generator || !slots || found.entity.state.generator?.nextAtTick != null) return;
  // Something that eats makes nothing on an empty stomach.
  const upkeep = found.entity.state.upkeep;
  if (upkeep && (upkeep.napping || upkeep.fedUntilTick <= draft.tick)) return;
  // A table gives one stack of anything, so it needs an empty slot.
  const first = generator.loot?.rolls[0]?.item;
  const room = first
    ? hasRoomFor(slots, { item: first, count: 1 }, draft.lookups.item)
    : slots.some((slot) => slot === null);
  // Some hold only a few, however big their slots are (a mushroom log holds 4).
  const held = slots.reduce((sum, stack) => sum + (stack?.count ?? 0), 0);
  if (!room || (generator.max !== undefined && held >= generator.max)) return;
  const { x, y, z } = found.entity;
  // What makes it faster is looked at now, when the wait starts (6.4).
  const sides = openSides(zone, found.entity);
  let factor = 1;
  for (const boost of generator.boosts ?? []) {
    const holds =
      boost.weather !== undefined
        ? draft.weather.today === boost.weather
        : boost.facingCurrent
          ? sides[draft.weather.current] === true
          : boost.near !== undefined && zone.tagNear(x, y, z, boost.near, NEAR_RANGE);
    if (holds) factor *= boost.factor;
  }
  const nextAtTick = zone.after(generator.everySec / factor);
  // Only when it will next make something changed: nobody needs to be told.
  zone.putEntity(
    { ...found.entity, state: { ...found.entity.state, generator: { nextAtTick } } },
    "container",
  );
  zone.schedule({ atTick: nextAtTick, key: eventOf("gen", cell), kind: "generate", x, y, z });
}

/** True when a block stands within `layers` layers above a cell. */
function coveredAbove(zone: ZoneDraft, cell: Cell, layers: number): boolean {
  for (let up = 1; up <= layers; up++) {
    if (zone.blockDef(cell.x, cell.y, cell.z + up)) return true;
  }
  return false;
}

/** A generator's time has come: its loot goes into its buffer, and it goes again if there is room. */
export function generate(draft: Draft, zone: ZoneDraft, cell: Cell): void {
  const found = whole(zone, cell);
  const generator = componentOf(found?.def, "generator");
  const slots = found?.entity.state.container?.slots;
  if (!found || !generator || !slots) return;
  const { x, y, z } = found.entity;
  // A net that has been walled in catches nothing, and looks again next time.
  const shut = found.def.needsOpenSide === true && !openSides(zone, found.entity).some(Boolean);
  // So does something whose food ran out before this was made.
  const upkeep = found.entity.state.upkeep;
  const hungry = upkeep !== undefined && upkeep.fedUntilTick < draft.tick;
  // Mushrooms want shade: a block within `covered` layers above (6.6).
  const bare =
    generator.covered !== undefined && !coveredAbove(zone, found.entity, generator.covered);
  const caught =
    shut || hungry || bare
      ? []
      : generator.loot
        ? zone.roll(generator.loot, found.entity.def)
        : generator.table
          ? pickFrom(draft, generator.table)
          : [];
  // The Lode's night ritual: a stone spring now and then gives an ore piece (v0.9, D-357).
  if (
    found.entity.def === "te.stone_spring" &&
    caught.length > 0 &&
    nightRitualAt(draft, zone, cell, "lode") &&
    draft.rng.chance(draft.balance.nightRituals.lodePiece)
  ) {
    caught.push({
      item: draft.rng.chance(0.5) ? "item.iron_piece" : "item.copper_piece",
      count: 1,
    });
  }
  for (const stack of caught) draft.note("caught", stack.item, stack.count);
  const added = addStacks(slots, caught, draft.lookups.item);
  zone.spawnDrops(added.left, x + 0.5, y + 0.5, 2 * z);
  zone.putEntity({
    ...found.entity,
    state: {
      ...found.entity.state,
      container: { slots: added.slots },
      generator: { nextAtTick: null },
    },
  });
  startGenerator(draft, zone, cell);
}

/** Someone took things out of a generator's buffer: they learn from it, and it may go on. */
export function tookFromGenerator(
  draft: Draft,
  zone: ZoneDraft,
  profileId: string,
  cell: Cell,
  count: number,
): void {
  const entity = zone.entity(cell.x, cell.y, cell.z);
  const generator = entity ? componentOf(zone.entityDef(entity), "generator") : undefined;
  if (!generator) return;
  addXp(draft, profileId, generator.xp, count);
  // What the wind brought counts for the world (6.7). A spring's stone does not.
  if (generator.table && entity) draft.count("caught", entity.def, count);
  startGenerator(draft, zone, cell);
}

/** The quick way to empty a generator: everything it holds, as far as it fits in the bag. */
export function generatorCollect(
  draft: Draft,
  player: Player,
  zone: ZoneDraft,
  cell: Cell,
): Outcome {
  const found = whole(zone, cell);
  const slots = found?.entity.state.container?.slots;
  if (!found || !slots || !componentOf(found.def, "generator")) return "wrong_target";
  const ready = slots.filter((stack): stack is ItemStack => stack !== null);
  if (ready.length === 0) return "wrong_target";
  const added = addStacks(player.inventory, ready, draft.lookups.item);
  if (added.slots === player.inventory) return "inventory_full";
  const left = addStacks(
    slots.map(() => null),
    added.left,
    draft.lookups.item,
  ).slots;
  const count = (list: readonly ItemStack[]) => list.reduce((sum, one) => sum + one.count, 0);
  setInventory(draft, player, added.slots);
  zone.putEntity({ ...found.entity, state: { ...found.entity.state, container: { slots: left } } });
  tookFromGenerator(draft, zone, player.profileId, cell, count(ready) - count(added.left));
  return undefined;
}

// Tanks

/** Pours the held bucket into a tank: every charge that fits, a charge at a time. */
export function pour(draft: Draft, player: Player, zone: ZoneDraft, cell: Cell): Outcome {
  const found = whole(zone, cell);
  const tankDef = componentOf(found?.def, "tank");
  const tank = found?.entity.state.tank;
  if (!found || !tankDef || !tank) return "wrong_target";
  const held = player.inventory[player.selected];
  const item = held ? draft.lookups.item(held.item) : undefined;
  const charges = chargesOf(held);
  if (!held || !item?.holds || !item.charges || charges < 1) return "wrong_target";
  const fluid = item.holds;
  if (!tankDef.accepts.includes(fluid) || (tank.mb > 0 && tank.fluid !== fluid)) {
    return "wrong_fluid";
  }
  const each = draft.balance.fluids.chargeMb;
  const poured = Math.min(charges, Math.floor((tankDef.capacityMb - tank.mb) / each));
  if (poured < 1) return "tank_full";

  const left: ItemStack | null =
    charges > poured
      ? { ...held, inst: { charges: charges - poured } }
      : (draft.stacksOf(item.charges.emptyItem, 1)[0] ?? null);
  setInventory(draft, player, withSlot(player.inventory, player.selected, left));
  zone.putEntity({
    ...found.entity,
    state: { ...found.entity.state, tank: { fluid, mb: tank.mb + poured * each } },
  });
  startMachine(draft, zone, cell);
  return undefined;
}

/** Fills the held empty bucket from a tank, if it is a bucket that can carry what is in there. */
export function fillFromTank(draft: Draft, player: Player, zone: ZoneDraft, cell: Cell): Outcome {
  const found = whole(zone, cell);
  const tank = found?.entity.state.tank;
  if (!found || !tank) return "wrong_target";
  const held = player.inventory[player.selected];
  const fills = held ? draft.lookups.item(held.item)?.fills : undefined;
  if (!held || !fills) return "wrong_target";
  const bucketMb = draft.balance.fluids.bucketMb;
  if (!tank.fluid || tank.mb < bucketMb) return "tank_empty";
  const filled = draft.stacksOf(fills[tank.fluid] ?? "", 1)[0];
  if (!filled) return "wrong_fluid";

  const taken = takeFromSlot(player.inventory, player.selected, 1);
  if (!taken) return "missing_items";
  const added = addStack(taken.slots, filled, draft.lookups.item);
  if (added.left > 0) return "inventory_full";
  const mb = tank.mb - bucketMb;
  setInventory(draft, player, added.slots);
  zone.putEntity({
    ...found.entity,
    state: { ...found.entity.state, tank: { fluid: mb > 0 ? tank.fluid : null, mb } },
  });
  startMachine(draft, zone, cell);
  return undefined;
}

/** Rain falls into every tank that takes it and has open sky above. Run every few seconds of rain. */
export function rainFall(draft: Draft, zone: ZoneDraft): void {
  const everySec = draft.balance.machines.rainEverySec;
  for (const listed of [...zone.tileEntities.values()]) {
    const found = whole(zone, listed);
    const tankDef = componentOf(found?.def, "tank");
    const tank = found?.entity.state.tank;
    if (!found || !tankDef?.rain || !tank) continue;
    if (tank.mb >= tankDef.capacityMb) continue;
    if (tank.mb > 0 && tank.fluid !== tankDef.rain.fluid) continue;
    const { x, y, z } = found.entity;
    if (!zone.openSky(x, y, z)) continue;
    const mb = Math.min(
      tankDef.capacityMb,
      tank.mb + Math.round((tankDef.rain.mbPerMin * everySec) / 60),
    );
    if (draft.summary) draft.summary.rainMb += mb - tank.mb;
    zone.putEntity({
      ...found.entity,
      state: { ...found.entity.state, tank: { fluid: tankDef.rain.fluid, mb } },
    });
    startMachine(draft, zone, found.entity);
  }
}

// Stations worked by hand (6.5)

/**
 * Starts one turn at a station that is worked by hand (a sieve): the recipe
 * whose first input is the thing in hand. Whatever else it needs comes from
 * the bag, and a part that is not used up (the mesh) may sit in the station.
 */
export function work(draft: Draft, player: Player, zone: ZoneDraft, cell: Cell): Outcome {
  const entity = zone.entity(cell.x, cell.y, cell.z);
  const processor = entity ? componentOf(zone.entityDef(entity), "processor") : undefined;
  if (!entity || !processor || processor.auto) return "wrong_target";
  const held = player.inventory[player.selected];
  if (!held) return "wrong_target";
  if (player.activity) return "busy";
  const inStation = entity.state.container?.slots ?? [];

  let known = false;
  // Whether the only thing missing was a part that stays (a mesh), so the player hears which.
  let onlyPart = false;
  // What sits in the station decides first, then what the player carries.
  for (const fromBag of [false, true]) {
    for (const recipe of draft.lookups.recipesAt(processor.station)) {
      const [first, ...others] = recipe.inputs;
      if (!recipe.loot || !first || !itemMatcher(draft, first.ref)(held.item)) continue;
      if (recipe.requires && !conditionHolds(draft, recipe.requires, player)) continue;
      known = true;
      let inventory = takeFromSlot(player.inventory, player.selected, first.count)?.slots ?? null;
      let partShort = false;
      for (const input of others) {
        if (!inventory) break;
        const matches = itemMatcher(draft, input.ref);
        if (input.consumed === false) {
          const have =
            countWhere(inStation, matches) + (fromBag ? countWhere(inventory, matches) : 0);
          if (have < input.count) partShort = true;
        } else {
          inventory = takeWhere(inventory, matches, input.count);
        }
      }
      if (inventory && partShort) onlyPart = true;
      if (!inventory || partShort) continue;

      const endsAtTick = zone.after(recipe.timeSec / workSpeedOf(draft, player));
      draft.setPlayer({
        ...player,
        inventory,
        activity: { kind: "work", recipe: recipe.id, endsAtTick, x: cell.x, y: cell.y, z: cell.z },
      });
      draft.out.push({ type: "inventory", profileId: player.profileId });
      draft.out.push({ type: "activity", profileId: player.profileId });
      zone.schedule({
        atTick: endsAtTick,
        key: `activity:${player.profileId}`,
        kind: "activityDone",
        profileId: player.profileId,
      });
      return undefined;
    }
  }
  if (!known) return "wrong_target";
  return onlyPart ? "needs_part" : "missing_items";
}

/** A turn at a station ends: its table is rolled into the bag, or onto the ground beside a full one. */
export function finishWork(draft: Draft, profileId: string, recipeId: string): void {
  const player = draft.player(profileId);
  const recipe = draft.lookups.recipe(recipeId);
  const zone = player ? draft.zone(player.zoneId) : undefined;
  if (!recipe || !zone) return;
  draft.give(profileId, [
    ...craftOutputs(draft, recipe, 1, true),
    ...(recipe.loot ? zone.roll(recipe.loot, recipe.id) : []),
  ]);
  addXp(draft, profileId, recipe.xp);
}

// Doors (6.2)

/** Opens a closed door, or closes an open one that nobody stands in. */
export function toggleDoor(draft: Draft, zone: ZoneDraft, cell: Cell): Outcome {
  const found = whole(zone, cell);
  if (!found || !componentOf(found.def, "door")) return "wrong_target";
  const open = found.entity.state.door?.open === true;
  const inTheWay = draft
    .sortedPlayers(zone.id)
    .some((other) => bodyOverlapsCell(other.body, cell.x, cell.y, cell.z, draft.config));
  if (open && inTheWay) return "blocked";
  zone.putEntity({ ...found.entity, state: { ...found.entity.state, door: { open: !open } } });
  return undefined;
}

// Waking up

/** Something was put down: it starts if it can, and so does whatever it now warms. */
export function settleAround(draft: Draft, zone: ZoneDraft, cell: Cell): void {
  startGenerator(draft, zone, cell);
  startMachine(draft, zone, cell);
  for (const [dx, dy] of FLAT_SIDES) {
    for (let far = 1; far <= draft.balance.machines.heatRange; far++) {
      startMachine(draft, zone, { x: cell.x + dx * far, y: cell.y + dy * far, z: cell.z });
    }
  }
}

/** Whether a condition asks for some weather (a lightning rod's rain, D-197). */
function asksWeather(condition: Condition | undefined): boolean {
  if (!condition) return false;
  if ("weather" in condition) return true;
  if ("all" in condition) return condition.all.some(asksWeather);
  if ("any" in condition) return condition.any.some(asksWeather);
  if ("not" in condition) return asksWeather(condition.not);
  return false;
}

/**
 * The weather turned: a machine at rest whose recipes wait on the weather
 * tries again, so sand left on a lightning rod on a dry day fuses when the
 * rain comes (D-197).
 */
export function weatherMachines(draft: Draft, zone: ZoneDraft): void {
  for (const entity of [...zone.tileEntities.values()]) {
    const processor = componentOf(zone.entityDef(entity), "processor");
    if (!processor?.auto || entity.state.processor?.recipe != null) continue;
    if (!draft.lookups.recipesAt(processor.station).some((r) => asksWeather(r.requires))) continue;
    startMachine(draft, zone, entity);
  }
}

/**
 * After a load: tile entities from before a component existed get its state,
 * machines that were working find their timer again, and every machine and
 * generator that could be working starts.
 */
export function refreshMachines(draft: Draft): void {
  for (const zoneId of draft.zoneIds()) {
    const zone = draft.zone(zoneId);
    if (!zone) continue;
    for (const listed of [...zone.tileEntities.values()]) {
      const def = zone.entityDef(listed);
      if (!def) continue;
      const entity = completeTileEntity(def, listed);
      if (entity !== listed) zone.putEntity(entity, "container");
      const { x, y, z } = entity;
      // A queen in an apiary with no cycle on the queue takes up her work (v0.8, 5.3). A
      // princess and a drone wait for a hand, as they would in play.
      if (
        def.tags.includes(APIARY_TAG) &&
        beeOf(entity.state.container?.slots[0])?.role === "queen"
      ) {
        wakeApiary(draft, zone, { x, y, z });
      }
      const { processor, generator } = entity.state;
      // A machine on Torque waiting for its share has no finish yet: the networks set it below.
      if (
        processor?.recipe != null &&
        !zone.hasEvent(eventOf("proc", entity)) &&
        !((onTorque(zone, entity) || onSpark(zone, entity)) && processor.doneAtTick === null)
      ) {
        const atTick = Math.max(processor.doneAtTick ?? 0, draft.tick + 1);
        zone.schedule({ atTick, key: eventOf("proc", entity), kind: "processDone", x, y, z });
      }
      const melting = entity.state.foundry?.doneAtTick;
      if (melting != null && !zone.hasEvent(eventOf("proc", entity))) {
        const atTick = Math.max(melting, draft.tick + 1);
        zone.schedule({ atTick, key: eventOf("proc", entity), kind: "processDone", x, y, z });
      }
      if (generator?.nextAtTick != null && !zone.hasEvent(eventOf("gen", entity))) {
        const atTick = Math.max(generator.nextAtTick, draft.tick + 1);
        zone.schedule({ atTick, key: eventOf("gen", entity), kind: "generate", x, y, z });
      }
      startMachine(draft, zone, entity);
      startGenerator(draft, zone, entity);
    }
  }
  // Torque networks are found again from the pieces, not saved (3.3).
  solveAllTorque(draft);
  // And the Spark networks, after Torque has set every dynamo's share (v0.6, 6.1).
  solveAllSpark(draft);
  // And Nectar, found from its pieces and bindings (v0.7, 3.3).
  refreshNectar(draft);
}

const KILNS = new Set(["te.furnace", "te.kiln", "te.electric_furnace"]);

/** How much faster a night ritual near it makes a machine's job (v0.9, D-357). */
function ritualSpeed(draft: Draft, zone: ZoneDraft, at: Cell & { readonly def: string }): number {
  const rules = draft.balance.nightRituals;
  let speed = 1;
  if (nightRitualAt(draft, zone, at, "hourglass")) speed *= rules.hourglass;
  if (KILNS.has(at.def) && nightRitualAt(draft, zone, at, "kiln")) speed *= rules.kiln;
  return speed;
}

import { refreshFont } from "./heartcraft";
import type { ComponentDef, PatternDef, TileEntityDef } from "@azalea/content";
import {
  completeTileEntity,
  type FluidAmount,
  type FoundryState,
  type ItemStack,
  type TileEntity,
} from "../world/tileEntities";
import { componentOf, type Draft, type ZoneDraft } from "./draft";
import { addStack, chargesOf, takeFromSlot, withSlot, type Slots } from "./inventory";
import { startMachine } from "./machines";
import { solveSparkAround } from "./spark";
import { conditionHolds } from "./skills";
import type { Cell, GameReject, Player } from "./state";

/**
 * Multiblocks and the Foundry (docs/24-milestone-v0.3-spec.md, 6.2, D-077).
 * A pattern is checked in its four turns after a block or tile entity near
 * its controller comes or goes. A formed Foundry melts what it is given on
 * the event queue while it has magma, alloys what its tank holds at once, and
 * its open faucets pour onto casting machines beside them. Coming apart
 * never spills or breaks anything: melting only pauses.
 */

type Outcome = GameReject | undefined;
type FoundryDef = Extract<ComponentDef, { kind: "foundry" }>;
type PatternCell = PatternDef["cells"][number];

const FLAT_SIDES = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
] as const;

/** A pattern offset turned a quarter `rotation` times. */
export function turned(dx: number, dy: number, rotation: number): [number, number] {
  switch (((rotation % 4) + 4) % 4) {
    case 1:
      return [-dy, dx];
    case 2:
      return [-dx, -dy];
    case 3:
      return [dy, -dx];
    default:
      return [dx, dy];
  }
}

/** Where each cell of a pattern lies around its controller, in one turn. */
export function patternCells(
  pattern: PatternDef,
  at: Cell,
  rotation: number,
): { cell: Cell; want: PatternCell }[] {
  return pattern.cells.map((want) => {
    const [dx, dy] = turned(want.dx, want.dy, rotation);
    return { cell: { x: at.x + dx, y: at.y + dy, z: at.z + want.dz }, want };
  });
}

function cellHolds(zone: ZoneDraft, cell: Cell, want: PatternCell): boolean {
  const { x, y, z } = cell;
  if (want.empty) return zone.isEmpty(x, y, z);
  const block = zone.blockDef(x, y, z);
  const entity = zone.entity(x, y, z);
  if (want.block !== undefined) return block?.id === want.block;
  if (want.tileEntity !== undefined) return entity?.def === want.tileEntity;
  if (want.tag === undefined) return false;
  if (block?.tags.includes(want.tag)) return true;
  return entity !== undefined && zone.entityDef(entity)?.tags.includes(want.tag) === true;
}

/** The turn in which a pattern stands around its controller, or null when it does not. */
export function standingTurn(zone: ZoneDraft, pattern: PatternDef, at: Cell): number | null {
  for (let rotation = 0; rotation < (pattern.rotates ? 4 : 1); rotation++) {
    const cells = patternCells(pattern, at, rotation);
    if (!cells.every(({ cell, want }) => cellHolds(zone, cell, want))) continue;
    const enough = (pattern.atLeast ?? []).every(
      (need) =>
        cells.filter(({ cell }) => zone.entity(cell.x, cell.y, cell.z)?.def === need.tileEntity)
          .length >= need.count,
    );
    if (enough) return rotation;
  }
  return null;
}

interface Foundry {
  readonly entity: TileEntity;
  readonly def: TileEntityDef;
  readonly rules: FoundryDef;
  readonly state: FoundryState;
  readonly slots: Slots;
}

/** The Foundry controller in a cell, with its state complete. */
export function foundryAt(zone: ZoneDraft, cell: Cell): Foundry | undefined {
  const found = zone.entity(cell.x, cell.y, cell.z);
  const def = found ? zone.entityDef(found) : undefined;
  const rules = componentOf(def, "foundry");
  if (!found || !def || !rules) return undefined;
  const entity = completeTileEntity(def, found);
  const state = entity.state.foundry;
  const slots = entity.state.processor?.in ?? [];
  return state ? { entity, def, rules, state, slots } : undefined;
}

function putFoundry(zone: ZoneDraft, foundry: Foundry, state: FoundryState, slots?: Slots): void {
  const processor = foundry.entity.state.processor;
  zone.putEntity({
    ...foundry.entity,
    state: {
      ...foundry.entity.state,
      foundry: state,
      ...(processor && slots ? { processor: { ...processor, in: slots } } : {}),
    },
  });
}

const procKey = (cell: Cell) => `proc:${cell.x},${cell.y},${cell.z}`;

export const tankMb = (tank: readonly FluidAmount[]) => tank.reduce((sum, one) => sum + one.mb, 0);

/** Adds metal to a tank, keeping the order things first came in. */
function withFluid(tank: readonly FluidAmount[], fluid: string, mb: number): FluidAmount[] {
  if (mb === 0) return [...tank];
  const at = tank.findIndex((one) => one.fluid === fluid);
  if (at < 0) return mb > 0 ? [...tank, { fluid, mb }] : [...tank];
  const left = (tank[at]?.mb ?? 0) + mb;
  return left > 0
    ? tank.map((one, i) => (i === at ? { fluid, mb: left } : one))
    : tank.filter((_, i) => i !== at);
}

/** Alloys form at once, in their parts, as far as everything in them lasts (6.2). */
export function alloyed(draft: Draft, tank: readonly FluidAmount[]): FluidAmount[] {
  let next = [...tank];
  for (const alloy of draft.lookups.alloys) {
    const parts = alloy.alloy ?? [];
    const batches = Math.min(
      ...parts.map((part) =>
        Math.floor((next.find((one) => one.fluid === part.fluid)?.mb ?? 0) / part.parts),
      ),
    );
    if (!(batches > 0)) continue;
    let made = 0;
    for (const part of parts) {
      next = withFluid(next, part.fluid, -batches * part.parts);
      made += batches * part.parts;
    }
    next = withFluid(next, alloy.id, made);
  }
  return next;
}

// Forming

/** How far a pattern's cells reach from its controller, in any direction and turn. */
const reachMemo = new WeakMap<PatternDef, number>();
function reachOf(pattern: PatternDef): number {
  const known = reachMemo.get(pattern);
  if (known !== undefined) return known;
  const reach = Math.max(
    ...pattern.cells.map((one) => Math.max(Math.abs(one.dx), Math.abs(one.dy), Math.abs(one.dz))),
  );
  reachMemo.set(pattern, reach);
  return reach;
}

/** How far a Font's rings reach: the corners of its 9 by 9 and the caps on its pillars. */
const FONT_REACH = 4;

/** Looks again at every multiblock near a cell that changed in this step. */
export function checkForming(draft: Draft): void {
  for (const zone of draft.touchedZones()) {
    if (zone.reshaped.length === 0) continue;
    const changed = zone.reshaped.splice(0);
    for (const entity of [...zone.tileEntities.values()]) {
      const def = zone.entityDef(entity);
      // A Vitality Font reads its own rings (v0.9, 5.2).
      if (componentOf(def, "font")) {
        const near = changed.some(
          (cell) =>
            Math.abs(cell.x - entity.x) <= FONT_REACH &&
            Math.abs(cell.y - entity.y) <= FONT_REACH &&
            Math.abs(cell.z - entity.z) <= FONT_REACH,
        );
        if (near) refreshFont(draft, zone, entity);
        continue;
      }
      const controller = componentOf(def, "multiblockController");
      if (!controller) continue;
      const pattern = draft.lookups.pattern(controller.pattern);
      const range = Math.max(draft.balance.foundry.formRange, pattern ? reachOf(pattern) : 0);
      const near = changed.some(
        (cell) =>
          Math.abs(cell.x - entity.x) <= range &&
          Math.abs(cell.y - entity.y) <= range &&
          Math.abs(cell.z - entity.z) <= range,
      );
      if (near) reform(draft, zone, entity, controller.pattern);
    }
  }
}

function reform(draft: Draft, zone: ZoneDraft, entity: TileEntity, patternId: string): void {
  const pattern = draft.lookups.pattern(patternId);
  if (!pattern) return;
  const foundry = foundryAt(zone, entity);
  if (!foundry) {
    reformOther(draft, zone, entity, pattern);
    return;
  }
  const rotation = standingTurn(zone, pattern, entity);
  const formed = rotation !== null;
  const { state } = foundry;
  if (formed === state.formed && (!formed || rotation === state.rotation)) return;
  const { x, y, z } = entity;
  if (formed) {
    // Melting goes on from where it stopped.
    const resumed = state.pausedTicks !== null && state.melting.length > 0;
    const doneAtTick = resumed ? draft.tick + (state.pausedTicks ?? 1) : state.doneAtTick;
    putFoundry(zone, foundry, { ...state, formed, rotation, doneAtTick, pausedTicks: null });
    if (resumed && doneAtTick !== null) {
      zone.schedule({ atTick: doneAtTick, key: procKey(entity), kind: "processDone", x, y, z });
    }
    if (!state.formed) draft.count("formed", pattern.id);
    startFoundry(draft, zone, entity);
    pourFaucets(draft, zone, entity);
  } else {
    const pausedTicks =
      state.doneAtTick !== null ? Math.max(1, state.doneAtTick - draft.tick) : state.pausedTicks;
    zone.cancel(procKey(entity));
    putFoundry(zone, foundry, { ...state, formed, doneAtTick: null, pausedTicks });
  }
  if (formed !== state.formed) {
    draft.out.push({ type: "formed", zoneId: zone.id, x, y, z, formed });
  }
}

/**
 * Any multiblock but the Foundry (v0.6, 5.6): its controller keeps the turn
 * it stands in, and a Spark generator among them is solved again.
 */
function reformOther(draft: Draft, zone: ZoneDraft, entity: TileEntity, pattern: PatternDef): void {
  const rotation = standingTurn(zone, pattern, entity);
  const was = entity.state.formed;
  if (rotation === (was?.rotation ?? null)) return;
  const { formed: _old, ...rest } = entity.state;
  void _old;
  zone.putEntity({
    ...entity,
    state: rotation === null ? rest : { ...rest, formed: { rotation } },
  });
  const { x, y, z } = entity;
  if (rotation !== null && !was) draft.count("formed", pattern.id);
  if ((rotation !== null) !== (was !== undefined)) {
    draft.out.push({ type: "formed", zoneId: zone.id, x, y, z, formed: rotation !== null });
  }
  solveSparkAround(draft, zone, [entity]);
}

/** The formed Foundry a ring cell (a drain or a faucet) belongs to. */
export function ownerOf(draft: Draft, zone: ZoneDraft, cell: Cell): Foundry | undefined {
  const range = draft.balance.foundry.formRange;
  for (let dy = -range; dy <= range; dy++) {
    for (let dx = -range; dx <= range; dx++) {
      const foundry = foundryAt(zone, { x: cell.x + dx, y: cell.y + dy, z: cell.z });
      if (!foundry?.state.formed) continue;
      const controller = componentOf(foundry.def, "multiblockController");
      const pattern = controller ? draft.lookups.pattern(controller.pattern) : undefined;
      if (!pattern) continue;
      const cells = patternCells(pattern, foundry.entity, foundry.state.rotation);
      if (
        cells.some((one) => one.cell.x === cell.x && one.cell.y === cell.y && one.cell.z === cell.z)
      ) {
        return foundry;
      }
    }
  }
  return undefined;
}

// Melting

/** Starts melting one thing from each input slot, if it is formed, warm and has room (6.2). */
export function startFoundry(draft: Draft, zone: ZoneDraft, cell: Cell): void {
  const foundry = foundryAt(zone, cell);
  if (!foundry) return;
  const { state } = foundry;
  if (!state.formed || state.doneAtTick !== null || state.pausedTicks !== null) return;
  const rules = draft.balance.foundry;
  if (state.magmaMb < rules.magmaPerMin) return;

  let room = foundry.rules.tankMb - tankMb(state.tank);
  let slots = foundry.slots;
  const melting: ItemStack[] = [];
  foundry.slots.forEach((stack, slot) => {
    const melts = stack ? draft.lookups.item(stack.item)?.melts : undefined;
    if (!stack || !melts || melts.mb > room) return;
    const taken = takeFromSlot(slots, slot, 1);
    if (!taken) return;
    slots = taken.slots;
    melting.push(taken.taken);
    room -= melts.mb;
  });
  if (melting.length === 0) return;

  const burnt = (rules.magmaPerMin * rules.meltSec) / 60;
  const magmaMb = Math.max(0, Math.round((state.magmaMb - burnt) * 1000) / 1000);
  const doneAtTick = zone.after(rules.meltSec);
  putFoundry(zone, foundry, { ...state, magmaMb, melting, doneAtTick }, slots);
  const { x, y, z } = foundry.entity;
  zone.schedule({ atTick: doneAtTick, key: procKey(cell), kind: "processDone", x, y, z });
}

/** What was melting is metal now: into the tank, alloyed, poured, and the next batch begins. */
export function foundryDone(draft: Draft, zone: ZoneDraft, cell: Cell): void {
  const foundry = foundryAt(zone, cell);
  if (!foundry) return;
  const { state } = foundry;
  let tank: FluidAmount[] = [...state.tank];
  for (const stack of state.melting) {
    const melts = draft.lookups.item(stack.item)?.melts;
    if (melts) tank = withFluid(tank, melts.fluid, melts.mb * stack.count);
  }
  tank = alloyed(draft, tank);
  putFoundry(zone, foundry, { ...state, tank, melting: [], doneAtTick: null, pausedTicks: null });
  startFoundry(draft, zone, cell);
  pourFaucets(draft, zone, cell);
}

// The drain

/** Pours the held bucket into a Foundry through its drain: magma heats it, metal joins the tank. */
export function drainPour(draft: Draft, player: Player, zone: ZoneDraft, cell: Cell): Outcome {
  const foundry = ownerOf(draft, zone, cell);
  if (!foundry) return "not_formed";
  const held = player.inventory[player.selected];
  const item = held ? draft.lookups.item(held.item) : undefined;
  const charges = chargesOf(held);
  if (!held || !item?.holds || !item.charges || charges < 1) return "wrong_target";
  const fluid = item.holds;
  const magma = fluid === MAGMA;
  if (!magma && draft.lookups.fluid(fluid)?.molten !== true) return "wrong_fluid";
  const { state, rules } = foundry;
  const each = draft.balance.fluids.chargeMb;
  const room = magma ? rules.magmaMb - state.magmaMb : rules.tankMb - tankMb(state.tank);
  const poured = Math.min(charges, Math.floor(room / each));
  if (poured < 1) return "tank_full";

  const left: ItemStack | null =
    charges > poured
      ? { ...held, inst: { charges: charges - poured } }
      : (draft.stacksOf(item.charges.emptyItem, 1)[0] ?? null);
  draft.setPlayer({ ...player, inventory: withSlot(player.inventory, player.selected, left) });
  draft.out.push({ type: "inventory", profileId: player.profileId });
  const mb = poured * each;
  putFoundry(
    zone,
    foundry,
    magma
      ? { ...state, magmaMb: state.magmaMb + mb }
      : { ...state, tank: alloyed(draft, withFluid(state.tank, fluid, mb)) },
  );
  draft.count("poured", fluid, poured);
  startFoundry(draft, zone, foundry.entity);
  pourFaucets(draft, zone, foundry.entity);
  return undefined;
}

/** Fills the held empty bucket from the oldest metal in the tank, a charge at a time. */
export function drainFill(draft: Draft, player: Player, zone: ZoneDraft, cell: Cell): Outcome {
  const foundry = ownerOf(draft, zone, cell);
  if (!foundry) return "not_formed";
  const held = player.inventory[player.selected];
  const fills = held ? draft.lookups.item(held.item)?.fills : undefined;
  if (!held || !fills) return "wrong_target";
  const each = draft.balance.fluids.chargeMb;
  const oldest = foundry.state.tank.find((one) => one.mb >= each && fills[one.fluid]);
  if (!oldest) return foundry.state.tank.length > 0 ? "wrong_fluid" : "tank_empty";
  const filled = draft.stacksOf(fills[oldest.fluid] ?? "", 1)[0];
  const max = filled ? (draft.lookups.item(filled.item)?.charges?.max ?? 1) : 0;
  if (!filled) return "wrong_fluid";
  const charges = Math.min(max, Math.floor(oldest.mb / each));
  const bucket: ItemStack = charges < max ? { ...filled, inst: { charges } } : filled;

  const taken = takeFromSlot(player.inventory, player.selected, 1);
  if (!taken) return "missing_items";
  const added = addStack(taken.slots, bucket, draft.lookups.item);
  if (added.left > 0) return "inventory_full";
  draft.setPlayer({ ...player, inventory: added.slots });
  draft.out.push({ type: "inventory", profileId: player.profileId });
  const tank = withFluid(foundry.state.tank, oldest.fluid, -charges * each);
  putFoundry(zone, foundry, { ...foundry.state, tank });
  startFoundry(draft, zone, foundry.entity);
  return undefined;
}

const MAGMA = "fluid.magma";

// Faucets and casting

/** Opens a closed faucet or closes an open one. An open one pours at once if it can. */
export function toggleFaucet(draft: Draft, zone: ZoneDraft, cell: Cell): Outcome {
  const entity = zone.entity(cell.x, cell.y, cell.z);
  const def = entity ? zone.entityDef(entity) : undefined;
  if (!entity || !def || !componentOf(def, "faucet")) return "wrong_target";
  const whole = completeTileEntity(def, entity);
  const open = whole.state.faucet?.open !== true;
  zone.putEntity({ ...whole, state: { ...whole.state, faucet: { open } } });
  if (open) {
    const foundry = ownerOf(draft, zone, cell);
    if (!foundry) return "not_formed";
    pourFrom(draft, zone, foundry, cell);
  }
  return undefined;
}

/** Every open faucet of a Foundry pours, if a casting machine beside it waits for metal. */
export function pourFaucets(draft: Draft, zone: ZoneDraft, cell: Cell): void {
  const foundry = foundryAt(zone, cell);
  if (!foundry?.state.formed) return;
  const controller = componentOf(foundry.def, "multiblockController");
  const pattern = controller ? draft.lookups.pattern(controller.pattern) : undefined;
  if (!pattern) return;
  for (const { cell: at } of patternCells(pattern, foundry.entity, foundry.state.rotation)) {
    if (zone.entity(at.x, at.y, at.z)?.state.faucet?.open !== true) continue;
    // Each pour changes the tank: read the Foundry again.
    const now = foundryAt(zone, cell);
    if (now) pourFrom(draft, zone, now, at);
  }
}

/** The casting machines a faucet pours onto: beside it, on its layer or one below, outside the ring. */
function belowFront(draft: Draft, zone: ZoneDraft, foundry: Foundry, faucet: Cell): Cell[] {
  const controller = componentOf(foundry.def, "multiblockController");
  const pattern = controller ? draft.lookups.pattern(controller.pattern) : undefined;
  const ring = pattern ? patternCells(pattern, foundry.entity, foundry.state.rotation) : [];
  const inRing = (cell: Cell) =>
    ring.some((one) => one.cell.x === cell.x && one.cell.y === cell.y && one.cell.z === cell.z);
  const found: Cell[] = [];
  for (const dz of [0, -1]) {
    for (const [dx, dy] of FLAT_SIDES) {
      const cell = { x: faucet.x + dx, y: faucet.y + dy, z: faucet.z + dz };
      if (!inRing(cell) && castsAt(zone, cell)) found.push(cell);
    }
  }
  return found;
}

/** True for a machine with a tank of its own that casts from it (a casting table or basin). */
function castsAt(zone: ZoneDraft, cell: Cell): boolean {
  const entity = zone.entity(cell.x, cell.y, cell.z);
  const def = entity ? zone.entityDef(entity) : undefined;
  return (
    componentOf(def, "processor")?.auto !== undefined && componentOf(def, "tank") !== undefined
  );
}

function pourFrom(draft: Draft, zone: ZoneDraft, foundry: Foundry, faucet: Cell): void {
  for (const target of belowFront(draft, zone, foundry, faucet)) {
    if (pourInto(draft, zone, foundry, target)) {
      startMachine(draft, zone, target);
      return;
    }
  }
}

/**
 * Pours the oldest metal that the machine can cast with what it holds, as
 * much as one cast takes. Returns whether anything was poured.
 */
export function pourInto(draft: Draft, zone: ZoneDraft, foundry: Foundry, target: Cell): boolean {
  const entity = zone.entity(target.x, target.y, target.z);
  const def = entity ? zone.entityDef(entity) : undefined;
  const processor = componentOf(def, "processor");
  if (!entity || !def || !processor?.auto) return false;
  const machine = completeTileEntity(def, entity);
  const state = machine.state.processor;
  const tank = machine.state.tank ?? { fluid: null, mb: 0 };
  if (!state || state.recipe !== null) return false;
  if (state.out.some((stack) => stack !== null)) return false;

  for (const metal of foundry.state.tank) {
    if (tank.mb > 0 && tank.fluid !== metal.fluid) continue;
    const recipe = draft.lookups
      .recipesAt(processor.station)
      .find(
        (one) =>
          one.fluidIn?.fluid === metal.fluid &&
          (!one.requires || conditionHolds(draft, one.requires)) &&
          one.inputs.every((input) =>
            state.in.some(
              (stack) => stack !== null && "item" in input.ref && stack.item === input.ref.item,
            ),
          ),
      );
    if (!recipe?.fluidIn) continue;
    const need = recipe.fluidIn.mb - tank.mb;
    if (need <= 0 || metal.mb < need) continue;
    zone.putEntity({
      ...machine,
      state: { ...machine.state, tank: { fluid: metal.fluid, mb: tank.mb + need } },
    });
    putFoundry(zone, foundry, {
      ...foundry.state,
      tank: withFluid(foundry.state.tank, metal.fluid, -need),
    });
    startFoundry(draft, zone, foundry.entity);
    return true;
  }
  return false;
}

/** A casting machine that waits for metal takes it from an open faucet beside it. */
export function feedFromFaucets(draft: Draft, zone: ZoneDraft, target: Cell): boolean {
  for (const dz of [0, 1]) {
    for (const [dx, dy] of FLAT_SIDES) {
      const cell = { x: target.x + dx, y: target.y + dy, z: target.z + dz };
      if (zone.entity(cell.x, cell.y, cell.z)?.state.faucet?.open !== true) continue;
      const foundry = ownerOf(draft, zone, cell);
      if (!foundry) continue;
      if (!belowFront(draft, zone, foundry, cell).some((one) => same(one, target))) continue;
      if (pourInto(draft, zone, foundry, target)) return true;
    }
  }
  return false;
}

const same = (a: Cell, b: Cell) => a.x === b.x && a.y === b.y && a.z === b.z;

// Breaking

/** True when breaking a Foundry would have to put metal somewhere: the player is asked first. */
export function holdsMetal(entity: TileEntity): boolean {
  const state = entity.state.foundry;
  if (!state) return false;
  return (
    state.tank.length > 0 ||
    state.magmaMb > 0 ||
    state.melting.length > 0 ||
    (entity.state.processor?.in ?? []).some((stack) => stack !== null)
  );
}

/**
 * Everything a broken Foundry held, as things to carry (6.2): what waited
 * and what was melting, and its metal and magma in buckets. A bit too little
 * for a bucket's charge becomes nuggets, rounded up, so nothing is lost.
 */
export function foundryContents(draft: Draft, entity: TileEntity): ItemStack[] {
  const state = entity.state.foundry;
  if (!state) return [];
  const stacks: ItemStack[] = [
    ...(entity.state.processor?.in ?? []).filter((stack): stack is ItemStack => stack !== null),
    ...state.melting,
  ];
  const each = draft.balance.fluids.chargeMb;
  const bucketOf = draft.lookups.item("item.clay_bucket")?.fills ?? {};
  const pourOut = (fluid: string, mb: number, roundUp: boolean) => {
    const bucket = bucketOf[fluid];
    const max = bucket ? (draft.lookups.item(bucket)?.charges?.max ?? 1) : 1;
    let charges = roundUp ? Math.ceil(mb / each) : Math.floor(mb / each);
    if (bucket) {
      while (charges > 0) {
        const these = Math.min(max, charges);
        const [full] = draft.stacksOf(bucket, 1);
        if (full) stacks.push(these < max ? { ...full, inst: { charges: these } } : full);
        charges -= these;
      }
    }
    return mb - (roundUp ? mb : Math.floor(mb / each) * each);
  };
  for (const metal of state.tank) {
    const left = pourOut(metal.fluid, metal.mb, false);
    if (left <= 0) continue;
    const nugget = draft.lookups.items.find(
      (item) => item.melts?.fluid === metal.fluid && item.tags.includes("nugget"),
    );
    if (nugget?.melts) stacks.push(...draft.stacksOf(nugget.id, Math.ceil(left / nugget.melts.mb)));
  }
  if (state.magmaMb > 0) pourOut(MAGMA, state.magmaMb, true);
  return stacks;
}

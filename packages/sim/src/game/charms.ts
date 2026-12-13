import type { ItemDef } from "@azalea/content";
import { readColumn } from "../movement";
import type { ItemStack } from "../world/tileEntities";
import { inBounds } from "../world/zone";
import { componentOf, ticks, type Draft, type ZoneDraft } from "./draft";
import { addStack, hasRoomFor, withSlot } from "./inventory";
import { machineAt, machineTakes, startMachine } from "./machines";
import { statOf } from "./skills";
import type { MoveInput } from "../movement";
import type { Cell, GameReject, Player } from "./state";
import { maxHealthOf } from "./vitals";
import { moveToZone } from "./zones";

/**
 * Heartcraft's charms (docs/30-milestone-v0.9-spec.md, 5.2, D-322, D-351).
 * A character takes up a charm pouch of 4 slots once. A charm that toggles
 * holds its modifier while on and drains its Wellspring each second its
 * `when` holds; at 0 every charm turns off and nothing else is lost. A charm
 * that is used drains per use.
 */

type Outcome = GameReject | undefined;
type CharmDef = NonNullable<ItemDef["charm"]>;

const HOME_ZONE = "home";

/** A character's pouch: its slots and which are on. */
export interface Pouch {
  readonly slots: readonly (ItemStack | null)[];
  readonly on: readonly boolean[];
}

function charmOf(draft: Draft, stack: ItemStack | null | undefined): CharmDef | undefined {
  return stack ? draft.lookups.item(stack.item)?.charm : undefined;
}

function setPouch(
  draft: Draft,
  player: Player,
  charms: Pouch,
  extra: Partial<Player> = {},
): Player {
  const next = { ...player, ...extra, charms };
  draft.setPlayer(next);
  draft.out.push({ type: "charms", profileId: player.profileId });
  return next;
}

/** The modifiers a pouch holds: one per charm that is on and toggles. */
function withoutCharm(player: Player, modifier: string): Player["modifiers"] {
  return player.modifiers.filter((held) => !(held.from === "charm" && held.id === modifier));
}

/** Using a charm pouch takes it up for good: 4 empty slots. */
export function takePouch(draft: Draft, player: Player, slot: number): Outcome {
  if (player.charms) return "already_claimed";
  const size = draft.balance.charms.pouch;
  const held = player.inventory[slot];
  if (!held) return "missing";
  const left = held.count > 1 ? { ...held, count: held.count - 1 } : null;
  setPouch(
    draft,
    player,
    {
      slots: Array.from({ length: size }, () => null),
      on: Array.from({ length: size }, () => false),
    },
    { inventory: withSlot(player.inventory, slot, left) },
  );
  return undefined;
}

type CharmAction = {
  readonly op: "put" | "take" | "on" | "off" | "use";
  readonly slot: number;
  readonly from?: number;
  readonly x?: number;
  readonly y?: number;
  readonly z?: number;
};

/** `charm`: a charm into the pouch or back out, on or off, or used. */
export function charmAction(draft: Draft, player: Player, action: CharmAction): Outcome {
  const pouch = player.charms;
  if (!pouch) return "locked";
  const { slot } = action;
  if (slot < 0 || slot >= pouch.slots.length) return "not_allowed";
  const there = pouch.slots[slot] ?? null;
  switch (action.op) {
    case "put": {
      const from = action.from ?? -1;
      const stack = player.inventory[from];
      if (!stack || !charmOf(draft, stack)) return "wrong_target";
      if (there) return "not_empty";
      const one = { ...stack, count: 1 };
      const left = stack.count > 1 ? { ...stack, count: stack.count - 1 } : null;
      setPouch(
        draft,
        player,
        { slots: withSlot(pouch.slots, slot, one), on: pouch.on },
        { inventory: withSlot(player.inventory, from, left) },
      );
      return undefined;
    }
    case "take": {
      if (!there) return "missing";
      if (!hasRoomFor(player.inventory, there, draft.lookups.item)) return "inventory_full";
      const charm = charmOf(draft, there);
      const off = charm?.modifier ? withoutCharm(player, charm.modifier) : player.modifiers;
      setPouch(
        draft,
        player,
        {
          slots: withSlot(pouch.slots, slot, null),
          on: pouch.on.map((on, i) => (i === slot ? false : on)),
        },
        {
          inventory: addStack(player.inventory, there, draft.lookups.item).slots,
          modifiers: off,
        },
      );
      return undefined;
    }
    case "on":
    case "off": {
      const charm = charmOf(draft, there);
      if (!charm?.modifier) return "wrong_target";
      const on = action.op === "on";
      if (pouch.on[slot] === on) return undefined;
      if (on && (player.vitality?.stored ?? 0) <= 0) return "no_vitality";
      const modifiers = on
        ? [
            ...withoutCharm(player, charm.modifier),
            { id: charm.modifier, untilTick: Number.MAX_SAFE_INTEGER, from: "charm" as const },
          ]
        : withoutCharm(player, charm.modifier);
      setPouch(
        draft,
        player,
        { slots: pouch.slots, on: pouch.on.map((was, i) => (i === slot ? on : was)) },
        { modifiers },
      );
      draft.out.push({ type: "vitals", profileId: player.profileId });
      return undefined;
    }
    case "use": {
      const charm = charmOf(draft, there);
      if (!charm?.use) return "wrong_target";
      const cost = charm.drain * drainMul(draft, player);
      if ((player.vitality?.stored ?? 0) < cost) return "no_vitality";
      const zone = draft.zone(player.zoneId);
      if (!zone) return "not_allowed";
      // With no cell named (used from the bag), the ground the character faces (11.1).
      const cell =
        action.x !== undefined && action.y !== undefined && action.z !== undefined
          ? { x: action.x, y: action.y, z: action.z }
          : facedCell(player);
      const outcome =
        charm.use === "water"
          ? useWater(draft, player, zone, cell)
          : charm.use === "ember"
            ? charmEmber(draft, zone, cell)
            : useHome(draft, player, zone);
      if (outcome) return outcome;
      spend(draft, player.profileId, cost);
      return undefined;
    }
  }
}

/** The sap charm ring takes a share off every drain (5.11). */
function drainMul(draft: Draft, player: Player): number {
  return statOf(draft, player, ["charmDrain"]).mul;
}

/** Takes VT from a character's Wellspring; at 0 every charm turns off. */
function spend(draft: Draft, profileId: string, vt: number): void {
  const player = draft.player(profileId);
  if (!player?.vitality) return;
  const stored = Math.max(0, player.vitality.stored - vt);
  const next = { ...player, vitality: { ...player.vitality, stored } };
  draft.setPlayer(next);
  draft.out.push({ type: "vitality", profileId });
  if (stored <= 0) allOff(draft, next);
}

/** Every charm of a pouch off, and their modifiers gone. Nothing else is lost. */
function allOff(draft: Draft, player: Player): void {
  const pouch = player.charms;
  if (!pouch || !pouch.on.some(Boolean)) return;
  setPouch(
    draft,
    player,
    { slots: pouch.slots, on: pouch.on.map(() => false) },
    { modifiers: player.modifiers.filter((held) => held.from !== "charm") },
  );
  draft.out.push({ type: "vitals", profileId: player.profileId });
}

/** Whether a charm that is on drains this second. */
function draining(draft: Draft, player: Player, charm: CharmDef): boolean {
  const zone = draft.zone(player.zoneId);
  switch (charm.when) {
    case "always":
      return true;
    case "gliding":
      return player.body.glide !== undefined;
    case "fight":
      return zone?.fights === true && !player.combat.down;
    case "healing":
      return (
        zone?.fights === true &&
        !player.combat.down &&
        player.health < maxHealthOf(draft, player) &&
        draft.tick >= player.combat.safeUntilTick
      );
    default:
      // A bridge pays a plank at a time, as it lays it.
      return false;
  }
}

/** Each second while the world runs: every charm that is on drains (6.2). */
export function charmsTick(draft: Draft): void {
  if (draft.tick % ticks(1) !== 0) return;
  for (const player of draft.sortedPlayers()) {
    const pouch = player.charms;
    if (!pouch || !pouch.on.some(Boolean)) continue;
    let drain = 0;
    pouch.slots.forEach((stack, i) => {
      const charm = charmOf(draft, stack);
      if (pouch.on[i] && charm && draining(draft, player, charm)) drain += charm.drain;
    });
    if ((player.vitality?.stored ?? 0) <= 0) {
      allOff(draft, player);
      continue;
    }
    if (drain > 0) spend(draft, player.profileId, drain * drainMul(draft, player));
  }
}

/** The water charm: an empty bucket in hand filled, farmland watered, or a tank topped up. */
function useWater(draft: Draft, player: Player, zone: ZoneDraft, cell: Cell | undefined): Outcome {
  const held = player.inventory[player.selected];
  const full = held ? draft.lookups.item(held.item)?.fills?.["fluid.water"] : undefined;
  if (held && full) {
    const filled = draft.stacksOf(full, 1)[0] ?? null;
    const left = held.count > 1 ? { ...held, count: held.count - 1 } : null;
    let inventory = withSlot(player.inventory, player.selected, left);
    if (filled) {
      if (!left) inventory = withSlot(inventory, player.selected, filled);
      else if (!hasRoomFor(inventory, filled, draft.lookups.item)) return "inventory_full";
      else inventory = addStack(inventory, filled, draft.lookups.item).slots;
    }
    draft.setPlayer({ ...player, inventory });
    draft.out.push({ type: "inventory", profileId: player.profileId });
    return undefined;
  }
  if (!cell) return "wrong_target";
  const wet = zone.blockDef(cell.x, cell.y, cell.z)?.becomes?.water;
  if (wet) {
    zone.setBlock(cell.x, cell.y, cell.z, wet);
    return undefined;
  }
  const entity = zone.entity(cell.x, cell.y, cell.z);
  const tank = componentOf(entity ? zone.entityDef(entity) : undefined, "tank");
  if (entity && tank?.accepts.includes("fluid.water")) {
    const now = entity.state.tank;
    if (now && now.mb > 0 && now.fluid !== "fluid.water") return "wrong_fluid";
    if ((now?.mb ?? 0) >= tank.capacityMb) return "tank_full";
    zone.putEntity({
      ...entity,
      state: { ...entity.state, tank: { fluid: "fluid.water", mb: tank.capacityMb } },
    });
    startMachine(draft, zone, cell);
    return undefined;
  }
  return "wrong_target";
}

/** The ember charm: an ember mote of fuel into a machine, or a crucible's tank of magma. */
export function charmEmber(draft: Draft, zone: ZoneDraft, cell: Cell | undefined): Outcome {
  if (!cell) return "wrong_target";
  const entity = zone.entity(cell.x, cell.y, cell.z);
  const tank = componentOf(entity ? zone.entityDef(entity) : undefined, "tank");
  if (entity && tank?.accepts.includes("fluid.magma")) {
    const now = entity.state.tank;
    if (now && now.mb > 0 && now.fluid !== "fluid.magma") return "wrong_fluid";
    if ((now?.mb ?? 0) >= tank.capacityMb) return "tank_full";
    zone.putEntity({
      ...entity,
      state: { ...entity.state, tank: { fluid: "fluid.magma", mb: tank.capacityMb } },
    });
    startMachine(draft, zone, cell);
    return undefined;
  }
  const machine = machineAt(zone, cell);
  const mote = draft.stacksOf("item.ember_mote", 1)[0];
  if (!machine || !mote || !machineTakes(draft, machine, mote.item)) return "wrong_target";
  const added = addStack(machine.state.in, mote, draft.lookups.item);
  if (added.left > 0) return "not_empty";
  zone.putEntity(
    {
      ...machine.entity,
      state: { ...machine.entity.state, processor: { ...machine.state, in: added.slots } },
    },
    "container",
  );
  startMachine(draft, zone, cell);
  return undefined;
}

/** The homecoming charm: home's spawn, once a day, never from a voyage or a ride. */
function useHome(draft: Draft, player: Player, zone: ZoneDraft): Outcome {
  const home = draft.zone(HOME_ZONE);
  if (!home || zone.voyage || player.riding !== undefined || player.aboard !== undefined) {
    return "not_allowed";
  }
  const key = `charm_home:${player.profileId}`;
  if ((draft.daily[key] ?? 0) >= 1) return "not_ready";
  draft.daily = { ...draft.daily, [key]: 1 };
  const { x, y, h } = home.spawn;
  moveToZone(draft, { ...player, sitting: null, lying: null }, { zoneId: HOME_ZONE, x, y, h });
  return undefined;
}

/**
 * The bridge charm: walking off an edge into the void lays a phantom plank
 * under the next step, for 20 VT, gone 10 s after nobody stands on it.
 */
export function bridgeStep(draft: Draft, player: Player, input: MoveInput): void {
  if (input.dx === 0 && input.dy === 0) return;
  // Only a modifier gives `bridge` (the bridge charm): with none held, nothing to read.
  if (player.modifiers.length === 0) return;
  if (statOf(draft, player, ["bridge"]).add <= 0) return;
  const zone = draft.zone(player.zoneId);
  const body = player.body;
  if (!zone || body.fallMs > 0 || body.h % 2 !== 0) return;
  const dx: -1 | 0 | 1 = input.dx !== 0 ? input.dx : 0;
  const dy: -1 | 0 | 1 = input.dx !== 0 ? 0 : input.dy;
  const cx = Math.floor(body.x);
  const cy = Math.floor(body.y);
  const along = dx !== 0 ? body.x - cx : body.y - cy;
  const toEdge = (dx || dy) > 0 ? 1 - along : along;
  if (toEdge > draft.balance.charms.bridgeEdge) return;
  const cell = { x: cx + dx, y: cy + dy, z: body.h / 2 - 1 };
  if (!inBounds(zone.bounds, cell.x, cell.y, cell.z)) return;
  if (readColumn(zone.view, cell.x, cell.y, body.h, draft.config).kind !== "void") return;
  if (zone.blockId(cell.x, cell.y, cell.z) || zone.entity(cell.x, cell.y, cell.z)) return;
  const charm = draft.lookups.item("item.charm_bridge")?.charm;
  const cost = (charm?.drain ?? 0) * drainMul(draft, player);
  if ((player.vitality?.stored ?? 0) < cost) return;
  zone.setBlock(cell.x, cell.y, cell.z, "block.phantom_plank");
  schedulePlank(draft, zone, cell);
  spend(draft, player.profileId, cost);
  draft.count("phantom_planks", "block.phantom_plank");
}

const plankKey = (cell: Cell) => `phantom:${cell.x},${cell.y},${cell.z}`;

function schedulePlank(draft: Draft, zone: ZoneDraft, cell: Cell): void {
  zone.schedule({
    atTick: draft.tick + ticks(draft.balance.charms.plankSec),
    key: plankKey(cell),
    kind: "phantom",
    ...cell,
  });
}

/** A phantom plank's time: gone, unless someone still stands on it. */
export function phantomEvent(draft: Draft, zone: ZoneDraft, cell: Cell): void {
  if (zone.blockId(cell.x, cell.y, cell.z) !== "block.phantom_plank") return;
  const on = draft
    .sortedPlayers(zone.id)
    .some(
      (one) =>
        Math.abs(one.body.x - (cell.x + 0.5)) < 1 &&
        Math.abs(one.body.y - (cell.y + 0.5)) < 1 &&
        one.body.h === (cell.z + 1) * 2,
    );
  if (on) {
    schedulePlank(draft, zone, cell);
    return;
  }
  zone.removeBlock(cell.x, cell.y, cell.z);
}

/** The ward charm: how much of a hit its shield takes, and what is left of it. */
export function wardTakes(
  draft: Draft,
  player: Player,
  amount: number,
): { amount: number; ward?: Player["ward"] } {
  const most = statOf(draft, player, ["ward"]).add;
  if (most <= 0 || amount <= 0) return { amount };
  const rested =
    !player.ward || draft.tick >= player.ward.hitAt + ticks(draft.balance.charms.wardRefillSec);
  const left = rested ? most : (player.ward?.hp ?? most);
  const taken = Math.min(left, amount);
  return { amount: amount - taken, ward: { hp: left - taken, hitAt: draft.tick } };
}

/** The ground cell a character faces: one step the way they aim, under their feet's layer. */
function facedCell(player: Player): Cell {
  const { body, aim } = player;
  const dx = Math.abs(aim.dx) >= Math.abs(aim.dy) ? Math.sign(aim.dx) : 0;
  const dy = dx === 0 ? Math.sign(aim.dy) : 0;
  return {
    x: Math.floor(body.x) + dx,
    y: Math.floor(body.y) + dy,
    z: Math.floor(body.h / 2) - 1,
  };
}

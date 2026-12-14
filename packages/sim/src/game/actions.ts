import { livingEarn } from "./living";
import { festivalTreat, mazeFinish } from "./festivals";
import { bounces, doTrick, setFamiliar } from "./familiars";
import { castBook, spellAction, turretSet } from "./spells";
import { riteAction } from "./rites";
import { golemBuild, golemRecall, golemSet, programWrite } from "./golems";
import { attune as attuneStars, takePerk, trace } from "./stars";
import {
  attuneCrystal,
  bindBeam,
  cutCrystal,
  drawStarlight,
  isBeamPiece,
  mergeCrystal,
  starlightHeld,
} from "./starlight";
import { bridgeStep, charmAction } from "./charms";
import {
  bindOrbs,
  drawFont,
  fontAt,
  fontCraft,
  heartcraftPlaced,
  pourSap,
  thorn,
  wakeFont,
} from "./heartcraft";
import { catchBug } from "./bugs";
import { museumDonate, museumTake } from "./museum";
import { setWorkshopSign } from "./workshops";
import { beeOf, queenHeld, readBee, wakeApiary } from "./bees";
import {
  ANALYZER_TAG,
  STICKS_TAG,
  analyze,
  attune,
  charm,
  genomeOf,
  startSticks,
} from "./genetics";
import { devResearch, research, scan } from "./research";
import { forgetBlueprint, keepBlueprint, placeGhost, removeGhost } from "./blueprints";
import { nameStation, setSchedule } from "./rails";
import { flipSignal, isFlippable, probe, setSignal } from "./signals";
import { setCrafterRecipe } from "./arms";
import { setDuctPriority } from "./logistics";
import { isValve, joinsTwoFluids, toggleValve, waterNear } from "./fluids";
import { containerCard, setChestFilter, setSides, sorted } from "./cards";
import { helmLook, setHeading } from "./sailing";
import {
  cartAction,
  crankCart,
  depositInCart,
  flipSwitch,
  pickUpCart,
  placeCart,
  rideZipline,
  stoppedCargo,
  trackOf,
  trestleHolds,
} from "./carts";
import { dig } from "./treasure";
import { grapple } from "./traversal";
import { glue, pull } from "./contraptions";
import { standsOnPole, stringWire } from "./spark";
import { bindSpreader, drawNectar, nectarHeld, nectarSource } from "./nectar";
import { torqueNode, turnCrank } from "./torque";
import { fillForecast } from "./days";
import { adoptPet, namePet, openPetBag } from "./pets";
import { holding as holdsCallingTool, swapBlock, turnPiece } from "./callingTools";
import { useCapstone } from "./capstones";
import { chooseCalling, devCallings, masonPlaced } from "./callings";
import { animalAt, feedAnimal, liftAnimal, petAnimal, placeAnimal } from "./ranch";
import { HOME_ZONE, type RecipeDef } from "@azalea/content";
import { bodyOverlapsCell, dodging, stepMovement } from "../movement";
import { liftMachine, restoreMachine } from "./magicPieces";
import { DEFAULT_FACING, ZONE_LAYERS, blockAt, facedBlockId } from "../world/grid";
import {
  createTileEntity,
  type ItemStack,
  type Stars,
  type TileEntity,
} from "../world/tileEntities";
import { inBounds } from "../world/zone";
import { pin } from "./pins";
import { claimAllQuests, claimQuest, pinQuest, pinQuests, useItem } from "./almanac";
import { brewing, cauldronAt, stir } from "./brewing";
import { askRituals, beginRitual, tellRituals } from "./rituals";
import { ARMOR_SLOTS, enchant, setGem, tellLectern } from "./gear";
import { setBanner } from "./districts";
import { cook, kitchenCook, prepIngredient, setSignature, tellKitchen } from "./cooking";
import { bedAt, bedTaken, getUp, respawnOf, stayUp } from "./days";
import { clearTable, ring, serve } from "./cafe";
import { sit, standUp } from "./hospitality";
import { componentOf, ticks, type Draft, type ZoneDraft } from "./draft";
import { crateMove, credit, payPels, sellTo, sells, ship } from "./economy";
import { cast, fishInput, reelCancel } from "./fishing";
import { minigameInput, minigameSkip, startCraftGame } from "./minigames";
import { linkNear, travel } from "./zones";
import { fallBack, useFixture } from "./dungeons";
import { eddyAction } from "./eddy";
import { boatAction, buildRefused, setBoat, sitsAboard, steer } from "./sky";
import { drainFill, drainPour, holdsMetal, ownerOf, toggleFaucet } from "./foundry";
import {
  brush,
  emptyPlanter,
  enrich,
  fertilize,
  growCrop,
  harvest,
  plant,
  startGrowth,
} from "./growing";
import { draughts } from "./draughts";
import { caravanDock, caravanOpen, isCaravanStation } from "./festivals";
import { HELPER_TAG, feed, helperCap, helpersAtWork, putHelper, takeHelper } from "./helpers";
import {
  addStack,
  addStacks,
  canMerge,
  chargesOf,
  countWhere,
  takeFromSlot,
  takeWhere,
  withSlot,
  type Slots,
} from "./inventory";
import {
  craftOutputs,
  fillFromTank,
  generatorCollect,
  helperSpeed,
  machineAt,
  machineCollect,
  machineDeposit,
  machineMove,
  openSides,
  pour,
  settleAround,
  toggleDoor,
  tookFromGenerator,
  withStars,
  work,
} from "./machines";
import { plotLook, plotRaise } from "./plots";
import {
  addXp,
  conditionHolds,
  factorOf,
  statOf,
  itemMatcher,
  moveSpeedOf,
  reaches,
  reachesFrom,
  wearSpared,
  workSpeedOf,
} from "./skills";
import { buildLine, remember, undoPlace } from "./building";
import { drawerStore, drawerTake, upgradeChest } from "./storage";
import { isJar, jarStore, jarTake } from "./infusion";
import { freshTool, toolLevelFor, toolOf, toolStats } from "./tools";
import type { Aim, Cell, EquipSlot, GameAction, GameReject, Player, SlotRef } from "./state";
import { inviteCompanion, landGlide, setAssist, traceStar, weaponSlotsOpen } from "./combat";
import { changeWardrobe, clearSign, dyePiece, setFilter, writeSign } from "./home";
import { buyLicense, isLocker, openLocker, placeKit } from "./town";
import { claimChain, playScene, talk, tradePrice } from "./friendship";
import { donate, fillOrder, placeProject } from "./projects";
import { VILLAGER_STATION, checkTrade, countTrade, startBloom, villagerAt } from "./villagers";
import { payThanks, useService } from "./services";
import { assignJob, giveJobTool } from "./jobs";
import { loadFromJar } from "./sling";

/** The tag of a grange display box, which belongs to whoever set it down (5.14). */
const DISPLAY_TAG = "display_box";
/** Florabinding's stations: Arcana made at them is the Florist's (v0.7, 5.1, D-272). */
const FLORABINDING_STATIONS = new Set([
  "station.apothecary",
  "station.nectar_pool",
  "station.runic_table",
]);

export { craftOutputs };
export { growCrop, reap } from "./growing";

type PlayerAction = Exclude<
  GameAction,
  {
    type:
      | "tick"
      | "join"
      | "leave"
      | "setWeather"
      | "setClock"
      | "setRegion"
      | "devCount"
      | "finishQuests"
      | "refresh"
      | "spawnCreature";
  }
>;
type ActionOf<T extends PlayerAction["type"]> = Extract<PlayerAction, { type: T }>;
type Outcome = GameReject | undefined;

const SIDES = [
  [1, 0, 0],
  [-1, 0, 0],
  [0, 1, 0],
  [0, -1, 0],
  [0, 0, 1],
  [0, 0, -1],
] as const;

function isCell(cell: Cell): boolean {
  return Number.isInteger(cell.x) && Number.isInteger(cell.y) && Number.isInteger(cell.z);
}

function validSlot(slots: Slots, slot: number): boolean {
  return Number.isInteger(slot) && slot >= 0 && slot < slots.length;
}

function anyoneIn(draft: Draft, zone: ZoneDraft, cell: Cell): boolean {
  return draft
    .sortedPlayers(zone.id)
    .some((other) => bodyOverlapsCell(other.body, cell.x, cell.y, cell.z, draft.config));
}

function setInventory(draft: Draft, player: Player, inventory: Slots): Player {
  const next = { ...player, inventory };
  draft.setPlayer(next);
  draft.out.push({ type: "inventory", profileId: player.profileId });
  return next;
}

/**
 * True when a tile entity holds something that breaking it would spill: items
 * in any of its slots or card slots, something half made, or a fluid in its tank.
 */
export function holdsSomething(entity: TileEntity): boolean {
  const { container, accumulator, processor, tank, planter, cooking, drawer } = entity.state;
  const any = (slots: Slots | undefined) => slots?.some((slot) => slot !== null) === true;
  return (
    any(container?.slots) ||
    (accumulator?.output ?? null) !== null ||
    // Upgrade cards come out first (v0.6, 6.3).
    any(entity.state.cards) ||
    any(processor?.in) ||
    any(processor?.out) ||
    (processor?.recipe ?? null) !== null ||
    (tank?.mb ?? 0) > 0 ||
    (planter ?? null) !== null ||
    (cooking?.dish ?? null) !== null ||
    (drawer?.count ?? 0) > 0 ||
    // A jar's phials (v0.7, 5.6).
    (entity.state.jar?.count ?? 0) > 0 ||
    // A museum display's thing (v0.8, 5.10): taken back out first.
    entity.state.display !== undefined ||
    // An altar mid-ritual keeps its circle's things (v0.7, 6.6).
    entity.state.ritual !== undefined
  );
}

export interface BreakTarget {
  readonly entity: TileEntity | null;
  /** The block or tile entity id, which names its loot for pity counts. */
  readonly source: string;
  readonly hardness: number;
  readonly tool: string;
  readonly minTier: number;
  /** Other kinds of tool that are right for it, each with drops of its own (a hammer on stone). */
  readonly also: readonly string[];
}

/** What breaking a cell would break, or why it cannot be broken (6.4). */
export function breakTargetAt(
  zone: ZoneDraft,
  cell: Cell,
): { ok: true; target: BreakTarget } | { ok: false; reject: GameReject } {
  const entity = zone.entity(cell.x, cell.y, cell.z);
  if (entity) {
    const breakable = zone.entityDef(entity)?.breakable;
    if (!breakable) return { ok: false, reject: "not_allowed" };
    if (breakable.requiresEmpty && holdsSomething(entity))
      return { ok: false, reject: "not_empty" };
    const { hardness, tool, minTier } = breakable;
    return { ok: true, target: { entity, source: entity.def, hardness, tool, minTier, also: [] } };
  }
  const def = zone.blockDef(cell.x, cell.y, cell.z);
  if (!def) return { ok: false, reject: "wrong_target" };
  if (def.unbreakable) return { ok: false, reject: "not_allowed" };
  const above = zone.entity(cell.x, cell.y, cell.z + 1);
  if (above && zone.entityDef(above)?.blocksMovement) {
    return { ok: false, reject: "supports_something" };
  }
  const { hardness, tool, minTier } = def;
  const also = Object.keys(def.dropsWith ?? {});
  return { ok: true, target: { entity: null, source: def.id, hardness, tool, minTier, also } };
}

/** What breaking reads of the tool in hand (6.3). */
export interface HeldTool {
  readonly kind: string;
  readonly tier: number;
  /** Takes the place of the bare hand's power. */
  readonly power: number;
  readonly silken: boolean;
}

/** The tool a player is breaking with, or undefined for a bare hand or a worn tool. */
export function heldTool(draft: Draft, player: Player): HeldTool | undefined {
  const tool = toolOf(draft.lookups, draft.balance.tools, player.inventory[player.selected]);
  if (!tool || tool.durability <= 0) return undefined;
  const stats = toolStats(draft.lookups, draft.balance.tools, tool);
  return { kind: tool.kind, tier: stats.tier, power: stats.speed, silken: stats.silken };
}

/**
 * One use of the tool in a slot (6.3): it takes one use off the tool (or none, by the `toolWear` stat) and gives it one XP, which
 * may raise its level. A tool at 0 stays in the bag, worn, and keeps its
 * level and modifiers.
 */
export function useTool(draft: Draft, player: Player, slot: number): Player {
  const stack = player.inventory[slot];
  const rules = draft.balance.tools;
  const tool = toolOf(draft.lookups, rules, stack);
  if (!stack || !tool || tool.durability < 1) return player;
  const spare = wearSpared(draft, player);
  // Every use rolls, spared or not, so a trait never shifts the rest of the world's luck.
  const roll = draft.rng.chance(spare);
  const spared = spare > 0 && roll;
  const xp = tool.xp + 1;
  const level = toolLevelFor(rules, xp);
  const next = { ...tool, durability: spared ? tool.durability : tool.durability - 1, xp, level };
  if (level > tool.level) {
    draft.out.push({ type: "toolLevel", profileId: player.profileId, slot, level });
  }
  return setInventory(
    draft,
    player,
    withSlot(player.inventory, slot, { ...stack, inst: { tool: next } }),
  );
}

/** The tool in hand when it is of a kind and can still work, with its stack. */
function workingTool(draft: Draft, player: Player, kind: string) {
  const stack = player.inventory[player.selected];
  const tool = toolOf(draft.lookups, draft.balance.tools, stack);
  if (!stack || !tool || tool.kind !== kind) return undefined;
  return { stack, tool };
}

// Breaking (6.4). Progress is added by the tick, here a player only picks a target.

function breakStart(draft: Draft, player: Player, zone: ZoneDraft, a: ActionOf<"breakStart">) {
  if (!isCell(a)) return "wrong_target";
  if (!reaches(draft, player, a)) return "too_far";
  const found = breakTargetAt(zone, a);
  if (!found.ok) return found.reject;
  // Breaking a Foundry that holds metal asks first (6.2). What it holds is kept safe.
  if (found.target.entity && holdsMetal(found.target.entity) && a.confirm !== true) {
    return "confirm_break";
  }
  draft.setPlayer({ ...player, breaking: { x: a.x, y: a.y, z: a.z } });
  return undefined;
}

// Placing (6.5)

export function place(
  draft: Draft,
  player: Player,
  zone: ZoneDraft,
  a: ActionOf<"place">,
  /** False for a seed the Seed Sling plants from afar (5.12). */
  checkReach = true,
): Outcome {
  if (!validSlot(player.inventory, a.slot)) return "not_allowed";
  const stack = player.inventory[a.slot];
  const item = stack ? draft.lookups.item(stack.item) : undefined;
  const places = item?.places;
  // An animal's basket is set down in a barn (5.9).
  const animal = item?.use?.kind === "animal" ? draft.lookups.animal(item.use.animal) : undefined;
  if (animal && isCell(a) && inBounds(zone.bounds, a.x, a.y, a.z)) {
    return placeAnimal(draft, player, zone, a.slot, animal, a);
  }
  // A cart is set down on a track piece (5.4).
  if (item?.use?.kind === "cart" && isCell(a) && inBounds(zone.bounds, a.x, a.y, a.z)) {
    return placeCart(draft, player, zone, a.slot, a);
  }
  // A sky-boat is set at its dock (v0.5, 5.5).
  if (item?.use?.kind === "boat" && isCell(a) && inBounds(zone.bounds, a.x, a.y, a.z)) {
    return setBoat(draft, player, zone, a.slot, a);
  }
  if (!stack || !places) return "wrong_target";
  if (!isCell(a) || !inBounds(zone.bounds, a.x, a.y, a.z)) return "out_of_bounds";
  // On an island only inside its outpost; never on a drift (call 27).
  const refused = buildRefused(draft, zone, a);
  if (refused) return refused;
  if (checkReach && !reachesFrom(draft, player, a.reachFrom ?? [], a, true)) return "too_far";
  if (!zone.isEmpty(a.x, a.y, a.z)) return "blocked";

  const taken = takeFromSlot(player.inventory, a.slot, 1);
  if (!taken) return "missing_items";

  const block = draft.lookups.blockDef(places);
  if (block) {
    const touches = SIDES.some(
      ([dx, dy, dz]) => blockAt(zone.grid, a.x + dx, a.y + dy, a.z + dz) !== 0,
    );
    if (!touches) return "no_support";
    if (block.solid && anyoneIn(draft, zone, a)) return "blocked";
    setInventory(draft, player, taken.slots);
    // A block that rotates takes the way its player faces (stairs climb that way).
    const id = block.rotates ? facedBlockId(block.id, a.facing ?? DEFAULT_FACING) : block.id;
    zone.setBlock(a.x, a.y, a.z, id);
    remember(draft, player.profileId, zone, a, stack.item, id);
    // What Merit's milestones count (5.5).
    draft.count("placed", stack.item);
    // What an outpost holds (the Skyward chapter).
    if (zone.island) draft.count("outpost_placed", zone.island);
    // The Mason grows with blocks placed at home (v0.7, 5.1).
    masonPlaced(draft, player.profileId, zone);
    return undefined;
  }

  const def = draft.lookups.tileEntityDef(places);
  if (!def) return "not_allowed";
  const below = zone.blockDef(a.x, a.y, a.z - 1);
  // Trestle track stands over open sky when it carries on track near enough (5.4).
  const trestle =
    componentOf(def, "track")?.shape === "trestle" &&
    !below &&
    trestleHolds(zone, a, draft.balance.track.trestleSpan);
  // A connector or another pole stands on top of a pole (v0.6, 5.2).
  const onPole = standsOnPole(zone, def, a);
  // A fluid tank stands on another (v0.6, 5.4).
  const onTank =
    def.id === "te.fluid_tank" && zone.entity(a.x, a.y, a.z - 1)?.def === "te.fluid_tank";
  if (
    !trestle &&
    !onPole &&
    !onTank &&
    (!below?.solid || below.shape !== "cube" || !below.walkableTop)
  ) {
    return "no_support";
  }
  if (below && def.placeOn && !def.placeOn.some((tag) => below.tags.includes(tag)))
    return "wrong_target";
  if (def.blocksMovement && anyoneIn(draft, zone, a)) return "blocked";
  if (def.needsOpenSide && !openSides(zone, a).some(Boolean)) return "needs_open_side";
  if (def.tags.includes(HELPER_TAG) && helpersAtWork(draft) >= helperCap(draft)) {
    return "helper_cap";
  }
  // A pipe or a tank never joins two fluids, and a pump stands by water (v0.6, 6.4).
  if (joinsTwoFluids(draft, zone, def.id, a)) return "wrong_fluid";
  if (componentOf(def, "pump") && !waterNear(zone, a)) return "no_water";
  setInventory(draft, player, taken.slots);
  const created = createTileEntity(def, a.x, a.y, a.z);
  // A belt, a funnel or a splitter takes the way its player faces (v0.5, 6.2).
  const made = def.faces
    ? { ...created, state: { ...created.state, facing: a.facing ?? DEFAULT_FACING } }
    : created;
  // A craft set down keeps its stars, and gives them back when broken (D-132).
  const kept =
    def.keepsItem && stack.inst ? { ...made, state: { ...made.state, kept: stack.inst } } : made;
  // A display box is its owner's at the grange (5.14).
  const owned = def.tags.includes(DISPLAY_TAG)
    ? { ...kept, state: { ...kept.state, owner: player.profileId } }
    : kept;
  // A machine the wrench picked up is set down as it was (v0.7, 5.1, D-262).
  const restored = restoreMachine(owned, stack.inst);
  // A seed planted keeps its genome on the crop (v0.8, 5.1).
  const genome = genomeOf(stack);
  const seeded =
    genome && restored.state.growable
      ? {
          ...restored,
          state: { ...restored.state, growable: { ...restored.state.growable, genome } },
        }
      : restored;
  // The Plough's keystone (v0.9, 5.3): a crop starts one stage in, never ripe at once.
  const entity = aheadOneStage(draft, player, def, seeded);
  zone.putEntity(entity);
  startGrowth(draft, zone, entity);
  if (def.tags.includes(STICKS_TAG)) startSticks(draft, zone, a);
  heartcraftPlaced(draft, zone, a);
  settleAround(draft, zone, a);
  remember(draft, player.profileId, zone, a, stack.item, null);
  draft.count("placed", stack.item);
  if (zone.island) draft.count("outpost_placed", zone.island);
  // A weather vane tells the days ahead from the moment it stands (5.2).
  if (componentOf(def, "weatherVane")) fillForecast(draft);
  // Engineering grows with every Torque piece set down (6.10).
  if (def.tags.includes("torque")) {
    addXp(draft, player.profileId, {
      skill: "skill.engineering",
      amount: draft.balance.skillXp.placeTorque,
    });
  }
  return undefined;
}

// Using things (6.6, 6.7)

export function closeContainer(draft: Draft, player: Player): Player {
  if (!player.open) {
    // The pup's bag closes too (5.9).
    if (!player.petOpen) return player;
    const next = { ...player, petOpen: false };
    draft.setPlayer(next);
    return next;
  }
  const next = { ...player, open: null, petOpen: false };
  draft.setPlayer(next);
  draft.out.push({ type: "containerClosed", profileId: player.profileId, ...player.open });
  // A chest with a sorting card tidies itself as it closes (v0.6, call 45).
  const { x, y, z } = player.open;
  const zone = draft.zone(player.zoneId);
  const chest = zone?.entity(x, y, z);
  const slots = chest?.state.container?.slots;
  if (
    zone &&
    chest &&
    slots &&
    chest.state.cards?.some(
      (card) => card && draft.lookups.item(card.item)?.card?.kind === "sorting",
    )
  ) {
    zone.putEntity(
      {
        ...chest,
        state: {
          ...chest.state,
          container: { ...chest.state.container, slots: sorted(draft, slots) },
        },
      },
      "container",
    );
  }
  return next;
}

function open(draft: Draft, player: Player, zone: ZoneDraft, at: Cell): Outcome {
  // A Foundry's drain opens the Foundry it belongs to (11.1).
  const there = zone.entity(at.x, at.y, at.z);
  let cell = at;
  if (there && componentOf(zone.entityDef(there), "drain")) {
    const owner = ownerOf(draft, zone, at);
    if (!owner) return "not_formed";
    cell = { x: owner.entity.x, y: owner.entity.y, z: owner.entity.z };
  }
  const entity = zone.entity(cell.x, cell.y, cell.z);
  // A locker opens the character's own locker, the same from every one (3.1).
  if (isLocker(zone, cell)) return openLocker(draft, closeContainer(draft, player), cell);
  // A chest shows its slots, a machine its own screen. Both are "open" to the rules.
  if (!entity?.state.container && !machineAt(zone, cell)) return "wrong_target";
  const closed = closeContainer(draft, player);
  draft.setPlayer({ ...closed, open: cell });
  draft.out.push({ type: "containerOpened", profileId: player.profileId, ...cell });
  // A station in a kitchen also says what the kitchen can make (6.7).
  tellKitchen(draft, closed, zone, cell);
  // A ritual altar says its rituals and what each lacks (v0.7, 6.6).
  tellRituals(draft, closed, zone, cell);
  // An Enchanting Lectern says its offers for the item on it (v0.7, 6.7).
  tellLectern(draft, closed, zone, cell);
  return undefined;
}

function till(draft: Draft, player: Player, zone: ZoneDraft, cell: Cell): Outcome {
  const held = player.inventory[player.selected];
  const item = held ? draft.lookups.item(held.item) : undefined;
  if (item?.use?.kind !== "till") return "wrong_target";
  if ((toolOf(draft.lookups, draft.balance.tools, held)?.durability ?? 0) < 1) return "worn";
  const target = zone.blockDef(cell.x, cell.y, cell.z)?.becomes?.hoe;
  if (!target) return "wrong_target";
  const above = zone.entity(cell.x, cell.y, cell.z + 1);
  if (
    zone.blockDef(cell.x, cell.y, cell.z + 1) ||
    (above && zone.entityDef(above)?.blocksMovement)
  ) {
    return "blocked";
  }
  if (above) zone.popEntity(above);
  zone.setBlock(cell.x, cell.y, cell.z, target);
  useTool(draft, player, player.selected);
  return undefined;
}

function fill(draft: Draft, player: Player, zone: ZoneDraft, cell: Cell): Outcome {
  const held = player.inventory[player.selected];
  const item = held ? draft.lookups.item(held.item) : undefined;
  if (item?.use?.kind !== "fill") return "wrong_target";
  if (player.activity) return "busy";
  // Still water fills a bucket at once and is never used up.
  const water = zone.blockDef(cell.x, cell.y, cell.z)?.tags.includes("water") === true;
  const filled = water ? draft.stacksOf(item.fills?.["fluid.water"] ?? "", 1)[0] : undefined;
  if (held && filled) {
    const taken = takeFromSlot(player.inventory, player.selected, 1);
    const added = taken ? addStack(taken.slots, filled, draft.lookups.item) : undefined;
    if (!added || added.left > 0) return "inventory_full";
    setInventory(draft, player, added.slots);
    return undefined;
  }
  // Water is scooped out of the open sky: the whole column must be empty.
  for (let z = 0; z < ZONE_LAYERS; z++) {
    if (blockAt(zone.grid, cell.x, cell.y, z) !== 0) return "wrong_target";
  }
  const endsAtTick = zone.after(draft.balance.bucket.fillSec);
  draft.setPlayer({ ...player, activity: { kind: "fill", slot: player.selected, endsAtTick } });
  draft.out.push({ type: "activity", profileId: player.profileId });
  zone.schedule({
    atTick: endsAtTick,
    key: `activity:${player.profileId}`,
    kind: "activityDone",
    profileId: player.profileId,
  });
  return undefined;
}

/**
 * A watering can (6.3): it holds `canUses` waterings, and each one is a use
 * of the tool. Aimed at still water it fills up again, for free.
 */
function waterWithCan(draft: Draft, player: Player, zone: ZoneDraft, cell: Cell): Outcome {
  const held = workingTool(draft, player, "can");
  if (!held) return "wrong_target";
  const { stack, tool } = held;
  const def = zone.blockDef(cell.x, cell.y, cell.z);
  if (def?.tags.includes("water")) {
    const full = draft.balance.tools.canUses;
    if ((tool.water ?? 0) >= full) return "not_allowed";
    setInventory(
      draft,
      player,
      withSlot(player.inventory, player.selected, {
        ...stack,
        inst: { tool: { ...tool, water: full } },
      }),
    );
    return undefined;
  }
  const target = def?.becomes?.water;
  if (!target) return "wrong_target";
  if (tool.durability < 1) return "worn";
  if ((tool.water ?? 0) < 1) return "tank_empty";
  zone.setBlock(cell.x, cell.y, cell.z, target);
  const poured = withSlot(player.inventory, player.selected, {
    ...stack,
    inst: { tool: { ...tool, water: (tool.water ?? 0) - 1 } },
  });
  useTool(draft, { ...player, inventory: poured }, player.selected);
  const above = zone.entity(cell.x, cell.y, cell.z + 1);
  if (above?.state.growable?.thirsty) growCrop(draft, zone, above);
  return undefined;
}

/**
 * A sickle (6.3): cuts tall grass, flowers in bloom and ripe crops in the 3x3
 * around the cell aimed at, into the bag, for one use of the tool. Nothing
 * to cut costs nothing.
 */
function cut(draft: Draft, player: Player, zone: ZoneDraft, cell: Cell): Outcome {
  const held = workingTool(draft, player, "sickle");
  if (!held) return "wrong_target";
  if (held.tool.durability < 1) return "worn";
  let any = false;
  for (let dy = -1; dy <= 1; dy++) {
    for (let dx = -1; dx <= 1; dx++) {
      const at = { x: cell.x + dx, y: cell.y + dy, z: cell.z };
      const entity = zone.entity(at.x, at.y, at.z);
      if (!entity || entity.x !== at.x || entity.y !== at.y) continue;
      const def = zone.entityDef(entity);
      if (def?.tags.includes("cut")) {
        const loot = zone.entityLoot(entity);
        zone.removeEntity(at.x, at.y, at.z);
        draft.give(player.profileId, zone.roll(loot.table, loot.source));
        addXp(draft, player.profileId, def.breakable?.xp);
        any = true;
      } else if (componentOf(def, "growable") && harvest(draft, player, zone, at) === undefined) {
        any = true;
      }
    }
  }
  if (!any) return "wrong_target";
  const now = draft.player(player.profileId) ?? player;
  useTool(draft, now, now.selected);
  return undefined;
}

/**
 * A spore on a heartwood log in the world (6.6): the log becomes a mushroom
 * log in its cell, which grows mushrooms by itself. Breaking it gives both back.
 */
function convert(draft: Draft, player: Player, zone: ZoneDraft, cell: Cell): Outcome {
  const held = player.inventory[player.selected];
  const use = held ? draft.lookups.item(held.item)?.use : undefined;
  if (use?.kind !== "convert" || zone.blockDef(cell.x, cell.y, cell.z)?.id !== use.block) {
    return "wrong_target";
  }
  const def = draft.lookups.tileEntityDef(use.into);
  if (!def) return "not_allowed";
  const taken = takeFromSlot(player.inventory, player.selected, 1);
  if (!taken) return "missing_items";
  setInventory(draft, player, taken.slots);
  zone.removeBlock(cell.x, cell.y, cell.z);
  zone.putEntity(createTileEntity(def, cell.x, cell.y, cell.z));
  settleAround(draft, zone, cell);
  return undefined;
}

function water(draft: Draft, player: Player, zone: ZoneDraft, cell: Cell): Outcome {
  const held = player.inventory[player.selected];
  if (held && draft.lookups.item(held.item)?.tool?.kind === "can") {
    return waterWithCan(draft, player, zone, cell);
  }
  const item = held ? draft.lookups.item(held.item) : undefined;
  const charges = chargesOf(held);
  if (!held || !item?.charges || item.use?.kind !== "water" || charges < 1) return "wrong_target";
  const target = zone.blockDef(cell.x, cell.y, cell.z)?.becomes?.water;
  if (!target) return "wrong_target";

  zone.setBlock(cell.x, cell.y, cell.z, target);
  const left: ItemStack | null =
    charges > 1
      ? { ...held, inst: { charges: charges - 1 } }
      : (draft.stacksOf(item.charges.emptyItem, 1)[0] ?? null);
  setInventory(draft, player, withSlot(player.inventory, player.selected, left));

  // A crop that was waiting for water drinks at once.
  const above = zone.entity(cell.x, cell.y, cell.z + 1);
  if (above?.state.growable?.thirsty) growCrop(draft, zone, above);
  return undefined;
}

function deposit(draft: Draft, player: Player, zone: ZoneDraft, cell: Cell): Outcome {
  if (machineAt(zone, cell)) return machineDeposit(draft, player, zone, cell);
  // The quick deposit at a crate ships what is in hand (6.9).
  if (sells(zone, zone.entity(cell.x, cell.y, cell.z))) return ship(draft, player, zone, cell);
  const entity = zone.entity(cell.x, cell.y, cell.z);
  const component = entity ? componentOf(zone.entityDef(entity), "accumulator") : undefined;
  const state = entity?.state.accumulator;
  if (!entity || !component || !state) return "wrong_target";
  const held = player.inventory[player.selected];
  const value = held ? component.values[held.item] : undefined;
  if (!held || !value) return "wrong_target";
  if (state.readyAtTick !== null || state.output !== null) return "not_empty";

  const count = Math.min(held.count, Math.floor((component.threshold - state.units) / value));
  const taken = count >= 1 ? takeFromSlot(player.inventory, player.selected, count) : null;
  if (!taken) return "not_empty";
  setInventory(draft, player, taken.slots);

  const units = state.units + count * value;
  const full = units >= component.threshold;
  const readyAtTick = full ? zone.after(component.timeSec / helperSpeed(draft, entity)) : null;
  zone.putEntity({
    ...entity,
    state: { ...entity.state, accumulator: { units, readyAtTick, output: null } },
  });
  if (readyAtTick !== null) {
    zone.schedule({
      atTick: readyAtTick,
      key: `acc:${cell.x},${cell.y},${cell.z}`,
      kind: "accumulatorDone",
      ...cell,
    });
  }
  return undefined;
}

/** The quick verb: whatever is ready comes out. With nothing ready and an empty hand, the helper does. */
function collect(draft: Draft, player: Player, zone: ZoneDraft, cell: Cell): Outcome {
  const result = collectReady(draft, player, zone, cell);
  const helper = zone.entity(cell.x, cell.y, cell.z)?.state.helper;
  if (result !== undefined && helper && !player.inventory[player.selected]) {
    return takeHelper(draft, player, zone, cell);
  }
  return result;
}

function collectReady(draft: Draft, player: Player, zone: ZoneDraft, cell: Cell): Outcome {
  if (machineAt(zone, cell)) return machineCollect(draft, player, zone, cell);
  const entity = zone.entity(cell.x, cell.y, cell.z);
  if (entity?.state.generator) return generatorCollect(draft, player, zone, cell);
  if (entity?.state.planter) return emptyPlanter(draft, player, zone, cell);
  const state = entity?.state.accumulator;
  if (!entity || !state?.output) return "wrong_target";
  const added = addStack(player.inventory, state.output, draft.lookups.item);
  if (added.left === state.output.count) return "inventory_full";
  setInventory(draft, player, added.slots);
  const output = added.left > 0 ? { ...state.output, count: added.left } : null;
  zone.putEntity({ ...entity, state: { ...entity.state, accumulator: { ...state, output } } });
  return undefined;
}

/** Lies down in a bed, which becomes this character's own (6.10). */
function sleep(draft: Draft, player: Player, zone: ZoneDraft, cell: Cell): Outcome {
  if (!bedAt(zone, cell)) return "wrong_target";
  if (player.activity) return "busy";
  if (bedTaken(draft, zone, cell, player.profileId)) return "bed_taken";
  const again = player.lying && player.lying.x === cell.x && player.lying.y === cell.y;
  if (again && player.lying?.z === cell.z) return undefined;
  const closed = closeContainer(draft, player);
  draft.setPlayer({
    ...closed,
    breaking: null,
    sitting: null,
    bed: cell,
    lying: { ...cell, sinceTick: draft.tick },
  });
  // Someone lying down asks the others again.
  draft.sleep = { ...draft.sleep, stayUp: false };
  return undefined;
}

function interact(draft: Draft, player: Player, zone: ZoneDraft, a: ActionOf<"interact">): Outcome {
  if (!isCell(a)) return "wrong_target";
  if (a.verb === "wake") {
    getUp(draft, player);
    return undefined;
  }
  const cell: Cell = { x: a.x, y: a.y, z: a.z };
  // The grappling hook reaches past the hand (5.8).
  if (a.verb === "grapple") return grapple(draft, player, zone, cell);
  // A lens reads past the hand too (v0.7, 5.6).
  if (a.verb === "scan") return scan(draft, player, zone, cell);
  // A bucket is filled from a tank, from still water, or from a column of open
  // sky, where only the distance on the ground counts.
  const here = zone.entity(cell.x, cell.y, cell.z);
  const hereDef = here ? zone.entityDef(here) : undefined;
  const drain = componentOf(hereDef, "drain") !== undefined;
  const tank = here?.state.tank !== undefined || drain;
  const sky = a.verb === "fill" && !tank && !zone.blockDef(cell.x, cell.y, cell.z);
  const aim = sky ? { ...cell, z: Math.floor(player.body.h / 2) } : cell;
  if (!reaches(draft, player, aim)) return "too_far";
  switch (a.verb) {
    case "open":
      return open(draft, player, zone, cell);
    case "till":
      return till(draft, player, zone, cell);
    case "fill":
      if (workingTool(draft, player, "can")) return waterWithCan(draft, player, zone, cell);
      if (drain) return drainFill(draft, player, zone, cell);
      return tank ? fillFromTank(draft, player, zone, cell) : fill(draft, player, zone, cell);
    case "cut":
      return cut(draft, player, zone, cell);
    case "dig":
      if (!workingTool(draft, player, "shovel")) return "missing";
      return dig(draft, player, zone, cell);
    case "pour":
      if (drain) return drainPour(draft, player, zone, cell);
      // Sap poured into a Vitality Font (v0.9, 5.2).
      if (fontAt(zone, cell)) return pourSap(draft, player, zone, cell);
      return pour(draft, player, zone, cell);
    case "work": {
      // An engine cart is wound by hand (5.4).
      const cranked = crankCart(draft, zone, cell);
      if (cranked !== "none") return cranked;
      // A cauldron is stirred (v0.7, 6.4).
      if (cauldronAt(zone, cell)) return stir(draft, player, zone, cell);
      // The Analyzer reads the seeds in hand (v0.8, 5.1).
      if (hereDef?.tags.includes(ANALYZER_TAG)) {
        // Bees too (D-288).
        if (beeOf(player.inventory[player.selected])) return readBee(draft, player);
        return analyze(draft, player, zone, cell);
      }
      // The cutting board slices or minces what is in hand (v0.8, call 33).
      if (hereDef?.tags.includes("cutting_board")) return prepIngredient(draft, player, cell);
      // The Alchemy Bench attunes what is in hand (v0.8, 5.1).
      if (hereDef?.tags.includes("alchemy_bench")) return attune(draft, player, zone, cell);
      // A hand crank is turned (v0.5, 5.2); a station is worked.
      if (torqueNode(zone, here)?.drive === "crank") {
        return turnCrank(draft, player, zone, cell);
      }
      return work(draft, player, zone, cell);
    }
    case "glue":
      return glue(draft, player, zone, cell);
    case "pull":
      return pull(draft, player, zone, cell);
    case "turn":
      return turnPiece(draft, player, zone, cell);
    case "cast":
      return castBook(draft, player, zone, cell);
    case "lift":
      // With an empty hand, an animal goes back into its basket as it was (D-313).
      if (!player.inventory[player.selected] && animalAt(draft, zone.id, cell)) {
        return liftAnimal(draft, player, zone, cell);
      }
      return liftMachine(draft, player, zone, cell, holdsCallingTool(draft, player, "wrench"));
    case "brush":
      return brush(draft, player, zone, cell);
    case "charm":
      return charm(draft, player, zone, cell);
    case "toggle":
      if (here?.state.faucet) return toggleFaucet(draft, zone, cell);
      if (isValve(zone, here)) return toggleValve(draft, zone, cell);
      if (isFlippable(zone, here)) return flipSignal(zone, cell);
      return toggleDoor(draft, zone, cell);
    case "water":
      return water(draft, player, zone, cell);
    case "harvest":
      return harvest(draft, player, zone, cell);
    case "deposit": {
      // The stack in hand goes into a cargo cart standing still (5.4).
      const cargo = stoppedCargo(zone, cell);
      if (cargo) return depositInCart(draft, player, zone, cargo);
      return deposit(draft, player, zone, cell);
    }
    case "collect":
      // A cart standing empty of riders goes back to the bag (5.4).
      if (zone.carts.some((cart) => cart.x === cell.x && cart.y === cell.y && cart.z === cell.z)) {
        return pickUpCart(draft, player, zone, cell);
      }
      return collect(draft, player, zone, cell);
    case "sleep":
      return sleep(draft, player, zone, cell);
    case "sit":
      return sit(draft, player, zone, cell);
    case "pet":
      return petAnimal(draft, player, zone, cell);
    case "dye":
      return dyePiece(draft, player, zone, cell, (slots) => setInventory(draft, player, slots));
    case "ring":
      return ring(draft, player, zone, cell);
    case "serve":
      return serve(draft, player, zone, cell);
    case "clear":
      return clearTable(draft, player, zone, cell);
    case "catch":
      return catchBug(draft, player, zone, cell);
    case "fertilize":
      return fertilize(draft, player, zone, cell);
    case "enrich":
      return enrich(draft, player, zone, cell);
    case "convert":
      return convert(draft, player, zone, cell);
    case "plant":
      return plant(draft, player, zone, cell);
    case "helper":
      return putHelper(draft, player, zone, cell);
    case "feed":
      // A piece there (a tiny helper, a moth), or else a barn animal standing there (5.9).
      return zone.entity(cell.x, cell.y, cell.z)
        ? feed(draft, player, zone, cell)
        : feedAnimal(draft, player, zone, cell);
    case "talk": {
      const outcome = talk(draft, player, zone, cell, false);
      // A villager hands a treat to a costume on Hollow Eve (v0.9, 5.10).
      const talked = villagerAt(draft, cell)?.[0].id;
      const me = draft.player(player.profileId);
      if (!outcome && talked && me) festivalTreat(draft, me, talked);
      // Tally hands over the thanks kept for this character (5.18).
      const after = draft.player(player.profileId);
      if (!outcome && after && villagerAt(draft, cell)?.[0].id === "villager.tally") {
        payThanks(draft, after);
      }
      return outcome;
    }
    case "gift":
      return talk(draft, player, zone, cell, true);
    case "donate": {
      // A museum display takes one thing of its wing (v0.8, 5.10).
      const shown = museumDonate(draft, player, zone, cell);
      return shown !== null ? shown : donate(draft, player, cell);
    }
    case "fill_order":
      return fillOrder(draft, player, zone, cell);
    case "bloom":
      return startBloom(draft, zone, cell);
    case "ship":
      return ship(draft, player, zone, cell);
    case "upgrade":
      return upgradeChest(draft, player, zone, cell);
    case "store":
      if (isJar(zone, cell)) return jarStore(draft, player, zone, cell);
      return drawerStore(draft, player, zone, cell);
    case "take": {
      const shown = museumTake(draft, player, zone, cell);
      if (shown !== null) return shown;
      if (isJar(zone, cell)) {
        // The Phial Sling in hand loads from the jar instead (5.10).
        const loaded = loadFromJar(draft, player, zone, cell);
        if (loaded !== null) return loaded;
        return jarTake(draft, player, zone, cell);
      }
      return drawerTake(draft, player, zone, cell);
    }
    case "travel":
      return travel(draft, player, zone, cell);
    case "activate":
      // Hollow Eve's maze chest: whoever gets there opens it once (v0.9, 5.10).
      if (zone.entity(cell.x, cell.y, cell.z)?.def === "te.maze_chest") {
        return mazeFinish(draft, player);
      }
      // A junction's switch is flipped (5.4).
      if (trackOf(zone, here)?.shape === "junction") return flipSwitch(zone, cell);
      return useFixture(draft, player, zone, cell);
    case "ride":
      return rideZipline(draft, player, zone, cell);
    default:
      return "not_allowed";
  }
}

// Crafting and repair (6.7)

/** The station a tile entity offers to someone crafting at it, if any. A machine offers none. */
function stationAt(zone: ZoneDraft, cell: Cell): string | undefined {
  const entity = zone.entity(cell.x, cell.y, cell.z);
  const processor = entity ? componentOf(zone.entityDef(entity), "processor") : undefined;
  return processor?.auto ? undefined : processor?.station;
}

/**
 * Recipes a player cannot make from a list: a table is worked at its station
 * (a sieve), and a recipe with a fluid belongs to a machine.
 */
function madeFromList(recipe: RecipeDef): boolean {
  return !recipe.loot && !recipe.fluidIn && !recipe.fluidOut;
}

/**
 * Takes `count` things that are emptied, not used up (a full bucket). Returns
 * the slots without them and what comes back, or null when there are too few.
 */
function takeEmptied(
  draft: Draft,
  slots: Slots,
  matches: (itemId: string) => boolean,
  count: number,
): { slots: Slots; back: ItemStack[] } | null {
  const next = slots.slice();
  const back: ItemStack[] = [];
  let left = count;
  for (let i = 0; i < next.length && left > 0; i++) {
    const held = next[i];
    if (!held || !matches(held.item)) continue;
    const taken = Math.min(left, held.count);
    next[i] = taken === held.count ? null : { ...held, count: held.count - taken };
    left -= taken;
    const empty = draft.lookups.item(held.item)?.charges?.emptyItem;
    if (empty) back.push(...draft.stacksOf(empty, taken));
  }
  return left > 0 ? null : { slots: next, back };
}

/** Hands over what a craft made, counts it for the world and gives its XP. */
export function deliverCraft(
  draft: Draft,
  profileId: string,
  recipe: RecipeDef,
  count: number,
  stars?: Stars,
  mutation?: string,
): void {
  // A minigame's stars land on what it made (6.10).
  const made = withStars(
    draft,
    craftOutputs(draft, recipe, count, true),
    recipe.quality ? (stars ?? 1) : undefined,
  );
  // A magic flower keeps the mutation its petals all carried (v0.7, 5.3).
  const stacks = mutation
    ? made.map((stack) =>
        draft.lookups.item(stack.item)?.tags.includes("magic_flower")
          ? { ...stack, inst: { stars: 0 as const, mutation } }
          : stack,
      )
    : made;
  // An orb is bound to whoever made it (v0.9, 5.2).
  const bound = recipe.font ? bindOrbs(stacks, profileId) : stacks;
  draft.give(profileId, bound);
  for (const stack of bound) draft.count("crafted", stack.item, stack.count);
  // Living armor learns steady hands from things made (v0.9, 5.2).
  livingEarn(draft, profileId, "steady", count);
  addXp(
    draft,
    profileId,
    recipe.xp,
    count,
    FLORABINDING_STATIONS.has(recipe.station) ? "florabinding" : undefined,
  );
}

/**
 * The mutation a magic flower keeps (v0.7, 5.3): when every flower the craft
 * took out of the bag carried the same one. Read from what left the bag.
 */
function petalMutation(
  draft: Draft,
  recipe: RecipeDef,
  before: Slots,
  after: Slots,
): string | undefined {
  const makesFlower = recipe.outputs.some((out) =>
    draft.lookups.item(out.item)?.tags.includes("magic_flower"),
  );
  if (!makesFlower) return undefined;
  const mutations = new Set<string | undefined>();
  before.forEach((stack, slot) => {
    if (!stack || !draft.lookups.item(stack.item)?.tags.includes("flower")) return;
    const left = after[slot];
    const kept = left && left.item === stack.item ? left.count : 0;
    if (kept >= stack.count) return;
    const inst = stack.inst;
    mutations.add(inst && "mutation" in inst ? inst.mutation : undefined);
  });
  if (mutations.size !== 1) return undefined;
  return [...mutations][0];
}

function craft(draft: Draft, player: Player, zone: ZoneDraft, a: ActionOf<"craft">): Outcome {
  const recipe = draft.lookups.recipe(a.recipeId);
  if (!recipe) return "wrong_target";
  if (recipe.requires && !conditionHolds(draft, recipe.requires, player)) return "locked";
  if (!madeFromList(recipe)) return "not_allowed";
  if (!Number.isInteger(a.count) || a.count < 1 || a.count > 99) return "not_allowed";
  if (player.activity || player.craftGame) return "busy";
  const trade = recipe.station.startsWith(VILLAGER_STATION);
  const caravan = isCaravanStation(draft, recipe.station);
  if (trade) {
    const refused = checkTrade(draft, player, recipe, a.villager, a.count);
    if (refused) return refused;
  } else if (caravan) {
    // The caravan trades at its dock while it is docked, from today's stock (5.4).
    if (!caravanOpen(draft, recipe)) return "locked";
    if (!a.station || !isCell(a.station)) return "wrong_target";
    const dock = zone.entity(a.station.x, a.station.y, a.station.z);
    if (zone.id !== HOME_ZONE || dock?.def !== caravanDock(draft, recipe.station)) {
      return "wrong_target";
    }
    if (!reaches(draft, player, a.station)) return "too_far";
    const used = draft.daily[`trade:${recipe.id}`] ?? 0;
    if (used + a.count > (recipe.dailyLimit ?? Infinity)) return "sold_out";
  } else if (recipe.station !== "hand") {
    if (!a.station || !isCell(a.station)) return "wrong_target";
    if (stationAt(zone, a.station) !== recipe.station) return "wrong_target";
    if (!reaches(draft, player, a.station)) return "too_far";
  }

  // A price in Pels comes out of the wallet (6.9). It is checked first, and taken last.
  const price = (trade ? tradePrice(draft, player, recipe) : (recipe.pels ?? 0)) * a.count;
  if (price > player.pels) return "no_pels";
  // A cost in Nectar comes from the pool, or the pool beside a Runic Table (v0.7, 5.3).
  const nectar = (recipe.nectar ?? 0) * a.count;
  const pool =
    nectar > 0 && a.station && isCell(a.station) ? nectarSource(draft, zone, a.station) : undefined;
  if (nectar > 0 && (!pool || nectarHeld(draft, zone, pool) + 1e-9 < nectar)) return "no_nectar";
  // A cost in Vitality comes from the Font, which must stand at the recipe's tier (v0.9, 5.2).
  const font =
    recipe.font && a.station && isCell(a.station)
      ? fontCraft(draft, zone, a.station, recipe.font, a.count)
      : undefined;
  if (typeof font === "string") return font;
  // A cost in Starlight comes from the starlight altar (v0.9, 5.3).
  const starlight = (recipe.starlight ?? 0) * a.count;
  if (starlight > 0 && (!a.station || !isCell(a.station))) return "wrong_target";
  if (starlight > 0 && a.station && isCell(a.station)) {
    if (starlightHeld(zone, a.station) + 1e-9 < starlight) return "no_starlight";
  }
  let inventory: Slots = player.inventory;
  const back: ItemStack[] = [];
  for (const input of recipe.inputs) {
    const matches = itemMatcher(draft, input.ref);
    if (input.consumed === false) {
      if (countWhere(inventory, matches) < input.count) return "missing_items";
      continue;
    }
    if (input.emptied) {
      const emptied = takeEmptied(draft, inventory, matches, input.count * a.count);
      if (!emptied) return "missing_items";
      inventory = emptied.slots;
      back.push(...emptied.back);
      continue;
    }
    const next = takeWhere(inventory, matches, input.count * a.count);
    if (!next) return "missing_items";
    inventory = next;
  }
  // The empty buckets come back at once, and everything the craft could give
  // must fit beside them.
  const returned = addStacks(inventory, back, draft.lookups.item);
  if (returned.left.length) return "inventory_full";
  inventory = returned.slots;
  if (
    addStacks(inventory, craftOutputs(draft, recipe, a.count, false), draft.lookups.item).left
      .length
  ) {
    return "inventory_full";
  }

  const mutation = petalMutation(draft, recipe, player.inventory, inventory);
  let spent = setInventory(draft, player, inventory);
  if (pool) drawNectar(draft, zone, pool, nectar);
  if (font && a.station && isCell(a.station)) drawFont(draft, zone, a.station, font.cost);
  if (starlight > 0 && a.station && isCell(a.station)) drawStarlight(zone, a.station, starlight);
  if (price > 0) {
    payPels(draft, spent, price);
    spent = draft.player(player.profileId) ?? spent;
  }
  if (trade || caravan) countTrade(draft, recipe, a.count);
  // A craft minigame takes the place of the wait (6.10).
  if (recipe.minigame && a.station && recipe.station !== "hand" && !trade && !caravan) {
    startCraftGame(draft, spent, { ...recipe, minigame: recipe.minigame }, a.count, a.station);
    return undefined;
  }
  if (recipe.timeSec <= 0) {
    deliverCraft(draft, player.profileId, recipe, a.count, undefined, mutation);
    return undefined;
  }
  const fontSpeed = font ? font.speed : 1;
  const endsAtTick =
    draft.tick + ticks((recipe.timeSec * a.count) / (workSpeedOf(draft, player) * fontSpeed));
  draft.setPlayer({
    ...spent,
    activity: {
      kind: "craft",
      recipe: recipe.id,
      count: a.count,
      endsAtTick,
      ...(mutation ? { mutation } : {}),
    },
  });
  draft.out.push({ type: "activity", profileId: player.profileId });
  zone.schedule({
    atTick: endsAtTick,
    key: `activity:${player.profileId}`,
    kind: "activityDone",
    profileId: player.profileId,
  });
  return undefined;
}

/**
 * Mends a tool at a station (6.3): each repair item of its head's material
 * brings back `repairPerItem` of its max durability, as many as it takes to
 * be whole and the bag holds. Its level and modifiers stay.
 */
function repair(draft: Draft, player: Player, zone: ZoneDraft, a: ActionOf<"repair">): Outcome {
  if (!validSlot(player.inventory, a.slot)) return "not_allowed";
  if (!isCell(a) || !stationAt(zone, a)) return "wrong_target";
  if (!reaches(draft, player, a)) return "too_far";
  const rules = draft.balance.tools;
  const stack = player.inventory[a.slot];
  const tool = toolOf(draft.lookups, rules, stack);
  const material = tool ? draft.lookups.material(tool.parts.head) : undefined;
  if (!stack || !tool || !material) return "wrong_target";
  const max = toolStats(draft.lookups, rules, tool).maxDurability;
  if (tool.durability >= max) return "not_allowed";
  const per = Math.max(1, Math.round(rules.repairPerItem * max));
  const held = countWhere(player.inventory, (itemId) => itemId === material.repair);
  const count = Math.min(held, Math.ceil((max - tool.durability) / per));
  const paid =
    count > 0 ? takeWhere(player.inventory, (id) => id === material.repair, count) : null;
  if (!paid) return "missing_items";
  const durability = Math.min(max, tool.durability + count * per);
  setInventory(
    draft,
    player,
    withSlot(paid, a.slot, { ...stack, inst: { tool: { ...tool, durability } } }),
  );
  const { repairSkill, repairXp } = draft.balance.skills;
  addXp(draft, player.profileId, { skill: repairSkill, amount: repairXp });
  return undefined;
}

// The Tool Bench (6.3). It works from the bag, so nothing is ever left in it.

/** Where whole tools are put together and modifiers added. */
export const TOOL_BENCH = "station.tool_bench";

function atToolBench(draft: Draft, player: Player, zone: ZoneDraft, cell: Cell): Outcome {
  if (!isCell(cell) || stationAt(zone, cell) !== TOOL_BENCH) return "wrong_target";
  if (!reaches(draft, player, cell)) return "too_far";
  return undefined;
}

/** True for distinct, valid slots of the bag. */
function distinctSlots(player: Player, slots: readonly number[]): boolean {
  return (
    slots.every((slot) => validSlot(player.inventory, slot)) && new Set(slots).size === slots.length
  );
}

/**
 * A head, a handle and a binding from the bag make the tool whose kind and
 * head material match (6.3). The tool starts at level 1 with full
 * durability, and takes its quality from the head.
 */
function toolBuild(
  draft: Draft,
  player: Player,
  zone: ZoneDraft,
  a: ActionOf<"toolBuild">,
): Outcome {
  const refused = atToolBench(draft, player, zone, a);
  if (refused) return refused;
  if (!distinctSlots(player, [a.head, a.handle, a.binding])) return "not_allowed";
  const partIn = (slot: number) => {
    const stack = player.inventory[slot];
    return stack ? { stack, part: draft.lookups.item(stack.item)?.part } : undefined;
  };
  const head = partIn(a.head);
  const handle = partIn(a.handle)?.part;
  const binding = partIn(a.binding)?.part;
  const kind = head?.part?.slot === "head" ? head.part.kind : undefined;
  if (!head?.part || !kind || handle?.slot !== "handle" || binding?.slot !== "binding") {
    return "wrong_part";
  }
  const item = draft.lookups.toolItem(kind, head.part.material);
  if (!item?.tool) return "wrong_part";
  const inst = head.stack.inst;
  const quality = inst && "stars" in inst ? Math.max(1, inst.stars) : 1;
  const rules = draft.balance.tools;
  const tool = freshTool(
    draft.lookups,
    rules,
    {
      kind,
      parts: { head: head.part.material, handle: handle.material, binding: binding.material },
    },
    quality,
  );

  let slots: Slots | undefined = player.inventory;
  for (const slot of [a.head, a.handle, a.binding]) {
    slots = slots ? takeFromSlot(slots, slot, 1)?.slots : undefined;
  }
  if (!slots) return "missing_items";
  const added = addStack(slots, { item: item.id, count: 1, inst: { tool } }, draft.lookups.item);
  if (added.left > 0) return "inventory_full";
  setInventory(draft, player, added.slots);
  draft.count("crafted", item.id, 1);
  livingEarn(draft, player.profileId, "steady", 1);
  return undefined;
}

/**
 * A modifier item from the bag goes onto a tool in the bag for one level of
 * its modifier, if the tool has a free slot (6.3). An item that cannot apply
 * is refused and kept.
 */
function toolModify(
  draft: Draft,
  player: Player,
  zone: ZoneDraft,
  a: ActionOf<"toolModify">,
): Outcome {
  const refused = atToolBench(draft, player, zone, a);
  if (refused) return refused;
  if (!distinctSlots(player, [a.tool, a.item])) return "not_allowed";
  const rules = draft.balance.tools;
  const stack = player.inventory[a.tool];
  const tool = toolOf(draft.lookups, rules, stack);
  const extra = player.inventory[a.item];
  const modifier = extra ? draft.lookups.toolModifierOf(extra.item) : undefined;
  if (!stack || !tool) return "wrong_target";
  if (!modifier) return "cannot_modify";
  const level = tool.modifiers.find((held) => held.id === modifier.id)?.level ?? 0;
  if (level >= modifier.maxLevel) return "cannot_modify";
  const stats = toolStats(draft.lookups, rules, tool);
  if (stats.usedSlots >= stats.slots) return "no_slot";
  const taken = takeFromSlot(player.inventory, a.item, 1);
  if (!taken) return "missing_items";
  const modifiers =
    level > 0
      ? tool.modifiers.map((held) =>
          held.id === modifier.id ? { ...held, level: level + 1 } : held,
        )
      : [...tool.modifiers, { id: modifier.id, level: 1 }];
  setInventory(
    draft,
    player,
    withSlot(taken.slots, a.tool, { ...stack, inst: { tool: { ...tool, modifiers } } }),
  );
  return undefined;
}

// Moving items (6.6)

function moveItem(draft: Draft, player: Player, zone: ZoneDraft, a: ActionOf<"moveItem">): Outcome {
  const chest = player.open ? zone.entity(player.open.x, player.open.y, player.open.z) : undefined;
  // An open locker holds the character's own slots, not the block's (3.1).
  const locker = player.open && isLocker(zone, player.open) ? player.locker : undefined;
  // The pup's bag, open in place of a chest (5.9).
  const pupBag = !player.open && player.petOpen ? player.pet?.bag : undefined;
  const chestSlots = locker ?? pupBag ?? chest?.state.container?.slots;
  const usesChest = a.from.c === "container" || a.to.c === "container";
  if (usesChest && !pupBag && (!chest || !chestSlots)) return "not_allowed";
  // Nothing goes into a pot while it cooks (6.7).
  if (a.to.c === "container" && (chest?.state.cooking?.doneAtTick ?? null) !== null) return "busy";
  // Nothing goes in or out of a cauldron while it is stirred (v0.7, 6.4).
  if (usesChest && player.open && brewing(zone, player.open)) return "busy";
  // A shipping crate keeps each stack its owner's (6.9).
  if (usesChest && chest && sells(zone, chest)) {
    return crateMove(draft, player, zone, chest, a.from, a.to, a.count);
  }

  const slotsOf = (ref: SlotRef): Slots =>
    ref.c === "inv" ? player.inventory : (chestSlots ?? []);
  const same = a.from.c === a.to.c;
  let from = slotsOf(a.from);
  let to = slotsOf(a.to);
  if (!validSlot(from, a.from.slot)) return "not_allowed";
  if (a.to.slot !== -1 && !validSlot(to, a.to.slot)) return "not_allowed";
  if (!Number.isInteger(a.count) || a.count < 1) return "not_allowed";
  if (same && (a.to.slot === -1 || a.to.slot === a.from.slot)) return "not_allowed";

  const source = from[a.from.slot];
  if (!source || source.count < a.count) return "missing_items";

  // A container that only takes some kinds of things refuses the rest.
  const filter = componentOf(chest ? zone.entityDef(chest) : undefined, "container")?.filter;
  // A generator fills its own buffer and the lost and found fills itself:
  // players only take from them.
  const generator = chest?.state.generator !== undefined;
  const buffer =
    generator ||
    componentOf(chest ? zone.entityDef(chest) : undefined, "container")?.lostAndFound === true;
  const allowed = (stack: ItemStack, side: SlotRef): boolean =>
    side.c !== "container" ||
    (!buffer &&
      (!filter || filter.some((tag) => draft.lookups.item(stack.item)?.tags.includes(tag))));
  if (!allowed(source, a.to)) return "not_allowed";

  const maxStack = draft.lookups.item(source.item)?.maxStack ?? 1;
  let moved = 0;
  if (a.to.slot === -1) {
    const added = addStack(to, { ...source, count: a.count }, draft.lookups.item);
    moved = a.count - added.left;
    if (moved < 1) return "inventory_full";
    to = added.slots;
    from = takeFromSlot(from, a.from.slot, moved)?.slots ?? from;
  } else {
    const target = same ? from[a.to.slot] : to[a.to.slot];
    if (target && !canMerge(target, source)) {
      // Only a whole stack can trade places with a different one.
      if (a.count !== source.count || !allowed(target, a.from)) return "not_allowed";
      if (same) {
        from = to = withSlot(withSlot(from, a.from.slot, target), a.to.slot, source);
      } else {
        from = withSlot(from, a.from.slot, target);
        to = withSlot(to, a.to.slot, source);
      }
    } else {
      moved = Math.min(a.count, maxStack - (target?.count ?? 0));
      if (moved < 1) return "inventory_full";
      const taken = takeFromSlot(from, a.from.slot, moved);
      if (!taken) return "missing_items";
      const placed = { ...source, count: (target?.count ?? 0) + moved };
      if (same) {
        from = to = withSlot(taken.slots, a.to.slot, placed);
      } else {
        from = taken.slots;
        to = withSlot(to, a.to.slot, placed);
      }
    }
  }

  const inventory = a.from.c === "inv" ? from : a.to.c === "inv" ? to : null;
  const container = a.from.c === "container" ? from : a.to.c === "container" ? to : null;
  if (inventory) setInventory(draft, player, inventory);
  const pet = draft.player(player.profileId)?.pet ?? player.pet;
  if (container && pupBag && pet) {
    draft.setPlayer({
      ...(draft.player(player.profileId) ?? player),
      pet: { ...pet, bag: container },
    });
    draft.out.push({ type: "pet", profileId: player.profileId });
  } else if (container && locker) {
    draft.setPlayer({ ...(draft.player(player.profileId) ?? player), locker: container });
    draft.out.push({ type: "locker", profileId: player.profileId });
  } else if (container && chest) {
    zone.putEntity(
      { ...chest, state: { ...chest.state, container: { slots: container } } },
      "container",
    );
    if (generator && player.open && a.from.c === "container" && a.to.c === "inv") {
      tookFromGenerator(draft, zone, player.profileId, player.open, moved);
    }
    // An orb set in a Font starts pouring (v0.9, 5.2).
    wakeFont(draft, zone, chest);
  }
  return undefined;
}

/** The slots of what a character has open: a chest's, their locker's or the pup's bag. */
function openSlots(zone: ZoneDraft, player: Player): Slots | undefined {
  if (!player.open) return player.petOpen ? player.pet?.bag : undefined;
  if (isLocker(zone, player.open)) return player.locker;
  return zone.entity(player.open.x, player.open.y, player.open.z)?.state.container?.slots;
}

/**
 * Quick stack (issue 179): every stack in the bag, past the hotbar, of an
 * item the open container already holds goes into it, by the same rules as
 * moving it by hand. What does not fit stays in the bag. A shipping crate is
 * left alone, since putting things in it sells them.
 */
function stashMatching(draft: Draft, player: Player, zone: ZoneDraft): Outcome {
  const chest = player.open ? zone.entity(player.open.x, player.open.y, player.open.z) : undefined;
  if (!openSlots(zone, player)) return "not_allowed";
  if (chest && sells(zone, chest)) return "not_allowed";
  let moved = 0;
  let full = false;
  for (let slot = draft.balance.inventory.hotbarSlots; slot < player.inventory.length; slot++) {
    const me = draft.player(player.profileId) ?? player;
    const stack = me.inventory[slot];
    const held = openSlots(zone, me);
    if (!stack || !held?.some((one) => one?.item === stack.item)) continue;
    const reject = moveItem(draft, me, zone, {
      type: "moveItem",
      profileId: me.profileId,
      from: { c: "inv", slot },
      to: { c: "container", slot: -1 },
      count: stack.count,
    });
    if (reject === undefined) moved++;
    else if (reject === "inventory_full") full = true;
  }
  if (moved > 0) return undefined;
  return full ? "inventory_full" : "missing_items";
}

function dropItem(draft: Draft, player: Player, zone: ZoneDraft, a: ActionOf<"dropItem">): Outcome {
  if (!validSlot(player.inventory, a.slot) || !Number.isInteger(a.count)) return "not_allowed";
  const taken = takeFromSlot(player.inventory, a.slot, a.count);
  if (!taken) return "missing_items";
  setInventory(draft, player, taken.slots);
  // The one who dropped it steps away before it can come back to them.
  zone.spawnDrop(taken.taken, player.body.x, player.body.y, player.body.h, {
    profileId: player.profileId,
    untilTick: zone.after(draft.balance.drops.ownDropDelaySec),
  });
  return undefined;
}

function aimOf(dx: number, dy: number): Aim {
  const length = Math.hypot(dx, dy);
  return { dx: dx / length, dy: dy / length };
}

function slotsOf(player: Player, c: EquipSlot["c"]): readonly (ItemStack | null)[] {
  if (c === "weapon") return player.weapons;
  if (c === "accessory") return player.accessories;
  if (c === "armor") return player.armor;
  return player.inventory;
}

function withEquipSlot(
  player: Player,
  c: EquipSlot["c"],
  slot: number,
  stack: ItemStack | null,
): Player {
  const next = slotsOf(player, c).slice();
  next[slot] = stack;
  if (c === "weapon") return { ...player, weapons: next };
  if (c === "accessory") return { ...player, accessories: next };
  if (c === "armor") return { ...player, armor: next };
  return { ...player, inventory: next };
}

/**
 * Moves a weapon or an accessory between the bag and its own slots, swapping
 * with what is there (5.11). Weapons sit apart from the hotbar, so tools stay
 * in hand (D-071). Only open slots take anything: one weapon slot at first.
 */
function equip(draft: Draft, player: Player, from: EquipSlot, to: EquipSlot): Outcome {
  const open = (ref: EquipSlot) => {
    if (!Number.isInteger(ref.slot) || ref.slot < 0) return false;
    if (ref.c === "weapon") return ref.slot < weaponSlotsOpen(draft);
    if (ref.c === "accessory") return ref.slot < draft.balance.combat.accessorySlots;
    if (ref.c === "armor") return ref.slot < draft.balance.armor.slots;
    return ref.slot < player.inventory.length;
  };
  if (!open(from) || !open(to)) return "wrong_slot";
  if (from.c === to.c && from.slot === to.slot) return undefined;
  const moving = slotsOf(player, from.c)[from.slot] ?? null;
  const there = slotsOf(player, to.c)[to.slot] ?? null;
  if (!moving) return "not_allowed";
  // Armor goes only in the slot of its kind: hat, top, boots (5.8).
  const fits = (stack: ItemStack | null, ref: EquipSlot) => {
    if (!stack || ref.c === "inv") return true;
    const def = draft.lookups.item(stack.item);
    if (ref.c === "armor") return def?.armor?.slot === ARMOR_SLOTS[ref.slot];
    return ref.c === "weapon" ? def?.weapon !== undefined : def?.accessory !== undefined;
  };
  if (!fits(moving, to) || !fits(there, from)) return "wrong_slot";
  const next = withEquipSlot(
    withEquipSlot(player, from.c, from.slot, there),
    to.c,
    to.slot,
    moving,
  );
  draft.setPlayer(next);
  draft.out.push({ type: "inventory", profileId: player.profileId });
  return undefined;
}

/** Applies one player intent to the draft. Returns why it was refused, if it was. */
/** A crop planted by a character with the Plough's keystone starts one stage in (v0.9, 5.3). */
function aheadOneStage(
  draft: Draft,
  player: Player,
  def: ReturnType<Draft["lookups"]["tileEntityDef"]>,
  entity: TileEntity,
): TileEntity {
  const growable = entity.state.growable;
  const component = componentOf(def, "growable");
  const species = component ? draft.lookups.species(component.species) : undefined;
  if (!growable || species?.kind !== "crop" || species.stages <= 2 || growable.stage > 1) {
    return entity;
  }
  if (statOf(draft, player, ["plantStage"]).add < 1) return entity;
  return { ...entity, state: { ...entity.state, growable: { ...growable, stage: 2 } } };
}

export function applyPlayerAction(draft: Draft, action: PlayerAction): Outcome {
  const player = draft.player(action.profileId);
  const zone = player ? draft.zone(player.zoneId) : undefined;
  if (!player || !zone) return "not_allowed";
  // A downed player waits for a friend: inputs still arrive and do nothing (6.8).
  if (player.combat.down) return action.type === "move" ? undefined : "downed";

  switch (action.type) {
    case "move": {
      const moving = action.input.dx !== 0 || action.input.dy !== 0;
      // Where a slash and a thrust go: where the player points in manual mode,
      // else the way they last walked (D-151).
      const pointed = action.input.aim;
      const manualAim =
        player.combatMode === "manual" && pointed && Math.hypot(pointed.dx, pointed.dy) > 0.01
          ? aimOf(pointed.dx, pointed.dy)
          : undefined;
      const aim = manualAim ?? (moving ? aimOf(action.input.dx, action.input.dy) : player.aim);
      const attacking = player.combatMode === "manual" && action.input.attack === true;
      // A rider is carried by the contraption or the cart, not their feet (6.3, 5.4),
      // and a sky-boat's by the boat: the helmsman's stick steers it (v0.5, 5.5).
      const seated =
        zone.carts.some((cart) => cart.riders.includes(player.profileId)) ||
        steer(zone, player, action.input.dx) ||
        (player.aboard !== undefined && sitsAboard(zone, player));
      if (player.riding || seated) {
        draft.setPlayer({ ...player, aim, attacking });
        return undefined;
      }
      // The bridge charm lays a plank under a step over the void (v0.9, 5.2).
      bridgeStep(draft, player, action.input);
      const walker = draft.player(player.profileId) ?? player;
      // Moving gets a character out of bed.
      const mover = moving ? standUp(draft, getUp(draft, walker)) : walker;
      const speed = moveSpeedOf(draft, mover);
      // The Root band: a shorter cooldown after a roll (5.11).
      const cool = factorOf(draft, mover, "dodgeCooldown");
      // The Gust Cloak: tiles a body glides over a gap past the edge (D-195).
      // A Wayfarer's glide reaches a tile further (v0.7, 5.1).
      const cloak = statOf(draft, mover, ["glide"]).add;
      const glide = cloak > 0 ? cloak + statOf(draft, mover, ["glideReach"]).add : 0;
      // The glider held: tiles a glide reaches for each layer it drops (D-197).
      const glideDrop = statOf(draft, mover, ["glideDrop"]).add;
      // Cloud boots: a hop up a whole block without stairs (D-197).
      const stepUp = statOf(draft, mover, ["stepUp"]).add;
      // The frost hare familiar: ice does not slide its character (v0.9, 5.5).
      const iceGrip = statOf(draft, mover, ["iceGrip"]).add > 0;
      const config =
        speed === 1 && cool === 1 && glide === 0 && glideDrop === 0 && stepUp === 0 && !iceGrip
          ? draft.config
          : {
              ...draft.config,
              moveSpeed: draft.config.moveSpeed * speed,
              dodge: { ...draft.config.dodge, cooldownSec: draft.config.dodge.cooldownSec * cool },
              glideTiles: draft.config.glideTiles + glide,
              glideDrop: draft.config.glideDrop + glideDrop,
              maxStepUpHalf: draft.config.maxStepUpHalf + stepUp,
              ...(iceGrip ? { iceGrip } : {}),
            };
      // A fall ends beside the character's own bed, while it stands (6.10); in a
      // dungeon, at the door they came into the room by (call 47).
      const back = mover.body.fallMs > 0 ? fallBack(zone, mover.profileId) : undefined;
      const view = back
        ? { ...zone.view, spawn: back }
        : mover.body.fallMs > 0 && mover.bed
          ? { ...zone.view, spawn: respawnOf(zone, mover) }
          : zone.view;
      const stepped = stepMovement(mover.body, action.input, view, config);
      // The puffbun familiar's bounce (v0.9, 5.5): the day's first fall goes back up.
      const body =
        stepped.fallMs > 0 && mover.body.fallMs <= 0 && bounces(draft, mover)
          ? mover.body
          : stepped;
      draft.setPlayer({ ...mover, aim, attacking, body });
      // Living armor learns quick feet from tiles walked (v0.9, 5.2).
      const walked = Math.hypot(body.x - mover.body.x, body.y - mover.body.y);
      if (walked > 0 && walked < 2) livingEarn(draft, mover.profileId, "quick", walked);
      // A glide that lands lifts the player on the wind a moment (the Squall Matron, D-195).
      if (mover.body.glide && !body.glide) landGlide(draft, mover.profileId);
      // Each roll counts for the Almanac (the Adventure chapter).
      if (!dodging(mover.body) && dodging(body)) draft.tally("dodged");
      return undefined;
    }
    case "equip":
      return equip(draft, player, action.from, action.to);
    case "companionInvite":
      return inviteCompanion(draft, player, action.villager, linkNear(draft, zone, player));
    case "setAssist":
      setAssist(draft, action.on);
      return undefined;
    case "blueprintKeep":
      return keepBlueprint(draft, player, action);
    case "blueprintForget":
      return forgetBlueprint(draft, player, action.code);
    case "ghostPlace":
      return placeGhost(draft, player, action);
    case "ghostRemove":
      return removeGhost(draft, action.id);
    case "schedule":
      return setSchedule(draft, player, zone, action.cart, action.stops);
    case "stationName":
      if (!reaches(draft, player, action)) return "too_far";
      return nameStation(draft, zone, action, action.name, draft.balance.rails.nameLength);
    case "cart": {
      const zone = draft.zone(player.zoneId);
      return zone ? cartAction(draft, player, zone, action.op) : "wrong_target";
    }
    case "boat":
      return boatAction(draft, player, zone, action.op);
    case "heading":
      return setHeading(draft, player, zone, action, action.region);
    case "helmLook":
      return helmLook(draft, player, zone, action);
    case "eddy":
      return eddyAction(draft, player, zone, action.op);
    case "setFilter":
      setFilter(draft, action.on);
      return undefined;
    case "signWrite":
      if (!isCell(action)) return "wrong_target";
      return writeSign(draft, player, zone, action, action.lines);
    case "signClear":
      if (!isCell(action)) return "wrong_target";
      return clearSign(draft, zone, action);
    case "draughts":
      if (!isCell(action)) return "wrong_target";
      return draughts(draft, player, zone, action);
    case "wardrobe":
      if (!isCell(action)) return "wrong_target";
      return changeWardrobe(draft, player, zone, action, action.look);
    case "projectPlace":
      return placeProject(draft, player, zone, action);
    case "licenseBuy":
      return buyLicense(draft, player, action.license);
    case "kitPlace":
      return placeKit(draft, player, zone, action);
    case "service":
      return useService(draft, player, action);
    case "ritual": {
      const at = { x: action.x, y: action.y, z: action.z };
      // With no ritual named, the altar only says what its rituals lack (D-254).
      if (action.ritual === undefined) return askRituals(draft, player, zone, at);
      return beginRitual(draft, player, zone, at, action.ritual);
    }
    case "jobAssign":
      return assignJob(draft, zone, action);
    case "sleepVote":
      return stayUp(draft, player) ? undefined : "not_allowed";
    case "selectSlot":
      if (!Number.isInteger(action.slot) || action.slot < 0) return "not_allowed";
      if (action.slot >= draft.balance.inventory.hotbarSlots) return "not_allowed";
      // Changing what is held stops the breaking it was doing (6.4), and puts
      // drawn weapons away (D-151).
      draft.setPlayer({ ...player, selected: action.slot, breaking: null, drawn: false });
      return undefined;
    case "breakStart":
      return breakStart(draft, player, zone, action);
    case "breakCancel":
      if (player.breaking) draft.setPlayer({ ...player, breaking: null });
      return undefined;
    case "place":
      return place(draft, player, zone, action);
    case "buildLine":
      return buildLine(draft, player, zone, action);
    case "undoPlace":
      return undoPlace(draft, player);
    case "interact":
      return interact(draft, player, zone, action);
    case "machineMove":
      if (!isCell(action)) return "wrong_target";
      if (!reaches(draft, player, action)) return "too_far";
      return machineMove(draft, player, zone, action, action);
    case "containerClose":
      closeContainer(draft, player);
      return undefined;
    case "petAdopt":
      return adoptPet(draft, player, action.slot, action.pet);
    case "thorn":
      return thorn(draft, player, zone, action);
    case "turretSet":
      return turretSet(
        draft,
        player,
        zone,
        { x: action.x, y: action.y, z: action.z },
        action.every,
      );
    case "spell": {
      const { type, profileId, x, y, z, ...op } = action;
      void type;
      void profileId;
      return spellAction(draft, player, zone, { x, y, z }, op);
    }
    case "charm":
      return charmAction(draft, player, action);
    case "trace":
      if (action.creature !== undefined) {
        return traceStar(draft, player, zone, action.creature, action.constellation, action.pairs);
      }
      return trace(
        draft,
        player,
        zone,
        action.constellation,
        action.pairs,
        action.x !== undefined && action.y !== undefined && action.z !== undefined
          ? { x: action.x, y: action.y, z: action.z }
          : undefined,
      );
    case "attune":
      return attuneStars(
        draft,
        player,
        zone,
        { x: action.x, y: action.y, z: action.z },
        action.constellation,
      );
    case "perk":
      return takePerk(draft, player, action.perk);
    case "rite":
      return riteAction(
        draft,
        player,
        zone,
        { x: action.x, y: action.y, z: action.z },
        action.start,
      );
    case "golemBuild":
      return golemBuild(
        draft,
        player,
        zone,
        { x: action.x, y: action.y, z: action.z },
        action.body,
        action.core,
      );
    case "golemSet":
      return golemSet(draft, player, action.golem, action.flags, action.take, action.put, {
        recipe: action.recipe,
        card: action.card,
      });
    case "programWrite":
      return programWrite(
        draft,
        player,
        zone,
        { x: action.x, y: action.y, z: action.z },
        action.slot,
        action.steps,
      );
    case "golemRecall":
      return golemRecall(draft, player, action.golem);
    case "familiar": {
      const zone = draft.zone(player.zoneId);
      if (!zone) return "wrong_target";
      const cell = { x: action.x, y: action.y, z: action.z };
      return action.op === "set"
        ? setFamiliar(draft, player, zone, cell, action.familiar ?? null)
        : doTrick(draft, player, zone, cell);
    }
    case "signature":
      return setSignature(draft, player, action.recipe, action.name);
    case "jobGive":
      return giveJobTool(draft, player, action.villager, action.slot);
    case "banner":
      return setBanner(draft, player, zone, action, action.kind);
    case "workshopSign":
      return setWorkshopSign(draft, player, zone, action, action.kind);
    case "calling":
      if (!isCell(action)) return "wrong_target";
      return chooseCalling(draft, player, zone, action);
    case "enchant":
      if (!isCell(action)) return "wrong_target";
      return enchant(draft, player, zone, action, action.offer, action.page);
    case "socket":
      return setGem(draft, player, action.slot, action.at);
    case "capstone":
      return useCapstone(draft, player, action);
    case "research":
      if (!isCell(action)) return "wrong_target";
      return research(draft, player, zone, action);
    case "swap":
      return swapBlock(draft, player, zone, action);
    case "petName":
      return namePet(draft, player, action.name);
    case "petOpen":
      return openPetBag(draft, player);
    case "craft":
      return craft(draft, player, zone, action);
    case "repair":
      return repair(draft, player, zone, action);
    case "toolBuild":
      return toolBuild(draft, player, zone, action);
    case "toolModify":
      return toolModify(draft, player, zone, action);
    case "moveItem": {
      // A working queen is calmed out by Clover, not lifted by hand (v0.8, 5.14).
      if (queenHeld(zone, player.open, action.from)) return "busy";
      const moved = moveItem(draft, player, zone, action);
      // A princess and a drone set in an apiary become a queen (v0.8, 5.3).
      if (!moved && player.open) wakeApiary(draft, zone, player.open);
      // An item laid on an open lectern, or taken off, changes its offers (6.7).
      const now = draft.player(player.profileId);
      if (!moved && now?.open) tellLectern(draft, now, zone, now.open);
      return moved;
    }
    case "stash":
      return stashMatching(draft, player, zone);
    case "dropItem":
      return dropItem(draft, player, zone, action);
    case "useItem":
      return useItem(draft, player, action.slot);
    case "claimQuest":
      return claimQuest(draft, player, action.questId);
    case "claimAll":
      return claimAllQuests(draft, player);
    case "pinQuests":
      return pinQuests(draft, player, action.questIds);
    case "pin":
      return pin(draft, player, action.op);
    case "wire":
      return stringWire(draft, player, zone, action.from, action.to);
    case "bind":
      // The linking wand aims a collector or a lens (v0.9, 5.3); the Tending Wand a spreader.
      return isBeamPiece(zone, action.from)
        ? bindBeam(draft, player, zone, action.from, action.to)
        : bindSpreader(draft, player, zone, action.from, action.to);
    case "crystal": {
      const at = { x: action.x, y: action.y, z: action.z };
      if (action.op === "attune") {
        return attuneCrystal(draft, player, zone, at, action.slot, action.constellation ?? "");
      }
      return action.op === "cut"
        ? cutCrystal(draft, player, zone, at, action.slot)
        : mergeCrystal(draft, player, zone, at, action.slot, action.other ?? action.slot);
    }
    case "sides":
      if (!reaches(draft, player, action)) return "too_far";
      return setSides(zone, action, action.sides);
    case "card": {
      const { x, y, z } = action;
      if (x === undefined || y === undefined || z === undefined) {
        return containerCard(draft, player, zone, action.put, action.slot, undefined);
      }
      const cell = { x, y, z };
      if (!reaches(draft, player, cell)) return "too_far";
      return containerCard(draft, player, zone, action.put, action.slot, cell);
    }
    case "signalSet":
      if (!reaches(draft, player, action)) return "too_far";
      return setSignal(draft, zone, action, action.set);
    case "probe": {
      if (!reaches(draft, player, action)) return "too_far";
      const held = player.inventory[player.selected];
      if (!held || draft.lookups.item(held.item)?.use?.kind !== "probe") return "wrong_target";
      return probe(draft, player, zone, action);
    }
    case "crafterSet":
      if (!reaches(draft, player, action)) return "too_far";
      return setCrafterRecipe(draft, player, zone, action, action.recipeId);
    case "ductPriority":
      if (!reaches(draft, player, action)) return "too_far";
      return setDuctPriority(zone, action, action.priority, draft.balance.logistics.priority);
    case "filter":
      if (!reaches(draft, player, action)) return "too_far";
      return setChestFilter(draft, zone, action, action.items, action.allow);
    case "plotLook":
      return plotLook(draft, player, action.px, action.py);
    case "plotRaise":
      return plotRaise(draft, player, action.slot, action);
    case "pinQuest":
      return pinQuest(draft, player, action.questId, action.pinned);
    case "cook":
      if (!isCell(action)) return "wrong_target";
      return cook(draft, player, zone, action);
    case "kitchenCook":
      if (!isCell(action)) return "wrong_target";
      return kitchenCook(draft, player, zone, action, action.recipeId);
    case "sellTo":
      return sellTo(draft, player, action.villager, action.slot, action.count);
    case "claimChain":
      return claimChain(draft, player, action.villager);
    case "playScene":
      return playScene(draft, player, action.villager, action.scene);
    case "cast":
      if (!isCell(action)) return "wrong_target";
      return cast(draft, player, zone, { x: action.x, y: action.y, z: action.z });
    case "fishInput":
      return fishInput(draft, player, action.kind, action.slackTicks);
    case "reelCancel":
      return reelCancel(draft, player);
    case "minigameInput":
      return minigameInput(draft, player, action.session, action.kind, action.slackTicks);
    case "minigameSkip":
      return minigameSkip(draft, player, action.session);
    case "setEasy":
      draft.setPlayer({ ...player, easy: action.easy });
      return undefined;
    case "setCombatMode":
      // Auto has nothing drawn or held: its weapons fire by themselves.
      draft.setPlayer({ ...player, combatMode: action.mode, drawn: false, attacking: false });
      return undefined;
    case "draw":
      if (player.combatMode !== "manual") return "not_allowed";
      draft.setPlayer({ ...player, drawn: action.on, attacking: action.on && player.attacking });
      return undefined;
    case "setBindings":
      draft.setPlayer({ ...player, bindings: { ...action.bindings } });
      return undefined;
    case "devGive": {
      const added = addStacks(player.inventory, action.items, draft.lookups.item);
      if (added.left.length > 0) return "inventory_full";
      draft.setPlayer({ ...player, inventory: added.slots });
      draft.out.push({ type: "inventory", profileId: player.profileId });
      return undefined;
    }
    case "devPels":
      if (!Number.isInteger(action.pels) || action.pels < 1) return "not_allowed";
      credit(draft, player, action.pels, "dev");
      return undefined;
    case "devCallings":
      return devCallings(draft, player, action.callings, action.rank);
    case "devResearch":
      return devResearch(draft, player, action.entries);
  }
}

import type { RecipeDef } from "@azalea/content";
import { createTileEntity, type ItemStack } from "../world/tileEntities";
import { componentOf, ticks, type Draft, type ZoneDraft } from "./draft";
import { startGrowth } from "./growing";
import { addStack, takeFromSlot } from "./inventory";
import { addXp, statOf } from "./skills";
import type { Cell, GameReject, Player } from "./state";
import { toolOf, toolStats } from "./tools";

/**
 * Aspectry's Alembic, jars and infusion (docs/28-milestone-v0.7-spec.md, 5.6
 * and 6.6, D-237, D-256). The Alembic distills an item into one phial an
 * aspect point; a jar keeps up to 256 phials of one aspect; an infusion is a
 * ritual that also takes phials from the jars near the altar and wobbles,
 * harmlessly, by its instability.
 */

type Outcome = GameReject | undefined;

const ARCANA = "skill.arcana";
const DAISY_SEEDS = "item.daisy_seeds";
const GRASS = "block.grass";

/** The phial item of an aspect: the item tagged `phial` that carries only it. */
export function phialOf(draft: Draft, aspect: string): string | undefined {
  return draft.lookups.items.find(
    (item) => item.tags.includes("phial") && item.aspects?.[0]?.aspect === aspect,
  )?.id;
}

/** The aspect a phial carries, or undefined for anything else. */
export function aspectOfPhial(draft: Draft, item: string): string | undefined {
  const def = draft.lookups.item(item);
  return def?.tags.includes("phial") ? def.aspects?.[0]?.aspect : undefined;
}

/** True when the Alembic can distill an item: it carries aspects and is not a phial. */
export function distillable(draft: Draft, item: string): boolean {
  return aspectOfPhial(draft, item) === undefined && draft.lookups.aspectsOf(item).length > 0;
}

/** What one item distills to: a phial an aspect point. */
export function distilled(draft: Draft, item: string): ItemStack[] {
  const made: ItemStack[] = [];
  for (const one of draft.lookups.aspectsOf(item)) {
    const phial = phialOf(draft, one.aspect);
    if (phial) made.push({ item: phial, count: one.amount });
  }
  return made;
}

// Jars

/** True when a jar stands in a cell. */
export function isJar(zone: ZoneDraft, cell: Cell): boolean {
  return jarAt(zone, cell) !== undefined;
}

function jarAt(zone: ZoneDraft, cell: Cell) {
  const entity = zone.entity(cell.x, cell.y, cell.z);
  const jar = componentOf(entity ? zone.entityDef(entity) : undefined, "jar");
  return entity && jar ? { entity, capacity: jar.capacity } : undefined;
}

/**
 * `store` at a jar (5.6): the phials in hand go in, as many as there is room
 * for, if the jar is empty or holds their aspect.
 */
export function jarStore(draft: Draft, player: Player, zone: ZoneDraft, cell: Cell): Outcome {
  const jar = jarAt(zone, cell);
  if (!jar) return "wrong_target";
  const held = player.inventory[player.selected];
  const aspect = held ? aspectOfPhial(draft, held.item) : undefined;
  if (!held) return "missing_items";
  const now = jar.entity.state.jar;
  if (!aspect || (now && now.count > 0 && now.aspect !== aspect)) return "drawer_other";
  const room = jar.capacity - (now?.count ?? 0);
  if (room <= 0) return "drawer_full";
  const count = Math.min(room, held.count);
  const taken = takeFromSlot(player.inventory, player.selected, count);
  if (!taken) return "missing_items";
  draft.setPlayer({ ...player, inventory: taken.slots });
  draft.out.push({ type: "inventory", profileId: player.profileId });
  zone.putEntity({
    ...jar.entity,
    state: { ...jar.entity.state, jar: { aspect, count: (now?.count ?? 0) + count } },
  });
  draft.count("jarred", aspect, count);
  return undefined;
}

/** `take` at a jar: a stack of its phials (up to 64) back to the bag. */
export function jarTake(draft: Draft, player: Player, zone: ZoneDraft, cell: Cell): Outcome {
  const jar = jarAt(zone, cell);
  const now = jar?.entity.state.jar;
  if (!jar) return "wrong_target";
  if (!now || now.count <= 0) return "missing_items";
  const phial = phialOf(draft, now.aspect);
  if (!phial) return "wrong_target";
  const most = draft.lookups.item(phial)?.maxStack ?? 64;
  const want = Math.min(most, now.count);
  const added = addStack(player.inventory, { item: phial, count: want }, draft.lookups.item);
  const moved = want - added.left;
  if (moved <= 0) return "inventory_full";
  draft.setPlayer({ ...player, inventory: added.slots });
  draft.out.push({ type: "inventory", profileId: player.profileId });
  setJar(zone, cell, now.aspect, now.count - moved);
  return undefined;
}

function setJar(zone: ZoneDraft, cell: Cell, aspect: string, count: number): void {
  const entity = zone.entity(cell.x, cell.y, cell.z);
  if (!entity) return;
  const { jar, ...rest } = entity.state;
  void jar;
  zone.putEntity({ ...entity, state: count > 0 ? { ...rest, jar: { aspect, count } } : rest });
}

/** The jars near an altar, nearest first: every jar within `ritual.jarTiles` on its layer. */
function jarsOf(draft: Draft, zone: ZoneDraft, altar: Cell): Cell[] {
  const reach = draft.balance.ritual.jarTiles;
  const found: { cell: Cell; away: number }[] = [];
  for (const entity of zone.tileEntities.values()) {
    if (entity.z !== altar.z || !entity.state.jar) continue;
    const away = Math.hypot(entity.x - altar.x, entity.y - altar.y);
    if (away <= reach) found.push({ cell: { x: entity.x, y: entity.y, z: entity.z }, away });
  }
  return found
    .sort((a, b) => a.away - b.away || a.cell.y - b.cell.y || a.cell.x - b.cell.x)
    .map((one) => one.cell);
}

/** Phials of an aspect held in the jars near an altar. */
function phialsNear(draft: Draft, zone: ZoneDraft, altar: Cell, aspect: string): number {
  let sum = 0;
  for (const cell of jarsOf(draft, zone, altar)) {
    const jar = zone.entity(cell.x, cell.y, cell.z)?.state.jar;
    if (jar?.aspect === aspect) sum += jar.count;
  }
  return sum;
}

/**
 * The phials an infusion is short of in the jars near its altar (5.6), as
 * the phial items, so a lack reads like any other item.
 */
export function phialsLacking(
  draft: Draft,
  zone: ZoneDraft,
  altar: Cell,
  recipe: RecipeDef,
): string[] {
  return (recipe.ritual?.phials ?? [])
    .filter((one) => phialsNear(draft, zone, altar, one.aspect) < one.amount)
    .map((one) => phialOf(draft, one.aspect) ?? one.aspect);
}

/** Takes an infusion's phials from the jars near its altar, nearest first. */
export function takePhials(draft: Draft, zone: ZoneDraft, altar: Cell, recipe: RecipeDef): void {
  for (const want of recipe.ritual?.phials ?? []) {
    let owed = want.amount;
    for (const cell of jarsOf(draft, zone, altar)) {
      const jar = zone.entity(cell.x, cell.y, cell.z)?.state.jar;
      if (owed <= 0 || jar?.aspect !== want.aspect) continue;
      const part = Math.min(owed, jar.count);
      setJar(zone, cell, want.aspect, jar.count - part);
      owed -= part;
    }
  }
}

// Instability

/** Candles within `ritual.candleTiles` of an altar, on its layer. */
function candlesNear(draft: Draft, zone: ZoneDraft, altar: Cell): number {
  const reach = draft.balance.ritual.candleTiles;
  let count = 0;
  for (const entity of zone.tileEntities.values()) {
    if (entity.z !== altar.z) continue;
    if (!componentOf(zone.entityDef(entity), "candle")) continue;
    if (Math.hypot(entity.x - altar.x, entity.y - altar.y) <= reach) count += 1;
  }
  return count;
}

/** Pairs of pedestals opposite each other across the altar, both holding something. */
export function mirroredPairs(zone: ZoneDraft, altar: Cell, pedestals: readonly Cell[]): number {
  const holds = (cell: Cell) =>
    (zone.entity(cell.x, cell.y, cell.z)?.state.container?.slots[0] ?? null) !== null;
  let pairs = 0;
  for (const one of pedestals) {
    const dx = one.x - altar.x;
    const dy = one.y - altar.y;
    // Count each pair once, from the pedestal that comes first.
    if (dy < 0 || (dy === 0 && dx < 0)) continue;
    const other = pedestals.find((p) => p.x === altar.x - dx && p.y === altar.y - dy);
    if (other && holds(one) && holds(other)) pairs += 1;
  }
  return pairs;
}

/**
 * An infusion's instability (5.6): the recipe's, less a point for each
 * mirrored pair and each candle (up to `candlesMost`), times the character's
 * `instability` stat (Arcana takes 1 percent a level, a Steady draught
 * 5 percent), at least 0.
 */
export function instabilityOf(
  draft: Draft,
  zone: ZoneDraft,
  altar: Cell,
  pedestals: readonly Cell[],
  recipe: RecipeDef,
  player: Player | undefined,
): number {
  const base = recipe.ritual?.instability ?? 0;
  if (base <= 0) return 0;
  const rules = draft.balance.ritual;
  const candles = Math.min(rules.candlesMost, candlesNear(draft, zone, altar));
  const raw = base - mirroredPairs(zone, altar, pedestals) - candles;
  const stat = player ? statOf(draft, player, ["instability"]) : { add: 0, mul: 1 };
  return Math.max(0, raw * Math.max(0, 1 + stat.add) * stat.mul);
}

/** True when the character's next infusion is steadied by the Arcanist's capstone. */
export function takeSteady(draft: Draft, player: Player): boolean {
  const callings = player.callings;
  if (!callings?.steady) return false;
  const { steady, ...rest } = callings;
  void steady;
  draft.setPlayer({ ...player, callings: rest });
  draft.out.push({ type: "callings", profileId: player.profileId });
  return true;
}

// Wobbles

export type Wobble = "sparks" | "swap" | "hat" | "flower" | "longer";
const WOBBLES: readonly Wobble[] = ["sparks", "swap", "hat", "flower", "longer"];

/**
 * A second of an infusion may wobble (call 17): with chance `instability x
 * wobblePerPoint`, one of the list, drawn with the world's dice. Sparks and a
 * borrowed hat are drawn on the client only. Nothing is taken or broken.
 * Returns the extra ticks the infusion now takes.
 */
export function wobble(
  draft: Draft,
  zone: ZoneDraft,
  altar: Cell,
  pedestals: readonly Cell[],
  instability: number,
): number {
  if (instability <= 0) return 0;
  const rules = draft.balance.ritual;
  if (!draft.rng.chance(Math.min(1, instability * rules.wobblePerPoint))) return 0;
  const kind = WOBBLES[draft.rng.int(0, WOBBLES.length - 1)] ?? "sparks";
  let extra = 0;
  if (kind === "swap") swapPedestals(draft, zone, pedestals);
  if (kind === "flower") flowerNear(draft, zone, altar);
  if (kind === "longer") extra = ticks(rules.wobbleSec);
  draft.out.push({ type: "wobble", zone: zone.id, ...altar, kind });
  draft.count("wobbles", kind);
  return extra;
}

/** Two pedestals of the circle trade what they hold. */
function swapPedestals(draft: Draft, zone: ZoneDraft, pedestals: readonly Cell[]): void {
  if (pedestals.length < 2) return;
  const a = draft.rng.int(0, pedestals.length - 1);
  const b = (a + 1 + draft.rng.int(0, pedestals.length - 2)) % pedestals.length;
  const ca = pedestals[a];
  const cb = pedestals[b];
  const ea = ca ? zone.entity(ca.x, ca.y, ca.z) : undefined;
  const eb = cb ? zone.entity(cb.x, cb.y, cb.z) : undefined;
  if (!ea || !eb) return;
  const sa = ea.state.container?.slots ?? [null];
  const sb = eb.state.container?.slots ?? [null];
  zone.putEntity({ ...ea, state: { ...ea.state, container: { slots: sb } } });
  zone.putEntity({ ...eb, state: { ...eb.state, container: { slots: sa } } });
}

/** A daisy springs up on bare grass near the altar, as one planted there would. */
function flowerNear(draft: Draft, zone: ZoneDraft, altar: Cell): void {
  const reach = draft.balance.ritual.flowerTiles;
  const places = draft.lookups.item(DAISY_SEEDS)?.places;
  const def = places ? draft.lookups.tileEntityDef(places) : undefined;
  if (!def) return;
  const bare: Cell[] = [];
  for (let dy = -reach; dy <= reach; dy++) {
    for (let dx = -reach; dx <= reach; dx++) {
      const x = altar.x + dx;
      const y = altar.y + dy;
      for (const z of [altar.z - 1, altar.z - 2]) {
        if (zone.blockDef(x, y, z)?.id !== GRASS) continue;
        if (!zone.isEmpty(x, y, z + 1) || zone.entity(x, y, z + 1)) continue;
        bare.push({ x, y, z: z + 1 });
      }
    }
  }
  if (bare.length === 0) return;
  const at = bare[draft.rng.int(0, bare.length - 1)];
  if (!at) return;
  const entity = createTileEntity(def, at.x, at.y, at.z);
  zone.putEntity(entity);
  startGrowth(draft, zone, entity);
}

// The Rite of Mending

/** Every tool in a character's bag is whole again (5.5, the Rite of Mending). */
export function mendTools(draft: Draft, profileId: string): void {
  const player = draft.player(profileId);
  if (!player) return;
  const rules = draft.balance.tools;
  let changed = false;
  const inventory = player.inventory.map((stack) => {
    const tool = toolOf(draft.lookups, rules, stack);
    if (!stack || !tool) return stack;
    const max = toolStats(draft.lookups, rules, tool).maxDurability;
    if (tool.durability >= max) return stack;
    changed = true;
    return { ...stack, inst: { tool: { ...tool, durability: max } } };
  });
  if (!changed) return;
  draft.setPlayer({ ...player, inventory });
  draft.out.push({ type: "inventory", profileId });
}

/** Arcana XP for an infusion finished: the plain amount and more for a wild one. */
export function infusionXp(draft: Draft, profileId: string, instability: number): void {
  const rules = draft.balance.ritual;
  const amount = Math.round(rules.perInstabilityXp * instability);
  if (amount > 0) addXp(draft, profileId, { skill: ARCANA, amount }, 1, "aspectry");
}

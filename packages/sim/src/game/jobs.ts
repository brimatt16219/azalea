import { workshopSiteFits, workshopStep } from "./workshops";
import { HOME_ZONE, type JobKind, type VillagerDef } from "@azalea/content";
import { createTileEntity, type ItemStack, type TileEntity } from "../world/tileEntities";
import { inBounds } from "../world/zone";
import { Draft, componentOf, ticks, type GameContext, type ZoneDraft } from "./draft";

import { sells } from "./economy";
import { drawFishWith, fishPlaceAt } from "./fishing";
import { growCrop, harvestCropInto, startGrowth } from "./growing";
import { addStack, addStacks, takeFromSlot } from "./inventory";
import { machineAt, machineTakes, startMachine } from "./machines";
import { festivalNow } from "./festivals";
import { barnChores } from "./ranch";
import { speciesOfItem } from "./services";
import type { CafeRole, Cell, GameReject, GameState, Job, Player, Villager } from "./state";
import { cookStep, serverStep } from "./cafe";
import { districtBonus, districtLevelAt } from "./districts";
import { roomComfort } from "./home";
import { keepSafe } from "./tick";
import type { DistrictKind } from "@azalea/content";

/**
 * Villager jobs (docs/25-milestone-v0.4-spec.md, 6.7): the job board gives a
 * villager a site and a chest, and in their work block they tend it, a step
 * at a time on the event queue. Banked time runs a job only to the end of
 * the work block it is in. A job never uses what a player is holding.
 */

type Outcome = GameReject | undefined;

/** The kinds that work in v0.4 so far. The cafe arrives with its staff. */
const OPEN_KINDS: ReadonlySet<JobKind> = new Set([
  "field",
  "machine",
  "fish",
  "animals",
  "workshop",
  "cafe",
]);

const jobKey = (villager: string) => `job:${villager}`;

type Slots = readonly (ItemStack | null)[];

/** The chest a job works from: a container that is not a crate or the lost and found. */
function chestAt(zone: ZoneDraft, cell: Cell): TileEntity | undefined {
  const entity = zone.entity(cell.x, cell.y, cell.z);
  const container = componentOf(entity ? zone.entityDef(entity) : undefined, "container");
  if (!entity || !container || container.lostAndFound || sells(zone, entity)) return undefined;
  return entity.state.container ? entity : undefined;
}

function putSlots(zone: ZoneDraft, chest: TileEntity, slots: Slots): void {
  zone.putEntity({ ...chest, state: { ...chest.state, container: { slots } } });
}

/** True when a cell is the kind of site a job works on. */
function siteFits(draft: Draft, zone: ZoneDraft, kind: JobKind, site: Cell): boolean {
  switch (kind) {
    case "field":
      return zone.blockDef(site.x, site.y, site.z)?.tags.includes("farmland") === true;
    case "machine":
      return machineAt(zone, site) !== undefined;
    case "fish":
      return fishPlaceAt(zone, site) !== undefined;
    case "animals": {
      // A barn's feeder (5.9).
      const entity = zone.entity(site.x, site.y, site.z);
      return entity !== undefined && zone.entityDef(entity)?.tags.includes("feeder") === true;
    }
    case "workshop":
      // A workshop sign with its kind set (v0.8, 5.7).
      return workshopSiteFits(draft, zone, site);
    case "cafe": {
      // A cafe's bell (v0.8, call 38).
      const entity = zone.entity(site.x, site.y, site.z);
      return entity !== undefined && zone.entityDef(entity)?.tags.includes("cafe_bell") === true;
    }
    default:
      return false;
  }
}

/**
 * `jobAssign` (6.7): gives a housed villager a job with its site and chest,
 * or takes their job away with `kind` null. A notice board must stand on the
 * island, where the job board hangs.
 */
export function assignJob(
  draft: Draft,
  zone: ZoneDraft,
  a: {
    readonly villager: string;
    readonly kind: JobKind | null;
    readonly site?: Cell | undefined;
    readonly chest?: Cell | undefined;
    readonly role?: CafeRole | undefined;
  },
): Outcome {
  const villager = draft.villagers[a.villager];
  if (!villager?.home) return "wrong_target";
  if (zone.id !== HOME_ZONE) return "not_allowed";
  const home = draft.zone(HOME_ZONE);
  if (!home) return "not_allowed";
  if (a.kind === null) {
    home.cancel(jobKey(a.villager));
    setJob(draft, a.villager, giveBackTool(draft, home, villager, null), null);
    return undefined;
  }
  if (!OPEN_KINDS.has(a.kind)) return "locked";
  // A workshop asks for a villager at job level 3 or more (v0.8, call 36).
  if (
    a.kind === "workshop" &&
    stepLevel(draft, villager.work?.steps ?? 0) < draft.balance.workshops.level
  ) {
    return "locked";
  }
  const { site, chest } = a;
  if (!site || !chest) return "not_allowed";
  if (!inBounds(home.bounds, site.x, site.y, site.z)) return "out_of_bounds";
  if (!siteFits(draft, home, a.kind, site)) return "wrong_target";
  if (!chestAt(home, chest)) return "wrong_target";
  const rules = draft.balance.jobs;
  if (Math.hypot(chest.x - site.x, chest.y - site.y) > rules.chestTiles) return "too_far";
  // One villager to a site, and at a cafe's bell one to each role (v0.8, call 38).
  const role = a.kind === "cafe" ? (a.role ?? "server") : undefined;
  for (const [id, other] of Object.entries(draft.villagers)) {
    const job = other.job;
    if (id === a.villager || !job) continue;
    if (role && job.kind === "cafe" && (job.role ?? "server") !== role) continue;
    if (job.site.x === site.x && job.site.y === site.y && job.site.z === site.z) {
      return "already_claimed";
    }
  }
  setJob(draft, a.villager, giveBackTool(draft, home, villager, a.kind), {
    kind: a.kind,
    site: { ...site },
    chest: { ...chest },
    waiting: null,
    ...(a.kind === "cafe" ? { role: a.role ?? "server" } : {}),
  });
  // A cafe with staff, for the Almanac (v0.8, 5.17).
  if (a.kind === "cafe") draft.count("cafe_staff", a.role ?? "server");
  home.schedule({
    atTick: draft.tick + stepTicks(draft, villager, a.kind),
    key: jobKey(a.villager),
    kind: "job",
    villager: a.villager,
  });
  return undefined;
}

function setJob(draft: Draft, id: string, villager: Villager, job: Job | null): void {
  draft.villagers = { ...draft.villagers, [id]: { ...villager, job } };
  draft.out.push({ type: "villagerJob", villager: id });
}

/**
 * Ticks between a villager's steps: the step time over their work rate (6.2),
 * each job level past the first a tenth faster (v0.8, call 35), and machine
 * and workshop work faster in a workshop district (5.8).
 */
function stepTicks(draft: Draft, villager: Villager, kind: JobKind, id?: string): number {
  const rules = draft.balance.jobs;
  const [low, high] = draft.balance.happiness.workRate;
  const rate = low + ((high - low) * Math.max(0, Math.min(100, villager.happiness))) / 100;
  const level = id ? jobLevel(draft, id) : 1;
  const home = draft.zone(HOME_ZONE);
  const site = villager.job?.site;
  const district =
    home && site && (kind === "machine" || kind === "workshop")
      ? 1 + districtBonus(draft, home, "workshop", site)
      : 1;
  const speed = rate * (1 + rules.levelSpeed * (level - 1)) * district;
  return Math.max(1, ticks((kind === "fish" ? rules.fishSec : rules.stepSec) / speed));
}

// Job levels (v0.8, call 35)

/** The level a villager's steps alone reach: 1, then 2 to 5 at the steps in balance. */
function stepLevel(draft: Draft, steps: number): number {
  return 1 + draft.balance.jobs.levels.filter((at) => steps >= at).length;
}

/**
 * A villager's job level, 1 to 5: from their steps, held at 3 until the
 * tool level 4 asks for is given, and at 4 until their home is comfortable
 * enough and stands in a district of the job's kind.
 */
export function jobLevel(draft: Draft, id: string): number {
  const villager = draft.villagers[id];
  const job = villager?.job;
  if (!villager || !job) return 1;
  const rules = draft.balance.jobs;
  let level = stepLevel(draft, villager.work?.steps ?? 0);
  if (level >= 4 && villager.work?.tool?.item !== rules.tools[job.kind]) level = 3;
  if (level >= 5) {
    const home = draft.zone(HOME_ZONE);
    const kind = rules.districtOf[job.kind] as DistrictKind | undefined;
    const ok =
      home !== undefined &&
      villager.home !== null &&
      kind !== undefined &&
      roomComfort(draft, home, villager.home) >= rules.homeComfort &&
      districtLevelAt(draft, home, kind, villager.home) > 0;
    if (!ok) level = 4;
  }
  return level;
}

/** Each working villager's job level, steps and the tool asked, for the host to send. */
export function jobLevels(
  state: GameState,
  ctx: GameContext,
): Record<string, { level: number; steps: number; asks: string | null }> {
  const draft = new Draft(state, ctx, state.tick);
  const out: Record<string, { level: number; steps: number; asks: string | null }> = {};
  for (const [id, villager] of Object.entries(state.villagers)) {
    if (!villager.job) continue;
    out[id] = {
      level: jobLevel(draft, id),
      steps: villager.work?.steps ?? 0,
      asks: toolAsked(draft, id) ?? null,
    };
  }
  return out;
}

/** The tool a villager's job asks for now, if it waits on one. */
export function toolAsked(draft: Draft, id: string): string | undefined {
  const villager = draft.villagers[id];
  const job = villager?.job;
  if (!villager || !job) return undefined;
  const tool = draft.balance.jobs.tools[job.kind];
  if (stepLevel(draft, villager.work?.steps ?? 0) < 4) return undefined;
  return villager.work?.tool?.item === tool ? undefined : tool;
}

/** A tool kept for a job of another kind goes back to the lost and found. */
function giveBackTool(
  draft: Draft,
  home: ZoneDraft,
  villager: Villager,
  kind: JobKind | null,
): Villager {
  const tool = villager.work?.tool;
  if (!tool || (kind !== null && draft.balance.jobs.tools[kind] === tool.item)) return villager;
  const lost = keepSafe(draft, home, tool);
  if (lost > 0)
    home.spawnDrops([{ ...tool, count: lost }], home.spawn.x, home.spawn.y, home.spawn.h);
  return { ...villager, work: { steps: villager.work?.steps ?? 0 } };
}

/**
 * `jobGive` (call 35): hands a villager the tool their job's level 4 asks
 * for, from a bag slot, through the job board as a job is given (D-297).
 * The villager keeps it until the job changes kind.
 */
export function giveJobTool(draft: Draft, player: Player, id: string, slot: number): Outcome {
  const villager = draft.villagers[id];
  if (!villager?.job) return "wrong_target";
  const asked = toolAsked(draft, id);
  if (!asked) {
    return villager.work?.tool ? "already_claimed" : "not_ready";
  }
  const stack = player.inventory[slot];
  if (stack?.item !== asked) return "wrong_target";
  const taken = takeFromSlot(player.inventory, slot, 1);
  if (!taken) return "missing_items";
  draft.setPlayer({ ...player, inventory: taken.slots });
  draft.out.push({ type: "inventory", profileId: player.profileId });
  setVillagerWork(draft, id, { steps: villager.work?.steps ?? 0, tool: taken.taken });
  draft.count("job_tools", asked);
  return undefined;
}

function setVillagerWork(draft: Draft, id: string, work: Villager["work"]): void {
  const villager = draft.villagers[id];
  if (!villager) return;
  draft.villagers = { ...draft.villagers, [id]: { ...villager, ...(work ? { work } : {}) } };
  draft.out.push({ type: "villagerJob", villager: id });
}

/**
 * The tick of the day as a job sees it. During a catch-up the calendar
 * stands still, so the hour moves on from where the catch-up began.
 */
function jobTickOfDay(draft: Draft): number {
  const since = draft.catchUpFrom === null ? 0 : draft.tick - draft.catchUpFrom;
  return draft.clock.tickOfDay + since;
}

/** The schedule block a tick of the day falls in, if the day still has one. */
function blockAt(draft: Draft, def: VillagerDef, tickOfDay: number) {
  const { dayStartHour, ticksPerHour } = draft.balance.time;
  const hour = dayStartHour + tickOfDay / ticksPerHour;
  return def.schedule.find((one) => one.from <= hour && hour < one.to);
}

/**
 * A job's event (6.7): in the work block the villager does one step and
 * the next is scheduled; out of it the job waits for the block to come, and
 * banked time never carries it past the end of the block it is in.
 */
export function jobEvent(draft: Draft, zone: ZoneDraft, id: string): void {
  const villager = draft.villagers[id];
  const def = draft.lookups.villager(id);
  const job = villager?.job;
  if (!villager?.home || !def || !job || zone.id !== HOME_ZONE) return;
  const { ticksPerHour, dayStartHour } = draft.balance.time;
  const tickOfDay = jobTickOfDay(draft);
  const block = blockAt(draft, def, tickOfDay);
  // Work blocks are off on a festival day (5.14).
  const working =
    block !== undefined &&
    (draft.raining && block.rain ? block.rain : block.at) === "work" &&
    !festivalNow(draft);
  const again = (atTick: number) =>
    zone.schedule({ atTick, key: jobKey(id), kind: "job", villager: id });
  if (!working) {
    // The next block boundary, or once the catch-up is over when this day has no more blocks.
    const next = block ? (block.to - dayStartHour) * ticksPerHour : null;
    if (next !== null && next > tickOfDay) return again(draft.tick + (next - tickOfDay));
    if (draft.catchUpEnd !== null) return again(draft.catchUpEnd + 1);
    return again(draft.tick + ticksPerHour);
  }
  // Out of a catch-up, a villager works once they have walked to the site.
  const near = draft.balance.jobs.nearSite;
  const away = Math.hypot(villager.pos.x - (job.site.x + 0.5), villager.pos.y - (job.site.y + 0.5));
  if (draft.catchUpEnd !== null || away <= near) {
    const waiting = step(draft, zone, job, id);
    // A step worked counts toward the job's level (v0.8, call 35).
    if (waiting === null) {
      const before = jobLevel(draft, id);
      const worked = draft.villagers[id];
      if (worked) {
        setVillagerWork(draft, id, { ...worked.work, steps: (worked.work?.steps ?? 0) + 1 });
        const after = jobLevel(draft, id);
        if (after > before) draft.count("job_level", String(after));
      }
    }
    const now = draft.villagers[id];
    if (now && now.job && now.job.waiting !== waiting) {
      setJob(draft, id, now, { ...now.job, waiting });
    }
  }
  const wait = stepTicks(draft, villager, job.kind, id);
  const end = (block.to - dayStartHour) * ticksPerHour;
  // Banked time stops at the end of the block; live, the next event finds the block over.
  if (draft.catchUpEnd !== null && tickOfDay + wait > end) {
    return again(draft.catchUpEnd + 1);
  }
  again(draft.tick + wait);
}

/** One step of a job. Returns what it waits on, or null when it could work. */
function step(draft: Draft, zone: ZoneDraft, job: Job, id: string): Job["waiting"] {
  const chest = chestAt(zone, job.chest);
  if (!chest) return "empty";
  switch (job.kind) {
    case "field":
      return fieldStep(draft, zone, job, chest);
    case "machine":
      return machineStep(draft, zone, job, chest);
    case "fish":
      return fishStep(draft, zone, job, chest);
    case "animals":
      return animalsStep(draft, zone, job, chest);
    case "workshop":
      return workshopStep(draft, zone, job.site, jobLevel(draft, id));
    case "cafe":
      return job.role === "cook"
        ? cookStep(draft, zone, job.site)
        : serverStep(draft, zone, job.site);
    default:
      return null;
  }
}

/** Into a chest, all or nothing. */
function storeAll(draft: Draft, zone: ZoneDraft, chest: TileEntity, stacks: ItemStack[]): boolean {
  const slots = chest.state.container?.slots ?? [];
  const added = addStacks(slots, stacks, draft.lookups.item);
  if (added.left.length > 0) return false;
  putSlots(zone, chest, added.slots);
  return true;
}

/** The farmland cells a field job tends, nearest first, in a fixed order. */
function fieldCells(draft: Draft, zone: ZoneDraft, site: Cell): Cell[] {
  const range = draft.balance.jobs.range;
  const cells: Cell[] = [];
  for (let dy = -range; dy <= range; dy++) {
    for (let dx = -range; dx <= range; dx++) {
      const cell = { x: site.x + dx, y: site.y + dy, z: site.z };
      if (zone.blockDef(cell.x, cell.y, cell.z)?.tags.includes("farmland")) cells.push(cell);
    }
  }
  const far = (cell: Cell) => Math.abs(cell.x - site.x) + Math.abs(cell.y - site.y);
  return cells.sort((a, b) => far(a) - far(b) || a.y - b.y || a.x - b.x);
}

/**
 * A field step (6.7): the first farmland in range that needs a hand gets it.
 * A ripe crop is harvested into the chest, a dry one with a crop is watered,
 * and an empty one is sown from seeds in the chest.
 */
function fieldStep(draft: Draft, zone: ZoneDraft, job: Job, chest: TileEntity): Job["waiting"] {
  let waiting: Job["waiting"] = null;
  for (const cell of fieldCells(draft, zone, job.site)) {
    const above = { x: cell.x, y: cell.y, z: cell.z + 1 };
    const crop = zone.entity(above.x, above.y, above.z);
    if (crop?.state.growable) {
      if (zone.entityLoot(crop).ripe) {
        const current = chestAt(zone, job.chest) ?? chest;
        if (
          harvestCropInto(draft, zone, above, (stacks) => storeAll(draft, zone, current, stacks))
        ) {
          return null;
        }
        waiting = "full";
        continue;
      }
      const wet = zone.blockDef(cell.x, cell.y, cell.z)?.becomes?.water;
      if (wet) {
        zone.setBlock(cell.x, cell.y, cell.z, wet);
        const now = zone.entity(above.x, above.y, above.z);
        if (now?.state.growable?.thirsty) growCrop(draft, zone, now);
        return null;
      }
      continue;
    }
    if (!zone.isEmpty(above.x, above.y, above.z)) continue;
    if (sow(draft, zone, job, above)) return null;
    waiting ??= "empty";
  }
  return waiting;
}

/** Plants the first seed in the chest on an empty farmland. */
function sow(draft: Draft, zone: ZoneDraft, job: Job, at: Cell): boolean {
  const chest = chestAt(zone, job.chest);
  const slots = chest?.state.container?.slots ?? [];
  const slot = slots.findIndex((stack) => {
    const item = stack ? draft.lookups.item(stack.item) : undefined;
    return item?.tags.includes("seed") === true && speciesOfItem(draft, item.id) !== undefined;
  });
  const seed = slots[slot];
  const places = seed ? draft.lookups.item(seed.item)?.places : undefined;
  const te = places ? draft.lookups.tileEntityDef(places) : undefined;
  if (!chest || !seed || !te) return false;
  const taken = takeFromSlot(slots, slot, 1);
  if (!taken) return false;
  putSlots(zone, chest, taken.slots);
  const planted = createTileEntity(te, at.x, at.y, at.z);
  zone.putEntity(planted);
  startGrowth(draft, zone, planted);
  draft.count("planted", seed.item);
  return true;
}

/**
 * A machine step (6.7): what it made goes into the chest, then one stack
 * from the chest that the machine takes goes into its input.
 */
function machineStep(draft: Draft, zone: ZoneDraft, job: Job, chest: TileEntity): Job["waiting"] {
  const machine = machineAt(zone, job.site);
  if (!machine) return null;
  let slots = chest.state.container?.slots ?? [];
  let out = machine.state.out;
  let full = false;
  for (let i = 0; i < out.length; i++) {
    const made = out[i];
    if (!made) continue;
    const added = addStack(slots, made, draft.lookups.item);
    if (added.left === made.count) {
      full = true;
      continue;
    }
    slots = added.slots;
    out = out.map((one, index) =>
      index === i ? (added.left > 0 ? { ...made, count: added.left } : null) : one,
    );
    if (added.left > 0) full = true;
  }
  let input = machine.state.in;
  const slot = slots.findIndex(
    (stack) => stack !== null && machineTakes(draft, machine, stack.item),
  );
  const stack = slots[slot];
  let fed = false;
  if (stack) {
    const added = addStack(input, stack, draft.lookups.item);
    const moved = stack.count - added.left;
    if (moved > 0) {
      input = added.slots;
      slots = takeFromSlot(slots, slot, moved)?.slots ?? slots;
      fed = true;
    }
  }
  putSlots(zone, chest, slots);
  zone.putEntity({
    ...machine.entity,
    state: { ...machine.entity.state, processor: { ...machine.state, in: input, out } },
  });
  startMachine(draft, zone, job.site);
  if (full) return "full";
  return fed || input.some((one) => one !== null) ? null : "empty";
}

/** A fish step (6.7): a catch from the place's table, plain, into the chest. */
function fishStep(draft: Draft, zone: ZoneDraft, job: Job, chest: TileEntity): Job["waiting"] {
  const place = fishPlaceAt(zone, job.site);
  const fish = place ? drawFishWith(draft, place, 0) : undefined;
  if (!fish) return null;
  const stacks = draft.stacksOf(fish.item, 1);
  if (!storeAll(draft, zone, chest, stacks)) return "full";
  draft.count("fished", fish.id);
  return null;
}

/**
 * An animals step (6.7): the barn's products go into the chest, the feeder
 * is topped up from it, and one animal not yet petted today is petted.
 */
function animalsStep(draft: Draft, zone: ZoneDraft, job: Job, chest: TileEntity): Job["waiting"] {
  return barnChores(draft, zone, job.site, chest, (stacks) => storeAll(draft, zone, chest, stacks));
}

/** Where a villager stands for their job (6.2): beside the site. */
export function jobStand(job: Job): Cell {
  return job.kind === "machine" ||
    job.kind === "animals" ||
    job.kind === "workshop" ||
    job.kind === "cafe"
    ? job.site
    : { ...job.site, z: job.site.z + 1 };
}

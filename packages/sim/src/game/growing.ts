import { nightRitualAt } from "./starlight";
import { livingEarn } from "./living";
import { plentyMul } from "./rites";
import { districtBonus } from "./districts";
import type { LootTable, SpeciesDef } from "@azalea/content";
import { inSeasonArea } from "./rituals";
import { forEachBlock } from "../world/grid";
import type { Genome, GrowableState, ItemStack, Stars, TileEntity } from "../world/tileEntities";
import { componentOf, ticks, type Draft, type ZoneDraft } from "./draft";
import {
  UNTENDED,
  growsNow,
  inGreenhouse,
  inSeason,
  luckOf,
  markHarvest,
  rollMutation,
  rollStars,
  sprinklerCells,
  sprinkled,
  starOdds,
  type Tended,
} from "./fields";
import { hyacinthMul } from "./flowers";
import {
  frostHardyNow,
  growthMul,
  hardinessChance,
  hasTrait,
  markSeeds,
  spendVials,
  vialsNear,
  yieldChance,
} from "./genetics";

/** The vials near a harvest, and gilded leaning toward golden (v0.8, 5.1, call 26). */
function harvestVials(
  draft: Draft,
  zone: ZoneDraft,
  cell: Cell,
  genome: Genome | undefined,
): Record<string, number> {
  const points = vialsNear(draft, zone, cell);
  if (hasTrait(genome, "gilded")) {
    points["mutation.golden"] =
      (points["mutation.golden"] ?? 0) + draft.balance.breeding.gildedPoints;
  }
  return points;
}
import { gardenMul } from "./gear";
import { takeFromSlot, type Slots } from "./inventory";
import { addXp, chanceOf, seasonOf, worldStat } from "./skills";
import type { Cell, GameReject, Player } from "./state";

type Outcome = GameReject | undefined;

/** A flower has two stages: a sprout, and in bloom. */
const BLOOM = 2;

const growKey = ({ x, y, z }: Cell) => `grow:${x},${y},${z}`;
const potKey = ({ x, y, z }: Cell) => `pot:${x},${y},${z}`;

function setInventory(draft: Draft, player: Player, inventory: Slots): void {
  draft.setPlayer({ ...player, inventory });
  draft.out.push({ type: "inventory", profileId: player.profileId });
}

function speciesOf(draft: Draft, zone: ZoneDraft, entity: TileEntity): SpeciesDef | undefined {
  const growable = componentOf(zone.entityDef(entity), "growable");
  return growable ? draft.lookups.species(growable.species) : undefined;
}

type CropSpecies = Extract<SpeciesDef, { kind: "crop" }>;

/**
 * How much faster a plant grows where it stands (v0.5, 5.11, D-191): an
 * island's crop or flower in its own region, by `sky.regionGrowth`. A zone
 * lies in its island's or drift's region; home and what docks at it, in home's.
 */
export function regionRate(draft: Draft, zone: ZoneDraft, species: SpeciesDef): number {
  const own = species.kind === "tree" ? undefined : species.region;
  if (!own) return 1;
  const here = zone.island
    ? draft.lookups.island(zone.island)?.region
    : zone.drift
      ? draft.drifting.find((drift) => drift.id === zone.drift)?.region
      : draft.sky.region;
  return here === own ? 1 + draft.balance.sky.regionGrowth : 1;
}

/** Seconds of one crop stage now: the season's pace, the region, and speed feed on the tile (6.4). */
function stageSecOf(
  draft: Draft,
  zone: ZoneDraft,
  species: CropSpecies,
  fed: boolean | undefined,
  sec = species.stageSec,
  at?: Cell,
): number {
  const feed = fed ? draft.balance.farming.speedFeed : 1;
  const pace = Math.max(0.01, worldStat(draft, "cropGrowth")) * regionRate(draft, zone, species);
  // A Growth Hyacinth at work, read when the stage is scheduled (v0.7, 6.3).
  const flower = at ? hyacinthMul(draft, zone, at) : 1;
  // A ring of the garden worn near it (5.11, D-261).
  const ring = at ? gardenMul(draft, zone, at) : 1;
  // Its genome's growth (v0.8, 5.1, call 24).
  const genome = at ? zone.entity(at.x, at.y, at.z)?.state.growable?.genome : undefined;
  // Rich farmland under it (v0.8, 5.6, call 34).
  const rich = at && richUnder(zone, at) ? draft.balance.richSoil.growth : 1;
  // A farm district around it (v0.8, 5.8).
  const farm = at ? 1 + districtBonus(draft, zone, "farm", at) : 1;
  // A Rite of Plenty near it (v0.9, 5.2).
  const plenty = at ? plentyMul(draft, zone.id, at) : 1;
  return (sec * growthMul(draft, genome)) / pace / feed / flower / ring / rich / farm / plenty;
}

/** Whether the block under a crop is rich farmland (v0.8, 5.6). */
function richUnder(zone: ZoneDraft, at: Cell): boolean {
  return zone.blockDef(at.x, at.y, at.z - 1)?.tags.includes("rich") === true;
}

/** A crop's state with a new stage, keeping what was done to its tile and dropping a rest. */
function grownState(state: GrowableState, stage: number, thirsty: boolean): GrowableState {
  return {
    stage,
    thirsty,
    ...(state.fed ? { fed: true } : {}),
    ...(state.loam !== undefined ? { loam: state.loam } : {}),
    ...(state.parched ? { parched: true } : {}),
    ...(state.genome ? { genome: state.genome } : {}),
    ...(state.charmed ? { charmed: true } : {}),
    ...(state.brushed ? { brushed: true } : {}),
    ...(state.forgave !== undefined ? { forgave: state.forgave } : {}),
  };
}

function putGrowable(zone: ZoneDraft, entity: TileEntity, growable: GrowableState): TileEntity {
  const next = { ...entity, state: { ...entity.state, growable } };
  zone.putEntity(next);
  return next;
}

/** A crop out of its season rests: no timer, and the ticks its stage still needs are kept (3.2). */
function rest(zone: ZoneDraft, entity: TileEntity, left: number): void {
  const state = entity.state.growable;
  if (!state) return;
  zone.cancel(growKey(entity));
  putGrowable(zone, entity, { ...state, rest: Math.max(1, left) });
}

/** The next crop stage in `sec` seconds, or a rest of that long when it is out of season. */
function scheduleCrop(
  draft: Draft,
  zone: ZoneDraft,
  entity: TileEntity,
  species: CropSpecies,
  sec: number,
): void {
  if (!growsNow(draft, zone, entity, species)) {
    rest(zone, entity, ticks(sec));
    return;
  }
  const { x, y, z } = entity;
  zone.schedule({ atTick: zone.after(sec), key: growKey(entity), kind: "grow", x, y, z });
}

/** Starts the growth timer of something that was just planted. */
export function startGrowth(draft: Draft, zone: ZoneDraft, entity: TileEntity): void {
  const species = speciesOf(draft, zone, entity);
  if (!species) return;
  const { x, y, z } = entity;
  // A seed planted out of season is planted all the same, and rests (6.4).
  if (species.kind === "crop") {
    scheduleCrop(
      draft,
      zone,
      entity,
      species,
      stageSecOf(draft, zone, species, entity.state.growable?.fed, species.stageSec, entity),
    );
    return;
  }
  // The season decides how fast it goes, read when the timer starts (5.8).
  const sec =
    species.kind === "tree"
      ? species.growSec / Math.max(0.01, worldStat(draft, "treeGrowth"))
      : species.growSec /
        Math.max(0.01, worldStat(draft, "cropGrowth")) /
        regionRate(draft, zone, species) /
        // The Bloom's night ritual for flowers (v0.9, D-357).
        (species.kind === "flower" && nightRitualAt(draft, zone, entity, "bloom")
          ? draft.balance.nightRituals.bloom
          : 1);
  zone.schedule({ atTick: zone.after(sec), key: growKey(entity), kind: "grow", x, y, z });
}

/**
 * One growth step of a crop (6.7). On wet ground it grows a stage and the
 * ground dries. On dry ground it waits, thirsty, until someone waters it.
 * Under rain or beside a sprinkler it is never thirsty and the ground stays
 * wet (6.1, 6.4). Out of season, and not in a greenhouse, it rests (3.2).
 */
export function growCrop(draft: Draft, zone: ZoneDraft, entity: TileEntity): void {
  const species = speciesOf(draft, zone, entity);
  const state = entity.state.growable;
  if (species?.kind !== "crop" || !state || state.stage >= species.stages) return;
  const { x, y, z } = entity;

  const sky = zone.openSky(x, y, z);
  // Only somewhere roofed can be a greenhouse: open sky saves the room fill.
  const glass = !sky && inGreenhouse(draft, zone, entity);
  // The Rite of Seasons makes every season hold round its altar (v0.7, 5.5).
  const frostHardy = frostHardyNow(draft, species, state.genome);
  if (!glass && !frostHardy && !inSeason(draft, species) && !inSeasonArea(draft, zone.id, entity)) {
    rest(zone, entity, ticks(stageSecOf(draft, zone, species, state.fed)));
    return;
  }
  const watered =
    (draft.raining && sky) ||
    sprinkled(zone, entity, draft) ||
    // Deep roots never thirst (v0.8, call 26).
    hasTrait(state.genome, "deep_roots") ||
    // Nor a crop beside someone wearing the Plough's mantle (v0.9, D-357).
    ploughNear(draft, zone, entity);
  const dry = zone.blockDef(x, y, z - 1)?.becomes?.dry;
  // A hardy crop sometimes grows its stage dry all the same (call 24).
  const hardChance = !watered && !dry ? hardinessChance(draft, state.genome) : 0;
  const hardy = hardChance > 0 && draft.rng.chance(hardChance);
  // Rich farmland forgives one missed watering a day (call 34).
  const forgives =
    species.needsWater &&
    !dry &&
    !watered &&
    !hardy &&
    richUnder(zone, entity) &&
    state.forgave !== draft.clock.day;
  if (species.needsWater && !dry && !watered && !hardy && !forgives) {
    if (!state.thirsty)
      putGrowable(zone, entity, { ...grownState(state, state.stage, true), parched: true });
    return;
  }

  const stage = state.stage + 1;
  const kept = forgives ? { ...state, forgave: draft.clock.day } : state;
  putGrowable(zone, entity, grownState(kept, stage, false));
  draft.note("grown", species.id);
  if (glass) draft.count("greenhouse", species.id);
  if (species.needsWater && dry && !watered) zone.setBlock(x, y, z - 1, dry);
  if (stage < species.stages) {
    zone.schedule({
      atTick: zone.after(stageSecOf(draft, zone, species, state.fed, species.stageSec, entity)),
      key: growKey(entity),
      kind: "grow",
      x,
      y,
      z,
    });
  }
}

/** A flower comes into bloom in one step, and never asks for water (6.6). */
export function growFlower(draft: Draft, zone: ZoneDraft, entity: TileEntity): void {
  const species = speciesOf(draft, zone, entity);
  const state = entity.state.growable;
  if (species?.kind !== "flower" || !state || state.stage >= BLOOM) return;
  zone.putEntity({
    ...entity,
    state: {
      ...entity.state,
      growable: { stage: BLOOM, thirsty: false, ...(state.brushed ? { brushed: true } : {}) },
    },
  });
  draft.note("grown", species.id);
}

/** How long a crop takes to ripen again: quick regrow takes a quarter off (v0.8, call 26). */
function regrowOf(draft: Draft, species: CropSpecies, state: GrowableState | undefined): number {
  const sec = species.regrowSec ?? species.stageSec;
  return hasTrait(state?.genome, "quick_regrow")
    ? sec * (1 - draft.balance.breeding.quickRegrow)
    : sec;
}

/** What was done to a crop's tile, as its stars see it. Loam counts only in the season it went down in. */
export function tendedOf(draft: Draft, state: GrowableState | undefined): Tended {
  if (!state) return UNTENDED;
  return {
    fed: state.fed === true,
    loam: state.loam !== undefined && state.loam === seasonOf(draft)?.id,
    everyDay: state.parched !== true,
  };
}

/**
 * Hands a ripe harvest to whoever picked it (6.7): the loot, now and then one
 * more of the main thing (the `cropYield` stat), the XP, and a count for the
 * world. A crop or a flower rolls its stars, then its mutation, and every
 * item of the harvest shares them (6.5).
 */
export function reap(
  draft: Draft,
  zone: ZoneDraft,
  loot: { table: LootTable; source: string },
  profileId: string,
  at?: { cell: Cell; tended: Tended; brushed?: boolean; genome?: Genome | undefined },
): void {
  let stacks = zone.roll(loot.table, loot.source);
  const genome = at?.genome;
  const rules = draft.balance.breeding;
  const picker = draft.player(profileId);
  const main = loot.table.rolls[0]?.item;
  const species = draft.lookups.species(loot.source);
  const flower = species?.kind === "flower";
  // A Florist's flowers give a second now and then (v0.7, 5.1).
  const bonus = picker
    ? Math.min(
        1,
        chanceOf(draft, picker, "cropYield") +
          (flower ? chanceOf(draft, picker, "flowerYield") : 0),
      )
    : 0;
  if (main && bonus > 0 && draft.rng.chance(bonus)) stacks.push(...draft.stacksOf(main, 1));
  // Its genome's yield, and a twin harvest now and then (v0.8, call 24, 26).
  if (genome) {
    const more = yieldChance(draft, genome);
    if (main && more > 0 && draft.rng.chance(more)) stacks.push(...draft.stacksOf(main, 1));
    if (hasTrait(genome, "twin_harvest") && draft.rng.chance(rules.twinHarvest)) {
      stacks.push(...zone.roll(loot.table, loot.source));
    }
  }
  if (species?.kind === "crop" || species?.kind === "flower") {
    const tended = at?.tended ?? UNTENDED;
    const qualityBonus = species.kind === "crop" ? (species.qualityBonus ?? 0) : 0;
    const rolled = rollStars(draft, starOdds(draft, picker, qualityBonus, tended));
    // Sweet lends a star now and then (call 26).
    const stars =
      rolled < 3 && hasTrait(genome, "sweet") && draft.rng.chance(rules.sweetStar)
        ? ((rolled + 1) as Stars)
        : rolled;
    const mutation = at
      ? rollMutation(draft, {
          zone,
          cell: at.cell,
          stars,
          fed: tended.fed,
          // A flower brushed with the pollen brush (v0.7, 5.1).
          luck: luckOf(draft, picker) + (at.brushed ? draft.balance.nectar.brushLuck : 0),
          vials: harvestVials(draft, zone, at.cell, genome),
        })
      : undefined;
    if (at) spendVials(draft, zone, at.cell);
    stacks = markHarvest(draft, stacks, stars, mutation);
    const season = seasonOf(draft);
    if (season) draft.count("harvested_in", season.id);
    if (stars > 0) draft.count("stars", String(stars));
    if (mutation) {
      draft.count("mutation", mutation.id);
      const item = stacks.find((stack) => draft.lookups.item(stack.item)?.hasQuality)?.item;
      if (item) draft.out.push({ type: "mutation", profileId, item, mutation: mutation.id });
    }
  }
  draft.give(profileId, markSeeds(draft, stacks, loot.source, genome));
  draft.count("harvested", loot.source);
  // Living armor learns a green thumb from crops harvested (v0.9, 5.2).
  if (species?.kind === "crop") livingEarn(draft, profileId, "green", 1);
  draft.see("harvested", loot.source);
  if (species?.kind === "crop" || flower) {
    addXp(draft, profileId, species.xp, 1, flower ? "flower" : undefined);
  }
}

/** Ripe leaves are picked, not broken: they give their loot and are plain leaves again (6.6). */
export function pick(draft: Draft, player: Player, zone: ZoneDraft, cell: Cell): Outcome {
  const def = zone.blockDef(cell.x, cell.y, cell.z);
  if (!def?.harvest) return "wrong_target";
  // The plain block starts ripening again as it is set.
  zone.setBlock(cell.x, cell.y, cell.z, def.harvest.becomes);
  // Fruit has stars too, from the plain odds and the picker's Farming (6.5).
  const stars = rollStars(draft, starOdds(draft, player, 0, UNTENDED));
  const fruit = markHarvest(draft, zone.roll(def.harvest.loot, def.id), stars, undefined);
  if (stars > 0 && fruit.some((stack) => draft.lookups.item(stack.item)?.hasQuality)) {
    draft.count("stars", String(stars));
  }
  draft.give(player.profileId, fruit);
  draft.count("picked", def.id);
  addXp(draft, player.profileId, def.harvest.xp);
  return undefined;
}

/**
 * The secondary action on something ready: a ripe crop is taken out, a flower
 * in bloom is picked and stays as a sprout, ripe leaves are picked, and a pot
 * gives its small harvest and starts again.
 */
export function harvest(draft: Draft, player: Player, zone: ZoneDraft, cell: Cell): Outcome {
  const entity = zone.entity(cell.x, cell.y, cell.z);
  if (!entity) return pick(draft, player, zone, cell);
  if (entity.state.planter !== undefined) return harvestPlanter(draft, player, zone, entity);
  const species = speciesOf(draft, zone, entity);
  if (species?.kind === "flower") {
    if ((entity.state.growable?.stage ?? 1) < BLOOM) return "wrong_target";
    const brushed = entity.state.growable?.brushed === true;
    const genome = entity.state.growable?.genome;
    const sprout = {
      ...entity,
      state: {
        ...entity.state,
        growable: { stage: 1, thirsty: false, ...(genome ? { genome } : {}) },
      },
    };
    zone.putEntity(sprout);
    startGrowth(draft, zone, sprout);
    reap(draft, zone, { table: species.harvest, source: species.id }, player.profileId, {
      cell,
      tended: UNTENDED,
      brushed,
      genome,
    });
    return undefined;
  }
  const loot = zone.entityLoot(entity);
  if (!loot.ripe) return "wrong_target";
  const state = entity.state.growable;
  const tended = tendedOf(draft, state);
  if (species?.kind === "crop" && species.regrowSec !== undefined && state) {
    // It stays, a stage short of ripe, and ripens again. Speed feed is used up (6.4).
    const again = putGrowable(
      zone,
      entity,
      grownState(
        { ...state, fed: false, parched: false, brushed: false },
        species.stages - 1,
        false,
      ),
    );
    scheduleCrop(
      draft,
      zone,
      again,
      species,
      stageSecOf(draft, zone, species, false, regrowOf(draft, species, state), entity),
    );
  } else {
    zone.removeEntity(cell.x, cell.y, cell.z);
  }
  reap(draft, zone, loot, player.profileId, { cell, tended, genome: state?.genome });
  return undefined;
}

/**
 * A villager on a field job takes a ripe crop (6.7): its loot at the plain
 * odds, no stars and no XP, only when `store` has room for all of it. A crop
 * that regrows stays a stage short of ripe. Returns false and changes
 * nothing when the crop is not ripe or the loot does not fit.
 */
export function harvestCropInto(
  draft: Draft,
  zone: ZoneDraft,
  cell: Cell,
  store: (stacks: ItemStack[]) => boolean,
): boolean {
  const entity = zone.entity(cell.x, cell.y, cell.z);
  if (!entity || entity.state.planter !== undefined) return false;
  const species = speciesOf(draft, zone, entity);
  if (species?.kind !== "crop") return false;
  const loot = zone.entityLoot(entity);
  if (!loot.ripe) return false;
  const state = entity.state.growable;
  const stacks = markSeeds(draft, zone.roll(loot.table, loot.source), loot.source, state?.genome);
  if (!store(stacks)) return false;
  if (species.regrowSec !== undefined && state) {
    const again = putGrowable(
      zone,
      entity,
      grownState({ ...state, fed: false, parched: false }, species.stages - 1, false),
    );
    scheduleCrop(
      draft,
      zone,
      again,
      species,
      stageSecOf(draft, zone, species, false, regrowOf(draft, species, state), entity),
    );
  } else {
    zone.removeEntity(cell.x, cell.y, cell.z);
  }
  draft.count("harvested", loot.source);
  draft.see("harvested", loot.source);
  return true;
}

const FACES = [
  [1, 0, 0],
  [-1, 0, 0],
  [0, 1, 0],
  [0, -1, 0],
  [0, 0, 1],
] as const;

/**
 * A block that was ripening is ripe. Fruit comes only in its season and on
 * a leaf with an open face (6.6): out of season it waits for the morning its
 * season begins, and a leaf shut in tries again later.
 */
export function ripen(draft: Draft, zone: ZoneDraft, cell: Cell): void {
  const ripe = zone.blockDef(cell.x, cell.y, cell.z)?.becomes?.ripe;
  if (!ripe) return;
  const season = seasonOf(draft)?.id;
  if (ripe.seasons && (!season || !ripe.seasons.includes(season))) return;
  const open = FACES.some(([dx, dy, dz]) => !zone.blockDef(cell.x + dx, cell.y + dy, cell.z + dz));
  if (!open) {
    zone.refreshRipe(cell.x, cell.y, cell.z);
    return;
  }
  zone.setBlock(cell.x, cell.y, cell.z, ripe.block);
}

// The morning (6.4)

/**
 * The 6:00 pass of the fields, once a morning (in a catch-up too, since the
 * morning runs once for each it passes). Sprinklers wet their farmland and
 * give a thirsty crop its drink. A crop out of season stops where it is, one
 * back in season (or under glass) goes on from there, rich loam from another
 * season lapses, and fruit leaves start ripening when their season begins.
 */
export function fieldsMorning(draft: Draft): void {
  const season = seasonOf(draft)?.id;
  for (const zoneId of draft.liveZoneIds()) {
    const zone = draft.zone(zoneId);
    if (!zone) continue;
    const wet: { x: number; y: number; z: number; block: string }[] = [];
    const drink: Cell[] = [];
    for (const entity of zone.tileEntities.values()) {
      for (const cell of sprinklerCells(zone, entity, draft)) {
        const water = zone.blockDef(cell.x, cell.y, cell.z - 1)?.becomes?.water;
        if (water) wet.push({ x: cell.x, y: cell.y, z: cell.z - 1, block: water });
        if (zone.entity(cell.x, cell.y, cell.z)?.state.growable?.thirsty) drink.push(cell);
      }
    }
    zone.setBlocks(wet);
    for (const cell of drink) {
      const crop = zone.entity(cell.x, cell.y, cell.z);
      if (crop?.state.growable?.thirsty) growCrop(draft, zone, crop);
    }

    for (const listed of [...zone.tileEntities.values()]) {
      let entity = listed;
      const species = speciesOf(draft, zone, entity);
      const state = entity.state.growable;
      if (species?.kind !== "crop" || !state) continue;
      if (state.loam !== undefined && state.loam !== season) {
        const { stage, thirsty } = state;
        entity = putGrowable(zone, entity, {
          stage,
          thirsty,
          ...(state.rest !== undefined ? { rest: state.rest } : {}),
          ...(state.fed ? { fed: true } : {}),
          ...(state.parched ? { parched: true } : {}),
        });
      }
      const key = growKey(entity);
      const grows = growsNow(draft, zone, entity, species);
      const now = entity.state.growable ?? state;
      if (now.rest !== undefined && grows) {
        const { x, y, z } = entity;
        putGrowable(zone, entity, grownState(now, now.stage, now.thirsty));
        zone.schedule({ atTick: draft.tick + now.rest, key, kind: "grow", x, y, z });
      } else if (now.rest === undefined && !grows) {
        const at = zone.eventTick(key);
        if (at !== undefined) rest(zone, entity, at - draft.tick);
      }
    }

    const cells: Cell[] = [];
    forEachBlock(zone.grid, (x, y, z, block) => {
      if (draft.lookups.blockTable.defOf(block)?.becomes?.ripe?.seasons) cells.push({ x, y, z });
    });
    for (const cell of cells) zone.refreshRipe(cell.x, cell.y, cell.z);
  }
}

/**
 * The Florist's pollen brush (v0.7, 5.1, D-250): a flower brushed rolls its
 * mutation with `brushLuck` more points when it is next picked. Once a
 * flower, until then.
 */
export function brush(draft: Draft, player: Player, zone: ZoneDraft, cell: Cell): Outcome {
  const held = player.inventory[player.selected];
  const use = held ? draft.lookups.item(held.item)?.use : undefined;
  if (use?.kind !== "calling_tool" || use.tool !== "brush") return "missing";
  const entity = zone.entity(cell.x, cell.y, cell.z);
  const state = entity?.state.growable;
  // A crop is brushed too, to guide its crossbreeds (v0.8, call 44).
  const kind = entity ? speciesOf(draft, zone, entity)?.kind : undefined;
  if (!entity || !state || (kind !== "flower" && kind !== "crop")) return "wrong_target";
  if (state.brushed) return "already_claimed";
  putGrowable(zone, entity, { ...state, brushed: true });
  draft.count("brushed", entity.def);
  return undefined;
}

// Speed feed and rich loam (6.4)

/** The crop a fertilizer is aimed at: the one in the cell, or on the farmland in it. */
function cropAt(
  draft: Draft,
  zone: ZoneDraft,
  cell: Cell,
): { entity: TileEntity; species: CropSpecies } | undefined {
  for (const z of [cell.z, cell.z + 1]) {
    const entity = zone.entity(cell.x, cell.y, z);
    const species = entity ? speciesOf(draft, zone, entity) : undefined;
    if (entity?.state.growable && species?.kind === "crop") return { entity, species };
  }
  return undefined;
}

/**
 * Puts the speed feed or rich loam in hand on a crop's tile. Speed feed makes
 * every stage `1 / speedFeed` as long, the one under way included, until the
 * harvest. Rich loam swaps in its star odds until the season changes.
 */
export function enrich(draft: Draft, player: Player, zone: ZoneDraft, cell: Cell): Outcome {
  const held = player.inventory[player.selected];
  const use = held ? draft.lookups.item(held.item)?.use : undefined;
  if (use?.kind !== "enrich") return "wrong_target";
  const found = cropAt(draft, zone, cell);
  const state = found?.entity.state.growable;
  if (!found || !state) return "wrong_target";
  const season = seasonOf(draft)?.id;
  if (use.effect === "speed" ? state.fed : !season || state.loam === season) return "not_empty";
  const taken = takeFromSlot(player.inventory, player.selected, 1);
  if (!taken) return "missing_items";
  setInventory(draft, player, taken.slots);
  const { entity } = found;
  if (use.effect === "loam") {
    putGrowable(zone, entity, { ...state, loam: season ?? "" });
    return undefined;
  }
  const speed = draft.balance.farming.speedFeed;
  putGrowable(zone, entity, {
    ...state,
    fed: true,
    ...(state.rest !== undefined ? { rest: Math.max(1, Math.ceil(state.rest / speed)) } : {}),
  });
  const key = growKey(entity);
  const at = zone.eventTick(key);
  if (at !== undefined) {
    const { x, y, z } = entity;
    const atTick = draft.tick + Math.max(1, Math.ceil((at - draft.tick) / speed));
    zone.schedule({ atTick, key, kind: "grow", x, y, z });
  }
  return undefined;
}

// Bone meal (6.6)

/**
 * Feeds whatever grows in a cell: a crop goes to its next stage whatever the
 * ground is like, a flower blooms, a sapling is a minute closer to a tree.
 * False when there is nothing there that it would help.
 */
export function fertilizeAt(draft: Draft, zone: ZoneDraft, cell: Cell): boolean {
  const entity = zone.entity(cell.x, cell.y, cell.z);
  const species = entity ? speciesOf(draft, zone, entity) : undefined;
  const state = entity?.state.growable;
  if (!entity || !species || !state) return false;
  const { x, y, z } = entity;
  const key = growKey(entity);

  if (species.kind === "tree") {
    const at = zone.eventTick(key);
    if (at === undefined) return false;
    const sooner = Math.max(draft.tick + 1, at - ticks(draft.balance.growing.fertilizeTreeSec));
    if (sooner >= at) return false;
    zone.schedule({ atTick: sooner, key, kind: "grow", x, y, z });
    return true;
  }
  if (species.kind === "flower") {
    if (state.stage >= BLOOM) return false;
    zone.cancel(key);
    growFlower(draft, zone, entity);
    return true;
  }
  if (state.stage >= species.stages) return false;
  const stage = state.stage + 1;
  const grown = putGrowable(zone, entity, grownState(state, stage, false));
  draft.note("grown", species.id);
  zone.cancel(key);
  if (stage < species.stages) {
    scheduleCrop(
      draft,
      zone,
      grown,
      species,
      stageSecOf(draft, zone, species, state.fed, species.stageSec, grown),
    );
  }
  return true;
}

/**
 * The Florist's Bloom shower (v0.7, 6.1): a crop or flower in a cell grows one
 * stage, as bone meal would, unless it is resting out of season. Trees wait.
 */
export function showerAt(draft: Draft, zone: ZoneDraft, cell: Cell): boolean {
  const entity = zone.entity(cell.x, cell.y, cell.z);
  const species = entity ? speciesOf(draft, zone, entity) : undefined;
  if (!entity || !species || species.kind === "tree") return false;
  if (entity.state.growable?.rest !== undefined) return false;
  return fertilizeAt(draft, zone, cell);
}

/** Uses one bone meal from the hand on a cell. */
export function fertilize(draft: Draft, player: Player, zone: ZoneDraft, cell: Cell): Outcome {
  const held = player.inventory[player.selected];
  if (!held || draft.lookups.item(held.item)?.use?.kind !== "fertilize") return "wrong_target";
  const taken = takeFromSlot(player.inventory, player.selected, 1);
  if (!taken) return "missing_items";
  if (!fertilizeAt(draft, zone, cell)) return "wrong_target";
  setInventory(draft, player, taken.slots);
  return undefined;
}

// Planters (6.6)

/** How long a species takes from planted to grown, with no season and no thirst. */
function fullSec(species: SpeciesDef): number {
  return species.kind === "crop" ? species.stageSec * (species.stages - 1) : species.growSec;
}

function startPlanter(
  draft: Draft,
  zone: ZoneDraft,
  entity: TileEntity,
  planted: { species: string; item: string },
): void {
  const planter = componentOf(zone.entityDef(entity), "planter");
  const species = draft.lookups.species(planted.species);
  if (!planter || !species) return;
  const { x, y, z } = entity;
  const readyAtTick = zone.after(fullSec(species) * planter.timeFactor);
  zone.putEntity({
    ...entity,
    state: { ...entity.state, planter: { ...planted, readyAtTick, ready: false } },
  });
  zone.schedule({ atTick: readyAtTick, key: potKey(entity), kind: "planterDone", x, y, z });
}

/** Puts the sapling or seed in hand into an empty pot. It is used up. */
export function plant(draft: Draft, player: Player, zone: ZoneDraft, cell: Cell): Outcome {
  const entity = zone.entity(cell.x, cell.y, cell.z);
  if (!entity || !componentOf(zone.entityDef(entity), "planter")) return "wrong_target";
  if (entity.state.planter) return "not_empty";
  const held = player.inventory[player.selected];
  const places = held ? draft.lookups.item(held.item)?.places : undefined;
  const growable = places
    ? componentOf(draft.lookups.tileEntityDef(places), "growable")
    : undefined;
  if (!held || !growable || !draft.lookups.species(growable.species)) return "wrong_target";
  const taken = takeFromSlot(player.inventory, player.selected, 1);
  if (!taken) return "missing_items";
  setInventory(draft, player, taken.slots);
  startPlanter(draft, zone, entity, { species: growable.species, item: held.item });
  return undefined;
}

/** What grows in a pot is ready, and waits to be picked. */
export function planterDone(draft: Draft, zone: ZoneDraft, cell: Cell): void {
  const entity = zone.entity(cell.x, cell.y, cell.z);
  const state = entity?.state.planter;
  if (!entity || !state || state.ready) return;
  zone.putEntity({
    ...entity,
    state: { ...entity.state, planter: { ...state, readyAtTick: null, ready: true } },
  });
  draft.note("grown", state.species);
}

/**
 * What a pot gives: the species' usual harvest times the pot's `yieldFactor`,
 * rounded up, at least one of each thing. A tree gives what its blocks would
 * drop, as items.
 */
function potHarvest(
  draft: Draft,
  zone: ZoneDraft,
  species: SpeciesDef,
  yieldFactor: number,
): ItemStack[] {
  const part = (count: number) => Math.max(1, Math.ceil(count * yieldFactor));
  if (species.kind !== "tree") {
    return zone
      .roll(species.harvest, species.id)
      .flatMap((stack) => draft.stacksOf(stack.item, part(stack.count)));
  }
  const counts = new Map<string, number>();
  for (const cell of draft.lookups.structure(species.structure)?.cells ?? []) {
    const item = draft.lookups.blockDef(cell.block)?.drops.rolls[0]?.item;
    if (item) counts.set(item, (counts.get(item) ?? 0) + 1);
  }
  return [...counts].flatMap(([item, count]) => draft.stacksOf(item, part(count)));
}

function harvestPlanter(
  draft: Draft,
  player: Player,
  zone: ZoneDraft,
  entity: TileEntity,
): Outcome {
  const state = entity.state.planter;
  const planter = componentOf(zone.entityDef(entity), "planter");
  const species = state ? draft.lookups.species(state.species) : undefined;
  if (!state || !planter || !species) return "wrong_target";
  if (!state.ready) return "not_done";
  draft.give(player.profileId, potHarvest(draft, zone, species, planter.yieldFactor));
  draft.count("potted", species.id);
  if (species.kind !== "tree") draft.see("harvested", species.id);
  // It starts again by itself.
  startPlanter(draft, zone, entity, { species: state.species, item: state.item });
  return undefined;
}

/**
 * The quick verb on a pot: a ready one is picked, and one still growing is
 * emptied, which hands back what was planted. A pot can be picked up when empty.
 */
export function emptyPlanter(draft: Draft, player: Player, zone: ZoneDraft, cell: Cell): Outcome {
  const entity = zone.entity(cell.x, cell.y, cell.z);
  const state = entity?.state.planter;
  if (!entity || !state) return "wrong_target";
  if (state.ready) return harvestPlanter(draft, player, zone, entity);
  zone.cancel(potKey(entity));
  zone.putEntity({ ...entity, state: { ...entity.state, planter: null } });
  draft.give(player.profileId, draft.stacksOf(state.item, 1));
  return undefined;
}

/**
 * After a load: whatever should be growing finds its timer again. Flowers
 * planted before they could bloom start, leaves that ripen start ripening,
 * and a pot that was growing goes on.
 */
export function refreshGrowing(draft: Draft): void {
  const ripens = draft.lookups.blocks.some((block) => block.becomes?.ripe);
  for (const zoneId of draft.zoneIds()) {
    const zone = draft.zone(zoneId);
    if (!zone) continue;
    for (const entity of [...zone.tileEntities.values()]) {
      const { x, y, z } = entity;
      const species = speciesOf(draft, zone, entity);
      const sprout = (entity.state.growable?.stage ?? 1) < BLOOM;
      if (species?.kind === "flower" && sprout && !zone.hasEvent(growKey(entity))) {
        startGrowth(draft, zone, entity);
      }
      const pot = entity.state.planter;
      if (pot && pot.readyAtTick !== null && !zone.hasEvent(potKey(entity))) {
        const atTick = Math.max(pot.readyAtTick, draft.tick + 1);
        zone.schedule({ atTick, key: potKey(entity), kind: "planterDone", x, y, z });
      }
    }
    if (!ripens) continue;
    const cells: Cell[] = [];
    forEachBlock(zone.grid, (x, y, z) => cells.push({ x, y, z }));
    for (const cell of cells) zone.refreshRipe(cell.x, cell.y, cell.z);
  }
}

/**
 * Whether someone in the zone wearing a mantle with `wetRadius` stands
 * within it of a crop (v0.9, D-357). The distance is checked first, so a
 * farm with nobody near costs nothing.
 */
function ploughNear(draft: Draft, zone: ZoneDraft, at: Cell): boolean {
  for (const player of draft.players.values()) {
    if (player.zoneId !== zone.id) continue;
    const dx = player.body.x - (at.x + 0.5);
    const dy = player.body.y - (at.y + 0.5);
    if (dx * dx + dy * dy > 16) continue;
    for (const stack of player.accessories) {
      const effects = stack ? draft.lookups.item(stack.item)?.accessory?.effects : undefined;
      const radius = effects?.find((one) => one.stat === "wetRadius")?.value ?? 0;
      if (radius > 0 && Math.hypot(dx, dy) <= radius + 0.5) return true;
    }
  }
  return false;
}

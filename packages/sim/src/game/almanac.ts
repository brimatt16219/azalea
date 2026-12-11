import { readStarChart } from "./starlight";
import { learnGlyph } from "./spells";
import { takePouch } from "./charms";
import { readNote } from "./research";
import { ringBell } from "./ranch";
import { useBrew } from "./brewing";
import { wearBackpack } from "./storage";
import { lanternShot } from "./lantern";
import { slingShot } from "./sling";
import { readMap } from "./treasure";
import {
  HOME_ZONE,
  glyphOfScroll,
  type ChainStepDef,
  type Objective,
  type QuestDef,
} from "@azalea/content";
import { forEachBlock } from "../world/grid";
import { addStacks, countWhere, takeFromSlot } from "./inventory";
import { ticks, type Draft, type ZoneDraft } from "./draft";
import { helpersAtWork } from "./helpers";
import { plotsRaised } from "./plots";
import { openPod } from "./pods";
import { bestHearts, heartsOf } from "./friendship";
import { freeHomes, villagersHere } from "./villagers";
import { itemMatcher } from "./skills";
import type { GameEvent, GameReject, Player } from "./state";
import { eat, isEdible } from "./vitals";

/**
 * The Almanac (docs/23-milestone-v0.2-spec.md, 6.7 and 6.8): quests that the
 * whole world shares, rewards that each member claims once, and satchels.
 */

/**
 * Set by the save migration on a world from before the Almanac. While it is
 * set, "hold this" objectives count as met, so an island that already has a
 * workbench does not have to pick four leaves again. The first check clears it.
 */
export const CATCH_UP_FLAG = "almanac.catch_up";

const TOUCHES: ReadonlySet<GameEvent["type"]> = new Set(["inventory", "tileEntity", "block"]);

/** Columns of a zone whose top block can be stood on (island tiles). */
export function countTiles(zone: ZoneDraft, draft: Draft): number {
  const table = draft.lookups.blockTable;
  const { minX, minY, maxX, maxY } = zone.bounds;
  const width = maxX - minX + 1;
  // The highest block of each column, with the layer it is on.
  const tops = new Map<number, { z: number; block: number }>();
  forEachBlock(zone.grid, (x, y, z, block) => {
    if (x < minX || x > maxX || y < minY || y > maxY) return;
    const column = (y - minY) * width + (x - minX);
    const top = tops.get(column);
    if (!top) tops.set(column, { z, block });
    else if (z > top.z) {
      top.z = z;
      top.block = block;
    }
  });
  let tiles = 0;
  for (const top of tops.values()) if (table.defOf(top.block)?.walkableTop) tiles += 1;
  return tiles;
}

/** Counts things in the world, each kind at most once per check. */
class Census {
  private readonly standing = new Map<string, number>();
  private tiles: number | undefined;

  constructor(private readonly draft: Draft) {}

  /** How many of a block, a tile entity, or anything with a tag stand in the world. */
  standingOf(id: string): number {
    const known = this.standing.get(id);
    if (known !== undefined) return known;
    const { lookups } = this.draft;
    const blocks = new Set(
      lookups.blocks.filter((def) => def.id === id || def.tags.includes(id)).map((def) => def.id),
    );
    let count = 0;
    for (const zoneId of this.draft.zoneIds()) {
      const zone = this.draft.zone(zoneId);
      if (!zone) continue;
      for (const entity of zone.tileEntities.values()) {
        if (entity.def === id || zone.entityDef(entity)?.tags.includes(id)) count += 1;
      }
      if (blocks.size === 0) continue;
      forEachBlock(zone.grid, (_x, _y, _z, block) => {
        const def = lookups.blockTable.defOf(block);
        if (def && blocks.has(def.id)) count += 1;
      });
    }
    this.standing.set(id, count);
    return count;
  }

  private homes: number | undefined;

  freeHomesOf(): number {
    this.homes ??= freeHomes(this.draft);
    return this.homes;
  }

  tilesOf(): number {
    if (this.tiles === undefined) {
      const home = this.draft.zone(HOME_ZONE);
      this.tiles = home ? countTiles(home, this.draft) : 0;
    }
    return this.tiles;
  }
}

interface Mark {
  /** How far along, never more than what is asked. */
  readonly value: number;
  readonly met: boolean;
}

interface Check {
  readonly draft: Draft;
  readonly census: Census;
  /** True on the slow count (tiles, plots), which does not run on every change. */
  readonly slow: boolean;
  readonly lenient: boolean;
  /**
   * Set for a step of a villager's story (6.4): "hold this" looks in this
   * character's bag only, and hearts are their own.
   */
  readonly player?: Player;
}

const toward = (value: number, target: number): Mark => ({
  value: Math.min(value, target),
  met: value >= target,
});

function measure(check: Check, objective: Objective, before: number | undefined): Mark {
  const { draft } = check;
  if ("any" in objective) {
    const met = objective.any.some((one) => measure(check, one, undefined).met);
    return { value: met ? 1 : 0, met };
  }
  if ("have" in objective) {
    // Met when any one member who is here holds them all. A weapon or an
    // accessory worn is held as much as one in the bag.
    const matches = itemMatcher(draft, objective.have);
    let most = 0;
    for (const player of check.player ? [check.player] : draft.players.values()) {
      const held = [...player.inventory, ...player.weapons, ...player.accessories];
      most = Math.max(most, countWhere(held, matches));
    }
    if (check.player) return toward(most, objective.count);
    const mark = toward(most, objective.count);
    return check.lenient ? { value: objective.count, met: true } : mark;
  }
  if ("count" in objective) return toward(draft.counters[objective.count] ?? 0, objective.atLeast);
  if ("distinct" in objective) {
    const seen = draft.seen[objective.distinct] ?? [];
    const { tag } = objective;
    if (tag === undefined) return toward(seen.length, objective.atLeast);
    // A tag is looked for on the main thing each species gives.
    const tagged = seen.filter((id) => {
      const species = draft.lookups.species(id);
      const main = species?.kind === "crop" ? species.harvest.rolls[0]?.item : undefined;
      return main !== undefined && draft.lookups.item(main)?.tags.includes(tag) === true;
    });
    return toward(tagged.length, objective.atLeast);
  }
  if ("standing" in objective) {
    const each = objective.perPlayer ? Math.max(1, draft.players.size) : 1;
    return toward(check.census.standingOf(objective.standing), objective.atLeast * each);
  }
  if ("tiles" in objective) {
    // Counting columns is slow: between counts the last number stands.
    if (!check.slow && before !== undefined) return toward(before, objective.tiles);
    return toward(check.census.tilesOf(), objective.tiles);
  }
  if ("plots" in objective) return toward(plotsRaised(draft), objective.plots);
  if ("helpers" in objective) return toward(helpersAtWork(draft), objective.helpers);
  if ("freeHomes" in objective) {
    // Finding rooms is slow too: between counts the last number stands.
    if (!check.slow && before !== undefined) return toward(before, objective.freeHomes);
    return toward(check.census.freeHomesOf(), objective.freeHomes);
  }
  if ("villagers" in objective) return toward(villagersHere(draft), objective.villagers);
  // Hearts (v0.4, 5.2): a story step's own, or the best of the members here for a world quest.
  const hearts = (villager: string) =>
    check.player ? heartsOf(draft, check.player, villager) : bestHearts(draft, villager);
  if ("friendship" in objective) return toward(hearts(objective.friendship), objective.hearts);
  if ("befriended" in objective) {
    const friends = draft.lookups.villagers.filter((def) => hearts(def.id) >= objective.hearts);
    return toward(friends.length, objective.befriended);
  }
  // A project's opening sets its perk, a world flag named like the project (5.6).
  if ("project" in objective) return toward(draft.flags[objective.project] === true ? 1 : 0, 1);
  if ("projects" in objective) {
    const done = draft.lookups.projects.filter((def) => draft.flags[def.perk] === true);
    return toward(done.length, objective.projects);
  }
  // Merit earned and licenses held (5.5): a story step's own, or the most of any member here.
  const most = (of: (player: Player) => number) =>
    check.player ? of(check.player) : Math.max(0, ...[...draft.players.values()].map(of));
  if ("merit" in objective)
    return toward(
      most((one) => one.meritEarned),
      objective.merit,
    );
  if ("licensed" in objective) {
    return toward(
      most((one) => one.licenses.length),
      objective.licensed,
    );
  }
  return toward(draft.flags[objective.flag] === true ? 1 : 0, 1);
}

/**
 * Whether every objective holds right now, counted for real (a villager's
 * arrival, 6.11). Nothing is lenient here.
 */
export function objectivesHold(draft: Draft, objectives: readonly Objective[]): boolean {
  const check: Check = { draft, census: new Census(draft), slow: true, lenient: false };
  return objectives.every((objective) => measure(check, objective, undefined).met);
}

/**
 * Whether objectives hold for one character, counted as a story step counts
 * them (6.4): a license's needs (5.5) and a lifetime milestone.
 */
export function holdsFor(draft: Draft, player: Player, objectives: readonly Objective[]): boolean {
  const check: Check = { draft, census: new Census(draft), slow: true, lenient: false, player };
  return objectives.every((objective) => measure(check, objective, undefined).met);
}

/**
 * How far one character is with a step of a villager's story (6.4): world
 * counts as the world has them, "hold this" in their own bag, hearts their own.
 */
export function chainProgress(
  draft: Draft,
  player: Player,
  step: ChainStepDef,
): { progress: number[]; ready: boolean } {
  const check: Check = { draft, census: new Census(draft), slow: true, lenient: false, player };
  const marks = step.objectives.map((objective) => measure(check, objective, undefined));
  return { progress: marks.map((mark) => mark.value), ready: marks.every((mark) => mark.met) };
}

/** A record with one key left out. */
function without<T>(record: Readonly<Record<string, T>>, key: string): Record<string, T> {
  return Object.fromEntries(Object.entries(record).filter(([other]) => other !== key));
}

function sameNumbers(a: readonly number[], b: readonly number[]): boolean {
  return a.length === b.length && a.every((value, index) => value === b[index]);
}

/** True when a quest that is still open asks for something only the slow count finds. */
function wantsCensus(draft: Draft): boolean {
  const slow = (objective: Objective): boolean =>
    "any" in objective
      ? objective.any.some(slow)
      : "tiles" in objective ||
        "plots" in objective ||
        "freeHomes" in objective ||
        ("standing" in objective && objective.perPlayer === true);
  return draft.lookups.quests.some(
    (quest) => draft.progress[quest.id] !== undefined && quest.objectives.some(slow),
  );
}

/**
 * Looks at every open quest and completes the ones whose objectives hold.
 * Runs at the end of a step, and only when the step changed something a quest
 * can depend on. A quest that completed stays complete (6.7).
 */
export function settleAlmanac(draft: Draft): void {
  const quests = draft.lookups.quests;
  if (quests.length === 0) return;
  const censusTick = draft.ticked && draft.tick % ticks(draft.balance.almanac.censusEverySec) === 0;
  const slow = censusTick && wantsCensus(draft);
  if (!slow && !draft.almanacDirty && !draft.out.some((event) => TOUCHES.has(event.type))) return;

  const lenient = draft.flags[CATCH_UP_FLAG] === true && draft.players.size > 0;
  const check: Check = { draft, census: new Census(draft), slow, lenient };
  const done: string[] = [];
  let changed: Readonly<Record<string, readonly number[]>> = {};
  const flags: string[] = [];

  const complete = (quest: QuestDef): void => {
    draft.quests = { ...draft.quests, [quest.id]: { doneOnDay: 1 } };
    draft.progress = without(draft.progress, quest.id);
    changed = without(changed, quest.id);
    done.push(quest.id);
    // A quest's flags are set when it completes, not when someone claims it.
    for (const flag of quest.rewards.flags ?? []) {
      if (draft.flags[flag]) continue;
      draft.flags = { ...draft.flags, [flag]: true };
      flags.push(flag);
    }
  };

  // Completing a quest can open others, which may hold already: go round until nothing moves.
  for (let moved = true; moved;) {
    moved = false;
    for (const quest of quests) {
      if (draft.quests[quest.id]) continue;
      if (!quest.needs.every((need) => draft.quests[need])) continue;
      if (quest.opensWith !== undefined && draft.flags[quest.opensWith] !== true) continue;
      const before = draft.progress[quest.id];
      const marks = quest.objectives.map((objective, index) =>
        measure(check, objective, before?.[index]),
      );
      if (marks.every((mark) => mark.met)) {
        complete(quest);
        moved = true;
        continue;
      }
      const now = marks.map((mark) => mark.value);
      if (before && sameNumbers(before, now)) continue;
      draft.progress = { ...draft.progress, [quest.id]: now };
      changed = { ...changed, [quest.id]: now };
    }
  }

  if (lenient) draft.flags = without(draft.flags, CATCH_UP_FLAG);
  if (flags.length > 0) draft.out.push({ type: "flags", set: flags });
  if (done.length > 0 || Object.keys(changed).length > 0) {
    draft.out.push({ type: "quests", done, progress: changed });
  }
}

/**
 * Marks quests done, and every quest they need first, without looking at
 * their objectives. Their flags are set as when they complete, and any
 * `extraFlags`. Only for a prepared island (the dev hooks of acceptance
 * tests 89 and 141).
 */
export function finishQuests(
  draft: Draft,
  ids: readonly string[],
  extraFlags: readonly string[] = [],
): void {
  const done: string[] = [];
  const flags: string[] = [];
  const finish = (id: string): void => {
    const quest = draft.lookups.quest(id);
    if (!quest || draft.quests[id]) return;
    for (const need of quest.needs) finish(need);
    draft.quests = { ...draft.quests, [id]: { doneOnDay: draft.clock.day } };
    draft.progress = without(draft.progress, id);
    done.push(id);
    for (const flag of quest.rewards.flags ?? []) {
      if (draft.flags[flag]) continue;
      draft.flags = { ...draft.flags, [flag]: true };
      flags.push(flag);
    }
  };
  for (const id of ids) finish(id);
  for (const flag of extraFlags) {
    if (draft.flags[flag]) continue;
    draft.flags = { ...draft.flags, [flag]: true };
    flags.push(flag);
  }
  if (flags.length > 0) draft.out.push({ type: "flags", set: flags });
  if (done.length > 0) draft.out.push({ type: "quests", done, progress: {} });
  draft.almanacDirty = true;
}

/** A member takes a completed quest's rewards, once (6.7). */
export function claimQuest(draft: Draft, player: Player, questId: string): GameReject | undefined {
  const quest = draft.lookups.quest(questId);
  if (!quest) return "wrong_target";
  if (!draft.quests[quest.id]) return "not_done";
  if (player.claimed.includes(quest.id)) return "already_claimed";
  const stacks = (quest.rewards.items ?? []).flatMap((reward) =>
    draft.stacksOf(reward.item, reward.count),
  );
  // All of it must fit: a reward never falls on the ground.
  const added = addStacks(player.inventory, stacks, draft.lookups.item);
  if (added.left.length > 0) return "inventory_full";
  draft.setPlayer({
    ...player,
    inventory: added.slots,
    claimed: [...player.claimed, quest.id],
    pins: player.pins.filter((pin) => pin !== quest.id),
  });
  if (added.slots !== player.inventory) {
    draft.out.push({ type: "inventory", profileId: player.profileId });
  }
  draft.out.push({ type: "almanac", profileId: player.profileId });
  return undefined;
}

/**
 * A member takes every completed quest's rewards at once (issue 174), in
 * the Almanac's order. A quest whose rewards do not fit in the bag waits,
 * unclaimed, and the rest are still taken, so nothing is ever lost. Refused
 * only when nothing could be taken.
 */
export function claimAllQuests(draft: Draft, player: Player): GameReject | undefined {
  let claimed = 0;
  let waiting = 0;
  for (const quest of draft.lookups.quests) {
    const now = draft.player(player.profileId) ?? player;
    if (!draft.quests[quest.id] || now.claimed.includes(quest.id)) continue;
    const reject = claimQuest(draft, now, quest.id);
    if (reject === undefined) claimed++;
    else if (reject === "inventory_full") waiting++;
  }
  if (claimed === 0) return waiting > 0 ? "inventory_full" : "not_done";
  draft.out.push({ type: "claimed", profileId: player.profileId, quests: claimed, waiting });
  return undefined;
}

/**
 * Pins several quests at once (issue 175): each one not pinned yet, in the
 * order given, while there is room under the pin cap. The rest are left.
 */
export function pinQuests(
  draft: Draft,
  player: Player,
  questIds: readonly string[],
): GameReject | undefined {
  const pins = [...player.pins];
  for (const id of questIds) {
    if (pins.length >= draft.balance.almanac.pins) break;
    if (!draft.lookups.quest(id) || pins.includes(id)) continue;
    pins.push(id);
  }
  if (pins.length === player.pins.length)
    return player.pins.length > 0 ? "not_allowed" : "wrong_target";
  draft.setPlayer({ ...player, pins });
  draft.out.push({ type: "almanac", profileId: player.profileId });
  return undefined;
}

/** Pins a quest to a character's HUD, or takes the pin off. */
export function pinQuest(
  draft: Draft,
  player: Player,
  questId: string,
  pinned: boolean,
): GameReject | undefined {
  if (!draft.lookups.quest(questId)) return "wrong_target";
  const has = player.pins.includes(questId);
  if (has === pinned) return undefined;
  if (pinned && player.pins.length >= draft.balance.almanac.pins) return "not_allowed";
  const pins = pinned ? [...player.pins, questId] : player.pins.filter((pin) => pin !== questId);
  draft.setPlayer({ ...player, pins });
  draft.out.push({ type: "almanac", profileId: player.profileId });
  return undefined;
}

/**
 * Eats food (v0.3, 6.1), or opens a satchel (6.8): each pick takes one entry by weight, rolled with the
 * world's generator. What comes out goes to the bag or falls at the feet.
 */
export function useItem(draft: Draft, player: Player, slot: number): GameReject | undefined {
  if (!Number.isInteger(slot) || slot < 0 || slot >= player.inventory.length) return "not_allowed";
  // Food is eaten (v0.3, 6.1).
  if (isEdible(draft, player, slot)) return eat(draft, player, slot);
  const held = player.inventory[slot];
  const use = held ? draft.lookups.item(held.item)?.use : undefined;
  if (use?.kind === "backpack") return wearBackpack(draft, player, slot);
  // A charm pouch is taken up for good (v0.9, 5.2).
  if (use?.kind === "pouch") return takePouch(draft, player, slot);
  // A brew is drunk or thrown (v0.7, 5.4).
  if (use?.kind === "brew") return useBrew(draft, player, slot);
  // A star chart teaches the constellation copied onto it (v0.9, D-357).
  if (held?.item === "item.star_chart") return readStarChart(draft, player, slot);
  // A glyph scroll is read and its glyph learned (v0.9, 5.4).
  if (held && glyphOfScroll(held.item)) return learnGlyph(draft, player, slot);
  const zone = draft.zone(player.zoneId);
  // The Seed Sling fires (5.12).
  if (use?.kind === "sling" && held && zone) return slingShot(draft, player, zone, held.item, use);
  // The Ember Lantern's flame (5.12).
  if (use?.kind === "lantern" && zone) return lanternShot(draft, player, zone, use);
  // A treasure map is read on its island (D-186).
  if (use?.kind === "calling_tool" && use.tool === "bell" && zone)
    return ringBell(draft, player, zone);
  if (use?.kind === "treasure_map") return readMap(draft, player, slot, use.island);
  // A Shared Note is read, and kept (v0.7, 5.6).
  if (use?.kind === "note") return readNote(draft, player, slot);
  // A chart of a sky region is read: its islands show in the clouds (v0.5, 5.5).
  if (use?.kind === "chart") {
    const flag = `charted.${use.region}`;
    if (draft.flags[flag]) return "already_claimed";
    const taken = takeFromSlot(player.inventory, slot, 1);
    if (!taken) return "missing_items";
    draft.setPlayer({ ...player, inventory: taken.slots });
    draft.out.push({ type: "inventory", profileId: player.profileId });
    draft.flags = { ...draft.flags, [flag]: true };
    draft.almanacDirty = true;
    return undefined;
  }
  if ((use?.kind !== "open" && use?.kind !== "pod") || !zone) return "wrong_target";
  const taken = takeFromSlot(player.inventory, slot, 1);
  if (!taken) return "missing_items";
  const emptied = { ...player, inventory: taken.slots };
  draft.setPlayer(emptied);
  draft.out.push({ type: "inventory", profileId: player.profileId });
  if (use.kind === "pod") {
    openPod(draft, emptied, zone);
    return undefined;
  }

  // Seeds of something the world has not harvested yet, while there is such a thing.
  const fresh = use.unseenSeeds ? unseenSeeds(draft) : [];
  const entries = [
    ...use.table.entries,
    ...(use.unseenSeeds && fresh.length > 0
      ? [
          {
            item: "",
            min: use.unseenSeeds.count,
            max: use.unseenSeeds.count,
            weight: use.unseenSeeds.weight,
          },
        ]
      : []),
  ];
  const total = entries.reduce((sum, entry) => sum + entry.weight, 0);
  for (let pick = 0; pick < use.picks; pick++) {
    let at = draft.rng.next() * total;
    const entry = entries.find((one) => (at -= one.weight) < 0) ?? entries[entries.length - 1];
    if (!entry) continue;
    const count = entry.min === entry.max ? entry.min : draft.rng.int(entry.min, entry.max);
    const item = entry.item === "" ? fresh[draft.rng.int(0, fresh.length - 1)] : entry.item;
    if (item) draft.give(player.profileId, draft.stacksOf(item, count));
  }
  return undefined;
}

/** Seeds of crops and flowers nobody in this world has harvested ripe yet. */
function unseenSeeds(draft: Draft): string[] {
  const seen = draft.seen["harvested"] ?? [];
  return draft.lookups.items.flatMap((item) => {
    const placed = item.places ? draft.lookups.tileEntityDef(item.places) : undefined;
    const growable = placed?.components.find((component) => component.kind === "growable");
    const species =
      growable?.kind === "growable" ? draft.lookups.species(growable.species) : undefined;
    return species && species.kind !== "tree" && !seen.includes(species.id) ? [item.id] : [];
  });
}

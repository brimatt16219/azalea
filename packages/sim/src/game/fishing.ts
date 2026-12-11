import { nightRitualAt } from "./starlight";
import { districtBonus } from "./districts";
import { derbyCaught } from "./festivals";
import { fishOfDayBonus } from "./services";
import { ZONE_LAYERS, type FishDef } from "@azalea/content";
import type { ItemStack } from "../world/tileEntities";
import { useTool } from "./actions";
import { ticks, type Draft, type ZoneDraft } from "./draft";
import { UNTENDED, hourNow, inHours, luckOf, rollStars, starOdds } from "./fields";
import { takeWhere } from "./inventory";
import { addXp, factorOf, seasonOf, skillOf } from "./skills";
import { toolOf } from "./tools";
import type {
  Cell,
  FishPlace,
  FishingNews,
  FishingState,
  GameReject,
  Player,
  ReelPattern,
} from "./state";

/**
 * Fishing (docs/24-milestone-v0.3-spec.md, 6.8). A cast waits for a bite,
 * a hook starts the reel, and taps while the marker is in the zone land the
 * fish. Every hook and tap is judged on the tick it arrives, with the half
 * round trip the host forgives (D-079): what the client says its tick was
 * changes nothing. Nothing is ever lost: a fish that gets away is only a
 * fish that got away, and bait is used up only on a catch.
 */

type Outcome = GameReject | undefined;

const FISHING_SKILL = "skill.fishing";
const RARITIES = ["common", "uncommon", "rare", "legendary"] as const;

/** The rod in a character's hand that can still work, if any. */
function heldRod(draft: Draft, player: Player) {
  const stack = player.inventory[player.selected];
  const item = stack ? draft.lookups.item(stack.item) : undefined;
  if (!stack || !item?.tags.includes("fishing_rod")) return undefined;
  return toolOf(draft.lookups, draft.balance.tools, stack);
}

/** True for a cell with no block in its whole column: the sky past the island's edge. */
function overVoid(zone: ZoneDraft, cell: Cell): boolean {
  for (let z = 0; z < ZONE_LAYERS; z++) {
    if (zone.blockDef(cell.x, cell.y, z)) return false;
  }
  return true;
}

/** Where a cast at a cell lands, or undefined when it is neither water nor sky (6.8). */
export function fishPlaceAt(zone: ZoneDraft, cell: Cell): FishPlace | undefined {
  if (zone.blockDef(cell.x, cell.y, cell.z)?.tags.includes("water")) return "pond";
  return overVoid(zone, cell) ? "cloud" : undefined;
}

/**
 * The fish that bite at a place right now: its season, weather and hour all
 * fit (5.7), and an island's own fish only off that island (v0.5, 5.6).
 */
export function fishHere(draft: Draft, place: FishPlace, island?: string): FishDef[] {
  const season = seasonOf(draft)?.id;
  const hour = hourNow(draft);
  // A region's fish bite in the sky of that region (v0.5, 5.11): home's, or the island's.
  const region = island ? draft.lookups.island(island)?.region : draft.sky.region;
  return draft.lookups.fish.filter(
    (fish) =>
      fish.where.includes(place) &&
      (fish.island === undefined || fish.island === island) &&
      (fish.region === undefined || fish.region === region) &&
      season !== undefined &&
      fish.seasons.includes(season) &&
      (fish.weather === undefined || fish.weather === draft.weather.today) &&
      (fish.hours === undefined || inHours(hour, fish.hours)),
  );
}

/** One fish, weighted by rarity, with the angler's luck added to the rare and legendary. */
function drawFish(
  draft: Draft,
  player: Player,
  place: FishPlace,
  island?: string,
): FishDef | undefined {
  return drawFishWith(draft, place, Math.max(0, luckOf(draft, player)), island);
}

/** One fish at a place, weighted by rarity, with some luck: an angler's, or none for a villager. */
export function drawFishWith(
  draft: Draft,
  place: FishPlace,
  luck: number,
  island?: string,
): FishDef | undefined {
  const here = fishHere(draft, place, island);
  const weights = here.map((fish) => {
    const index = RARITIES.indexOf(fish.rarity);
    const base = draft.balance.fishing.rarityWeights[index] ?? 0;
    return base + (index >= 2 ? luck : 0);
  });
  const total = weights.reduce((sum, weight) => sum + weight, 0);
  let roll = draft.rng.next() * total;
  for (let i = 0; i < here.length; i++) {
    roll -= weights[i] ?? 0;
    if (roll < 0) return here[i];
  }
  return here.at(-1);
}

/** One of the void's finds, by weight (v0.8, 5.12). */
function voidFindOf(draft: Draft): string | null {
  const finds = draft.balance.fishing.voidFinds;
  const total = finds.reduce((sum, find) => sum + find.weight, 0);
  let roll = draft.rng.next() * total;
  for (const find of finds) {
    roll -= find.weight;
    if (roll < 0) return find.item;
  }
  return finds.at(-1)?.item ?? null;
}

/** The most slack a hook or a tap is given: half the round trip allowance (D-079). */
export function maxSlackTicks(draft: Draft): number {
  return ticks(draft.balance.minigame.rttAllowanceMs / 2000);
}

/** How much of the bar counts as a hit for a fish, easy minigames widening it (D-079). */
function zoneWidth(draft: Draft, fishId: string | null, easy: boolean): number {
  const def = fishId ? draft.lookups.fish.find((fish) => fish.id === fishId) : undefined;
  const base = draft.balance.fishing.zoneByDifficulty[(def?.difficulty ?? 1) - 1] ?? 0.2;
  return Math.min(0.9, base * (easy ? draft.balance.minigame.easyMul : 1));
}

/** How the reel marker moves for a fish: its speed and where the zone sits. */
export function reelPattern(draft: Draft, line: FishingState): ReelPattern {
  const rules = draft.balance.fishing;
  const difficulty = line.fish
    ? (draft.lookups.fish.find((f) => f.id === line.fish)?.difficulty ?? 1)
    : 1;
  const width = zoneWidth(draft, line.fish, line.easy);
  return {
    periodTicks: ticks(rules.reelSec[difficulty - 1] ?? 2),
    zoneFrom: line.zoneFrom,
    zoneTo: Math.min(1, line.zoneFrom + width),
    hits: line.hits,
    misses: line.misses,
  };
}

/** Where the marker is, 0 to 1, a number of ticks after the reel began: across and back. */
export function markerAt(pattern: Pick<ReelPattern, "periodTicks">, sinceTicks: number): number {
  const period = Math.max(2, pattern.periodTicks);
  const phase = (((sinceTicks % period) + period) % period) / period;
  return phase < 0.5 ? phase * 2 : 2 - phase * 2;
}

function tell(draft: Draft, profileId: string, news: FishingNews): void {
  draft.out.push({ type: "fishing", profileId, news });
}

function setLine(draft: Draft, player: Player, fishing: FishingState | null): Player {
  const next = { ...player, fishing };
  draft.setPlayer(next);
  return next;
}

/** The line comes in with nothing on it. Nothing is lost. */
export function loseLine(draft: Draft, player: Player): void {
  if (!player.fishing) return;
  setLine(draft, player, null);
  tell(draft, player.profileId, { state: "lost" });
}

/** `cast`: the rod in hand throws its line at a cell of water or of sky (6.8). */
export function cast(draft: Draft, listed: Player, zone: ZoneDraft, cell: Cell): Outcome {
  if (listed.activity) return "busy";
  const rod = heldRod(draft, listed);
  if (!rod) return "no_rod";
  if (rod.durability <= 0) return "worn";
  const rules = draft.balance.fishing;
  const distance = Math.hypot(cell.x + 0.5 - listed.body.x, cell.y + 0.5 - listed.body.y);
  if (distance > rules.castRange) return "too_far";
  const found = fishPlaceAt(zone, cell);
  if (!found) return "no_water";
  // With a void lure in the bag, the sky past the edge is the void at night (v0.8, 5.12).
  const place: FishPlace =
    found === "cloud" &&
    inHours(hourNow(draft), [20, 4]) &&
    listed.inventory.some(
      (stack) => stack !== null && draft.lookups.item(stack.item)?.tags.includes("void_lure"),
    )
      ? "void"
      : found;

  // A new cast ends the old line, and wears the rod like any tool use.
  let player = useTool(draft, listed, listed.selected);
  const day = draft.clock.day;
  const count = player.casts.day === day ? player.casts.count + 1 : 1;
  player = { ...player, casts: { day, count } };

  const voidFind = place === "void" && draft.rng.chance(rules.voidFindChance);
  const junky = voidFind || (count > rules.junkFreeCasts && draft.rng.chance(rules.junkChance));
  const fish = junky ? undefined : drawFish(draft, player, place, zone.island);
  const junk = fish
    ? null
    : place === "void"
      ? voidFindOf(draft)
      : (rules.junk[draft.rng.int(0, rules.junk.length - 1)] ?? null);
  const bait = player.inventory.some(
    (stack) => stack !== null && draft.lookups.item(stack.item)?.tags.includes("bait"),
  );
  const [low, high] = rules.biteSec;
  // A harbor district at the line's spot bites sooner (v0.8, 5.8).
  const harbor =
    (1 - districtBonus(draft, zone, "harbor", cell)) *
    // The Tide's night ritual (v0.9, D-357).
    (nightRitualAt(draft, zone, cell, "tide") ? draft.balance.nightRituals.tide : 1);
  const sec =
    (low + draft.rng.next() * (high - low)) * factorOf(draft, player, "fishingBite") * harbor;
  const fishing: FishingState = {
    state: "waiting",
    at: cell,
    place,
    fish: fish?.id ?? null,
    junk,
    bait,
    biteAtTick: draft.tick + ticks(bait ? sec / 2 : sec),
    hookUntilTick: 0,
    reelStartTick: 0,
    zoneFrom: 0,
    hits: 0,
    misses: 0,
    easy: player.easy,
  };
  setLine(draft, player, fishing);
  tell(draft, player.profileId, { state: "waiting", at: cell });
  return undefined;
}

/** Lands what is on the line: the fish with its stars, or the junk, into the bag. */
function land(draft: Draft, player: Player, line: FishingState): void {
  const def = line.fish ? draft.lookups.fish.find((fish) => fish.id === line.fish) : undefined;
  const itemId = def?.item ?? line.junk;
  setLine(draft, player, null);
  if (!itemId) return;
  let stack: ItemStack | undefined = draft.stacksOf(itemId, 1)[0];
  if (!stack) return;
  let current = draft.player(player.profileId) ?? player;
  if (!def) {
    draft.give(current.profileId, [stack]);
    tell(draft, current.profileId, { state: "caught", item: itemId });
    return;
  }

  // Stars from the angler's Fishing level, as a harvest's from Farming (6.5).
  const level = skillOf(current, FISHING_SKILL).level;
  const bonus = draft.balance.farming.quality.perFarmingLevel * (level - 1);
  const stars = rollStars(draft, starOdds(draft, undefined, bonus, UNTENDED));
  if (draft.lookups.item(itemId)?.hasQuality) stack = { ...stack, inst: { stars } };
  const [min, max] = draft.balance.fishing.sizeCm[def.rarity];
  const size = Math.round(
    (min + draft.rng.next() * (max - min)) * factorOf(draft, current, "fishingSize"),
  );

  // Bait is used up only on a catch.
  if (line.bait) {
    const used = takeWhere(
      current.inventory,
      (id) => draft.lookups.item(id)?.tags.includes("bait") === true,
      1,
    );
    if (used) current = { ...current, inventory: used };
  }
  const best = current.catches[def.id] ?? 0;
  current = {
    ...current,
    catches: size > best ? { ...current.catches, [def.id]: size } : current.catches,
  };
  draft.setPlayer(current);
  draft.out.push({ type: "inventory", profileId: current.profileId });
  draft.give(current.profileId, [stack]);

  draft.count("fished", def.id);
  draft.count("fished_at", line.place);
  if (!(draft.seen["fish"] ?? []).includes(def.id)) {
    draft.see("fish", def.id);
    draft.count("fish_found", def.id);
  }
  addXp(draft, current.profileId, {
    skill: FISHING_SKILL,
    amount: draft.balance.fishing.xpPerDifficulty * def.difficulty,
  });
  tell(draft, current.profileId, { state: "caught", item: itemId, fish: def.id, size });
  // The Fishing Derby counts it while it runs (D-198).
  derbyCaught(
    draft,
    current.profileId,
    size,
    stack.inst && "stars" in stack.inst ? stack.inst.stars : 0,
  );
  // Coral's fish of the day pays a bonus to whoever asked her about it (5.17).
  const after = draft.player(current.profileId);
  if (after) fishOfDayBonus(draft, after, def.id);
}

/** The slack a hook or a tap gets: what the host says, never more than the allowance. */
function slackOf(draft: Draft, slackTicks: number): number {
  if (!Number.isFinite(slackTicks)) return 0;
  return Math.min(maxSlackTicks(draft), Math.max(0, Math.floor(slackTicks)));
}

/**
 * `fishInput`: a hook while it bites starts the reel (junk comes straight
 * up), and a tap while reeling is a hit when the marker was in the zone at
 * any tick from `windowMs` plus the slack before it arrived up to its arrival.
 */
export function fishInput(
  draft: Draft,
  player: Player,
  kind: "hook" | "tap",
  slackTicks: number,
): Outcome {
  const line = player.fishing;
  if (!line) return "no_session";
  const slack = slackOf(draft, slackTicks);

  if (kind === "hook") {
    if (line.state === "reeling") return undefined;
    // Too early or too late: the fish swims off.
    if (line.state === "waiting" || draft.tick > line.hookUntilTick + slack) {
      loseLine(draft, player);
      return undefined;
    }
    if (!line.fish) {
      land(draft, player, line);
      return undefined;
    }
    const width = zoneWidth(draft, line.fish, line.easy);
    const reeling: FishingState = {
      ...line,
      state: "reeling",
      reelStartTick: draft.tick,
      zoneFrom: draft.rng.next() * (1 - width),
    };
    setLine(draft, player, reeling);
    tell(draft, player.profileId, {
      state: "reeling",
      startTick: draft.tick,
      pattern: reelPattern(draft, reeling),
    });
    return undefined;
  }

  if (line.state !== "reeling") return "no_session";
  const pattern = reelPattern(draft, line);
  const { windowMs, easyMul } = draft.balance.minigame;
  const window = ticks(((line.easy ? easyMul : 1) * windowMs) / 1000);
  let hit = false;
  for (let tick = draft.tick - slack - window; tick <= draft.tick && !hit; tick++) {
    if (tick < line.reelStartTick) continue;
    const at = markerAt(pattern, tick - line.reelStartTick);
    hit = at >= pattern.zoneFrom && at <= pattern.zoneTo;
  }
  const rules = draft.balance.fishing;
  const next = { ...line, hits: line.hits + (hit ? 1 : 0), misses: line.misses + (hit ? 0 : 1) };
  if (next.hits >= rules.reelHits) {
    land(draft, player, next);
  } else if (next.misses >= rules.reelMisses) {
    loseLine(draft, player);
  } else {
    setLine(draft, player, next);
    tell(draft, player.profileId, {
      state: "reeling",
      startTick: next.reelStartTick,
      pattern: reelPattern(draft, next),
    });
  }
  return undefined;
}

/** `reelCancel`: the line comes in. */
export function reelCancel(draft: Draft, player: Player): Outcome {
  if (!player.fishing) return "no_session";
  loseLine(draft, player);
  return undefined;
}

/**
 * Lines, once a tick: a fish bites when its time comes and swims off when a
 * hook does not come in time. A line ends when its rod leaves the hand, the
 * angler walks off, or a reel is left too long.
 */
export function fishingTick(draft: Draft): void {
  const rules = draft.balance.fishing;
  for (const player of draft.sortedPlayers()) {
    const line = player.fishing;
    if (!line) continue;
    const far =
      Math.hypot(line.at.x + 0.5 - player.body.x, line.at.y + 0.5 - player.body.y) >
      rules.castRange + 1;
    if (far || !heldRod(draft, player) || player.lying) {
      loseLine(draft, player);
    } else if (line.state === "waiting" && draft.tick >= line.biteAtTick) {
      setLine(draft, player, {
        ...line,
        state: "bite",
        hookUntilTick:
          draft.tick +
          ticks(rules.hookWindowSec * (line.easy ? draft.balance.minigame.easyMul : 1)),
      });
      tell(draft, player.profileId, { state: "bite" });
    } else if (line.state === "bite" && draft.tick > line.hookUntilTick + maxSlackTicks(draft)) {
      loseLine(draft, player);
    } else if (
      line.state === "reeling" &&
      draft.tick > line.reelStartTick + ticks(draft.balance.minigame.timeoutSec)
    ) {
      loseLine(draft, player);
    }
  }
}

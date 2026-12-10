import { BUGS, type BugDef, type BugPlace } from "@azalea/content";
import { createRng, type Rng } from "../rng";
import { ZONE_LAYERS } from "../world/grid";
import { componentOf, ticks, type Draft, type ZoneDraft } from "./draft";
import { addXp, isNight, seasonOf, skillOf, statOf } from "./skills";
import type { Bug, Cell, GameReject, Player } from "./state";

type Outcome = GameReject | undefined;

/**
 * Bugs (docs/29-milestone-v0.8-spec.md, 5.11, call 41, D-309). A zone with
 * players brings bugs out near them every few seconds, by season, hour,
 * weather, region and island, each on the kind of place it lives. A bug
 * stays out a minute or two and is never saved: a zone that freezes lets
 * them all go. The bug net catches one in reach, more surely the calmer the
 * bug and the better the catcher forages; a miss only makes it hop away.
 */

/** Where a zone brings bugs out: home, the biome islands and the drifting islands, never a dungeon. */
function hasBugs(zone: ZoneDraft): boolean {
  if (zone.eddy || zone.voyage) return false;
  return zone.dungeon === undefined || zone.island !== undefined;
}

/** The kind of place the top of a column is, and the height a bug sits at. */
function placeAt(
  draft: Draft,
  zone: ZoneDraft,
  x: number,
  y: number,
): { place: BugPlace; h: number } | null {
  for (let z = ZONE_LAYERS - 1; z >= 0; z--) {
    const entity = zone.entity(x, y, z);
    if (entity) {
      const growable = componentOf(zone.entityDef(entity), "growable");
      const species = growable ? draft.lookups.species(growable.species) : undefined;
      if (species?.kind === "flower") return { place: "flower", h: 2 * z + 1 };
      return null;
    }
    const block = zone.blockDef(x, y, z);
    if (!block) continue;
    const tags = block.tags ?? [];
    const h = 2 * z + 2;
    if (tags.includes("water")) return { place: "water", h };
    if (tags.includes("leaves") || tags.includes("log")) return { place: "tree", h };
    if (tags.includes("stone") || block.id === "block.stone") return { place: "rock", h };
    if (tags.includes("soil") || tags.includes("sand") || tags.includes("dungeon")) {
      return { place: "ground", h };
    }
    return null;
  }
  return null;
}

/** The bugs that may come out in this zone right now, wherever they live. */
export function bugsHere(draft: Draft, zone: ZoneDraft): BugDef[] {
  const season = seasonOf(draft)?.id;
  const night = isNight(draft);
  const region = zone.island
    ? draft.lookups.island(zone.island)?.region
    : zone.drift
      ? draft.drifting.find((drift) => drift.id === zone.drift)?.region
      : draft.sky.region;
  return BUGS.filter(
    (bug) =>
      (bug.seasons === undefined || (season !== undefined && bug.seasons.includes(season))) &&
      (bug.time === undefined || (bug.time === "night") === night) &&
      (bug.weather === undefined || bug.weather === draft.weather.today) &&
      (bug.region === undefined || bug.region === region) &&
      (bug.island === undefined || bug.island === zone.island) &&
      // A bug of the home skies' seasons is a home bug: not on the islands.
      (bug.seasons === undefined || zone.island === undefined),
  );
}

/** One bug for a place, weighted by rarity, or none when nothing lives there now. */
function drawBug(
  draft: Draft,
  rng: Rng,
  here: readonly BugDef[],
  place: BugPlace,
): BugDef | undefined {
  const fits = here.filter((bug) => bug.where === place || bug.where === "air");
  if (fits.length === 0) return undefined;
  const { weights } = draft.balance.bugs;
  const total = fits.reduce((sum, bug) => sum + weights[bug.rarity], 0);
  let roll = rng.next() * total;
  for (const bug of fits) {
    roll -= weights[bug.rarity];
    if (roll < 0) return bug;
  }
  return fits[fits.length - 1];
}

const hashOf = (text: string): number => {
  let hash = 2166136261;
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
};

/** Each tick: bugs whose time is up go, and every few seconds new ones come out near players. */
export function bugsTick(draft: Draft): void {
  const { bugs: rules } = draft.balance;
  const spawning = draft.tick % ticks(rules.spawnSec) === 0;
  for (const zoneId of draft.liveZoneIds()) {
    const zone = draft.zone(zoneId);
    if (!zone) continue;
    const kept = zone.bugs.filter((bug) => bug.untilTick > draft.tick);
    if (kept.length !== zone.bugs.length) zone.setBugs(kept);
    if (!spawning || !hasBugs(zone)) continue;
    const players = draft.sortedPlayers(zoneId);
    if (players.length === 0) continue;
    const here = bugsHere(draft, zone);
    if (here.length === 0) continue;
    // Drawn from the zone and the tick, never the world's dice, so no other roll moves (as D-120).
    const rng = createRng(hashOf(`${zoneId}:${draft.tick}`));
    const bugs = [...zone.bugs];
    let nextId = zone.nextBugId;
    for (const player of players) {
      const near = bugs.filter(
        (bug) => Math.hypot(bug.x - player.body.x, bug.y - player.body.y) <= rules.radius,
      ).length;
      if (near >= rules.perPlayer) continue;
      for (let i = 0; i < rules.tries; i++) {
        const x = Math.floor(player.body.x + rng.int(-rules.radius, rules.radius));
        const y = Math.floor(player.body.y + rng.int(-rules.radius, rules.radius));
        const { bounds } = zone;
        if (x < bounds.minX || y < bounds.minY || x > bounds.maxX || y > bounds.maxY) continue;
        if (Math.hypot(x + 0.5 - player.body.x, y + 0.5 - player.body.y) > rules.radius) continue;
        if (bugs.some((bug) => Math.floor(bug.x) === x && Math.floor(bug.y) === y)) continue;
        const at = placeAt(draft, zone, x, y);
        if (!at) continue;
        const def = drawBug(draft, rng, here, at.place);
        if (!def) continue;
        const [low, high] = rules.lifeSec;
        bugs.push({
          id: nextId++,
          def: def.id,
          x: x + 0.5,
          y: y + 0.5,
          h: at.h + (def.where === "air" ? 2 : 0),
          untilTick: draft.tick + ticks(low) + rng.int(0, ticks(high - low)),
        });
        break;
      }
    }
    if (bugs.length !== zone.bugs.length) {
      zone.setBugs(bugs);
      zone.nextBugId = nextId;
    }
  }
}

/** A frozen zone lets its bugs go (D-110): they are never saved. */
export function releaseBugs(zone: ZoneDraft): void {
  if (zone.bugs.length > 0) zone.setBugs([]);
}

/** The chance a swing of the net catches a bug, 5 percent at the least. */
export function catchChance(draft: Draft, player: Player, def: BugDef): number {
  const { bugs: rules } = draft.balance;
  const calm = statOf(draft, player, ["bugSkittish"]);
  const skittish = (def.skittish * rules.skittishStep + calm.add) * calm.mul;
  const foraging = skillOf(player, "skill.foraging").level * rules.foragingStep;
  return Math.max(0.05, Math.min(1, 1 - skittish + foraging));
}

/**
 * `catch`: the bug net in hand swung at a cell. The nearest bug within a
 * tile of it, and within the net's reach, is caught into the bag or hops away.
 */
export function catchBug(draft: Draft, player: Player, zone: ZoneDraft, cell: Cell): Outcome {
  const held = player.inventory[player.selected];
  if (!held || !draft.lookups.item(held.item)?.tags.includes("bug_net")) return "not_allowed";
  const { bugs: rules } = draft.balance;
  const aim = { x: cell.x + 0.5, y: cell.y + 0.5 };
  const bug = zone.bugs
    .filter((one) => Math.hypot(one.x - aim.x, one.y - aim.y) <= 1.5)
    .sort(
      (a, b) =>
        Math.hypot(a.x - aim.x, a.y - aim.y) - Math.hypot(b.x - aim.x, b.y - aim.y) || a.id - b.id,
    )[0];
  if (!bug) return "wrong_target";
  if (Math.hypot(bug.x - player.body.x, bug.y - player.body.y) > rules.reach + 0.5) {
    return "too_far";
  }
  const def = BUGS.find((one) => one.id === bug.def);
  if (!def) return "wrong_target";
  if (draft.rng.chance(catchChance(draft, player, def))) {
    zone.setBugs(zone.bugs.filter((one) => one.id !== bug.id));
    draft.give(player.profileId, [{ item: def.item, count: 1 }]);
    addXp(draft, player.profileId, {
      skill: "skill.foraging",
      amount: rules.xp[def.rarity],
    });
    draft.count("bugs_caught", def.id);
    draft.out.push({ type: "bug", profileId: player.profileId, bug: def.id, caught: true });
    return undefined;
  }
  // A miss: the bug hops away from the net, staying in the zone.
  const away = Math.atan2(bug.y - player.body.y, bug.x - player.body.x);
  const { bounds } = zone;
  const moved: Bug = {
    ...bug,
    x: Math.min(
      bounds.maxX + 0.5,
      Math.max(bounds.minX + 0.5, bug.x + Math.cos(away) * rules.missHop),
    ),
    y: Math.min(
      bounds.maxY + 0.5,
      Math.max(bounds.minY + 0.5, bug.y + Math.sin(away) * rules.missHop),
    ),
  };
  zone.setBugs(zone.bugs.map((one) => (one.id === bug.id ? moved : one)));
  draft.out.push({ type: "bug", profileId: player.profileId, bug: def.id, caught: false });
  return undefined;
}

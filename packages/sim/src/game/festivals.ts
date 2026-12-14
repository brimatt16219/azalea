import { districtLevelAt } from "./districts";
import type { TileEntity } from "../world/tileEntities";
import { HOME_ZONE, starfallList, type FestivalDef, type RecipeDef } from "@azalea/content";
import { createTileEntity, type YearScroll } from "../world/tileEntities";
import { forEachBlock } from "../world/grid";
import type { ItemStack } from "../world/tileEntities";
import { componentOf, ticks, type Draft, type ZoneDraft } from "./draft";
import { credit } from "./economy";
import { hold } from "./days";
import { befriend, hourOf } from "./friendship";
import { roomComfort } from "./home";
import { conditionHolds, seasonOf } from "./skills";
import type { FestivalPlace, GameReject, IslandRating, Player, RatingPart } from "./state";

type Outcome = GameReject | undefined;
import { happinessOf, villagerCap } from "./villagers";

/**
 * Festivals, the island rating and the sky caravan (docs/25-milestone-v0.4-spec.md,
 * 5.4, 5.14, 6.12 and 6.14, D-140). A festival's state is made at 6:00 on its
 * day and judged on the hour, so a day the world sleeps or stays empty through
 * misses it with nothing lost (acceptance 188). The rating is worked out at
 * 6:00, and the caravan docks then on its days.
 */

/** A number from a text, the same each time: where pods lie, what the caravan brings. */
function hashOf(text: string): number {
  let hash = 2166136261;
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

/** The day of the season, from 1. */
export function dayOfSeason(draft: Draft): number {
  return ((draft.clock.day - 1) % draft.balance.time.daysPerSeason) + 1;
}

function festivalDef(draft: Draft, id: string): FestivalDef | undefined {
  return draft.lookups.festivals.find((one) => one.id === id);
}

/** The festival on right now, inside its hours, if any. */
export function festivalNow(draft: Draft): FestivalDef | undefined {
  const state = draft.festival;
  const def = state ? festivalDef(draft, state.id) : undefined;
  if (!def) return undefined;
  const hour = hourOf(draft);
  return hour >= def.from && hour < def.to ? def : undefined;
}

/** How much a rival's score grows with each friend online past the first (5.14). */
function rivalMul(draft: Draft): number {
  const rules = draft.balance.festival;
  const online = Math.max(1, draft.sortedPlayers().length);
  return Math.min(rules.rivalMax, 1 + rules.rivalPerPlayer * (online - 1));
}

// The day of a festival

/**
 * At 6:00 (6.12): a festival left from yesterday closes with nothing judged,
 * and today's festival, if its flag is set, is made.
 */
export function festivalsMorning(draft: Draft): void {
  if (draft.festival) closeFestival(draft, false);
  const season = seasonOf(draft)?.id;
  const day = dayOfSeason(draft);
  const def = draft.lookups.festivals.find(
    (one) => one.season === season && one.day === day && draft.flags[one.opensWith] === true,
  );
  if (!def) return;
  draft.festival = { id: def.id, day: draft.clock.day, joined: [], done: [], hunt: null };
  draft.out.push({ type: "festival" });
}

/**
 * On every hour of play (never in a catch-up): whoever is on the island joins,
 * the games whose hour has come are played, and at the end of its hours the
 * festival closes with friendship for everyone who came.
 */
export function festivalHour(draft: Draft): void {
  const state = draft.festival;
  const def = state ? festivalDef(draft, state.id) : undefined;
  if (!state || !def) return;
  const hour = hourOf(draft);
  if (hour < def.from) return;
  if (hour >= def.to) {
    closeFestival(draft, true);
    return;
  }
  const here = draft.sortedPlayers().map((one) => one.profileId);
  const joined = [...new Set([...state.joined, ...here])];
  // The world counts a festival once, the first hour anyone is there (the stories count it).
  if (state.joined.length === 0 && joined.length > 0) draft.count("festival", def.id);
  draft.festival = { ...state, joined };
  def.games.forEach((game, index) => {
    if (game.at > hour || draft.festival?.done.includes(index)) return;
    const now = draft.festival;
    if (!now) return;
    draft.festival = { ...now, done: [...now.done, index] };
    if (game.kind === "seed_hunt") startHunt(draft, def, index);
    else if (game.kind === "kite") startKites(draft, def, index);
    else if (game.kind === "derby") startDerby(draft, index);
    else if (game.kind === "trace") startTimed(draft, index, draft.balance.festival.starfall.sec);
    else if (game.kind === "maze") startMaze(draft, def, index);
    else if (game.kind === "grange") judge(draft, def, index, grangeScores(draft));
    else judge(draft, def, index, cookoffScores(draft));
  });
  draft.out.push({ type: "festival" });
}

/** Ends the festival: the hunt's pods are taken away, and a festival that ran gives its friendship. */
function closeFestival(draft: Draft, ran: boolean): void {
  const state = draft.festival;
  if (!state) return;
  if (state.hunt) clearPods(draft);
  clearMaze(draft);
  // Everyone who came and is here takes home the festival's keepsake (Starfall's scroll, 5.10).
  const def = festivalDef(draft, state.id);
  if (ran && def?.keepsake) {
    const year = yearOf(draft);
    for (const profileId of state.joined) {
      if (!draft.player(profileId)) continue;
      draft.give(profileId, [{ item: def.keepsake, count: 1, inst: { year } }]);
    }
  }
  if (ran) {
    const by = draft.balance.festival.friendship;
    const housed = Object.entries(draft.villagers).filter(([, one]) => one.home);
    for (const profileId of state.joined) {
      for (const [id] of housed) befriend(draft, profileId, id, by);
    }
  }
  draft.festival = null;
  draft.out.push({ type: "festival" });
}

// The seed hunt (5.14)

/** Ground the seed hunt hides pods on: grass, dirt and sand, never a floor, a roof or farmland. */
const GROUND = ["soil", "sand"];

/** The cells the seed hunt may hide a pod in: on top of open ground, under the open sky, with nothing standing there. */
export function huntCells(draft: Draft, zone: ZoneDraft): { x: number; y: number; z: number }[] {
  const table = draft.lookups.blockTable;
  const { minX, minY, maxX, maxY } = zone.bounds;
  const tops = new Map<string, { x: number; y: number; z: number; block: number }>();
  forEachBlock(zone.grid, (x, y, z, block) => {
    if (x < minX || x > maxX || y < minY || y > maxY) return;
    const key = `${x},${y}`;
    const top = tops.get(key);
    if (!top || z > top.z) tops.set(key, { x, y, z, block });
  });
  const cells: { x: number; y: number; z: number }[] = [];
  for (const top of tops.values()) {
    const def = table.defOf(top.block);
    if (!def?.walkableTop || !GROUND.some((tag) => def.tags.includes(tag))) continue;
    if (zone.entity(top.x, top.y, top.z + 1)) continue;
    cells.push({ x: top.x, y: top.y, z: top.z + 1 });
  }
  return cells.sort((a, b) => a.y - b.y || a.x - b.x);
}

/**
 * Hides a game's pods as drops anyone at the festival can pick up (6.12), on
 * ground picked by a hash of the day, near a spot when one is given (the kite
 * course's rings around the plaza, D-198), and starts its time.
 */
function hidePods(
  draft: Draft,
  def: FestivalDef,
  index: number,
  count: number,
  sec: number,
  near?: { x: number; y: number; radius: number },
): void {
  const game = def.games[index];
  const zone = draft.zone(HOME_ZONE);
  const state = draft.festival;
  if (!game?.pod || !zone || !state) return;
  const rules = draft.balance.festival;
  const cells = huntCells(draft, zone)
    .filter((cell) => !near || Math.hypot(cell.x - near.x, cell.y - near.y) <= near.radius)
    .map((cell) => ({ cell, at: hashOf(`${def.id}:${draft.clock.day}:${cell.x},${cell.y}`) }))
    .sort((a, b) => a.at - b.at)
    .map(({ cell }) => cell);
  const chosen: { x: number; y: number; z: number }[] = [];
  // Spread out first, then closer together if the island is small.
  for (const spacing of [rules.hunt.spacing, 0]) {
    for (const cell of cells) {
      if (chosen.length >= count) break;
      if (chosen.includes(cell)) continue;
      if (chosen.some((one) => Math.hypot(one.x - cell.x, one.y - cell.y) < spacing)) continue;
      chosen.push(cell);
    }
  }
  for (const cell of chosen) {
    zone.spawnDrop({ item: game.pod, count: 1 }, cell.x + 0.5, cell.y + 0.5, 2 * cell.z);
  }
  const endsAtTick = draft.tick + ticks(sec);
  draft.festival = { ...state, hunt: { game: index, endsAtTick, found: {} } };
}

/** At its hour the hunt hides its pods (6.12). */
function startHunt(draft: Draft, def: FestivalDef, index: number): void {
  const rules = draft.balance.festival;
  hidePods(draft, def, index, rules.seedPods, rules.seedHuntSec);
}

/**
 * The kite course (D-198): its rings lie around the plaza, and everyone on the
 * island is loaned a glider for as long as the course runs.
 */
function startKites(draft: Draft, def: FestivalDef, index: number): void {
  const rules = draft.balance.festival.kite;
  const zone = draft.zone(HOME_ZONE);
  if (!zone) return;
  const spawn = zone.view.spawn;
  const near = { x: Math.floor(spawn.x), y: Math.floor(spawn.y), radius: rules.radius };
  hidePods(draft, def, index, rules.rings, rules.sec, near);
  const until = draft.tick + ticks(rules.sec);
  for (const player of draft.sortedPlayers()) {
    if (player.zoneId === HOME_ZONE) hold(draft, player, "modifier.kite_glider", until);
  }
}

/** The Fishing Derby (D-198): its time starts, and fish caught in it count. */
function startDerby(draft: Draft, index: number): void {
  const state = draft.festival;
  if (!state) return;
  const endsAtTick = draft.tick + ticks(draft.balance.festival.derby.sec);
  draft.festival = { ...state, hunt: { game: index, endsAtTick, found: {} } };
}

/** A timed game starts its clock (Starfall's trace contest, v0.9 5.10). */
function startTimed(draft: Draft, index: number, sec: number): void {
  const state = draft.festival;
  if (!state) return;
  draft.festival = {
    ...state,
    hunt: { game: index, endsAtTick: draft.tick + ticks(sec), found: {} },
  };
}

/** The game running now, if it is of this kind. */
function runningGame(draft: Draft, kind: string): number | undefined {
  const state = draft.festival;
  const def = state ? festivalDef(draft, state.id) : undefined;
  const hunt = state?.hunt;
  if (!def || !hunt || draft.tick >= hunt.endsAtTick) return undefined;
  return def.games[hunt.game]?.kind === kind ? hunt.game : undefined;
}

/**
 * Starfall's trace contest (v0.9, 5.10): while it runs, the constellations of
 * the day's list can be traced by anyone with no glass and whatever is up.
 */
export function contestOpen(draft: Draft, constellation: string): boolean {
  return (
    runningGame(draft, "trace") !== undefined &&
    starfallList(draft.clock.day).includes(constellation)
  );
}

/** A constellation of the list traced in the contest scores once for its tracer (5.10). */
export function contestTraced(draft: Draft, profileId: string, constellation: string): void {
  const state = draft.festival;
  const hunt = state?.hunt;
  if (!state || !hunt || !contestOpen(draft, constellation)) return;
  const key = `starfall:${profileId}:${constellation}`;
  if ((draft.daily[key] ?? 0) > 0) return;
  draft.daily = { ...draft.daily, [key]: 1 };
  const rules = draft.balance.festival.starfall;
  const list = starfallList(draft.clock.day);
  const done = list.filter((one) => (draft.daily[`starfall:${profileId}:${one}`] ?? 0) > 0);
  let points = rules.perTrace;
  // Every one of the list traced: each second left is worth a little more.
  if (done.length === list.length) {
    points += rules.perSecondLeft * Math.floor((hunt.endsAtTick - draft.tick) / ticks(1));
  }
  const found = { ...hunt.found, [profileId]: (hunt.found[profileId] ?? 0) + points };
  draft.festival = { ...state, hunt: { ...hunt, found } };
  draft.tally("starfall_traces");
  draft.out.push({ type: "festival" });
}

/** A small seeded generator for the maze, from a hash of the day (never the world's dice). */
function mazeRandom(seed: number): () => number {
  let x = seed >>> 0 || 1;
  return () => {
    x ^= x << 13;
    x ^= x >>> 17;
    x ^= x << 5;
    return (x >>> 0) / 4294967296;
  };
}

const STEPS = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
] as const;

/** The walls of a maze of `n` by `n` rooms, `2n + 1` tiles a side: true is a wall. */
export function mazeWalls(n: number, seed: number): boolean[][] {
  const side = 2 * n + 1;
  const walls = Array.from({ length: side }, () => Array.from({ length: side }, () => true));
  const open = (x: number, y: number) => {
    const row = walls[y];
    if (row) row[x] = false;
  };
  const random = mazeRandom(seed);
  const seen = new Set<string>(["0,0"]);
  const stack: [number, number][] = [[0, 0]];
  open(1, 1);
  for (let top = stack.at(-1); top; top = stack.at(-1)) {
    const [cx, cy] = top;
    const next = STEPS.map(([dx, dy]) => [cx + dx, cy + dy] as [number, number]).filter(
      ([x, y]) => x >= 0 && y >= 0 && x < n && y < n && !seen.has(`${x},${y}`),
    );
    const pick = next[Math.floor(random() * next.length)];
    if (!pick) {
      stack.pop();
      continue;
    }
    const [nx, ny] = pick;
    seen.add(`${nx},${ny}`);
    open(2 * nx + 1, 2 * ny + 1);
    open(cx + nx + 1, cy + ny + 1);
    stack.push(pick);
  }
  // The way in, in the middle of the south side.
  open(n % 2 === 1 ? n : n + 1, side - 1);
  return walls;
}

/**
 * Hollow Eve's maze (v0.9, 5.10): hay laid round home's spawn on open ground,
 * only in empty cells, by a hash of the day, with a prize chest at its middle.
 * Nothing built is touched, and it all goes when the maze closes.
 */
function startMaze(draft: Draft, def: FestivalDef, index: number): void {
  const zone = draft.zone(HOME_ZONE);
  const state = draft.festival;
  if (!zone || !state) return;
  const rules = draft.balance.festival.maze;
  const n = rules.size;
  const spawn = zone.view.spawn;
  const ox = Math.floor(spawn.x) - n;
  const oy = Math.floor(spawn.y) - n;
  const ground = new Map(huntCells(draft, zone).map((cell) => [`${cell.x},${cell.y}`, cell]));
  const walls = mazeWalls(n, hashOf(`${def.id}:${draft.clock.day}`));
  const standing = new Set(
    draft.sortedPlayers().map((one) => `${Math.floor(one.body.x)},${Math.floor(one.body.y)}`),
  );
  const cells: [number, number, number][] = [];
  walls.forEach((row, ty) =>
    row.forEach((wall, tx) => {
      const cell = ground.get(`${ox + tx},${oy + ty}`);
      if (!wall || !cell || standing.has(`${cell.x},${cell.y}`)) return;
      for (let h = 0; h < rules.height; h++) {
        if (!zone.isEmpty(cell.x, cell.y, cell.z + h)) break;
        zone.setBlock(cell.x, cell.y, cell.z + h, "block.hay_bale");
        cells.push([cell.x, cell.y, cell.z + h]);
      }
    }),
  );
  // The prize chest at the middle, or the open ground nearest it inside the maze.
  const middle = { x: ox + n, y: oy + n };
  const spot = [...ground.values()]
    .filter(
      (cell) => walls[cell.y - oy]?.[cell.x - ox] === false && zone.isEmpty(cell.x, cell.y, cell.z),
    )
    .sort(
      (a, b) =>
        Math.hypot(a.x - middle.x, a.y - middle.y) - Math.hypot(b.x - middle.x, b.y - middle.y) ||
        a.y - b.y ||
        a.x - b.x,
    )[0];
  const chestDef = draft.lookups.tileEntityDef("te.maze_chest");
  let chest: [number, number, number] | null = null;
  if (spot && chestDef) {
    zone.putEntity(createTileEntity(chestDef, spot.x, spot.y, spot.z));
    chest = [spot.x, spot.y, spot.z];
  }
  draft.festival = {
    ...state,
    maze: { cells, chest },
    hunt: { game: index, endsAtTick: draft.tick + ticks(rules.sec), found: {} },
  };
}

/** Takes the maze away: only the hay and the chest it laid that are still there. */
function clearMaze(draft: Draft): void {
  const state = draft.festival;
  const maze = state?.maze;
  const zone = draft.zone(HOME_ZONE);
  if (!state || !maze || !zone) return;
  for (const [x, y, z] of maze.cells) {
    if (zone.blockDef(x, y, z)?.id === "block.hay_bale") zone.setBlock(x, y, z, null);
  }
  if (maze.chest) {
    const [x, y, z] = maze.chest;
    if (zone.entity(x, y, z)?.def === "te.maze_chest") zone.removeEntity(x, y, z);
  }
  const { id, day, joined, done, hunt } = state;
  draft.festival = { id, day, joined, done, hunt };
}

/** Opening the maze's chest: the first through score the most, and each gets treats (5.10). */
export function mazeFinish(draft: Draft, player: Player): Outcome {
  const state = draft.festival;
  const hunt = state?.hunt;
  const def = state ? festivalDef(draft, state.id) : undefined;
  if (!state || !hunt || !def || runningGame(draft, "maze") === undefined) return "not_ready";
  if (hunt.found[player.profileId] !== undefined) return "already_claimed";
  const rank = Object.keys(hunt.found).length;
  const score = Math.max(1, draft.balance.festival.maze.first - rank);
  const found = { ...hunt.found, [player.profileId]: score };
  draft.festival = { ...state, hunt: { ...hunt, found } };
  if (def.treat) draft.give(player.profileId, draft.stacksOf(def.treat, 3));
  draft.tally("maze_finished");
  draft.out.push({ type: "festival" });
  return undefined;
}

/** A villager hands a treat to each player in a costume, once a festival (Hollow Eve, 5.10). */
export function festivalTreat(draft: Draft, player: Player, villager: string): void {
  const def = festivalNow(draft);
  if (!def?.treat || player.costume !== true) return;
  const key = `treat:${player.profileId}:${villager}`;
  if ((draft.daily[key] ?? 0) > 0) return;
  draft.daily = { ...draft.daily, [key]: 1 };
  draft.give(player.profileId, draft.stacksOf(def.treat, 1));
  draft.tally("treats");
}

/** The world's year, as Starfall's scroll writes it (5.10). */
function yearOf(draft: Draft): YearScroll {
  const counters = draft.counters;
  const dish = Object.entries(counters)
    .filter(([key]) => key.startsWith("cooked:item."))
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0]?.[0]
    .slice("cooked:".length);
  return {
    day: draft.clock.day,
    harvested: counters["harvested"] ?? 0,
    fished: counters["fished"] ?? 0,
    met: counters["met"] ?? 0,
    festivals: counters["festival"] ?? 0,
    blooms: draft.blooms,
    ...(dish ? { dish } : {}),
  };
}

/** A fish caught while the derby runs scores its size and its stars (D-198). */
export function derbyCaught(draft: Draft, profileId: string, size: number, stars: number): void {
  const state = draft.festival;
  const def = state ? festivalDef(draft, state.id) : undefined;
  const hunt = state?.hunt;
  if (!state || !def || !hunt || def.games[hunt.game]?.kind !== "derby") return;
  const points = size + draft.balance.festival.derby.perStar * stars;
  const found = { ...hunt.found, [profileId]: (hunt.found[profileId] ?? 0) + points };
  draft.festival = { ...state, hunt: { ...hunt, found } };
  draft.out.push({ type: "festival" });
}

/** A pod picked up during the hunt counts for whoever found it. */
export function huntFound(draft: Draft, profileId: string, item: string, count: number): void {
  const state = draft.festival;
  const def = state ? festivalDef(draft, state.id) : undefined;
  const hunt = state?.hunt;
  if (!state || !def || !hunt || def.games[hunt.game]?.pod !== item || count <= 0) return;
  const found = { ...hunt.found, [profileId]: (hunt.found[profileId] ?? 0) + count };
  draft.festival = { ...state, hunt: { ...hunt, found } };
  draft.tally(def.games[hunt.game]?.kind === "kite" ? "kite_rings" : "seed_pods", count);
  draft.out.push({ type: "festival" });
}

/** Each tick: the hunt ends when its time is up. */
export function huntTick(draft: Draft): void {
  const state = draft.festival;
  const hunt = state?.hunt;
  const def = state ? festivalDef(draft, state.id) : undefined;
  if (!state || !hunt || !def || draft.tick < hunt.endsAtTick) return;
  clearPods(draft);
  draft.festival = { ...state, hunt: null };
  const rules = draft.balance.festival;
  const online = Math.max(1, draft.sortedPlayers().length);
  const kind = def.games[hunt.game]?.kind;
  if (kind === "maze") clearMaze(draft);
  // The villagers find their shares of what was hidden, split by the players online;
  // in the derby they catch their own fish, a little better with friends to beat.
  const rivals =
    kind === "maze"
      ? []
      : kind === "trace"
        ? rules.starfall.rivals.map((one) => Math.round(one * rivalMul(draft)))
        : kind === "derby"
          ? rules.derby.rivals.map((one) => Math.round(one * rivalMul(draft)))
          : kind === "kite"
            ? rules.kite.rivals.map((share) => Math.round((rules.kite.rings * share) / online))
            : rules.hunt.rivals.map((share) => Math.round((rules.seedPods * share) / online));
  const players = draft
    .sortedPlayers()
    .map((one) => ({ profileId: one.profileId, score: hunt.found[one.profileId] ?? 0 }))
    .filter((one) => one.score > 0);
  judge(draft, def, hunt.game, { players, rivals });
}

/** Takes away the pods nobody found. */
function clearPods(draft: Draft): void {
  const zone = draft.zone(HOME_ZONE);
  const state = draft.festival;
  const def = state ? festivalDef(draft, state.id) : undefined;
  const pod = state?.hunt ? def?.games[state.hunt.game]?.pod : undefined;
  if (!zone || !pod) return;
  const left = zone.drops.filter((drop) => drop.stack.item !== pod);
  if (left.length !== zone.drops.length) zone.setDrops(left);
}

// The grange and the cook-off (5.14)

interface Scores {
  readonly players: readonly { readonly profileId: string; readonly score: number }[];
  /** The villagers' scores, best first. */
  readonly rivals: readonly number[];
}

function starsOf(stack: ItemStack): number {
  const inst = stack.inst;
  if (!inst) return 0;
  if ("stars" in inst) return inst.stars;
  if ("dish" in inst) return inst.dish.stars;
  return 0;
}

/**
 * The grange (5.14): each player's display box, judged by quality (the stars
 * of each thing shown), variety (each item once) and kinds (crops, fish,
 * flowers, dishes and the rest).
 */
function grangeScores(draft: Draft): Scores {
  const rules = draft.balance.festival.grange;
  const zone = draft.zone(HOME_ZONE);
  const best = new Map<string, number>();
  if (zone) {
    for (const entity of zone.tileEntities.values()) {
      const owner = entity.state.owner;
      if (!owner || !zone.entityDef(entity)?.tags.includes("display_box")) continue;
      const shown = new Map<string, number>();
      for (const stack of entity.state.container?.slots ?? []) {
        if (!stack) continue;
        shown.set(stack.item, Math.max(shown.get(stack.item) ?? 0, starsOf(stack)));
      }
      const kinds = new Set<string>();
      let score = 0;
      for (const [item, stars] of shown) {
        score += rules.perItem * (1 + stars);
        const tags = draft.lookups.item(item)?.tags ?? [];
        for (const kind of rules.kinds) if (tags.includes(kind)) kinds.add(kind);
      }
      score += rules.perKind * kinds.size;
      best.set(owner, Math.max(best.get(owner) ?? 0, score));
    }
  }
  const players = draft
    .sortedPlayers()
    .map((one) => ({ profileId: one.profileId, score: best.get(one.profileId) ?? 0 }))
    .filter((one) => one.score > 0);
  return { players, rivals: rules.rivals.map((one) => Math.round(one * rivalMul(draft))) };
}

/** How many ingredients went into a dish: a plain dish's names, or its recipe's inputs. */
function ingredientsOf(draft: Draft, stack: ItemStack): number {
  const inst = stack.inst;
  if (inst && "dish" in inst && inst.dish.from) return inst.dish.from.length;
  const recipe = draft.lookups.cookRecipes.find((one) => one.dish === stack.item);
  return Math.max(1, recipe?.needs.length ?? 1);
}

/**
 * The cook-off (5.14): each player's best dish in the bag (it is shown, not
 * eaten), judged by its stars, its ingredients and how many named recipes
 * the island has cooked.
 */
function cookoffScores(draft: Draft): Scores {
  const rules = draft.balance.festival.cookoff;
  const dishes = new Set(draft.lookups.cookRecipes.map((one) => one.dish));
  let known = 0;
  for (const dish of dishes) if ((draft.counters[`cooked:${dish}`] ?? 0) > 0) known += 1;
  const knownPoints = rules.perKnown * Math.min(rules.knownCap, known);
  const players = draft
    .sortedPlayers()
    .map((player) => {
      let score = 0;
      for (const stack of player.inventory) {
        if (!stack?.inst || !("dish" in stack.inst)) continue;
        const points =
          rules.perStar * stack.inst.dish.stars +
          rules.perIngredient * ingredientsOf(draft, stack) +
          knownPoints;
        score = Math.max(score, points);
      }
      return { profileId: player.profileId, score };
    })
    .filter((one) => one.score > 0);
  return { players, rivals: rules.rivals.map((one) => Math.round(one * rivalMul(draft))) };
}

/**
 * Ranks the players against the villagers (a player wins a tie), gives the
 * first three places their prizes and tells everyone.
 */
function judge(draft: Draft, def: FestivalDef, index: number, scores: Scores): void {
  const game = def.games[index];
  if (!game) return;
  const housed = Object.keys(draft.villagers)
    .filter((id) => draft.villagers[id]?.home && id !== game.judge)
    .sort();
  const entries: { place: FestivalPlace; player: boolean }[] = [
    ...scores.players.map((one) => ({
      place: { profileId: one.profileId, score: one.score, prize: -1 },
      player: true,
    })),
    ...scores.rivals.flatMap((score, i) => {
      const villager = housed[i];
      return villager && score > 0
        ? [{ place: { villager, score, prize: -1 }, player: false }]
        : [];
    }),
  ];
  entries.sort((a, b) => b.place.score - a.place.score || Number(b.player) - Number(a.player));
  const places: FestivalPlace[] = entries.map((entry, rank) => {
    const prize = rank < game.prizes.length ? rank : -1;
    if (!entry.player || prize < 0 || !entry.place.profileId) return entry.place;
    givePrize(draft, entry.place.profileId, def, index, prize);
    return { ...entry.place, prize };
  });
  draft.out.push({ type: "festivalResult", festival: def.id, game: index, places });
}

function givePrize(
  draft: Draft,
  profileId: string,
  def: FestivalDef,
  index: number,
  rank: number,
): void {
  const prize = def.games[index]?.prizes[rank];
  const player: Player | undefined = draft.player(profileId);
  if (!prize || !player) return;
  if (prize.pels > 0) credit(draft, player, prize.pels, "festival");
  draft.give(
    profileId,
    prize.items.map((one) => ({ item: one.item, count: one.count })),
  );
  if (rank === 0) draft.tally(`festival_won:${def.id}`);
}

// The island rating (6.14)

const PARTS: readonly RatingPart[] = [
  "villagers",
  "happiness",
  "decor",
  "greenery",
  "tidiness",
  "projects",
];

/** Each part from 0 to 1, and the stars they make, rounded down to half stars. */
export function rateIsland(draft: Draft): IslandRating {
  const rules = draft.balance.rating;
  const zone = draft.zone(HOME_ZONE);
  const housed = Object.entries(draft.villagers).filter(([, one]) => one.home);
  const cap = villagerCap(draft);
  const clamp = (value: number) => Math.max(0, Math.min(1, value));

  let happiness = 0;
  let comfort = 0;
  if (zone) {
    for (const [id, villager] of housed) {
      const def = draft.lookups.villager(id);
      if (def) happiness += happinessOf(draft, zone, def);
      if (villager.home) comfort += roomComfort(draft, zone, villager.home);
    }
  }
  let greenery = 0;
  let tidiness = 1;
  if (zone) {
    const table = draft.lookups.blockTable;
    const tops = new Map<string, { z: number; block: number }>();
    forEachBlock(zone.grid, (x, y, z, block) => {
      const key = `${x},${y}`;
      const top = tops.get(key);
      if (!top || z > top.z) tops.set(key, { z, block });
    });
    let tiles = 0;
    let leaves = 0;
    for (const { block } of tops.values()) {
      const def = table.defOf(block);
      if (def?.walkableTop) tiles += 1;
      if (def?.tags.includes("leaves")) leaves += 1;
    }
    let growing = 0;
    let lost = 0;
    for (const entity of zone.tileEntities.values()) {
      const def = zone.entityDef(entity);
      if (componentOf(def, "growable")) growing += 1;
      if (componentOf(def, "container")?.lostAndFound) {
        lost += (entity.state.container?.slots ?? []).filter(Boolean).length;
      }
    }
    const green = growing + leaves / rules.leavesPerTree;
    greenery = clamp((green * 100) / Math.max(1, tiles) / rules.greeneryFull);
    tidiness = clamp(1 - (zone.drops.length + lost) / rules.tidyFull);
  }
  const done = Object.values(draft.projects).filter((one) => one.done).length;
  const parts: Record<RatingPart, number> = {
    villagers: cap > 0 ? clamp(housed.length / cap) : 0,
    happiness: housed.length > 0 ? clamp(happiness / housed.length / 100) : 0,
    decor: clamp(comfort / rules.decorFull),
    greenery,
    tidiness,
    projects: clamp(done / rules.projectsFull),
  };
  const weights = rules.parts;
  const total = PARTS.reduce((sum, part) => sum + weights[part], 0);
  const sum = PARTS.reduce((acc, part) => acc + weights[part] * parts[part], 0);
  const stars = Math.floor(((sum / total) * rules.stars + 1e-9) * 2) / 2;
  return { stars, parts };
}

/** At 6:00 (6.14). */
export function ratingMorning(draft: Draft): void {
  draft.rating = rateIsland(draft);
  draft.out.push({ type: "rating" });
}

// The sky caravan (5.4)

/** True when the caravan's dock stands on the home island. */
function dockStands(draft: Draft, dock: string): boolean {
  return dockOf(draft, dock) !== undefined;
}

function dockOf(draft: Draft, dock: string): TileEntity | undefined {
  const zone = draft.zone(HOME_ZONE);
  if (!zone) return undefined;
  for (const entity of zone.tileEntities.values()) if (entity.def === dock) return entity;
  return undefined;
}

/** More offers from a market district round the dock (v0.8, 5.8). */
function marketOffers(draft: Draft, dock: string): number {
  const zone = draft.zone(HOME_ZONE);
  const at = dockOf(draft, dock);
  if (!zone || !at) return 0;
  return draft.balance.districts.caravan[districtLevelAt(draft, zone, "market", at)] ?? 0;
}

/**
 * At 6:00 (5.4): on its days of the season and on its weather, with its dock
 * placed, the caravan docks with its stock drawn from the trades the rating
 * opens, by a hash of the day.
 */
export function caravanMorning(draft: Draft): void {
  const was = draft.caravan;
  draft.caravan = null;
  const day = dayOfSeason(draft);
  for (const def of draft.lookups.caravans) {
    const due =
      def.days.includes(day) || (def.weather !== undefined && draft.weather.today === def.weather);
    if (!due || !dockStands(draft, def.dock)) continue;
    const trades = draft.lookups
      .recipesAt(def.station)
      .filter((one) => !one.requires || conditionHolds(draft, one.requires))
      .map((one) => ({ id: one.id, at: hashOf(`${def.id}:${draft.clock.day}:${one.id}`) }))
      .sort((a, b) => a.at - b.at)
      .slice(0, def.stock + marketOffers(draft, def.dock))
      .map((one) => one.id)
      .sort();
    draft.caravan = { id: def.id, day: draft.clock.day, trades };
    break;
  }
  if (was || draft.caravan) draft.out.push({ type: "caravan" });
}

/** Whether a caravan trade can be made now, at the dock cell given (5.4). */
export function caravanOpen(draft: Draft, recipe: RecipeDef): boolean {
  const visit = draft.caravan;
  const def = visit ? draft.lookups.caravans.find((one) => one.id === visit.id) : undefined;
  if (!visit || !def || def.station !== recipe.station || !visit.trades.includes(recipe.id)) {
    return false;
  }
  const hour = hourOf(draft);
  return hour >= def.from && hour < def.to;
}

/** True when a station belongs to a caravan. */
export function isCaravanStation(draft: Draft, station: string): boolean {
  return draft.lookups.caravans.some((one) => one.station === station);
}

/** The dock of a station's caravan. */
export function caravanDock(draft: Draft, station: string): string | undefined {
  return draft.lookups.caravans.find((one) => one.station === station)?.dock;
}

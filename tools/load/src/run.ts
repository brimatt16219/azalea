import { HOME_ZONE, balance, content } from "@azalea/content";
import { MemoryStorage, WorldHost, wholeSave, type SyncView, type Transport } from "@azalea/host";
import {
  MAX_CHUNKS_PER_REQUEST,
  PROTOCOL_VERSION,
  type RejectReason,
  type ServerMessage,
} from "@azalea/protocol";
import { ZONE_LAYERS, blockAt, chunkCoord, createRng, gameLookups, type Rng } from "@azalea/sim";
import { World } from "@azalea/sim/testing";
import {
  ISLAND_ALTAR,
  ISLAND_JOBS,
  JOBS,
  botCharacter,
  fullIsland,
  lifeWork,
  deepWork,
  magicWork,
  sparkBaseWork,
  type IslandCounts,
  type Job,
  type LifeWork,
  type DeepWork,
  type MagicWork,
  type SparkBaseWork,
} from "./island";

/** A line as the host tells its own fisher about it. */
type LineNews = Extract<ServerMessage, { type: "fishing" }>["payload"];

const TICK_MS = 50;
/** Ticks of warm-up left out of the budget: one second. */
const WARMUP_TICKS = 20;
/** The ground layer of the full island. */
const GROUND = 8;
const LOOKUPS = gameLookups(content);

export interface LoadOptions {
  bots: number;
  /** Game time to run, in seconds. It is not waited for: ticks run back to back. */
  seconds: number;
  seed: number;
  /** Where the time comes from. `performance.now` in real use. */
  clock: () => number;
  /** The full v0.2 island of section 14 (the default), or the bare starter island. */
  island?: "full" | "starter";
}

export interface LoadReport {
  bots: number;
  ticks: number;
  /**
   * Wall time of one tick with everything the bots asked for in it, in
   * milliseconds, after the first second; and the slowest tick of that second.
   */
  tickMs: { mean: number; p99: number; worst: number; firstSecondWorst: number };
  /** Every tick's time, in order, so runs of one seed can be taken together (`fastestOf`). */
  times: Float64Array;
  /** An upper estimate of what one client is sent each second, in kilobytes (as JSON). */
  kbPerClientSecond: number;
  broken: number;
  placed: number;
  refused: Record<string, number>;
  saves: number;
  /** What the bots with a job did (v0.3 spec, 8): turnips shipped, dishes cooked and eaten, fish caught. */
  jobs: { shipped: number; cooked: number; eaten: number; casts: number; caught: number };
  /** What stood on the island, when it was the full one. */
  island: IslandCounts | null;
  /** Creatures awake in the dungeon (v0.4 spec, 14): the most at once, and on a mean tick. */
  creatures: { peak: number; mean: number };
  /** Wall time of one banked hour (72,000 ticks of catch-up) on the same island, in milliseconds. */
  bankedHourMs: number;
  /** How far the island's trains ran, in tiles, summed over every cart (v0.5 spec, 14). */
  trainTiles: number;
  /** What the v0.6 Spark base did, when the island was the full one. */
  sparkBase: SparkBaseWork | null;
  /** What the v0.7 flower farm and ritual circle did, when the island was the full one. */
  magic: MagicWork | null;
  /** The v0.8 corner: queen cycles and workshop goods over the run (full island only). */
  life: LifeWork | null;
  /** The v0.9 corner: golem steps, turret casts, Starlight and the Font (full island only). */
  deep: DeepWork | null;
}

/**
 * A transport that only counts. Messages are measured as JSON, and the shared
 * state as the JSON of the fields that changed since the last sync, which
 * every client gets. The real server packs both tighter, so this is a ceiling.
 */
class CountingTransport implements Transport {
  readonly bytes = new Map<string, number>();
  shared = 0;
  broken = 0;
  placed = 0;
  readonly refused: Record<string, number> = {};
  readonly jobs = { shipped: 0, cooked: 0, eaten: 0, casts: 0, caught: 0 };
  /** Each session's own line as it was last told, as a client keeps it. */
  readonly lines = new Map<string, LineNews>();
  private last = new Map<string, Record<string, string>>();
  /** What the shared state sent to the clients in each zone, by zone: a client sees only its own. */
  readonly sharedByZone = new Map<string, number>();
  creatures = { peak: 0, total: 0, syncs: 0 };
  private zoneOf = new Map<string, string>();

  send(sessionId: string, message: ServerMessage): void {
    this.bytes.set(sessionId, (this.bytes.get(sessionId) ?? 0) + JSON.stringify(message).length);
    if (message.type === "reject") {
      this.refused[message.payload.reason] = (this.refused[message.payload.reason] ?? 0) + 1;
    }
    if (message.type === "fishing") {
      this.lines.set(sessionId, message.payload);
      if (message.payload.state === "waiting") this.jobs.casts += 1;
      if (message.payload.state === "caught") this.jobs.caught += 1;
    }
    if (message.type === "event" && message.payload.kind === "dish") this.jobs.cooked += 1;
  }

  close(_sessionId: string, reason: RejectReason): void {
    this.refused[`closed:${reason}`] = (this.refused[`closed:${reason}`] ?? 0) + 1;
  }

  /** The last view, measured after the tick's timer stops: the measuring is not the host's work. */
  private pending: SyncView | null = null;

  sync(view: SyncView): void {
    this.pending = view;
  }

  /** Measures the view the tick ended with. */
  flush(): void {
    const view = this.pending;
    if (!view) return;
    this.pending = null;
    // Colyseus sends the fields that changed, so a record costs what changed in it,
    // as JSON (still well above its binary size). A new record costs all of it.
    // Each record goes to the clients of its zone (each client's StateView, D-110), and
    // the roster of players (a name and a zone each) to everyone.
    const now = new Map<string, Record<string, string>>();
    const zones = new Map<string, string>();
    const fields = (record: object) =>
      Object.fromEntries(
        Object.entries(record).map(([key, value]) => [key, JSON.stringify(value)]),
      );
    const add = (key: string, record: { readonly zoneId: string }) => {
      now.set(key, fields(record));
      zones.set(key, record.zoneId);
    };
    for (const [key, player] of view.players) add(`p:${key}`, player);
    for (const [key, drop] of view.drops) add(`d:${key}`, drop);
    for (const [key, villager] of view.villagers) add(`v:${key}`, villager);
    for (const [key, creature] of view.creatures) add(`c:${key}`, creature);
    for (const [key, animal] of view.animals) add(`a:${key}`, animal);
    for (const [key, bug] of view.bugs) add(`b:${key}`, bug);
    for (const [key, cart] of view.carts) add(`k:${key}`, cart);
    const charge = (key: string, bytes: number) => {
      const zone = zones.get(key) ?? this.zoneOf.get(key) ?? "";
      this.sharedByZone.set(zone, (this.sharedByZone.get(zone) ?? 0) + bytes);
    };
    for (const [key, record] of now) {
      const before = this.last.get(key);
      for (const [field, text] of Object.entries(record)) {
        if (before?.[field] !== text) charge(key, field.length + text.length + 4);
      }
      // A player's roster entry goes to every zone when the player is new or moves zones.
      if (key.startsWith("p:") && this.zoneOf.get(key) !== zones.get(key)) {
        this.shared += key.length + (zones.get(key)?.length ?? 0) + 8;
      }
    }
    for (const key of this.last.keys()) if (!now.has(key)) charge(key, key.length);
    this.last = now;
    this.zoneOf = zones;
    const awake = view.creatures.size;
    this.creatures.peak = Math.max(this.creatures.peak, awake);
    this.creatures.total += awake;
    this.creatures.syncs += 1;
  }
}

interface Bot {
  sessionId: string;
  profileId: string;
  job: Job;
  rng: Rng;
  seq: number;
  dx: -1 | 0 | 1;
  dy: -1 | 0 | 1;
  /** Ticks until the bot picks a new direction, and until it next acts. */
  turnIn: number;
  actIn: number;
}

const STEPS = [-1, 0, 1] as const;

/**
 * Runs bots on one host, on the real starter island, through the same
 * `handleMessage` door real players use (14). They wander, break what is in
 * reach, and put down whatever they are holding. Returns what it cost.
 */
export async function runLoad(options: LoadOptions): Promise<LoadReport> {
  const transport = new CountingTransport();
  const storage = new MemoryStorage();
  const full = (options.island ?? "full") === "full" ? fullIsland(options.seed) : null;
  // On the full island bots take turns at the jobs; on the starter island they only wander.
  const jobOf = (i: number): Job => (full ? (JOBS[i % JOBS.length] ?? "wander") : "wander");
  /** Which of the dungeon's rooms a fighting bot stands in. */
  const fightIndex = (i: number) =>
    Array.from({ length: i }, (_, j) => jobOf(j)).filter((job) => job === "fight").length;
  if (full) {
    const characters = Array.from({ length: options.bots }, (_, i) =>
      botCharacter(`bot${i}`, jobOf(i), full.jobs, fightIndex(i)),
    );
    await storage.saveWorld("load", wholeSave(full.state, characters));
    storage.saves = 0;
  }
  let now = 1_000_000;
  const host = await WorldHost.create({
    worldId: "load",
    transport,
    storage,
    seed: options.seed,
    nowMs: now,
    // Only for the fighters' dev message that keeps the dungeon stocked (v0.4 spec, 14).
    devTools: full !== null,
  });

  const bots: Bot[] = [];
  for (let i = 0; i < options.bots; i++) {
    const bot: Bot = {
      sessionId: `s${i}`,
      profileId: `bot${i}`,
      job: jobOf(i),
      rng: createRng(options.seed + 1 + i),
      seq: 0,
      dx: 0,
      dy: 0,
      turnIn: 0,
      actIn: 20 + i,
    };
    const joined = await host.join(
      {
        sessionId: bot.sessionId,
        profileId: bot.profileId,
        name: `Bot ${i + 1}`,
        isGuest: true,
        protocolVersion: PROTOCOL_VERSION,
      },
      now,
    );
    if (!joined.ok) throw new Error(`bot ${i} could not join: ${joined.reason}`);
    bots.push(bot);
  }

  // Like a client, each bot asks for every chunk of its zone once, in pieces of the most a request takes.
  const zone = () => {
    const found = host.state.zones[HOME_ZONE];
    if (!found) throw new Error("no home zone");
    return found;
  };
  const chunksOf = (zoneId: string) => {
    const bounds = host.state.zones[zoneId]?.bounds;
    if (!bounds) throw new Error(`no zone ${zoneId}`);
    const coords: { cx: number; cy: number }[] = [];
    for (let cy = chunkCoord(bounds.minY); cy <= chunkCoord(bounds.maxY); cy++) {
      for (let cx = chunkCoord(bounds.minX); cx <= chunkCoord(bounds.maxX); cx++) {
        coords.push({ cx, cy });
      }
    }
    return coords;
  };
  for (const bot of bots) {
    const zoneId = host.state.players.get(bot.profileId)?.zoneId ?? HOME_ZONE;
    const coords = chunksOf(zoneId);
    for (let from = 0; from < coords.length; from += MAX_CHUNKS_PER_REQUEST) {
      host.handleMessage(
        bot.sessionId,
        "requestChunks",
        { zoneId, coords: coords.slice(from, from + MAX_CHUNKS_PER_REQUEST) },
        now,
      );
    }
  }
  // The welcome and the chunks are a one-off, not steady play.
  transport.bytes.clear();

  const act = (bot: Bot) => {
    const player = host.state.players.get(bot.profileId);
    if (!player || player.body.fallMs > 0) return;
    const { grid } = zone();
    const x = Math.floor(player.body.x) + bot.rng.int(-2, 2);
    const y = Math.floor(player.body.y) + bot.rng.int(-2, 2);
    let top = -1;
    for (let z = ZONE_LAYERS - 1; z >= 0; z--) {
      if (blockAt(grid, x, y, z) !== 0) {
        top = z;
        break;
      }
    }
    const held = player.inventory[player.selected];
    const places = held ? LOOKUPS.item(held.item)?.places : undefined;
    if (places && bot.rng.chance(0.6)) {
      // Onto whatever is there, or out over the edge at foot level.
      const z = top >= 0 ? top + 1 : Math.floor(player.body.h / 2) - 1;
      const seq = ++bot.seq;
      host.handleMessage(bot.sessionId, "place", { seq, slot: player.selected, x, y, z }, now);
      return;
    }
    if (top >= 0) {
      host.handleMessage(bot.sessionId, "breakStart", { seq: ++bot.seq, x, y, z: top }, now);
    }
    // Hold something that can be put down, if the bag has one.
    const slot = player.inventory.findIndex(
      (stack, index) =>
        index < balance.inventory.hotbarSlots && stack && LOOKUPS.item(stack.item)?.places,
    );
    if (slot >= 0 && slot !== player.selected) {
      host.handleMessage(bot.sessionId, "selectSlot", { slot }, now);
    }
  };

  const slotOf = (bot: Bot, item: string) =>
    host.state.players.get(bot.profileId)?.inventory.findIndex((stack) => stack?.item === item) ??
    -1;
  const hold = (bot: Bot, item: string) => {
    const slot = slotOf(bot, item);
    if (slot < 0 || slot >= balance.inventory.hotbarSlots) return false;
    if (host.state.players.get(bot.profileId)?.selected !== slot) {
      host.handleMessage(bot.sessionId, "selectSlot", { slot }, now);
    }
    return true;
  };
  const at = (cell: readonly [number, number]) => ({ x: cell[0], y: cell[1], z: GROUND + 1 });
  const fishZ = GROUND;

  /** When the cooking bot last began a ritual: the first goes in at once. */
  let lastRite = -balance.time.ticksPerHour;
  /** One step of a bot's job, on its own turn. */
  const work = (bot: Bot) => {
    const player = host.state.players.get(bot.profileId);
    if (!player) return;
    if (bot.job === "ship") {
      // Ships one handful of turnips; the crate pays at 6:00.
      if (!hold(bot, "item.turnip")) {
        // The next stack comes up from the bag into the hand's slot.
        const from = slotOf(bot, "item.turnip");
        if (from < 0) return;
        host.handleMessage(
          bot.sessionId,
          "moveItem",
          {
            seq: ++bot.seq,
            from: { c: "inv", slot: from },
            to: { c: "inv", slot: player.selected },
            count: 64,
          },
          now,
        );
        return;
      }
      const seq = ++bot.seq;
      host.handleMessage(
        bot.sessionId,
        "interact",
        { seq, verb: "ship", ...at(ISLAND_JOBS.crate) },
        now,
      );
      // A full crate refuses; only what went in counts.
      if (!host.state.players.get(bot.profileId)?.inventory[player.selected]) {
        transport.jobs.shipped += 1;
      }
      return;
    }
    if (bot.job === "cook") {
      // Every game hour it begins thaumium at the ritual circle (v0.7 spec, 14).
      if (host.state.tick - lastRite >= balance.time.ticksPerHour) {
        lastRite = host.state.tick;
        host.handleMessage(
          bot.sessionId,
          "ritual",
          { seq: ++bot.seq, ...at(ISLAND_ALTAR), ritual: "recipe.ritual_thaumium" },
          now,
        );
        return;
      }
      // Eats a soup it has, takes out one that is done, or starts one from the pantry.
      const soup = slotOf(bot, "item.turnip_soup");
      if (soup >= 0) {
        const before = player.inventory[soup]?.count ?? 0;
        host.handleMessage(
          bot.sessionId,
          "interact",
          { seq: ++bot.seq, verb: "use", slot: soup },
          now,
        );
        const after = host.state.players.get(bot.profileId)?.inventory[soup]?.count ?? 0;
        if (after < before) transport.jobs.eaten += 1;
        return;
      }
      const pot = at(ISLAND_JOBS.pot);
      const station = host.state.zones[HOME_ZONE]?.tileEntities.get(`${pot.x},${pot.y},${pot.z}`);
      const done =
        station?.state.container?.slots.findIndex((stack) => stack?.item === "item.turnip_soup") ??
        -1;
      if (done >= 0) {
        host.handleMessage(
          bot.sessionId,
          "interact",
          { seq: ++bot.seq, verb: "open", ...pot },
          now,
        );
        host.handleMessage(
          bot.sessionId,
          "moveItem",
          {
            seq: ++bot.seq,
            from: { c: "container", slot: done },
            to: { c: "inv", slot: -1 },
            count: 1,
          },
          now,
        );
        host.handleMessage(bot.sessionId, "containerClose", {}, now);
        return;
      }
      if (station?.state.cooking?.dish) return;
      host.handleMessage(
        bot.sessionId,
        "kitchenCook",
        { seq: ++bot.seq, ...pot, recipeId: "cook.turnip_soup" },
        now,
      );
      return;
    }
  };

  /** A fishing bot plays its line as a client would, from what it was told. */
  const fish = (bot: Bot) => {
    const line = transport.lines.get(bot.sessionId);
    const fishing = host.state.players.get(bot.profileId)?.fishing ?? null;
    if (!fishing) {
      if (bot.actIn-- > 0) return;
      bot.actIn = bot.rng.int(10, 40);
      if (!hold(bot, "item.wood_rod")) return;
      const [x, y] = ISLAND_JOBS.fishAt;
      host.handleMessage(
        bot.sessionId,
        "cast",
        { seq: ++bot.seq, x, y: y + (bot.rng.int(0, 2) - 1), z: fishZ },
        now,
      );
      return;
    }
    if (line?.state === "bite") {
      host.handleMessage(bot.sessionId, "fishInput", { kind: "hook" }, now);
      return;
    }
    if (line?.state === "reeling" && line.pattern && line.startTick !== undefined) {
      const period = Math.max(2, line.pattern.periodTicks);
      const since = host.state.tick - line.startTick;
      const phase = (((since % period) + period) % period) / period;
      const marker = phase < 0.5 ? phase * 2 : 2 - phase * 2;
      const mid = (line.pattern.zoneFrom + line.pattern.zoneTo) / 2;
      if (Math.abs(marker - mid) < 0.02) {
        host.handleMessage(bot.sessionId, "fishInput", { kind: "tap" }, now);
      }
    }
  };

  /** Where each fighter came in, so it stays in its room. */
  const homeOf = new Map<string, readonly [number, number]>();
  for (const bot of bots) {
    const player = host.state.players.get(bot.profileId);
    if (bot.job === "fight" && player) homeOf.set(bot.profileId, [player.body.x, player.body.y]);
  }
  /**
   * Keeps 24 creatures awake (v0.4 spec, 14): as the bots soothe them, the
   * fighters take turns bringing one of their room's kinds back beside them,
   * with the host's own dev message, so the fight stays as big all run.
   */
  const fightOf = new Map(
    bots
      .filter((bot) => bot.job === "fight")
      .map((bot, i) => [bot.profileId, full?.jobs.fights[i % full.jobs.fights.length]] as const),
  );
  const restock = (bot: Bot, tick: number) => {
    const fight = fightOf.get(bot.profileId);
    const zoneId = full?.jobs.dungeonZone;
    if (!fight || !zoneId || tick % 5 !== 0) return;
    const awake = (host.state.zones[zoneId]?.combat?.creatures ?? []).filter(
      (one) => one.health > 0,
    ).length;
    if (awake >= balance.combat.creaturesPerZone) return;
    const creature = bot.rng.pick(fight.creatures);
    host.handleMessage(
      bot.sessionId,
      "dev",
      {
        seq: ++bot.seq,
        do: "creature",
        creature,
        x: fight.at[0] + 0.5 + bot.rng.int(-2, 2),
        y: fight.at[1] + 0.5 + bot.rng.int(-2, 2),
      },
      now,
    );
  };

  /** A creature in the bot's zone winding up an attack that lands within 2 tiles of it. */
  const threatened = (bot: Bot) => {
    const player = host.state.players.get(bot.profileId);
    if (!player) return false;
    const fight = host.state.zones[player.zoneId]?.combat?.creatures ?? [];
    return fight.some(
      (one) =>
        one.windup !== null &&
        Math.hypot(one.windup.x - player.body.x, one.windup.y - player.body.y) < 2,
    );
  };

  const countBlocks = () => {
    let count = 0;
    for (const chunk of zone().grid.chunks.values()) {
      for (const cell of chunk.cells) if (cell !== 0) count += 1;
    }
    return count;
  };

  const ticks = Math.round((options.seconds * 1000) / TICK_MS);
  const times = new Float64Array(ticks);
  let blocks = countBlocks();
  let trainTiles = 0;
  for (let tick = 0; tick < ticks; tick++) {
    now += TICK_MS;
    const startedAt = options.clock();
    for (const bot of bots) {
      if (bot.turnIn-- <= 0) {
        bot.turnIn = bot.rng.int(5, 30);
        bot.dx = bot.rng.pick(STEPS);
        bot.dy = bot.rng.pick(STEPS);
      }
      // Bots with a job stand at it; the rest wander, and a fighter steps about
      // its room, rolling away when a creature winds up near it (the scripted dodge rule).
      const still = bot.job !== "wander" && bot.job !== "fight";
      const dodge = bot.job === "fight" && threatened(bot);
      host.handleMessage(
        bot.sessionId,
        "input",
        {
          seq: ++bot.seq,
          dx: still ? 0 : bot.dx,
          dy: still ? 0 : bot.dy,
          leap: false,
          dtMs: TICK_MS,
          ...(dodge ? { dodge: true } : {}),
        },
        now,
      );
      if (bot.job === "fight") {
        // A fighter keeps to its room: it turns back toward where it came in.
        const player = host.state.players.get(bot.profileId);
        const home = homeOf.get(bot.profileId);
        if (player && home) {
          if (player.body.x > home[0] + 2) bot.dx = -1;
          if (player.body.x < home[0] - 2) bot.dx = 1;
          if (player.body.y > home[1] + 2) bot.dy = -1;
          if (player.body.y < home[1] - 2) bot.dy = 1;
        }
        restock(bot, tick);
        continue;
      }
      if (bot.job === "fish") {
        fish(bot);
        continue;
      }
      if (bot.actIn-- <= 0) {
        bot.actIn = bot.rng.int(10, 40);
        if (bot.job === "wander") act(bot);
        else work(bot);
      }
    }
    host.advance(now);
    times[tick] = options.clock() - startedAt;
    transport.flush();

    // Counted outside the timed part.
    const after = countBlocks();
    if (after < blocks) transport.broken += blocks - after;
    if (after > blocks) transport.placed += after - blocks;
    blocks = after;
    for (const cart of zone().carts ?? []) trainTiles += (cart.speed * TICK_MS) / 1000;
    // Lets a save that has started finish, as the event loop would between real ticks.
    if (tick % 20 === 0) await host.settled();
  }
  const sparkBase = full ? sparkBaseWork(host.state) : null;
  const magic = full ? magicWork(host.state) : null;
  const life = full ? lifeWork(host.state) : null;
  const deep = full ? deepWork(host.state) : null;
  await host.stop();

  // A banked hour: the whole island catches up 72,000 ticks at once (14).
  // As after a load: machines and growing things put their next moments on the queue first.
  const banked = new World(full?.state ?? host.state, { seed: options.seed });
  banked.step({ type: "refresh" });
  const bankedFrom = options.clock();
  banked.catchUp(72_000);
  const bankedHourMs = options.clock() - bankedFrom;

  // The busiest client: its own messages and the shared state of the zone it is in.
  let perClient = 0;
  for (const bot of bots) {
    const zoneId = bot.job === "fight" && full ? full.jobs.dungeonZone : HOME_ZONE;
    const own = transport.bytes.get(bot.sessionId) ?? 0;
    perClient = Math.max(
      perClient,
      own + (transport.sharedByZone.get(zoneId) ?? 0) + transport.shared,
    );
  }

  return {
    bots: options.bots,
    ticks,
    tickMs: tickStats(times),
    times,
    kbPerClientSecond: perClient / 1000 / options.seconds,
    broken: transport.broken,
    placed: transport.placed,
    refused: transport.refused,
    saves: storage.saves,
    jobs: transport.jobs,
    island: full?.counts ?? null,
    creatures: {
      peak: transport.creatures.peak,
      mean: transport.creatures.total / Math.max(1, transport.creatures.syncs),
    },
    bankedHourMs,
    trainTiles,
    sparkBase,
    magic,
    life,
    deep,
  };
}

/**
 * The time figures of a run. The first second is warm-up: the engine compiles
 * each path the first time it runs, and every room brings its creatures out
 * at once. The budget is for steady play.
 */
function tickStats(times: Float64Array): LoadReport["tickMs"] {
  const steady = times.subarray(Math.min(WARMUP_TICKS, Math.max(0, times.length - 1)));
  const sorted = Float64Array.from(steady).sort();
  let total = 0;
  for (const time of steady) total += time;
  return {
    mean: total / Math.max(1, steady.length),
    p99: sorted[Math.floor(steady.length * 0.99)] ?? 0,
    worst: sorted[steady.length - 1] ?? 0,
    firstSecondWorst: Math.max(0, ...times.subarray(0, WARMUP_TICKS)),
  };
}

/**
 * Runs of one seed do the same work tick for tick (the bots never read the
 * clock), so each tick is taken at its fastest: a tick that is really slow is
 * slow every run, and a moment when the machine was busy elsewhere is not.
 */
export function fastestOf(reports: readonly LoadReport[]): LoadReport {
  const [first, ...rest] = reports;
  if (!first) throw new Error("no runs");
  const times = Float64Array.from(first.times, (time, tick) =>
    Math.min(time, ...rest.map((one) => one.times[tick] ?? time)),
  );
  return {
    ...first,
    tickMs: tickStats(times),
    times,
    bankedHourMs: Math.min(first.bankedHourMs, ...rest.map((one) => one.bankedHourMs)),
  };
}

/** The budget of section 14. Returns what is over it, or an empty list. */
export function overBudget(report: LoadReport): string[] {
  const { perf } = BUDGET;
  const problems: string[] = [];
  if (report.tickMs.mean > perf.meanTickMs) {
    problems.push(`mean tick ${report.tickMs.mean.toFixed(3)} ms is over ${perf.meanTickMs} ms`);
  }
  if (report.tickMs.worst > perf.worstTickMs) {
    problems.push(`worst tick ${report.tickMs.worst.toFixed(3)} ms is over ${perf.worstTickMs} ms`);
  }
  if (report.kbPerClientSecond > perf.kbPerClientSecond) {
    problems.push(
      `${report.kbPerClientSecond.toFixed(1)} KB a second per client is over ${perf.kbPerClientSecond} KB`,
    );
  }
  if (report.bankedHourMs > perf.bankedHourMs) {
    problems.push(
      `a banked hour took ${report.bankedHourMs.toFixed(1)} ms, over ${perf.bankedHourMs} ms`,
    );
  }
  if (report.broken === 0 || report.placed === 0) {
    problems.push("the bots did not both break and place, so nothing was really measured");
  }
  if (report.island) {
    const { shipped, cooked, eaten, casts } = report.jobs;
    if (shipped === 0 || cooked === 0 || eaten === 0 || casts === 0) {
      problems.push(
        "the bots did not ship, cook, eat and fish, so the v0.3 island was not measured",
      );
    }
  }
  return problems;
}

/** Section 14 of the v0.1 and v0.2 specs. */
export const BUDGET = {
  perf: { meanTickMs: 2, worstTickMs: 10, kbPerClientSecond: 20, bankedHourMs: 200 },
} as const;

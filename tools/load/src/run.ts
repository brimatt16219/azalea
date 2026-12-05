import { HOME_ZONE, balance, content } from "@azalea/content";
import { MemoryStorage, WorldHost, wholeSave, type SyncView, type Transport } from "@azalea/host";
import { PROTOCOL_VERSION, type RejectReason, type ServerMessage } from "@azalea/protocol";
import { ZONE_LAYERS, blockAt, chunkCoord, createRng, gameLookups, type Rng } from "@azalea/sim";
import { World } from "@azalea/sim/testing";
import { fullIsland, type IslandCounts } from "./island";

const TICK_MS = 50;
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
  /** Wall time of one tick with everything the bots asked for in it, in milliseconds. */
  tickMs: { mean: number; p99: number; worst: number };
  /** An upper estimate of what one client is sent each second, in kilobytes (as JSON). */
  kbPerClientSecond: number;
  broken: number;
  placed: number;
  refused: Record<string, number>;
  saves: number;
  /** What stood on the island, when it was the full one. */
  island: IslandCounts | null;
  /** Wall time of one banked hour (72,000 ticks of catch-up) on the same island, in milliseconds. */
  bankedHourMs: number;
}

/**
 * A transport that only counts. Messages are measured as JSON, and the shared
 * state as the JSON of the entries that changed since the last sync, which
 * every client gets. The real server packs both tighter, so this is a ceiling.
 */
class CountingTransport implements Transport {
  readonly bytes = new Map<string, number>();
  shared = 0;
  broken = 0;
  placed = 0;
  readonly refused: Record<string, number> = {};
  private last = new Map<string, string>();

  send(sessionId: string, message: ServerMessage): void {
    this.bytes.set(sessionId, (this.bytes.get(sessionId) ?? 0) + JSON.stringify(message).length);
    if (message.type === "reject") {
      this.refused[message.payload.reason] = (this.refused[message.payload.reason] ?? 0) + 1;
    }
  }

  close(_sessionId: string, reason: RejectReason): void {
    this.refused[`closed:${reason}`] = (this.refused[`closed:${reason}`] ?? 0) + 1;
  }

  sync(view: SyncView): void {
    const now = new Map<string, string>();
    for (const [key, player] of view.players) now.set(`p:${key}`, JSON.stringify(player));
    for (const [key, drop] of view.drops) now.set(`d:${key}`, JSON.stringify(drop));
    for (const [key, villager] of view.villagers) now.set(`v:${key}`, JSON.stringify(villager));
    for (const [key, text] of now) if (this.last.get(key) !== text) this.shared += text.length;
    for (const key of this.last.keys()) if (!now.has(key)) this.shared += key.length;
    this.last = now;
  }
}

interface Bot {
  sessionId: string;
  profileId: string;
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
  if (full) {
    await storage.saveWorld("load", wholeSave(full.state));
    storage.saves = 0;
  }
  let now = 1_000_000;
  const host = await WorldHost.create({
    worldId: "load",
    transport,
    storage,
    seed: options.seed,
    nowMs: now,
  });

  const bots: Bot[] = [];
  for (let i = 0; i < options.bots; i++) {
    const bot: Bot = {
      sessionId: `s${i}`,
      profileId: `bot${i}`,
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

  // Like a client, each bot asks for every chunk of the zone once.
  const zone = () => {
    const found = host.state.zones[HOME_ZONE];
    if (!found) throw new Error("no home zone");
    return found;
  };
  const { bounds } = zone();
  const coords: { cx: number; cy: number }[] = [];
  for (let cy = chunkCoord(bounds.minY); cy <= chunkCoord(bounds.maxY); cy++) {
    for (let cx = chunkCoord(bounds.minX); cx <= chunkCoord(bounds.maxX); cx++) {
      coords.push({ cx, cy });
    }
  }
  for (const bot of bots) {
    host.handleMessage(bot.sessionId, "requestChunks", { zoneId: HOME_ZONE, coords }, now);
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
  for (let tick = 0; tick < ticks; tick++) {
    now += TICK_MS;
    const startedAt = options.clock();
    for (const bot of bots) {
      if (bot.turnIn-- <= 0) {
        bot.turnIn = bot.rng.int(5, 30);
        bot.dx = bot.rng.pick(STEPS);
        bot.dy = bot.rng.pick(STEPS);
      }
      host.handleMessage(
        bot.sessionId,
        "input",
        { seq: ++bot.seq, dx: bot.dx, dy: bot.dy, leap: false, dtMs: TICK_MS },
        now,
      );
      if (bot.actIn-- <= 0) {
        bot.actIn = bot.rng.int(10, 40);
        act(bot);
      }
    }
    host.advance(now);
    times[tick] = options.clock() - startedAt;

    // Counted outside the timed part.
    const after = countBlocks();
    if (after < blocks) transport.broken += blocks - after;
    if (after > blocks) transport.placed += after - blocks;
    blocks = after;
    // Lets a save that has started finish, as the event loop would between real ticks.
    if (tick % 20 === 0) await host.settled();
  }
  await host.stop();

  // A banked hour: the whole island catches up 72,000 ticks at once (14).
  // As after a load: machines and growing things put their next moments on the queue first.
  const banked = new World(full?.state ?? host.state, { seed: options.seed });
  banked.step({ type: "refresh" });
  const bankedFrom = options.clock();
  banked.catchUp(72_000);
  const bankedHourMs = options.clock() - bankedFrom;

  const sorted = Float64Array.from(times).sort();
  let total = 0;
  for (const time of times) total += time;
  let sent = 0;
  for (const bytes of transport.bytes.values()) sent += bytes;
  const perClient = sent / options.bots + transport.shared;

  return {
    bots: options.bots,
    ticks,
    tickMs: {
      mean: total / ticks,
      p99: sorted[Math.floor(ticks * 0.99)] ?? 0,
      worst: sorted[ticks - 1] ?? 0,
    },
    kbPerClientSecond: perClient / 1000 / options.seconds,
    broken: transport.broken,
    placed: transport.placed,
    refused: transport.refused,
    saves: storage.saves,
    island: full?.counts ?? null,
    bankedHourMs,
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
  return problems;
}

/** Section 14 of the v0.1 and v0.2 specs. */
export const BUDGET = {
  perf: { meanTickMs: 2, worstTickMs: 10, kbPerClientSecond: 20, bankedHourMs: 200 },
} as const;

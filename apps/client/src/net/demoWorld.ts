import { HOME_ZONE, balance } from "@azalea/content";
import {
  FACINGS,
  INVENTORY_SLOTS,
  PLAYER_ACTIONS,
  PROTOCOL_VERSION,
  codeOf,
  CREATURE_ACTIONS,
  type ClientMessage,
  type ServerMessage,
  type PublicTileEntity,
} from "@azalea/protocol";
import {
  CHUNK_SIZE,
  EMPTY_GRID,
  bodyAt,
  encodeChunk,
  moveConfig,
  setBlocks,
  sortedChunks,
  stepMovement,
  type BlockChange,
  type Body,
  type MoveInput,
} from "@azalea/sim";
import { FIRST_SKY, type SyncedCreature, type SyncedPlayer } from "./GameConnection";
import { createSeq, createSnapshotFeed, type WorldLink } from "./WorldLink";
import { createWorldMirror, lookups } from "./WorldMirror";

/** 3 by 3 chunks, every column filled: the terrain the renderer check asks for (11.2). */
const SIZE = CHUNK_SIZE * 3;
const GROUND = 8;
const SELF = "demo-self";
const FRIEND = "demo-friend";
const PATCH_MS = 1000 / balance.net.patchHz;
const STEP_MS = 50;

/** A fixed scramble of a column, so the island is the same on every visit. */
function scramble(x: number, y: number): number {
  let n = (x * 374761393 + y * 668265263) | 0;
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

function buildIsland(): { changes: BlockChange[]; entities: PublicTileEntity[] } {
  const block = (id: string) => lookups.blockTable.numberOf(id);
  const dirt = block("block.dirt");
  const grass = block("block.grass");
  const planks = block("block.heartwood_planks");
  const slab = block("block.plank_slab");
  const tree = lookups.structure("structure.heartwood_tree");
  const changes: BlockChange[] = [];
  const entities: PublicTileEntity[] = [];
  const taken = new Set<string>();

  for (let y = 0; y < SIZE; y++) {
    for (let x = 0; x < SIZE; x++) {
      changes.push({ x, y, z: GROUND - 2, block: dirt }, { x, y, z: GROUND - 1, block: dirt });
      changes.push({ x, y, z: GROUND, block: grass });
    }
  }
  // Two raised terraces with slab steps, to see heights, fronts and hiding.
  for (const [x0, y0] of [
    [6, 8],
    [30, 28],
  ] as const) {
    for (let y = y0; y < y0 + 5; y++) {
      for (let x = x0; x < x0 + 7; x++) {
        changes.push({ x, y, z: GROUND + 1, block: planks });
        taken.add(`${x},${y}`);
      }
    }
    for (let x = x0 + 2; x < x0 + 5; x++) {
      changes.push({ x, y: y0 + 5, z: GROUND + 1, block: slab });
      taken.add(`${x},${y0 + 5}`);
    }
  }
  // Trees on a loose grid, away from the middle where the player starts.
  for (let y = 4; y < SIZE - 3; y += 6) {
    for (let x = 4; x < SIZE - 3; x += 6) {
      const tx = x + Math.floor(scramble(x, y) * 3) - 1;
      const ty = y + Math.floor(scramble(y, x) * 3) - 1;
      if (!tree || taken.has(`${tx},${ty}`) || Math.hypot(tx - 24, ty - 24) < 4) continue;
      if (Math.hypot(tx - 2, ty - 4) < 3) continue;
      taken.add(`${tx},${ty}`);
      for (const cell of tree.cells) {
        changes.push({
          x: tx + cell.dx,
          y: ty + cell.dy,
          z: GROUND + 1 + cell.dz,
          block: block(cell.block),
        });
      }
    }
  }
  const place = (def: string, x: number, y: number, state: PublicTileEntity["state"] = {}) => {
    if (taken.has(`${x},${y}`)) return;
    taken.add(`${x},${y}`);
    entities.push({ def, x, y, z: GROUND + 1, state });
  };
  place("te.workbench", 21, 21);
  place("te.wood_chest", 22, 21);
  place("te.compost_barrel", 23, 21, {
    accumulator: { units: 3, working: true, hasOutput: false },
  });
  place("te.azalea", 24, 21);
  place("te.sapling", 26, 21);
  for (let stage = 1; stage <= 4; stage++) {
    place("te.crop_turnip", 26 + stage, 23, { growable: { stage, thirsty: stage === 2 } });
  }
  for (let y = 0; y < SIZE; y++) {
    for (let x = 0; x < SIZE; x++) {
      if (scramble(x + 100, y + 100) < 0.06) place("te.tall_grass", x, y);
    }
  }
  return { changes, entities };
}

export interface DemoWorld {
  link: WorldLink;
  stop(): void;
}

/**
 * A world with nobody behind it: a filled island, a tiny stand-in for the
 * host that moves us by the shared rules, and a friend walking in circles.
 * Only for looking at the renderer (the /dev/terrain page). It speaks the
 * same messages as a real session, so the scene cannot tell the difference.
 */
export function createDemoWorld(options: { busy?: boolean } = {}): DemoWorld {
  const config = moveConfig(balance);
  const mirror = createWorldMirror();
  const feed = createSnapshotFeed();
  const island = buildIsland();

  mirror.apply({
    type: "welcome",
    payload: {
      protocolVersion: PROTOCOL_VERSION,
      sessionId: SELF,
      profileId: SELF,
      worldId: "demo",
      zoneId: HOME_ZONE,
      bounds: { minX: 0, minY: 0, maxX: SIZE - 1, maxY: SIZE - 1 },
      tick: 0,
      devTools: null,
      character: {
        inventory: Array.from({ length: INVENTORY_SLOTS }, () => null),
        weapons: [null, null, null],
        accessories: [null, null],
        armor: [null, null, null],
        backpackCards: [],
        selected: 0,
        appearance: { hair: 0, outfit: 0 },
        activity: null,
        health: 10,
        maxHearts: 5,
        pels: 0,
        journal: [],
        cookbook: [],
        backpack: false,
        catches: {},
        bindings: {},
        combatMode: "auto",
        friendship: {
          "villager.fern": { points: 300, talkedDay: 0, giftWeek: -1, gifts: 0, scenes: [] },
        },
        chains: {},
      },
      requests: [
        {
          villager: "villager.fern",
          kind: "bring",
          ref: { item: "item.turnip" },
          count: 3,
          doneBy: null,
        },
      ],
      merit: { merit: 0, earned: 0, today: [], lifetime: [], licenses: [] },
      locker: [],
      pet: null,
      callings: { active: null, ranks: [] },
      research: { points: {}, known: [], scanned: [] },
      mastery: { cooks: {}, signatures: {} },
      districts: [],
      projects: {},
      jobs: [],
      orders: [],
      pins: { shared: [], mine: [] },
      festival: null,
      rating: {
        stars: 0,
        parts: { villagers: 0, happiness: 0, decor: 0, greenery: 0, tidiness: 1, projects: 0 },
      },
      caravan: null,
      sky: { region: "region.home_skies", islands: [], drifting: [], voyage: null, song: false },
      voyage: null,
      eddy: null,
      chat: [],
      flags: [],
      quests: { done: [], claimed: [], pins: [], progress: {} },
      skills: {},
      modifiers: [],
      clock: { day: 1, tickOfDay: 0 },
      weather: { today: "weather.clear", current: 0 },
      blooms: 0,
      buds: 0,
      assist: false,
      filter: true,
      owner: true,
      plots: [],
    },
  });
  for (const chunk of sortedChunks(setBlocks(EMPTY_GRID, island.changes))) {
    mirror.apply({
      type: "chunk",
      payload: {
        zoneId: HOME_ZONE,
        cx: chunk.cx,
        cy: chunk.cy,
        bytes: new Uint8Array(encodeChunk(chunk.cells, lookups.blockTable)),
        tileEntities: island.entities.filter(
          (entity) =>
            Math.floor(entity.x / CHUNK_SIZE) === chunk.cx &&
            Math.floor(entity.y / CHUNK_SIZE) === chunk.cy,
        ),
      },
    });
  }

  const standing = 2 * GROUND + 2;
  const fight = createBusyFight(standing);
  let self: Body = bodyAt(24.5, 24.5, standing);
  let selfSeq = 0;
  let selfFacing: (typeof FACINGS)[number] = "down";
  let selfMovedAt = -Infinity;
  let friend: Body = bodyAt(18.5, 26.5, standing);
  let friendLeg = 0;
  let friendSteps = 0;
  let tick = 0;
  let now = 0;

  const facingOf = (dx: number, dy: number, before: (typeof FACINGS)[number]) =>
    dx < 0 ? "left" : dx > 0 ? "right" : dy < 0 ? "up" : dy > 0 ? "down" : before;

  const legs: readonly (readonly [-1 | 0 | 1, -1 | 0 | 1])[] = [
    [1, 0],
    [0, 1],
    [-1, 0],
    [0, -1],
  ];
  const stepFriend = () => {
    const [dx, dy] = legs[friendLeg % legs.length] ?? [0, 0];
    friend = stepMovement(friend, { dx, dy, leap: false, dtMs: STEP_MS }, mirror.view, config);
    friendSteps += 1;
    if (friendSteps >= 60) {
      friendSteps = 0;
      friendLeg += 1;
    }
  };

  const player = (
    sessionId: string,
    name: string,
    body: Body,
    facing: (typeof FACINGS)[number],
    walking: boolean,
    look: { hair: number; outfit: number },
    held: string,
    lastSeq: number,
  ): SyncedPlayer => ({
    sessionId,
    profileId: sessionId,
    name,
    x: body.x,
    y: body.y,
    h: body.h,
    facing: codeOf(FACINGS, facing),
    action: codeOf(PLAYER_ACTIONS, body.fallMs > 0 ? "falling" : walking ? "walk" : "idle"),
    held,
    hair: look.hair,
    outfit: look.outfit,
    lastSeq,
    woozy: false,
    line: 0,
  });

  const patch = () => {
    now += PATCH_MS;
    tick += 2;
    for (let i = 0; i < PATCH_MS / STEP_MS; i++) stepFriend();
    const [fdx, fdy] = legs[friendLeg % legs.length] ?? [0, 0];
    feed.push({
      tick,
      sky: FIRST_SKY,
      players: [
        player(
          SELF,
          "You",
          self,
          selfFacing,
          now - selfMovedAt <= PATCH_MS,
          { hair: 0, outfit: 0 },
          "item.wood_axe",
          selfSeq,
        ),
        player(
          FRIEND,
          "Friend",
          friend,
          facingOf(fdx, fdy, "down"),
          true,
          { hair: 1, outfit: 1 },
          "",
          0,
        ),
      ],
      drops: [
        {
          id: "demo-drop",
          item: "item.heartwood_log",
          count: 1,
          x: 25.5,
          y: 26.5,
          h: standing,
          blink: false,
        },
      ],
      // A neighbor standing about, so villagers can be seen without a Blooming.
      villagers: [{ id: "villager.fern", x: 23.5, y: 25.5, h: standing, facing: 0, action: 0 }],
      creatures: options.busy ? fight.creatures(tick) : [],
    });
    if (options.busy) for (const message of fight.messages(tick)) mirror.apply(message);
  };
  patch();
  const timer = setInterval(patch, PATCH_MS);

  const send = (message: ClientMessage) => {
    // Fern answers as a villager would, with every trade of hers and a home that needs a light.
    const verb = message.type === "interact" ? message.payload.verb : null;
    if (verb === "talk" || verb === "gift") {
      const fern = lookups.villager("villager.fern");
      mirror.apply({
        type: "talk",
        payload: {
          villager: "villager.fern",
          line: fern?.lines.morning[0] ?? "villager.fern.name",
          trades: lookups.recipesAt(fern?.station ?? "").map((recipe) => ({
            recipeId: recipe.id,
            left: recipe.dailyLimit ?? 1,
            pels: recipe.pels ?? 0,
            hearts: recipe.hearts ?? 0,
          })),
          missing: ["no_light"],
          buysLeft: fern?.buys?.perDay ?? 0,
          points: 300,
          gave: verb === "gift" ? "loved" : null,
          paid: 0,
          chain: { step: "chain.fern.1", progress: [1], ready: false },
          scene: null,
        },
      });
      return;
    }
    if (message.type !== "input") return;
    const { dodge, dx, dy, leap, dtMs } = message.payload;
    const input: MoveInput = { dx, dy, leap, dtMs, ...(dodge === true ? { dodge } : {}) };
    const before = self;
    self = stepMovement(self, input, mirror.view, config);
    selfSeq = message.payload.seq;
    selfFacing = facingOf(input.dx, input.dy, selfFacing);
    if (self.x !== before.x || self.y !== before.y) selfMovedAt = now;
  };

  return {
    link: {
      mirror,
      sessionId: SELF,
      send,
      nextSeq: createSeq(),
      snapshot: feed.snapshot,
      onSnapshot: feed.onSnapshot,
      rttMs: () => 0,
    },
    stop: () => clearInterval(timer),
  };
}

/** Weapons fired in turn by the busy fight, one of each class and most patterns (D-337). */
const BUSY_WEAPONS = [
  "weapon.twig_blade",
  "weapon.thistle_knives",
  "weapon.gale_longbow",
  "weapon.sprout_staff",
  "weapon.bloom_staff",
  "weapon.book_of_breezes",
  "weapon.storm_crossbow",
  "weapon.healing_parasol",
] as const;

/** Creatures of the busy fight: a ring of ordinary ones round a boss, each with a status. */
const BUSY_CREATURES = [
  "creature.puffbun",
  "creature.shellbug",
  "creature.thistle_imp",
  "creature.pollen_puff",
  "creature.firefly",
  "creature.snapdragon",
  "creature.gust_sprite",
  "creature.moss_mite",
  "creature.root_nibbler",
  "creature.sporeling",
  "creature.glowmoth",
  "creature.inkling",
] as const;

const BUSY_WINDUPS = ["ring", "shot", "slam", "wingbeat"] as const;

const BUSY_STATUSES = [
  "status.slowed",
  "status.singed",
  "status.poisoned",
  "status.shocked",
  "status.dizzy",
  "status.chilled",
] as const;

/**
 * A fight that never ends, for the draw-call check (v0.9 test 371): twelve
 * creatures and a Keeper round us, with a weapon firing, hits landing and a
 * wind-up every few patches, so every effect kind is on screen at once.
 */
function createBusyFight(standing: number) {
  const known = (id: string) => lookups.creature(id) !== undefined;
  const ring = BUSY_CREATURES.filter(known);
  const boss = known("creature.mycelial_mother") ? "creature.mycelial_mother" : null;
  const spot = (i: number, of: number, radius: number) => {
    const angle = (i / of) * Math.PI * 2;
    return { x: 24.5 + Math.cos(angle) * radius, y: 24.5 + Math.sin(angle) * radius };
  };
  const creatures = (tick: number): SyncedCreature[] => [
    ...ring.map((def, i) => {
      const at = spot(i + tick / 40, ring.length, 4);
      const status = BUSY_STATUSES[i % BUSY_STATUSES.length] ?? "status.slowed";
      return {
        id: String(i + 1),
        def,
        x: at.x,
        y: at.y,
        h: standing,
        facing: i % 4,
        action: codeOf(CREATURE_ACTIONS, i % 3 === 0 ? "windup" : "walk"),
        health: 255 - ((tick * 3 + i * 20) % 200),
        statuses: [status],
        statusEnds: [tick + 200],
      };
    }),
    ...(boss
      ? [
          {
            id: "99",
            def: boss,
            x: 24.5,
            y: 19.5,
            h: standing,
            facing: 0,
            action: codeOf(CREATURE_ACTIONS, "idle"),
            health: 128,
            statuses: ["status.shocked"],
            statusEnds: [tick + 200],
          },
        ]
      : []),
  ];
  const messages = (tick: number): ServerMessage[] => {
    const out: ServerMessage[] = [];
    const n = tick / 2;
    const weapon = BUSY_WEAPONS[n % BUSY_WEAPONS.length] ?? "weapon.twig_blade";
    const def = lookups.weapon(weapon);
    if (!def || ring.length === 0) return out;
    const target = n % ring.length;
    const at = spot(target + tick / 40, ring.length, 4);
    for (let attack = 0; attack < def.attacks.length; attack++) {
      out.push({
        type: "fired",
        payload: {
          profileId: SELF,
          villager: null,
          weapon,
          attack,
          x: 24.5,
          y: 24.5,
          tx: at.x,
          ty: at.y,
        },
      });
    }
    out.push({
      type: "hit",
      payload: {
        target: { kind: "creature", id: target + 1 },
        amount: 3 + (n % 7),
        crit: n % 5 === 0,
        heal: false,
        x: at.x,
        y: at.y,
        weapon,
        attack: 0,
      },
    });
    out.push({
      type: "hit",
      payload: {
        target: { kind: "player", profileId: SELF },
        amount: n % 4 === 0 ? 0 : 2,
        crit: false,
        heal: n % 6 === 0,
        x: 24.5,
        y: 24.5,
      },
    });
    if (n % 3 === 0) {
      out.push({
        type: "telegraph",
        payload: {
          creature: target + 1,
          attack: BUSY_WINDUPS[(n / 3) % BUSY_WINDUPS.length] ?? "ring",
          x: at.x,
          y: at.y,
          radius: 1.5,
          landsAtTick: tick + 16,
        },
      });
    }
    return out;
  };
  return { creatures, messages };
}

import { HOME_TEMPLATE, HOME_ZONE, zoneTemplates } from "@azalea/content";
import { INVENTORY_SLOTS, PROTOCOL_VERSION, type ServerMessage } from "@azalea/protocol";
import { CHUNK_SIZE, chunkCoord, chunkKey, encodeChunk, generateZone } from "@azalea/sim";
import { createWorldMirror, lookups, type WorldMirror } from "../net/WorldMirror";

type Welcome = Extract<ServerMessage, { type: "welcome" }>;
type ChunkMessage = Extract<ServerMessage, { type: "chunk" }>;

/** What a host sends a player who joins a fresh world: the welcome, then every chunk. Test use only. */
export function homeMessages(): { welcome: Welcome; chunks: ChunkMessage[] } {
  const template = zoneTemplates.find((entry) => entry.id === HOME_TEMPLATE);
  if (!template) throw new Error("the home template is missing");
  const zone = generateZone(template, lookups);
  const { bounds } = zone;

  const welcome: Welcome = {
    type: "welcome",
    payload: {
      protocolVersion: PROTOCOL_VERSION,
      sessionId: "s1",
      profileId: "p1",
      worldId: "w1",
      zoneId: HOME_ZONE,
      bounds,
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
        friendship: {},
        chains: {},
      },
      requests: [],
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
  };

  const chunks: ChunkMessage[] = [];
  for (let cy = chunkCoord(bounds.minY); cy <= chunkCoord(bounds.maxY); cy++) {
    for (let cx = chunkCoord(bounds.minX); cx <= chunkCoord(bounds.maxX); cx++) {
      const chunk = zone.grid.chunks.get(chunkKey(cx, cy));
      chunks.push({
        type: "chunk",
        payload: {
          zoneId: HOME_ZONE,
          cx,
          cy,
          bytes: chunk
            ? new Uint8Array(encodeChunk(chunk.cells, lookups.blockTable))
            : new Uint8Array(),
          tileEntities: [...zone.tileEntities.values()]
            .filter(
              (entity) =>
                Math.floor(entity.x / CHUNK_SIZE) === cx &&
                Math.floor(entity.y / CHUNK_SIZE) === cy,
            )
            .map(({ def, x, y, z }) => ({ def, x, y, z, state: {} })),
        },
      });
    }
  }
  return { welcome, chunks };
}

/** A mirror that has taken in a whole fresh home island. */
export function homeMirror(): WorldMirror {
  const mirror = createWorldMirror();
  const { welcome, chunks } = homeMessages();
  mirror.apply(welcome);
  for (const chunk of chunks) mirror.apply(chunk);
  return mirror;
}

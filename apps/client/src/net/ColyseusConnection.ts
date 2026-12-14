import {
  PROTOCOL_VERSION,
  RejectReasonSchema,
  WORLD_ROOM_NAME,
  parseServerMessage,
  rejectForCloseCode,
  serverMessages,
  unpackSchedule,
  type JoinOptions,
  type PlayerPresence,
} from "@azalea/protocol";
import type { WorldRoomState, ZoneSyncState } from "@azalea/protocol/colyseus";
import { ColyseusSDK } from "@colyseus/sdk";
import {
  FIRST_SKY,
  type GameConnection,
  type JoinOutcome,
  type RoomSnapshot,
} from "./GameConnection";
import { statusFields } from "./statusFields";

/** A character waiting out a disconnect is still in the world, but nobody is behind it. */
const isAway = (sessionId: string) => sessionId.startsWith("away:");

/** Everyone in the world, wherever they are. */
function playersOf(state: Partial<WorldRoomState> | undefined): PlayerPresence[] {
  const players: PlayerPresence[] = [];
  state?.roster?.forEach((player, sessionId) => {
    if (isAway(sessionId)) return;
    players.push({
      sessionId,
      profileId: player.profileId,
      name: player.name,
      isGuest: player.isGuest,
    });
  });
  return players;
}

function snapshotOf(state: Partial<WorldRoomState> | undefined): RoomSnapshot {
  const snapshot: RoomSnapshot = {
    tick: state?.tick ?? 0,
    players: [],
    drops: [],
    villagers: [],
    creatures: [],
    animals: [],
    carts: [],
    bugs: [],
    sky: {
      day: state?.day || FIRST_SKY.day,
      minute: state?.minute ?? FIRST_SKY.minute,
      weather: state?.weather || FIRST_SKY.weather,
      current: state?.current ?? FIRST_SKY.current,
      ...(state?.wind ? { wind: state.wind } : {}),
      ...(state?.forecast ? { forecast: state.forecast } : {}),
    },
  };
  // The view holds only the zone our player is in (v0.4, 3.2).
  state?.zones?.forEach((zone) => {
    addZone(snapshot, zone);
  });
  return snapshot;
}

function addZone(snapshot: RoomSnapshot, zone: ZoneSyncState): void {
  zone.players.forEach((player, sessionId) => {
    snapshot.players.push({
      sessionId,
      profileId: player.profileId,
      name: player.name,
      x: player.x,
      y: player.y,
      h: player.h,
      facing: player.facing,
      action: player.action,
      held: player.held,
      hair: player.hair,
      outfit: player.outfit,
      skin: player.skin,
      eyes: player.eyes,
      dye: player.dye,
      pet: player.pet,
      petX: player.petX,
      petY: player.petY,
      petH: player.petH,
      familiar: player.familiar,
      lastSeq: player.lastSeq,
      woozy: player.woozy,
      line: player.line,
      down: player.down,
      hearts: player.hearts,
      maxHearts: player.maxHearts,
      ...statusFields(player.statuses),
    });
  });
  zone.drops.forEach((drop, id) => {
    snapshot.drops.push({
      id,
      item: drop.item,
      count: drop.count,
      x: drop.x,
      y: drop.y,
      h: drop.h,
      blink: drop.blink,
    });
  });
  zone.villagers.forEach((villager, id) => {
    const { x, y, h, facing, action, health } = villager;
    snapshot.villagers.push({ id, x, y, h, facing, action, health });
  });
  zone.creatures.forEach((creature, id) => {
    const { def, x, y, h, facing, action, health } = creature;
    snapshot.creatures.push({
      id,
      def,
      x,
      y,
      h,
      facing,
      action,
      health,
      ...statusFields(creature.statuses),
      ...(creature.strands ? { strands: creature.strands } : {}),
      ...(creature.sky ? { sky: creature.sky } : {}),
    });
  });
  zone.animals.forEach((animal, id) => {
    const { def, x, y, h, asleep, ready, coat, young, genes } = animal;
    snapshot.animals?.push({ id, def, x, y, h, asleep, ready, coat, young, genes });
  });
  zone.bugs.forEach((bug, id) => {
    snapshot.bugs?.push({ id, def: bug.def, x: bug.x, y: bug.y, h: bug.h });
  });
  zone.carts.forEach((cart, id) => {
    const { item, x, y, h, cx, cy, cz, t, speed, wind, throttle } = cart;
    const from = (["n", "e", "s", "w"] as const).find((face) => face === cart.from) ?? "s";
    snapshot.carts?.push({
      id: Number(id),
      item,
      x,
      y,
      h,
      cx,
      cy,
      cz,
      from,
      t,
      speed,
      wind,
      behind: cart.behind < 0 ? null : cart.behind,
      riders: cart.riders ? cart.riders.split(",") : [],
      throttle,
      ...(cart.charge >= 0 ? { charge: cart.charge } : {}),
      ...(cart.schedule ? { schedule: unpackSchedule(cart.schedule) } : {}),
      ...(cart.stop ? { stop: cart.stop } : {}),
      ...(cart.why ? { why: cart.why } : {}),
    });
  });
}

/** GameConnection over a Colyseus room on the live server. */
export function createColyseusConnection(serverUrl: string): GameConnection {
  const sdk = new ColyseusSDK(serverUrl);

  return {
    async join(worldId, joinToken, handlers): Promise<JoinOutcome> {
      const options: JoinOptions = { worldId, protocolVersion: PROTOCOL_VERSION };
      sdk.auth.token = joinToken;
      try {
        const room = await sdk.joinOrCreate<WorldRoomState>(WORLD_ROOM_NAME, options);
        let left = false;

        room.onStateChange((state) => {
          handlers.onPlayers(playersOf(state));
          handlers.onState(snapshotOf(state));
        });
        for (const type of Object.keys(serverMessages)) {
          room.onMessage(type, (payload: unknown) => {
            // The host is trusted, but a message we cannot read must not crash a screen.
            const parsed = parseServerMessage(type, payload);
            if (parsed.ok) handlers.onMessage(parsed.message);
          });
        }
        room.onLeave((code) => {
          if (!left) handlers.onEnd(rejectForCloseCode(code) ?? "lost");
        });
        handlers.onPlayers(playersOf(room.state));
        handlers.onState(snapshotOf(room.state));

        return {
          ok: true,
          session: {
            sessionId: room.sessionId,
            send: (message) => {
              if (!left) room.send(message.type, message.payload);
            },
            leave: () => {
              left = true;
              void room.leave();
            },
          },
        };
      } catch (error) {
        // The server refuses a join with a RejectReason as the error message.
        const reason = RejectReasonSchema.safeParse(error instanceof Error ? error.message : "");
        return { ok: false, reason: reason.success ? reason.data : "lost" };
      }
    },
  };
}

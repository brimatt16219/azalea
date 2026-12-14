import { unpackSchedule, type PlayerPresence } from "@azalea/protocol";
import type { SyncView } from "@azalea/host";
import { FIRST_SKY, type RoomSnapshot } from "../net/GameConnection";
import { statusFields } from "../net/statusFields";

/** A character waiting out a disconnect is still in the world, but nobody is behind it. */
const isAway = (sessionId: string) => sessionId.startsWith("away:");

/** Everyone in the world, wherever they are, as the server's roster says. */
export function playersOfView(view: SyncView): PlayerPresence[] {
  const players: PlayerPresence[] = [];
  for (const [sessionId, player] of view.players) {
    if (isAway(sessionId)) continue;
    const { profileId, name, isGuest } = player;
    players.push({ sessionId, profileId, name, isGuest });
  }
  return players;
}

/**
 * What one session is sent of the host's shared state: the zone its own
 * player stands in (v0.4, 3.2), in the shape the Colyseus connection builds.
 * A local world runs the host in a worker and sends this (call 47).
 */
export function snapshotOfView(view: SyncView, sessionId: string): RoomSnapshot {
  const zoneId = view.players.get(sessionId)?.zoneId;
  const here = <T extends { zoneId: string }>(map: ReadonlyMap<string | number, T>) =>
    [...map].filter(([, value]) => value.zoneId === zoneId);
  return {
    tick: view.tick,
    players: here(view.players).map(([id, player]) => ({
      sessionId: String(id),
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
    })),
    drops: here(view.drops).map(([id, drop]) => ({
      id: String(id),
      item: drop.item,
      count: drop.count,
      x: drop.x,
      y: drop.y,
      h: drop.h,
      blink: drop.blink,
    })),
    villagers: here(view.villagers).map(([id, { x, y, h, facing, action, health }]) => ({
      id: String(id),
      x,
      y,
      h,
      facing,
      action,
      health,
    })),
    // Creatures and carts are keyed `zoneId:id`; the client knows them by their number.
    creatures: here(view.creatures).map(([, creature]) => ({
      id: String(creature.id),
      def: creature.def,
      x: creature.x,
      y: creature.y,
      h: creature.h,
      facing: creature.facing,
      action: creature.action,
      health: creature.health,
      ...statusFields(creature.statuses),
      ...(creature.strands ? { strands: creature.strands } : {}),
      ...(creature.sky ? { sky: creature.sky } : {}),
    })),
    bugs: here(view.bugs).map(([key, { def, x, y, h }]) => ({
      id: String(key).slice(String(key).lastIndexOf(":") + 1),
      def,
      x,
      y,
      h,
    })),
    animals: here(view.animals).map(
      ([id, { def, x, y, h, asleep, ready, coat, young, genes }]) => ({
        id: String(id),
        def,
        x,
        y,
        h,
        asleep,
        ready,
        coat,
        young,
        genes,
      }),
    ),
    carts: here(view.carts).map(([key, cart]) => ({
      id: Number(String(key).slice(cart.zoneId.length + 1)),
      item: cart.item,
      x: cart.x,
      y: cart.y,
      h: cart.h,
      cx: cart.cx,
      cy: cart.cy,
      cz: cart.cz,
      from: (["n", "e", "s", "w"] as const).find((face) => face === cart.from) ?? "s",
      t: cart.t,
      speed: cart.speed,
      wind: cart.wind,
      behind: cart.behind < 0 ? null : cart.behind,
      riders: cart.riders ? cart.riders.split(",") : [],
      throttle: cart.throttle,
      ...(cart.charge >= 0 ? { charge: cart.charge } : {}),
      ...(cart.schedule ? { schedule: unpackSchedule(cart.schedule) } : {}),
      ...(cart.stop ? { stop: cart.stop } : {}),
      ...(cart.why ? { why: cart.why } : {}),
    })),
    sky: {
      day: view.day || FIRST_SKY.day,
      minute: view.minute,
      weather: view.weather || FIRST_SKY.weather,
      current: view.current,
      ...(view.wind ? { wind: view.wind } : {}),
      ...(view.forecast ? { forecast: view.forecast } : {}),
    },
  };
}

import type { ClientMessage } from "@azalea/protocol";
import { cellKey, type Body, type ZoneBounds, type ZoneView } from "@azalea/sim";
import type { Prediction } from "./prediction";
import type { RoomSnapshot } from "../net/GameConnection";
import type { WorldLink } from "../net/WorldLink";
import { lookups, type MirrorChange, type WorldMirror } from "../net/WorldMirror";
import {
  boundsToView,
  cellToView,
  cellToWorld,
  gridToView,
  pointToWorld,
  turnValue,
  valueToWorld,
  zoneViewToView,
  type Turn,
} from "./view";

type Entities = WorldMirror["tileEntities"];
type Entity = Entities extends ReadonlyMap<string, infer E> ? E : never;

/** The tile entities keyed and turned for view space, read through from the mirror's own map. */
function entitiesToView(source: () => Entities, turn: Turn): Entities {
  const turned = new WeakMap<Entity, Entity>();
  const one = (entity: Entity): Entity => {
    let view = turned.get(entity);
    if (!view) {
      view = turnValue(entity, turn);
      turned.set(entity, view);
    }
    return view;
  };
  const worldKey = (key: string): string => {
    const [x = 0, y = 0, z = 0] = key.split(",").map(Number);
    const [wx, wy] = cellToWorld(x, y, turn);
    return cellKey(wx, wy, z);
  };
  const viewKey = (entity: Entity) => cellKey(one(entity).x, one(entity).y, entity.z);
  function* entries(): Generator<[string, Entity]> {
    for (const entity of source().values()) yield [viewKey(entity), one(entity)];
  }
  return {
    get: (key) => {
      const entity = source().get(worldKey(key));
      return entity && one(entity);
    },
    has: (key) => source().has(worldKey(key)),
    get size() {
      return source().size;
    },
    forEach(callback, thisArg) {
      for (const [key, entity] of entries()) callback.call(thisArg, entity, key, this);
    },
    entries,
    *keys() {
      for (const [key] of entries()) yield key;
    },
    *values() {
      for (const [, entity] of entries()) yield entity;
    },
    [Symbol.iterator]: entries,
  } as Entities;
}

/** Fields of the mirror that hold places, turned as a whole when the scene reads them. */
const TURNED_FIELDS = new Set<string>([
  "dungeon",
  "voyage",
  "aboard",
  "compass",
  "activity",
  "container",
  "machine",
  "jobs",
  "skyChart",
  "eddy",
  "ghosts",
  "golems",
]);

/**
 * The mirror as view space sees it (issue #233). Everything that holds a
 * place is turned when it is read; everything else is the mirror's own.
 */
function mirrorToView(mirror: WorldMirror, turn: Turn): WorldMirror {
  const tileEntities = entitiesToView(() => mirror.tileEntities, turn);
  const turnedFields = new Map<string, { from: unknown; to: unknown }>();
  let boundsMemo: { from: ZoneBounds; to: ZoneBounds } | null = null;
  return new Proxy(mirror, {
    get(target, property, receiver) {
      switch (property) {
        case "grid":
          return gridToView(target.grid, lookups.blockTable, turn);
        case "tileEntities":
          return tileEntities;
        case "view":
          return zoneViewToView(target.view, turn);
        case "bounds": {
          const bounds = target.bounds;
          if (!bounds) return bounds;
          if (boundsMemo?.from !== bounds)
            boundsMemo = { from: bounds, to: boundsToView(bounds, turn) };
          return boundsMemo.to;
        }
        case "chunkCoords":
          return () =>
            target.chunkCoords().map(({ cx, cy }) => {
              const [vx, vy] = cellToView(cx, cy, turn);
              return { cx: vx, cy: vy };
            });
        case "onChange":
          return (listener: (change: MirrorChange) => void) =>
            target.onChange((change) => listener(turnValue(change, turn)));
        default:
          break;
      }
      const value: unknown = Reflect.get(target, property, receiver);
      if (typeof property !== "string" || !TURNED_FIELDS.has(property)) {
        return typeof value === "function" ? value.bind(target) : value;
      }
      const memo = turnedFields.get(property);
      if (memo && memo.from === value) return memo.to;
      const to = turnValue(value, turn);
      turnedFields.set(property, { from: value, to });
      return to;
    },
  });
}

/**
 * Our own body's prediction seen from view space. It still runs in the
 * world, by the host's own movement rules on the world's own zone, since a
 * body is not the same shape on every side (D-169) and must never snap back
 * for being turned. Only what goes in and comes out is turned.
 */
export function predictionToView(
  prediction: Prediction,
  worldView: () => ZoneView,
  turn: Turn,
): Prediction {
  if (turn === 0) return prediction;
  const bodies = new WeakMap<Body, Body>();
  const toView = (body: Body): Body => {
    let view = bodies.get(body);
    if (!view) {
      view = turnValue(body, turn);
      bodies.set(body, view);
    }
    return view;
  };
  return {
    get body() {
      return toView(prediction.body);
    },
    get previous() {
      return toView(prediction.previous);
    },
    get pendingCount() {
      return prediction.pendingCount;
    },
    step(...[held, , pace]: Parameters<Prediction["step"]>) {
      const message = prediction.step(valueToWorld(held, turn), worldView(), pace);
      // The link turns what is sent back to the world on its way out.
      return message && turnValue(message, turn);
    },
    reconcile: (host) => prediction.reconcile(valueToWorld(host, turn), worldView()),
    settle: () => prediction.settle(worldView()),
    place(x, y, h) {
      const [wx, wy] = pointToWorld(x, y, turn);
      prediction.place(wx, wy, h);
    },
  };
}

/**
 * A link that shows the scene the world turned `turn` quarters (issue #233):
 * the mirror and every snapshot come turned into view space, and every
 * message the scene sends goes back to the world on its way out. The host
 * never knows the view turned.
 */
export function viewLink(link: WorldLink, turn: Turn): WorldLink {
  if (turn === 0) return link;
  const mirror = mirrorToView(link.mirror, turn);
  const snapshots = new WeakMap<RoomSnapshot, RoomSnapshot>();
  const snapshotToView = (snapshot: RoomSnapshot): RoomSnapshot => {
    let view = snapshots.get(snapshot);
    if (!view) {
      view = turnValue(snapshot, turn);
      snapshots.set(snapshot, view);
    }
    return view;
  };
  return {
    mirror,
    sessionId: link.sessionId,
    send: (message: ClientMessage) => link.send(valueToWorld(message, turn)),
    nextSeq: () => link.nextSeq(),
    snapshot: () => {
      const snapshot = link.snapshot();
      return snapshot && snapshotToView(snapshot);
    },
    onSnapshot: (listener) => link.onSnapshot((snapshot) => listener(snapshotToView(snapshot))),
    rttMs: () => link.rttMs(),
  };
}

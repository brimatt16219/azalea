import { thriftySpares } from "./gear";
import { addStack, takeFromSlot } from "./inventory";
import { place } from "./actions";
import { SIM_TICK_RATE } from "../context";
import { hidden, phialHit, ringOut, stunMachine, throwInto } from "./combat";
import type { Draft, ZoneDraft } from "./draft";
import {
  aimMirror,
  chargePiece,
  chargeStarSocket,
  checkPuzzle,
  fixtureRoleOf,
  growPad,
  pollinateLock,
  roomOfCell,
  shootLock,
  smokeWard,
} from "./dungeons";
import { chargeMachine } from "./spark";
import { lensGrow } from "./starlight";
import { createTileEntity } from "../world/tileEntities";
import type { TileEntityDef } from "@azalea/content";
import { growCrop, pick, showerAt } from "./growing";
import { statOf } from "./skills";
import type { GameReject, Player, SlingHit } from "./state";

/**
 * The way a shot goes: one of the four the character is drawn facing (#168).
 * The larger part of the aim wins, and on a diagonal, sideways, as the
 * character is drawn. Standing with no aim at all, down.
 */
export function facedWay(aim: { readonly dx: number; readonly dy: number }): [number, number] {
  if (aim.dx === 0 && aim.dy === 0) return [0, 1];
  return Math.abs(aim.dx) >= Math.abs(aim.dy) ? [Math.sign(aim.dx), 0] : [0, Math.sign(aim.dy)];
}

/**
 * The Seed Sling (docs/25-milestone-v0.4-spec.md, 5.12, D-114): a seed flies
 * from the player the way they last walked, up to the sling's range, and does
 * what the first thing in its way asks. In a dungeon it rings a bellflower,
 * grows a leaf pad from a socket over the gap beyond it, pops a puff pod,
 * plugs (or unplugs) a wind vent, opens a gate that waits for the dungeon's
 * item, and goes into a yawning Keeper's mouth. At home it plants the first
 * seed in the bag on empty farmland, and knocks ripe fruit from leaves. It
 * never does damage, and only a planted seed is used up.
 */

/** How far a seed moves between looks, in tiles. */
const STEP = 0.25;
/** How close a seed passes to a creature to hit it, in tiles. */
const HIT = 0.6;
/** How high above the ground a tree's fruit can hang, in layers. */
const CANOPY = 6;

export function slingShot(
  draft: Draft,
  player: Player,
  zone: ZoneDraft,
  item: string,
  use: {
    range: number;
    pad: string;
    charge?: true | undefined;
    phial?: true | undefined;
    bellows?: true | undefined;
    lens?: true | undefined;
  },
): GameReject | undefined {
  // The Phial Sling shoots the aspect it is loaded with (v0.7, 5.10).
  const aspect = use.phial ? loadedAspect(draft, player, zone, item) : undefined;
  if (use.phial && aspect === undefined) return "missing";
  // The Bellows puffs what it was loaded with in a dungeon (v0.8, 5.15); at home it is a seed sling.
  const held = player.inventory[player.selected];
  const carried =
    held?.item === item && held.inst && "loaded" in held.inst ? held.inst.loaded : undefined;
  const load = use.bellows && zone.dungeon ? carried : undefined;
  // At home the glove waits between throws (6.11).
  const wait = draft.balance.foundryIsland.gloveWaitSec * SIM_TICK_RATE;
  // The battery belt (5.9) gives a throw more before the wait begins.
  const throws = use.charge ? 1 + Math.max(0, statOf(draft, player, ["gloveThrows"]).add) : 1;
  const waiting = draft.tick < (player.gloveAt ?? -Infinity) + wait;
  if (use.charge && !zone.dungeon && waiting && (player.gloveShots ?? 0) >= throws) {
    return "not_ready";
  }
  const { body } = player;
  const [dx, dy] = facedWay(player.aim);
  const ground = Math.ceil(body.h / 2) - 1;
  const own = `${Math.floor(body.x)},${Math.floor(body.y)}`;
  const seen = new Set<string>([own]);
  let tx = body.x;
  let ty = body.y;
  let hit: SlingHit = null;
  let puzzleCell: { x: number; y: number } | undefined;
  // The last open cell the shot passed: where a shot of Light at home lands (D-268).
  let open: { x: number; y: number } | undefined = zone.isEmpty(
    Math.floor(body.x),
    Math.floor(body.y),
    ground + 1,
  )
    ? { x: Math.floor(body.x), y: Math.floor(body.y) }
    : undefined;

  for (let travelled = STEP; travelled <= use.range && hit === null; travelled += STEP) {
    tx = body.x + dx * travelled;
    ty = body.y + dy * travelled;
    // A creature in the way: a Keeper's open mouth takes the seed, anything else shrugs it off.
    // One hiding in a bell or a cap is not in the way: the shot goes on to what it hides in.
    const creature = zone.combat.creatures.find(
      (one) =>
        one.health > 0 &&
        !hidden(one) &&
        Math.abs(one.h - body.h) < 2 &&
        Math.hypot(one.x - tx, one.y - ty) <= HIT,
    );
    if (creature) {
      if (throwInto(draft, zone, creature.id, item)) hit = "creature";
      else if (use.charge && stunMachine(draft, zone, creature.id)) hit = "stunned";
      else if (aspect) hit = phialHit(draft, zone, creature.id, aspect, player.profileId);
      break;
    }
    const x = Math.floor(tx);
    const y = Math.floor(ty);
    const key = `${x},${y}`;
    if (seen.has(key)) continue;
    seen.add(key);

    const entity = zone.entity(x, y, ground + 1);
    const fixture = entity?.state.fixture;
    const role = entity ? fixtureRoleOf(draft, entity.def) : undefined;
    if (entity && fixture && role) {
      if (role === "bell" && fixture.look !== "rung") {
        // A boss hiding among the bells comes out where one is rung (the Bookwyrm, 5.9).
        ringOut(draft, zone, x, y);
        zone.putEntity({
          ...entity,
          state: { ...entity.state, fixture: { ...fixture, look: "rung" } },
        });
        hit = "bell";
      } else if (
        role === "socket" &&
        fixture.look !== "grown" &&
        roomOfCell(draft, zone, x, y)?.def.puzzle?.kind !== "vine"
      ) {
        zone.putEntity({
          ...entity,
          state: { ...entity.state, fixture: { ...fixture, look: "grown" } },
        });
        growPad(draft, zone, x, y, ground, dx, dy, use.pad);
        hit = "socket";
      } else if (role === "pod") {
        zone.removeEntity(x, y, ground + 1);
        hit = "pod";
      } else if (role === "vent") {
        const plugged = fixture.look === "plugged";
        const look = plugged ? null : "plugged";
        zone.putEntity({ ...entity, state: { ...entity.state, fixture: { ...fixture, look } } });
        hit = plugged ? "unplug" : "vent";
      } else if (role === "aspect_lock" && aspect && shootLock(draft, zone, entity, aspect)) {
        hit = "lock";
      } else if (
        role === "cross_lock" &&
        load &&
        load !== "smoke" &&
        pollinateLock(draft, zone, entity, load)
      ) {
        hit = "pollen";
      } else if (role === "comb_ward" && load === "smoke" && smokeWard(draft, zone, entity)) {
        hit = "smoke";
      } else if (use.lens && chargeStarSocket(draft, zone, entity)) {
        hit = "star";
      } else if (use.lens && aimMirror(draft, zone, entity, [dx, dy])) {
        hit = "mirror";
      } else if (use.charge && chargePiece(draft, zone, entity)) {
        hit = role === "pylon" ? "pylon" : "powered";
      } else if (entity.state.door && fixture.lock === "item" && !entity.state.door.open) {
        zone.putEntity({ ...entity, state: { ...entity.state, door: { open: true } } });
        hit = "gate";
      }
      if (hit !== null) {
        puzzleCell = { x, y };
        break;
      }
    }
    // At home the glove powers the first machine it meets (6.11).
    if (use.charge && !zone.dungeon && entity && chargeMachine(draft, zone, entity)) {
      // The first throw of a round starts its wait; the belt's next ones only count.
      draft.setPlayer(
        waiting
          ? { ...player, gloveShots: (player.gloveShots ?? 0) + 1 }
          : { ...player, gloveAt: draft.tick, gloveShots: 1 },
      );
      hit = "machine";
      break;
    }
    // At home the Starbeam Lens grows the crystal in a lightwell a size, once a night (5.8).
    if (use.lens && !zone.dungeon && entity && lensGrow(draft, zone, entity)) {
      hit = "lightwell";
      break;
    }
    if (use.lens) {
      // The lens's beam does nothing else at home.
    } else if (!zone.dungeon && aspect) {
      // At home a phial does what its aspect does, where it lands (5.10).
      const did = phialAtHome(draft, zone, aspect, x, y, ground);
      if (did) {
        hit = did;
        break;
      }
    } else if (!zone.dungeon) {
      // At home: ripe fruit hanging over the line, then empty farmland.
      if (knockFruit(draft, player, zone, x, y, ground)) {
        hit = "fruit";
        break;
      }
      if (plantSeed(draft, player, zone, x, y, ground)) {
        hit = "planted";
        break;
      }
    }
    // A wall, or something standing, stops the seed. A gap does not.
    if (zone.blockDef(x, y, ground + 1)?.solid) break;
    if (entity && zone.entityDef(entity)?.blocksMovement && !entity.state.door?.open) break;
    if (zone.isEmpty(x, y, ground + 1)) open = { x, y };
  }
  // At home a shot of Light leaves a lamp where it lands, until 6:00 (5.10, D-268).
  if (aspect === "aspect.light" && !zone.dungeon && hit === null && open) {
    zone.putEntity(createTileEntity(LAMP_DEF(draft), open.x, open.y, ground + 1));
    hit = "lamp";
  }

  // At home a phial shot that did something spends a phial (5.10).
  if (aspect && !zone.dungeon && hit !== null) spendPhial(draft, player.profileId, zone, aspect);
  draft.out.push({
    type: "slung",
    zoneId: zone.id,
    profileId: player.profileId,
    tool: aspect ? "phial" : use.bellows ? "bellows" : use.lens ? "lens" : "sling",
    ...(aspect ? { aspect } : {}),
    ...(load ? { load } : {}),
    x: body.x,
    y: body.y,
    tx,
    ty,
    hit,
  });
  if (puzzleCell) {
    const room = roomOfCell(draft, zone, puzzleCell.x, puzzleCell.y);
    if (room) checkPuzzle(draft, zone, room);
  }
  return undefined;
}

/** Ripe fruit in the column over a cell falls to the one who shot (picked as by hand). */
function knockFruit(
  draft: Draft,
  player: Player,
  zone: ZoneDraft,
  x: number,
  y: number,
  ground: number,
): boolean {
  for (let z = ground + 1; z <= ground + CANOPY; z++) {
    if (zone.blockDef(x, y, z)?.harvest) {
      return pick(draft, player, zone, { x, y, z }) === undefined;
    }
  }
  return false;
}

/** Empty farmland takes the first seed in the bag. */
function plantSeed(
  draft: Draft,
  player: Player,
  zone: ZoneDraft,
  x: number,
  y: number,
  ground: number,
): boolean {
  if (!zone.blockDef(x, y, ground)?.tags.includes("farmland")) return false;
  if (!zone.isEmpty(x, y, ground + 1)) return false;
  const slot = player.inventory.findIndex((stack) => {
    const item = stack ? draft.lookups.item(stack.item) : undefined;
    return item?.tags.includes("seed") === true && item.places !== undefined;
  });
  if (slot < 0) return false;
  const action = { type: "place", profileId: player.profileId, slot, x, y, z: ground + 1 } as const;
  const seed = player.inventory[slot];
  if (place(draft, player, zone, action, false) !== undefined) return false;
  // A Thrifty shot at home plants the seed and keeps it (5.7).
  const now = draft.player(player.profileId);
  if (seed && now && thriftySpares(draft, now)) {
    const back = addStack(now.inventory, { ...seed, count: 1 }, draft.lookups.item);
    if (back.left === 0) draft.setPlayer({ ...now, inventory: back.slots });
  }
  return true;
}

/** A phial of an aspect: `aspect.stone` is held as `item.phial_stone`. */
function phialOf(aspect: string): string {
  return `item.phial_${aspect.slice("aspect.".length)}`;
}

/**
 * The aspect the Phial Sling shoots (5.10): what it was loaded with. In a
 * dungeon that never runs out. At home it needs a phial of it in the bag, and
 * a sling not yet loaded takes the aspect of the first phial in the bag.
 */
function loadedAspect(
  draft: Draft,
  player: Player,
  zone: ZoneDraft,
  item: string,
): string | undefined {
  const held = player.inventory.find((one) => one?.item === item);
  const inst = held?.inst;
  const loaded = inst && "loaded" in inst ? inst.loaded : undefined;
  if (zone.dungeon) return loaded;
  // With the phial belt worn, the jars near the character count as the bag (D-268).
  const phials = [
    ...player.inventory.flatMap((one) =>
      one && draft.lookups.item(one.item)?.tags.includes("phial") ? [one.item] : [],
    ),
    ...beltJars(draft, player, zone).map((jar) => phialOf(jar.aspect)),
  ];
  if (loaded) return phials.includes(phialOf(loaded)) ? loaded : undefined;
  const first = draft.lookups.aspects.find((one) => phials.includes(phialOf(one.id)));
  return first?.id;
}

/**
 * The jars the phial belt reaches (D-268): at home, holding phials, within its
 * `phialDraw` of the character on any layer, nearest first. None without it.
 */
export function beltJars(
  draft: Draft,
  player: Player,
  zone: ZoneDraft,
): { x: number; y: number; z: number; aspect: string }[] {
  const reach = statOf(draft, player, ["phialDraw"]).add;
  if (reach <= 0 || zone.dungeon) return [];
  const { x, y } = player.body;
  const found: { x: number; y: number; z: number; aspect: string; far: number }[] = [];
  for (const entity of zone.tileEntities.values()) {
    const jar = entity.state.jar;
    if (!jar || jar.count <= 0) continue;
    const far = Math.hypot(entity.x + 0.5 - x, entity.y + 0.5 - y);
    if (far <= reach)
      found.push({ x: entity.x, y: entity.y, z: entity.z, aspect: jar.aspect, far });
  }
  return found
    .sort((a, b) => a.far - b.far || a.y - b.y || a.x - b.x || a.z - b.z)
    .map(({ far, ...jar }) => {
      void far;
      return jar;
    });
}

/**
 * Takes one phial of an aspect, unless a Thrifty roll spares it: from the
 * nearest jar the phial belt reaches, else from the bag (D-268).
 */
function spendPhial(draft: Draft, profileId: string, zone: ZoneDraft, aspect: string): void {
  const player = draft.player(profileId);
  if (!player || thriftySpares(draft, player)) return;
  const jarAt = beltJars(draft, player, zone).find((one) => one.aspect === aspect);
  const jar = jarAt ? zone.entity(jarAt.x, jarAt.y, jarAt.z) : undefined;
  if (jar?.state.jar) {
    zone.putEntity({
      ...jar,
      state: { ...jar.state, jar: { ...jar.state.jar, count: jar.state.jar.count - 1 } },
    });
    return;
  }
  const slot = player.inventory.findIndex((one) => one?.item === phialOf(aspect));
  const taken = slot >= 0 ? takeFromSlot(player.inventory, slot, 1) : undefined;
  if (!taken) return;
  draft.setPlayer({ ...player, inventory: taken.slots });
  draft.out.push({ type: "inventory", profileId });
}

/**
 * A phial at home, on the cell it passes (5.10): Growth grows a crop there a
 * stage (each crop once a day), Water waters the farmland round it. Other
 * aspects do nothing at home and fly on.
 */
function phialAtHome(
  draft: Draft,
  zone: ZoneDraft,
  aspect: string,
  x: number,
  y: number,
  ground: number,
): "grew" | "watered" | null {
  if (aspect === "aspect.growth") {
    const key = `phial_grew:${zone.id}:${x},${y},${ground + 1}`;
    if ((draft.daily[key] ?? 0) > 0) return null;
    if (!showerAt(draft, zone, { x, y, z: ground + 1 })) return null;
    draft.daily = { ...draft.daily, [key]: 1 };
    return "grew";
  }
  if (aspect === "aspect.water") {
    // It lands on the first farmland it passes, and waters round it.
    if (!zone.blockDef(x, y, ground)?.tags.includes("farmland")) return null;
    const r = draft.balance.phialSling.waterRadius;
    let any = false;
    for (let dy = -r; dy <= r; dy++) {
      for (let dx = -r; dx <= r; dx++) {
        const target = zone.blockDef(x + dx, y + dy, ground)?.becomes?.water;
        if (!target) continue;
        zone.setBlock(x + dx, y + dy, ground, target);
        // A crop that was waiting for water drinks at once.
        const above = zone.entity(x + dx, y + dy, ground + 1);
        if (above?.state.growable?.thirsty) growCrop(draft, zone, above);
        any = true;
      }
    }
    return any ? "watered" : null;
  }
  return null;
}

/**
 * At home the Phial Sling in hand is loaded from a jar of phials (5.10): it
 * takes the jar's aspect and leaves the phials where they are; each shot then
 * spends one from the bag. Null when the hand holds no Phial Sling.
 */
export function loadFromJar(
  draft: Draft,
  player: Player,
  zone: ZoneDraft,
  cell: { x: number; y: number; z: number },
): GameReject | undefined | null {
  const held = player.inventory[player.selected];
  const use = held ? draft.lookups.item(held.item)?.use : undefined;
  if (!held || use?.kind !== "sling" || !use.phial) return null;
  const jar = zone.entity(cell.x, cell.y, cell.z)?.state.jar;
  const aspect = jar && jar.count > 0 ? jar.aspect : undefined;
  if (!aspect || !draft.lookups.aspect(aspect)) return "missing";
  const inventory = [...player.inventory];
  inventory[player.selected] = { ...held, inst: { loaded: aspect } };
  draft.setPlayer({ ...player, inventory });
  draft.out.push({ type: "inventory", profileId: player.profileId });
  return undefined;
}

/** The lamp a shot of Light leaves at home (D-268). */
const LAMP = "te.phial_lamp";
function LAMP_DEF(draft: Draft): TileEntityDef {
  const def = draft.lookups.tileEntityDef(LAMP);
  if (!def) throw new Error(`${LAMP} is not in content`);
  return def;
}

/** At 6:00 every lamp a shot of Light left goes out (5.10, D-268). */
export function lampsMorning(draft: Draft): void {
  for (const zoneId of draft.liveZoneIds()) {
    const zone = draft.zone(zoneId);
    if (!zone || zone.dungeon) continue;
    const lamps = [...zone.tileEntities.values()].filter((one) => one.def === LAMP);
    for (const lamp of lamps) zone.removeEntity(lamp.x, lamp.y, lamp.z);
  }
}

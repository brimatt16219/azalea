import {
  DISPLAYS,
  MUSEUM_WINGS,
  balance,
  content,
  en,
  museum,
  recipes,
  spellCost,
  type RecipeDef,
  type StringKey,
  type TileEntityDef,
} from "@azalea/content";
import type { InteractVerb, ItemStack, PublicTileEntity, RejectReason } from "@azalea/protocol";
import {
  ZONE_LAYERS,
  blockAt,
  bodyOverlapsCell,
  cellKey,
  componentOf,
  inBounds,
  inReach,
  toolOf,
  turned,
  toolStats,
  type GameLookups,
  type Grid,
  type MoveConfig,
  type ToolRules,
  type ZoneBounds,
} from "@azalea/sim";
import { cutOf, type Cutaway } from "./cutaway";
import { bindReject, nectarNodeOf, nectarPieces } from "./nectar";
import { sparkNodeOf, wireReject } from "./wires";
import { LAYER, TILE, facesAt, topPy } from "./strips";
import { bloomReady, type BloomProgress } from "./azalea";

/**
 * Whether a station has a list to craft from. A station whose recipes are all
 * worked by hand (a sieve) has none, so there is no screen to open at it.
 */
export function hasCraftList(station: string): boolean {
  const all: readonly RecipeDef[] = recipes;
  return all.some((recipe) => recipe.station === station && !recipe.loot);
}

/** A thing's name as it reads inside a sentence: "Feed it leaves". */
const nameOf = (item: string) => {
  const name = en[`item.${item.slice("item.".length)}.name` as StringKey] ?? item;
  return name.charAt(0).toLowerCase() + name.slice(1);
};

/**
 * Whether bone meal would still help what grows here, as far as this side can
 * tell: a crop short of ripe, a flower not in bloom, any sapling.
 */
function canFertilize(
  lookups: GameLookups,
  def: { components: readonly { kind: string }[] },
  state: PublicTileEntity["state"],
): boolean {
  const growable = def.components.find((component) => component.kind === "growable");
  const id = growable && "species" in growable ? String(growable.species) : "";
  const species = lookups.species(id);
  const stage = state.growable?.stage ?? 1;
  if (!species) return false;
  if (species.kind === "tree") return true;
  if (species.kind === "flower") return stage < 2;
  return stage < species.stages;
}

/** The crop species a tile entity grows, if it grows one. */
function cropOf(lookups: GameLookups, def: { components: readonly { kind: string }[] }) {
  const growable = def.components.find((component) => component.kind === "growable");
  const species =
    growable && "species" in growable ? lookups.species(String(growable.species)) : undefined;
  return species?.kind === "crop" ? species : undefined;
}

/** The flower species a tile entity grows, if it grows one. */
function flowerOf(lookups: GameLookups, def: { components: readonly { kind: string }[] }) {
  const growable = def.components.find((component) => component.kind === "growable");
  const species =
    growable && "species" in growable ? lookups.species(String(growable.species)) : undefined;
  return species?.kind === "flower" ? species : undefined;
}

/** A season's name as it reads in a line. */
const seasonName = (lookups: GameLookups, id: string) => {
  const key = lookups.seasons.find((season) => season.id === id)?.name;
  return key ? (en[key as StringKey] ?? id) : id;
};

/** The next season a crop grows in, counting on from the one now. */
export function nextSeasonOf(
  lookups: GameLookups,
  seasons: readonly string[],
  now: string | undefined,
): string | undefined {
  const order = lookups.seasons.map((season) => season.id);
  const from = now ? order.indexOf(now) : -1;
  for (let step = 1; step <= order.length; step++) {
    const id = order[(from + step) % order.length];
    if (id && seasons.includes(id)) return id;
  }
  return undefined;
}

/**
 * Days from `day` (the calendar day, from 1) until `season` next begins. Zero
 * when it is the season now. The seasons follow each other in content order.
 */
export function daysUntilSeason(lookups: GameLookups, season: string, day: number): number {
  const order = lookups.seasons.map((one) => one.id);
  const per = balance.time.daysPerSeason;
  const at = Math.floor((day - 1) / per) % order.length;
  const target = order.indexOf(season);
  if (target < 0) return 0;
  const steps = (target - at + order.length) % order.length;
  return steps === 0 ? 0 : steps * per - ((day - 1) % per);
}

/** "Resting until Autumn", with how many days that is when the day is known. */
function restLine(
  lookups: GameLookups,
  key: "ui.note.resting" | "ui.note.willRest",
  next: string,
  day: number | undefined,
): Prompt {
  const season = seasonName(lookups, next);
  if (day === undefined) return { key, vars: { season } };
  const days = daysUntilSeason(lookups, next, day);
  if (days <= 0) return { key, vars: { season } };
  const counted = key === "ui.note.resting" ? "ui.note.restingDays" : "ui.note.willRestDays";
  return { key: counted, vars: { season, days } };
}

const FLAT_SIDES = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
] as const;

/**
 * Whether the machine in a cell is warm enough to work: the same rule as the
 * host's (6.3), read from the mirror. A machine that needs no heat always is.
 */
export function warmEnough(
  world: { readonly tileEntities: AimWorld["tileEntities"] },
  lookups: GameLookups,
  cell: Cell,
): boolean {
  const entity = world.tileEntities.get(cellKey(cell.x, cell.y, cell.z));
  const needs = componentOf(entity && lookups.tileEntityDef(entity.def), "processor")?.needsHeat;
  if (needs === undefined) return true;
  for (const [dx, dy] of FLAT_SIDES) {
    for (let far = 1; far <= balance.machines.heatRange; far++) {
      const source = world.tileEntities.get(cellKey(cell.x + dx * far, cell.y + dy * far, cell.z));
      const heat = componentOf(source && lookups.tileEntityDef(source.def), "heat");
      if (heat && heat.value >= needs) return true;
    }
  }
  return false;
}

/** Whether an item is something a recipe input asks for. */
function fits(lookups: GameLookups, ref: RecipeDef["inputs"][number]["ref"], item: string) {
  return "item" in ref ? ref.item === item : lookups.item(item)?.tags.includes(ref.tag) === true;
}

/** The way a block put down now would face: the way its builder looks. */
const WAY = { up: "n", right: "e", down: "s", left: "w" } as const;

export interface Cell {
  x: number;
  y: number;
  z: number;
}

/**
 * What the aim rests on (11.3): a face of a block, or open sky. Sky has no
 * depth, so it is kept as a column and a row of the picture, and becomes a
 * cell once a layer is chosen.
 */
/** Open sky carries the height on the picture it was picked at, in world pixels, so each layer can find its own row. */
export type Pick = ({ kind: "top" | "front" } & Cell) | { kind: "sky"; x: number; py: number };

/** The cell of layer `z` whose top would sit under a spot of open sky. */
export function skyCell(pick: { x: number; py: number }, z: number): Cell {
  return { x: pick.x, y: Math.floor((pick.py + (z + 1) * LAYER) / TILE), z };
}

/** Where the top face of a cell starts, or its front when that is what was picked. */
function faceTop(cell: Cell, kind: "top" | "front"): number {
  return topPy(cell.y, cell.z) + (kind === "top" ? 0 : TILE);
}

/** The parts of the world the aim rules read. A `WorldMirror` fits. */
export interface AimWorld extends BloomProgress {
  readonly grid: Grid;
  readonly tileEntities: ReadonlyMap<string, PublicTileEntity>;
  readonly bounds: ZoneBounds | null;
  /** World flags that are set, and what the museum shows (v0.8, 5.10). */
  readonly flags?: readonly string[];
  readonly museum?: readonly string[];
}

export interface Actor {
  body: { x: number; y: number; h: number };
  /** The stack in the selected slot. */
  held: ItemStack | null;
  /** Which bag slot that is. */
  slot?: number;
  busy: boolean;
  /** The way the body looks. A block that turns is placed facing this way. */
  facing?: "down" | "up" | "left" | "right";
  /** Every body in the zone, ours included: nobody may be built into. */
  bodies: readonly { x: number; y: number; h: number }[];
  /** The season the world is in, for what crops say about it. */
  season?: string | undefined;
  /** The calendar day (from 1), for how long a resting crop waits (issue #166). */
  day?: number | undefined;
  /** Our fishing line while it is out: then the use button works the line, whatever is aimed at (6.8). */
  line?: { state: "waiting" | "bite" | "reeling"; at: Cell } | null;
  /** The community project whose site we are placing, chosen at the notice board (5.6). */
  placing?: string | null;
  /** A job being given at the board (6.7): its kind, and whether its site is picked yet. */
  assigning?: { kind: string; step: "site" | "chest"; prompt?: string } | null;
  /** Quarter turns for a structure that turns (a kit, a project), from build mode's facing. */
  turn?: number;
  /** The Chef's knife is in the bag: a kitchen's stations answer from across its room (v0.7, 5.1). */
  knife?: boolean;
  /** A knife of any kind is in the bag: the cutting board slices (v0.8, call 33). */
  slicer?: boolean;
  /** Where something is buried in this zone and marked for us (D-186). */
  buried?: readonly (readonly [number, number])[];
  /** The connector a wire is being strung from, with a spool in hand (v0.6, 6.2). */
  wireFrom?: Cell | null;
  /** The spreader the Tending Wand picked first, to bind to the next piece (v0.7, 6.2). */
  bindFrom?: Cell | null;
  /** What we have scanned with a lens, by def id (v0.7, 5.6). */
  scanned?: readonly string[];
  /** The entries of the Field Journal we know (v0.7, 5.6): the lens upgrades read further. */
  known?: readonly string[];
  /** A creature or a drop standing on a cell, which a lens reads before the cell (D-255). */
  standingOn?: (x: number, y: number) => string | undefined;
}

/** One ground cell under a structure's ghost: free to build on or not. */
export interface FootCell extends Cell {
  ok: boolean;
}

/** A community project's site, standing until its opening (6.6). */
const PROJECT_SITE = "te.project_site";

export interface Prompt {
  key: StringKey;
  vars?: Record<string, string | number>;
}

export type UseAction =
  | { kind: "place"; cell: Cell }
  | { kind: "interact"; verb: InteractVerb; cell: Cell }
  /** Opens a station's craft screen. The host is only asked when something is crafted. */
  | { kind: "station"; cell: Cell; station: string }
  /** Opens a notice board's screen (11.1). Orders are filled from there. */
  | { kind: "board"; cell: Cell }
  /**
   * Puts up a house kit from the bag slot, or a project's site, with its
   * origin on the ground cell aimed at, turned (5.6). The footprint is the ghost.
   */
  | {
      kind: "structure";
      cell: Cell;
      rotation: number;
      slot: number | null;
      project: string | null;
      footprint: readonly FootCell[];
    }
  /** Picks a job's site, then its chest, for the job being given (6.7). */
  | { kind: "jobPick"; cell: Cell }
  /** A sign to read and write, a mirror to change our look (v0.4, calls 26 and 27). */
  | { kind: "sign" | "mirror"; cell: Cell }
  /** A district banner, to pick its kind (v0.8, 5.8). */
  | { kind: "banner"; cell: Cell }
  /** A workshop sign: its kind, lines and ledger (v0.8, 5.7). */
  | { kind: "workshop"; cell: Cell }
  /** A duct or an extractor: its list and priority (v0.6, 11.1). */
  | { kind: "duct"; cell: Cell }
  /** A sensor's, gate's or note block's settings (v0.6, 11.1). */
  | { kind: "signal"; cell: Cell }
  /** The probe in hand on a signal piece: its network's values (5.5). */
  | { kind: "probe"; cell: Cell }
  /** A game table, to sit at and play Petal Draughts (6.13). */
  | { kind: "draughts"; cell: Cell }
  /** Opens the Helm, to sail home to another region (5.11). */
  | { kind: "helm"; cell: Cell }
  /** A Master Stone, to see its rite and begin or end it (v0.9, 11.1). */
  | { kind: "masterStone"; cell: Cell }
  /** A station on home's rails, to name it (v0.6, 11.1). */
  | { kind: "railStation"; cell: Cell }
  /** Casts a fishing line into water or off the island's edge (6.8). */
  | { kind: "cast"; cell: Cell }
  /**
   * Uses the tool in hand on its own: the Seed Sling or the Ember Lantern,
   * which fly the way we last walked (5.12, D-114, D-142). `cell` is only
   * where the mark is drawn.
   */
  | { kind: "fire"; slot: number; cell: Cell }
  /** A cart (5.4): its screen of what can be done with it, or off it again while we ride. */
  | { kind: "cart"; op: "menu" | "leave"; cart: number; cell: Cell }
  /** Sits in the sky-boat waiting at a dock (5.5). */
  | { kind: "boat"; cell: Cell }
  /** The Eddy's whirl stone (5.10): its screen picks a depth to start or join a run. */
  | { kind: "eddy"; cell: Cell }
  /** A Calling Stone (v0.7, 11.1): its screen lists the callings to choose from. */
  | { kind: "callingStone"; cell: Cell }
  /** The observatory's telescope, the attunement altar and the grindstone (v0.9, 11.1). */
  | { kind: "stargaze"; cell: Cell }
  | { kind: "starAltar"; cell: Cell }
  | { kind: "grindstone"; cell: Cell }
  | { kind: "golemBench"; cell: Cell }
  /** Works the line that is out: reels in an empty one, hooks a bite, taps the reel. */
  | { kind: "reel"; input: "cancel" | "hook" | "tap"; cell: Cell }
  /** A spool's first connector (`from` null), or the second, which strings or cuts the wire (6.2). */
  | { kind: "wire"; from: Cell | null; cell: Cell }
  /** The Tending Wand's spreader (`from` null), or the target it is bound to or freed from (v0.7, 6.2). */
  | { kind: "bind"; from: Cell | null; cell: Cell }
  /** A Research Desk (v0.7, 11.1): the Field Journal and its puzzles. */
  | { kind: "desk"; cell: Cell };

/** The tag of a door that opens by itself for a player (v0.7, D-262). */
const WARDED = "warded";

export interface Target {
  /** What the primary action would break, if anything is there. */
  break: {
    cell: Cell;
    /** The id of the block or tile entity. */
    what: string;
    /** Where to draw the cracks, in world pixels. */
    px: number;
    py: number;
    reject: RejectReason | null;
    /** How long it takes with what is in hand, alone. */
    seconds: number;
    /**
     * With the Engineer's wrench in hand, an auto machine is lifted whole on
     * the press instead of broken (v0.7, 5.1, D-262, D-264).
     */
    lift?: true;
  } | null;
  /** What the secondary action would do, if anything. */
  use: {
    action: UseAction;
    /** Where to draw the ghost, in world pixels. */
    px: number;
    py: number;
    reject: RejectReason | null;
    prompt: Prompt;
  } | null;
  /** A line about what is aimed at, whatever is in hand: "Resting until Spring" (6.4). */
  note: Prompt | null;
}

const SIDES = [
  [1, 0, 0],
  [-1, 0, 0],
  [0, 1, 0],
  [0, -1, 0],
  [0, 0, 1],
  [0, 0, -1],
] as const;

/** The layer of the ground a body stands on. */
export function footLayer(h: number): number {
  return Math.floor(h / 2) - 1;
}

/**
 * What is under a point of the flat picture, in world pixels. Under a
 * cutaway (issue 164) a hidden roof is never picked, and the use button
 * looks through a thinned block at what it hid (a door, a chest, the floor),
 * while the break button still takes the thinned block, so a wall in front
 * of the player can be broken.
 */
export function pickAt(
  world: AimWorld,
  lookups: GameLookups,
  px: number,
  py: number,
  cut?: Cutaway | null,
  through: "use" | "break" = "use",
): Pick {
  for (const face of facesAt(world.grid, lookups.blockTable, px, py)) {
    const how = cut ? cutOf(cut, face.x, face.y, face.z) : null;
    if (how === "hide" || (how === "thin" && through === "use")) continue;
    return { kind: face.kind, x: face.x, y: face.y, z: face.z };
  }
  return { kind: "sky", x: Math.floor(px / TILE), py };
}

/**
 * The cell a capstone that acts on a place is used at (v0.7, 6.1): the piece
 * standing on the top aimed at, or the piece aimed at itself, else the cell
 * over the top (where a ghost's first layer is) or the front's own cell.
 */
export function capstoneCell(
  world: { readonly tileEntities: AimWorld["tileEntities"] },
  pick: { kind: "top" | "front" | "sky"; x: number; y?: number; z?: number },
): Cell | null {
  if (pick.kind === "sky" || pick.y === undefined || pick.z === undefined) return null;
  const { x, y, z } = pick;
  if (pick.kind === "front") return { x, y, z };
  if (world.tileEntities.has(cellKey(x, y, z + 1))) return { x, y, z: z + 1 };
  if (world.tileEntities.has(cellKey(x, y, z))) return { x, y, z };
  return { x, y, z: z + 1 };
}

/**
 * The aim when nothing points: the cell in front of the body. A wall in
 * front, else the ground in front, else the open sky past the edge (so a
 * bridge can be built by walking and pressing).
 */
export function pickInFront(
  world: AimWorld,
  body: { x: number; y: number; h: number },
  facing: "down" | "up" | "left" | "right",
): Pick {
  const x = Math.floor(body.x) + (facing === "left" ? -1 : facing === "right" ? 1 : 0);
  const y = Math.floor(body.y) + (facing === "up" ? -1 : facing === "down" ? 1 : 0);
  const ground = footLayer(body.h);
  if (blockAt(world.grid, x, y, ground + 1) !== 0) return { kind: "front", x, y, z: ground + 1 };
  if (blockAt(world.grid, x, y, ground) !== 0) return { kind: "top", x, y, z: ground };
  // The middle of where the top of a block at our feet would be.
  return { kind: "sky", x, py: topPy(y, ground) + TILE / 2 };
}

function isEmpty(world: AimWorld, { x, y, z }: Cell): boolean {
  return blockAt(world.grid, x, y, z) === 0 && !world.tileEntities.has(cellKey(x, y, z));
}

function touchesBlock(world: AimWorld, { x, y, z }: Cell): boolean {
  return SIDES.some(([dx, dy, dz]) => blockAt(world.grid, x + dx, y + dy, z + dz) !== 0);
}

/**
 * Whether the host would accept placing what `places` names in a cell (6.5).
 * The same checks in the same order, read from the mirror. The host still
 * has the last word.
 */
export function checkPlace(
  world: AimWorld,
  lookups: GameLookups,
  config: MoveConfig,
  actor: Actor,
  places: string,
  cell: Cell,
): RejectReason | null {
  if (!world.bounds || !inBounds(world.bounds, cell.x, cell.y, cell.z)) return "out_of_bounds";
  if (!inReach(actor.body, cell.x, cell.y, cell.z, config)) return "too_far";
  if (!isEmpty(world, cell)) return "blocked";
  const someoneIn = () =>
    actor.bodies.some((body) => bodyOverlapsCell(body, cell.x, cell.y, cell.z, config));

  const block = lookups.blockDef(places);
  if (block) {
    if (!touchesBlock(world, cell)) return "no_support";
    return block.solid && someoneIn() ? "blocked" : null;
  }
  const def = lookups.tileEntityDef(places);
  if (!def) return "not_allowed";
  const below = lookups.blockTable.defOf(blockAt(world.grid, cell.x, cell.y, cell.z - 1));
  if (!below?.solid || below.shape !== "cube" || !below.walkableTop) return "no_support";
  if (def.placeOn && !def.placeOn.some((tag) => below.tags.includes(tag))) return "wrong_target";
  return def.blocksMovement && someoneIn() ? "blocked" : null;
}

/** Where a thing in a cell is drawn: a block by its top face, a tile entity standing on the floor. */
/**
 * The cell a job works on or keeps its things in (6.7), as the host checks
 * it: farmland for a field, a machine that runs by itself, water or open sky
 * for fish, and a chest that is not a crate or the lost and found. Any
 * distance will do: the villager walks there.
 */
function jobPickTarget(
  world: AimWorld,
  lookups: GameLookups,
  actor: Actor,
  pick: Pick,
  assigning: { kind: string; step: "site" | "chest"; prompt?: string },
): Target["use"] {
  const above = (cell: Cell) => {
    const entity = world.tileEntities.get(cellKey(cell.x, cell.y, cell.z + 1));
    const def = entity ? lookups.tileEntityDef(entity.def) : undefined;
    return entity && def ? { entity, def } : undefined;
  };
  let cell: Cell | null = null;
  if (assigning.step === "chest") {
    const thing = pick.kind === "top" ? above(pick) : undefined;
    const container = componentOf(thing?.def, "container");
    if (thing && container && !container.lostAndFound && !container.sells) {
      cell = { x: thing.entity.x, y: thing.entity.y, z: thing.entity.z };
    }
  } else if (assigning.kind === "fish") {
    cell = castCell(world, lookups, actor, pick);
  } else if (pick.kind === "top" && assigning.kind === "machine") {
    const thing = above(pick);
    if (thing && componentOf(thing.def, "processor")?.auto) {
      cell = { x: thing.entity.x, y: thing.entity.y, z: thing.entity.z };
    }
  } else if (pick.kind === "top" && assigning.kind === "cafe") {
    // A cafe's bell (v0.8, call 38).
    const thing = above(pick);
    if (thing && thing.def.tags.includes("cafe_bell")) {
      cell = { x: thing.entity.x, y: thing.entity.y, z: thing.entity.z };
    }
  } else if (pick.kind === "top" && assigning.kind === "workshop") {
    // A workshop sign with its kind set (v0.8, 5.7).
    const thing = above(pick);
    if (thing && thing.def.tags.includes("workshop_sign") && thing.entity.state.workshop) {
      cell = { x: thing.entity.x, y: thing.entity.y, z: thing.entity.z };
    }
  } else if (pick.kind === "top" && assigning.kind === "dye") {
    // Posy's dye (D-135): a piece that takes one, anywhere on the island.
    const thing = above(pick);
    if (thing && componentOf(thing.def, "furniture")?.dye) {
      cell = { x: thing.entity.x, y: thing.entity.y, z: thing.entity.z };
    }
  } else if (pick.kind === "top" && assigning.kind === "field") {
    const def = lookups.blockTable.defOf(blockAt(world.grid, pick.x, pick.y, pick.z));
    if (def?.tags.includes("farmland")) cell = { x: pick.x, y: pick.y, z: pick.z };
  }
  const shown = cell ?? (pick.kind === "sky" ? null : { x: pick.x, y: pick.y, z: pick.z });
  if (!shown) return null;
  return {
    action: { kind: "jobPick", cell: shown },
    ...drawnAt(shown, false),
    reject: cell ? null : "wrong_target",
    prompt: {
      key: (assigning.prompt ??
        (assigning.step === "site" ? "ui.prompt.jobSite" : "ui.prompt.jobChest")) as StringKey,
    },
  };
}

/**
 * Where a house kit or a project's site would go (5.6): the ghost of its
 * footprint on the ground aimed at, turned. Undefined when nothing of the
 * kind is in hand or being placed. Only empty cells fill (D-059), so the
 * ghost marks the cells already taken.
 */
function structureTarget(
  world: AimWorld,
  lookups: GameLookups,
  actor: Actor,
  pick: Pick,
  reach: (cell: Cell) => RejectReason | null,
): Target["use"] | undefined {
  const project = actor.placing ? lookups.project(actor.placing) : undefined;
  const item = actor.held ? lookups.item(actor.held.item) : undefined;
  const kit = !project && item?.use?.kind === "kit" ? item.use.structure : undefined;
  const id = project?.structure ?? kit;
  if (!id) return undefined;
  const def = lookups.structure(id);
  if (!def || pick.kind !== "top") return null;
  const origin: Cell = { x: pick.x, y: pick.y, z: pick.z };
  const rotation = def.rotates ? (actor.turn ?? 0) : 0;
  const free = (x: number, y: number, z: number) =>
    world.bounds !== null &&
    inBounds(world.bounds, x, y, z) &&
    blockAt(world.grid, x, y, z) === 0 &&
    !world.tileEntities.has(cellKey(x, y, z));
  const seen = new Set<string>();
  const footprint: FootCell[] = [];
  for (const one of [...def.cells, ...(def.pieces ?? [])]) {
    const [dx, dy] = turned(one.dx, one.dy, rotation);
    const [x, y] = [origin.x + dx, origin.y + dy];
    const key = `${x},${y}`;
    if (seen.has(key)) continue;
    seen.add(key);
    footprint.push({ x, y, z: origin.z, ok: free(x, y, origin.z + 1) });
  }
  let reject: RejectReason | null = reach(origin);
  if (project) {
    const piece = def.pieces?.find((one) => one.te === project.piece);
    const [dx, dy] = piece ? turned(piece.dx, piece.dy, rotation) : [0, 0];
    const at = piece && { x: origin.x + dx, y: origin.y + dy, z: origin.z + piece.dz };
    // A site being moved may stay where its scaffold already stands.
    const site =
      at &&
      (free(at.x, at.y, at.z) ||
        world.tileEntities.get(cellKey(at.x, at.y, at.z))?.def === "te.project_site");
    if (!site) reject ??= "project_blocked";
  } else if (!footprint.some((one) => one.ok)) {
    reject ??= "blocked";
  }
  const name = en[(project?.name ?? item?.name ?? "") as StringKey] ?? id;
  return {
    action: {
      kind: "structure",
      cell: origin,
      rotation,
      slot: project ? null : (actor.slot ?? null),
      project: project?.id ?? null,
      footprint,
    },
    ...drawnAt(origin, false),
    reject,
    prompt: { key: project ? "ui.prompt.placeProject" : "ui.prompt.putUp", vars: { name } },
  };
}

/** The contraption base whose glue covers a cell, if any (5.3). */
export function gluedBy(
  world: { readonly tileEntities: ReadonlyMap<string, PublicTileEntity> },
  cell: Cell,
): PublicTileEntity | undefined {
  for (const entity of world.tileEntities.values()) {
    const glued = entity.state.contraption?.glued;
    if (glued?.some((one) => one.x === cell.x && one.y === cell.y && one.z === cell.z)) {
      return entity;
    }
  }
  return undefined;
}

/**
 * Glue in hand (5.3): the piece standing on a top, or else the block pointed
 * at, is glued to the nearest base, or loses its glue. The host decides
 * whether it touches the base and which base it joins.
 */
function glueTarget(
  world: AimWorld,
  lookups: GameLookups,
  pick: Pick,
  reach: (cell: Cell) => RejectReason | null,
): Target["use"] {
  if (pick.kind === "sky") return null;
  const above: Cell = { x: pick.x, y: pick.y, z: pick.z + 1 };
  const piece =
    pick.kind === "top" ? world.tileEntities.get(cellKey(above.x, above.y, above.z)) : undefined;
  const base = piece ? componentOf(lookups.tileEntityDef(piece.def), "contraption") : undefined;
  const cell: Cell = piece && !base ? above : { x: pick.x, y: pick.y, z: pick.z };
  if (!piece && blockAt(world.grid, cell.x, cell.y, cell.z) === 0) return null;
  const glued = gluedBy(world, cell) !== undefined;
  return {
    action: { kind: "interact", verb: "glue", cell },
    ...drawnAt(cell, cell === above),
    reject: reach(cell),
    prompt: { key: glued ? "ui.prompt.unglue" : "ui.prompt.glue" },
  };
}

function drawnAt(cell: Cell, standing: boolean): { px: number; py: number } {
  return {
    px: cell.x * TILE,
    py: standing ? topPy(cell.y, cell.z) + LAYER : topPy(cell.y, cell.z),
  };
}

function breakTarget(
  world: AimWorld,
  lookups: GameLookups,
  config: MoveConfig,
  rules: ToolRules,
  actor: Actor,
  pick: Pick,
): Target["break"] {
  if (pick.kind === "sky") return null;
  const block: Cell = { x: pick.x, y: pick.y, z: pick.z };
  const above: Cell = { ...block, z: block.z + 1 };
  const entity =
    pick.kind === "top" ? world.tileEntities.get(cellKey(above.x, above.y, above.z)) : undefined;

  let cell = block;
  let reject: RejectReason | null = null;
  let hardness: number;
  let wants: string;
  let what: string;
  if (entity) {
    cell = above;
    what = entity.def;
    // The wrench lifts a machine whole, what it holds and all (D-262, D-264).
    if (liftable(lookups, actor.held, entity.def)) {
      const lifting = inReach(actor.body, cell.x, cell.y, cell.z, config) ? null : "too_far";
      return { cell, what, ...drawnAt(cell, true), reject: lifting, seconds: 0, lift: true };
    }
    const breakable = lookups.tileEntityDef(entity.def)?.breakable;
    if (!breakable) reject = "not_allowed";
    // What a chest holds is not ours to know. A barrel or a machine says when it holds something.
    else if (breakable.requiresEmpty && showsContents(entity.state)) reject = "not_empty";
    hardness = breakable?.hardness ?? 1;
    wants = breakable?.tool ?? "any";
  } else {
    const def = lookups.blockTable.defOf(blockAt(world.grid, block.x, block.y, block.z));
    if (!def) return null;
    const onTop = world.tileEntities.get(cellKey(above.x, above.y, above.z));
    if (def.unbreakable) reject = "not_allowed";
    else if (onTop && lookups.tileEntityDef(onTop.def)?.blocksMovement)
      reject = "supports_something";
    hardness = def.hardness;
    wants = def.tool;
    what = def.id;
  }
  if (!inReach(actor.body, cell.x, cell.y, cell.z, config)) reject = "too_far";

  // A worn tool breaks like a bare hand (6.3). Traits and skills are the host's to add.
  const tool = toolOf(lookups, rules, actor.held);
  const inHand = tool && tool.durability > 0 ? tool : undefined;
  const power = inHand ? toolStats(lookups, rules, inHand).speed : rules.handPower;
  const factor = wants !== "any" && inHand?.kind !== wants ? rules.wrongToolFactor : 1;
  const at = entity ? drawnAt(cell, true) : { px: block.x * TILE, py: faceTop(block, pick.kind) };
  return { cell, what, ...at, reject, seconds: (hardness * factor) / power };
}

/**
 * Whether the wrench in hand lifts this piece (D-262): an auto machine whose
 * only drop is its own item. The host decides; a machine at work is `busy`.
 */
export function liftable(lookups: GameLookups, held: ItemStack | null, def: string): boolean {
  const item = held ? lookups.item(held.item) : undefined;
  if (item?.use?.kind !== "calling_tool" || item.use.tool !== "wrench") return false;
  const piece = lookups.tileEntityDef(def);
  if (!componentOf(piece, "processor")?.auto) return false;
  const rolls = piece?.breakable?.drops.rolls ?? [];
  return rolls.length === 1 && rolls[0]?.item !== undefined;
}

function useTarget(
  world: AimWorld,
  lookups: GameLookups,
  config: MoveConfig,
  actor: Actor,
  pick: Pick,
  layerShift: number,
): Target["use"] {
  const held = actor.held;
  const item = held ? lookups.item(held.item) : undefined;
  const reach = (cell: Cell): RejectReason | null =>
    inReach(actor.body, cell.x, cell.y, cell.z, config) ? null : "too_far";

  // A job being given takes the button: pick where the villager works, then their chest.
  if (actor.assigning) return jobPickTarget(world, lookups, actor, pick, actor.assigning);

  // A structure to put up takes the button: a project site being placed, or a house kit in hand.
  const structure = structureTarget(world, lookups, actor, pick, reach);
  if (structure !== undefined) return structure;

  // A line in the water takes the button, wherever the aim is.
  if (actor.line) {
    const { state, at } = actor.line;
    const input = state === "waiting" ? "cancel" : state === "bite" ? "hook" : "tap";
    const key =
      state === "waiting"
        ? "ui.prompt.reelIn"
        : state === "bite"
          ? "ui.prompt.hook"
          : "ui.prompt.reel";
    return {
      action: { kind: "reel", input, cell: at },
      ...drawnAt(at, false),
      reject: null,
      prompt: { key },
    };
  }

  // Glue in hand marks cells to move with a contraption, or takes the glue off again (5.3).
  if (item?.use?.kind === "glue") return glueTarget(world, lookups, pick, reach);
  // The grappling hook is thrown at the block we point at, past the hand (5.8).
  if (item?.use?.kind === "grapple")
    return grappleTarget(world, lookups, actor, pick, item.use.range);
  // A lens reads the thing pointed at, past the hand (v0.7, 5.6, D-255).
  if (item?.use?.kind === "lens") {
    // The scrying lens reads an infusion's instability live (11.1, D-258).
    const scried = item.id === SCRYING_LENS ? scryTarget(world, pick, reach) : null;
    if (scried) return scried;
    const scanned = lensTarget(world, lookups, actor, pick, item.use.reach);
    if (scanned) return scanned;
  }
  // A spool strings a wire from one connector to another (v0.6, 6.2).
  if (item?.use?.kind === "spool")
    return spoolTarget(world, lookups, actor, pick, item.use.tier, reach);
  // The Tending Wand binds a spreader to its target (v0.7, 6.2). On anything
  // else it does nothing of its own, so a pool still opens its recipes.
  if (item?.use?.kind === "wand") {
    const bound = wandTarget(world, lookups, actor, pick, reach);
    if (bound) return bound;
  }
  // The linking wand aims a collector or a lens along a beam (v0.9, 5.3, D-251).
  if (item?.id === LINKING_WAND) {
    const aimed = beamTarget(world, lookups, actor, pick, reach);
    if (aimed) return aimed;
  }
  // A spellbook casts its spell at the aim, as a tool (v0.9, 5.4, D-360).
  if (item?.id.startsWith("item.spellbook_")) {
    const cast = spellbookTarget(actor, pick, reach);
    if (cast) return cast;
  }
  // The Engineer's wrench turns a piece that faces, or a block that turns (v0.7, D-245).
  if (item?.use?.kind === "calling_tool" && item.use.tool === "wrench") {
    const turned = wrenchTarget(world, lookups, pick, reach);
    if (turned) return turned;
  }

  // First, the thing standing on the face we point at.
  if (pick.kind === "top") {
    const cell: Cell = { x: pick.x, y: pick.y, z: pick.z + 1 };
    const entity = world.tileEntities.get(cellKey(cell.x, cell.y, cell.z));
    const def = entity ? lookups.tileEntityDef(entity.def) : undefined;
    if (entity && def) {
      const at = drawnAt(cell, true);
      const interact = (
        verb: InteractVerb,
        prompt: Prompt,
        reject: RejectReason | null = null,
      ) => ({
        action: { kind: "interact" as const, verb, cell },
        ...at,
        reject: reject ?? reach(cell),
        prompt,
      });
      const { state } = entity;
      // The town (v0.4, 5.4 to 5.6): a board opens its screen, a site takes the stack in hand,
      // and a locker opens our own slots.
      if (componentOf(def, "noticeBoard")) {
        return {
          action: { kind: "board" as const, cell },
          ...at,
          reject: reach(cell),
          prompt: { key: "ui.prompt.board" },
        };
      }
      if (def.id === PROJECT_SITE) {
        return held ? interact("donate", { key: "ui.prompt.donate" }) : null;
      }
      if (componentOf(def, "locker")) return interact("open", { key: "ui.prompt.locker" });
      // A Research Desk (v0.7, 11.1) opens the Field Journal.
      if (def.tags.includes("research_desk")) {
        return {
          action: { kind: "desk" as const, cell },
          ...at,
          reject: reach(cell),
          prompt: { key: "ui.prompt.desk" },
        };
      }
      // Stargazing (v0.9, 11.1): a formed telescope traces, a formed altar attunes, a grindstone cuts.
      if (def.id === "te.brass_telescope" && entity.state.formed) {
        return {
          action: { kind: "stargaze" as const, cell },
          ...at,
          reject: reach(cell),
          prompt: { key: "ui.prompt.telescope" },
        };
      }
      if (def.id === "te.attunement_altar" && entity.state.formed) {
        return {
          action: { kind: "starAltar" as const, cell },
          ...at,
          reject: reach(cell),
          prompt: { key: "ui.prompt.starAltar" },
        };
      }
      // A golem bench (v0.9, 11.1) opens its screen: build, set and recall golems.
      if (def.id === "te.golem_bench") {
        return {
          action: { kind: "golemBench" as const, cell },
          ...at,
          reject: reach(cell),
          prompt: { key: "ui.prompt.golemBench" },
        };
      }
      if (def.id === "te.grindstone") {
        return {
          action: { kind: "grindstone" as const, cell },
          ...at,
          reject: reach(cell),
          prompt: { key: "ui.prompt.grindstone" },
        };
      }
      // A Calling Stone (v0.7, 11.1) opens the callings.
      if (componentOf(def, "callingStone")) {
        return {
          action: { kind: "callingStone" as const, cell },
          ...at,
          reject: reach(cell),
          prompt: { key: "ui.prompt.callingStone" },
        };
      }
      // The Eddy's whirl stone (5.10) opens its depths.
      if (content.eddies.some((one) => one.stone === def.id)) {
        return {
          action: { kind: "eddy" as const, cell },
          ...at,
          reject: reach(cell),
          prompt: { key: "ui.prompt.eddy" },
        };
      }
      // The sky caravan (5.4) trades at its dock: its list says when it is away.
      const caravan = content.caravans.find((one) => one.dock === def.id);
      if (caravan) {
        return {
          action: { kind: "station" as const, cell, station: caravan.station },
          ...at,
          reject: reach(cell),
          prompt: { key: "ui.prompt.caravan" },
        };
      }
      // Home (5.10): a dye in hand recolors a piece that takes one, a sign opens to be
      // read and written, and a mirror to change how we look.
      if (componentOf(def, "furniture")?.dye && held && item?.dye) {
        return interact("dye", { key: "ui.prompt.dye", vars: { name: nameOf(held.item) } });
      }
      // A game table opens its board (6.13), to sit at, watch or play.
      if (componentOf(def, "gameTable")) {
        return {
          action: { kind: "draughts" as const, cell },
          ...at,
          reject: reach(cell),
          prompt: { key: "ui.prompt.draughts" },
        };
      }
      if (def.tags.includes("workshop_sign")) {
        return {
          action: { kind: "workshop" as const, cell },
          ...at,
          reject: reach(cell),
          prompt: { key: "ui.prompt.workshop" },
        };
      }
      if (def.tags.includes("district_banner")) {
        return {
          action: { kind: "banner" as const, cell },
          ...at,
          reject: reach(cell),
          prompt: { key: "ui.prompt.banner" },
        };
      }
      const home = def.components.find((one) => one.kind === "sign" || one.kind === "mirror");
      if (home?.kind === "sign" || home?.kind === "mirror") {
        return {
          action: { kind: home.kind, cell },
          ...at,
          reject: reach(cell),
          prompt: { key: home.kind === "sign" ? "ui.prompt.sign" : "ui.prompt.mirror" },
        };
      }
      // Genetics (v0.8, 5.1): the Analyzer reads the seeds in hand, the Alchemy Bench
      // attunes flowers or a tool in hand, and a charm settles on a crop.
      if (def.tags.includes("analyzer") && item?.tags.includes("seed")) {
        return interact("work", { key: "ui.prompt.analyze" });
      }
      if (
        def.tags.includes("alchemy_bench") &&
        held &&
        (item?.tags.includes("flower") === true || (held.inst !== undefined && "tool" in held.inst))
      ) {
        return interact("work", { key: "ui.prompt.attune" });
      }
      // The cutting board slices what is in hand, and minces what was sliced (v0.8, call 33).
      if (def.tags.includes("cutting_board") && held && item?.food && item.hasQuality) {
        const prep = held.inst !== undefined && "prep" in held.inst ? held.inst.prep : undefined;
        const vars = { name: nameOf(held.item) };
        return interact(
          "work",
          { key: prep === "sliced" ? "ui.prompt.mince" : "ui.prompt.prep", vars },
          !actor.slicer ? "missing" : prep === "minced" ? "already_known" : null,
        );
      }
      if (item?.use?.kind === "charm" && state.growable) {
        return interact(
          "charm",
          { key: "ui.prompt.charm" },
          state.growable.charmed ? "already_claimed" : null,
        );
      }
      // The Works (v0.5, 5.2 to 5.8): a hand crank is turned, a handle pulled, a
      // junction's switch flipped, a zipline taken from its post.
      if (componentOf(def, "networkNode")?.drive === "crank") {
        return interact("work", { key: "ui.prompt.crank" }, actor.busy ? "busy" : null);
      }
      // A cauldron being stirred takes another stir from the world (v0.7, 6.4); at rest it opens.
      if (componentOf(def, "cauldron") && (state.brew?.stirs ?? 0) > 0) {
        return interact("work", { key: "ui.prompt.stir" }, actor.busy ? "busy" : null);
      }
      if (componentOf(def, "handle")) return interact("pull", { key: "ui.prompt.pull" });
      // A cart in hand is set down on any track piece; the host checks the rest (5.4).
      if (componentOf(def, "track") && item?.use?.kind === "cart" && actor.held) {
        return {
          action: { kind: "place" as const, cell },
          ...at,
          reject: actor.busy ? "busy" : reach(cell),
          prompt: { key: "ui.prompt.setDown", vars: { name: nameOf(actor.held.item) } },
        };
      }
      // Hollow Eve's maze chest (v0.9, 5.10): whoever gets there opens it once.
      if (def.id === "te.maze_chest") return interact("activate", { key: "ui.prompt.mazeChest" });
      if (componentOf(def, "track")?.shape === "junction") {
        return interact("activate", {
          key: state.branch ? "ui.prompt.switchStraight" : "ui.prompt.switchBranch",
        });
      }
      if (componentOf(def, "zipline")) return interact("ride", { key: "ui.prompt.zipline" });
      // A station opens its sign, unless a cart in hand is set down on it (v0.6, 11.1).
      if (componentOf(def, "track")?.shape === "station") {
        return {
          action: { kind: "railStation" as const, cell },
          ...at,
          reject: reach(cell),
          prompt: { key: "ui.prompt.station" },
        };
      }
      // A Master Stone (v0.9, 5.2): its panel says which rite its stones make.
      if (componentOf(def, "masterStone")) {
        return {
          action: { kind: "masterStone" as const, cell },
          ...at,
          reject: reach(cell),
          prompt: { key: "ui.prompt.masterStone" },
        };
      }
      // The Helm (5.11): its screen sets home's heading.
      if (componentOf(def, "helm")) {
        return {
          action: { kind: "helm" as const, cell },
          ...at,
          reject: reach(cell),
          prompt: { key: "ui.prompt.helm" },
        };
      }
      // A sky-boat dock (5.5): the boat in hand is set at it, and one waiting there is sat in.
      if (componentOf(def, "dock")) {
        if (item?.use?.kind === "boat") {
          return {
            action: { kind: "place" as const, cell },
            ...at,
            reject: reach(cell),
            prompt: { key: "ui.prompt.setBoat" },
          };
        }
        if (!state.boats) return null;
        return {
          action: { kind: "boat" as const, cell },
          ...at,
          reject: reach(cell),
          prompt: { key: "ui.prompt.boardBoat" },
        };
      }
      // A dungeon piece or a link (v0.4, 6.9): what it does depends on its role.
      const piece = def.components.find((one) => one.kind === "fixture");
      // A brew room's cauldron is a cauldron like any other: it opens, or takes a stir (D-265).
      if (piece?.kind === "fixture" && piece.role !== "brew") {
        const look = state.fixture?.look ?? null;
        switch (piece.role) {
          case "link":
            return interact("travel", {
              key: "ui.prompt.travel",
              vars: { name: en[def.name as StringKey] ?? def.id },
            });
          case "door":
          case "keeperDoor":
          case "gate":
            // An open way needs nothing; a shut one asks for its key (or says why not).
            return state.door?.open ? null : interact("activate", { key: "ui.prompt.unlock" });
          case "chest":
            return look === "open" ? null : interact("activate", { key: "ui.prompt.open" });
          case "rest":
            return interact("activate", { key: "ui.prompt.rest" });
          case "bounce":
            return interact("activate", { key: "ui.prompt.bounce" });
          case "cool_vent":
            // A water bucket in hand cools a lava vent to stone (5.6).
            return held && lookups.item(held.item)?.tags.includes("bucket_water")
              ? interact("activate", { key: "ui.prompt.coolVent" })
              : null;
          case "statue":
            // A turn clockwise sends the sun window's beam on another way (D-184).
            return interact("activate", {
              key: def.id === "te.star_mirror" ? "ui.prompt.turnMirror" : "ui.prompt.turnStatue",
            });
          case "mural":
            return look === "found" ? null : interact("activate", { key: "ui.prompt.mural" });
          case "totem":
            return look === null ? interact("activate", { key: "ui.prompt.totem" }) : null;
          case "plate": {
            // A full block from the bag keeps a plate down for good (D-114).
            const places = held ? lookups.item(held.item)?.places : undefined;
            const block = places ? lookups.blockDef(places) : undefined;
            return look === null && block?.solid && block.shape === "cube"
              ? interact("activate", { key: "ui.prompt.plate" })
              : null;
          }
          case "aspect_lock":
            // A phial in hand opens a lock of its aspect; the host says when it is not (5.10).
            return look !== "open" && held && lookups.item(held.item)?.tags.includes("phial")
              ? interact("activate", { key: "ui.prompt.openLock" })
              : null;
          case "jar_source":
            // A well loads the Phial Sling in hand, or gives an empty hand a phial (5.10).
            if (item?.use?.kind === "sling" && item.use.phial) {
              return interact("activate", { key: "ui.prompt.loadSling" });
            }
            return held ? null : interact("activate", { key: "ui.prompt.drawPhial" });
          case "reagent":
            // A shelf gives one of its reagent, every time (5.10).
            return interact("activate", { key: "ui.prompt.reagent" });
          case "pollen_source":
          case "smoker":
            // The Ark (v0.8, 5.15): a pollen bloom or a smoker loads the Bellows in hand.
            return item?.use?.kind === "sling" && item.use.bellows
              ? interact("activate", {
                  key: piece.role === "smoker" ? "ui.prompt.loadSmoke" : "ui.prompt.loadPollen",
                })
              : null;
          case "honey_door":
            // Honey in hand softens a honey door, and is kept.
            return !state.door?.open && held?.item === "item.honey"
              ? interact("activate", { key: "ui.prompt.softenHoney" })
              : null;
          case "honey_tap":
            // A tap gives an empty hand one honey, once a character.
            return held ? null : interact("activate", { key: "ui.prompt.drawHoney" });
          case "wind_golem":
            // Starwatch (5.8): a stalled golem wound by hand walks its old path.
            return look === "done" ? null : interact("activate", { key: "ui.prompt.windGolem" });
          case "sap_valve":
            return interact("activate", {
              key: look === "open" ? "ui.prompt.shutValve" : "ui.prompt.openValve",
            });
          case "sap_spring":
            // An empty bucket in hand fills with sap, endlessly.
            return held && lookups.item(held.item)?.fills?.["fluid.sap"]
              ? interact("activate", { key: "ui.prompt.drawSap" })
              : null;
          case "gear":
            return interact("activate", { key: "ui.prompt.turnGear" });
          case "trace_plate":
            // A painted constellation over the plate: its board opens, by day as well (D-371).
            return look === "traced"
              ? null
              : {
                  action: { kind: "stargaze" as const, cell },
                  ...at,
                  reject: reach(cell),
                  prompt: { key: "ui.prompt.tracePlate" },
                };
          case "cross":
            // A seed in hand is set in the old crop sticks; the host says which seeds fit.
            return look === null && held && lookups.item(held.item)?.tags.includes("seed")
              ? interact("activate", { key: "ui.prompt.sowCross" })
              : null;
          default:
            // Bells, sockets, vents and pods answer the Sling, brambles a weapon.
            return null;
        }
      }
      // With an empty hand and nothing else to do there, a helper comes back out.
      const helperOut = () =>
        state.helper && !held
          ? interact("collect", {
              key: "ui.prompt.helperOut",
              vars: { name: nameOf(state.helper.id) },
            })
          : null;
      // Signal pieces (v0.6, 5.5): the probe reads them, a lever or button
      // is worked by hand, and a piece with settings opens them.
      const signal = componentOf(def, "signal");
      if (signal) {
        if (item?.use?.kind === "probe") {
          return {
            action: { kind: "probe" as const, cell },
            ...at,
            reject: reach(cell),
            prompt: { key: "ui.prompt.probe" },
          };
        }
        if (signal.reads === "lever" || signal.reads === "button") {
          const on = (state.signal ?? 0) > 0;
          return interact("toggle", {
            key:
              signal.reads === "button"
                ? "ui.prompt.button"
                : on
                  ? "ui.prompt.leverOff"
                  : "ui.prompt.leverOn",
          });
        }
        if (signalSettings(signal).length > 0) {
          return {
            action: { kind: "signal" as const, cell },
            ...at,
            reject: reach(cell),
            prompt: { key: "ui.prompt.signal" },
          };
        }
        // A valve is still turned by hand; other pieces have nothing to do.
        if (!componentOf(def, "pipe")) return null;
      }
      // A warded door is never worked by hand: it opens as we come near (D-264).
      if (state.door && def.tags.includes(WARDED)) return null;
      if (state.door) {
        // A door will not close on anyone.
        const inTheWay =
          state.door.open &&
          actor.bodies.some((body) => bodyOverlapsCell(body, cell.x, cell.y, cell.z, config));
        return interact(
          "toggle",
          { key: state.door.open ? "ui.prompt.doorClose" : "ui.prompt.doorOpen" },
          inTheWay ? "blocked" : null,
        );
      }

      // Ducts open their list and priority, a valve opens and shuts (v0.6, 6.4).
      if (componentOf(def, "duct") || componentOf(def, "extractor")) {
        return {
          action: { kind: "duct" as const, cell },
          ...at,
          reject: reach(cell),
          prompt: { key: "ui.prompt.duct" },
        };
      }
      if (componentOf(def, "pipe")?.valve) {
        return interact("toggle", {
          key: state.valveShut ? "ui.prompt.valveOpen" : "ui.prompt.valveShut",
        });
      }
      // A Foundry faucet opens and closes (6.2).
      if (state.faucet) {
        return interact("toggle", {
          key: state.faucet.open ? "ui.prompt.faucetClose" : "ui.prompt.faucetOpen",
        });
      }
      // A kit turns the chest it names into the next one (6.11).
      if (item?.use?.kind === "upgrade" && componentOf(def, "container")) {
        return interact(
          "upgrade",
          { key: "ui.prompt.upgrade" },
          def.id === item.use.from ? null : "kit_tier",
        );
      }
      // A museum display (v0.8, 5.10): a thing of its wing in hand is donated, an
      // empty hand takes back what it shows.
      if (def.tags.includes("display")) {
        const wing = MUSEUM_WINGS.find((one) => def.tags.includes(`display_${one}`));
        const shows = state.display?.item;
        if (shows) {
          return held
            ? null
            : interact("take", { key: "ui.prompt.museumTake", vars: { name: nameOf(shows) } });
        }
        if (!held || !wing) return null;
        const reject = !(world.flags ?? []).includes(DISPLAYS[wing].flag)
          ? "locked"
          : museum.wingOf.get(held.item) !== wing
            ? "wrong_target"
            : (world.museum ?? []).includes(held.item)
              ? "museum_has"
              : null;
        return interact(
          "donate",
          { key: "ui.prompt.donateMuseum", vars: { name: nameOf(held.item) } },
          reject,
        );
      }
      // A drawer: the stack in hand goes in with every like stack, an empty hand takes one out.
      const drawer = componentOf(def, "drawer");
      if (drawer && state.drawer) {
        const { item: holds, count } = state.drawer;
        if (held && item) {
          const singular = held.inst !== undefined && !("stars" in held.inst);
          const other = singular || (holds !== null && holds !== held.item);
          const most = Math.min(drawer.stacks * item.maxStack, drawer.most ?? Infinity);
          const full = holds !== null && count >= most;
          // A bug cage takes bugs only (v0.8, 5.13).
          const refused = drawer.accepts !== undefined && !item.tags.includes(drawer.accepts);
          return interact(
            "store",
            { key: "ui.prompt.putIn" },
            refused ? "wrong_target" : other ? "drawer_other" : full ? "drawer_full" : null,
          );
        }
        if (holds !== null && count > 0) {
          return interact("take", {
            key: "ui.prompt.drawerTake",
            vars: { name: nameOf(holds), count },
          });
        }
        return null;
      }
      // An aspect jar works as a drawer of phials (v0.7, 5.6, D-258): a phial in
      // hand goes in when the jar is empty or holds its aspect, an empty hand
      // or anything else takes a stack out.
      const jar = componentOf(def, "jar");
      if (jar) {
        const kept = state.jar;
        const phial = held && item?.tags.includes("phial") ? item.aspects?.[0]?.aspect : undefined;
        if (phial) {
          const other = kept !== undefined && kept.count > 0 && kept.aspect !== phial;
          const full = (kept?.count ?? 0) >= jar.capacity;
          return interact(
            "store",
            { key: "ui.prompt.putIn" },
            other ? "drawer_other" : full ? "drawer_full" : null,
          );
        }
        if (kept && kept.count > 0) {
          const name = lookups.aspect(kept.aspect)?.name;
          return interact("take", {
            key: "ui.prompt.jarTake",
            vars: {
              name: name ? (en[name as StringKey] ?? kept.aspect) : kept.aspect,
              count: kept.count,
            },
          });
        }
        return null;
      }
      // A Foundry drain: magma or metal in a bucket pours in, an empty bucket takes metal out.
      if (componentOf(def, "drain") && held && item) {
        const fluid = item.holds ? lookups.fluid(item.holds) : undefined;
        const pours = item.holds === "fluid.magma" || fluid?.molten === true;
        if (pours && item.charges) return interact("pour", { key: "ui.prompt.pour" });
        if (item.fills) return interact("fill", { key: "ui.prompt.fill" });
      }
      // Otherwise the drain opens its Foundry's screen. The host says if it is not formed.
      if (componentOf(def, "drain")) return interact("open", { key: "ui.prompt.open" });
      // A Foundry takes anything that melts.
      if (componentOf(def, "foundry") && item?.melts) {
        return interact("deposit", { key: "ui.prompt.putIn" });
      }

      // A tiny helper in hand moves into the slot made for it (6.4).
      const slot = componentOf(def, "helperSlot");
      if (slot && held && slot.accepts.includes(held.item) && !state.helper) {
        return interact("helper", { key: "ui.prompt.helperIn", vars: { name: nameOf(held.item) } });
      }
      // Something that eats, and its food in hand.
      const upkeep = componentOf(def, "upkeep");
      if (upkeep && held && item?.tags.includes(upkeep.food)) {
        return interact("feed", { key: "ui.prompt.feed", vars: { name: nameOf(held.item) } });
      }
      // A pot: plant in it, pick what grew, or take back what was planted.
      if (state.planter !== undefined) {
        const growing = item?.places
          ? componentOf(lookups.tileEntityDef(item.places), "growable")
          : undefined;
        if (!state.planter && growing) return interact("plant", { key: "ui.prompt.plant" });
        if (state.planter?.ready) return interact("harvest", { key: "ui.prompt.pick" });
        if (state.planter && !held) return interact("collect", { key: "ui.prompt.emptyPot" });
        return null;
      }
      // Speed feed or rich loam on a crop's tile (6.4): once per crop, and loam once a season.
      if (item?.use?.kind === "enrich" && state.growable && cropOf(lookups, def)) {
        const done =
          item.use.effect === "speed"
            ? state.growable.fed === true
            : actor.season === undefined || state.growable.loam === actor.season;
        return interact(
          "enrich",
          { key: "ui.prompt.fertilize", vars: { name: nameOf(item.id) } },
          done ? "not_empty" : null,
        );
      }
      // The Florist's pollen brush on a flower (v0.7, 5.1, D-250): once until it is next picked.
      if (
        item?.use?.kind === "calling_tool" &&
        item.use.tool === "brush" &&
        state.growable &&
        // And a crop, whose next child on crop sticks leans up (v0.8, 5.1).
        (flowerOf(lookups, def) || cropOf(lookups, def))
      ) {
        return interact(
          "brush",
          { key: "ui.prompt.brush" },
          state.growable.brushed ? "already_claimed" : null,
        );
      }
      // Bone meal on something that grows (6.6). The host knows if it still can.
      if (item?.use?.kind === "fertilize" && state.growable && canFertilize(lookups, def, state)) {
        return interact("fertilize", {
          key: "ui.prompt.fertilize",
          vars: { name: nameOf(item.id) },
        });
      }

      // A sickle cuts grass, flowers in bloom and ripe crops, three rows at a time (6.3).
      if (item?.use?.kind === "cut" && cuttable(lookups, def, state)) {
        return interact("cut", { key: "ui.prompt.cut" });
      }

      // A bucket and a tank: pour in what it holds, or fill it up.
      const tankDef = componentOf(def, "tank");
      if (tankDef && state.tank && held && item) {
        const { fluid, mb } = state.tank;
        if (item.holds && item.charges && "charges" in (held.inst ?? {})) {
          const wrong = !tankDef.accepts.includes(item.holds) || (mb > 0 && fluid !== item.holds);
          const full = tankDef.capacityMb - mb < balance.fluids.chargeMb;
          return interact(
            "pour",
            { key: "ui.prompt.pour" },
            wrong ? "wrong_fluid" : full ? "tank_full" : null,
          );
        }
        if (item.fills && mb > 0) {
          const short = !fluid || mb < balance.fluids.bucketMb;
          const wrong = fluid !== null && item.fills[fluid] === undefined;
          return interact(
            "fill",
            { key: "ui.prompt.fill" },
            short ? "tank_empty" : wrong ? "wrong_fluid" : null,
          );
        }
      }

      const processor = componentOf(def, "processor");
      if (processor?.auto) {
        // A machine: what it can use goes straight in, what it made comes straight out.
        const takes =
          held !== null &&
          lookups
            .recipesAt(processor.station)
            .some((recipe) => recipe.inputs.some((input) => fits(lookups, input.ref, held.item)));
        if (takes) {
          const cold = !warmEnough(world, lookups, cell);
          return interact("deposit", { key: "ui.prompt.putIn" }, cold ? "needs_heat" : null);
        }
        if (state.processor?.hasOutput) return interact("collect", { key: "ui.prompt.takeOut" });
        return interact("open", { key: "ui.prompt.open" });
      }
      if (processor) {
        // A station worked by hand (a sieve): one turn with the thing in hand.
        const works =
          held !== null &&
          lookups
            .recipesAt(processor.station)
            .some(
              (recipe) =>
                recipe.loot && recipe.inputs[0] && fits(lookups, recipe.inputs[0].ref, held.item),
            );
        if (works) {
          const name = en[def.name as StringKey];
          return interact(
            "work",
            { key: "ui.prompt.work", vars: { name } },
            actor.busy ? "busy" : null,
          );
        }
        if (hasCraftList(processor.station)) {
          return {
            action: { kind: "station", cell, station: processor.station },
            ...at,
            reject: reach(cell),
            // The Eddy's shrine trades tokens; every other list makes things.
            prompt: { key: def.tags.includes("eddy") ? "ui.prompt.shrine" : "ui.prompt.craft" },
          };
        }
      }
      if (componentOf(def, "generator")) {
        // Nothing goes into a spring by hand. What it made comes out.
        if (state.generator && state.generator.count > 0) {
          return interact("collect", { key: "ui.prompt.takeOut" });
        }
        return helperOut();
      }

      // The cafe (5.7): its bell opens it, and a guest's table takes their order.
      if (def.tags.includes("cafe_bell")) return interact("ring", { key: "ui.prompt.ring" });
      if (def.tags.includes("cafe_table")) {
        const guest = [...world.tileEntities.values()]
          .flatMap((one) => one.state.cafe?.guests ?? [])
          .find((one) => one.x === cell.x && one.y === cell.y && one.z === cell.z);
        if (guest) {
          const name = lookups.item(guest.dish)?.name as StringKey | undefined;
          const dish = name ? en[name] : guest.dish;
          return interact("serve", { key: "ui.prompt.serve", vars: { dish } });
        }
        // A table with plates waits to be cleared (v0.8, 5.9).
        const plated = [...world.tileEntities.values()].some((one) =>
          one.state.cafe?.plates?.some((p) => p.x === cell.x && p.y === cell.y && p.z === cell.z),
        );
        if (plated) return interact("clear", { key: "ui.prompt.clear" });
      }

      // A cooking station opens its own screen: its slots, the mix and the Cook button (11.4).
      if (componentOf(def, "cooking")) {
        const open = interact("open", { key: "ui.prompt.open" });
        // The Chef's knife reaches any station of the room we stand in; the host checks the room.
        return actor.knife && open.reject === "too_far" ? { ...open, reject: null } : open;
      }

      for (const component of def.components) {
        if (component.kind === "container") {
          // A Bloom's capstone is done: the Azalea opens a petal before it opens its basket.
          if (component.lostAndFound && bloomReady(world, lookups)) {
            return interact("bloom", { key: "ui.prompt.bloom" });
          }
          return interact("open", { key: "ui.prompt.open" });
        }
        if (component.kind === "bed") return interact("sleep", { key: "ui.prompt.sleep" });
        if (component.kind === "seat") return interact("sit", { key: "ui.prompt.sit" });
        if (component.kind === "accumulator") {
          const state = entity.state.accumulator;
          if (state?.hasOutput) return interact("collect", { key: "ui.prompt.collect" });
          const value = held ? component.values[held.item] : undefined;
          if (value && state) {
            const full = state.working || state.units + value > component.threshold;
            return interact(
              "deposit",
              {
                key: "ui.prompt.deposit",
                vars: { units: state.units, threshold: component.threshold },
              },
              full ? "not_empty" : null,
            );
          }
        }
        if (component.kind === "growable") {
          const species = lookups.species(component.species);
          const stage = entity.state.growable?.stage ?? 1;
          if (species?.kind === "crop" && stage >= species.stages) {
            return interact("harvest", { key: "ui.prompt.harvest" });
          }
          // A flower in bloom is picked and grows back.
          if (species?.kind === "flower" && stage >= 2) {
            return interact("harvest", { key: "ui.prompt.pick" });
          }
        }
      }
      return helperOut();
    }
  }

  // Ripe leaves are picked from the tree, whatever is in hand (6.6).
  if (pick.kind !== "sky") {
    const cell: Cell = { x: pick.x, y: pick.y, z: pick.z };
    const def = lookups.blockTable.defOf(blockAt(world.grid, cell.x, cell.y, cell.z));
    if (def?.harvest) {
      return {
        action: { kind: "interact", verb: "harvest", cell },
        px: cell.x * TILE,
        py: faceTop(cell, pick.kind),
        reject: actor.busy ? "busy" : reach(cell),
        prompt: { key: "ui.prompt.pick" },
      };
    }
  }

  // A rod casts into water, or off the edge where the whole column is open sky.
  if (item?.tags.includes("fishing_rod")) {
    const cast = castCell(world, lookups, actor, pick);
    if (cast) {
      const far = Math.hypot(cast.x + 0.5 - actor.body.x, cast.y + 0.5 - actor.body.y);
      return {
        action: { kind: "cast", cell: cast },
        ...drawnAt(cast, false),
        reject: actor.busy ? "busy" : far > balance.fishing.castRange ? "too_far" : null,
        prompt: { key: "ui.prompt.cast" },
      };
    }
  }

  // A shovel over a marked spot digs up what is buried there (D-186).
  if (
    pick.kind === "top" &&
    toolOf(lookups, balance.tools, actor.held)?.kind === "shovel" &&
    actor.buried?.some(([x, y]) => x === pick.x && y === pick.y)
  ) {
    const cell: Cell = { x: pick.x, y: pick.y, z: pick.z };
    return {
      action: { kind: "interact", verb: "dig", cell },
      px: cell.x * TILE,
      py: topPy(cell.y, cell.z),
      reject: reach(cell),
      prompt: { key: "ui.prompt.dig" },
    };
  }

  // Then what the thing in hand does to the block we point at.
  if (item?.use && pick.kind !== "sky") {
    const cell: Cell = { x: pick.x, y: pick.y, z: pick.z };
    const def = lookups.blockTable.defOf(blockAt(world.grid, cell.x, cell.y, cell.z));
    const at = { px: cell.x * TILE, py: topPy(cell.y, cell.z) };
    // Spores on a log make it a mushroom log (6.4).
    if (item.use.kind === "convert" && def?.id === item.use.block) {
      return {
        action: { kind: "interact", verb: "convert", cell },
        ...at,
        reject: reach(cell),
        prompt: { key: "ui.prompt.convert", vars: { name: nameOf(item.id) } },
      };
    }
    if (item.use.kind === "till" && pick.kind === "top" && def?.becomes?.hoe) {
      const above = world.tileEntities.get(cellKey(cell.x, cell.y, cell.z + 1));
      const blocked =
        above !== undefined && lookups.tileEntityDef(above.def)?.blocksMovement === true;
      return {
        action: { kind: "interact", verb: "till", cell },
        ...at,
        reject: blocked ? "blocked" : reach(cell),
        prompt: { key: "ui.prompt.till" },
      };
    }
    // A watering can fills up again from still water (6.3).
    if (item.use.kind === "water" && item.tool?.kind === "can" && def?.tags.includes("water")) {
      return {
        action: { kind: "interact", verb: "fill", cell },
        ...at,
        reject: reach(cell),
        prompt: { key: "ui.prompt.fillCan" },
      };
    }
    if (item.use.kind === "water" && def?.becomes?.water) {
      return {
        action: { kind: "interact", verb: "water", cell },
        ...at,
        reject: reach(cell),
        prompt: { key: "ui.prompt.water" },
      };
    }
  }
  if (item?.use?.kind === "fill" && pick.kind === "sky") {
    // Water is scooped out of the open sky: the whole column must be empty.
    const z = Math.max(0, footLayer(actor.body.h));
    const cell = skyCell(pick, z);
    let open = true;
    for (let layer = 0; layer < ZONE_LAYERS; layer++) {
      if (blockAt(world.grid, cell.x, cell.y, layer) !== 0) open = false;
    }
    if (open) {
      return {
        action: { kind: "interact", verb: "fill", cell },
        ...drawnAt(cell, false),
        reject: actor.busy ? "busy" : reach(cell),
        prompt: { key: "ui.prompt.fill" },
      };
    }
  }

  // An animal's basket is set down on the floor of a barn (5.9). The host checks the barn.
  if (item?.use?.kind === "animal" && actor.held && pick.kind === "top") {
    const cell = { x: pick.x, y: pick.y, z: pick.z + 1 };
    return {
      action: { kind: "place", cell },
      ...drawnAt(cell, true),
      reject: actor.busy ? "busy" : isEmpty(world, cell) ? reach(cell) : "blocked",
      prompt: { key: "ui.prompt.setDown", vars: { name: nameOf(actor.held.item) } },
    };
  }

  // Last, placing what is in hand.
  const places = item?.places;
  if (!places) return null;
  const standing = lookups.blockDef(places) === undefined;
  const check = (cell: Cell) => checkPlace(world, lookups, config, actor, places, cell);
  let cell: Cell;
  if (pick.kind === "sky") {
    // Bridge mode: the cell at foot level under the pointer, or the nearest one that would hold.
    const z = footLayer(actor.body.h) + layerShift;
    cell = skyCell(pick, z);
    if (check(cell) !== null) {
      let best: { cell: Cell; far: number } | null = null;
      for (let dy = -2; dy <= 2; dy++) {
        for (let dx = -2; dx <= 2; dx++) {
          const near: Cell = { x: cell.x + dx, y: cell.y + dy, z };
          const far = Math.hypot(dx, dy);
          if ((!best || far < best.far) && check(near) === null) best = { cell: near, far };
        }
      }
      if (best) cell = best.cell;
    }
  } else if (pick.kind === "top") {
    cell = { x: pick.x, y: pick.y, z: pick.z + 1 + layerShift };
  } else {
    cell = { x: pick.x, y: pick.y + 1, z: pick.z + layerShift };
  }
  return {
    action: { kind: "place", cell },
    ...drawnAt(cell, standing),
    reject: check(cell),
    prompt: lookups.blockDef(places)?.rotates
      ? {
          key: "ui.prompt.placeFacing",
          vars: { way: en[`ui.facing.${WAY[actor.facing ?? "down"]}`] },
        }
      : plantPrompt(lookups, places),
  };
}

/** Where a line would land: the water block aimed at, or open sky with nothing under it (6.8). */
function castCell(world: AimWorld, lookups: GameLookups, actor: Actor, pick: Pick): Cell | null {
  if (pick.kind !== "sky") {
    const def = lookups.blockTable.defOf(blockAt(world.grid, pick.x, pick.y, pick.z));
    return def?.tags.includes("water") ? { x: pick.x, y: pick.y, z: pick.z } : null;
  }
  const cell = skyCell(pick, Math.max(0, footLayer(actor.body.h)));
  for (let layer = 0; layer < ZONE_LAYERS; layer++) {
    if (blockAt(world.grid, cell.x, cell.y, layer) !== 0) return null;
  }
  return cell;
}

/** A seed names the seasons it grows in (6.4). Anything else is simply placed. */
function plantPrompt(lookups: GameLookups, places: string): Prompt {
  const def = lookups.tileEntityDef(places);
  const crop = def ? cropOf(lookups, def) : undefined;
  if (!crop) return { key: "ui.prompt.place" };
  const seasons = crop.seasons.map((id) => seasonName(lookups, id)).join(", ");
  return { key: "ui.prompt.plantSeasons", vars: { seasons } };
}

/**
 * The line about what is aimed at (6.4): a resting crop says when it wakes,
 * and a seed in hand that would rest says so before it is planted.
 */
function noteFor(
  world: AimWorld,
  lookups: GameLookups,
  actor: Actor,
  pick: Pick,
  use: Target["use"],
): Prompt | null {
  if (pick.kind === "top") {
    const entity = world.tileEntities.get(cellKey(pick.x, pick.y, pick.z + 1));
    const def = entity ? lookups.tileEntityDef(entity.def) : undefined;
    const crop = def ? cropOf(lookups, def) : undefined;
    if (entity && crop && entity.state.growable?.rest !== undefined) {
      const next = nextSeasonOf(lookups, crop.seasons, actor.season);
      if (next) return restLine(lookups, "ui.note.resting", next, actor.day);
    }
    // A warded door opens by itself for whoever walks up (D-262, D-264).
    if (def?.tags.includes(WARDED) && entity?.state.door) return { key: "ui.note.warded" };
  }
  // A seed says it would rest only where it could be planted.
  if (use?.action.kind !== "place" || use.reject !== null || !actor.season) return null;
  const places = actor.held ? lookups.item(actor.held.item)?.places : undefined;
  const def = places ? lookups.tileEntityDef(places) : undefined;
  const crop = def ? cropOf(lookups, def) : undefined;
  if (!crop || crop.seasons.includes(actor.season)) return null;
  const next = nextSeasonOf(lookups, crop.seasons, actor.season);
  return next ? restLine(lookups, "ui.note.willRest", next, actor.day) : null;
}

/** Whether a sickle has something to cut here: tall grass, a flower in bloom or a ripe crop. */
function cuttable(
  lookups: GameLookups,
  def: NonNullable<ReturnType<GameLookups["tileEntityDef"]>>,
  state: PublicTileEntity["state"],
): boolean {
  if (def.tags.includes("cut")) return true;
  const growable = componentOf(def, "growable");
  const species = growable ? lookups.species(growable.species) : undefined;
  const stage = state.growable?.stage ?? 1;
  if (species?.kind === "crop") return stage >= species.stages;
  return species?.kind === "flower" && stage >= 2;
}

/** Whether a tile entity shows everyone that it holds something (so it cannot be picked up). */
function showsContents(state: PublicTileEntity["state"]): boolean {
  return (
    state.accumulator?.hasOutput === true ||
    state.processor?.working === true ||
    state.processor?.hasOutput === true ||
    (state.tank?.mb ?? 0) > 0 ||
    (state.generator?.count ?? 0) > 0
  );
}

/**
 * The grappling hook in hand (5.8): the solid block pointed at, if it is in
 * the hook's range from the body, as the host measures it (D-176). The host
 * checks the line and where we land.
 */
function grappleTarget(
  world: AimWorld,
  lookups: GameLookups,
  actor: Actor,
  pick: Pick,
  range: number,
): Target["use"] {
  if (pick.kind === "sky") return null;
  const cell: Cell = { x: pick.x, y: pick.y, z: pick.z };
  if (!lookups.blockTable.defOf(blockAt(world.grid, cell.x, cell.y, cell.z))?.solid) return null;
  const { body } = actor;
  const flat = Math.hypot(cell.x + 0.5 - body.x, cell.y + 0.5 - body.y);
  const far = flat > range + 0.5 || Math.abs(cell.z - footLayer(body.h)) > range;
  return {
    action: { kind: "interact", verb: "grapple", cell },
    px: cell.x * TILE,
    py: faceTop(cell, pick.kind),
    reject: far ? "too_far" : actor.busy ? "busy" : null,
    prompt: { key: "ui.prompt.grapple" },
  };
}

/**
 * A spellbook in hand (v0.9, 5.4, D-360): its spell is cast at the block
 * pointed at. Touch and a rune need it in reach, a Projectile flies 8 tiles,
 * Self and Underfoot ignore the aim. A book with no spell says so.
 */
function spellbookTarget(
  actor: Actor,
  pick: Pick,
  reach: (cell: Cell) => RejectReason | null,
): Target["use"] {
  if (pick.kind === "sky") return null;
  const cell: Cell = { x: pick.x, y: pick.y, z: pick.z };
  const spell = actor.held?.inst && "spell" in actor.held.inst ? actor.held.inst.spell : undefined;
  if (!spell) {
    return {
      action: { kind: "interact", verb: "cast", cell },
      ...drawnAt(cell, false),
      reject: "missing",
      prompt: { key: "ui.prompt.spellBlank" },
    };
  }
  const form = spell.form;
  const { body } = actor;
  const flat = Math.hypot(cell.x + 0.5 - body.x, cell.y + 0.5 - body.y);
  const far =
    form === "glyph.touch" || form === "glyph.rune_trap"
      ? reach(cell)
      : form === "glyph.projectile" && flat > balance.spells.projectileTiles + 0.5
        ? "too_far"
        : null;
  return {
    action: { kind: "interact", verb: "cast", cell },
    ...drawnAt(cell, false),
    reject: far ?? (actor.busy ? "busy" : null),
    prompt: {
      key: "ui.prompt.spellCast",
      vars: { name: spell.name, cost: spellCost(spell) },
    },
  };
}

/** The entry that makes a lens read further, and the one that shows what a thing distills to. */
const SCRYING_LENS = "item.scrying_lens";
const LENS_UPGRADES = "research.lens_upgrades";
const LENS_DISTILLING = "research.lens_distilling";

/**
 * A lens in hand (v0.7, 5.6, D-255): what it would read at the cell pointed
 * at, as the host reads it (a creature or a drop standing there, a piece, then
 * the block), measured from the body as the grappling hook is. Null when
 * there is nothing with aspects there, so the hand still opens a chest.
 */
function lensTarget(
  world: AimWorld,
  lookups: GameLookups,
  actor: Actor,
  pick: Pick,
  lensReach: number,
): Target["use"] {
  if (pick.kind === "sky") return null;
  const above: Cell = { x: pick.x, y: pick.y, z: pick.z + 1 };
  const onTop =
    pick.kind === "top" ? world.tileEntities.get(cellKey(above.x, above.y, above.z)) : undefined;
  const cell: Cell = onTop ? above : { x: pick.x, y: pick.y, z: pick.z };
  const entity = onTop ?? world.tileEntities.get(cellKey(cell.x, cell.y, cell.z));
  const id =
    actor.standingOn?.(cell.x, cell.y) ??
    entity?.def ??
    lookups.blockTable.defOf(blockAt(world.grid, cell.x, cell.y, cell.z))?.id;
  if (!id) return null;
  const aspects = lookups.aspectsOf(id);
  if (aspects.length === 0) return null;
  const known = actor.known ?? [];
  const reach = lensReach + (known.includes(LENS_UPGRADES) ? balance.research.upgradeReach : 0);
  const { body } = actor;
  const flat = Math.hypot(cell.x + 0.5 - body.x, cell.y + 0.5 - body.y);
  const far = flat > reach + 0.5 || Math.abs(cell.z - Math.floor(body.h / 2)) > reach;
  const vars = { name: thingName(lookups, id), aspects: aspectList(lookups, aspects) };
  const phials = aspects.reduce((sum, one) => sum + one.amount, 0);
  const still = known.includes(LENS_DISTILLING);
  return {
    action: { kind: "interact", verb: "scan", cell },
    ...drawnAt(cell, pick.kind === "top" && onTop !== undefined),
    reject: far ? "too_far" : (actor.scanned ?? []).includes(id) ? "already_known" : null,
    prompt: still
      ? { key: "ui.prompt.scanStill", vars: { ...vars, phials } }
      : { key: "ui.prompt.scan", vars },
  };
}

/**
 * The scrying lens on an altar whose infusion runs (11.1, D-258): its
 * instability to one place, and the use opens the altar with its dial.
 */
function scryTarget(
  world: AimWorld,
  pick: Pick,
  reach: (cell: Cell) => RejectReason | null,
): Target["use"] {
  if (pick.kind === "sky") return null;
  const above: Cell = { x: pick.x, y: pick.y, z: pick.z + 1 };
  const onTop =
    pick.kind === "top" ? world.tileEntities.get(cellKey(above.x, above.y, above.z)) : undefined;
  const cell: Cell = onTop ? above : { x: pick.x, y: pick.y, z: pick.z };
  const entity = onTop ?? world.tileEntities.get(cellKey(cell.x, cell.y, cell.z));
  const instability = entity?.state.ritual?.instability;
  if (instability === undefined) return null;
  return {
    action: { kind: "interact", verb: "open", cell },
    ...drawnAt(cell, onTop !== undefined),
    reject: reach(cell),
    prompt: { key: "ui.prompt.scry", vars: { value: Math.round(instability * 10) / 10 } },
  };
}

/** The name of anything a lens reads. */
function thingName(lookups: GameLookups, id: string): string {
  const def =
    lookups.item(id) ?? lookups.tileEntityDef(id) ?? lookups.blockDef(id) ?? lookups.creature(id);
  return def ? (en[def.name as StringKey] ?? id) : id;
}

/** "Flame 2, Air 1". */
function aspectList(lookups: GameLookups, list: readonly { aspect: string; amount: number }[]) {
  return list
    .map((one) => {
      const name = lookups.aspect(one.aspect)?.name;
      return `${name ? (en[name as StringKey] ?? one.aspect) : one.aspect} ${one.amount}`;
    })
    .join(", ");
}

/**
 * A spool in hand (6.2): the connector pointed at, or the one on top of the
 * pole pointed at. The first is only remembered; the second strings the wire
 * (or cuts the one already between them), as the host checks it.
 */
function spoolTarget(
  world: AimWorld,
  lookups: GameLookups,
  actor: Actor,
  pick: Pick,
  tier: number,
  reach: (cell: Cell) => RejectReason | null,
): Target["use"] {
  if (pick.kind !== "top") return null;
  const at = (cell: Cell) => world.tileEntities.get(cellKey(cell.x, cell.y, cell.z));
  const cell: Cell = { x: pick.x, y: pick.y, z: pick.z + 1 };
  while (lookups.tileEntityDef(at(cell)?.def ?? "")?.tags.includes("pole")) cell.z++;
  const node = (entity: ReturnType<typeof at>) => {
    const def = entity ? lookups.tileEntityDef(entity.def) : undefined;
    return def?.tags.includes("connector") ? sparkNodeOf(def) : undefined;
  };
  const here = node(at(cell));
  if (!here) return null;
  const drawn = drawnAt(cell, true);
  const from = actor.wireFrom ?? null;
  if (!from) {
    return {
      action: { kind: "wire", from: null, cell },
      ...drawn,
      reject: reach(cell),
      prompt: { key: "ui.prompt.wireFrom" },
    };
  }
  if (from.x === cell.x && from.y === cell.y && from.z === cell.z) {
    return {
      action: { kind: "wire", from, cell },
      ...drawn,
      reject: null,
      prompt: { key: "ui.prompt.wireCancel" },
    };
  }
  const first = at(from);
  const start = node(first);
  const wired = first?.state.wires?.some(
    (one) => one.x === cell.x && one.y === cell.y && one.z === cell.z,
  );
  const reject = wired
    ? null
    : start
      ? wireReject(
          { cell: from, tier: start.tier ?? 1, span: start.span ?? 0 },
          { cell, tier: here.tier ?? 1 },
          tier,
        )
      : "wrong_target";
  return {
    action: { kind: "wire", from, cell },
    ...drawn,
    reject: reject ?? reach(cell),
    prompt: { key: wired ? "ui.prompt.wireCut" : "ui.prompt.wireTo" },
  };
}

/**
 * The Tending Wand in hand (v0.7, 6.2, 12): a spreader first, standing on
 * the top aimed at or aimed at itself; then the piece it is bound to (a
 * pool, another spreader or a flower that uses Nectar), checked as the host
 * checks it. The same pair again frees it, the spreader again lets it go.
 * Null where there is no Nectar piece to pick.
 */
function wandTarget(
  world: AimWorld,
  lookups: GameLookups,
  actor: Actor,
  pick: Pick,
  reach: (cell: Cell) => RejectReason | null,
): Target["use"] {
  if (pick.kind === "sky") return null;
  const at = (cell: Cell) => world.tileEntities.get(cellKey(cell.x, cell.y, cell.z));
  const nodeAt = (cell: Cell) => {
    const entity = at(cell);
    return entity ? nectarNodeOf(lookups.tileEntityDef(entity.def)) : undefined;
  };
  const above: Cell = { x: pick.x, y: pick.y, z: pick.z + 1 };
  const own: Cell = { x: pick.x, y: pick.y, z: pick.z };
  const cell = pick.kind === "top" && nodeAt(above) ? above : nodeAt(own) ? own : null;
  if (!cell) return null;
  const drawn = drawnAt(cell, true);
  const from = actor.bindFrom ?? null;
  if (!from) {
    // Only a spreader is picked first.
    if (nodeAt(cell)?.role !== "conduit") return null;
    return {
      action: { kind: "bind", from: null, cell },
      ...drawn,
      reject: reach(cell),
      prompt: { key: "ui.prompt.bindFrom" },
    };
  }
  if (from.x === cell.x && from.y === cell.y && from.z === cell.z) {
    return {
      action: { kind: "bind", from, cell },
      ...drawn,
      reject: null,
      prompt: { key: "ui.prompt.bindCancel" },
    };
  }
  const pieces = nectarPieces(
    [at(from), at(cell)].filter((one) => one !== undefined),
    (id) => lookups.tileEntityDef(id),
  );
  const same = (a: Cell, b: Cell) => a.x === b.x && a.y === b.y && a.z === b.z;
  const spreader = pieces.find((one) => same(one.cell, from));
  const target = pieces.find((one) => same(one.cell, cell));
  const bound = spreader?.state.bound;
  const freeing = bound !== undefined && same(bound, cell);
  const solidAt = (x: number, y: number, z: number) => {
    if (lookups.blockTable.defOf(blockAt(world.grid, x, y, z))?.solid) return true;
    const between = world.tileEntities.get(cellKey(x, y, z));
    return between ? lookups.tileEntityDef(between.def)?.blocksMovement === true : false;
  };
  const reject = bindReject(spreader, target, solidAt);
  return {
    action: { kind: "bind", from, cell },
    ...drawn,
    reject: reject ?? (actor.busy ? "busy" : reach(from)),
    prompt: { key: freeing ? "ui.prompt.bindFree" : "ui.prompt.bindTo" },
  };
}

/** Everything the two action buttons would do right now (11.3). */
/**
 * With the Seed Sling or the Ember Lantern in hand and nothing else to do
 * where we aim, the use button fires it. Anything aimed at that has its own
 * use (a chest, a door) still comes first.
 */
function fireTarget(lookups: GameLookups, actor: Actor): Target["use"] {
  const use = actor.held ? lookups.item(actor.held.item)?.use : undefined;
  const kind = use?.kind;
  // The Rancher's bell is rung like a sling is fired; only in a barn does it bring anything (D-245).
  const bell = use?.kind === "calling_tool" && use.tool === "bell";
  // A brew in hand is drunk, a splash tonic thrown where we stand (v0.7, 5.4).
  const brew = use?.kind === "brew" ? use.brew : null;
  if ((kind !== "sling" && kind !== "lantern" && !bell && !brew) || actor.slot === undefined)
    return null;
  const cell = {
    x: Math.floor(actor.body.x),
    y: Math.floor(actor.body.y),
    z: Math.max(0, footLayer(actor.body.h)),
  };
  return {
    action: { kind: "fire", slot: actor.slot, cell },
    ...drawnAt(cell, true),
    reject: actor.busy ? "busy" : null,
    prompt: {
      key: brew
        ? brew === "splash"
          ? "ui.prompt.throwBrew"
          : "ui.prompt.drink"
        : bell
          ? "ui.prompt.bell"
          : kind === "sling"
            ? use?.kind === "sling" && use.lens
              ? "ui.prompt.lens"
              : "ui.prompt.sling"
            : "ui.prompt.lantern",
    },
  };
}

/**
 * With the wrench in hand (v0.7, D-245): a piece that faces, standing on the
 * top aimed at or aimed at itself, or a block that turns. Null when there is
 * nothing to turn, so the hand still opens a chest.
 */
function wrenchTarget(
  world: AimWorld,
  lookups: GameLookups,
  pick: Pick,
  reach: (cell: Cell) => RejectReason | null,
): Target["use"] {
  if (pick.kind === "sky") return null;
  const turn = (cell: Cell, top: boolean) => ({
    action: { kind: "interact" as const, verb: "turn" as const, cell },
    ...drawnAt(cell, top),
    reject: reach(cell),
    prompt: { key: "ui.prompt.turn" } satisfies Prompt,
  });
  const faces = (cell: Cell) => {
    const entity = world.tileEntities.get(cellKey(cell.x, cell.y, cell.z));
    return entity ? lookups.tileEntityDef(entity.def)?.faces === true : false;
  };
  const above = { x: pick.x, y: pick.y, z: pick.z + 1 };
  if (pick.kind === "top" && faces(above)) return turn(above, true);
  const cell = { x: pick.x, y: pick.y, z: pick.z };
  if (faces(cell)) return turn(cell, pick.kind === "top");
  const block = lookups.blockTable.defOf(blockAt(world.grid, cell.x, cell.y, cell.z));
  return block?.rotates ? turn(cell, pick.kind === "top") : null;
}

export function resolveTarget(
  world: AimWorld,
  lookups: GameLookups,
  config: MoveConfig,
  tools: ToolRules,
  actor: Actor,
  pick: Pick,
  layerShift: number,
): Target {
  const use =
    useTarget(world, lookups, config, actor, pick, layerShift) ?? fireTarget(lookups, actor);
  const breaks = breakTarget(world, lookups, config, tools, actor, pick);
  return {
    break: breaks,
    use,
    // With the wrench, the break button lifts a machine whole: the line says so (D-264).
    note:
      breaks?.lift && !breaks.reject
        ? { key: "ui.note.lift" }
        : noteFor(world, lookups, actor, pick, use),
  };
}

/** The settings a signal piece has a row for (v0.6, 5.5, 11.1). */
export function signalSettings(
  signal: Extract<TileEntityDef["components"][number], { kind: "signal" }>,
): readonly ("mode" | "period" | "target" | "item" | "hours" | "weather" | "note")[] {
  if (signal.gate === "compare") return ["mode"];
  if (signal.gate === "timer") return ["period"];
  if (signal.gate === "counter") return ["target"];
  if (signal.reads === "items") return ["item"];
  if (signal.reads === "clock") return ["hours"];
  if (signal.reads === "weather") return ["weather"];
  if (signal.acts === "note") return ["note"];
  return [];
}

const LINKING_WAND = "item.linking_wand";
/** How far a collector or a lens aims (balance.starlight.lensSpan). */
export const BEAM_SPAN = balance.starlight.lensSpan;

/** Whether a piece sends a beam (a collector or a lens), or takes one (a lens or a store). */
export function beamRole(
  lookups: GameLookups,
  def: string | undefined,
): "sends" | "store" | undefined {
  const tags = def ? lookups.tileEntityDef(def)?.tags : undefined;
  if (!tags) return undefined;
  if (tags.includes("starlight_collector") || tags.includes("starlight_lens")) return "sends";
  if (tags.includes("starlight_store")) return "store";
  return undefined;
}

/**
 * The linking wand (v0.9, 5.3): the first press picks a collector or a
 * lens, the next aims it at a lens, a store or iron ore within its span, or
 * frees it when aimed at what it already aims at. The host checks the line.
 */
function beamTarget(
  world: AimWorld,
  lookups: GameLookups,
  actor: Actor,
  pick: Pick,
  reach: (cell: Cell) => RejectReason | null,
): Target["use"] {
  if (pick.kind === "sky") return null;
  const at = (cell: Cell) => world.tileEntities.get(cellKey(cell.x, cell.y, cell.z));
  const above: Cell = { x: pick.x, y: pick.y, z: pick.z + 1 };
  const own: Cell = { x: pick.x, y: pick.y, z: pick.z };
  const from = actor.bindFrom ?? null;
  const roleAt = (cell: Cell) => beamRole(lookups, at(cell)?.def);
  if (!from) {
    const cell =
      pick.kind === "top" && roleAt(above) === "sends"
        ? above
        : roleAt(own) === "sends"
          ? own
          : null;
    if (!cell) return null;
    return {
      action: { kind: "bind", from: null, cell },
      ...drawnAt(cell, true),
      reject: reach(cell),
      prompt: { key: "ui.prompt.beamFrom" },
    };
  }
  // Iron ore, or a block of iron, turns to starmetal under a beam (D-373).
  const ore = (cell: Cell) => {
    const id = lookups.blockTable.idOf(blockAt(world.grid, cell.x, cell.y, cell.z));
    return id === "block.iron_ore" || id === "block.iron_block";
  };
  const cell = pick.kind === "top" && roleAt(above) ? above : roleAt(own) || ore(own) ? own : null;
  if (!cell) return null;
  if (from.x === cell.x && from.y === cell.y && from.z === cell.z) {
    return {
      action: { kind: "bind", from, cell },
      ...drawnAt(cell, true),
      reject: null,
      prompt: { key: "ui.prompt.bindCancel" },
    };
  }
  const bound = at(from)?.state.bound;
  const freeing =
    bound !== undefined && bound.x === cell.x && bound.y === cell.y && bound.z === cell.z;
  const far = Math.hypot(cell.x - from.x, cell.y - from.y, cell.z - from.z) > BEAM_SPAN;
  return {
    action: { kind: "bind", from, cell },
    ...drawnAt(cell, true),
    reject: far && !freeing ? "too_far" : actor.busy ? "busy" : reach(from),
    prompt: { key: freeing ? "ui.prompt.beamFree" : "ui.prompt.beamTo" },
  };
}

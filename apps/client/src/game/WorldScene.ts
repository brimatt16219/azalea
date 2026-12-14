import { haptic } from "../haptics";
import { hexColor, numColor } from "@azalea/art";
import {
  familiarDef,
  livingEffects,
  BUGS,
  HOME_ZONE,
  balance,
  skyTonight,
  content,
  type FestivalDef,
  en,
  type IslandDef,
  type EventEffect,
  type ItemDef,
  type SkyTonight,
  type StringKey,
} from "@azalea/content";
import {
  CREATURE_ACTIONS,
  FACINGS,
  PLAYER_ACTIONS,
  codeOf,
  lineOf,
  type Callings,
  type Research,
  type PublicTileEntity,
  type RejectReason,
} from "@azalea/protocol";
import {
  EMPTY_GRID,
  SIM_TICK_MS,
  SIM_TICK_RATE,
  ZONE_LAYERS,
  blockAt,
  cellKey,
  chunkCoord,
  componentOf,
  inReach,
  moveConfig,
  perkEffects,
  plotOrigin,
  setBlocks,
} from "@azalea/sim";
import Phaser from "phaser";
import { encodeShot } from "../bugReports/screenshot";
import { CAPSTONES_AT, callingMoments, carriesTool, type CallingMoment } from "../ui/callings";
import { gameBus, type BossView, type GameEvents, type Head } from "../bus";
import { ATLAS } from "./atlas";
import { rejectKey } from "../errors";
import {
  FACINGS as BUILD_TURNS,
  type BuildState,
  type InputAction,
  type InputHub,
} from "../input/hub";
import type { RoomSnapshot, SyncedCart, SyncedPlayer, SyncedVillager } from "../net/GameConnection";
import type { WorldLink } from "../net/WorldLink";
import {
  chunkRows,
  lookups,
  type CellRef,
  type FightMessage,
  type MirrorChange,
  type SlingShot,
} from "../net/WorldMirror";
import { floorIndexAt, placeAt } from "../ui/dungeonNotes";
import { seasonOfDay } from "../ui/days";
import { placeOfZone, regionOfZone } from "../ui/chart";
import { CreatureLayer } from "./creatures";
import { CritterLayer, animalFeeds, crittersOf, GolemWalks, petLights } from "./critters";
import {
  CartLayer,
  TrainPrediction,
  cartLook,
  cartOf,
  mirrorTrack,
  nextSwitch,
  statMul,
} from "./carts";
import {
  WEAPON_SHOW_MS,
  burstScale,
  calmSpots,
  lastingLook,
  orbitSpots,
  shotFlightMs,
  slashLook,
  turretRecoil,
  swingKind,
  weaponPose,
} from "./fightLooks";
import { beamLines } from "./beams";
import {
  GREY_MOTE,
  MOTES,
  NECTAR_MOTE,
  bindingOf,
  breathAt,
  capacityOf,
  crowdOf,
  flowerSparkDue,
  flowerSparkOf,
  magicFlowerOf,
  moteAlong,
  motesOf,
  nectarLinks,
  nectarNodeOf,
  nectarPieces,
  nectarWorking,
  networkHeld,
  storedAt,
  type NectarLink,
  type NectarPiece,
} from "./nectar";
import { isSplash, ritualName } from "../ui/brewing";
import { aspectSprite, newlyKnown, newlyScanned } from "../ui/research";
import {
  RITUAL_MOTE_FLIGHT_MS,
  RITUAL_MOTE_MS,
  bubbleDue,
  dueEvery,
  moteArc,
  pieceMoments,
  wobbleLook,
  type PieceMoment,
  type WobbleKind,
} from "./brewFx";
import { hungryChestNear, wardOpened } from "./gearFx";
import {
  networkOf,
  overlayTone,
  flowMark,
  pieceShare,
  sagPoints,
  sparkNodeOf,
  wireTone,
  wiresOf,
} from "./wires";
import {
  capstoneCell,
  footLayer,
  pickAt,
  pickInFront,
  skyCell,
  resolveTarget,
  type Cell,
  type Actor,
  type FootCell,
  type Pick,
  type Prompt,
  type Target,
  BEAM_SPAN,
  beamRole,
} from "./aim";
import { CUT_COLUMNS, CUT_ROWS, cutOf, cutawayAt, type Cutaway } from "./cutaway";
import { CharacterView, TUCK_RISE } from "./CharacterView";
import { FIRST_SKY } from "../net/GameConnection";
import { effectsLevel, lightingLevel, onLightingLevel } from "../settings";
import {
  STILL_MS,
  effectCap,
  effectMode,
  castSprite,
  hitSprite,
  overCap,
  stillFrame,
} from "./effectPlayer";
import {
  LIGHT_COLORS,
  ambientAt,
  blockLightsIn,
  darkness,
  faceTint,
  hexOf,
  SHADOW_ALPHA,
  lightOf,
  shadowAt,
  stopsLight,
  unlitRects,
  type LightCell,
  type Rect,
} from "./lighting";
import { createTrack, type Track } from "./interpolation";
import {
  DRIFT,
  RAIN,
  countFor,
  driftPiece,
  SPRAY,
  glintBurst,
  callingRing,
  glintTravel,
  sprayArc,
  sprayDue,
  sprayOffsets,
  rainDrop,
  rainSplash,
  type View,
} from "./particles";
import {
  characterPose,
  type CharacterLook,
  effectFrame,
  firstFrame,
  frameAt,
  lastFrame,
  loopFrame,
  spriteOrigin,
  tileEntityLook,
} from "./looks";
import {
  INPUT_STEP_MS,
  createPrediction,
  paceOf,
  type HeldInput,
  type Prediction,
} from "./prediction";
import { pieceFrame, subFrame } from "./edges";
import { swayAt } from "./wind";
import { villagerAt, villagerCell, villagerDef, villagerLook } from "./villagers";
import { buildCells } from "./buildCells";
import { patternGhost } from "./patternGhost";
import { riteStatus, stoneOf } from "./rites";
import { captiveSpots } from "./captives";
import {
  AIR_MOTES,
  airMote,
  decorOf,
  dimmed,
  parseStrands,
  pieceMarks,
  roomLookAt,
  type Decor,
  type PieceMark,
} from "./reachLooks";
import { openSecondsLeft, parseBossSky, selfSetPieces, type SelfCounts } from "./starwatchLooks";
import type { CreatureMoment } from "./creatures";
import { buriedSpots, digCell } from "./treasure";
import { cellOnLayer, pickedItem, strokePreview } from "./buildMode";
import { azaleaLook, isAzalea } from "./azalea";
import {
  filterPixels,
  frameInset,
  frameRects,
  photoName,
  type PhotoFilter,
  type PhotoFrame,
} from "./photo";
import { RISE, riseAt } from "./rising";
import {
  cellToView,
  pointToView,
  pointToWorld,
  turnBy,
  turnValue,
  valueToWorld,
  type Turn,
} from "./view";
import { predictionToView, viewLink } from "./viewLink";
import { onViewTurn, setViewTurn, viewTurn } from "../settings";
import { VoyageLayer } from "./voyage";
import { StatusLoops } from "./statusLoops";
import {
  StepTracker,
  ambientOf,
  ambientPicks,
  breakSprite,
  dripSprite,
  eventSprite,
  frosty,
  isWorking,
  machineDoneSprite,
  machineWorkSprite,
  type WorkState,
  hashCell,
  placeSprite,
  snowing,
  stepSprite,
  weatherCells,
  weatherSprite,
  type TileView,
} from "./worldFx";
import { leaveSprite, phaseSprite, sootheSprite, spawnSprite } from "./creatureFx";
import {
  LAYER,
  TILE,
  WATER_DROP,
  buildStrip,
  cellFaces,
  floorPy,
  entityDepth,
  faceAt,
  stripDepth,
  overDepth,
  overhead,
  effectDepth,
  stripKey,
  stripsTouchedBy,
  topPy,
  worldToPixel,
  zoomFor,
  type Face,
} from "./strips";

export const WORLD_SCENE = "world";

/** Events between the scene and the screens that name a place in the world (issue #233). */
const PLACED_EVENTS = new Set<keyof GameEvents>([
  "world:moved",
  "world:station",
  "world:board",
  "world:jobPick",
  "world:sign",
  "world:mirror",
  "world:banner",
  "world:workshop",
  "world:draughts",
  "world:helm",
  "world:masterStone",
  "world:callingStone",
  "world:golemBench",
  "world:stargaze",
  "world:starAltar",
  "world:grindstone",
  "world:desk",
  "world:railStation",
  "world:blueprintBox",
  "world:blueprintPlace",
  "world:moveSite",
  "world:pod",
  "world:puff",
  "world:moment",
  "dev:effect",
]);

/** The mark on a glued cell while glue is in hand (5.3). */
const GLUE_MARK = "ui.glue";

/** One face or piece lifted by a moving contraption, placed from its cell. */
interface MoverPiece {
  image: Phaser.GameObjects.Image;
  cell: { x: number; y: number; z: number };
  /** Its offset from the top left of its cell's top face, in pixels. */
  dpx: number;
  dpy: number;
  entity?: true;
}

/** A contraption's move as drawn: its step or turn, its ticks, and what it lifted. */
interface Mover {
  dx: number;
  dy: number;
  dz: number;
  turn: -1 | 0 | 1;
  startTick: number;
  endTick: number;
  base: { x: number; y: number; z: number };
  pieces: MoverPiece[];
}

export interface WorldSceneData {
  link: WorldLink;
  input: InputHub;
  /** Shows frames a second and draw calls, for the renderer check (11.2). */
  debug: boolean;
  /** We just came through a link from another zone: the scene fades in (7.2). */
  arrived?: boolean;
}

/** How long the world fades out and in when we go through a link to another zone. */
const ZONE_FADE_OUT_MS = 180;
/** The way each facing points, for a roll from standing still. */
/** A structure's footprint ghost: grass 4 where it fills, warm 2 where taken (D-040). */
const FOOT_OK = 0x84bf55;
const FOOT_TAKEN = 0xc4443c;
const FOOT_ALPHA = 0.4;

const FACING_STEP: Record<(typeof FACINGS)[number], { dx: -1 | 0 | 1; dy: -1 | 0 | 1 }> = {
  down: { dx: 0, dy: 1 },
  up: { dx: 0, dy: -1 },
  left: { dx: -1, dy: 0 },
  right: { dx: 1, dy: 0 },
};
const ZONE_FADE_IN_MS = 260;
/** How often walking golems are placed again between patches. */
const GOLEM_REDRAW_MS = 100;
/** Photo mode's pan (call 28): screen pixels a step at full tilt, and how far from the player. */
const PHOTO_PAN_SPEED = 6;
const PHOTO_PAN_TILES = 14;
/** How fast a sling's seed flies, in tiles a second: quick, but there to be seen. */
const SEED_SPEED = 24;
/** What a sling throws when its item names nothing of its own (issue #245). */
const SEED_SPRITE = "fx.sling_seed";

interface Strip {
  blitter: Phaser.GameObjects.Blitter;
  /** The faces of blocks with room under them, drawn after the row's entities (issue #188). */
  over: Phaser.GameObjects.Blitter;
  faces: Face[];
  bobs: Phaser.GameObjects.Bob[];
  /**
   * The bobs whose sprite has more than one frame (water), with that sprite,
   * and the rectangle cut from each frame when the bob is a piece of it.
   */
  moving: {
    bob: Phaser.GameObjects.Bob;
    sprite: string;
    frame: string;
    cut: { x: number; y: number; width: number; height: number } | null;
  }[];
  /** The bobs that lean in the wind (D-068), with the cell they belong to. */
  swaying: { bob: Phaser.GameObjects.Bob; px: number; x: number; y: number }[];
  /** The bobs of a plot that is rising (11.4): where each belongs, how solid, and since when. */
  risers: { bob: Phaser.GameObjects.Bob; py: number; alpha: number; startMs: number }[];
  y: number;
}

interface EntityView {
  image: Phaser.GameObjects.Image;
  mark: Phaser.GameObjects.Image | null;
  /** The sprite of the mark, which may have frames. */
  markSprite: string | null;
  /** The shadow of a thing that stands tall enough to block the way. */
  shadow: Phaser.GameObjects.Image | null;
  sprite: string;
  /** What rides a belt, small, front first (6.2). */
  riders: Phaser.GameObjects.Image[];
}

interface DropView {
  image: Phaser.GameObjects.Image;
  shadow: Phaser.GameObjects.Image;
  /** Where it was last drawn, in tiles, for the glints when it is picked up. */
  at: { x: number; y: number; h: number };
}

/** A spot where raindrops land. The ground under it is looked up once each time it moves. */
interface SplashView {
  image: Phaser.GameObjects.Image;
  turn: number;
  onGround: boolean;
}

/** How far into a drawer's top the item it keeps sits, in world pixels (6.11). */
const DRAWER_LABEL_SINK = 8;

/** The way a belt carries, as a step in tiles, from the way it faces. */
function beltStep(facing: string | undefined): readonly [number, number] {
  if (facing === "n") return [0, -1];
  if (facing === "e") return [1, 0];
  if (facing === "w") return [-1, 0];
  return [0, 1];
}
const RAIN_DROP = "fx.rain_drop";
const RAIN_SPLASH = "fx.rain_splash";
/** A change of more cells than this is not a hand at work, and shows no break or place effect. */
const BLOCK_MOMENTS_MAX = 8;
/** How often a few blocks of the view are picked to show their ambient, in ms. */
const AMBIENT_SLOT_MS = 350;
/** Tiles of view for each ambient effect picked a slot. */
const AMBIENT_AREA = 240;
/** The most puddles or frost spots drawn at once. */
const WEATHER_MARKS_MAX = 60;
/** How dark it must be for frost to count it as night. */
const NIGHT_DARKNESS = 0.3;
/** Snow falls at this share of the rain's speed. */
const SNOW_SLOW = 0.3;
/** Machines at work show their loop every this many ambient slots. */
const MACHINE_EVERY_SLOTS = 3;
/** The most working machines that show their loop at once. */
const MACHINE_WORK_MAX = 10;
/** The components of a piece that works on jobs. */
const isWorkPiece = (component: { kind: string }): boolean =>
  component.kind === "processor" || component.kind === "foundry" || component.kind === "cooking";
const GLINT = "fx.glint";
/** Starwatch pieces whose look turning plays a set piece (D-371). */
const STAR_PIECES: Partial<Record<string, { look: string; fx: string }>> = {
  "te.trace_plate": { look: "traced", fx: "fx.trace_done" },
  "te.stalled_golem": { look: "done", fx: "fx.golem_wake" },
};
/** A page of the Bookwyrm's shelves (10.4). */
const PAGE_MOTE = "fx.mote.page";
/** How often the bells a boss hides in rustle, and how far from it. */
const BELL_RUSTLE_MS = 1100;
const BELL_RUSTLE_TILES = 16;
/** The layer a dungeon's pieces stand on (D-109). */
const PIECE_Z = 9;
/** The glider drawn over a body that glides (D-195, D-197), a little above the head. */
const GLIDER = "item.glider";
const GLIDER_LIFT_PX = 30;
const SPRAY_DROP = "fx.spray_drop";
/** The drift floats behind the island, so it only shows over the open sky. */
const DRIFT_DEPTH = -1e7;
/** The sky's bands lie behind everything, the drift included (call 35). */
/** Rain comes and goes over this long. */
const RAIN_FADE_MS = 1500;
/** A drop that goes this close to someone was picked up, not lost. */
const PICKUP_REACH = 1.6;

/** A baked effect playing once (D-049). */
interface EffectView {
  image: Phaser.GameObjects.Image;
  sprite: string;
  startMs: number;
  /** Dev only: stay on this frame for a while, to be looked at. */
  hold?: number;
  /** With less motion or reduced effects: this one frame until `untilMs` (D-316). */
  still?: string;
  /** A show that lasts: it stays on its last frame until then (a pod's rainbow). */
  untilMs?: number;
  /** Goes round its frames until `untilMs`, rather than resting on its last: a bee (row 6). */
  loops?: boolean;
  /** A particle that flies: where it began and how fast, in pixels a second. */
  fly?: { px: number; py: number; vx: number; vy: number };
  /** A drop of a sprinkler's spray: from the head to the middle of a tile it waters. */
  arc?: { px: number; py: number; tx: number; ty: number };
  /**
   * Moved by the engine each frame (a weapon in hand, a leaf round its holder,
   * issues #170 and #181): where it is now, or null once it is gone.
   */
  move?: (ageMs: number) => { px: number; py: number; scaleY?: number; depth?: number } | null;
  /** A sling's seed in flight: straight from the player to where it stopped, then a puff. */
  shot?: {
    px: number;
    py: number;
    tx: number;
    ty: number;
    flightMs: number;
    /**
     * Where it flies over, in tiles: each frame it takes the height and the
     * drawing order of the ground under it (issue #246), so walls, roofs and
     * canopies in front of it cover it.
     */
    over: { x: number; y: number; tx: number; ty: number };
    /** Goes round its frames while it flies, unless less motion is asked for (issue #245). */
    spin?: boolean;
    /** What shows where it lands: a puff for a seed, a spark for a weapon's shot. */
    lands?: string;
    /** The landing's place in the drawing order, when it has one. */
    depth?: number;
  };
}

const HOLD_MS = 4000;
/** Effect images kept for reuse at most. */
const EFFECT_POOL = 64;
/** How far from a shielded boss its pieces are counted, in tiles (the Overseer's pylons). */
const SHIELD_TILES = 16;
/** How near a multiblock's controller its missing cells show, in tiles (D-223). */
const PATTERN_TILES = 10;
/** How far in front of a fighter a swing is drawn, in world pixels. */
const SWING_REACH_PX = 10;
const BOLT = "fx.bolt";
const HEAL = "fx.heal_sparkle";
/** Status icons sit beside a character's chest, a step apart (issue #182). */
const STATUS_SIDE_PX = 9;
const STATUS_STEP_PX = 9;
const STATUS_UP_PX = 18;
/** How often a status icon drifts up from whoever has it, and for how long. */
const STATUS_DRIFT_MS = 900;
const STATUS_DRIFT_LIFE_MS = 700;
const SUMMON = "fx.turret_flower";
/** What a summon shoots when its attack names nothing (issue #242). */
const POLLEN = "fx.pollen";
const ORBIT = "fx.orbit_leaf";
const SHIELD = "fx.shield_ring";

/** The item sprite that shows a weapon in hand: its own, or the first of its class (issue #170). */
const weaponSprites = new Map<string, string | null>();
function weaponSprite(weapon: string, cls: string): string | null {
  const known = weaponSprites.get(weapon);
  if (known !== undefined) return known;
  const items: readonly ItemDef[] = content.items;
  const own = items.find((item) => item.weapon === weapon);
  const kin =
    own ??
    items.find((item) => item.weapon !== undefined && lookups.weapon(item.weapon)?.class === cls);
  const sprite = kin?.sprite ?? null;
  weaponSprites.set(weapon, sprite);
  return sprite;
}
/** How often our roll leaves a puff of dust. */
const ROLL_PUFF_MS = 70;
/** How often the sprinklers in view are asked whether it is their moment to spray. */
const SPRAY_CHECK_MS = 250;
/** The bubbles and steam of a brew (10.4). */
const BUBBLE = "fx.mote.bubble";
/** How far apart a scan's aspects rise, one after another (10.4). */
const SCAN_RISE_MS = 260;
const STEAM = "fx.mote.steam";
/** How far above the floor a sprinkler's head is, where its drops leave from. */
const SPRAY_HEAD_PX = 10;

interface OtherPlayer {
  view: CharacterView;
  track: Track;
  latest: SyncedPlayer;
}

interface VillagerView {
  view: CharacterView;
  track: Track;
  latest: SyncedVillager;
  look: { hair: number; outfit: number };
}

/** Faces this close in front of the player are thinned so the player stays visible (11.2). */
const HIDE_ROWS = 2;
const HIDE_ALPHA = 0.4;
/** How solid the held block's ghost is in build mode. */
const HELD_GHOST_ALPHA = 0.6;
/** The build grid shows this many cells each way around the aim. */
const GRID_REACH = 3;
/** Never run more than this many input steps in one frame (a tab that was asleep). */
const MAX_BACKLOG_MS = 250;

const LIGHT_MAP = "lightmap";
const GLOW = "glow";
/** Phaser's own plain white texture. */
const WHITE = "__WHITE";
const GLOW_SIZE = 64;
/** A character in bed is looked for in a bed this close to where the body stands. */
const BED_REACH = 3;
/** A character on a seat sits this many pixels above the floor. */
const SIT_RISE = 5;
/** A character sprite is this many pixels tall, feet to the top of the head. */
const CHARACTER_HEIGHT = 24;

interface LightSpot extends LightCell {
  px: number;
  py: number;
  color: keyof typeof LIGHT_COLORS;
  /** A magic piece at work: its light swells and settles (10.1). */
  breathe?: boolean;
}

const config = moveConfig(balance);

/**
 * The world on screen: terrain as row strips (D-043), tile entities, drops
 * and characters sorted between the rows, and the local player moved ahead of
 * the host by the shared movement rules. It only draws. Every change to the
 * world arrives through the mirror.
 */
export class WorldScene extends Phaser.Scene {
  /** What the scene sees: the world turned into view space (issue #233). */
  private link!: WorldLink;
  /** The link as the world has it, for what must stay in the world: our own body's movement. */
  private rawLink!: WorldLink;
  /** How many quarters the view is turned, clockwise (issue #233). */
  private turn: Turn = 0;
  private hub!: InputHub;
  private debug = false;

  private strips = new Map<string, Strip>();
  private entities = new Map<string, EntityView>();
  private drops = new Map<string, DropView>();
  private others = new Map<string, OtherPlayer>();
  /** The glider over each body that glides, by profile. */
  private gliders = new Map<string, Phaser.GameObjects.Image>();
  /** The status icons beside each character, by session (issue #182). */
  private statusMarks = new Map<
    string,
    { images: Phaser.GameObjects.Image[]; lastDriftMs: number }
  >();
  /** Each status's loop on the players who hold it (D-337). */
  private statusLoops: StatusLoops | null = null;
  private villagers = new Map<string, VillagerView>();
  /** Fennick's mark at home for us today (D-186), from his dig service. */
  private homeDig: [number, number] | null = null;
  private marks: Phaser.GameObjects.Graphics | null = null;
  private captives = new Map<
    string,
    {
      view: CharacterView;
      look: ReturnType<typeof villagerLook>;
      x: number;
      y: number;
      /** The glass bell jar drawn over them (Wick), until a drawing stands in (D-268). */
      jar: Phaser.GameObjects.Graphics | null;
      /** Whether that cover is a sealed seed pod (Hollis, v0.8) rather than a jar. */
      pod: boolean;
    }
  >();
  /** The aspect or reagent over each lock, well and shelf of the Reach (D-268). */
  private reachMarks: { mark: PieceMark; image: Phaser.GameObjects.Image }[] = [];
  /** The scatter of the room's decor (10.2, D-269), and when it last looked at what stands there. */
  private decor: { decor: Decor; image: Phaser.GameObjects.Image }[] = [];
  private decorCheckedAtMs = -1e9;
  /** The motes of the air of the room we stand in (10.2). */
  private airMotes: Phaser.GameObjects.Image[] = [];
  /** When the bells a boss hides in last rustled. */
  private rustledAtMs = -1e9;
  private self: { view: CharacterView; latest: SyncedPlayer } | null = null;
  private prediction: Prediction | null = null;
  /** The same prediction as the world has it: where our body really is (issue #233). */
  private worldPrediction: Prediction | null = null;
  private backlogMs = 0;
  private facing: (typeof FACINGS)[number] = "down";
  /** The station we are working at ourselves, if any. */
  private workedAt: CellRef | null = null;
  private faded: { bob: Phaser.GameObjects.Bob; alpha: number }[] = [];
  /** The layer of the ground underfoot. What lies below it is shaded by how far (11.2). */
  private ground = ZONE_LAYERS;
  private groundAt = "";
  private lightMap!: Phaser.Textures.DynamicTexture;
  private lightBlend!: Phaser.Filters.Blend;
  /** Lights that stand in the world. Worked out again when a tile entity changes. */
  private fixedLights: LightSpot[] | null = null;
  /** The glowing blocks of each chunk (10.1), found when the chunk is built. */
  private blockLights = new Map<string, LightSpot[]>();
  /** What each cafe guest ordered, by table cell, and the tables each bell has guests at (5.7). */
  private orders = new Map<string, string>();
  private bellTables = new Map<string, string[]>();
  /** Where no light reaches inside the pools (walls stop light), and what it was worked out for. */
  private unlit: Rect[] = [];
  private unlitFor = "?";
  private seenFaces = new Map<string, readonly string[] | null>();
  /** A little glow on each flame, over its edges (11.2). */
  private halos: Phaser.GameObjects.Image[] = [];
  private effects: EffectView[] = [];
  /** Effect images let go, kept to be used again (D-316). */
  private effectPool: Phaser.GameObjects.Image[] = [];
  /** Summons standing now, so a hit from one opens it up (issue #242). */
  private summons: { x: number; y: number; shot: string; firedMs: number; untilMs: number }[] = [];
  /** When the last puff of our roll's dust was made. */
  private lastRollPuffMs = -1e9;
  /** When the sprinklers were last asked whether it is their moment to spray. */
  private sprayCheckedMs = 0;
  private rainDrops: Phaser.GameObjects.Image[] = [];
  private rainSplashes: SplashView[] = [];
  /** Each walker's steps since their last footstep (row 3). */
  private readonly steps = new StepTracker();
  /** The slot of time the last ambient effects were picked in. */
  private ambientSlot = -1;
  /** Tonight's sky, worked out once a day (row 5). */
  private tonight: ({ day: number } & SkyTonight) | null = null;
  /** Each machine or station's last known work: true while working (row 4). */
  private readonly machineWork = new Map<string, boolean>();
  /** An apiary's queen and a workshop's ledger as last seen, for their set pieces (row 6). */
  private readonly pieceMarks = new Map<
    string,
    { queen: boolean; ledger: boolean; tier: number; vt: number }
  >();
  /** The rites under way we know of, by their stone (v0.9, 10.4). */
  private ritesKnown: Set<string> | null = null;
  /** The Eddy's wave and boons held as last seen, to tell a new wave or boon. */
  private eddySeen: { wave: number; picked: number } | null = null;
  /** Whether we were on a voyage when last told. */
  private voyageSeen = false;
  /** Puddles and frost on tops, reused frame to frame (call 46). */
  private weatherMarks: Phaser.GameObjects.Image[] = [];
  private driftPieces: Phaser.GameObjects.Image[] = [];
  /** A plot that just rose: block changes inside it for a moment are its new ground. */
  private riseWindow: { x0: number; y0: number; x1: number; y1: number; untilMs: number } | null =
    null;
  /** Cells of a rising plot, and when they began to rise. */
  private risingCells = new Map<string, number>();
  /** How much of the rain is here, 0 to 1: it comes and goes softly. */
  private rainShare = 0;
  /** The time of the frame being drawn. Effects count from it. */
  private frameAtMs = 0;
  private shadowLook = { stretch: 1, alpha: SHADOW_ALPHA };
  private aimTold = "";
  private lightTold = "";
  private fadedAt = "";
  /** What is cut away around us: walls in front thinned, a roof overhead hidden (issue 164). */
  private cut: Cutaway | null = null;
  private cleanups: (() => void)[] = [];
  /** What the scene was started with, to start it again in another zone. */
  private startData!: WorldSceneData;
  /** The name of the place we stand in, as last told to the HUD. */
  private placeTold: string | null = null;
  /** True while the world fades out on the way to another zone. */
  /** Creatures, their wind-ups and the numbers of a fight (11.1). */
  private creatures: CreatureLayer | null = null;
  /** The sun windows' light in a beam room (D-184). */
  private beams: Phaser.GameObjects.Graphics | null = null;
  private critters: CritterLayer | null = null;
  private readonly golemWalks = new GolemWalks();
  private golemsDrawnAt = 0;
  /** Carts on track (v0.5, 5.4), the one we sit in, and our own train run ahead while we drive. */
  private carts: CartLayer | null = null;
  private seat: SyncedCart | null = null;
  /** A sky-boat voyage we are on (v0.5, 5.5): the host moves our body, we only steer. */
  private voyage: VoyageLayer | null = null;
  private voyageTrack: Track | null = null;
  private steerTold = 0;
  private train: TrainPrediction | null = null;
  private throttle = 0;
  private rideTold = "";
  /** Contraptions moving now (v0.5, 6.3): what each lifted, drawn sliding or turning, by base key. */
  private movers = new Map<string, Mover>();
  /** Contraption bases in the zone, by key, for the glue marks. */
  private bases = new Set<string>();
  private glueMarks: Phaser.GameObjects.Image[] = [];
  /** The tick of the latest patch and when it came, to tell the host's tick between patches. */
  private heard = { tick: 0, atMs: 0 };
  /** The dungeon floor we were last told to be on, for the HUD's keys and map. */
  private floorTold: number | null = null;
  /** A roll was pressed and waits for the next step of our body. */
  private dodgeAsked = false;
  /** Photo mode (call 28): the player stands still and the camera pans from where it was. */
  private photo = false;
  private photoAt = { px: 0, py: 0 };
  private leaving = false;
  private drawCalls = 0;
  private statsAtMs = 0;

  private target: Target | null = null;
  private ghost!: Phaser.GameObjects.Image;
  /** The footprint of a house kit or a project site being placed, one mark per ground cell (5.6). */
  private footprint: Phaser.GameObjects.Rectangle[] = [];
  /** The community project whose site is being placed, chosen at the notice board. */
  private placing: string | null = null;
  /** A blueprint in hand, and the box the blueprint tool is picking (v0.6, 11.1). */
  private blueprintHeld: string | null = null;
  private blueprintSize: readonly [number, number, number] | null = null;
  private blueprintBox: { from: Cell; to: Cell } | null = null;
  /** The ghosts last drawn, and the marks of the cells they still need. */
  private ghostsDrawn: unknown = null;
  private ghostMarks: Phaser.GameObjects.Image[] = [];
  /** The cells of a dungeon we may build in (D-224), marked while something placeable is held. */
  private buildCellMarks: Phaser.GameObjects.Image[] = [];
  private buildCellsDrawn: string | null = null;
  /** A multiblock's missing cells beside its controller, near us (D-223), and what they were drawn for. */
  private patternGhostMarks: Phaser.GameObjects.Image[] = [];
  private patternGhostsDrawn: string | null = null;
  /** The connector a wire is being strung from (v0.6, 6.2). */
  private wireFrom: { x: number; y: number; z: number } | null = null;
  /** Our callings as last drawn, for the moments a change brings (v0.7, 10.4). */
  private callingsSeen: Callings = { active: null, ranks: [] };
  /** Our research as last seen, to tell a new scan or entry (v0.7, 10.4). */
  private researchSeen: Research = { points: {}, known: [], scanned: [] };
  /** The cell our lens last read, and the Research Desk we last opened. */
  private scanAt: Cell | null = null;
  private deskAt: Cell | null = null;
  /** The spreader the Tending Wand picked first (v0.7, 6.2). */
  private bindFrom: { x: number; y: number; z: number } | null = null;
  /** The Nectar pieces and bindings of the zone, worked out again when a tile entity changes. */
  private nectar: { pieces: NectarPiece[]; links: NectarLink[] } | null = null;
  /** The motes flowing along the bindings (10.4), kept and moved each frame. */
  private nectarMotes: Phaser.GameObjects.Image[] = [];
  /** Each pool's last fill we drew, to see it brim over (the stand-in for `fx.nectar_bloom`). */
  private poolsFull = new Map<string, boolean>();
  /** When the magic flowers were last asked whether it is their moment to give off a spark. */
  private flowerSparkMs = 0;
  /** The last synced state of each cauldron and altar, to see a stir, a brew or a ritual (D-254). */
  private pieceStates = new Map<string, PublicTileEntity["state"]>();
  /** Whether each warded door was open when last synced, to glow as it opens (D-264). */
  private wardsOpen = new Map<string, boolean>();
  /** When the cauldrons and altars last gave off their bubbles and motes. */
  private brewFxMs = 0;
  /** Whether the network overlay is on (11.1). */
  private overlay = false;
  /** Wires, the spool's reach and the overlay, drawn over the world. */
  private wireLayer: Phaser.GameObjects.Graphics | null = null;
  /** The wires of the zone, worked out again when a tile entity changes. */
  private wireList: ReturnType<typeof wiresOf> | null = null;
  /** A job being given at the board, and which of its cells is picked next (6.7). */
  private assigning: { kind: string; step: "site" | "chest"; prompt?: string } | null = null;
  /** Build mode (11.2): the held block, faint, where it would go. */
  private heldGhost!: Phaser.GameObjects.Image;
  /** The grid over the layer being built on, a few cells around the aim. */
  private gridMarks: Phaser.GameObjects.Image[] = [];
  /** One mark on each cell of the stroke being drawn or waiting for its tick. */
  private strokeMarks: Phaser.GameObjects.Image[] = [];
  /** Where the stroke being drawn started, and where it reaches now. */
  private stroke: { from: Cell; to: Cell } | null = null;
  /** On touch, a drawn stroke waits here for the tick (11.2). */
  private pendingStroke: { from: Cell; to: Cell; tool: "line" | "rect" } | null = null;
  private wasBuildPrimary = false;
  private cracks!: Phaser.GameObjects.Image;
  /** The cracks on the front of what is being broken, beside those on its top (issue 167). */
  private cracksFront!: Phaser.GameObjects.Image;
  /** The mark on the front of the aimed cell, beside the one on its top (issue 167). */
  private ghostFront!: Phaser.GameObjects.Image;
  /** Where each player's head was drawn this frame, in world pixels, for chat bubbles. */
  private heads = new Map<string, { px: number; py: number }>();
  /** Each line out in the zone: its bobber, and the "!" over it on a bite (6.8). */
  private bobbers = new Map<
    string,
    { bobber: Phaser.GameObjects.Image; mark: Phaser.GameObjects.Image; state: string }
  >();
  /** What we are breaking, since when, and with which slot in hand. */
  private breaking: { cell: Cell; startMs: number; seconds: number; slot: number } | null = null;
  /** A cell the host said no to. Not tried again until the button is let go. */
  private refused: string | null = null;
  /** A Foundry the host asked about before breaking it: pressing on it again says yes. */
  private confirming: string | null = null;
  /**
   * What this press of the button is breaking. Holding on carries over to the
   * next thing of the same kind (up a trunk, through leaves) and no further,
   * so nobody digs a hole through the island by holding a moment too long.
   */
  private digging: string | null = null;
  /** Layers above or below the usual one for placing (Q and Z). */
  private layerShift = 0;
  private wasPrimary = false;
  private steppedAtMs = 0;
  private promptKey = "";

  constructor() {
    super(WORLD_SCENE);
  }

  /** Tells the screens something. A place in it goes back to the world first (issue #233). */
  private emit<K extends keyof GameEvents>(type: K, payload: GameEvents[K]): void {
    gameBus.emit(type, PLACED_EVENTS.has(type) ? valueToWorld(payload, this.turn) : payload);
  }

  /** Hears the screens. A place in what they say is turned into view space (issue #233). */
  private listen<K extends keyof GameEvents>(
    type: K,
    handler: (payload: GameEvents[K]) => void,
  ): () => void {
    return gameBus.on(type, (payload) =>
      handler(PLACED_EVENTS.has(type) ? turnValue(payload, this.turn) : payload),
    );
  }

  /** Turns the view a quarter either way: the scene starts again, seeing the world from its new side. */
  private turnView(way: 1 | -1): void {
    setViewTurn(turnBy(this.turn, way));
  }

  /** The view's turn changed (here or in the menu): start again from the new side. */
  private onTurn(turn: Turn): void {
    if (turn === this.turn || this.leaving) return;
    this.leaving = true;
    this.scene.restart({ ...this.startData, arrived: false });
  }

  /** Our own body in the world, not turned. */
  private rawPrediction(): { x: number; y: number } | null {
    return this.worldPrediction?.body ?? null;
  }

  /** A cell of the world, where view space has it. */
  private cellInView([x, y]: readonly [number, number]): [number, number] {
    return cellToView(x, y, this.turn);
  }

  /** A point of the world, where view space has it. */
  private pointInView<T extends { x: number; y: number }>(spot: T): T {
    const [x, y] = pointToView(spot.x, spot.y, this.turn);
    return { ...spot, x, y };
  }

  init(data: WorldSceneData): void {
    this.startData = data;
    this.placeTold = null;
    this.leaving = false;
    this.dodgeAsked = false;
    this.floorTold = null;
    this.rawLink = data.link;
    this.turn = viewTurn();
    this.link = viewLink(data.link, this.turn);
    this.hub = data.input;
    this.target = null;
    this.breaking = null;
    this.refused = null;
    this.digging = null;
    this.steppedAtMs = performance.now();
    this.layerShift = 0;
    this.wasPrimary = false;
    this.promptKey = "";
    this.debug = data.debug;
    this.strips = new Map();
    this.faded = [];
    this.fixedLights = null;
    this.blockLights = new Map();
    this.bindFrom = null;
    this.nectar = null;
    this.nectarMotes = [];
    this.poolsFull = new Map();
    this.pieceStates = new Map();
    this.lightTold = "";
    this.ground = ZONE_LAYERS;
    this.groundAt = "";
    this.entities = new Map();
    this.drops = new Map();
    this.others = new Map();
    this.gliders = new Map();
    this.statusMarks = new Map();
    this.statusLoops = new StatusLoops(this, ATLAS, () => !swayAllowed());
    this.movers = new Map();
    this.bases = new Set();
    this.glueMarks = [];
    this.seat = null;
    this.voyage = null;
    this.voyageTrack = null;
    this.steerTold = 0;
    this.train = null;
    this.throttle = 0;
    this.rideTold = "";
    this.self = null;
    this.prediction = null;
    this.worldPrediction = null;
    this.backlogMs = 0;
    this.faded = [];
    this.fadedAt = "";
    this.cleanups = [];
  }

  create(): void {
    const { mirror } = this.link;
    for (const { cx, cy } of mirror.chunkCoords()) this.rebuildChunk(cx, cy);
    const creatures = new CreatureLayer(
      this,
      ATLAS,
      (x, y) => this.groundPoint(x, y),
      (px, py, radiusPx) => this.landed(px, py, radiusPx),
      (moment, x, y, def) => this.reachMoment(moment, x, y, def),
    );
    this.creatures = creatures;
    this.cleanups.push(() => {
      creatures.destroy();
      this.creatures = null;
      this.emit("world:boss", { boss: null });
    });
    creatures.showCalm(calmSpots(mirror.dungeon).map((spot) => this.pointInView(spot)));
    const beams = this.add.graphics().setDepth(1e6 - 3);
    this.beams = beams;
    this.cleanups.push(() => {
      beams.destroy();
      this.beams = null;
    });
    this.syncBeams();
    this.syncCaptives();
    this.syncReachMarks();
    this.cleanups.push(() => {
      for (const one of this.reachMarks) one.image.destroy();
      this.reachMarks = [];
    });
    this.syncDecor();
    this.cleanups.push(() => {
      for (const one of this.decor) one.image.destroy();
      this.decor = [];
      for (const mote of this.airMotes) mote.destroy();
      this.airMotes = [];
    });
    const wireLayer = this.add.graphics().setDepth(1e6 - 2);
    this.wireLayer = wireLayer;
    this.cleanups.push(() => {
      wireLayer.destroy();
      this.wireLayer = null;
      this.wireList = null;
      for (const mote of this.nectarMotes) mote.destroy();
      this.nectarMotes = [];
      this.nectar = null;
    });
    const marks = this.add.graphics().setDepth(1e6 - 4);
    this.marks = marks;
    this.cleanups.push(() => {
      marks.destroy();
      this.marks = null;
    });
    this.syncBuried();
    this.cleanups.push(() => {
      for (const captive of this.captives.values()) captive.view.destroy();
      this.captives.clear();
    });
    const critters = new CritterLayer(this, ATLAS);
    this.critters = critters;
    this.cleanups.push(() => {
      critters.destroy();
      this.critters = null;
    });
    const carts = new CartLayer(this, ATLAS);
    this.carts = carts;
    this.cleanups.push(() => {
      carts.destroy();
      this.carts = null;
      this.seat = null;
      this.train = null;
      this.emit("world:ride", { ride: null });
    });
    const voyage = mirror.voyage;
    if (voyage && voyage.zoneId === mirror.zoneId) {
      const layer = new VoyageLayer(this, ATLAS, voyage);
      this.voyage = layer;
      this.voyageTrack = createTrack(balance.net.interpolationMs);
      this.cleanups.push(() => {
        layer.destroy();
        this.voyage = null;
        this.voyageTrack = null;
      });
    }
    this.callingsSeen = mirror.callings;
    this.researchSeen = mirror.research;
    this.cleanups.push(mirror.onChange((change) => this.onMirrorChange(change)));
    this.cleanups.push(this.link.onSnapshot((snapshot) => this.onSnapshot(snapshot)));
    const snapshot = this.link.snapshot();
    if (snapshot) this.onSnapshot(snapshot);

    // Over everything, like marks on the glass.
    this.ghost = this.add.image(0, 0, ATLAS, "ui.cell_top#0").setOrigin(0, 0).setDepth(1e6);
    this.ghostFront = this.add.image(0, 0, ATLAS, "ui.cell_front#0").setOrigin(0, 0).setDepth(1e6);
    this.cracks = this.add
      .image(0, 0, ATLAS, "ui.crack.1")
      .setOrigin(0, 0)
      .setDepth(1e6 + 1);
    this.cracksFront = this.add
      .image(0, 0, ATLAS, "ui.crack.1")
      .setOrigin(0, 0)
      .setDepth(1e6 + 1);
    this.ghost.setVisible(false);
    this.ghostFront.setVisible(false);
    this.cracks.setVisible(false);
    this.cracksFront.setVisible(false);
    this.heldGhost = this.add
      .image(0, 0, ATLAS, "ui.cell_top#0")
      .setOrigin(0, 0)
      .setDepth(1e6 - 1)
      .setAlpha(HELD_GHOST_ALPHA)
      .setVisible(false);
    this.makeGlow();
    const lightMap = this.textures.exists(LIGHT_MAP) && this.textures.get(LIGHT_MAP);
    this.lightMap =
      lightMap instanceof Phaser.Textures.DynamicTexture
        ? lightMap
        : (this.textures.addDynamicTexture(
            LIGHT_MAP,
            32,
            32,
            false,
          ) as Phaser.Textures.DynamicTexture);
    this.lightBlend = this.cameras.main.filters.internal.addBlend(
      LIGHT_MAP,
      Phaser.BlendModes.MULTIPLY,
    );
    this.lightBlend.active = false;
    // The sky goes back to day when the world is put away.
    this.cleanups.push(() => this.emit("world:light", { ambient: 0xffffff, lights: 0 }));
    this.cleanups.push(() => this.emit("world:sky", null));
    this.cleanups.push(onLightingLevel(() => this.reshade()));
    this.cleanups.push(onViewTurn((turn) => this.onTurn(turn)));
    this.cleanups.push(this.hub.onAction((action) => this.onAction(action)));
    this.cleanups.push(() => this.emit("world:prompt", { prompt: null, note: null }));
    this.cleanups.push(() => this.emit("world:aim", { aim: null }));
    this.cleanups.push(() => {
      this.effects = [];
      this.effectPool = [];
      this.rainDrops = [];
      this.rainSplashes = [];
      this.rainShare = 0;
      this.driftPieces = [];
      this.riseWindow = null;
      this.risingCells.clear();
    });
    this.cleanups.push(
      this.listen("ui:blueprint", ({ code, size }) => {
        this.blueprintHeld = code;
        this.blueprintSize = size;
        if (code) this.hub.setBuild({ on: true, tool: "blueprint" });
      }),
      this.listen("ui:brewUsed", ({ splash }) => this.brewUsed(splash)),
      this.listen("ui:placing", ({ project }) => {
        this.placing = project;
      }),
      this.listen("ui:assigning", ({ assigning }) => {
        this.assigning = assigning;
      }),
      this.listen("ui:photo", ({ on }) => {
        this.photo = on;
        const { midPoint } = this.cameras.main;
        this.photoAt = { px: midPoint.x, py: midPoint.y };
      }),
      this.listen("ui:photoTake", ({ filter, frame }) => this.takePhoto(filter, frame)),
      // A bug report's screenshot (issue 241): the world as drawn, the menus are not in it.
      this.listen("ui:bugShot", () =>
        this.game.renderer.snapshot((shot) =>
          gameBus.emit("world:bugShot", {
            png: shot instanceof HTMLImageElement ? encodeShot(shot) : null,
          }),
        ),
      ),
    );
    const drag = (pointer: Phaser.Input.Pointer) => this.dragPhoto(pointer);
    this.input.on("pointermove", drag);
    this.cleanups.push(() => this.input.off("pointermove", drag));
    if (import.meta.env.DEV) {
      // The anchor of an effect is the ground it stands on: the middle of the top of the cell.
      this.cleanups.push(
        this.listen("dev:effect", ({ sprite, x, y, z, hold }) =>
          this.playEffect(sprite, (x + 0.5) * TILE, topPy(y, z) + TILE / 2, hold),
        ),
      );
    }
    this.cleanups.push(() => {
      this.halos = [];
    });
    this.cleanups.push(
      this.listen("world:pod", ({ outcome, x, y }) => this.podShow(outcome, x, y)),
    );
    // A villager took a shortcut: a puff of dust where they come out, on the ground there.
    this.cleanups.push(this.listen("world:puff", ({ x, y }) => this.puff(x, y)));
    this.cleanups.push(this.listen("world:moment", (moment) => this.moment(moment)));
    // At 6:00 every sprinkler waters its tiles (6.4): the ones in view show it.
    this.cleanups.push(this.listen("world:morning", () => this.sprinklers(() => true)));

    this.layout();
    if (this.startData.arrived) this.cameras.main.fadeIn(ZONE_FADE_IN_MS, 0, 0, 0);
    this.scale.on(Phaser.Scale.Events.RESIZE, this.layout, this);
    this.cleanups.push(() => this.scale.off(Phaser.Scale.Events.RESIZE, this.layout, this));
    if (this.debug) this.countDrawCalls();
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      for (const cleanup of this.cleanups) cleanup();
      this.cleanups = [];
    });
  }

  override update(timeMs: number, deltaMs: number): void {
    this.frameAtMs = timeMs;
    this.drawRain(timeMs, deltaMs);
    this.drawSky();
    this.drawDrift(timeMs);
    // A golem walks between patches, so its spot is worked out ten times a second (v0.9).
    if (this.link.mirror.golems.length > 0 && timeMs - this.golemsDrawnAt >= GOLEM_REDRAW_MS) {
      this.golemsDrawnAt = timeMs;
      const snapshot = this.link.snapshot();
      if (snapshot) this.syncCritters(snapshot, timeMs);
    }
    this.stepSelf();
    this.rollDust();
    this.tellPlace();
    this.drawSelf(timeMs);
    this.aim(timeMs);
    this.drawOthers(timeMs);
    this.footsteps();
    this.drawAmbient(timeMs);
    this.drawWeatherMarks(timeMs);
    this.tellHeads();
    this.drawVillagers(timeMs);
    this.drawCaptives(timeMs);
    this.drawReachMarks(timeMs);
    this.rustleBells(timeMs);
    this.drawDecor(timeMs);
    this.drawAir(timeMs);
    this.creatures?.draw(this.time.now, timeMs);
    this.critters?.draw(this.time.now, timeMs);
    this.carts?.draw(this.trackNow(), this.time.now);
    this.drawVoyage(timeMs);
    this.drawMovers();
    this.drawGlue();
    this.drawWires();
    this.drawNectar(timeMs);
    if (!this.seat && this.rideTold !== "") {
      this.rideTold = "";
      this.emit("world:ride", { ride: null });
    }
    this.markDown(timeMs);
    this.drawLines(timeMs);
    this.drawDrops(timeMs);
    this.animateEntities(timeMs);
    const sprayFrom = this.sprayCheckedMs;
    if (timeMs - sprayFrom >= SPRAY_CHECK_MS) {
      this.sprayCheckedMs = timeMs;
      this.sprinklers((seed) => sprayDue(seed, sprayFrom, timeMs));
    }
    const sparkFrom = this.flowerSparkMs;
    if (timeMs - sparkFrom >= SPRAY_CHECK_MS) {
      this.flowerSparkMs = timeMs;
      this.flowerSparks((seed) => flowerSparkDue(seed, sparkFrom, timeMs));
    }
    const brewFrom = this.brewFxMs;
    if (timeMs - brewFrom >= SPRAY_CHECK_MS) {
      this.brewFxMs = timeMs;
      this.brewParticles(brewFrom, timeMs);
    }
    this.drawStatusMarks(timeMs);
    this.animateEffects(timeMs);
    this.animateRising(timeMs);
    this.drawLight(timeMs);
    if (this.debug && timeMs - this.statsAtMs > 500) {
      this.statsAtMs = timeMs;
      let faces = 0;
      for (const strip of this.strips.values()) faces += strip.faces.length;
      this.emit("world:stats", {
        fps: Math.round(this.game.loop.actualFps),
        drawCalls: this.drawCalls,
        faces,
      });
    }
  }

  // Terrain

  private rebuildChunk(cx: number, cy: number): void {
    this.forgetShadows();
    const rows = chunkRows(cy);
    for (let y = rows.from; y <= rows.to; y++) this.rebuildStrip(cx, y);
    // The row north of the chunk may have gained or lost front faces.
    this.rebuildStrip(cx, rows.from - 1);
    this.syncEntitiesIn(cx, cy);
    const glowing = blockLightsIn(this.link.mirror.grid, lookups.blockTable, cx, cy).map(
      (light) => ({ ...worldToPixel(light.x + 0.5, light.y + 0.5, 2 * (light.z + 1)), ...light }),
    );
    if (glowing.length > 0 || this.blockLights.has(`${cx},${cy}`)) {
      this.blockLights.set(`${cx},${cy}`, glowing);
      this.fixedLights = null;
    }
  }

  /**
   * A frame of the atlas, adding it first when it is a piece of another frame
   * (a quarter of an edge set, D-067). The atlas is packed untrimmed, so a
   * piece is a plain offset into its frame.
   */
  private piece(name: string): string {
    const texture = this.textures.get(ATLAS);
    if (texture.has(name)) return name;
    const sub = subFrame(name);
    if (!sub || !texture.has(sub.frame)) return name;
    const whole = texture.get(sub.frame);
    texture.add(
      name,
      whole.sourceIndex,
      whole.cutX + sub.x,
      whole.cutY + sub.y,
      sub.width,
      sub.height,
    );
    return name;
  }

  private rebuildStrip(cx: number, y: number): void {
    const key = stripKey(cx, y);
    const faces = buildStrip(this.link.mirror.grid, lookups.blockTable, cx, y);
    let strip = this.strips.get(key);
    if (faces.length === 0) {
      strip?.blitter.destroy();
      strip?.over.destroy();
      this.strips.delete(key);
      return;
    }
    if (!strip) {
      strip = {
        blitter: this.add.blitter(0, 0, ATLAS).setDepth(stripDepth(y)),
        over: this.add.blitter(0, 0, ATLAS).setDepth(overDepth(y)),
        faces: [],
        bobs: [],
        moving: [],
        swaying: [],
        risers: [],
        y,
      };
      this.strips.set(key, strip);
    }
    strip.blitter.clear();
    strip.over.clear();
    strip.faces = faces;
    const shaded = lightingLevel() === "full";
    strip.bobs = faces.map((face) => {
      const bob = (face.over ? strip.over : strip.blitter).create(
        face.px,
        face.py,
        this.piece(face.frame),
      );
      bob.setAlpha(faceAlpha(face, shaded));
      bob.setTint(faceTint(face, this.ground, shaded));
      return bob;
    });
    strip.moving = faces.flatMap((face, i) => {
      const bob = strip.bobs[i];
      if (!face.anim || !bob) return [];
      const sub = subFrame(face.frame);
      return [{ bob, sprite: face.anim, frame: face.frame, cut: sub && { ...sub } }];
    });
    strip.swaying = swayAllowed()
      ? faces.flatMap((face, i) => {
          const bob = strip.bobs[i];
          return face.sway && bob ? [{ bob, px: face.px, x: face.x, y: face.y }] : [];
        })
      : [];
    strip.risers = faces.flatMap((face, i) => {
      const bob = strip.bobs[i];
      const startMs = this.risingCells.get(cellKey(face.x, face.y, face.z));
      if (!bob || startMs === undefined) return [];
      return [{ bob, py: face.py, alpha: bob.alpha, startMs }];
    });
    this.raise(strip, this.frameAtMs);
    // Bobs were replaced, so what was thinned is gone. Work it out again.
    this.fadedAt = "";
  }

  private onMirrorChange(change: MirrorChange): void {
    this.eventMoments(change);
    switch (change.kind) {
      // Golems are told apart from the patches: draw them now, a still world sends none.
      case "golems": {
        const snapshot = this.link.snapshot();
        if (snapshot) this.syncCritters(snapshot, this.time.now);
        this.selfCountsChanged();
        return;
      }
      case "stars":
      case "spells":
      case "familiars":
        this.selfCountsChanged();
        return;
      case "chunk":
        this.rebuildChunk(change.cx, change.cy);
        this.buildCellsDrawn = null;
        this.patternGhostsDrawn = null;
        this.prediction?.settle(this.link.mirror.view);
        return;
      case "plotRaised":
        this.startRise(change.px, change.py);
        return;
      case "blocks":
        this.blockMoments(change.cells, change.swaps);
        this.markRising(change.cells);
        this.forgetShadows();
        for (const key of stripsTouchedBy(change.cells)) {
          const [cx = 0, y = 0] = key.split(",").map(Number);
          this.rebuildStrip(cx, y);
        }
        // The host re-seats a body when the ground under it changes. So do we.
        this.prediction?.settle(this.link.mirror.view);
        this.patternGhostsDrawn = null;
        return;
      case "reject":
        // Whatever we were breaking, the host is not having it.
        if (this.breaking) {
          this.refused = cellKey(this.breaking.cell.x, this.breaking.cell.y, this.breaking.cell.z);
          // A Foundry with metal in it asks first: the next press on it says yes (6.2).
          if (change.reason === "confirm_break") this.confirming = this.refused;
        }
        this.breaking = null;
        return;
      case "tileEntities":
        this.markRising(change.cells);
        for (const cell of change.cells) {
          this.syncEntity(cell);
          this.syncMover(cell);
        }
        this.syncBeams();
        this.wireList = null;
        this.nectar = null;
        this.patternGhostsDrawn = null;
        return;
      case "flags":
        // A trapped villager freed goes home.
        this.syncCaptives();
        return;
      case "skyChart":
        // A treasure map read, or its chest dug up (D-186).
        this.syncBuried();
        return;
      case "service":
        if (lookups.service(change.service)?.kind === "dig") {
          this.homeDig = digCell(change.items[0]);
          this.syncBuried();
        }
        return;

      case "enchanted": {
        // The enchant taken at the lectern (v0.7, 10.3).
        const lectern = this.link.mirror.container;
        if (!lectern) return;
        const px = (lectern.x + 0.5) * TILE;
        const py = topPy(lectern.y, lectern.z);
        if (this.setPiece("fx.enchant_take", px, py)) return;
        this.playEffect("fx.shock", px, py)?.setScale(burstScale(1));
        this.particleRing(GLINT, px, py - TILE / 2, Math.round(this.frameAtMs), 50);
        return;
      }
      case "rites":
        this.riteMoments();
        return;
      case "research": {
        const before = this.researchSeen;
        const after = this.link.mirror.research;
        this.researchSeen = after;
        for (const id of newlyScanned(before, after)) this.scanned(id);
        if (newlyKnown(before, after).length > 0) this.researchSolved();
        return;
      }
      case "callings": {
        const before = this.callingsSeen;
        this.callingsSeen = this.link.mirror.callings;
        for (const moment of callingMoments(before, this.callingsSeen, change.rankUp)) {
          this.callingMoment(moment);
        }
        return;
      }
      case "almanac":
        // A capstone done: the Azalea is ready.
        this.syncAzaleas();
        return;
      case "zone":
        this.leaveZone();
        return;
      case "slung":
        this.slung(change.shot);
        return;
      case "dungeon":
        if (this.reachMarks.length === 0) this.syncReachMarks();
        if (this.decor.length === 0) this.syncDecor();
        this.creatures?.showCalm(
          calmSpots(this.link.mirror.dungeon).map((spot) => this.pointInView(spot)),
        );
        this.syncBeams();
        this.buildCellsDrawn = null;
        return;
      case "fight": {
        this.fightEffect(change.message);
        // Going down and getting up again (row 4), wherever that player stands.
        if (change.message.type === "down" || change.message.type === "revived") {
          const at = this.heads.get(change.message.payload.profileId);
          const sprite = eventSprite(change.message.type === "down" ? "down" : "wake");
          if (at && sprite) this.playEffect(sprite, at.px, at.py);
        }
        const puffAt = this.creatures?.fight(
          change.message,
          this.time.now,
          this.link.snapshot()?.tick ?? 0,
        );
        if (puffAt) {
          // Soothed (D-107): a boss's own set piece, any other creature the soft burst (row 2).
          const { px, py, depth } = this.groundPoint(puffAt.x, puffAt.y);
          const calm = sootheSprite(puffAt.def);
          if (!calm || !this.playEffect(calm, px, py, undefined, undefined, depth)) {
            this.puff(puffAt.x, puffAt.y);
          }
          this.glint(px, py - TILE, Math.round(puffAt.x * 16 + puffAt.y * 256));
        }
        return;
      }
      case "dungeonEvent":
        // A vent's gust: a puff where it set the player down.
        if (change.event.kind === "carried") this.puff(change.event.x, change.event.y);
        // Our own buried chest at home dug up: its mark goes (D-186).
        if (
          change.event.kind === "treasure" &&
          change.event.what === "dug" &&
          change.event.profileId === this.self?.latest.profileId
        ) {
          this.homeDig = null;
          this.syncBuried();
        }
        return;
      case "event":
        if (change.event.kind === "levelUp") this.selfEvent("levelup");
        if (change.event.kind === "questDone") this.selfEvent("quest");
        if (change.event.kind === "respawn") this.selfEvent("wake");
        if (change.event.kind === "ritual") this.ritual(change.event.data);
        if (change.event.kind === "wobble") this.wobbled(change.event.data);
        if (change.event.kind === "bloom") this.bloomed();
        if (change.event.kind === "bud") this.budOpened();
        return;
      case "activity": {
        // The sieve we work at shakes while we do, and rests when we stop.
        const was = this.workedAt;
        const { activity } = this.link.mirror;
        this.workedAt =
          activity?.kind === "work" ? { x: activity.x, y: activity.y, z: activity.z } : null;
        if (was) this.syncEntity(was);
        if (this.workedAt) this.syncEntity(this.workedAt);
        return;
      }
      default:
        return;
    }
  }

  // Tile entities

  private syncEntitiesIn(cx: number, cy: number): void {
    for (const key of [...this.entities.keys()]) {
      const [x = 0, y = 0, z = 0] = key.split(",").map(Number);
      if (chunkCoord(x) === cx && chunkCoord(y) === cy) this.syncEntity({ x, y, z });
    }
    for (const entity of this.link.mirror.tileEntities.values()) {
      if (chunkCoord(entity.x) === cx && chunkCoord(entity.y) === cy) {
        this.syncEntity(entity);
        this.syncMover(entity);
      }
    }
  }

  private syncEntity({ x, y, z }: CellRef): void {
    this.fixedLights = null;
    const key = cellKey(x, y, z);
    const entity = this.link.mirror.tileEntities.get(key);
    const def = entity ? lookups.tileEntityDef(entity.def) : undefined;
    // A machine, a Foundry or a pot finishing a job (row 4): its family's puff.
    const working = isWorking(entity?.state as WorkState | undefined);
    const workedBefore = this.machineWork.get(key);
    if (entity && working) this.machineWork.set(key, true);
    else if (entity && (workedBefore !== undefined || def?.components?.some(isWorkPiece)))
      this.machineWork.set(key, false);
    else this.machineWork.delete(key);
    this.pieceMark(key, entity, def);
    if (entity && workedBefore === true && !working) {
      const sprite = machineDoneSprite(entity.def);
      const at = this.nectarPoint(entity);
      if (sprite)
        this.playEffect(
          sprite,
          at.x,
          at.y,
          undefined,
          undefined,
          effectDepth(entity.y + 0.5, 2 * (entity.z + 1)) + 0.001,
        );
    }
    // A cauldron stirred or settled, a ritual begun or done (10.3, 10.4).
    if (entity && (componentOf(def, "cauldron") || componentOf(def, "altar"))) {
      const before = this.pieceStates.get(key);
      this.pieceStates.set(key, entity.state);
      for (const moment of pieceMoments(before, entity.state)) this.pieceMoment(entity, moment);
    } else this.pieceStates.delete(key);
    // A warded door lights up as it opens by itself (D-264).
    if (entity?.state.door && def?.tags.includes("warded")) {
      if (wardOpened(lookups, this.wardsOpen.get(key), entity)) this.wardGlow(entity);
      this.wardsOpen.set(key, entity.state.door.open);
    } else this.wardsOpen.delete(key);
    // Starwatch (D-371): a trace plate traced, a stalled golem wound, each with its set piece.
    const starPiece = entity ? STAR_PIECES[entity.def] : undefined;
    if (entity && starPiece) {
      const look = entity.state.fixture?.look ?? null;
      const was = this.starLooks.get(key);
      this.starLooks.set(key, look);
      if (was !== undefined && was !== starPiece.look && look === starPiece.look) {
        const at = this.nectarPoint(entity);
        if (!this.setPiece(starPiece.fx, at.x, at.y)) this.playEffect("fx.shock", at.x, at.y);
      }
    } else this.starLooks.delete(key);
    this.syncOrders(key, entity?.state.cafe?.guests ?? []);
    let view = this.entities.get(key);
    if (!entity || !def) {
      view?.image.destroy();
      view?.mark?.destroy();
      view?.shadow?.destroy();
      for (const rider of view?.riders ?? []) rider.destroy();
      this.entities.delete(key);
      return;
    }

    const at = this.workedAt;
    const worked = at?.x === x && at.y === y && at.z === z;
    const look = tileEntityLook(def, entity.state, worked);
    if (isAzalea(def)) {
      const stage = azaleaLook(this.link.mirror, lookups);
      look.sprite = (stage && def.looks?.[stage]) ?? def.sprite;
    }
    // A drawer shows what it keeps lying on its top (6.11).
    const kept = entity.state.drawer?.item;
    if (kept) look.mark = lookups.item(kept)?.sprite ?? look.mark;
    // A museum display shows its thing on top (v0.8, 5.10).
    const shown = entity.state.display?.item;
    if (shown) look.mark = lookups.item(shown)?.sprite ?? look.mark;
    // An aspect jar shows its aspect's phial on its lid (v0.7, 11.1, D-258).
    const jarred = entity.state.jar ? aspectSprite(entity.state.jar.aspect) : null;
    if (jarred) look.mark = jarred;
    // A cafe table shows what its guest ordered, floating over it (5.7).
    const order = this.orders.get(key);
    if (order) look.mark = lookups.item(order)?.sprite ?? look.mark;
    // It stands on the floor of its cell, in the middle of its row.
    const px = (x + 0.5) * TILE;
    const py = floorPy(y, z);
    const depth = entityDepth(y + 0.5, 2 * z);
    if (!view) {
      const image = this.add.image(px, py, ATLAS, frameAt(look.sprite, this.time.now));
      // The light comes from the top left: the shadow peeks out to the right.
      const shadow = def.blocksMovement
        ? this.add
            .image(px + 2, py - 2, ATLAS, "ui.shadow.l")
            .setDepth(depth - 0.0005)
            .setAlpha(this.shadowLook.alpha)
        : null;
      view = {
        image: image.setOrigin(0.5, 1).setDepth(depth),
        mark: null,
        markSprite: null,
        shadow,
        sprite: look.sprite,
        riders: [],
      };
      this.entities.set(key, view);
    }
    view.sprite = look.sprite;
    view.image.setFrame(frameAt(look.sprite, this.time.now));
    this.syncRiders(view, entity.state, px, py, depth);

    // A mark can be animated (the nap's "zzz"): its frames are named `sprite#n`, and a
    // bare name that is not a frame would draw the first frame of the atlas instead.
    view.markSprite = look.mark;
    const markFrame = look.mark ? frameAt(look.mark, this.time.now) : null;
    if (markFrame && view.mark && view.mark.frame.name !== markFrame) {
      view.mark.setFrame(markFrame);
    } else if (markFrame && !view.mark) {
      // What a drawer keeps lies on its top face; any other mark floats over the thing.
      const markY = kept || jarred ? view.image.getBounds().top + DRAWER_LABEL_SINK : py - TILE - 2;
      view.mark = this.add
        .image(px, markY, ATLAS, markFrame)
        .setOrigin(0.5, 1)
        .setDepth(depth + 0.0005);
    } else if (!look.mark && view.mark) {
      view.mark.destroy();
      view.mark = null;
    }
  }

  /**
   * Draws what rides a belt at half size, the front stack at the edge it leaves
   * by and each one behind it a quarter of a tile back (6.2).
   */
  private syncRiders(
    view: EntityView,
    state: PublicTileEntity["state"],
    px: number,
    py: number,
    depth: number,
  ): void {
    const items = state.belt?.items ?? [];
    while (view.riders.length > items.length) view.riders.pop()?.destroy();
    const [wx, wy] = beltStep(state.facing);
    items.forEach((stack, i) => {
      const sprite = lookups.item(stack.item)?.sprite;
      if (!sprite) return;
      const along = (0.375 - i * 0.25) * TILE;
      const x = px + wx * along;
      const y = py - TILE / 4 + wy * along;
      const frame = frameAt(sprite, this.time.now);
      const rider =
        view.riders[i] ?? this.add.image(x, y, ATLAS, frame).setOrigin(0.5, 1).setScale(0.5);
      view.riders[i] = rider
        .setPosition(x, y)
        .setFrame(frame)
        .setDepth(depth + 0.0002);
    });
  }

  /**
   * A bell's guests changed: notes each table's order and draws again the
   * tables that gained or lost one.
   */
  private syncOrders(
    bell: string,
    guests: readonly { x: number; y: number; z: number; dish: string }[],
  ): void {
    const before = this.bellTables.get(bell) ?? [];
    if (before.length === 0 && guests.length === 0) return;
    const now = guests.map((guest) => cellKey(guest.x, guest.y, guest.z));
    const changed = new Set<string>();
    for (const table of before) {
      if (!now.includes(table)) {
        this.orders.delete(table);
        changed.add(table);
      }
    }
    guests.forEach((guest, i) => {
      const table = now[i];
      if (table === undefined || this.orders.get(table) === guest.dish) return;
      this.orders.set(table, guest.dish);
      changed.add(table);
    });
    if (now.length > 0) this.bellTables.set(bell, now);
    else this.bellTables.delete(bell);
    for (const table of changed) {
      const [tx = 0, ty = 0, tz = 0] = table.split(",").map(Number);
      this.syncEntity({ x: tx, y: ty, z: tz });
    }
  }

  // The Azalea and the Blooming (6.12)

  private syncAzaleas(): void {
    for (const entity of this.link.mirror.tileEntities.values()) {
      const def = lookups.tileEntityDef(entity.def);
      if (def && isAzalea(def)) this.syncEntity(entity);
    }
  }

  /** The ritual began: the burst opens over the Azalea and holds until the petal does. */
  private ritual({ x, y, z, seconds }: { x: number; y: number; z: number; seconds: number }) {
    this.playEffect(
      "fx.bloom_burst",
      (x + 0.5) * TILE,
      topPy(y, z) + TILE / 2,
      undefined,
      seconds * 1000,
    );
  }

  /** A creature or a drop on a cell, which a lens reads before the cell itself (D-255). */
  private standingOn(x: number, y: number): string | undefined {
    const snapshot = this.link.snapshot();
    if (!snapshot) return undefined;
    const on = (one: { x: number; y: number }) =>
      Math.floor(one.x) === x && Math.floor(one.y) === y;
    return snapshot.creatures.find(on)?.def ?? snapshot.drops.find(on)?.item;
  }

  /**
   * A thing we scanned (10.4): its aspects rise from it as their icons, one
   * by one. With less motion asked for, the toast says it alone.
   */
  private scanned(id: string): void {
    const at = this.scanAt;
    this.scanAt = null;
    if (!at) return;
    const px = (at.x + 0.5) * TILE;
    const py = topPy(at.y, at.z);
    lookups.aspectsOf(id).forEach((one, i) => {
      this.time.delayedCall(i * SCAN_RISE_MS, () =>
        this.riseFrom(aspectSprite(one.aspect), px, py, 1, 1400),
      );
    });
  }

  /**
   * An entry of the Field Journal learned (10.3): `fx.research_solved` over
   * the desk.
   */
  private researchSolved(): void {
    const desk = this.deskAt;
    const body = this.prediction?.body;
    const { px, py } = desk
      ? { px: (desk.x + 0.5) * TILE, py: topPy(desk.y, desk.z) }
      : body
        ? worldToPixel(body.x, body.y, body.h)
        : { px: 0, py: 0 };
    if (!desk && !body) return;
    if (this.setPiece("fx.research_solved", px, py)) return;
    this.playEffect("fx.shock", px, py)?.setScale(burstScale(1));
    this.particleRing(GLINT, px, py - TILE / 2, Math.round(this.frameAtMs), 50);
  }

  /**
   * Canopy's bud opened (v0.7, 6.10): the Azalea shows it, `fx.bud_open`
   * plays there, and the sky lights up a little, as for a petal.
   */
  private budOpened(): void {
    this.syncAzaleas();
    // The second bud has a set piece of its own (v0.9, 10.4).
    const piece = this.link.mirror.buds >= 2 ? "fx.bud_open_2" : "fx.bud_open";
    for (const entity of this.link.mirror.tileEntities.values()) {
      const def = lookups.tileEntityDef(entity.def);
      if (!def || !isAzalea(def)) continue;
      const px = (entity.x + 0.5) * TILE;
      const py = topPy(entity.y, entity.z);
      if (this.setPiece(piece, px, py) || this.setPiece("fx.bud_open", px, py)) continue;
      this.playEffect("fx.shock", px, py)?.setScale(burstScale(2));
      const seed = Math.round(this.frameAtMs);
      this.particleRing(GLINT, px, py - TILE / 2, seed, 60);
      this.particleRing("fx.mote.petal", px, py - TILE / 2, seed + 1, 35);
    }
    if (swayAllowed()) this.cameras.main.flash(500, 247, 195, 214);
  }

  /** A petal opened: the Azalea shows it, and the sky lights up for a moment. */
  private bloomed(): void {
    this.syncAzaleas();
    for (const effect of this.effects) {
      if (effect.sprite === "fx.bloom_burst") effect.untilMs = this.frameAtMs;
    }
    // Not for anyone who asked for less motion, like the swaying leaves.
    if (swayAllowed()) this.cameras.main.flash(900, 247, 195, 214);
  }

  private animateEntities(timeMs: number): void {
    for (const view of this.entities.values()) {
      const frame = frameAt(view.sprite, timeMs);
      if (view.image.frame.name !== frame) view.image.setFrame(frame);
      if (!view.mark || !view.markSprite) continue;
      const mark = frameAt(view.markSprite, timeMs);
      if (view.mark.frame.name !== mark) view.mark.setFrame(mark);
    }
    for (const strip of this.strips.values()) {
      for (const part of strip.moving) {
        const whole = frameAt(part.sprite, timeMs);
        const { cut } = part;
        const frame = cut ? pieceFrame(whole, cut.x, cut.y, cut.width, cut.height) : whole;
        if (part.frame === frame) continue;
        part.frame = frame;
        part.bob.setFrame(this.piece(frame));
      }
      for (const leaf of strip.swaying) {
        const px = leaf.px + swayAt(timeMs, leaf.x, leaf.y);
        if (leaf.bob.x !== px) leaf.bob.x = px;
      }
    }
  }

  // Characters and drops

  /** Barn animals, pets, bugs, familiars and this zone's golems, drawn by the critter layer. */
  private syncCritters(snapshot: RoomSnapshot, now: number): void {
    this.critters?.sync(
      [
        ...crittersOf(snapshot.animals ?? [], snapshot.players, snapshot.bugs ?? []),
        // The world's golems in this zone, walking at their own pace (v0.9, 5.5).
        ...this.golemWalks.critters(
          this.link.mirror.golems,
          this.link.mirror.zoneId ?? "",
          this.link.mirror.golemsAt,
          performance.now(),
        ),
      ],
      now,
    );
  }

  private onSnapshot(snapshot: RoomSnapshot): void {
    const now = this.time.now;
    this.heard = { tick: snapshot.tick, atMs: now };
    this.onCarts(snapshot, now);
    const seen = new Set<string>();
    for (const player of snapshot.players) {
      seen.add(player.sessionId);
      if (player.sessionId === this.link.sessionId) {
        this.onSelf(player);
        continue;
      }
      let other = this.others.get(player.sessionId);
      if (!other) {
        other = {
          view: new CharacterView(this, ATLAS),
          track: createTrack(balance.net.interpolationMs),
          latest: player,
        };
        this.others.set(player.sessionId, other);
      }
      other.latest = player;
      other.track.push(now, player.x, player.y, player.h);
    }
    for (const [sessionId, other] of this.others) {
      if (seen.has(sessionId)) continue;
      other.view.destroy();
      this.others.delete(sessionId);
      const glider = this.gliders.get(other.latest.profileId);
      glider?.destroy();
      this.gliders.delete(other.latest.profileId);
    }

    this.syncVillagers(snapshot.villagers, now);
    this.creatures?.sync(snapshot.creatures, now);
    this.syncCritters(snapshot, now);
    const boss = this.bossView();
    this.emit("world:boss", { boss });
    this.creatures?.shield(boss?.shield && boss.shield.cut < boss.shield.down ? boss.id : null);

    const drops = new Set(snapshot.drops.map((drop) => drop.id));
    for (const [id, view] of this.drops) {
      if (drops.has(id)) continue;
      // Gone from beside someone: it was picked up, and that glints.
      const { at } = view;
      if (snapshot.players.some((p) => Math.hypot(p.x - at.x, p.y - at.y) <= PICKUP_REACH)) {
        const { px, py } = worldToPixel(at.x, at.y, at.h);
        this.glint(px, py - TILE / 2, Math.round(at.x * 16 + at.y * 256));
      } else {
        // Gone with nobody near: a hungry chest took it in (D-264).
        const chest = hungryChestNear(this.link.mirror.tileEntities, lookups, at);
        if (chest) this.hungryAte(at, chest);
      }
      view.image.destroy();
      view.shadow.destroy();
      this.drops.delete(id);
    }
    for (const drop of snapshot.drops) {
      if (this.drops.has(drop.id) || !this.textures.get(ATLAS).has(drop.item)) continue;
      this.drops.set(drop.id, {
        image: this.add.image(0, 0, ATLAS, drop.item).setOrigin(0.5, 1),
        shadow: this.add.image(0, 0, ATLAS, "ui.shadow.s"),
        at: { x: drop.x, y: drop.y, h: drop.h },
      });
    }
  }

  private onSelf(player: SyncedPlayer): void {
    const host = {
      x: player.x,
      y: player.y,
      h: player.h,
      lastSeq: player.lastSeq,
      falling: PLAYER_ACTIONS[player.action] === "falling",
    };
    if (!this.self || !this.prediction) {
      this.self = { view: new CharacterView(this, ATLAS), latest: player };
      this.worldPrediction = createPrediction(valueToWorld(host, this.turn), config);
      this.prediction = predictionToView(
        this.worldPrediction,
        () => this.rawLink.mirror.view,
        this.turn,
      );
      this.facing = FACINGS[player.facing] ?? "down";
      return;
    }
    this.self.latest = player;
    // In a cart the cart carries us: the host moves our body and we follow the cart.
    if (this.seat) return;
    // Aboard a sky-boat the boat carries us, the same way.
    if (this.voyageTrack) {
      this.voyageTrack.push(this.time.now, player.x, player.y, player.h);
      return;
    }
    this.prediction.reconcile(host, this.link.mirror.view);
  }

  /** The zone's carts (5.4): drawn between patches, and the one we sit in, if any. */
  private onCarts(snapshot: RoomSnapshot, now: number): void {
    const carts = snapshot.carts ?? [];
    this.carts?.sync(carts, now);
    const me = snapshot.players.find((one) => one.sessionId === this.link.sessionId)?.profileId;
    const seat = me ? (carts.find((cart) => cart.riders.includes(me)) ?? null) : null;
    if (this.seat && !seat && this.prediction && this.self) {
      // Off again: the host stood us beside the cart, so start from its word.
      const { x, y, h } = this.self.latest;
      this.prediction.reconcile(
        { x, y, h, lastSeq: this.self.latest.lastSeq, falling: false },
        this.link.mirror.view,
      );
    }
    this.seat = seat;
    // An engine's first rider drives it, and runs the train ahead (D-160).
    const driving =
      seat !== null && seat.riders[0] === me && cartLook(seat.item)?.cart === "engine";
    if (!driving) {
      this.train = null;
      this.throttle = 0;
      return;
    }
    if (!this.train || this.train.train[0]?.id !== seat.id)
      this.train = new TrainPrediction(seat.id);
    this.train.reconcile(this.trackNow(), carts);
  }

  /** Our `cartAccel` as the host counts it for a driver: the carts perk (v0.7, 5.1). */
  private cartAccel(): number {
    const { callings } = this.link.mirror;
    const effects = perkEffects(lookups, {
      active: callings.active,
      ranks: Object.fromEntries(callings.ranks.map((one) => [one.calling, one])),
    });
    return statMul(effects, "cartAccel");
  }

  private trackNow() {
    const { mirror } = this.link;
    return mirrorTrack(mirror.tileEntities, mirror.bounds);
  }

  /**
   * One input step in a cart: the driver's lever (up is forward) goes to the
   * host when it changes and moves our train ahead; whoever rides is drawn
   * where their cart is.
   */
  /**
   * Aboard a sky-boat (5.5): the helmsman's stick steers it left and right,
   * which the host keeps until it is told otherwise, so only a change is sent.
   * Whoever does not hold the helm sends it too, and the host leaves it be.
   */
  private stepAboard(held: HeldInput, track: Track): void {
    if (!this.prediction) return;
    const dx = held.dx < 0 ? -1 : held.dx > 0 ? 1 : 0;
    if (dx !== this.steerTold) {
      this.steerTold = dx;
      this.link.send({
        type: "input",
        payload: { seq: this.link.nextSeq(), dx, dy: 0, leap: false, dtMs: INPUT_STEP_MS },
      });
    }
    const at = track.at(this.time.now);
    if (at.x !== 0 || at.y !== 0) this.prediction.place(at.x, at.y, at.h);
  }

  /** The boat under its helmsman, and the drift pockets left to catch. */
  private drawVoyage(timeMs: number): void {
    const layer = this.voyage;
    const voyage = this.link.mirror.voyage;
    if (!layer || !voyage) return;
    // The helmsman sits at the back of the boat, behind every other rider (the host's seats).
    let helm: { x: number; y: number } | null = this.prediction?.body ?? null;
    for (const other of this.others.values()) {
      const at = other.track.at(this.time.now);
      if (!helm || at.y < helm.y) helm = at;
    }
    layer.draw(helm, voyage.caught, timeMs);
  }

  private stepSeated(held: HeldInput, seat: SyncedCart): void {
    if (!this.prediction) return;
    const view = this.trackNow();
    const carts = this.link.snapshot()?.carts ?? [];
    if (this.train) {
      const throttle = held.dy < 0 ? 1 : held.dy > 0 ? -1 : 0;
      if (throttle !== this.throttle) {
        this.throttle = throttle;
        this.link.send({
          type: "cart",
          payload: { seq: this.link.nextSeq(), op: "drive", throttle },
        });
      }
      this.train.step(view, throttle, carts, this.cartAccel());
      this.carts?.predict(view, this.train.train);
    } else this.carts?.predict(view, []);
    const spot = this.carts?.spotOf(seat.id, this.time.now);
    if (spot) this.prediction.place(spot.x, spot.y, spot.h);
    // The cart HUD (11.1): speed, an engine's wind and the next junction's switch.
    const cart = this.train?.train[0] ?? cartOf(seat);
    const engine = cartLook(seat.item)?.cart === "engine";
    const ride = {
      cart: seat.id,
      item: seat.item,
      driver: this.train !== null,
      speed: Math.round(cart.speed * 10) / 10,
      wind: engine ? Math.round((100 * cart.wind) / balance.carts.spring) : null,
      next: nextSwitch(view, cart),
    };
    const told = JSON.stringify(ride);
    if (told !== this.rideTold) {
      this.rideTold = told;
      this.emit("world:ride", { ride });
    }
  }

  /**
   * Through a link into another zone (7.2): everything drawn belongs to the
   * zone we left, so the world fades out and the scene starts again on the new
   * one, whose chunks are on their way.
   */
  private leaveZone(): void {
    if (this.leaving) return;
    this.leaving = true;
    const camera = this.cameras.main;
    camera.fadeOut(ZONE_FADE_OUT_MS, 0, 0, 0);
    camera.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, () => {
      this.scene.restart({ ...this.startData, arrived: true });
    });
  }

  /** The HUD shows the name of each new place we come into: home, or a floor of a dungeon. */
  private tellPlace(): void {
    if (!this.prediction) return;
    const { mirror } = this.link;
    // Floors lie side by side along the world's x (D-109), whichever way the view is turned.
    const worldX = this.rawPrediction()?.x ?? this.prediction.body.x;
    const floor = mirror.dungeon ? floorIndexAt(worldX) : null;
    if (floor !== this.floorTold) {
      this.floorTold = floor;
      this.emit("world:floor", { index: floor });
    }
    const place = placeAt(mirror.zoneId, mirror.dungeon?.dungeon ?? null, worldX);
    if (place === this.placeTold) return;
    // The first place of a session is where the world opened: nothing to announce.
    const first = this.placeTold === null && !this.startData.arrived;
    this.placeTold = place;
    if (place && !first) this.emit("world:place", { key: place });
  }

  /** Draws the light of every sun window in the dungeon we are in, as the statues aim it. */
  private syncBeams(): void {
    const graphics = this.beams;
    if (!graphics) return;
    graphics.clear();
    // The light is traced in the world, where the dungeon's map lays its windows, then turned.
    const { mirror } = this.rawLink;
    const lines = beamLines(
      mirror.dungeon,
      (x, y, z) => mirror.tileEntities.get(cellKey(x, y, z)),
      (x, y, z) => lookups.blockTable.defOf(blockAt(mirror.grid, x, y, z))?.solid === true,
    );
    for (const line of lines) {
      if (line.length < 2) continue;
      const points = line.map((cell) => {
        const [x, y] = this.cellInView([cell[0], cell[1]]);
        const at = this.groundPoint(x + 0.5, y + 0.5);
        return { x: at.px, y: at.py - TILE * 0.75 };
      });
      for (const [width, color, alpha] of [
        [4, numColor("glow_1"), 0.35],
        [2, numColor("glow_3"), 0.85],
      ] as const) {
        graphics.lineStyle(width, color, alpha).beginPath();
        points.forEach((point, i) =>
          i === 0 ? graphics.moveTo(point.x, point.y) : graphics.lineTo(point.x, point.y),
        );
        graphics.strokePath();
      }
    }
  }

  /** The tier of the spool in hand, or null. */
  private spoolTier(): number | null {
    const held = this.link.mirror.inventory[this.link.mirror.selected];
    const use = held ? lookups.item(held.item)?.use : undefined;
    return use?.kind === "spool" ? use.tier : null;
  }

  /** With the overlay on, a network piece under the aim tells its share (11.1). */
  private overlayNote(cell: { x: number; y: number; z: number } | null) {
    if (!this.overlay || !cell) return null;
    const { tileEntities } = this.link.mirror;
    const entity =
      tileEntities.get(cellKey(cell.x, cell.y, cell.z)) ??
      tileEntities.get(cellKey(cell.x, cell.y, cell.z + 1));
    if (!entity) return null;
    const flow = flowMark(lookups.tileEntityDef(entity.def), entity.state);
    if (flow) return flow.note;
    if (!networkOf(lookups.tileEntityDef(entity.def))) return null;
    const share = pieceShare(entity.state) ?? 0;
    return { key: "ui.overlay.piece" as const, vars: { share: Math.round(share * 100) } };
  }

  /** Where a connector's wire meets it on screen: the top of its cell. */
  private wirePoint(cell: { x: number; y: number; z: number }): { x: number; y: number } {
    return { x: (cell.x + 0.5) * TILE, y: floorPy(cell.y, cell.z) - LAYER };
  }

  /**
   * The wires between connectors, sagging a little; with a spool in hand
   * after a first connector, its reach as a ring and the wire as it would
   * be strung; and with the overlay on, a mark on every network piece by
   * its share (5.2, 11.1).
   */
  private drawWires(): void {
    const graphics = this.wireLayer;
    if (!graphics) return;
    graphics.clear();
    const { mirror } = this.link;
    this.wireList ??= wiresOf(mirror.tileEntities.values(), (id) => lookups.tileEntityDef(id));
    for (const wire of this.wireList) {
      const a = this.wirePoint(wire.a);
      const b = this.wirePoint(wire.b);
      const tiles = Math.hypot(wire.a.x - wire.b.x, wire.a.y - wire.b.y, wire.a.z - wire.b.z);
      this.strokeWire(graphics, sagPoints(a, b, tiles), numColor(wireTone(wire.tier)), 1);
    }
    // A wire let go of when the spool leaves the hand.
    if (this.spoolTier() === null) this.wireFrom = null;
    const from = this.wireFrom;
    if (from) {
      const entity = mirror.tileEntities.get(cellKey(from.x, from.y, from.z));
      const node = sparkNodeOf(entity ? lookups.tileEntityDef(entity.def) : undefined);
      const at = this.wirePoint(from);
      if (node?.span) {
        graphics.lineStyle(1, numColor("glow_2"), 0.7);
        graphics.strokeCircle(at.x, at.y, node.span * TILE);
      }
      const aim = this.target?.use;
      if (aim?.action.kind === "wire" && aim.action.from) {
        const to = this.wirePoint(aim.action.cell);
        const tiles = Math.hypot(from.x - aim.action.cell.x, from.y - aim.action.cell.y);
        const tone = aim.reject ? "petal_2" : wireTone(node?.tier ?? 1);
        this.strokeWire(graphics, sagPoints(at, to, tiles), numColor(tone), 0.6);
      }
    }
    this.drawBeams(graphics);
    // Districts (v0.8, 5.8): in build mode or with the overlay on, each banner's radius,
    // brighter by its level, and faint while it has not formed.
    if (this.overlay || this.hub.build().on) {
      const radius = balance.districts.radius * TILE;
      for (const district of mirror.districts) {
        const px = (district.x + 0.5) * TILE;
        const py = floorPy(district.y, district.z) - LAYER;
        const tone = district.level === 0 ? "ink_3" : district.level === 1 ? "glow_1" : "glow_3";
        graphics.lineStyle(1, numColor(tone), district.level === 0 ? 0.4 : 0.8);
        graphics.strokeCircle(px, py, radius);
        if (district.level > 1) graphics.strokeCircle(px, py, radius - 2);
      }
    }
    if (!this.overlay) return;
    for (const entity of mirror.tileEntities.values()) {
      const def = lookups.tileEntityDef(entity.def);
      const flow = flowMark(def, entity.state);
      if (!flow && !networkOf(def)) continue;
      const tone = numColor(flow?.tone ?? overlayTone(pieceShare(entity.state)));
      const px = (entity.x + 0.5) * TILE;
      const py = floorPy(entity.y, entity.z) - LAYER;
      graphics.fillStyle(numColor("ink_1"), 0.8).fillRect(px - 3, py - 3, 6, 6);
      graphics.fillStyle(tone, 1).fillRect(px - 2, py - 2, 4, 4);
    }
  }

  /**
   * Starlight's beams (v0.9, 5.3, 11.1): each collector and lens to what it
   * is aimed at, a sky line that brightens by night; with the linking wand
   * after a piece, its span as a ring and the beam as it would be.
   */
  private drawBeams(graphics: Phaser.GameObjects.Graphics): void {
    const { mirror } = this.link;
    const sky = this.link.snapshot()?.sky ?? FIRST_SKY;
    const hour = (balance.time.dayStartHour + sky.minute / 60) % 24;
    const night = hour >= 18 || hour < 4;
    for (const entity of mirror.tileEntities.values()) {
      const to = entity.state.bound;
      if (!to || beamRole(lookups, entity.def) !== "sends") continue;
      const a = this.nectarPoint(entity);
      const b = this.nectarPoint(to);
      graphics.lineStyle(night ? 2 : 1, numColor(night ? "sky_4" : "sky_2"), night ? 0.7 : 0.35);
      graphics.lineBetween(a.x, a.y, b.x, b.y);
    }
    const from = this.bindFrom;
    const held = mirror.inventory[mirror.selected];
    if (!from || held?.item !== "item.linking_wand") return;
    const at = this.nectarPoint(from);
    graphics.lineStyle(1, numColor("sky_3"), 0.7);
    graphics.strokeCircle(at.x, at.y, BEAM_SPAN * TILE);
    const aim = this.target?.use;
    if (aim?.action.kind === "bind" && aim.action.from) {
      const to = this.nectarPoint(aim.action.cell);
      graphics.lineStyle(1, numColor(aim.reject ? "petal_2" : "sky_4"), 0.8);
      graphics.lineBetween(at.x, at.y, to.x, to.y);
    }
  }

  /** Whether the Tending Wand is in hand (v0.7, 6.2). */
  private holdsWand(): boolean {
    const held = this.link.mirror.inventory[this.link.mirror.selected];
    if (!held) return false;
    // The linking wand picks a collector or a lens the same way (v0.9, 5.3).
    return held.item === "item.linking_wand" || lookups.item(held.item)?.use?.kind === "wand";
  }

  /** The zone's Nectar pieces and bindings, worked out once per change of its tile entities. */
  private nectarNow(): { pieces: NectarPiece[]; links: NectarLink[] } {
    if (!this.nectar) {
      const pieces = nectarPieces(this.link.mirror.tileEntities.values(), (id) =>
        lookups.tileEntityDef(id),
      );
      this.nectar = { pieces, links: nectarLinks(pieces) };
    }
    return this.nectar;
  }

  /** Where a binding meets a Nectar piece on screen: over the middle of its cell. */
  private nectarPoint(cell: { x: number; y: number; z: number }): { x: number; y: number } {
    return { x: (cell.x + 0.5) * TILE, y: floorPy(cell.y, cell.z) - LAYER / 2 };
  }

  /**
   * Florabinding on screen (10.4, 11.1, D-234, D-251): every binding as a
   * faint petal line with motes flowing along it, more and faster with the
   * flow, a few slow grey ones where nothing flows; with the wand after a
   * spreader, its span as a ring and the binding as it would be, pink when
   * refused; and a pool that brims over gives a burst of petal glints.
   */
  private drawNectar(timeMs: number): void {
    const graphics = this.wireLayer;
    if (!graphics) return;
    const { pieces, links } = this.nectarNow();
    if (!this.holdsWand()) this.bindFrom = null;
    if (pieces.length === 0 && !this.bindFrom) {
      for (const mote of this.nectarMotes) mote.setVisible(false);
      return;
    }
    const view = this.viewRect();
    const inView = (point: { x: number; y: number }) =>
      point.x > view.left - TILE * 2 &&
      point.x < view.left + view.width + TILE * 2 &&
      point.y > view.top - TILE * 2 &&
      point.y < view.top + view.height + TILE * 2;
    const low = lightingLevel() === "low";
    const moving = swayAllowed();
    const atlas = this.textures.get(ATLAS);
    const canMote = atlas.has(`${NECTAR_MOTE}#0`);
    const cap = low ? MOTES.cap / 2 : MOTES.cap;
    let used = 0;
    for (const link of links) {
      const a = this.nectarPoint(link.from);
      const b = this.nectarPoint(link.to);
      if (!inView(a) && !inView(b)) continue;
      graphics.lineStyle(1, numColor(link.flow > 0 ? "petal_3" : "stone_3"), 0.35);
      graphics.lineBetween(a.x, a.y, b.x, b.y);
      if (!canMote) continue;
      const { count, speed, grey } = motesOf(link.flow);
      for (let i = 0; i < count && used < cap; i++) {
        // With less motion asked for the motes stand still along the line.
        const along = moving ? moteAlong(link, i, count, speed, timeMs) : (i + 0.5) / count;
        const mote = this.nectarMote(used);
        mote
          .setFrame(`${grey ? GREY_MOTE : NECTAR_MOTE}#${grey ? 2 : 1}`)
          .setPosition(Math.round(a.x + (b.x - a.x) * along), Math.round(a.y + (b.y - a.y) * along))
          .setVisible(true);
        used++;
      }
    }
    for (let i = used; i < this.nectarMotes.length; i++) this.nectarMotes[i]?.setVisible(false);

    // The wand's spreader: its span, and the binding as it would be.
    const from = this.bindFrom;
    if (from) {
      const spreader = pieces.find(
        (one) => one.cell.x === from.x && one.cell.y === from.y && one.cell.z === from.z,
      );
      const at = this.nectarPoint(from);
      if (spreader?.node.span) {
        graphics.lineStyle(1, numColor("petal_4"), 0.7);
        graphics.strokeCircle(at.x, at.y, spreader.node.span * TILE);
      }
      const aim = this.target?.use;
      if (aim?.action.kind === "bind" && aim.action.from) {
        const to = this.nectarPoint(aim.action.cell);
        graphics.lineStyle(1, numColor(aim.reject ? "petal_2" : "petal_4"), 0.8);
        graphics.lineBetween(at.x, at.y, to.x, to.y);
      }
    }

    // A pool brimming over (the stand-in for `fx.nectar_bloom`, 10.3).
    const tick = this.link.snapshot()?.tick ?? 0;
    for (const piece of pieces) {
      if (piece.node.role !== "storage") continue;
      const key = cellKey(piece.cell.x, piece.cell.y, piece.cell.z);
      const capacity = capacityOf(piece);
      const full =
        capacity > 0 &&
        storedAt(piece.state.store, capacity, tick, SIM_TICK_RATE) >= capacity - 0.5;
      const was = this.poolsFull.get(key);
      this.poolsFull.set(key, full);
      if (full && was === false) this.poolBrims(piece);
    }
  }

  /** Mote `i` of the binding motes, made the first time it is needed. */
  private nectarMote(i: number): Phaser.GameObjects.Image {
    let mote = this.nectarMotes[i];
    if (!mote) {
      mote = this.add.image(0, 0, ATLAS, `${NECTAR_MOTE}#1`).setDepth(1e6 - 1.5);
      this.nectarMotes[i] = mote;
    }
    return mote;
  }

  /** A pool that brims over: `fx.nectar_bloom` (v0.7, 10.3). */
  private poolBrims(piece: NectarPiece): void {
    const at = this.nectarPoint(piece.cell);
    this.emit("world:toast", { key: "ui.nectar.full", vars: {} });
    if (this.setPiece("fx.nectar_bloom", at.x, at.y)) return;
    this.playEffect("fx.shock", at.x, at.y);
    if (!swayAllowed() || !this.textures.get(ATLAS).has(`${NECTAR_MOTE}#0`)) return;
    for (const { vx, vy } of callingRing(piece.cell.x * 31 + piece.cell.y, 40)) {
      const image = this.add.image(at.x, at.y, ATLAS, `${NECTAR_MOTE}#0`).setDepth(1e6 - 2);
      this.effects.push({
        image,
        sprite: NECTAR_MOTE,
        startMs: this.frameAtMs,
        fly: { px: at.x, py: at.y, vx, vy },
      });
    }
  }

  /** A ring of engine particles flying out from a point, with less motion asked for none (10.4). */
  private particleRing(sprite: string, px: number, py: number, seed: number, speed: number): void {
    if (!swayAllowed() || !this.textures.get(ATLAS).has(`${sprite}#0`)) return;
    for (const { vx, vy } of callingRing(seed, speed)) {
      const image = this.add.image(px, py, ATLAS, `${sprite}#0`).setDepth(1e6 - 2);
      this.effects.push({ image, sprite, startMs: this.frameAtMs, fly: { px, py, vx, vy } });
    }
  }

  /** One particle that rises from a point and fades (a bubble, a wisp of steam). */
  private riseFrom(sprite: string, px: number, py: number, drift: number, lifeMs = 900): void {
    if (!swayAllowed() || !this.textures.get(ATLAS).has(`${sprite}#0`)) return;
    const startMs = this.frameAtMs;
    const image = this.add.image(px, py, ATLAS, `${sprite}#0`).setDepth(1e6 - 2);
    this.effects.push({
      image,
      sprite,
      startMs,
      untilMs: startMs + lifeMs,
      move: (age) => {
        if (age >= lifeMs) return null;
        const t = age / lifeMs;
        return { px: px + Math.sin(t * Math.PI * 2) * drift, py: py - t * TILE };
      },
    });
  }

  /**
   * A cauldron's or an altar's moment (10.3, 10.4, D-254): a swirl on each
   * stir, a burst of glints when a brew settles into a recipe and a grey puff
   * when it comes out cloudy, a ring of light rising when a ritual begins and
   * a set piece when it ends: `fx.brew_done`, `fx.ritual_rise` and, for an
   * infusion, `fx.infusion_done` (v0.7, 10.3).
   */
  private pieceMoment(entity: PublicTileEntity, moment: PieceMoment): void {
    const at = this.nectarPoint(entity);
    const seed = entity.x * 31 + entity.y * 977 + Math.round(this.frameAtMs);
    const view = this.viewRect();
    const seen =
      at.x > view.left - TILE &&
      at.x < view.left + view.width + TILE &&
      at.y > view.top - TILE &&
      at.y < view.top + view.height + TILE;
    switch (moment.kind) {
      case "stir":
        this.particleRing(BUBBLE, at.x, at.y, seed, 16 + moment.stirs * 4);
        return;
      case "brewed":
        if (this.setPiece("fx.brew_done", at.x, at.y)) return;
        this.playEffect("fx.shock", at.x, at.y)?.setScale(burstScale(1.5));
        this.particleRing(GLINT, at.x, at.y, seed, 48);
        this.particleRing(BUBBLE, at.x, at.y, seed + 7, 28);
        return;
      case "cloudy":
        this.playEffect("fx.puff", at.x, at.y);
        this.particleRing(GREY_MOTE, at.x, at.y, seed, 20);
        return;
      case "ritualBegun":
        if (!this.setPiece("fx.ritual_rise", at.x, at.y)) {
          this.playEffect("fx.shock", at.x, at.y)?.setScale(burstScale(3));
          this.particleRing(NECTAR_MOTE, at.x, at.y, seed, 40);
          this.particleRing(NECTAR_MOTE, at.x, at.y, seed + 11, 72);
        }
        if (seen)
          this.emit("world:toast", {
            key: "ui.toast.ritualBegun",
            vars: { name: ritualName(moment.recipe) },
          });
        return;
      case "ritualDone": {
        const infusion = lookups.recipe(moment.recipe)?.ritual?.phials !== undefined;
        if (!this.setPiece(infusion ? "fx.infusion_done" : "fx.ritual_rise", at.x, at.y)) {
          this.playEffect("fx.shock", at.x, at.y)?.setScale(burstScale(2));
          this.particleRing(GLINT, at.x, at.y, seed, 56);
        }
        if (seen)
          this.emit("world:toast", {
            key: "ui.toast.ritualDone",
            vars: { name: ritualName(moment.recipe) },
          });
        return;
      }
    }
  }

  /**
   * While a brew is stirred, bubbles rise from its cauldron, faster with each
   * stir, with a wisp of steam now and then; while a ritual runs, a mote
   * leaves each pedestal of its circle for the altar (10.4). Nothing with
   * less motion asked for.
   */
  private brewParticles(fromMs: number, toMs: number): void {
    if (!swayAllowed()) return;
    const view = this.viewRect();
    const { tileEntities } = this.link.mirror;
    const reach = balance.ritual.pedestalTiles;
    for (const entity of tileEntities.values()) {
      const stirs = entity.state.brew?.stirs ?? 0;
      const ritual = entity.state.ritual;
      if (stirs <= 0 && (!ritual || ritual.paused)) continue;
      const at = this.nectarPoint(entity);
      if (
        at.x < view.left - TILE * 4 ||
        at.x > view.left + view.width + TILE * 4 ||
        at.y < view.top - TILE * 4 ||
        at.y > view.top + view.height + TILE * 4
      )
        continue;
      const seed = entity.x * 31 + entity.y * 977 + entity.z;
      if (stirs > 0) {
        if (bubbleDue(seed, stirs, fromMs, toMs)) {
          this.riseFrom(BUBBLE, at.x + ((seed + Math.floor(toMs / 97)) % 7) - 3, at.y - 2, 1.5);
        }
        if (dueEvery(seed + 5, 1400, fromMs, toMs)) this.riseFrom(STEAM, at.x, at.y - 4, 3, 1400);
        continue;
      }
      // A running ritual: a mote from each pedestal of its circle to the altar.
      for (let dy = -reach; dy <= reach; dy++) {
        for (let dx = -reach; dx <= reach; dx++) {
          const pedestal = tileEntities.get(cellKey(entity.x + dx, entity.y + dy, entity.z));
          if (!pedestal || !componentOf(lookups.tileEntityDef(pedestal.def), "pedestal")) continue;
          if (!dueEvery(seed + dx * 13 + dy * 7, RITUAL_MOTE_MS, fromMs, toMs)) continue;
          this.ritualMote(this.nectarPoint(pedestal), at);
        }
      }
    }
  }

  /**
   * An infusion wobbled (5.6, 10.4, D-258), drawn with engine particles in
   * place of `fx.wobble`: sparks at the altar, motes round the circle's
   * pedestals for a swap, a wisp over our head for a hat, a puff for a
   * daisy, and a line for what changed while the altar is in view.
   */
  private wobbled(data: { x: number; y: number; z: number; kind: WobbleKind }): void {
    const at = this.nectarPoint(data);
    const look = wobbleLook(data.kind);
    const seed = data.x * 31 + data.y * 977 + Math.round(this.frameAtMs);
    const ring = look.ring === "glint" ? GLINT : look.ring === "nectar" ? NECTAR_MOTE : GREY_MOTE;
    this.particleRing(ring, at.x, at.y, seed, look.speed);
    const { tileEntities } = this.link.mirror;
    const reach = balance.ritual.pedestalTiles;
    if (data.kind === "swap") {
      // Which two swapped is not synced, so a mote goes round the circle's pedestals.
      const pedestals: { x: number; y: number }[] = [];
      for (let dy = -reach; dy <= reach; dy++) {
        for (let dx = -reach; dx <= reach; dx++) {
          const one = tileEntities.get(cellKey(data.x + dx, data.y + dy, data.z));
          if (one && componentOf(lookups.tileEntityDef(one.def), "pedestal")) {
            pedestals.push(this.nectarPoint(one));
          }
        }
      }
      if (pedestals.length >= 2) {
        pedestals.forEach((from, at) => {
          const to = pedestals[(at + 1) % pedestals.length];
          if (to) this.ritualMote(from, to);
        });
      }
    }
    if (data.kind === "hat") {
      const body = this.prediction?.body;
      const near = body && Math.hypot(body.x - data.x - 0.5, body.y - data.y - 0.5) <= reach * 2;
      if (body && near) {
        const { px, py } = worldToPixel(body.x, body.y, body.h);
        this.playEffect("fx.puff", px, py - TILE * 2);
        this.riseFrom(NECTAR_MOTE, px, py - TILE * 2, 2, 1200);
      }
    }
    if (data.kind === "flower") this.playEffect("fx.puff", at.x, at.y);
    const view = this.viewRect();
    const seen =
      at.x > view.left - TILE &&
      at.x < view.left + view.width + TILE &&
      at.y > view.top - TILE &&
      at.y < view.top + view.height + TILE;
    if (seen && look.toast) this.emit("world:toast", { key: look.toast, vars: {} });
  }

  /**
   * A drop went into a hungry chest (5.6, D-264): it flies to the chest in a
   * soft arc and the chest glints as it swallows. Only the glint with less
   * motion asked for.
   */
  private hungryAte(from: { x: number; y: number; h: number }, chest: Cell): void {
    const to = { x: (chest.x + 0.5) * TILE, y: topPy(chest.y, chest.z) + TILE / 2 };
    if (swayAllowed()) {
      const { px, py } = worldToPixel(from.x, from.y, from.h);
      this.ritualMote({ x: px, y: py - TILE / 2 }, to);
    }
    this.glint(to.x, to.y, chest.x * 31 + chest.y * 17);
  }

  /** A warded door opened by itself (D-264): its ward lights in a ring of glints. */
  private wardGlow(door: { x: number; y: number; z: number }): void {
    const px = (door.x + 0.5) * TILE;
    const py = topPy(door.y, door.z) + TILE / 2;
    if (swayAllowed()) this.particleRing(GLINT, px, py, door.x * 31 + door.y * 17, 30);
    else this.glint(px, py, door.x * 31 + door.y * 17);
  }

  /** One mote from a pedestal to its altar, in a soft arc. */
  private ritualMote(from: { x: number; y: number }, to: { x: number; y: number }): void {
    if (!this.textures.get(ATLAS).has(`${NECTAR_MOTE}#0`)) return;
    const startMs = this.frameAtMs;
    const image = this.add.image(from.x, from.y, ATLAS, `${NECTAR_MOTE}#1`).setDepth(1e6 - 2);
    this.effects.push({
      image,
      sprite: NECTAR_MOTE,
      startMs,
      untilMs: startMs + RITUAL_MOTE_FLIGHT_MS,
      move: (age) => {
        if (age >= RITUAL_MOTE_FLIGHT_MS) return null;
        const { along, lift } = moteArc(age / RITUAL_MOTE_FLIGHT_MS);
        return {
          px: Math.round(from.x + (to.x - from.x) * along),
          py: Math.round(from.y + (to.y - from.y) * along - lift),
        };
      },
    });
  }

  /**
   * We drank a brew or threw a splash tonic (v0.7, 5.4): a few bubbles rise
   * from us, or the splash bursts round our feet as far as it reaches.
   */
  private brewUsed(splash: boolean): void {
    const body = this.prediction?.body;
    if (!body) return;
    const { px, py } = worldToPixel(body.x, body.y, body.h);
    if (splash) {
      this.playEffect("fx.shock", px, py)?.setScale(burstScale(balance.brewing.splashTiles));
      this.particleRing(BUBBLE, px, py, Math.round(this.frameAtMs), 60);
      return;
    }
    for (let i = 0; i < 4; i++) this.riseFrom(BUBBLE, px + (i - 1.5) * 3, py - TILE - i * 2, 1);
  }

  /**
   * Each magic flower at work gives off its own small effect now and then
   * (10.4), and a flower brushed with pollen glints. Nothing with less
   * motion asked for.
   */
  private flowerSparks(due: (seed: number) => boolean): void {
    if (!swayAllowed() || !this.textures.get(ATLAS).has(`${NECTAR_MOTE}#0`)) return;
    const view = this.viewRect();
    const { mirror } = this.link;
    for (const entity of mirror.tileEntities.values()) {
      const px = entity.x * TILE + TILE / 2;
      const floor = topPy(entity.y, entity.z) + LAYER;
      if (
        px < view.left - TILE ||
        px > view.left + view.width + TILE ||
        floor < view.top - TILE ||
        floor > view.top + view.height + TILE * 2
      )
        continue;
      const seed = entity.x * 31 + entity.y * 977 + entity.z;
      const def = lookups.tileEntityDef(entity.def);
      const brushed = entity.state.growable?.brushed === true;
      // Bees circle an apiary whose queen is at work (v0.8, 10.4).
      const bees = entity.state.hive?.working === true;
      const spark = bees
        ? { sprite: "fx.bee", motion: "circle" as const }
        : brushed
          ? { sprite: NECTAR_MOTE, motion: "rise" as const }
          : flowerSparkOf(def);
      if (!spark || !due(seed)) continue;
      if (!bees && !brushed && !nectarWorking(def, entity.state)) continue;
      const head = floor - TILE / 2;
      if (spark.motion === "arc") {
        // A Watering Lotus throws a drop onto a tile in its reach.
        const radius = magicFlowerOf(def)?.radius ?? 1;
        const dx =
          Math.round((((seed * 7) % (2 * radius + 1)) + (2 * radius + 1)) % (2 * radius + 1)) -
          radius;
        const dy =
          Math.round(
            ((((seed * 13) >> 2) % (2 * radius + 1)) + (2 * radius + 1)) % (2 * radius + 1),
          ) - radius;
        const image = this.add.image(px, head, ATLAS, spark.sprite).setDepth(1e6 - 2);
        this.effects.push({
          image,
          sprite: spark.sprite,
          startMs: this.frameAtMs,
          untilMs: this.frameAtMs + SPRAY.lifeMs * 4,
          arc: {
            px,
            py: head,
            tx: px + dx * TILE,
            ty: topPy(entity.y + dy, entity.z) + LAYER + TILE / 2,
          },
        });
        continue;
      }
      const startMs = this.frameAtMs;
      const lifeMs = 900;
      const image = this.add.image(px, head, ATLAS, `${spark.sprite}#0`).setDepth(1e6 - 2);
      this.effects.push({
        image,
        sprite: spark.sprite,
        startMs,
        untilMs: startMs + lifeMs,
        loops: bees,
        move: (age) => {
          if (age >= lifeMs) return null;
          const t = age / lifeMs;
          switch (spark.motion) {
            case "fall":
              return { px, py: head + t * TILE * 0.8 };
            case "drift":
              return { px: px + t * TILE, py: head - Math.sin(t * Math.PI) * 4 };
            case "circle":
              return {
                px: px + Math.cos(t * Math.PI * 2) * 6,
                py: head - 4 + Math.sin(t * Math.PI * 2) * 3,
              };
            default:
              return { px: px + Math.sin(t * Math.PI * 2) * 2, py: head - t * TILE * 0.9 };
          }
        },
      });
    }
  }

  /**
   * What a Nectar piece aimed at tells (10.1, D-234): a flower what it gives
   * and how many of its kind crowd it, a flower that uses Nectar whether it
   * works, a pool how full its network is, a spreader whether it carries.
   */
  private nectarNote(cell: { x: number; y: number; z: number } | null) {
    if (!cell) return null;
    const { pieces } = this.nectarNow();
    const piece = pieces.find(
      (one) =>
        one.cell.x === cell.x &&
        one.cell.y === cell.y &&
        (one.cell.z === cell.z || one.cell.z === cell.z + 1),
    );
    if (!piece) return null;
    const share = piece.state.nectar?.share ?? 0;
    const flower = magicFlowerOf(lookups.tileEntityDef(piece.def));
    switch (piece.node.role) {
      case "producer": {
        const rate = Math.round((piece.state.nectar?.gives ?? 0) * 100) / 100;
        if (rate <= 0) return { key: "ui.nectar.resting" as const };
        const n = flower?.crowded ? crowdOf(pieces, piece) : 1;
        return n > 1
          ? { key: "ui.nectar.crowded" as const, vars: { rate, n: n - 1 } }
          : { key: "ui.nectar.gives" as const, vars: { rate } };
      }
      case "consumer":
        if (!bindingOf(pieces, piece.cell)) return { key: "ui.nectar.unbound" as const };
        return share > 0
          ? { key: "ui.nectar.working" as const, vars: { share: Math.round(share * 100) } }
          : { key: "ui.nectar.waiting" as const };
      case "storage": {
        const tick = this.link.snapshot()?.tick ?? 0;
        const net = networkHeld(pieces, piece.cell, tick, SIM_TICK_RATE);
        if (!net) return null;
        return {
          key: "ui.nectar.pool" as const,
          vars: {
            held: Math.floor(net.held).toLocaleString("en"),
            capacity: net.capacity.toLocaleString("en"),
          },
        };
      }
      default:
        return { key: share > 0 ? ("ui.nectar.carrying" as const) : ("ui.nectar.still" as const) };
    }
  }

  private strokeWire(
    graphics: Phaser.GameObjects.Graphics,
    points: { x: number; y: number }[],
    color: number,
    alpha: number,
  ): void {
    graphics.lineStyle(1, color, alpha).beginPath();
    points.forEach((point, i) =>
      i === 0 ? graphics.moveTo(point.x, point.y) : graphics.lineTo(point.x, point.y),
    );
    graphics.strokePath();
  }

  /** Where something buried is marked for us in this zone (D-186). */
  private buriedHere(): [number, number][] {
    const { mirror } = this.link;
    return buriedSpots(this.rawLink.mirror.skyChart, mirror.zoneId, this.homeDig).map((cell) =>
      this.cellInView(cell),
    );
  }

  /** An X over every buried chest marked for us, drawn with the beams. */
  private syncBuried(): void {
    const graphics = this.marks;
    if (!graphics) return;
    graphics.clear();
    const { mirror } = this.link;
    for (const [x, y] of this.buriedHere()) {
      let z = 15;
      while (z > 0 && blockAt(mirror.grid, x, y, z) === 0) z--;
      const top = this.groundPoint(x + 0.5, y + 0.5);
      const r = 4;
      for (const [width, color] of [
        [3, numColor("wood_1")],
        [1, numColor("warm_3")],
      ] as const) {
        graphics.lineStyle(width, color, 1).beginPath();
        graphics.moveTo(top.px - r, top.py - r).lineTo(top.px + r, top.py + r);
        graphics.moveTo(top.px + r, top.py - r).lineTo(top.px - r, top.py + r);
        graphics.strokePath();
      }
    }
  }

  /** Trapped villagers of the dungeon we are in, dozing until they are freed (D-152). */
  private syncCaptives(): void {
    const { mirror } = this.link;
    const spots = captiveSpots(mirror.dungeon, mirror.flags).map((spot) => this.pointInView(spot));
    const seen = new Set<string>();
    for (const spot of spots) {
      seen.add(spot.villager);
      if (this.captives.has(spot.villager)) continue;
      this.captives.set(spot.villager, {
        view: new CharacterView(this, ATLAS),
        look: villagerLook(spot.villager),
        x: spot.x,
        y: spot.y,
        jar: spot.jar || spot.pod ? this.add.graphics() : null,
        pod: spot.pod,
      });
    }
    for (const [id, captive] of this.captives) {
      if (seen.has(id)) continue;
      captive.view.destroy();
      captive.jar?.destroy();
      this.captives.delete(id);
    }
  }

  private drawCaptives(timeMs: number): void {
    for (const { view, look, x, y, jar, pod } of this.captives.values()) {
      // Feet on a dungeon floor (D-109).
      const h = 18;
      const { px, py } = this.snap(worldToPixel(x, y, h));
      if (jar && pod) this.drawSeedPod(jar, px, py, entityDepth(y, h) + 0.01, timeMs);
      else if (jar) this.drawBellJar(jar, px, py, entityDepth(y, h) + 0.01, timeMs);
      view.tuck(frameAt("ui.mark.zzz", timeMs));
      view.draw(
        characterPose(look, 0, codeOf(PLAYER_ACTIONS, "idle"), timeMs),
        "",
        px,
        py,
        entityDepth(y, h),
      );
    }
  }

  /**
   * A glass bell jar over a dozing captive (Wick, 5.9): an outline in the sky
   * ramp with a faint pane and a glint that slides down it, until the drawing
   * of spec 17 stands in. With less motion asked for, the glint holds still.
   */
  private drawBellJar(
    jar: Phaser.GameObjects.Graphics,
    px: number,
    py: number,
    depth: number,
    timeMs: number,
  ): void {
    const half = 9;
    const top = py - 30;
    jar.clear().setDepth(depth);
    jar.fillStyle(numColor("sky_3"), 0.18).fillRect(px - half, top + 4, 2 * half, py - top - 4);
    jar
      .fillRect(px - half + 2, top + 2, 2 * half - 4, 2)
      .fillRect(px - half + 4, top, 2 * half - 8, 2);
    jar.lineStyle(1, numColor("sky_4"), 0.75);
    jar.strokeRect(px - half + 0.5, top + 4.5, 2 * half - 1, py - top - 5);
    jar.lineBetween(px - half + 2, top + 2.5, px + half - 2, top + 2.5);
    jar.lineBetween(px - half + 4, top + 0.5, px + half - 4, top + 0.5);
    // The knob on top, and a base of wood.
    jar.fillStyle(numColor("sky_4"), 0.9).fillRect(px - 1, top - 2, 2, 2);
    jar.fillStyle(numColor("wood_3"), 1).fillRect(px - half - 1, py - 1, 2 * half + 2, 2);
    const slide = swayAllowed() ? ((timeMs / 60) % 40) - 8 : 6;
    if (slide >= 0 && slide < py - top - 8) {
      jar.fillStyle(numColor("glow_3"), 0.8).fillRect(px - half + 3, top + 5 + slide, 1, 3);
    }
  }

  /**
   * A sealed seed pod round a dozing captive (Hollis, v0.8, 5.15): a husk in
   * the leaf ramp, open enough to see who sleeps inside, that swells a pixel
   * as it breathes. With less motion asked for, it holds still.
   */
  private drawSeedPod(
    pod: Phaser.GameObjects.Graphics,
    px: number,
    py: number,
    depth: number,
    timeMs: number,
  ): void {
    const breathe = swayAllowed() ? Math.round((Math.sin(timeMs / 900) + 1) / 2) : 0;
    const half = 10 + breathe;
    const top = py - 32 - breathe;
    pod.clear().setDepth(depth);
    pod.fillStyle(numColor("leaf_2"), 0.22).fillRect(px - half, top + 6, 2 * half, py - top - 6);
    pod.lineStyle(2, numColor("leaf_1"), 0.9);
    pod.lineBetween(px - half, top + 8, px - half, py - 2);
    pod.lineBetween(px + half, top + 8, px + half, py - 2);
    pod.lineBetween(px - half + 2, top + 5, px - 2, top);
    pod.lineBetween(px + half - 2, top + 5, px + 2, top);
    pod.fillStyle(numColor("leaf_3"), 1).fillRect(px - 1, top - 3, 2, 3);
    pod.fillStyle(numColor("soil_2"), 1).fillRect(px - half - 1, py - 2, 2 * half + 2, 3);
  }

  /** The marks over the Reach's locks, wells and shelves, made once a zone (D-268). */
  private syncReachMarks(): void {
    for (const one of this.reachMarks) one.image.destroy();
    this.reachMarks = [];
    const textures = this.textures.get(ATLAS);
    for (const mark of pieceMarks(this.rawLink.mirror.dungeon)) {
      if (!textures.has(mark.sprite)) continue;
      const image = this.add.image(0, 0, ATLAS, mark.sprite).setOrigin(0.5, 1);
      this.reachMarks.push({ mark, image });
    }
  }

  /**
   * Each lock and well shows the aspect it asks for or gives, each shelf what
   * it gives, bobbing a pixel over the piece; an open lock lets its mark go.
   */
  private drawReachMarks(timeMs: number): void {
    const { tileEntities } = this.rawLink.mirror;
    for (const { mark, image } of this.reachMarks) {
      const piece = tileEntities.get(cellKey(mark.x, mark.y, PIECE_Z));
      const open = mark.kind === "lock" && piece?.state.fixture?.look === "open";
      const [x, y] = this.cellInView([mark.x, mark.y]);
      const at = this.groundPoint(x + 0.5, y + 0.5);
      const bob = swayAllowed() ? Math.round(Math.sin(timeMs / 420 + mark.x + mark.y)) : 0;
      image
        .setVisible(piece !== undefined && !open)
        .setPosition(Math.round(at.px), Math.round(at.py - TILE - LAYER - 2 + bob))
        .setAlpha(0.9)
        .setDepth(at.depth + 0.02);
    }
  }

  /** An atlas frame of a sprite: itself, or its first frame when it has several. */
  private frameOf(sprite: string): string | null {
    const textures = this.textures.get(ATLAS);
    if (textures.has(sprite)) return sprite;
    return textures.has(`${sprite}#0`) ? `${sprite}#0` : null;
  }

  /** The decor of the dungeon's rooms (10.2, D-269), placed by the map's hash. */
  private syncDecor(): void {
    for (const one of this.decor) one.image.destroy();
    this.decor = [];
    for (const decor of decorOf(this.rawLink.mirror.dungeon?.dungeon ?? null)) {
      const frame = this.frameOf(decor.sprite);
      if (!frame) continue;
      const image = this.add.image(0, 0, ATLAS, frame).setOrigin(0.5, 1).setVisible(false);
      this.decor.push({ decor, image });
    }
    this.decorCheckedAtMs = -1e9;
  }

  /**
   * Each decor sits on its ground, a few pixels off the middle of its cell,
   * and hides while anything stands in its cell or its ground is gone. Looked
   * at twice a second: chunks arrive and blocks change, but decor never moves.
   */
  private drawDecor(timeMs: number): void {
    if (this.decor.length === 0 || timeMs - this.decorCheckedAtMs < 500) return;
    this.decorCheckedAtMs = timeMs;
    const { grid, tileEntities } = this.rawLink.mirror;
    for (const { decor, image } of this.decor) {
      const open =
        blockAt(grid, decor.x, decor.y, PIECE_Z - 1) !== 0 &&
        blockAt(grid, decor.x, decor.y, PIECE_Z) === 0 &&
        !tileEntities.has(cellKey(decor.x, decor.y, PIECE_Z));
      if (!open) {
        image.setVisible(false);
        continue;
      }
      const [x, y] = this.cellInView([decor.x, decor.y]);
      const at = this.groundPoint(x + 0.5, y + 0.5);
      image
        .setVisible(true)
        .setPosition(Math.round(at.px + decor.dx), Math.round(at.py + decor.dy))
        .setDepth(at.depth - 0.01);
    }
  }

  /** The look of the room we stand in, in a dungeon or on an island (D-269). */
  private roomLookHere() {
    if (!this.prediction) return undefined;
    const body = this.rawPrediction() ?? this.prediction.body;
    return roomLookAt(this.rawLink.mirror.dungeon?.dungeon ?? null, body.x, body.y);
  }

  /**
   * The air of the room we stand in (10.2): a few motes over the view, each
   * worked out from the time alone, none with less motion asked for.
   */
  private drawAir(timeMs: number): void {
    const air = swayAllowed() ? this.roomLookHere()?.air : undefined;
    const count = air ? (lightingLevel() === "full" ? AIR_MOTES.full : AIR_MOTES.low) : 0;
    const rect = this.viewRect();
    for (let i = 0; i < Math.max(count, this.airMotes.length); i++) {
      if (i >= count || !air) {
        this.airMotes[i]?.setVisible(false);
        continue;
      }
      const mote = airMote(air, i, timeMs, rect);
      const frame = this.frameOf(mote.sprite);
      if (!frame) continue;
      let image = this.airMotes[i];
      if (!image) {
        image = this.add.image(0, 0, ATLAS, frame).setDepth(1e6 - 3);
        this.airMotes[i] = image;
      }
      image
        .setFrame(frame)
        .setVisible(true)
        .setPosition(Math.round(mote.px), Math.round(mote.py))
        .setAlpha(mote.alpha);
    }
  }

  /**
   * While a boss hides in its bells (the Bookwyrm, 5.9), the bells near it
   * rustle a page now and then, so a player sees where to ring (D-268).
   */
  private rustleBells(timeMs: number): void {
    const boss = this.creatures?.boss();
    if (!boss || CREATURE_ACTIONS[boss.action] !== "hidden") return;
    if (lookups.creature(boss.def)?.hides?.in !== "bell") return;
    if (timeMs - this.rustledAtMs < BELL_RUSTLE_MS) return;
    this.rustledAtMs = timeMs;
    for (const entity of this.link.mirror.tileEntities.values()) {
      const role = lookups
        .tileEntityDef(entity.def)
        ?.components.find((one) => one.kind === "fixture");
      if (role?.kind !== "fixture" || role.role !== "bell") continue;
      if (Math.hypot(entity.x + 0.5 - boss.x, entity.y + 0.5 - boss.y) > BELL_RUSTLE_TILES)
        continue;
      const at = this.groundPoint(entity.x + 0.5, entity.y + 0.5);
      this.riseFrom(PAGE_MOTE, at.px + ((entity.x * 7) % 5) - 2, at.py - TILE, 0.4, 1100);
    }
  }

  /**
   * A boss of the Reach comes out of hiding, or is unravelled:
   * `fx.bookwyrm_rise` and `fx.unravel` (v0.7, 10.3). Other bosses that hide
   * keep the shockwave and a ring of pages.
   */
  private reachMoment(moment: CreatureMoment, x: number, y: number, def = ""): void {
    const at = this.groundPoint(x, y);
    // Arriving, going and a boss's next phase (row 2): their own effects.
    if (moment === "spawn" || moment === "leave" || moment === "phase") {
      const sprite =
        moment === "spawn"
          ? spawnSprite(def)
          : moment === "leave"
            ? leaveSprite(def)
            : phaseSprite(def);
      if (sprite) this.playEffect(sprite, at.px, at.py, undefined, undefined, at.depth + 0.001);
      return;
    }
    const piece =
      moment === "out" ? (def === "creature.bookwyrm" ? "fx.bookwyrm_rise" : "") : "fx.unravel";
    if (piece && this.setPiece(piece, at.px, at.py)) return;
    this.playEffect("fx.shock", at.px, at.py)?.setScale(burstScale(moment === "out" ? 1.5 : 2));
    const seed = Math.round(this.frameAtMs);
    if (moment === "out") {
      this.particleRing(PAGE_MOTE, at.px, at.py - TILE, seed, 45);
      return;
    }
    this.particleRing(GLINT, at.px, at.py - TILE, seed, 55);
    this.particleRing(NECTAR_MOTE, at.px, at.py - TILE, seed + 1, 35);
  }

  /** A seed flies from a sling (or a glint from the Ember Lantern) to where it stopped (5.12). */
  /**
   * The boss of the fight, with how many of the pieces that shield it are cut
   * (the Overseer's pylons, D-224), counted from their looks near it.
   */
  private bossView(): BossView | null {
    const boss = this.creatures?.boss();
    if (!boss) return null;
    const shield = lookups.creature(boss.def)?.shield;
    const strands = parseStrands(boss.strands);
    const parsed = parseBossSky(boss.sky);
    const sky = parsed
      ? {
          sky: {
            constellation: parsed.constellation,
            open: parsed.open,
            secondsLeft: openSecondsLeft(parsed, this.tickNow(), SIM_TICK_MS),
          },
        }
      : {};
    if (!shield) {
      return {
        id: boss.id,
        def: boss.def,
        health: boss.health,
        ...(strands.length > 0 ? { strands } : {}),
        ...sky,
      };
    }
    let cut = 0;
    for (const entity of this.link.mirror.tileEntities.values()) {
      const def = lookups.tileEntityDef(entity.def);
      const role = def?.components.find((one) => one.kind === "fixture")?.role;
      if (role !== shield.role || entity.state.fixture?.look !== "off") continue;
      if (Math.hypot(entity.x + 0.5 - boss.x, entity.y + 0.5 - boss.y) <= SHIELD_TILES) cut++;
    }
    return {
      id: boss.id,
      def: boss.def,
      health: boss.health,
      shield: { cut, down: shield.down },
      ...sky,
    };
  }

  private slung(shot: SlingShot): void {
    // A sling may name its own shot in content (issue #245): read from what the shooter holds.
    const holder =
      this.self?.latest.profileId === shot.profileId
        ? this.self.latest
        : [...this.others.values()].find((one) => one.latest.profileId === shot.profileId)?.latest;
    const use = holder?.held ? lookups.item(holder.held)?.use : undefined;
    const own = use?.kind === "sling" ? use.shot : undefined;
    // The Charge Glove throws a spark (D-224), and what it powers flashes.
    const charge = use?.kind === "sling" && use.charge === true;
    // A phial flies as its aspect's own phial (v0.7, 5.10).
    const phial = shot.tool === "phial" && shot.aspect ? aspectSprite(shot.aspect) : undefined;
    // The Bellows (v0.8, 5.15) puffs pollen, or smoke, at what it opens.
    const sprite =
      shot.tool === "lantern" || shot.tool === "lens"
        ? GLINT
        : shot.tool === "bellows" && shot.load
          ? shot.load === "smoke"
            ? STEAM
            : POLLEN
          : phial && this.textures.get(ATLAS).has(firstFrame(phial))
            ? phial
            : own && this.textures.get(ATLAS).has(firstFrame(own))
              ? own
              : charge
                ? BOLT
                : SEED_SPRITE;
    const sparked =
      shot.hit === "powered" ||
      shot.hit === "pylon" ||
      shot.hit === "stunned" ||
      shot.hit === "machine" ||
      // A phial bursts on what it opens, unravels or cracks (v0.7, 5.10).
      shot.hit === "lock" ||
      shot.hit === "strand" ||
      shot.hit === "cracked" ||
      shot.hit === "lamp" ||
      shot.hit === "pollen" ||
      shot.hit === "smoke" ||
      // The Starbeam Lens charges a socket, turns a mirror, grows a crystal (5.8).
      shot.hit === "star" ||
      shot.hit === "mirror" ||
      shot.hit === "lightwell";
    if (shot.hit === "lightwell" && shot.profileId === this.self?.latest.profileId) {
      this.emit("world:toast", { key: "ui.lens.grew", vars: {} });
    }
    if (shot.hit === "lamp" && shot.profileId === this.self?.latest.profileId) {
      this.emit("world:toast", { key: "ui.phial.lamp", vars: {} });
    }
    // Our own glove at home lends a machine Spark for a little while (D-224): say so.
    if (shot.hit === "machine" && shot.profileId === this.self?.latest.profileId) {
      this.emit("world:toast", { key: "ui.glove.machine", vars: {} });
    }
    if (!this.textures.get(ATLAS).has(firstFrame(sprite))) return;
    const from = this.groundPoint(shot.x, shot.y);
    const to = this.groundPoint(shot.tx, shot.ty);
    const flightMs = (1000 * Math.hypot(shot.tx - shot.x, shot.ty - shot.y)) / SEED_SPEED;
    const image = this.add
      .image(from.px, from.py - TILE / 2, ATLAS, firstFrame(sprite))
      .setDepth(from.depth)
      .setRotation(charge ? Math.atan2(to.py - from.py, to.px - from.px) : 0);
    this.effects.push({
      image,
      sprite,
      startMs: this.frameAtMs,
      untilMs: this.frameAtMs + flightMs,
      shot: {
        px: from.px,
        py: from.py - TILE / 2,
        tx: to.px,
        ty: to.py - TILE / 2,
        flightMs,
        over: { x: shot.x, y: shot.y, tx: shot.tx, ty: shot.ty },
        spin: !charge,
        ...(sparked ? { lands: "fx.shock", depth: to.depth } : {}),
      },
    });
  }

  /** Where the top of the highest solid block under a spot is, in world pixels. */
  /**
   * The ground under a point, where an effect there is drawn: the highest
   * solid block that is not a roof or a canopy (issue #186), with the depth of
   * something standing on it, so walls and roofs in front cover it.
   */
  private groundPoint(x: number, y: number): { px: number; py: number; depth: number } {
    const { grid } = this.link.mirror;
    const cx = Math.floor(x);
    const cy = Math.floor(y);
    let z = ZONE_LAYERS - 1;
    while (
      z > 0 &&
      (!lookups.blockTable.defOf(blockAt(grid, cx, cy, z))?.solid || overhead(grid, cx, cy, z))
    )
      z--;
    return { px: x * TILE, py: topPy(y, z) + TILE / 2, depth: effectDepth(y, 2 * (z + 1)) };
  }

  private stepSelf(): void {
    // The real clock, not the frame time: Phaser caps a slow frame, which would
    // make a slow phone walk slower than the host allows for.
    const now = performance.now();
    const deltaMs = now - this.steppedAtMs;
    this.steppedAtMs = now;
    if (!this.prediction) return;
    this.backlogMs = Math.min(this.backlogMs + deltaMs, MAX_BACKLOG_MS);
    while (this.backlogMs >= INPUT_STEP_MS) {
      this.backlogMs -= INPUT_STEP_MS;
      // In photo mode the stick and keys pan the camera, so the body is told to stand.
      const held: HeldInput = this.photo
        ? { ...this.hub.held(), dx: 0, dy: 0, leap: false }
        : this.hub.held();
      if (this.seat) {
        this.stepSeated(held, this.seat);
        continue;
      }
      if (this.voyageTrack) {
        this.stepAboard(held, this.voyageTrack);
        continue;
      }
      // The same rule the host uses, so everyone sees us face the same way.
      if (held.dx !== 0 || held.dy !== 0) {
        this.facing = held.dx < 0 ? "left" : held.dx > 0 ? "right" : held.dy < 0 ? "up" : "down";
      }
      // A roll goes the way we move, or the way we face when standing still.
      const roll = this.dodgeAsked && !this.photo;
      this.dodgeAsked = false;
      const way = held.dx !== 0 || held.dy !== 0 ? held : FACING_STEP[this.facing];
      // Manual combat (D-151): with weapons out, the break button attacks where we point.
      const fight = this.hub.combat();
      const swing =
        fight.manual && fight.drawn && !this.photo && this.hub.primary()
          ? { attack: true, aim: this.aimWay() }
          : {};
      const message = this.prediction.step(
        roll ? { ...held, ...swing, dx: way.dx, dy: way.dy, dodge: true } : { ...held, ...swing },
        this.link.mirror.view,
        this.paceNow(),
      );
      if (message) {
        this.link.send(message);
        this.emit("world:moved", { x: this.prediction.body.x, y: this.prediction.body.y });
      }
    }
  }

  /** Everyone who is down gets a ring, so a friend can find them to help up (6.8). */
  private markDown(timeMs: number): void {
    const spots: { px: number; py: number }[] = [];
    for (const other of this.others.values()) {
      if (!other.latest.down) continue;
      const at = other.track.at(this.time.now);
      spots.push(worldToPixel(at.x, at.y, at.h));
    }
    if (this.self?.latest.down && this.prediction) {
      const { body } = this.prediction;
      spots.push(worldToPixel(body.x, body.y, body.h));
    }
    this.creatures?.markDown(spots, timeMs);
  }

  private drawSelf(timeMs: number): void {
    if (!this.self || !this.prediction) return;
    const { body, previous } = this.prediction;
    // Draw between the last two steps, unless the step was a jump (a respawn).
    const jumped = Math.hypot(body.x - previous.x, body.y - previous.y) > 1;
    const t = jumped ? 1 : this.backlogMs / INPUT_STEP_MS;
    const x = previous.x + (body.x - previous.x) * t;
    const y = previous.y + (body.y - previous.y) * t;
    const moving = body.x !== previous.x || body.y !== previous.y;
    const hostAction = PLAYER_ACTIONS[this.self.latest.action] ?? "idle";
    const action =
      body.fallMs > 0 ? "falling" : moving ? "walk" : this.breaking ? "tool" : hostAction;

    const { px, py } = this.snap(worldToPixel(x, y, body.h));
    const pose = characterPose(
      this.self.latest,
      codeOf(FACINGS, this.facing),
      codeOf(PLAYER_ACTIONS, action === "walk" && !moving ? "idle" : action),
      timeMs,
    );
    const bed = action === "sleep" ? this.bedNear(x, y, body.h) : null;
    const seat = action === "sit" ? this.pieceNear(x, y, body.h, "seat") : null;
    if (bed) this.drawTucked(this.self.view, this.self.latest, bed, timeMs);
    else if (seat) this.drawSeated(this.self.view, this.self.latest, seat, timeMs);
    else {
      this.self.view.tuck(null);
      this.self.view.draw(pose, this.self.latest.held, px, py, entityDepth(y, body.h));
    }
    this.self.view.shade(this.dropTo(x, y, body.h), this.shadowLook.stretch, this.shadowLook.alpha);
    this.self.view.setAlpha(body.fallMs > 0 ? 0.5 : 1);
    this.showGlider(this.self.latest.profileId, body.glide !== undefined, px, py, y, body.h);
    this.heads.set(this.self.latest.profileId, bed ? this.bedHead(bed) : { px, py });
    if (this.photo) this.panPhoto(px, py - TILE);
    else this.follow(px, py - TILE);
    this.thinFacesOver(x, y, px, py, body.h);
    this.standOn(x, y, body.h);
  }

  private drawOthers(timeMs: number): void {
    for (const other of this.others.values()) {
      const at = other.track.at(this.time.now);
      const { px, py } = this.snap(worldToPixel(at.x, at.y, at.h));
      const { latest } = other;
      const bed = PLAYER_ACTIONS[latest.action] === "sleep" ? this.bedNear(at.x, at.y, at.h) : null;
      const seat =
        PLAYER_ACTIONS[latest.action] === "sit" ? this.pieceNear(at.x, at.y, at.h, "seat") : null;
      this.heads.set(latest.profileId, bed ? this.bedHead(bed) : { px, py });
      if (bed) {
        this.drawTucked(other.view, latest, bed, timeMs);
      } else if (seat) {
        this.drawSeated(other.view, latest, seat, timeMs);
      } else {
        const pose = characterPose(latest, latest.facing, latest.action, timeMs);
        other.view.tuck(null);
        other.view.draw(pose, latest.held, px, py, entityDepth(at.y, at.h));
      }
      other.view.shade(
        this.dropTo(at.x, at.y, at.h),
        this.shadowLook.stretch,
        this.shadowLook.alpha,
      );
      other.view.setAlpha(PLAYER_ACTIONS[latest.action] === "falling" ? 0.5 : 1);
      // Over the void and not falling, a friend glides (the host keeps them up, D-195).
      const gliding =
        !this.voyage &&
        PLAYER_ACTIONS[latest.action] !== "falling" &&
        this.dropTo(at.x, at.y, at.h) === null;
      this.showGlider(latest.profileId, gliding, px, py, at.y, at.h);
    }
  }

  /** The glider held up over a body while it glides, and put away when it lands. */
  private showGlider(
    profileId: string,
    gliding: boolean,
    px: number,
    py: number,
    y: number,
    h: number,
  ): void {
    let image = this.gliders.get(profileId);
    if (!gliding) {
      image?.setVisible(false);
      return;
    }
    const frame = `${GLIDER}#0`;
    if (!this.textures.get(ATLAS).has(frame)) return;
    if (!image) {
      image = this.add.image(px, py, ATLAS, frame).setOrigin(0.5, 1);
      this.gliders.set(profileId, image);
    }
    image
      .setVisible(true)
      .setPosition(px, py - GLIDER_LIFT_PX)
      .setDepth(entityDepth(y, h) + 0.001);
  }

  /** Villagers come and go with the shared state, and glide between patches like players. */
  private syncVillagers(villagers: readonly SyncedVillager[], now: number): void {
    const seen = new Set<string>();
    for (const villager of villagers) {
      seen.add(villager.id);
      let view = this.villagers.get(villager.id);
      if (!view) {
        view = {
          view: new CharacterView(this, ATLAS),
          track: createTrack(balance.net.interpolationMs),
          latest: villager,
          look: villagerLook(villager.id),
        };
        this.villagers.set(villager.id, view);
      }
      view.latest = villager;
      view.track.push(now, villager.x, villager.y, villager.h);
    }
    for (const [id, view] of this.villagers) {
      if (seen.has(id)) continue;
      view.view.destroy();
      this.villagers.delete(id);
    }
  }

  private drawVillagers(timeMs: number): void {
    for (const villager of this.villagers.values()) {
      const at = villager.track.at(this.time.now);
      const { latest, look, view } = villager;
      const sleeping = PLAYER_ACTIONS[latest.action] === "sleep";
      const bed = sleeping ? this.bedNear(at.x, at.y, at.h) : null;
      if (bed) {
        this.drawTucked(view, look, bed, timeMs);
      } else {
        const { px, py } = this.snap(worldToPixel(at.x, at.y, at.h));
        // Asleep with no bed under them, they doze standing up.
        const action = sleeping ? codeOf(PLAYER_ACTIONS, "idle") : latest.action;
        view.tuck(sleeping ? frameAt("ui.mark.zzz", timeMs) : null);
        view.draw(
          characterPose(look, latest.facing, action, timeMs),
          "",
          px,
          py,
          entityDepth(at.y, at.h),
        );
      }
      view.shade(this.dropTo(at.x, at.y, at.h), this.shadowLook.stretch, this.shadowLook.alpha);
    }
  }

  /** A bobber for every line out, ours included, on the water it floats on or at the angler's height over the clouds. */
  private drawLines(timeMs: number): void {
    const seen = new Set<string>();
    const { grid } = this.link.mirror;
    for (const player of this.link.snapshot()?.players ?? []) {
      const packed = lineOf(player.line);
      const turned = packed && this.cellInView([packed.x, packed.y]);
      const line = packed && turned && { ...packed, x: turned[0], y: turned[1] };
      if (!line) continue;
      seen.add(player.profileId);
      let view = this.bobbers.get(player.profileId);
      if (!view) {
        view = {
          bobber: this.add.image(0, 0, ATLAS, "ui.bobber"),
          mark: this.add.image(0, 0, ATLAS, "ui.mark.bite").setVisible(false),
          state: "",
        };
        this.bobbers.set(player.profileId, view);
      }
      let z = Math.max(0, footLayer(player.h));
      let water = false;
      for (let layer = ZONE_LAYERS - 1; layer >= 0; layer--) {
        const def = lookups.blockTable.defOf(blockAt(grid, line.x, line.y, layer));
        if (!def) continue;
        z = layer;
        water = def.tags.includes("water");
        break;
      }
      const bite = line.state === "bite";
      // It bobs gently while waiting, and ducks under on a bite.
      const bob = !swayAllowed() ? 0 : Math.round(Math.sin(timeMs / (bite ? 90 : 450)));
      const px = (line.x + 0.5) * TILE;
      const py = topPy(line.y, z) + TILE / 2 + (water ? WATER_DROP : 0) + bob + (bite ? 1 : 0);
      const depth = entityDepth(line.y + 0.5, 2 * z + 2);
      view.bobber.setPosition(px, py).setDepth(depth);
      view.mark
        .setPosition(px, py - 10)
        .setDepth(depth + 0.0001)
        .setVisible(bite);
      if (bite && view.state !== "bite" && player.sessionId === this.self?.latest.sessionId)
        haptic("strong");
      view.state = line.state;
    }
    for (const [id, view] of this.bobbers) {
      if (seen.has(id)) continue;
      view.bobber.destroy();
      view.mark.destroy();
      this.bobbers.delete(id);
    }
  }

  /** Where a character tucked in a bed has its feet, as `drawTucked` places it. */
  private bedHead(bed: CellRef): { px: number; py: number } {
    return { px: (bed.x + 0.5) * TILE, py: floorPy(bed.y, bed.z) - TILE - TUCK_RISE + 24 };
  }

  /**
   * Tells the UI where each player's head is on the screen, in CSS pixels,
   * so a chat line can float over whoever said it (owner's request,
   * 2026-12-05). Players who left are dropped.
   */
  private tellHeads(): void {
    const camera = this.cameras.main;
    const { zoom, width, height, scrollX, scrollY } = camera;
    const players = new Map((this.link.snapshot()?.players ?? []).map((p) => [p.profileId, p]));
    const me = this.self?.latest;
    if (me) players.set(me.profileId, { ...players.get(me.profileId), ...me });
    const here = new Set(players.keys());
    const heads: Record<string, Head> = {};
    for (const [profileId, { px, py }] of this.heads) {
      if (!here.has(profileId)) {
        this.heads.delete(profileId);
        continue;
      }
      // The camera zooms around its middle: screen = (world - scroll - half) * zoom + half.
      const player = players.get(profileId);
      heads[profileId] = {
        x: (px - scrollX - width / 2) * zoom + width / 2,
        y: (py - CHARACTER_HEIGHT - scrollY - height / 2) * zoom + height / 2,
        name: player?.name ?? "",
        self: profileId === me?.profileId,
        ...(player?.hearts !== undefined ? { hearts: player.hearts } : {}),
        ...(player?.maxHearts !== undefined ? { maxHearts: player.maxHearts } : {}),
      };
    }
    this.emit("world:heads", { heads });
  }

  /** Where the villagers are drawn now, for aiming at them. */
  private villagersNow(): SyncedVillager[] {
    return [...this.villagers.values()].map(({ latest, track }) => ({
      ...latest,
      ...track.at(this.time.now),
    }));
  }

  /** The bed a character lying down is in: the nearest one to where the body stands (6.10). */
  private bedNear(x: number, y: number, h: number): CellRef | null {
    return this.pieceNear(x, y, h, "bed");
  }

  /** The nearest bed or seat to where a body stands: the one a character lies in or sits on. */
  private pieceNear(x: number, y: number, h: number, kind: "bed" | "seat"): CellRef | null {
    let best: CellRef | null = null;
    let bestDistance = BED_REACH;
    for (const entity of this.link.mirror.tileEntities.values()) {
      if (Math.abs(2 * entity.z - h) > 2) continue;
      const def = lookups.tileEntityDef(entity.def);
      if (!def?.components.some((component) => component.kind === kind)) continue;
      const distance = Math.hypot(entity.x + 0.5 - x, entity.y + 0.5 - y);
      if (distance < bestDistance) {
        best = entity;
        bestDistance = distance;
      }
    }
    return best;
  }

  /** In the bed, head on the pillow, facing up at the sky. */
  private drawTucked(view: CharacterView, look: CharacterLook, bed: CellRef, timeMs: number): void {
    const pose = characterPose(look, codeOf(FACINGS, "down"), codeOf(PLAYER_ACTIONS, "idle"), 0);
    const px = (bed.x + 0.5) * TILE;
    const py = floorPy(bed.y, bed.z) - TILE - TUCK_RISE + 24;
    view.draw(pose, "", px, py, entityDepth(bed.y + 0.5, 2 * bed.z) + 0.0002);
    view.tuck(frameAt("ui.mark.zzz", timeMs));
  }

  /** On a seat, facing out, a little raised, just in front of it (6.10). */
  private drawSeated(
    view: CharacterView,
    look: CharacterLook,
    seat: CellRef,
    timeMs: number,
  ): void {
    const pose = characterPose(
      look,
      codeOf(FACINGS, "down"),
      codeOf(PLAYER_ACTIONS, "idle"),
      timeMs,
    );
    const { px, py } = this.snap(worldToPixel(seat.x + 0.5, seat.y + 0.5, 2 * seat.z));
    view.tuck(null);
    view.draw(pose, "", px, py - SIT_RISE, entityDepth(seat.y + 0.5, 2 * seat.z) + 0.0002);
  }

  // Light and depth (11.2)

  /**
   * Notes the ground underfoot. When it changes, everything below it is
   * shaded again by how far down it lies, so a drop reads as a drop.
   */
  private standOn(x: number, y: number, h: number): void {
    const cx = Math.floor(x);
    const cy = Math.floor(y);
    const from = Math.min(ZONE_LAYERS - 1, footLayer(h));
    const at = `${cx},${cy},${from}`;
    if (at === this.groundAt) return;
    this.groundAt = at;
    const { grid } = this.link.mirror;
    let ground = from;
    while (ground > 0 && !lookups.blockTable.defOf(blockAt(grid, cx, cy, ground))?.solid) ground--;
    // Over the edge there is no ground: keep the last one, so nothing flashes on a leap.
    if (!lookups.blockTable.defOf(blockAt(grid, cx, cy, ground))?.solid) return;
    if (ground === this.ground) return;
    this.ground = ground;
    this.reshade();
  }

  /** Tints every face again: after the ground underfoot changed, or the lighting setting. */
  private reshade(): void {
    const shaded = lightingLevel() === "full";
    for (const strip of this.strips.values()) {
      strip.faces.forEach((face, i) => {
        const bob = strip.bobs[i];
        if (!bob) return;
        bob.setTint(faceTint(face, this.ground, shaded));
        bob.setAlpha(faceAlpha(face, shaded));
      });
    }
    this.fadedAt = "";
    this.faded = [];
  }

  /**
   * How far below a pair of feet the ground is, in pixels: none while standing,
   * more in a leap. Null over the edge, where there is nothing to throw a shadow on.
   */
  private dropTo(x: number, y: number, h: number): number | null {
    const cx = Math.floor(x);
    const cy = Math.floor(y);
    const { grid } = this.link.mirror;
    for (let z = Math.min(ZONE_LAYERS - 1, footLayer(h)); z >= 0; z--) {
      const def = lookups.blockTable.defOf(blockAt(grid, cx, cy, z));
      if (!def?.solid) continue;
      const low = def.shape === "slab" || def.shape === "stairs";
      const surface = 2 * z + (low ? 1 : 2);
      return Math.max(0, Math.round(((h - surface) * LAYER) / 2));
    }
    return null;
  }

  /** A soft round light, drawn once. Lights are light, not sprites: no palette applies. */
  private makeGlow(): void {
    if (this.textures.exists(GLOW)) return;
    const canvas = this.textures.createCanvas(GLOW, GLOW_SIZE, GLOW_SIZE);
    if (!canvas) return;
    const half = GLOW_SIZE / 2;
    const fade = canvas.context.createRadialGradient(half, half, 0, half, half, half);
    fade.addColorStop(0, "rgba(255,255,255,1)");
    fade.addColorStop(0.25, "rgba(255,255,255,0.72)");
    fade.addColorStop(0.5, "rgba(255,255,255,0.36)");
    fade.addColorStop(0.75, "rgba(255,255,255,0.1)");
    fade.addColorStop(1, "rgba(255,255,255,0)");
    canvas.context.fillStyle = fade;
    canvas.context.fillRect(0, 0, GLOW_SIZE, GLOW_SIZE);
    canvas.refresh();
  }

  /** A block changed: what each spot of the picture shows must be looked up again. */
  private forgetShadows(): void {
    this.seenFaces.clear();
    this.unlitFor = "?";
  }

  /** Where the walls keep the light out, worked out again only when a light or a block moved. */
  private shadows(spots: readonly LightSpot[]): Rect[] {
    const key = spots.map((spot) => `${spot.x},${spot.y},${spot.z},${spot.value}`).join(";");
    if (key !== this.unlitFor) {
      this.unlitFor = key;
      const { grid } = this.link.mirror;
      this.unlit = unlitRects(grid, lookups.blockTable, spots, this.seenFaces);
    }
    return this.unlit;
  }

  private lightSpots(): LightSpot[] {
    if (!this.fixedLights) {
      this.fixedLights = [];
      for (const entity of this.link.mirror.tileEntities.values()) {
        const def = lookups.tileEntityDef(entity.def);
        const light = def ? lightOf(def, entity.state) : null;
        if (!light) continue;
        this.fixedLights.push({
          ...worldToPixel(entity.x + 0.5, entity.y + 0.5, 2 * entity.z),
          x: entity.x,
          y: entity.y,
          z: entity.z,
          ...light,
          // A magic piece breathes its light (10.1): every Nectar piece, and the Reach's pieces too.
          ...(nectarNodeOf(def) || def?.tags.includes("magic") ? { breathe: true } : {}),
        });
      }
      for (const glowing of this.blockLights.values()) this.fixedLights.push(...glowing);
    }
    const spots = [...this.fixedLights];
    // A torch in hand lights the way.
    const carried = (held: string, x: number, y: number, h: number) => {
      const light = held ? lookups.item(held)?.light : undefined;
      if (!light) return;
      const { px, py } = worldToPixel(x, y, h);
      const cell = {
        x: Math.floor(x),
        y: Math.floor(y),
        z: Math.min(ZONE_LAYERS - 1, footLayer(h)),
      };
      spots.push({ px, py: py - TILE / 2, ...cell, ...light });
    };
    if (this.self && this.prediction) {
      const { body } = this.prediction;
      carried(this.self.latest.held, body.x, body.y, body.h);
    }
    for (const other of this.others.values()) {
      const at = other.track.at(this.time.now);
      carried(other.latest.held, at.x, at.y, at.h);
    }
    // A firefly pet lights the way beside its character.
    for (const pet of petLights(this.link.snapshot()?.players ?? [])) {
      const { px, py } = worldToPixel(pet.x, pet.y, pet.h);
      const cell = {
        x: Math.floor(pet.x),
        y: Math.floor(pet.y),
        z: Math.min(ZONE_LAYERS - 1, footLayer(pet.h)),
      };
      spots.push({ px, py: py - TILE / 2, ...cell, value: pet.value, color: "glow" });
    }
    return spots;
  }

  /**
   * The light map (11.2): the color of the hour with a soft pool around every
   * light, one texel for each world pixel in view, multiplied over what this
   * camera drew. The sky behind is another scene and takes the color of the
   * hour alone, so a torch lights the island and not the air. By day nothing
   * is drawn. On the low setting it is the tint alone.
   */
  private drawLight(timeMs: number): void {
    const sky = this.link.snapshot()?.sky ?? FIRST_SKY;
    const raining = lookups.weather(sky.weather)?.wetsFarmland === true;
    // A room may be darker by day: the fairy wood and the Reach's floors (10.5, D-269).
    const ambient = dimmed(ambientAt(sky.minute, raining), this.roomLookHere()?.dim ?? 0);
    const dark = darkness(ambient);
    this.shadowLook = shadowAt(sky.minute);
    for (const view of this.entities.values()) view.shadow?.setAlpha(this.shadowLook.alpha);
    const full = lightingLevel() === "full";
    const spots = full && dark >= 0.004 ? this.lightSpots() : [];
    this.glowOn(spots, dark, timeMs);
    if (dark < 0.004) {
      this.lightBlend.active = false;
      this.tellLight(0xffffff, 0);
      return;
    }

    const camera = this.cameras.main;
    const viewWidth = camera.width / camera.zoom;
    const viewHeight = camera.height / camera.zoom;
    const left = camera.scrollX + (camera.width - viewWidth) / 2;
    const top = camera.scrollY + (camera.height - viewHeight) / 2;
    const map = this.lightMap;
    const width = Math.max(1, Math.ceil(viewWidth));
    const height = Math.max(1, Math.ceil(viewHeight));
    if (map.width !== width || map.height !== height) {
      map.setSize(width, height, false);
      this.lightBlend.setTexture(LIGHT_MAP);
    }
    // The map is stretched over the view: a hair, when the view is not whole pixels wide.
    const scaleX = map.width / viewWidth;
    const scaleY = map.height / viewHeight;
    map.fill(hexOf(ambient));

    let lights = 0;
    if (full) {
      for (const spot of spots) {
        // A calm flicker.
        const flicker = 1 + 0.04 * Math.sin(timeMs / 190 + spot.px * 0.7 + spot.py * 1.3);
        // A magic piece at work breathes by a tile, out of step with its neighbors (10.1).
        const breath = spot.breathe && swayAllowed() ? breathAt(timeMs, spot) * TILE : 0;
        const reach = (spot.value * 2 + 1) * TILE * flicker + breath;
        const x = (spot.px - left) * scaleX;
        const y = (spot.py - top) * scaleY;
        if (x < -reach || y < -reach || x > width + reach || y > height + reach) continue;
        map.stamp(GLOW, undefined, x, y, {
          tint: hexOf(LIGHT_COLORS[spot.color]),
          alpha: Math.min(1, dark * 2.4),
          scale: reach / GLOW_SIZE,
          blendMode: Phaser.BlendModes.ADD,
        });
        lights += 1;
      }
      // Walls stop light: what no light reaches goes back to the color of the hour.
      const white = this.textures.getFrame(WHITE).width;
      for (const rect of this.shadows(spots)) {
        const x = (rect.px - left) * scaleX;
        const y = (rect.py - top) * scaleY;
        if (x > width || y > height || x + rect.width < 0 || y + rect.height < 0) continue;
        // A stamp, not a fill: a fill after the pools would be added to them like the pools were.
        map.stamp(WHITE, undefined, x, y, {
          tint: hexOf(ambient),
          scaleX: (rect.width * scaleX) / white,
          scaleY: (rect.height * scaleY) / white,
          originX: 0,
          originY: 0,
          blendMode: Phaser.BlendModes.NORMAL,
        });
      }
    }
    map.render();
    this.lightBlend.active = true;
    this.tellLight(hexOf(ambient), lights);
  }

  /**
   * Glow that blooms (11.2): a small halo on each flame, added over the
   * picture so the light spills a little past the edges of what gives it.
   */
  private glowOn(spots: readonly LightSpot[], dark: number, timeMs: number): void {
    spots.forEach((spot, i) => {
      let halo = this.halos[i];
      if (!halo) {
        halo = this.add
          .image(0, 0, GLOW)
          .setBlendMode(Phaser.BlendModes.ADD)
          .setDepth(1e6 - 1);
        this.halos[i] = halo;
      }
      const flicker = 1 + 0.06 * Math.sin(timeMs / 140 + spot.px * 1.1 + spot.py * 0.9);
      // Magic light blooms a step more, a soft halo round a crystal or a pool (10.5, D-269).
      const magic = spot.breathe === true;
      halo
        .setVisible(true)
        .setPosition(spot.px, spot.py)
        .setTint(hexOf(LIGHT_COLORS[spot.color]))
        .setAlpha(Math.min(magic ? 0.7 : 0.55, dark * (magic ? 1.4 : 1.1)) * flicker)
        .setScale((((magic ? 2 : 1.5) + spot.value * 0.25) * TILE) / GLOW_SIZE);
    });
    for (let i = spots.length; i < this.halos.length; i++) this.halos[i]?.setVisible(false);
  }

  /** Says what the light is, when it changed. Only the dev hook listens. */
  private tellLight(ambient: number, lights: number): void {
    const told = `${ambient},${lights}`;
    if (told === this.lightTold) return;
    this.lightTold = told;
    this.emit("world:light", { ambient, lights });
  }

  private drawDrops(timeMs: number): void {
    const snapshot = this.link.snapshot();
    if (!snapshot) return;
    for (const drop of snapshot.drops) {
      const view = this.drops.get(drop.id);
      if (!view) continue;
      const { image, shadow } = view;
      view.at = { x: drop.x, y: drop.y, h: drop.h };
      const { px, py } = this.snap(worldToPixel(drop.x, drop.y, drop.h));
      // A slow float, in whole pixels. A drop about to go blinks.
      const lift = Math.round(Math.sin(timeMs / 300 + drop.x * 3) * 1.5) + 3;
      const depth = entityDepth(drop.y, drop.h);
      image.setPosition(px, py - lift).setDepth(depth);
      shadow
        .setPosition(px + 1, py - 1)
        .setDepth(depth - 0.0005)
        .setAlpha(this.shadowLook.alpha);
      image.setAlpha(drop.blink && Math.floor(timeMs / 150) % 2 === 0 ? 0.3 : 1);
    }
  }

  /** Plays a baked effect once, its anchor at a point of the picture, over the world. */
  /** A pod opened (6.8): a show is drawn where it opened, standing on the ground there. */
  private podShow(outcome: string, x: number, y: number): void {
    const effect = content.podOutcomes.find((one) => one.id === outcome)?.effect;
    if (!this.link || effect?.kind !== "show") return;
    const { grid } = this.link.mirror;
    const [cx, cy] = [Math.floor(x), Math.floor(y)];
    let z = ZONE_LAYERS - 1;
    while (z > 0 && !lookups.blockTable.defOf(blockAt(grid, cx, cy, z))?.solid) z--;
    this.playEffect(effect.fx, x * TILE, topPy(y, z), undefined, effect.sec * 1000);
  }

  /**
   * A short spray from each sprinkler in view that `due` picks (D-064): a drop
   * arcs from its head to the middle of every tile it waters and splashes there.
   * Nothing to do with the rules: the host waters whether anyone looks or not.
   */
  private sprinklers(due: (seed: number) => boolean): void {
    if (!this.link || !this.textures.get(ATLAS).has(SPRAY_DROP)) return;
    const view = this.viewRect();
    for (const entity of this.link.mirror.tileEntities.values()) {
      const sprinkler = componentOf(lookups.tileEntityDef(entity.def), "sprinkler");
      if (!sprinkler) continue;
      const px = entity.x * TILE + TILE / 2;
      const floor = topPy(entity.y, entity.z) + LAYER;
      const inView =
        px > view.left - TILE &&
        px < view.left + view.width + TILE &&
        floor > view.top - TILE &&
        floor < view.top + view.height + TILE * 2;
      if (!inView || !due(entity.x * 31 + entity.y * 977 + entity.z)) continue;
      for (const { dx, dy } of sprayOffsets(sprinkler.area)) {
        const image = this.add.image(px, floor, ATLAS, SPRAY_DROP).setDepth(1e6 - 2);
        this.effects.push({
          image,
          sprite: SPRAY_DROP,
          startMs: this.frameAtMs,
          // Kept until it lands, then it splashes.
          untilMs: this.frameAtMs + SPRAY.lifeMs * 4,
          arc: {
            px,
            py: floor - SPRAY_HEAD_PX,
            tx: px + dx * TILE,
            ty: topPy(entity.y + dy, entity.z) + LAYER + TILE / 2,
          },
        });
      }
    }
  }

  /**
   * A cross sprouted, a district formed or a museum set completed (v0.8,
   * 10.3): its set piece over the cell, or at our feet for a museum set.
   */
  private moment({ x, y, z, ring }: GameEvents["world:moment"]) {
    const body = this.prediction?.body;
    const feet = body ? worldToPixel(body.x, body.y, body.h) : null;
    const px = ring === "museum" ? (feet?.px ?? 0) : (x + 0.5) * TILE;
    const py = ring === "museum" ? (feet?.py ?? 0) : topPy(y, z);
    if (ring === "museum" && !feet) return;
    const piece =
      ring === "petal"
        ? "fx.species_bred"
        : ring === "glow"
          ? "fx.district_formed"
          : "fx.museum_set";
    if (this.setPiece(piece, px, py)) return;
    this.playEffect("fx.shock", px, py)?.setScale(burstScale(1));
    const glint = ring === "petal" ? "fx.mote.petal" : GLINT;
    this.particleRing(glint, px, py - TILE / 2, Math.round(this.frameAtMs), 40);
  }

  private puff(x: number, y: number): void {
    if (!this.link) return;
    const { px, py, depth } = this.groundPoint(x, y);
    this.playEffect("fx.puff", px, py, undefined, undefined, depth);
  }

  /**
   * Plays an owed set piece (v0.9 row 6) standing on a point, with its foot
   * on the ground there. False when it is not in the atlas, so a caller can
   * fall back to what stood in before.
   */
  /** Our own counts for the moments of v0.9 (10.4, D-371), as last seen. */
  private selfCounts: SelfCounts | undefined;

  /** A trace, an attunement, a glyph, a familiar or a golem of our own plays its set piece. */
  private selfCountsChanged(): void {
    const mirror = this.link.mirror;
    const self = this.self?.latest.profileId;
    if (!self) return;
    const now: SelfCounts = {
      traced: mirror.stars.traced.length,
      attuned: mirror.stars.attuned ?? null,
      glyphs: mirror.spells.glyphs.length,
      bound: mirror.familiars.bound.length,
      golems: mirror.golems.filter((one) => one.by === self).length,
    };
    const pieces = selfSetPieces(this.selfCounts, now);
    this.selfCounts = now;
    const body = this.prediction?.body;
    if (!body) return;
    const { px, py } = worldToPixel(body.x, body.y, body.h);
    for (const piece of pieces) this.setPiece(piece, px, py);
  }

  /** The last fixture look of each Starwatch piece with a moment of its own (D-371). */
  private readonly starLooks = new Map<string, string | null>();

  private setPiece(sprite: string, px: number, py: number): boolean {
    if (!this.textures.get(ATLAS).has(`${sprite}#0`)) return false;
    this.playEffect(sprite, px, py);
    return true;
  }

  /** A queen crowned in an apiary, or a workshop's first ledger written (v0.8, 10.3). */
  private pieceMark(
    key: string,
    entity: PublicTileEntity | undefined,
    def: ReturnType<typeof lookups.tileEntityDef>,
  ) {
    const state = entity?.state;
    if (!entity || !state || (!state.workshop && !state.font && !def?.tags?.includes("apiary"))) {
      this.pieceMarks.delete(key);
      return;
    }
    const now = {
      queen: state.hive !== undefined,
      ledger: state.workshop?.ledger !== undefined,
      tier: state.font?.tier ?? 0,
      vt: state.font?.vt ?? 0,
    };
    const before = this.pieceMarks.get(key);
    this.pieceMarks.set(key, now);
    if (!before) return;
    const at = this.nectarPoint(entity);
    if (now.queen && !before.queen) this.setPiece("fx.queen_crowned", at.x, at.y);
    if (now.ledger && !before.ledger) this.setPiece("fx.workshop_open", at.x, at.y);
    // A Font's ring standing, and a heart or a bucket of sap given to it (v0.9, 10.4).
    if (now.tier > before.tier) this.setPiece("fx.font_tier", at.x, at.y);
    else if (now.vt - before.vt >= balance.vitality.heart) {
      this.setPiece("fx.vitality_give", at.x, at.y);
    }
  }

  /** A rite begun at its Master Stone (v0.9, 10.4); the rites we knew at a join are no news. */
  private riteMoments(): void {
    const now = new Set(
      this.link.mirror.rites
        .filter((one) => one.zoneId === this.link.mirror.zoneId)
        .map((one) => cellKey(one.x, one.y, one.z)),
    );
    const before = this.ritesKnown;
    this.ritesKnown = now;
    this.patternGhostsDrawn = null;
    if (!before) return;
    for (const key of now) {
      if (before.has(key)) continue;
      const entity = this.link.mirror.tileEntities.get(key);
      if (!entity) continue;
      const at = this.nectarPoint(entity);
      this.setPiece("fx.rite_begin", at.x, at.y);
    }
  }

  private playEffect(
    sprite: string,
    px: number,
    py: number,
    hold?: number,
    lastsMs?: number,
    /** Its place in the drawing order: over everything when left out. */
    depth = 1e6 - 2,
  ): Phaser.GameObjects.Image | null {
    // The effects setting and less motion (D-316): off plays nothing, still
    // shows the effect's brightest frame for a moment.
    const mode = effectMode(effectsLevel(), !swayAllowed());
    if (mode === "none" && hold === undefined) return null;
    const first = effectFrame(sprite, 0);
    if (!first || !this.textures.get(ATLAS).has(first)) return null;
    // At most fx.max alive: the oldest one-shots make way.
    const gone = new Set(
      overCap(
        this.effects.map((effect) => ({
          startMs: effect.startMs,
          keep: Boolean(effect.move ?? effect.shot ?? effect.hold !== undefined),
        })),
        effectCap(lightingLevel()),
      ),
    );
    if (gone.size > 0) {
      this.effects = this.effects.filter((effect, index) => {
        if (!gone.has(index)) return true;
        this.releaseEffectImage(effect.image);
        return false;
      });
    }
    const origin = spriteOrigin(sprite);
    const still = mode === "still" && hold === undefined ? stillFrame(sprite) : undefined;
    const image = this.effectImage(Math.round(px), Math.round(py), still ?? first)
      .setOrigin(origin.x, origin.y)
      .setDepth(depth);
    this.effects.push({
      image,
      sprite,
      startMs: this.frameAtMs,
      ...(hold === undefined ? {} : { hold }),
      ...(still === undefined ? {} : { still }),
      ...(lastsMs === undefined && still === undefined
        ? {}
        : { untilMs: this.frameAtMs + (lastsMs ?? STILL_MS) }),
    });
    return image;
  }

  /** An image for an effect, from the pool when one is free (D-316). */
  private effectImage(px: number, py: number, frame: string): Phaser.GameObjects.Image {
    const pooled = this.effectPool.pop();
    if (!pooled) return this.add.image(px, py, ATLAS, frame);
    return pooled
      .setTexture(ATLAS, frame)
      .setPosition(px, py)
      .setRotation(0)
      .setScale(1)
      .setAlpha(1)
      .setFlip(false, false)
      .setVisible(true)
      .setActive(true);
  }

  /** Puts an effect's image back in the pool, or lets it go when the pool is full. */
  private releaseEffectImage(image: Phaser.GameObjects.Image): void {
    if (this.effectPool.length >= EFFECT_POOL) {
      image.destroy();
      return;
    }
    this.effectPool.push(image.setVisible(false).setActive(false));
  }

  /**
   * How an attack looks (D-159): a swing in front of whoever fired, a shot
   * flying to where it aimed, a burst on the ground, and a spark on every hit.
   * Drawing only, from what the host sent.
   */
  private fightEffect(message: FightMessage): void {
    if (message.type === "fired") {
      const { x, y, tx, ty, weapon, attack } = message.payload;
      const def = lookups.weapon(weapon);
      const pattern = def?.attacks[attack]?.pattern;
      const kind = pattern ? swingKind(pattern) : null;
      const from = this.groundPoint(x, y);
      const who = { profileId: message.payload.profileId, villager: message.payload.villager };
      this.showWeapon(who, weapon, tx - x, ty - y, from);
      // Where the attack leaves, its cast in its element (D-337): power laid
      // on the ground shows where it lands, the rest at the fighter.
      const cast = def ? castSprite(def, attack) : null;
      if (cast && pattern) {
        const grounded = pattern === "zone" || pattern === "strike";
        const at = grounded ? this.groundPoint(tx, ty) : from;
        const onFeet = grounded || ["aura", "summon", "heal", "shield"].includes(pattern);
        this.playEffect(
          cast,
          at.px,
          onFeet ? at.py : at.py - TILE / 2,
          undefined,
          undefined,
          at.depth,
        );
      }
      const lasting = pattern ? lastingLook(pattern) : null;
      if (lasting && def) this.showLasting(lasting, who, def.attacks[attack], tx, ty, from);
      if (kind === "slash") {
        const dist = Math.hypot(tx - x, ty - y) || 1;
        const { sprite, turns } = slashLook(tx - x, ty - y);
        this.playEffect(
          sprite,
          from.px + ((tx - x) / dist) * SWING_REACH_PX,
          from.py - TILE / 2 + ((ty - y) / dist) * SWING_REACH_PX,
          undefined,
          undefined,
          from.depth,
        )?.setRotation((turns * Math.PI) / 2);
      } else if (kind === "shot") {
        if (!this.textures.get(ATLAS).has(BOLT)) return;
        const to = this.groundPoint(tx, ty);
        const flightMs = shotFlightMs(Math.hypot(tx - x, ty - y));
        const image = this.add
          .image(from.px, from.py - TILE / 2, ATLAS, BOLT)
          .setDepth(from.depth)
          .setRotation(Math.atan2(to.py - from.py, to.px - from.px));
        this.effects.push({
          image,
          sprite: BOLT,
          startMs: this.frameAtMs,
          untilMs: this.frameAtMs + flightMs,
          shot: {
            px: from.px,
            py: from.py - TILE / 2,
            tx: to.px,
            ty: to.py - TILE / 2,
            flightMs,
            over: { x, y, tx, ty },
            lands: "fx.hit_spark",
            depth: to.depth,
          },
        });
      } else if (kind === "burst") {
        const to = this.groundPoint(tx, ty);
        this.playEffect("fx.shock", to.px, to.py, undefined, undefined, to.depth);
      }
      return;
    }
    if (message.type === "hit") {
      const { x, y, amount, heal, from: source } = message.payload;
      if (source && amount > 0) {
        this.summonShot(source, x, y);
        return;
      }
      const { px, py, depth } = this.groundPoint(x, y);
      // A heal rises green from the feet of whoever it reached (issue #181),
      // a blow takes its weapon's look in its element (D-337), a shield's
      // block flashes on the guard.
      const spark = hitSprite(message.payload, (id) => lookups.weapon(id)) ?? (heal ? HEAL : null);
      if (spark) {
        this.playEffect(spark, px, heal ? py : py - TILE / 2, undefined, undefined, depth);
      }
    }
  }

  /**
   * What is on each player (issue #182): its statuses' icons bob beside them,
   * and now and then one drifts up from them. Friends' show as ours do. Still
   * for anyone who asked for less motion.
   */
  private drawStatusMarks(timeMs: number): void {
    const still = !swayAllowed();
    const seen = new Set<string>();
    const mark = (key: string, view: CharacterView, statuses: readonly string[]) => {
      // Each status's loop on the body (D-337).
      this.statusLoops?.draw(key, statuses, view.feet(), timeMs);
      const icons = statuses
        .map((id) => lookups.status(id)?.icon)
        .filter((icon): icon is string => !!icon && this.textures.get(ATLAS).has(icon));
      if (icons.length === 0) return;
      seen.add(key);
      let marks = this.statusMarks.get(key);
      if (!marks) {
        marks = { images: [], lastDriftMs: timeMs };
        this.statusMarks.set(key, marks);
      }
      while (marks.images.length > icons.length) marks.images.pop()?.destroy();
      const feet = view.feet();
      icons.forEach((icon, index) => {
        const image = marks.images[index] ?? this.add.image(0, 0, ATLAS, icon);
        marks.images[index] = image;
        const bob = still ? 0 : Math.round(Math.sin(timeMs / 280 + index * 1.7));
        image
          .setFrame(icon)
          .setPosition(
            feet.px + STATUS_SIDE_PX + index * STATUS_STEP_PX,
            feet.py - STATUS_UP_PX + bob,
          )
          .setDepth(feet.depth + 0.0006);
      });
      if (still || timeMs - marks.lastDriftMs < STATUS_DRIFT_MS) return;
      marks.lastDriftMs = timeMs;
      const icon = icons[Math.floor(timeMs / STATUS_DRIFT_MS) % icons.length];
      if (!icon) return;
      const image = this.add.image(feet.px, feet.py - TILE, ATLAS, icon).setAlpha(0.8);
      this.effects.push({
        image,
        sprite: icon,
        startMs: timeMs,
        untilMs: timeMs + STATUS_DRIFT_LIFE_MS,
        move: (age) => {
          const now = view.feet();
          image.setAlpha(0.8 * (1 - age / STATUS_DRIFT_LIFE_MS));
          return {
            px: now.px - 4,
            py: now.py - TILE - (age / STATUS_DRIFT_LIFE_MS) * 10,
            depth: now.depth + 0.0006,
          };
        },
      });
    };
    if (this.self) mark(this.link.sessionId, this.self.view, this.self.latest.statuses ?? []);
    for (const [sessionId, other] of this.others)
      mark(sessionId, other.view, other.latest.statuses ?? []);
    const holders = new Set<string>();
    if (this.self) holders.add(this.link.sessionId);
    for (const sessionId of this.others.keys()) holders.add(sessionId);
    this.statusLoops?.sweep(holders);
    for (const [key, marks] of this.statusMarks) {
      if (seen.has(key)) continue;
      for (const image of marks.images) image.destroy();
      this.statusMarks.delete(key);
    }
  }

  /** Where a fighter's feet are drawn now: a player or a companion, else where it fired from. */
  private fighterFeet(
    who: { profileId: string; villager: string | null },
    fallback: { px: number; py: number; depth: number },
  ): { px: number; py: number; depth: number } {
    if (who.villager !== null) return this.villagers.get(who.villager)?.view.feet() ?? fallback;
    if (this.self && who.profileId === this.self.latest.profileId) return this.self.view.feet();
    for (const other of this.others.values()) {
      if (other.latest.profileId === who.profileId) return other.view.feet();
    }
    return fallback;
  }

  /**
   * The weapon itself in its holder's hand as it attacks (issue #170): its
   * item's sprite, moved by the engine. A companion's signature weapon has no
   * item, so it shows the first of its class.
   */
  private showWeapon(
    who: { profileId: string; villager: string | null },
    weapon: string,
    dx: number,
    dy: number,
    from: { px: number; py: number; depth: number },
  ): void {
    const cls = lookups.weapon(weapon)?.class;
    if (!cls) return;
    const sprite = weaponSprite(weapon, cls);
    if (!sprite || !this.textures.get(ATLAS).has(sprite)) return;
    const still = !swayAllowed();
    const image = this.add.image(from.px, from.py, ATLAS, sprite).setDepth(from.depth + 0.0004);
    this.effects.push({
      image,
      sprite,
      startMs: this.frameAtMs,
      untilMs: this.frameAtMs + WEAPON_SHOW_MS,
      move: (age) => {
        const pose = weaponPose(cls, dx, dy, age, still);
        if (!pose) return null;
        const feet = this.fighterFeet(who, from);
        image.setFlipX(pose.flip);
        return {
          px: feet.px + pose.x,
          py: feet.py - TILE / 2 + pose.y,
          depth: feet.depth + (pose.y < 0 ? -0.0004 : 0.0004),
        };
      },
    });
  }

  /**
   * What stays a while after it is cast (issue #181): a summoned flower where
   * it was planted, leaves circling their holder, a bubble round them.
   */
  private showLasting(
    look: "summon" | "orbit" | "shield",
    who: { profileId: string; villager: string | null },
    attack:
      | {
          sec?: number | undefined;
          count?: number | undefined;
          radius?: number | undefined;
          shot?: string | undefined;
        }
      | undefined,
    tx: number,
    ty: number,
    from: { px: number; py: number; depth: number },
  ): void {
    const lastsMs = (attack?.sec ?? 3) * 1000;
    const still = !swayAllowed();
    const add = (sprite: string, move: NonNullable<EffectView["move"]>): void => {
      if (!this.textures.get(ATLAS).has(sprite)) return;
      const origin = spriteOrigin(sprite);
      const image = this.add.image(from.px, from.py, ATLAS, sprite).setOrigin(origin.x, origin.y);
      this.effects.push({
        image,
        sprite,
        startMs: this.frameAtMs,
        untilMs: this.frameAtMs + lastsMs,
        move,
      });
    };
    if (look === "summon") {
      const at = this.groundPoint(tx, ty);
      // It opens up each time it shoots (issue #242), which the host's hits tell.
      const summon = {
        x: tx,
        y: ty,
        shot: attack?.shot ?? POLLEN,
        firedMs: -1e9,
        untilMs: this.frameAtMs + lastsMs,
      };
      this.summons = [...this.summons.filter((one) => one.untilMs > this.frameAtMs), summon];
      add(SUMMON, () => ({ ...at, scaleY: turretRecoil(this.frameAtMs - summon.firedMs, still) }));
      return;
    }
    if (look === "shield") {
      add(SHIELD, () => {
        const feet = this.fighterFeet(who, from);
        return { px: feet.px, py: feet.py - TILE / 2, depth: feet.depth + 0.0004 };
      });
      return;
    }
    const count = attack?.count ?? 3;
    const radiusPx = Math.min(24, (attack?.radius ?? 1.5) * TILE);
    for (let leaf = 0; leaf < count; leaf++) {
      add(ORBIT, (age) => {
        const feet = this.fighterFeet(who, from);
        const spot = orbitSpots(count, radiusPx, age, still)[leaf] ?? { x: 0, y: 0 };
        return {
          px: feet.px + spot.x,
          py: feet.py - TILE / 2 + spot.y,
          depth: feet.depth + (spot.y < 0 ? -0.0004 : 0.0004),
        };
      });
    }
  }

  /**
   * A summon shoots (issue #242): it opens up, and its shot flies from it to
   * what it hit, with the spark when it lands.
   */
  private summonShot(source: { x: number; y: number }, x: number, y: number): void {
    const summon = this.summons
      .filter((one) => one.untilMs > this.frameAtMs)
      .sort(
        (a, b) =>
          Math.hypot(a.x - source.x, a.y - source.y) - Math.hypot(b.x - source.x, b.y - source.y),
      )[0];
    const near = summon && Math.hypot(summon.x - source.x, summon.y - source.y) <= 1;
    if (near) summon.firedMs = this.frameAtMs;
    const wanted = near ? summon.shot : POLLEN;
    const sprite = this.textures.get(ATLAS).has(firstFrame(wanted)) ? wanted : POLLEN;
    const from = this.groundPoint(source.x, source.y);
    const to = this.groundPoint(x, y);
    if (!this.textures.get(ATLAS).has(firstFrame(sprite))) {
      this.playEffect("fx.hit_spark", to.px, to.py - TILE / 2, undefined, undefined, to.depth);
      return;
    }
    // From the flower's head, not its pot.
    const head = TILE * 0.75;
    const image = this.add
      .image(from.px, from.py - head, ATLAS, firstFrame(sprite))
      .setDepth(from.depth);
    this.effects.push({
      image,
      sprite,
      startMs: this.frameAtMs,
      untilMs: this.frameAtMs + shotFlightMs(Math.hypot(x - source.x, y - source.y)),
      shot: {
        px: from.px,
        py: from.py - head,
        tx: to.px,
        ty: to.py - TILE / 2,
        flightMs: shotFlightMs(Math.hypot(x - source.x, y - source.y)),
        over: { x: source.x, y: source.y, tx: x, ty: y },
        spin: true,
        lands: "fx.hit_spark",
        depth: to.depth,
      },
    });
  }

  /** A creature's attack lands: a shockwave the size of its ring. */
  private landed(px: number, py: number, radiusPx: number): void {
    this.playEffect("fx.shock", px, py)?.setScale(burstScale(radiusPx / TILE));
  }

  /**
   * A block broken shows its family's burst, a block set down a puff (v0.9
   * row 3). A change of many cells at once (a plot rising, a map built) is
   * not a hand at work and shows nothing.
   */
  private blockMoments(
    cells: readonly CellRef[],
    swaps: readonly { was: string | null; now: string | null }[] | undefined,
  ): void {
    if (!swaps || cells.length > BLOCK_MOMENTS_MAX) return;
    cells.forEach((cell, i) => {
      const swap = swaps[i];
      if (!swap || swap.was === swap.now) return;
      const sprite = swap.now === null ? (swap.was ? breakSprite(swap.was) : null) : placeSprite();
      if (!sprite) return;
      const px = (cell.x + 0.5) * TILE;
      const py = topPy(cell.y + 0.5, cell.z) + TILE / 2;
      this.playEffect(
        sprite,
        px,
        py,
        undefined,
        undefined,
        effectDepth(cell.y + 0.5, 2 * (cell.z + 1)),
      );
    });
  }

  /** A footstep for each walker as they put a foot down, in the ground they walk on (row 3). */
  private footsteps(): void {
    const seen = new Set<string>();
    const step = (key: string, x: number, y: number, h: number): void => {
      seen.add(key);
      if (!this.steps.walked(key, x, y)) return;
      const ground = this.groundUnderFeet(x, y, h);
      const sprite = ground ? stepSprite(ground) : null;
      if (!sprite) return;
      const { px, py } = worldToPixel(x, y, h);
      this.playEffect(sprite, px, py, undefined, undefined, effectDepth(y, h) - 0.0005);
    };
    const body = this.prediction?.body;
    if (body && this.self && body.fallMs <= 0 && !body.dodge && !body.glide && !body.slide) {
      step(this.self.latest.profileId, body.x, body.y, body.h);
    }
    for (const other of this.others.values()) {
      if (PLAYER_ACTIONS[other.latest.action] !== "walk") continue;
      const at = other.track.at(this.time.now);
      step(other.latest.profileId, at.x, at.y, at.h);
    }
    this.steps.keep(seen);
  }

  /** The block a body stands on, or the water it wades in. */
  private groundUnderFeet(x: number, y: number, h: number): string | null {
    const { grid } = this.link.mirror;
    const { blockTable } = lookups;
    const cx = Math.floor(x);
    const cy = Math.floor(y);
    const z = Math.floor(h / 2);
    const at = blockTable.defOf(blockAt(grid, cx, cy, z));
    if (at?.shape === "liquid") return at.id;
    return blockTable.idOf(blockAt(grid, cx, cy, z - 1)) ?? null;
  }

  /** The highest block of a column that is not a roof or a canopy over open room, and its layer. */
  private topOf(x: number, y: number): { id: string; z: number } | null {
    const { grid } = this.link.mirror;
    const { blockTable } = lookups;
    for (let z = ZONE_LAYERS - 1; z >= 0; z--) {
      const number = blockAt(grid, x, y, z);
      if (!number) continue;
      if (overhead(grid, x, y, z)) continue;
      const id = blockTable.idOf(number);
      return id ? { id, z } : null;
    }
    return null;
  }

  /** The view in whole tiles, a tile wider each way so effects come in from the edges. */
  private tileView(): TileView {
    const view = this.viewRect();
    return {
      x0: Math.floor(view.left / TILE) - 1,
      y0: Math.floor(view.top / TILE) - 1,
      x1: Math.ceil((view.left + view.width) / TILE) + 1,
      y1: Math.ceil((view.top + view.height) / TILE) + 3,
    };
  }

  /**
   * Blocks at rest, now and then (row 3): every slot of time a few columns
   * of the view are picked by a hash, and each whose top has an ambient
   * shows it once. Halved on low lighting.
   */
  private drawAmbient(timeMs: number): void {
    const slot = Math.floor(timeMs / AMBIENT_SLOT_MS);
    if (slot === this.ambientSlot) return;
    this.ambientSlot = slot;
    const view = this.tileView();
    if (slot % MACHINE_EVERY_SLOTS === 0) this.machinesAtWork(view);
    this.skyLanterns(view, slot);
    const area = (view.x1 - view.x0 + 1) * (view.y1 - view.y0 + 1);
    const low = lightingLevel() === "low";
    const count = Math.max(1, Math.round((area / AMBIENT_AREA) * (low ? 0.5 : 1)));
    const { grid } = this.link.mirror;
    for (const pick of ambientPicks(view, slot, count)) {
      const top = this.topOf(pick.x, pick.y);
      const ambient = top ? ambientOf(top.id) : null;
      if (!top || !ambient) continue;
      const px = (pick.x + 0.5) * TILE;
      let py = topPy(pick.y + 0.5, top.z) + TILE / 2;
      let sprite = ambient.sprite;
      // Water with nothing in front of it drips over its edge, else it ripples.
      if (ambient.ambient === "ripple" && !blockAt(grid, pick.x, pick.y + 1, top.z)) {
        const drip = dripSprite();
        if (drip) {
          sprite = drip;
          py = topPy(pick.y + 1, top.z) + TILE / 2;
        }
      }
      this.playEffect(
        sprite,
        px,
        py,
        undefined,
        undefined,
        effectDepth(pick.y + 0.5, 2 * (top.z + 1)) + 0.0005,
      );
    }
  }

  /**
   * Starfall's lantern release (v0.9, 5.10): through the festival's lantern
   * hour, a glint drifts up from a column of the view each slot. Drawing only.
   */
  private skyLanterns(view: TileView, slot: number): void {
    const snapshot = this.link.snapshot();
    const id = this.link.mirror.festival?.id;
    const def: FestivalDef | undefined = id
      ? content.festivals.find((one) => one.id === id)
      : undefined;
    if (!def?.lanterns || !snapshot?.sky || !swayAllowed()) return;
    const hour = Math.floor(balance.time.dayStartHour + snapshot.sky.minute / 60);
    if (hour !== def.lanterns) return;
    for (const pick of ambientPicks(view, slot + 7919, 2)) {
      const top = this.topOf(pick.x, pick.y);
      if (!top) continue;
      const px = (pick.x + 0.5) * TILE;
      const py = topPy(pick.y + 0.5, top.z);
      const image = this.playEffect("fx.glint", px, py);
      if (image) this.tweens.add({ targets: image, y: py - 8 * TILE, duration: 2400 });
    }
  }

  /** Machines at work in view show their loop now and then (row 4), a few at a time. */
  private machinesAtWork(view: TileView): void {
    let shown = 0;
    for (const [key, working] of this.machineWork) {
      if (!working || shown >= MACHINE_WORK_MAX) continue;
      const entity = this.link.mirror.tileEntities.get(key);
      if (!entity) continue;
      if (entity.x < view.x0 || entity.x > view.x1 || entity.y < view.y0 || entity.y > view.y1)
        continue;
      const sprite = machineWorkSprite(entity.def);
      if (!sprite) continue;
      const at = this.nectarPoint(entity);
      this.playEffect(
        sprite,
        at.x,
        at.y,
        undefined,
        undefined,
        effectDepth(entity.y + 0.5, 2 * (entity.z + 1)) + 0.001,
      );
      shown++;
    }
  }

  /** A moment of play at our own feet (row 4). */
  private selfEvent(event: EventEffect): void {
    const body = this.prediction?.body;
    const sprite = eventSprite(event);
    if (!body || !sprite) return;
    const { px, py } = worldToPixel(body.x, body.y, body.h);
    const ground = event === "wave" || event === "voyage" || event === "landed";
    this.playEffect(
      sprite,
      px,
      py,
      undefined,
      undefined,
      ground ? effectDepth(body.y, body.h) - 0.001 : undefined,
    );
  }

  /** Moments read from the mirror's views changing: festivals, minigames, the Eddy, voyages (row 4). */
  private eventMoments(change: MirrorChange): void {
    const { mirror } = this.link;
    switch (change.kind) {
      case "festivalResult":
        this.selfEvent("festival");
        return;
      case "minigame":
        if (mirror.minigame?.state === "done") this.selfEvent("minigame");
        return;
      case "eddy": {
        const eddy = mirror.eddy;
        const seen = this.eddySeen;
        this.eddySeen = eddy ? { wave: eddy.wave, picked: eddy.picked.length } : null;
        if (!eddy || !seen) return;
        if (eddy.wave > seen.wave) this.selfEvent("wave");
        if (eddy.picked.length > seen.picked) this.selfEvent("boon");
        return;
      }
      case "voyage": {
        const sailing = mirror.voyage !== null;
        if (sailing && !this.voyageSeen) this.selfEvent("voyage");
        this.voyageSeen = sailing;
        return;
      }
      case "landed":
        this.selfEvent("landed");
        return;
      default:
        return;
    }
  }

  /**
   * Weather settling on tops (call 46, D-335): puddles in rain, frost on a
   * clear cold night, on the same cells every time. Drawing only, and dropped
   * on low lighting.
   */
  private drawWeatherMarks(timeMs: number): void {
    const sky = this.link.snapshot()?.sky ?? FIRST_SKY;
    const raining = lookups.weather(sky.weather)?.wetsFarmland === true;
    const night = darkness(ambientAt(sky.minute, raining)) > NIGHT_DARKNESS;
    const season = this.seasonNow();
    const frost = frosty(season, raining, night);
    const share = frost ? 1 : snowing(season, raining) ? 0 : this.rainShare;
    const sprite = weatherSprite(frost ? "frost" : "puddle");
    const off = lightingLevel() === "low" || effectsLevel() === "off" || share <= 0 || !sprite;
    const cells = off ? [] : weatherCells(this.tileView(), frost ? 2 : 1);
    const { grid } = this.link.mirror;
    let used = 0;
    for (const cell of cells) {
      if (used >= WEATHER_MARKS_MAX || !sprite) break;
      const top = this.topOf(cell.x, cell.y);
      const def = top ? lookups.blockTable.defOf(blockAt(grid, cell.x, cell.y, top.z)) : undefined;
      if (!top || !def?.walkableTop || def.shape !== "cube") continue;
      let mark = this.weatherMarks[used];
      if (!mark) {
        mark = this.add.image(0, 0, ATLAS, firstFrame(sprite));
        this.weatherMarks.push(mark);
      }
      used++;
      const origin = spriteOrigin(sprite);
      const still = !swayAllowed() || effectsLevel() === "reduced";
      const frame = still
        ? stillFrame(sprite)
        : loopFrame(sprite, timeMs + (hashCell(cell.x, cell.y) % 4000));
      mark
        .setFrame(frame)
        .setOrigin(origin.x, origin.y)
        .setPosition((cell.x + 0.5) * TILE, topPy(cell.y + 0.5, top.z) + TILE / 2)
        .setDepth(effectDepth(cell.y + 0.5, 2 * (top.z + 1)) - 0.002)
        .setAlpha(0.85 * share)
        .setVisible(true);
    }
    for (let i = used; i < this.weatherMarks.length; i++) this.weatherMarks[i]?.setVisible(false);
  }

  /** Dust puffs behind our own roll while it lasts (6.8). */
  private rollDust(): void {
    const body = this.prediction?.body;
    if (!body || (body.dodge?.ms ?? 0) <= 0) {
      this.lastRollPuffMs = -1e9;
      return;
    }
    if (this.frameAtMs - this.lastRollPuffMs < ROLL_PUFF_MS) return;
    this.lastRollPuffMs = this.frameAtMs;
    // At our own feet, never on a roof over us (issue #186).
    const { px, py } = worldToPixel(body.x, body.y, body.h);
    this.playEffect("fx.puff", px, py, undefined, undefined, effectDepth(body.y, body.h));
  }

  /**
   * A calling's moment around our own feet (v0.7, 10.3, D-246): engine glints
   * in a ring and the shockwave, standing in for the calling set pieces until
   * they are baked. With less motion asked for, only the still shockwave.
   */
  private callingMoment(moment: CallingMoment): void {
    const body = this.prediction?.body;
    if (!body) return;
    const { px, py } = worldToPixel(body.x, body.y, body.h);
    const big =
      moment.kind === "awaken" ||
      moment.kind === "capstone" ||
      (moment.kind === "rankUp" && moment.rank >= balance.callings.maxRank);
    // A calling taken up and a capstone used have their own set pieces (v0.7, 10.3).
    const key = moment.calling.replace("calling.", "");
    const piece =
      moment.kind === "awaken"
        ? `fx.calling_awaken_${key}`
        : moment.kind === "capstone"
          ? `fx.capstone_burst_${key}`
          : "";
    if (piece && this.setPiece(piece, px, py)) return;
    if (moment.kind !== "ready") {
      this.playEffect("fx.shock", px, py - TILE / 2)?.setScale(burstScale(big ? 2 : 1));
    }
    if (!swayAllowed() || !this.textures.get(ATLAS).has(`${GLINT}#0`)) return;
    const seed = Math.round(this.frameAtMs);
    const speeds = moment.kind === "ready" ? [30] : big ? [48, 80] : [56];
    for (const speed of speeds) {
      for (const { vx, vy } of callingRing(seed + speed, speed)) {
        const at = { px, py: py - TILE / 2 };
        const image = this.add.image(at.px, at.py, ATLAS, `${GLINT}#0`).setDepth(1e6 - 2);
        this.effects.push({
          image,
          sprite: GLINT,
          startMs: this.frameAtMs,
          fly: { ...at, vx, vy },
        });
      }
    }
  }

  /** A few glints fly out from where something was picked up (D-064). */
  private glint(px: number, py: number, seed: number): void {
    if (!this.textures.get(ATLAS).has(`${GLINT}#0`)) return;
    for (const { vx, vy } of glintBurst(seed)) {
      const image = this.add.image(px, py, ATLAS, `${GLINT}#0`).setDepth(1e6 - 2);
      this.effects.push({ image, sprite: GLINT, startMs: this.frameAtMs, fly: { px, py, vx, vy } });
    }
  }

  /** The part of the world this camera shows, in world pixels. */
  private viewRect(): View {
    const camera = this.cameras.main;
    const width = camera.width / camera.zoom;
    const height = camera.height / camera.zoom;
    return {
      left: camera.scrollX + (camera.width - width) / 2,
      top: camera.scrollY + (camera.height - height) / 2,
      width,
      height,
    };
  }

  /**
   * Rain on screen (D-064): drops falling across the whole view and small
   * splashes where they meet the ground. Engine particles: each one is a
   * plain function of the time, so there is nothing to keep but the sprites.
   */
  private drawRain(timeMs: number, deltaMs: number): void {
    const sky = this.link.snapshot()?.sky ?? FIRST_SKY;
    const raining = lookups.weather(sky.weather)?.wetsFarmland === true;
    const step = deltaMs / RAIN_FADE_MS;
    this.rainShare = Math.min(1, Math.max(0, this.rainShare + (raining ? step : -step)));
    const atlas = this.textures.get(ATLAS);
    if (this.rainShare === 0 || !atlas.has(RAIN_DROP)) {
      for (const drop of this.rainDrops) drop.setVisible(false);
      for (const splash of this.rainSplashes) splash.image.setVisible(false);
      return;
    }

    const view = this.viewRect();
    const low = lightingLevel() === "low";
    const drops = Math.round(countFor(view, RAIN.per320x180, low) * this.rainShare);
    while (this.rainDrops.length < drops) {
      this.rainDrops.push(
        this.add
          .image(0, 0, ATLAS, RAIN_DROP)
          .setDepth(1e6 - 3)
          .setAlpha(0.8),
      );
    }
    // Winter rain is drawn as snow (call 46): flakes falling slower and swaying.
    const flake = weatherSprite("flake");
    const snow =
      snowing(this.seasonNow(), raining) && flake !== null && atlas.has(firstFrame(flake));
    this.rainDrops.forEach((drop, i) => {
      drop.setVisible(i < drops);
      if (i >= drops) return;
      if (snow && flake) {
        const { px, py } = rainDrop(i, timeMs * SNOW_SLOW, view);
        const frame = swayAllowed() ? loopFrame(flake, timeMs + i * 97) : stillFrame(flake);
        if (drop.frame.name !== frame) drop.setFrame(frame);
        drop.setPosition(px + Math.round(Math.sin(timeMs / 700 + i) * 2), py);
      } else {
        if (drop.frame.name !== RAIN_DROP) drop.setFrame(RAIN_DROP);
        const { px, py } = rainDrop(i, timeMs, view);
        drop.setPosition(px, py);
      }
    });

    const splashes = Math.round(countFor(view, RAIN.splashesPer320x180, low) * this.rainShare);
    while (this.rainSplashes.length < splashes) {
      const image = this.add.image(0, 0, ATLAS, `${RAIN_SPLASH}#0`).setDepth(1e6 - 3);
      this.rainSplashes.push({ image, turn: -1, onGround: false });
    }
    const { grid } = this.link.mirror;
    this.rainSplashes.forEach((splash, i) => {
      if (i >= splashes) return void splash.image.setVisible(false);
      const { px, py, ageMs, turn } = rainSplash(i, timeMs, view);
      if (turn !== splash.turn) {
        splash.turn = turn;
        // A drop lands on the top of something, never on a wall or in the open sky.
        splash.onGround = faceAt(grid, lookups.blockTable, px, py)?.kind === "top";
      }
      const frame = effectFrame(
        snow ? (weatherSprite("settle") ?? RAIN_SPLASH) : RAIN_SPLASH,
        ageMs,
      );
      splash.image.setVisible(splash.onGround && frame !== null);
      if (frame && splash.onGround) splash.image.setFrame(frame).setPosition(px, py);
    });
  }

  /**
   * The sky's bands (call 35): one more for each Blooming from the second,
   * laid over the view each frame, behind the drift and the islands.
   */
  private drawSky(): void {
    const { mirror } = this.link;
    const region = regionOfZone(mirror.zoneId, mirror.skyChart);
    // An island may have a sky of its own over its region's (Wisteria Reach, D-269).
    const place = placeOfZone(mirror.zoneId);
    const island =
      place?.kind === "island"
        ? (content.islands as readonly IslandDef[]).find((one) => one.id === place.id)
        : undefined;
    const ramp = island?.sky ?? content.regions.find((one) => one.id === region)?.sky ?? "sky";
    this.tellSky(ramp, mirror.blooms);
  }

  /** Tells the backdrop the hour, tonight's sky and where the camera is (row 5). */
  private tellSky(ramp: string, blooms: number): void {
    const sky = this.link.snapshot()?.sky ?? FIRST_SKY;
    if (this.tonight?.day !== sky.day) this.tonight = { day: sky.day, ...skyTonight(sky.day) };
    const camera = this.cameras.main;
    this.emit("world:sky", {
      hour: balance.time.dayStartHour + sky.minute / 60,
      day: sky.day,
      ramp,
      blooms,
      raining: lookups.weather(sky.weather)?.wetsFarmland === true,
      winter: this.seasonNow() === "season.winter",
      up: this.tonight.up,
      phase: this.tonight.phase,
      shower: this.tonight.shower,
      scrollX: camera.scrollX,
      scrollY: camera.scrollY,
    });
  }

  /**
   * How we walk and roll right now, from everything the host counts: what we
   * hold, the season and weather, what we wear, the statuses on us and the
   * item in hand.
   */
  private paceNow() {
    const { mirror } = this.link;
    const snapshot = this.link.snapshot();
    const sky = snapshot?.sky ?? FIRST_SKY;
    const me = snapshot?.players.find((one) => one.sessionId === this.link.sessionId);
    const ids = [
      ...mirror.modifiers.map((one) => one.id),
      ...(seasonOfDay(sky.day)?.modifiers ?? []),
      ...(lookups.weather(sky.weather)?.modifiers ?? []),
    ];
    return paceOf([
      ...ids.flatMap((id) => lookups.modifier(id)?.effects ?? []),
      ...mirror.accessories.flatMap((stack) =>
        stack ? (lookups.item(stack.item)?.accessory?.effects ?? []) : [],
      ),
      // Armor worn, and what a living piece has learned (v0.9, 5.2): skysilver's
      // quicker step and quick feet move the body as the host moves it.
      ...mirror.armor.flatMap((stack) =>
        stack
          ? [
              ...(lookups.item(stack.item)?.armor?.effects ?? []),
              ...(stack.inst && "living" in stack.inst ? livingEffects(stack.inst.living) : []),
            ]
          : [],
      ),
      ...(me?.statuses ?? []).flatMap((id) => lookups.status(id)?.effects ?? []),
      // What the held item gives while held (the glider, D-197).
      ...(lookups.item(mirror.inventory[mirror.selected]?.item ?? "")?.held?.effects ?? []),
      // The familiar beside us (v0.9, 5.5): the puffbun's roll, the frost hare's grip on ice.
      ...(mirror.familiars.active ? (familiarDef(mirror.familiars.active)?.effects ?? []) : []),
      // The active calling's perks (v0.7, 5.1): the Wayfarer's roll and glide.
      ...perkEffects(lookups, {
        active: mirror.callings.active,
        ranks: Object.fromEntries(mirror.callings.ranks.map((one) => [one.calling, one])),
      }),
    ]);
  }

  /**
   * The drift (11.4): a few small pieces floating in from the edge the
   * current comes from, behind the island. Engine particles, like the rain.
   */
  private drawDrift(timeMs: number): void {
    const sky = this.link.snapshot()?.sky ?? FIRST_SKY;
    const atlas = this.textures.get(ATLAS);
    if (!atlas.has(DRIFT.sprites[0])) return;
    const view = this.viewRect();
    const count = countFor(view, DRIFT.per320x180, lightingLevel() === "low");
    while (this.driftPieces.length < count) {
      this.driftPieces.push(this.add.image(0, 0, ATLAS, DRIFT.sprites[0]).setDepth(DRIFT_DEPTH));
    }
    // Nets catch faster on a windy day, and the drift they catch moves faster too.
    const faster = sky.weather === "weather.windy" ? balance.drift.windyFactor : 1;
    this.driftPieces.forEach((piece, i) => {
      piece.setVisible(i < count);
      if (i >= count) return;
      const { px, py, sprite } = driftPiece(i, timeMs, view, sky.current, faster);
      if (piece.frame.name !== sprite) piece.setFrame(sprite);
      piece.setPosition(px, py);
    });
  }

  /** A plot rose: what changes inside it (and its paths) in the next moment is its new ground. */
  private startRise(px: number, py: number): void {
    // Plots are counted in the world's own grid, then the window is turned.
    const { bounds } = this.rawLink.mirror;
    if (!bounds) return;
    const { size } = balance.plots;
    const { x, y } = plotOrigin(balance.plots, bounds, px, py);
    // The paths reach into the neighbors, so the window does too. Only new cells rise.
    const [ax, ay] = this.cellInView([x - size, y - size]);
    const [bx, by] = this.cellInView([x + 2 * size - 1, y + 2 * size - 1]);
    this.riseWindow = {
      x0: Math.min(ax, bx),
      y0: Math.min(ay, by),
      x1: Math.max(ax, bx),
      y1: Math.max(ay, by),
      untilMs: this.frameAtMs + RISE.windowMs,
    };
  }

  /** Cells that just filled inside a rising plot rise with it. */
  private markRising(cells: readonly CellRef[]): void {
    const window = this.riseWindow;
    if (!window) return;
    if (this.frameAtMs > window.untilMs) {
      this.riseWindow = null;
      return;
    }
    const { grid, tileEntities } = this.link.mirror;
    for (const { x, y, z } of cells) {
      if (x < window.x0 || x > window.x1 || y < window.y0 || y > window.y1) continue;
      const key = cellKey(x, y, z);
      if (blockAt(grid, x, y, z) !== 0 || tileEntities.has(key))
        this.risingCells.set(key, this.frameAtMs);
    }
  }

  /** Puts a strip's rising bobs where they are at this moment. */
  private raise(strip: Strip, timeMs: number): void {
    for (const riser of strip.risers) {
      const { dy, alpha } = riseAt(timeMs - riser.startMs);
      riser.bob.y = riser.py + dy;
      riser.bob.setAlpha(riser.alpha * alpha);
    }
  }

  private animateRising(timeMs: number): void {
    if (this.risingCells.size === 0) return;
    for (const strip of this.strips.values())
      if (strip.risers.length > 0) this.raise(strip, timeMs);
    let busy = false;
    for (const [key, startMs] of this.risingCells) {
      const age = timeMs - startMs;
      if (age < RISE.ms) busy = true;
      const view = this.entities.get(key);
      if (!view) continue;
      const [, y = 0, z = 0] = key.split(",").map(Number);
      const { dy, alpha } = riseAt(age);
      const py = floorPy(y, z) + dy;
      view.image.setY(py).setAlpha(alpha);
      view.mark?.setY(py - TILE - 2).setAlpha(alpha);
      view.shadow?.setY(py - 2).setAlpha(this.shadowLook.alpha * alpha);
    }
    if (busy) return;
    // All up: everything is where it belongs, and nothing needs to move any more.
    this.risingCells.clear();
    for (const strip of this.strips.values()) strip.risers = [];
  }

  private animateEffects(timeMs: number): void {
    if (this.effects.length === 0) return;
    const landed: { px: number; py: number; sprite: string; depth?: number }[] = [];
    this.effects = this.effects.filter((effect) => {
      const age = timeMs - effect.startMs;
      if (effect.shot) {
        const { tx, ty, flightMs, over } = effect.shot;
        const share = flightMs > 0 ? Math.min(1, age / flightMs) : 1;
        if (share >= 1) {
          this.releaseEffectImage(effect.image);
          landed.push({
            px: tx,
            py: ty + TILE / 2,
            sprite: effect.shot.lands ?? "fx.puff",
            ...(effect.shot.depth === undefined ? {} : { depth: effect.shot.depth }),
          });
          return false;
        }
        // The ground under it, every frame: a shot over a step rises with
        // it, and one under a canopy or behind a wall is covered by it.
        const under = this.groundPoint(
          over.x + (over.tx - over.x) * share,
          over.y + (over.ty - over.y) * share,
        );
        effect.image
          .setPosition(Math.round(under.px), Math.round(under.py - TILE / 2))
          .setDepth(under.depth);
        if (effect.shot.spin && swayAllowed()) {
          effect.image.setFrame(loopFrame(effect.sprite, age));
        }
        return true;
      }
      const frame =
        effect.still !== undefined
          ? timeMs < (effect.untilMs ?? 0)
            ? effect.still
            : null
          : effect.untilMs !== undefined
            ? timeMs < effect.untilMs
              ? effect.loops
                ? loopFrame(effect.sprite, age)
                : (effectFrame(effect.sprite, age) ?? lastFrame(effect.sprite))
              : null
            : effect.hold === undefined
              ? effectFrame(effect.sprite, age)
              : age < HOLD_MS
                ? `${effect.sprite}#${effect.hold}`
                : null;
      if (!frame) {
        this.releaseEffectImage(effect.image);
        return false;
      }
      if (effect.image.frame.name !== frame) effect.image.setFrame(frame);
      if (effect.move) {
        const at = effect.move(age);
        if (!at) {
          this.releaseEffectImage(effect.image);
          return false;
        }
        effect.image.setPosition(Math.round(at.px), Math.round(at.py));
        if (at.scaleY !== undefined) effect.image.setScale(1, at.scaleY);
        if (at.depth !== undefined) effect.image.setDepth(at.depth);
      }
      if (effect.arc) {
        const { share, lift } = sprayArc(age);
        const { px, py, tx, ty } = effect.arc;
        effect.image.setPosition(
          Math.round(px + (tx - px) * share),
          Math.round(py + (ty - py) * share - lift),
        );
        // It lands with a little splash: the same particle, now a rain splash.
        if (share >= 1) {
          if (!this.textures.get(ATLAS).has(`${RAIN_SPLASH}#0`)) {
            this.releaseEffectImage(effect.image);
            return false;
          }
          const origin = spriteOrigin(RAIN_SPLASH);
          effect.image.setFrame(`${RAIN_SPLASH}#0`).setOrigin(origin.x, origin.y);
          effect.sprite = RAIN_SPLASH;
          effect.startMs = timeMs;
          delete effect.arc;
          delete effect.untilMs;
        }
      }
      if (effect.fly) {
        const travel = glintTravel(age);
        effect.image.setPosition(
          Math.round(effect.fly.px + effect.fly.vx * travel),
          Math.round(effect.fly.py + effect.fly.vy * travel),
        );
      }
      return true;
    });
    for (const { px, py, sprite, depth } of landed) {
      this.playEffect(
        sprite,
        px,
        sprite === "fx.puff" ? py : py - TILE / 2,
        undefined,
        undefined,
        depth,
      );
    }
  }

  /**
   * Thins the faces drawn after the player and over the player's sprite
   * (11.2), and the cutaway (issue 164): the blocks just south of us and of
   * the cells beside us are thinned, and a roof over our head is hidden.
   */
  private thinFacesOver(x: number, y: number, px: number, py: number, h: number): void {
    const at = `${Math.round(px)},${Math.round(py)},${h}`;
    if (at === this.fadedAt) return;
    this.fadedAt = at;
    for (const { bob, alpha } of this.faded) bob.setAlpha(alpha);
    this.faded = [];
    const cut = cutawayAt(this.link.mirror.grid, Math.floor(x), Math.floor(y), footLayer(h));
    this.cut = cut;
    const thin = (bob: Phaser.GameObjects.Bob, by: number) => {
      this.faded.push({ bob, alpha: bob.alpha });
      bob.setAlpha(bob.alpha * by);
    };
    const thinned = new Set<Phaser.GameObjects.Bob>();
    const rows = new Set<string>();
    for (let row = cut.y + 1; row <= cut.y + CUT_ROWS; row++) {
      for (let dx = -CUT_COLUMNS; dx <= CUT_COLUMNS; dx++)
        rows.add(stripKey(chunkCoord(cut.x + dx), row));
    }
    for (const key of cut.roof) {
      const [rx, ry] = key.split(",").map(Number);
      if (rx !== undefined && ry !== undefined) rows.add(stripKey(chunkCoord(rx), ry));
    }
    for (const key of rows) {
      const strip = this.strips.get(key);
      if (!strip) continue;
      strip.faces.forEach((face, i) => {
        const bob = strip.bobs[i];
        const how = bob ? cutOf(cut, face.x, face.y, face.z) : null;
        if (!bob || !how) return;
        thin(bob, how === "hide" ? 0 : HIDE_ALPHA);
        thinned.add(bob);
      });
    }

    const left = px - TILE / 2;
    const right = px + TILE / 2;
    const top = py - TILE * 1.5;
    const row = Math.floor(y);
    for (const cx of new Set([chunkCoord(Math.floor(x - 1)), chunkCoord(Math.floor(x + 1))])) {
      for (let stripY = row + 1; stripY <= row + HIDE_ROWS; stripY++) {
        const strip = this.strips.get(stripKey(cx, stripY));
        if (!strip) continue;
        strip.faces.forEach((face, i) => {
          const overlaps =
            face.px < right &&
            face.px + face.width > left &&
            face.py < py &&
            face.py + face.height > top;
          const bob = strip.bobs[i];
          if (!overlaps || !bob || thinned.has(bob)) return;
          thin(bob, HIDE_ALPHA);
        });
      }
    }
  }

  // Aiming, breaking, placing and using (11.3)

  /** What the aim rests on right now, or null before we have a body. */
  private pick(aim = this.hub.aim(), through: "use" | "break" = "use"): Pick | null {
    if (!this.prediction) return null;
    const { body } = this.prediction;
    const { mirror } = this.link;
    if (aim.kind === "front") return pickInFront(mirror, body, this.facing);
    if (aim.kind === "point") {
      const at = this.cameras.main.getWorldPoint(aim.x, aim.y);
      return pickAt(mirror, lookups, at.x, at.y, this.cut, through);
    }
    // The right stick: a point up to our reach away, on the ground we stand on.
    const reach = config.reach;
    const feet = worldToPixel(body.x + aim.dx * reach, body.y + aim.dy * reach, body.h);
    return pickAt(mirror, lookups, feet.px, feet.py - TILE / 2, this.cut, through);
  }

  private resolve(aim = this.hub.aim()): Target | null {
    // Nothing is aimed at while a photo is framed.
    if (this.photo) return null;
    const pick = this.pick(aim);
    if (!pick || !this.prediction || this.prediction.body.fallMs > 0) return null;
    const { mirror } = this.link;
    const { body } = this.prediction;
    const others = [...this.others.values()].map((other) => other.latest);
    const actor: Actor = {
      body,
      held: mirror.inventory[mirror.selected] ?? null,
      slot: mirror.selected,
      busy: mirror.activity !== null,
      placing: this.placing,
      assigning: this.assigning,
      turn: Math.max(0, BUILD_TURNS.indexOf(this.hub.build().facing)),
      facing: this.facing,
      bodies: [body, ...others],
      season: this.seasonNow(),
      day: (this.link.snapshot()?.sky ?? FIRST_SKY).day,
      line: this.lineOut(),
      buried: this.buriedHere(),
      wireFrom: this.spoolTier() === null ? null : this.wireFrom,
      bindFrom: this.holdsWand() ? this.bindFrom : null,
      knife: carriesTool(mirror.inventory, "knife"),
      // Any knife slices at the cutting board (v0.8, call 33).
      slicer:
        carriesTool(mirror.inventory, "knife") ||
        mirror.inventory.some((stack) => stack && lookups.item(stack.item)?.tags.includes("knife")),
      scanned: mirror.research.scanned,
      known: mirror.research.known,
      standingOn: (x, y) => this.standingOn(x, y),
    };
    const resolveAt = (at: Pick) =>
      resolveTarget(mirror, lookups, config, balance.tools, actor, at, this.layerShift);
    // The use button looks through thinned walls, the break button takes the nearest (issue 164).
    const target = resolveAt(pick);
    const breakPick = this.pick(aim, "break");
    if (breakPick && JSON.stringify(breakPick) !== JSON.stringify(pick))
      target.break = resolveAt(breakPick).break;
    // In a cart the button gets us off, wherever the aim is (11.1).
    if (this.seat) {
      const { px, py } = worldToPixel(body.x, body.y, body.h);
      return {
        break: null,
        note: null,
        use: {
          action: { kind: "cart", op: "leave", cart: this.seat.id, cell: this.cellOf(body) },
          px,
          py,
          reject: null,
          prompt: { key: "ui.prompt.leaveCart" },
        },
      };
    }
    const villager = this.villagerAimed(pick);
    if (!villager) {
      return this.bugAimed(
        pick,
        body,
        this.animalAimed(pick, body, this.cartAimed(pick, body, target)),
      );
    }
    const cell = villagerCell(villager);
    if (!inReach(body, cell.x, cell.y, cell.z, config)) return target;
    const def = villagerDef(villager.id);
    const name = def ? (en[def.name as StringKey] ?? villager.id) : villager.id;
    const { px, py } = worldToPixel(villager.x, villager.y, villager.h);
    return {
      break: target?.break ?? null,
      note: null,
      use: {
        action: { kind: "interact", verb: "talk", cell },
        px,
        py,
        reject: null,
        prompt: { key: "ui.prompt.talk", vars: { name } },
      },
    };
  }

  /**
   * A barn animal the aim rests on (5.9): its feed in hand feeds it, anything
   * else pets it and picks up what waits on it. Nothing else is aimed at while
   * one stands there, so a pat never breaks the floor under it.
   */
  private animalAimed(
    pick: Pick,
    body: { x: number; y: number; h: number },
    target: Target | null,
  ): Target | null {
    if (!this.critters || pick.kind === "sky") return target;
    // A front is the face of the cell south of the one it belongs to.
    const y = pick.kind === "front" ? pick.y + 1 : pick.y;
    const found = this.critters.animalAt(pick.x, y, Math.floor(body.h / 2), this.time.now);
    if (!found) return target;
    const animal = this.link
      .snapshot()
      ?.animals?.find((one) => `animal:${one.id}` === found.critter.id);
    const def = animal ? lookups.animal(animal.def) : undefined;
    if (!animal || !def) return target;
    const cell = { x: Math.floor(found.x), y: Math.floor(found.y), z: Math.floor(found.h / 2) };
    const held = this.link.mirror.inventory[this.link.mirror.selected] ?? null;
    const name = en[def.name as StringKey] ?? def.id;
    // Its love item is given with the same verb (v0.8, 5.4).
    const loves =
      held !== null && def.love !== undefined && animalFeeds({ feed: [def.love] }, held.item);
    const feeds = held !== null && (loves || animalFeeds(def, held.item));
    const product = lookups.item(def.product);
    const { px, py } = worldToPixel(found.x, found.y, found.h);
    // Its genes show on the animal itself (v0.8, 5.4, D-288).
    const [yieldGene = 1, speed = 1, temperament = 1] = animal.genes.split(",").map(Number);
    const reach = inReach(body, cell.x, cell.y, cell.z, config) ? null : "too_far";
    return {
      // With an empty hand the break button lifts it back into its basket, as it is (D-313).
      break: held ? null : { cell, what: def.id, px, py, reject: reach, seconds: 0, lift: true },
      note: animal.young
        ? { key: "ui.animal.young" }
        : { key: "ui.animal.genes", vars: { yield: yieldGene, speed, temperament } },
      use: {
        action: { kind: "interact", verb: feeds ? "feed" : "pet", cell },
        px,
        py,
        reject: inReach(body, cell.x, cell.y, cell.z, config) ? null : "too_far",
        prompt: loves
          ? { key: "ui.prompt.love", vars: { name } }
          : feeds
            ? {
                key: "ui.prompt.feed",
                vars: {
                  name: held ? (en[lookups.item(held.item)?.name as StringKey] ?? held.item) : "",
                },
              }
            : animal.ready && product
              ? {
                  key: "ui.prompt.takeFrom",
                  vars: { item: en[product.name as StringKey] ?? def.product, name },
                }
              : { key: "ui.prompt.pet", vars: { name } },
      },
    };
  }

  /** A bug near the aim, with the bug net in hand (v0.8, 5.11): the use button swings at it. */
  private bugAimed(
    pick: Pick,
    body: { x: number; y: number; h: number },
    target: Target | null,
  ): Target | null {
    if (!this.critters || pick.kind === "sky") return target;
    const held = this.link.mirror.inventory[this.link.mirror.selected] ?? null;
    if (!held || !lookups.item(held.item)?.tags.includes("bug_net")) return target;
    const y = pick.kind === "front" ? pick.y + 1 : pick.y;
    const found = this.critters.bugAt(pick.x, y, this.time.now);
    if (!found) return target;
    const bug = this.link.snapshot()?.bugs?.find((one) => one.id === found.id);
    const def = bug ? BUGS.find((one) => one.id === bug.def) : undefined;
    if (!def) return target;
    const cell = { x: Math.floor(found.x), y: Math.floor(found.y), z: Math.floor(found.h / 2) };
    const { px, py } = worldToPixel(found.x, found.y, found.h);
    const far = Math.hypot(found.x - body.x, found.y - body.y) > balance.bugs.reach + 0.5;
    return {
      break: null,
      note: null,
      use: {
        action: { kind: "interact", verb: "catch", cell },
        px,
        py,
        reject: far ? "too_far" : null,
        prompt: {
          key: "ui.prompt.catch",
          vars: { name: en[lookups.item(def.item)?.name as StringKey] ?? def.item },
        },
      },
    };
  }

  /** The host's tick now, worked out from the latest patch. */
  private tickNow(): number {
    return this.heard.tick + (this.time.now - this.heard.atMs) / SIM_TICK_MS;
  }

  /**
   * A contraption base changed (6.3): a move that started gets what it lifted
   * drawn on its way, and one that ended lets the blocks it laid down show.
   */
  private syncMover({ x, y, z }: CellRef): void {
    const key = cellKey(x, y, z);
    const contraption = this.link.mirror.tileEntities.get(key)?.state.contraption;
    if (contraption) this.bases.add(key);
    else this.bases.delete(key);
    const moving = contraption?.moving;
    const had = this.movers.get(key);
    if (had && (!moving || had.startTick !== moving.startTick)) {
      for (const piece of had.pieces) piece.image.destroy();
      this.movers.delete(key);
    }
    if (!moving || this.movers.has(key)) return;
    const table = lookups.blockTable;
    const grid = setBlocks(
      EMPTY_GRID,
      moving.cells.flatMap((cell) =>
        cell.block ? [{ x: cell.x, y: cell.y, z: cell.z, block: table.numberOf(cell.block) }] : [],
      ),
    );
    const pieces: MoverPiece[] = [];
    for (const cell of moving.cells) {
      if (cell.block) {
        for (const face of cellFaces(grid, table, cell.x, cell.y, cell.z)) {
          if (face.kind === "shade") continue;
          const image = this.add
            .image(face.px, face.py, ATLAS, this.piece(face.frame))
            .setOrigin(0, 0)
            .setAlpha(face.alpha ?? 1);
          pieces.push({
            image,
            cell,
            dpx: face.px - cell.x * TILE,
            dpy: face.py - topPy(cell.y, cell.z),
          });
        }
      }
      const def = cell.entity ? lookups.tileEntityDef(cell.entity.def) : undefined;
      if (def && cell.entity) {
        const state = cell.entity.facing ? { facing: cell.entity.facing } : {};
        const sprite = tileEntityLook(def, state).sprite;
        const image = this.add.image(0, 0, ATLAS, frameAt(sprite, this.time.now)).setOrigin(0.5, 1);
        pieces.push({
          image,
          cell,
          dpx: TILE / 2,
          dpy: floorPy(cell.y, cell.z) - topPy(cell.y, cell.z),
          entity: true,
        });
      }
    }
    this.movers.set(key, { ...moving, base: { x, y, z }, pieces });
  }

  /** Each lifted cell on its way: slid by the move's step, or turned a quarter about its base. */
  private drawMovers(): void {
    if (this.movers.size === 0) return;
    const tick = this.tickNow();
    for (const mover of this.movers.values()) {
      const span = Math.max(1, mover.endTick - mover.startTick);
      const p = Math.min(1, Math.max(0, (tick - mover.startTick) / span));
      const angle = (mover.turn * Math.PI * p) / 2;
      const cos = Math.cos(angle);
      const sin = Math.sin(angle);
      for (const piece of mover.pieces) {
        const { cell } = piece;
        let x = cell.x + mover.dx * p;
        let y = cell.y + mover.dy * p;
        const z = cell.z + mover.dz * p;
        if (mover.turn !== 0) {
          const ox = cell.x - mover.base.x;
          const oy = cell.y - mover.base.y;
          x = mover.base.x + ox * cos - oy * sin;
          y = mover.base.y + ox * sin + oy * cos;
        }
        const px = Math.round(x * TILE + piece.dpx);
        const py = Math.round(topPy(y, z) + piece.dpy);
        piece.image
          .setPosition(px, py)
          .setDepth(entityDepth(y + (piece.entity ? 0.5 : 0.99), 2 * z));
      }
    }
  }

  /**
   * Glue in hand (5.3): every glued cell of the zone is marked, so it is
   * plain what moves with what. Marks are kept in a pool.
   */
  private drawGlue(): void {
    const held = this.link.mirror.inventory[this.link.mirror.selected];
    const showing =
      held !== null && held !== undefined && lookups.item(held.item)?.use?.kind === "glue";
    let used = 0;
    if (showing && this.textures.get(ATLAS).has(GLUE_MARK)) {
      const { grid, tileEntities } = this.link.mirror;
      for (const key of this.bases) {
        const glued = tileEntities.get(key)?.state.contraption?.glued ?? [];
        for (const cell of glued) {
          const solid = blockAt(grid, cell.x, cell.y, cell.z) !== 0;
          const py = solid ? topPy(cell.y, cell.z) : topPy(cell.y, cell.z - 1);
          let mark = this.glueMarks[used];
          if (!mark) {
            mark = this.add.image(0, 0, ATLAS, GLUE_MARK).setOrigin(0, 0).setAlpha(0.85);
            this.glueMarks.push(mark);
          }
          mark
            .setVisible(true)
            .setPosition(cell.x * TILE, py)
            .setDepth(entityDepth(cell.y + 0.99, 2 * cell.z + 1));
          used++;
        }
      }
    }
    for (let i = used; i < this.glueMarks.length; i++) this.glueMarks[i]?.setVisible(false);
  }

  /** A cart the aim rests on (5.4): the button opens what can be done with it. */
  private cartAimed(
    pick: Pick,
    body: { x: number; y: number; h: number },
    target: Target | null,
  ): Target | null {
    if (!this.carts || pick.kind === "sky") return target;
    const y = pick.kind === "front" ? pick.y + 1 : pick.y;
    const cart = this.carts.cartAt(pick.x, y, Math.floor(body.h / 2), this.time.now);
    if (!cart) return target;
    const cell = { x: cart.cx, y: cart.cy, z: cart.cz };
    const at = this.carts.spotOf(cart.id, this.time.now) ?? cart;
    const { px, py } = worldToPixel(at.x, at.y, at.h);
    const name = en[lookups.item(cart.item)?.name as StringKey] ?? cart.item;
    return {
      break: null,
      note: null,
      use: {
        action: { kind: "cart", op: "menu", cart: cart.id, cell },
        px,
        py,
        reject: inReach(body, cell.x, cell.y, cell.z, config) ? null : "too_far",
        prompt: { key: "ui.prompt.cart", vars: { name } },
      },
    };
  }

  private cellOf(body: { x: number; y: number; h: number }) {
    return { x: Math.floor(body.x), y: Math.floor(body.y), z: Math.floor(body.h / 2) };
  }

  /** The season the world is in: seasons turn every `daysPerSeason` days, and the year goes round. */
  private seasonNow(): string | undefined {
    const { seasons } = lookups;
    const day = (this.link.snapshot()?.sky ?? FIRST_SKY).day;
    return seasons[Math.floor((day - 1) / balance.time.daysPerSeason) % seasons.length]?.id;
  }

  /** The villager the aim rests on: under the pointer, or standing in the cell we face. */
  private villagerAimed(pick: Pick): SyncedVillager | null {
    const villagers = this.villagersNow();
    if (villagers.length === 0 || !this.prediction) return null;
    const aim = this.hub.aim();
    if (aim.kind === "point") {
      const at = this.cameras.main.getWorldPoint(aim.x, aim.y);
      return villagerAt(villagers, at.x, at.y);
    }
    if (pick.kind === "sky") return null;
    const { body } = this.prediction;
    const feet = Math.floor(body.h / 2);
    return (
      villagers.find(
        (v) =>
          Math.floor(v.x) === pick.x &&
          Math.floor(v.y) === pick.y &&
          Math.abs(Math.floor(v.h / 2) - feet) <= 1,
      ) ?? null
    );
  }

  /**
   * What the use key would do on the cell we face, when the mouse aims at
   * something else: the key and the button then do different things, and
   * the HUD shows both (issue 164).
   */
  private frontPrompt(use: Target["use"]): Prompt | null {
    if (this.hub.device() !== "keyboard" || this.hub.aim().kind !== "point") return null;
    const front = this.resolve({ kind: "front" })?.use;
    if (!front || front.reject) return null;
    if (use && JSON.stringify(use.action) === JSON.stringify(front.action)) return null;
    return front.prompt;
  }

  /**
   * Where a cell's top and front are drawn and which of them can be seen:
   * a slab or stairs stands half as high, a block above hides the top and a
   * block in front hides the front. Null for a cell with no block in it,
   * unless `empty` asks for the faces a full block there would have.
   */
  private cellFaces(
    cell: { x: number; y: number; z: number },
    empty = false,
  ): {
    top: number;
    half: boolean;
    frontHeight: number;
    topSeen: boolean;
    frontSeen: boolean;
  } | null {
    const { grid } = this.link.mirror;
    const table = lookups.blockTable;
    const def = table.defOf(blockAt(grid, cell.x, cell.y, cell.z));
    if (
      !empty &&
      (!def || (def.shape !== "cube" && def.shape !== "slab" && def.shape !== "stairs"))
    )
      return null;
    const half = def?.shape === "slab" || def?.shape === "stairs";
    return {
      top: topPy(cell.y, cell.z) + (half ? LAYER / 2 : 0),
      half,
      frontHeight: half ? LAYER / 2 : LAYER,
      topSeen: !stopsLight(grid, table, cell.x, cell.y, cell.z + 1),
      frontSeen: !stopsLight(grid, table, cell.x, cell.y + 1, cell.z),
    };
  }

  private aim(timeMs: number): void {
    const target = this.resolve();
    this.target = target;
    const use = target?.use ?? null;
    const breaks = target?.break ?? null;

    // Breaking: hold to start, let go or look away to stop. Build mode never breaks (11.2).
    const build = this.hub.build();
    // Drawn weapons take the button for attacks (D-151).
    const fight = this.hub.combat();
    const primary = this.hub.primary() && !build.on && !(fight.manual && fight.drawn);
    if (!primary) {
      this.refused = null;
      this.digging = null;
    }
    const { selected } = this.link.mirror;
    const key = breaks ? cellKey(breaks.cell.x, breaks.cell.y, breaks.cell.z) : "";
    const ours = breaks !== null && (this.digging === null || this.digging === breaks.what);
    const want =
      primary && breaks && ours && !breaks.reject && key !== this.refused ? breaks : null;
    if (want?.lift) {
      // The wrench lifts a machine whole on the press, with nothing to hold (D-264).
      if (this.breaking) {
        this.link.send({ type: "breakCancel", payload: {} });
        this.breaking = null;
      }
      if (!this.wasPrimary) {
        this.link.send({
          type: "interact",
          payload: { seq: this.link.nextSeq(), verb: "lift", ...want.cell },
        });
      }
    } else if (want) {
      this.digging = want.what;
      const now = this.breaking;
      const same =
        now && cellKey(now.cell.x, now.cell.y, now.cell.z) === key && now.slot === selected;
      if (!same) {
        const confirm = key === this.confirming;
        if (!confirm) this.confirming = null;
        this.link.send({
          type: "breakStart",
          payload: { seq: this.link.nextSeq(), ...want.cell, ...(confirm ? { confirm } : {}) },
        });
        this.breaking = { cell: want.cell, startMs: timeMs, seconds: want.seconds, slot: selected };
      }
    } else if (this.breaking) {
      this.link.send({ type: "breakCancel", payload: {} });
      this.breaking = null;
    }
    if (primary && !this.wasPrimary && breaks?.reject) this.say(breaks.reject);
    this.wasPrimary = primary;

    // The marks: cracks on what is being broken, a ghost on what would be placed or used.
    // A block shows them on its top and on its front, each where it can be seen (issue 167).
    this.cracksFront.setVisible(false);
    if (this.breaking && breaks) {
      const done = (timeMs - this.breaking.startMs) / (this.breaking.seconds * 1000);
      const step = Math.min(4, 1 + Math.floor(Math.max(0, done) * 4));
      const crack = `ui.crack.${step}`;
      const faces = this.cellFaces(breaks.cell);
      if (!faces) {
        this.cracks.setFrame(crack).setPosition(breaks.px, breaks.py).setVisible(true);
      } else {
        const px = breaks.cell.x * TILE;
        this.cracks
          .setFrame(crack)
          .setPosition(px, faces.top)
          .setVisible(faces.topSeen || !faces.frontSeen);
        if (faces.frontSeen) {
          const cut = this.piece(pieceFrame(crack, 0, faces.half ? 5 : 2, TILE, faces.frontHeight));
          this.cracksFront
            .setFrame(cut)
            .setPosition(px, faces.top + TILE)
            .setVisible(true);
        }
      }
    } else {
      this.cracks.setVisible(false);
    }
    // What could be broken is only marked under a pointer, or while the button is down,
    // and never in red for things that just are not for breaking.
    const pointing = this.hub.aim().kind === "point";
    const breakMark = breaks && (primary || (pointing && !breaks.reject)) ? breaks : null;
    const mark = use ?? breakMark;
    // One mark on the cell's top and one on its front, each where it can be
    // seen, so the height reads at a glance without looking like a tall box (issue 167).
    const working = this.breaking && breaks ? breaks : null;
    const cell = working ? working.cell : use ? use.action.cell : (breakMark?.cell ?? null);
    if (cell) {
      const faces = this.cellFaces(cell) ?? this.cellFaces(cell, true);
      const frame = !working && mark?.reject ? 1 : 0;
      const px = cell.x * TILE;
      if (faces) {
        this.ghost
          .setFrame(`ui.cell_top#${frame}`)
          .setPosition(px, faces.top)
          .setVisible(faces.topSeen || !faces.frontSeen);
        this.ghostFront
          .setFrame(`${faces.half ? "ui.cell_front_half" : "ui.cell_front"}#${frame}`)
          .setPosition(px, faces.top + TILE)
          .setVisible(faces.frontSeen);
      }
    } else {
      this.ghost.setVisible(false);
      this.ghostFront.setVisible(false);
    }
    this.drawFootprint(use && use.action.kind === "structure" ? use.action.footprint : []);
    // And the layer is written beside the prompt, with how far up or down it is from our feet.
    const aimed = working || !mark?.reject ? cell : null;
    const told = aimed ? `${aimed.z},${aimed.z - this.ground}` : "";
    if (told !== this.aimTold) {
      this.aimTold = told;
      this.emit("world:aim", {
        aim: aimed ? { layer: aimed.z + 1, rise: aimed.z - this.ground } : null,
      });
    }

    this.buildFrame(build, use);
    this.drawGhosts();
    this.drawBuildCells();
    this.drawPatternGhosts();

    // The words: only when they changed.
    const prompt = use && !use.reject ? use.prompt : null;
    const noteAt = breaks?.cell ?? use?.action.cell ?? null;
    const note = this.overlayNote(noteAt) ?? this.nectarNote(noteAt) ?? target?.note ?? null;
    const front = this.frontPrompt(use);
    const promptKey = prompt || note || front ? JSON.stringify([prompt, note, front]) : "";
    if (promptKey !== this.promptKey) {
      this.promptKey = promptKey;
      this.emit("world:prompt", { prompt, note, front });
    }
  }

  /**
   * Where a manual attack goes (D-151): toward the pointer, along the right
   * stick, or the way we face.
   */
  private aimWay(): { dx: number; dy: number } {
    const aim = this.hub.aim();
    const facing = FACING_STEP[this.facing];
    let dx: number = facing.dx;
    let dy: number = facing.dy;
    if (aim.kind === "stick") {
      dx = aim.dx;
      dy = aim.dy;
    } else if (aim.kind === "point" && this.prediction) {
      const { body } = this.prediction;
      const at = this.cameras.main.getWorldPoint(aim.x, aim.y);
      const feet = worldToPixel(body.x, body.y, body.h);
      dx = at.x - feet.px;
      dy = at.y - (feet.py - TILE / 2);
    }
    const length = Math.hypot(dx, dy);
    return length < 0.01 ? facing : { dx: dx / length, dy: dy / length };
  }

  /**
   * The active calling's capstone (v0.7, 6.1). Overdrive and Raise act on
   * the cell aimed at: the piece standing on a top, or the cell picked. The
   * host decides the rest, and says so if there is nothing to work on.
   */
  private useCapstone(): void {
    const { mirror } = this.link;
    const def = mirror.callings.active ? lookups.calling(mirror.callings.active) : undefined;
    if (!def) {
      this.say("locked");
      return;
    }
    const pick = CAPSTONES_AT.has(def.capstone.kind) ? this.pick() : null;
    const at = pick ? capstoneCell(mirror, pick) : null;
    this.link.send({
      type: "capstone",
      payload: { seq: this.link.nextSeq(), ...(at ? { at } : {}) },
    });
  }

  private onAction(action: InputAction): void {
    if (this.photo) return;
    if (action.type === "turnView") {
      this.turnView(action.way);
      return;
    }
    if (action.type === "draw") {
      const fight = this.hub.combat();
      if (!fight.manual) {
        this.emit("world:toast", { key: "ui.combat.autoOn", vars: {} });
        return;
      }
      this.hub.setCombat({ drawn: !fight.drawn });
      this.link.send({ type: "draw", payload: { on: !fight.drawn } });
      return;
    }
    if (action.type === "capstone") {
      this.useCapstone();
      return;
    }
    if (action.type === "overlay") {
      this.overlay = !this.overlay;
      this.emit("world:toast", {
        key: this.overlay ? "ui.overlay.on" : "ui.overlay.off",
        vars: {},
      });
      return;
    }
    if (action.type === "dodge") {
      // Taken by the next step of our own body, which the host runs the same way (6.8).
      this.dodgeAsked = true;
      return;
    }
    if (action.type === "layerUp" || action.type === "layerDown") {
      const next = this.layerShift + (action.type === "layerUp" ? 1 : -1);
      this.layerShift = Math.max(-3, Math.min(3, next));
      const ground = this.prediction ? footLayer(this.prediction.body.h) : 0;
      this.emit("world:toast", {
        key: "ui.toast.layer",
        vars: { layer: ground + this.layerShift + 1 },
      });
      return;
    }
    if (action.type === "undo") {
      this.link.send({ type: "undoPlace", payload: { seq: this.link.nextSeq() } });
      return;
    }
    if (action.type === "pickBlock") {
      this.pickBlock();
      return;
    }
    if (action.type === "strokeConfirm" || action.type === "strokeCancel") {
      const waiting = this.pendingStroke;
      this.setPending(null);
      if (waiting && action.type === "strokeConfirm") this.sendStroke(waiting);
      return;
    }
    if (action.type !== "secondary") return;
    // A tap aims and presses in one go, so look again instead of trusting the last frame.
    // A key uses the cell we face, and only falls back to the mouse when that has no use (issue 164).
    const use = (action.front ? this.resolve({ kind: "front" })?.use : null) ?? this.resolve()?.use;
    if (!use) return;
    if (use.reject) {
      this.say(use.reject);
      return;
    }
    const seq = this.link.nextSeq();
    switch (use.action.kind) {
      case "place": {
        const build = this.hub.build();
        this.link.send({
          type: "place",
          payload: {
            seq,
            slot: this.link.mirror.selected,
            ...use.action.cell,
            ...(build.on ? { facing: build.facing } : {}),
          },
        });
        return;
      }
      case "interact":
        this.link.send({
          type: "interact",
          payload: { seq, verb: use.action.verb, ...use.action.cell },
        });
        // Where a lens read, so its aspects rise from there when the host says (10.4).
        if (use.action.verb === "scan") this.scanAt = use.action.cell;
        // A little buzz on a harvest (chapter 11), where the device has one.
        if (use.action.verb === "harvest") haptic("light");
        return;
      case "station":
        this.emit("world:station", { cell: use.action.cell, station: use.action.station });
        return;
      case "board":
        this.emit("world:board", { cell: use.action.cell });
        return;
      case "jobPick":
        this.emit("world:jobPick", { cell: use.action.cell });
        return;
      case "sign":
        this.emit("world:sign", { cell: use.action.cell });
        return;
      case "duct":
        gameBus.emit("world:duct", { cell: use.action.cell });
        return;
      case "signal":
        gameBus.emit("world:signal", { cell: use.action.cell });
        return;
      case "probe":
        this.link.send({
          type: "probe",
          payload: { seq: this.link.nextSeq(), ...use.action.cell },
        });
        return;
      case "mirror":
        this.emit("world:mirror", { cell: use.action.cell });
        return;
      case "banner":
        this.emit("world:banner", { cell: use.action.cell });
        return;
      case "workshop":
        this.emit("world:workshop", { cell: use.action.cell });
        return;
      case "draughts":
        this.emit("world:draughts", { cell: use.action.cell });
        return;
      case "helm":
        this.emit("world:helm", { cell: use.action.cell });
        return;
      case "masterStone": {
        const status = this.riteAt(use.action.cell);
        this.emit("world:masterStone", {
          cell: use.action.cell,
          standing: status.standing?.id ?? null,
          near: status.near.id,
          missing: status.missing.length,
        });
        return;
      }
      case "railStation":
        this.emit("world:railStation", { cell: use.action.cell });
        return;
      case "structure": {
        const { cell, rotation, slot, project } = use.action;
        if (project && this.link.mirror.projects[project]) {
          // A site already set out is being moved by Linden's service (5.17).
          this.emit("world:moveSite", { cell, rotation });
        } else if (project) {
          this.link.send({ type: "projectPlace", payload: { seq, project, rotation, ...cell } });
        } else if (slot !== null) {
          this.link.send({ type: "kitPlace", payload: { seq, slot, rotation, ...cell } });
        }
        return;
      }
      case "cast":
        this.link.send({ type: "cast", payload: { seq, ...use.action.cell } });
        return;
      case "cart":
        if (use.action.op === "leave") {
          this.link.send({ type: "cart", payload: { seq, op: "leave" } });
        } else this.emit("world:cart", { cart: use.action.cart });
        return;
      case "boat":
        this.link.send({ type: "boat", payload: { seq, op: "board", ...use.action.cell } });
        return;
      case "callingStone":
        this.emit("world:callingStone", { cell: use.action.cell });
        return;
      case "golemBench":
        this.emit("world:golemBench", { cell: use.action.cell });
        return;
      case "stargaze":
        this.emit("world:stargaze", { cell: use.action.cell });
        return;
      case "starAltar":
        this.emit("world:starAltar", { cell: use.action.cell });
        return;
      case "grindstone":
        this.emit("world:grindstone", { cell: use.action.cell });
        return;
      case "desk":
        this.deskAt = use.action.cell;
        this.emit("world:desk", { cell: use.action.cell });
        return;
      case "eddy":
        this.emit("world:eddy", {});
        return;
      case "bind": {
        // The wand (v0.7, 6.2): the first press picks a spreader, the next binds or frees it.
        const { from, cell } = use.action;
        const same = from && from.x === cell.x && from.y === cell.y && from.z === cell.z;
        if (from && !same) this.link.send({ type: "bind", payload: { seq, from, to: cell } });
        this.bindFrom = from ? null : cell;
        return;
      }
      case "wire": {
        const { from, cell } = use.action;
        const same = from && from.x === cell.x && from.y === cell.y && from.z === cell.z;
        if (from && !same) this.link.send({ type: "wire", payload: { seq, from, to: cell } });
        this.wireFrom = from ? null : cell;
        return;
      }
      case "fire": {
        this.link.send({
          type: "interact",
          payload: { seq, verb: "use", slot: use.action.slot },
        });
        // A brew drunk or thrown shows at once, for us (v0.7, 5.4).
        const held = this.link.mirror.inventory[use.action.slot]?.item;
        if (held && lookups.item(held)?.use?.kind === "brew") this.brewUsed(isSplash(held));
        return;
      }
      case "reel": {
        if (use.action.input === "cancel") {
          this.link.send({ type: "reelCancel", payload: {} });
          return;
        }
        const clientTick = this.link.snapshot()?.tick;
        this.link.send({
          type: "fishInput",
          payload: { kind: use.action.input, ...(clientTick !== undefined ? { clientTick } : {}) },
        });
        if (use.action.input === "hook") haptic("light");
        return;
      }
    }
  }

  // Build mode (v0.3 spec, 11.2)

  /**
   * Build mode, each frame: the held block where it would go, a grid over the
   * layer, and strokes. The button that breaks places instead: one block at a
   * time, or held and dragged, a line or a rectangle on the layer it started on.
   */
  private buildFrame(build: BuildState, use: Target["use"]): void {
    const pressed = this.hub.primary();
    const rising = pressed && !this.wasBuildPrimary;
    this.wasBuildPrimary = pressed;
    if (!build.on) {
      this.stroke = null;
      if (this.pendingStroke) this.setPending(null);
      this.heldGhost.setVisible(false);
      this.showMarks(this.gridMarks, []);
      this.showMarks(this.strokeMarks, []);
      return;
    }
    const { mirror } = this.link;
    const place = use && use.action.kind === "place" && !use.reject ? use.action.cell : null;
    const held = mirror.inventory[mirror.selected] ?? null;

    // The blueprint tool picks a box of what stands, or sets a blueprint in hand down (11.1).
    if (build.tool === "blueprint") {
      this.stroke = null;
      if (this.pendingStroke) this.setPending(null);
      this.heldGhost.setVisible(false);
      this.showMarks(
        this.strokeMarks,
        this.blueprintFrame(rising, pressed, build),
        "ui.build.mark",
      );
      this.showMarks(this.gridMarks, [], "ui.build.grid", 1e6 - 2);
      return;
    }
    this.blueprintBox = null;

    // The trowel's swap: a press on a block takes it into the bag and lays the held one (D-245).
    if (build.tool === "swap") {
      this.stroke = null;
      if (this.pendingStroke) this.setPending(null);
      this.heldGhost.setVisible(false);
      this.showMarks(this.gridMarks, [], "ui.build.grid", 1e6 - 2);
      const pick = this.pick();
      const cell = pick && pick.kind !== "sky" ? { x: pick.x, y: pick.y, z: pick.z } : null;
      this.showMarks(this.strokeMarks, cell ? [cell] : [], "ui.build.mark");
      if (rising && cell) {
        if (!carriesTool(mirror.inventory, "trowel")) this.say("locked");
        else if (!held || !lookups.item(held.item)?.places) this.say("wrong_target");
        else {
          this.link.send({
            type: "swap",
            payload: {
              seq: this.link.nextSeq(),
              slot: mirror.selected,
              ...cell,
              facing: build.facing,
            },
          });
        }
      }
      return;
    }

    if (build.tool === "single") {
      this.stroke = null;
      if (rising && use) this.onAction({ type: "secondary" });
    } else {
      if (rising) {
        if (this.pendingStroke) this.setPending(null);
        // A finger may have moved on by the first frame: start where the press went down.
        const first = this.resolve(this.hub.pressAim())?.use ?? null;
        const from = first?.action.kind === "place" && !first.reject ? first.action.cell : null;
        if (from) this.stroke = { from, to: from };
        else if (first?.reject) this.say(first.reject);
      }
      if (this.stroke && pressed) {
        this.stroke.to = this.aimOnLayer(this.stroke.from.z) ?? this.stroke.to;
      } else if (this.stroke) {
        // Let go: a mouse or a pad places at once, a finger shows the tick first.
        const done = { ...this.stroke, tool: build.tool };
        this.stroke = null;
        if (this.hub.device() === "touch") this.setPending(done);
        else this.sendStroke(done);
      }
    }

    const drawn = this.stroke ? { ...this.stroke, tool: build.tool } : (this.pendingStroke ?? null);
    const cells = drawn ? strokePreview(drawn.from, drawn.to, drawn.tool) : [];
    this.showMarks(this.strokeMarks, cells, "ui.build.mark");

    // The held block, faint, where one tap would put it.
    const ghostAt = drawn ? null : place;
    const icon = held && this.textures.get(ATLAS).has(held.item) ? held.item : null;
    if (ghostAt && icon) {
      this.heldGhost
        .setFrame(icon)
        .setPosition(ghostAt.x * TILE, topPy(ghostAt.y, ghostAt.z) - LAYER / 2)
        .setVisible(true);
    } else {
      this.heldGhost.setVisible(false);
    }

    // A grid over the layer, around where the building happens.
    const anchor = drawn?.to ?? place ?? null;
    const grid: Cell[] = [];
    if (anchor) {
      for (let dy = -GRID_REACH; dy <= GRID_REACH; dy++) {
        for (let dx = -GRID_REACH; dx <= GRID_REACH; dx++) {
          grid.push({ x: anchor.x + dx, y: anchor.y + dy, z: anchor.z });
        }
      }
    }
    this.showMarks(this.gridMarks, grid, "ui.build.grid", 1e6 - 2);
  }

  /**
   * One frame of the blueprint tool: with a blueprint in hand a press sets its
   * middle on the ground aimed at; otherwise a press on a block starts a box on
   * its layer and letting go asks for the height and the name. Returns the
   * cells to mark.
   */
  private blueprintFrame(rising: boolean, pressed: boolean, build: BuildState): Cell[] {
    const pick = this.pick();
    if (this.blueprintHeld) {
      const at = pick && pick.kind !== "sky" ? { x: pick.x, y: pick.y, z: pick.z + 1 } : null;
      if (rising && at) {
        this.emit("world:blueprintPlace", {
          cell: at,
          rotation: Math.max(0, BUILD_TURNS.indexOf(build.facing)),
        });
      }
      if (!at) return [];
      // Our own blueprint shows its footprint, turned, round the cell; a friend's code only the cell.
      const size = this.blueprintSize;
      if (!size) return [at];
      const turn = Math.max(0, BUILD_TURNS.indexOf(build.facing));
      const [w, d] = turn % 2 === 0 ? [size[0], size[1]] : [size[1], size[0]];
      const corner = { x: at.x - Math.floor(w / 2), y: at.y - Math.floor(d / 2), z: at.z };
      // Its border only: a box of 32 by 32 would be a thousand marks.
      const border: Cell[] = [];
      for (let dy = 0; dy < d; dy++) {
        for (let dx = 0; dx < w; dx++) {
          if (dy === 0 || dx === 0 || dy === d - 1 || dx === w - 1) {
            border.push({ x: corner.x + dx, y: corner.y + dy, z: at.z });
          }
        }
      }
      return border;
    }
    if (rising) {
      // A finger may have moved on by the first frame: start where the press went down.
      const first = this.pick(this.hub.pressAim()) ?? pick;
      if (first && first.kind !== "sky") {
        const cell = { x: first.x, y: first.y, z: first.z };
        this.blueprintBox = { from: cell, to: cell };
      } else {
        this.say("wrong_target");
      }
    }
    const box = this.blueprintBox;
    if (!box) return [];
    if (pressed) {
      box.to = this.aimOnLayer(box.from.z) ?? box.to;
      return strokePreview(box.from, box.to, "rect");
    }
    this.blueprintBox = null;
    this.emit("world:blueprintBox", { from: box.from, to: box.to });
    return [];
  }

  /** The world's ghosts: every cell one still needs, marked in petal (11.1). */
  private drawGhosts(): void {
    const { mirror } = this.link;
    const ghosts = mirror.ghosts;
    if (ghosts === this.ghostsDrawn) return;
    this.ghostsDrawn = ghosts;
    const cells = mirror.zoneId === HOME_ZONE ? ghosts.flatMap((ghost) => ghost.missing) : [];
    this.showMarks(this.ghostMarks, cells, "ui.build.mark@ghost", 1e6 - 3);
  }

  /**
   * On an island with works (the Silent Foundry, D-224), the cells we may
   * build in, marked on their floor while a block or a piece is in hand.
   */
  private drawBuildCells(): void {
    const { mirror } = this.rawLink;
    const held = mirror.inventory[mirror.selected]?.item;
    const def = held ? lookups.item(held) : undefined;
    const placeable = def?.places !== undefined;
    const key = placeable && mirror.dungeon ? `${mirror.dungeon.zoneId}` : "";
    if (key === this.buildCellsDrawn) return;
    this.buildCellsDrawn = key;
    const cells = key
      ? buildCells(mirror.dungeon).map((cell) => {
          let z = ZONE_LAYERS - 1;
          while (z > 0 && !lookups.blockTable.defOf(blockAt(mirror.grid, cell.x, cell.y, z))?.solid)
            z--;
          const [x, y] = this.cellInView([cell.x, cell.y]);
          return { x, y, z };
        })
      : [];
    this.showMarks(this.buildCellMarks, cells, "ui.build.mark", 1e6 - 3);
  }

  /** A Master Stone's rite as its stones stand, read in the view (rites look the same each way). */
  private riteAt(cell: Cell) {
    const { mirror } = this.link;
    return riteStatus(cell, (x, y, z) =>
      stoneOf(lookups.blockTable.defOf(blockAt(mirror.grid, x, y, z))?.tags),
    );
  }

  /**
   * A multiblock that does not stand yet shows the cells it still needs, in
   * the turn that stands most nearly, while we are within `PATTERN_TILES` of
   * its controller (D-223). Worked out in the world, then turned to the view.
   */
  private drawPatternGhosts(): void {
    const self = this.self?.latest;
    const { mirror } = this.rawLink;
    const here = self ? `${Math.floor(self.x)},${Math.floor(self.y)}` : "";
    if (here === this.patternGhostsDrawn) return;
    this.patternGhostsDrawn = here;
    const cells: Cell[] = [];
    // Our own spot is in the view; the controllers are in the world.
    const me = self ? pointToWorld(self.x, self.y, this.turn) : null;
    for (const entity of me ? mirror.tileEntities.values() : []) {
      if (entity.state.formed || entity.state.foundry?.formed) continue;
      const def = lookups.tileEntityDef(entity.def);
      const controller = def?.components.find((one) => one.kind === "multiblockController");
      const pattern = controller ? lookups.pattern(controller.pattern) : undefined;
      if (!pattern || !me) continue;
      if (Math.hypot(entity.x + 0.5 - me[0], entity.y + 0.5 - me[1]) > PATTERN_TILES) continue;
      const missing = patternGhost(pattern, entity, (x, y, z) => {
        const block = lookups.blockTable.defOf(blockAt(mirror.grid, x, y, z));
        const there = mirror.tileEntities.get(cellKey(x, y, z));
        const thereDef = there ? lookups.tileEntityDef(there.def) : undefined;
        return {
          block: block?.id,
          blockTags: block?.tags,
          entity: there?.def,
          entityTags: thereDef?.tags,
        };
      });
      for (const cell of missing) {
        const [x, y] = this.cellInView([cell.x, cell.y]);
        cells.push({ x, y, z: cell.z });
      }
    }
    // A Master Stone with no rite under way shows the stones its nearest rite lacks (D-354).
    const view = self ? { x: self.x, y: self.y } : null;
    const running = new Set(this.link.mirror.rites.map((one) => `${one.x},${one.y},${one.z}`));
    for (const entity of view ? this.link.mirror.tileEntities.values() : []) {
      if (
        !view ||
        !lookups.tileEntityDef(entity.def)?.components.some((c) => c.kind === "masterStone")
      ) {
        continue;
      }
      if (Math.hypot(entity.x + 0.5 - view.x, entity.y + 0.5 - view.y) > PATTERN_TILES) continue;
      if (running.has(`${entity.x},${entity.y},${entity.z}`)) continue;
      for (const stone of this.riteAt(entity).missing)
        cells.push({ x: stone.x, y: stone.y, z: stone.z });
    }
    this.showMarks(this.patternGhostMarks, cells, "ui.build.mark@ghost", 1e6 - 3);
  }

  /** The cell on layer `z` under the aim: a pointer anywhere, or what a stick or the front picks. */
  private aimOnLayer(z: number): Cell | null {
    const aim = this.hub.aim();
    if (aim.kind === "point") {
      const at = this.cameras.main.getWorldPoint(aim.x, aim.y);
      return cellOnLayer(at.x, at.y, z);
    }
    const pick = this.pick();
    if (!pick) return null;
    if (pick.kind === "sky") return { ...skyCell(pick, z - 1), z };
    return { x: pick.x, y: pick.y, z };
  }

  private sendStroke(stroke: { from: Cell; to: Cell; tool: "line" | "rect" }): void {
    const cells = strokePreview(stroke.from, stroke.to, stroke.tool);
    const last = cells.at(-1) ?? stroke.from;
    const { mirror } = this.link;
    const build = this.hub.build();
    // A rectangle cut short would be another rectangle: only a line is cut to its first cells.
    const to = stroke.tool === "line" ? last : { ...stroke.to, z: stroke.from.z };
    this.link.send({
      type: "buildLine",
      payload: {
        seq: this.link.nextSeq(),
        from: stroke.from,
        to,
        shape: stroke.tool,
        slot: mirror.selected,
        facing: build.facing,
      },
    });
  }

  private setPending(stroke: { from: Cell; to: Cell; tool: "line" | "rect" } | null): void {
    this.pendingStroke = stroke;
    this.emit("world:stroke", {
      cells: stroke ? strokePreview(stroke.from, stroke.to, stroke.tool).length : null,
    });
  }

  /** The pick button: the block aimed at goes in hand, or its recipe opens (11.2). */
  private pickBlock(): void {
    const pick = this.pick();
    if (!pick || pick.kind === "sky") return;
    const found = pickedItem(this.link.mirror, lookups, pick);
    if (!found) {
      this.say("wrong_target");
      return;
    }
    if (found.facing) this.hub.setBuild({ facing: found.facing });
    this.emit("world:picked", { item: found.item });
  }

  /** Puts one mark on each cell, from a pool that grows as needed and never shrinks. */
  private showMarks(
    pool: Phaser.GameObjects.Image[],
    cells: readonly Cell[],
    frame = "ui.build.mark",
    depth = 1e6 - 1,
  ): void {
    while (pool.length < cells.length) {
      pool.push(this.add.image(0, 0, ATLAS, frame).setOrigin(0, 0).setDepth(depth));
    }
    pool.forEach((mark, i) => {
      const cell = cells[i];
      if (!cell) {
        mark.setVisible(false);
        return;
      }
      mark.setPosition(cell.x * TILE, topPy(cell.y, cell.z)).setVisible(true);
    });
  }

  /** Our own line while it is out, as the host last told us. */
  private lineOut(): NonNullable<Actor["line"]> | null {
    const news = this.link.mirror.line;
    if (!news?.at) return null;
    if (news.state === "caught" || news.state === "lost") return null;
    return { state: news.state, at: news.at };
  }

  /**
   * Tints each ground cell of a structure's footprint: green (grass 4) where
   * it fills, red (warm 2) where something already stands, as the palette has them.
   */
  private drawFootprint(cells: readonly FootCell[]): void {
    while (this.footprint.length < cells.length) {
      this.footprint.push(
        this.add
          .rectangle(0, 0, TILE, TILE, FOOT_OK, FOOT_ALPHA)
          .setOrigin(0, 0)
          .setDepth(1e6 - 1),
      );
    }
    this.footprint.forEach((mark, i) => {
      const cell = cells[i];
      if (!cell) {
        mark.setVisible(false);
        return;
      }
      mark
        .setFillStyle(cell.ok ? FOOT_OK : FOOT_TAKEN, FOOT_ALPHA)
        .setPosition(cell.x * TILE, topPy(cell.y, cell.z))
        .setVisible(true);
    });
  }

  private say(reason: RejectReason): void {
    this.emit("world:toast", { key: rejectKey(reason), vars: {} });
  }

  // Camera

  private layout(): void {
    const { width, height } = this.scale;
    this.cameras.main.setZoom(zoomFor(width, height));
  }

  /**
   * Centers the camera on a point, nudged so that every world pixel lands on
   * whole screen pixels. Half a pixel off and thin lines show between tiles.
   */
  private follow(px: number, py: number): void {
    const camera = this.cameras.main;
    const { zoom, width, height } = camera;
    // The camera zooms around its middle: screen = (world - scroll - half) * zoom + half.
    const snapped = (target: number, size: number) => {
      const half = size / 2;
      return (Math.round(target * zoom - half) + half) / zoom - half;
    };
    camera.setScroll(snapped(px, width), snapped(py, height));
  }

  /**
   * Photo mode's free pan (call 28): the stick, the keys or a drag move the
   * camera, never further than PHOTO_PAN_TILES from the player.
   */
  private panPhoto(px: number, py: number): void {
    const held = this.hub.held();
    const step = PHOTO_PAN_SPEED / this.cameras.main.zoom;
    const reach = PHOTO_PAN_TILES * TILE;
    const clampTo = (n: number, mid: number) => Math.max(mid - reach, Math.min(mid + reach, n));
    this.photoAt = {
      px: clampTo(this.photoAt.px + held.dx * step, px),
      py: clampTo(this.photoAt.py + held.dy * step, py),
    };
    this.follow(this.photoAt.px, this.photoAt.py);
  }

  /** A drag in photo mode pans too, for a finger or a mouse. */
  private dragPhoto(pointer: Phaser.Input.Pointer): void {
    if (!this.photo || !pointer.isDown) return;
    const zoom = this.cameras.main.zoom;
    this.photoAt = {
      px: this.photoAt.px - (pointer.position.x - pointer.prevPosition.x) / zoom,
      py: this.photoAt.py - (pointer.position.y - pointer.prevPosition.y) / zoom,
    };
  }

  /**
   * Takes the photo (call 28): the world canvas as drawn, mapped through the
   * filter, inside the frame, as a PNG for the UI to offer. The HUD is not
   * in it: it is drawn over the canvas, not in it.
   */
  private takePhoto(filter: PhotoFilter, frame: PhotoFrame): void {
    const day = this.link.snapshot()?.sky.day ?? 1;
    this.game.renderer.snapshot((shot) => {
      if (!(shot instanceof HTMLImageElement)) return;
      // A frame band is one world pixel wide per unit, at the zoom the world is drawn at.
      const unit = Math.max(
        1,
        Math.round((this.cameras.main.zoom * shot.width) / this.scale.width),
      );
      const inset = frameInset(frame, unit);
      const canvas = document.createElement("canvas");
      canvas.width = shot.width + inset.side * 2;
      canvas.height = shot.height + inset.side + inset.bottom;
      const context = canvas.getContext("2d");
      if (!context) return;
      context.imageSmoothingEnabled = false;
      for (const rect of frameRects(frame, unit, canvas.width, canvas.height)) {
        context.fillStyle = hexColor(rect.color);
        context.fillRect(rect.x, rect.y, rect.w, rect.h);
      }
      context.drawImage(shot, inset.side, inset.side);
      const picture = context.getImageData(inset.side, inset.side, shot.width, shot.height);
      filterPixels(picture.data, filter);
      context.putImageData(picture, inset.side, inset.side);
      this.emit("world:photo", {
        url: canvas.toDataURL("image/png"),
        name: photoName(day, new Date()),
      });
    });
  }

  /** Whole screen pixels only, so sprites never shimmer while the camera moves. */
  private snap({ px, py }: { px: number; py: number }): { px: number; py: number } {
    const zoom = this.cameras.main.zoom;
    return { px: Math.round(px * zoom) / zoom, py: Math.round(py * zoom) / zoom };
  }

  /** Counts the draw calls of each frame by listening in on the renderer. Debug only. */
  private countDrawCalls(): void {
    const renderer = this.game.renderer;
    if (!("drawElements" in renderer)) return;
    let running = 0;
    const drawElements = renderer.drawElements;
    const drawInstancedArrays = renderer.drawInstancedArrays;
    renderer.drawElements = function (...args) {
      running += 1;
      drawElements.apply(this, args);
    };
    renderer.drawInstancedArrays = function (...args) {
      running += 1;
      drawInstancedArrays.apply(this, args);
    };
    const onPost = () => {
      this.drawCalls = running;
      running = 0;
    };
    this.game.events.on(Phaser.Core.Events.POST_RENDER, onPost);
    this.cleanups.push(() => {
      this.game.events.off(Phaser.Core.Events.POST_RENDER, onPost);
      renderer.drawElements = drawElements;
      renderer.drawInstancedArrays = drawInstancedArrays;
    });
  }
}

/**
 * How solid a face is drawn. A shade shows only with full lighting; a
 * see-through block is see-through either way (D-068).
 */
function faceAlpha(face: Face, shaded: boolean): number {
  if (face.kind === "shade") return shaded ? (face.alpha ?? 1) : 0;
  return face.alpha ?? 1;
}

/** Leaves stay still for anyone who asked their system for less motion. */
function swayAllowed(): boolean {
  return (
    typeof matchMedia !== "function" || !matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

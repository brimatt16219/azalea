import { describe, expect, test } from "vitest";
import {
  activeAllele,
  balance,
  constellationDef,
  content,
  DISPLAYS,
  makePuzzle,
  museum,
  quests as questDefs,
  skyTonight,
  solvePuzzle,
} from "@azalea/content";
import type { Spell } from "@azalea/content";
import { Draft } from "./draft";
import { trendOn } from "./cafe";
import { completionOf } from "./sky";
import { findRoom } from "./rooms";
import { villagerCap } from "./villagers";
import { markerAt, reelPattern } from "./fishing";
import { Delver } from "../testing/delver";
import { HOME, World, defs, tickOfDayAt } from "../testing/game";
import { GROUND, ME, ON, SPOT, Solo, rootsAndStone } from "../testing/solo";
import type { Animal } from "./state";
import type { ItemStack } from "../world/tileEntities";
import { blockAt } from "../world/grid";
import { bodyAt } from "../movement";
import { createRng } from "../rng";

/**
 * The scripted solo run of the v0.3 wrap-up (docs/24-milestone-v0.3-spec.md,
 * build order 17, and the roadmap's done line): the v0.2 run, then the Water
 * chapter, then the Hearth from the first glint of ore to an iron tool and 15
 * dishes, with only what the island gives. The rest of the Sprout capstone
 * (150 tiles, three plots, neighbors) is its own work with its own tests, so
 * it is the one thing handed over: the quests it needs are finished and their
 * rewards are never claimed.
 */

type Cell2 = readonly [number, number];

/** Where things stand on the cobblestone yard laid north of the island (y below 0). */
const AT = {
  barrel: [0, -2],
  kiln: [2, -2],
  crucible: [4, -2],
  fire: [5, -2],
  furnace: [7, -2],
  toolBench: [9, -2],
  /** Where more chests go, as they fill: on the island first, then the yard once it is laid. */
  chests: [
    [0, 3],
    [1, 3],
    [9, -4],
    [10, -4],
    [9, -5],
    [10, -5],
    [9, -6],
    [10, -6],
    [9, -7],
    [10, -7],
    [9, -8],
    [10, -8],
    [9, -9],
    [10, -9],
    // On the magic shelf laid south of the cottages (v0.7).
    ...[31, 32, 33, 34, 35, 36].flatMap((y) => [[11, y] as const, [12, y] as const]),
    // On the Life shelf laid east of the Gale works (v0.8).
    ...[0, 1, 2, 3, 4, 5, 6].flatMap((y) => [[46, y] as const, [47, y] as const, [48, y] as const]),
  ],
  crush: [7, -1],
  springs: [
    [0, -4],
    [2, -4],
    [4, -4],
    [6, -4],
  ],
  /** The Foundry's controller. Its floor is the yard itself, in foundry bricks. */
  foundry: [3, -7],
  table: [3, -10],
  pot: [-4, -6],
  kitchenFire: [-3, -6],
  skillet: [-2, -6],
  oven: [-3, -7],
  bowl: [-4, -8],
  sink: [-2, -8],
} as const;

/** A tool with no wear left, which does nothing until it is mended. */
function worn(stack: ItemStack | null | undefined): boolean {
  const inst = stack?.inst;
  if (!inst) return false;
  if ("tool" in inst) return inst.tool.durability <= 0;
  return "durability" in inst && inst.durability <= 0;
}

/** The farm: dirt laid on the ground layer south of the island. */
const FARM: readonly Cell2[] = [0, 1, 2, 3, 4, 5, 6, 7].flatMap((x) => [
  [x, 5] as const,
  [x, 6] as const,
]);

/** Beds of plain dirt for flowers, which do not grow on farmland. */
const BEDS: readonly Cell2[] = [
  [8, 5],
  [8, 6],
];

/** What plants each crop. */
const SEED: Readonly<Record<string, string>> = {
  "item.turnip": "item.turnip_seeds",
  "item.carrot": "item.carrot_seeds",
  "item.potato": "item.potato",
  "item.onion": "item.onion_seeds",
  "item.pepper": "item.pepper_seeds",
  "item.daisy": "item.daisy_seeds",
};

/** What stays in the bag; the rest goes to a chest. */
const KEEP = new Set([
  // v0.9's tools of the hand.
  "item.thorn_charm",
  "item.wood_bucket_sap",
  "item.activation_crystal",
  "item.looking_glass",
  "item.linking_wand",
  "item.wood_axe",
  "item.stone_axe",
  "item.stone_pickaxe",
  "item.stone_hammer",
  "item.wood_hoe",
  "item.wood_rod",
  "item.wood_bucket",
  "item.wood_bucket_water",
  "item.clay_bucket",
  "item.clay_bucket_water",
  "item.clay_bucket_magma",
  "item.heartwood_planks",
  "item.heartwood_log",
  "item.twig",
  "item.cobblestone",
  "item.gravel",
  "item.sand",
  "item.dust",
  "item.clay",
  "item.pebble",
  "item.dirt",
  // For trees, the compost barrel and rope.
  "item.sapling",
  "item.leaves",
  "item.fiber",
  "item.turnip_seeds",
  "item.flax_seeds",
  "item.rope",
]);

class Hearth extends Solo {
  /** Quests handed over, whose rewards are not claimed. */
  readonly granted = new Set<string>();

  override claimAll(): void {
    this.world.tick(1);
    const claimed = new Set(this.world.player(ME).claimed);
    for (const id of Object.keys(this.world.state.quests)) {
      if (claimed.has(id) || this.granted.has(id)) continue;
      if (!this.world.player(ME).inventory.includes(null)) this.tidy();
      this.do({ type: "claimQuest", questId: id });
    }
  }

  /** A few logs at a time: a whole stack of planks at once would not fit in the bag. */
  override logsToPlanks(): void {
    const logs = Math.min(this.count("item.heartwood_log"), 16);
    if (logs > 0) this.craft("recipe.planks", logs);
  }

  /** What a recipe takes is fetched from the chests first. */
  override craft(recipeId: string, count = 1, at?: Cell2): void {
    for (const input of defs.recipe(recipeId)?.inputs ?? []) {
      const need = input.count * (input.consumed === false ? 1 : count);
      if ("item" in input.ref && this.count(input.ref.item) < need) this.pull(input.ref.item);
    }
    if (!this.world.player(ME).inventory.includes(null)) {
      const inputs = defs.recipe(recipeId)?.inputs ?? [];
      this.tidy(
        new Set([...KEEP, ...inputs.flatMap((i) => ("item" in i.ref ? [i.ref.item] : []))]),
      );
    }
    super.craft(recipeId, count, at);
  }

  override hold(item: string | null): void {
    if (item !== null && this.count(item) === 0) this.pull(item);
    // Making room never puts away what is about to be held.
    if (!this.world.player(ME).inventory.includes(null)) {
      this.tidy(item === null ? undefined : new Set([...KEEP, item]));
    }
    super.hold(item);
  }

  override place(item: string, x: number, y: number, z: number): void {
    if (this.count(item) === 0) this.pull(item);
    super.place(item, x, y, z);
  }

  // Storage

  chests(): Cell2[] {
    return [...this.world.zone.tileEntities.values()]
      .filter((entity) => entity.def === "te.wood_chest")
      .map((entity) => [entity.x, entity.y] as const);
  }

  slots(x: number, y: number): readonly (ItemStack | null)[] {
    return this.world.entity(x, y, ON)?.state.container?.slots ?? [];
  }

  /** Everything not kept in the bag goes into a chest, with a new chest when they are full. */
  tidy(keep: ReadonlySet<string> = KEEP, tools = true): void {
    // Pebbles past a few are worth more as cobblestone.
    const pebbles = Math.floor((this.count("item.pebble") - 16) / 4);
    if (pebbles > 0) this.craft("recipe.cobblestone", pebbles);
    // One stack of each kept thing stays, and every tool that is not worn out.
    const away = () => {
      const seen = new Set<string>();
      return this.world
        .player(ME)
        .inventory.map((stack, slot) => ({ stack, slot }))
        .filter(({ stack }) => {
          if (!stack) return false;
          if (defs.item(stack.item)?.tool && (tools || keep.has(stack.item))) return worn(stack);
          if (!keep.has(stack.item) || seen.has(stack.item)) return true;
          seen.add(stack.item);
          return false;
        });
    };
    if (away().length === 0) return;
    for (const [x, y] of this.chests()) {
      if (!this.slots(x, y).some((slot) => slot === null)) continue;
      this.use("open", x, y, ON);
      for (const { stack, slot } of away()) {
        if (!stack) continue;
        const moved = this.world.act(ME, {
          type: "moveItem",
          from: { c: "inv", slot },
          to: { c: "container", slot: -1 },
          count: stack.count,
        });
        if (moved === "inventory_full") break;
      }
      this.do({ type: "containerClose" });
      if (away().length === 0) return;
    }
    const spot = AT.chests.find(
      ([x, y]) =>
        this.top(x, y) === GROUND && !this.world.entity(x, y, ON) && !this.world.block(x, y, ON),
    );
    if (!spot) throw new Error(`the chests are full: ${away().map(({ stack }) => stack?.item)}`);
    const planks = "item.heartwood_planks";
    if (this.count(planks) < 8 && this.world.player(ME).inventory.includes(null)) this.pull(planks);
    this.planks(8);
    this.craft("recipe.wood_chest", 1, SPOT.workbench);
    this.place("item.wood_chest", spot[0], spot[1], ON);
    this.tidy(keep, tools);
  }

  /** How many of an item there are, in the bag and the chests. */
  total(item: string): number {
    let count = this.count(item);
    for (const [x, y] of this.chests()) {
      for (const stack of this.slots(x, y)) if (stack?.item === item) count += stack.count;
    }
    return count;
  }

  /** Takes every stack of an item out of the chests. */
  pull(item: string): number {
    if (!this.world.player(ME).inventory.includes(null)) this.tidy(new Set([...KEEP, item]));
    for (const [x, y] of this.chests()) {
      if (!this.slots(x, y).some((stack) => stack?.item === item)) continue;
      this.use("open", x, y, ON);
      for (;;) {
        const slot = this.slots(x, y).findIndex((stack) => stack?.item === item);
        const stack = this.slots(x, y)[slot];
        if (!stack) break;
        const moved = this.world.act(ME, {
          type: "moveItem",
          from: { c: "container", slot },
          to: { c: "inv", slot: -1 },
          count: stack.count,
        });
        if (moved) break;
      }
      this.do({ type: "containerClose" });
    }
    return this.count(item);
  }

  // Ground

  /** Lays cobblestone on the ground layer over every empty cell of a rectangle, from the land out. */
  pave(from: Cell2, to: Cell2, skip: (x: number, y: number) => boolean = () => false): void {
    const todo: Cell2[] = [];
    for (let y = Math.min(from[1], to[1]); y <= Math.max(from[1], to[1]); y++) {
      for (let x = Math.min(from[0], to[0]); x <= Math.max(from[0], to[0]); x++) {
        if (!skip(x, y) && this.top(x, y) === null) todo.push([x, y]);
      }
    }
    while (todo.length > 0) {
      const next = todo.findIndex(([x, y]) =>
        [
          [1, 0],
          [-1, 0],
          [0, 1],
          [0, -1],
        ].some(([dx = 0, dy = 0]) => this.world.block(x + dx, y + dy, GROUND)),
      );
      if (next < 0) throw new Error("nothing to lay the yard against");
      const [x, y] = todo.splice(next, 1)[0] ?? [0, 0];
      this.cobble(1);
      this.place("item.cobblestone", x, y, GROUND);
    }
  }

  /** A cell of the void beside the land, for a bucket of sky water. */
  voidBeside(near: Cell2): Cell2 {
    for (let r = 1; r < 30; r++) {
      for (let dy = -r; dy <= r; dy++) {
        for (let dx = -r; dx <= r; dx++) {
          const x = near[0] + dx;
          const y = near[1] + dy;
          if (this.top(x, y) !== null) continue;
          if (this.top(x + 1, y) !== null || this.top(x, y + 1) !== null) return [x, y];
        }
      }
    }
    throw new Error("no sky anywhere");
  }

  // Stone

  springs(): Cell2[] {
    return AT.springs.filter(([x, y]) => this.world.entity(x, y, ON)?.def === "te.stone_spring");
  }

  /** Takes the cobblestone the springs have made. */
  collectSprings(): void {
    for (const [x, y] of this.springs()) {
      const held = this.slots(x, y)[0];
      if (!held) continue;
      this.use("open", x, y, ON);
      this.do({
        type: "moveItem",
        from: { c: "container", slot: 0 },
        to: { c: "inv", slot: -1 },
        count: held.count,
      });
      this.do({ type: "containerClose" });
    }
  }

  /** At least this much cobblestone: from the springs once there are any, else from pebbles. */
  cobble(atLeast: number): void {
    for (let round = 0; this.count("item.cobblestone") < atLeast; round++) {
      if (round > 2000) throw new Error(`still short of ${atLeast} cobblestone`);
      if (this.springs().length > 0) {
        this.collectSprings();
        if (this.count("item.cobblestone") < atLeast) {
          this.tend();
          this.world.tick(400);
        }
        continue;
      }
      const short = atLeast - this.count("item.cobblestone");
      const pebbles = Math.min(short, Math.floor(this.count("item.pebble") / 4));
      if (pebbles > 0) this.craft("recipe.cobblestone", pebbles);
      else this.sieveDirt(1);
    }
  }

  /** Sieves dirt through the flint mesh, making the dirt first when there is none. */
  sieveDirt(times: number): void {
    for (let i = 0; i < times; i++) {
      if (this.count("item.dirt") === 0 && this.pull("item.dirt") === 0) this.dirt(1);
      this.hold("item.dirt");
      this.use("work", ...SPOT.sieve, ON);
      this.gather();
      this.tidy();
    }
  }

  /** A stone hammer with wear left in hand. */
  hammer(): void {
    const fresh = () =>
      this.world.player(ME).inventory.some((s) => s?.item === "item.stone_hammer" && !worn(s));
    if (!fresh()) {
      // A worn hammer goes into the chest; a new one is made.
      this.cobble(2);
      this.twigs(2);
      this.craft("recipe.stone_hammer", 1, SPOT.workbench);
    }
    const inHand = this.world.player(ME).inventory[this.world.player(ME).selected];
    if (inHand?.item === "item.stone_hammer" && !worn(inHand)) return;
    // Clearing a hand can move things about, so the hammer is looked for after.
    this.hold(null);
    const target = this.world.player(ME).selected;
    const slot = this.world
      .player(ME)
      .inventory.findIndex((s) => s?.item === "item.stone_hammer" && !worn(s));
    if (slot >= 0 && slot !== target) {
      this.do({
        type: "moveItem",
        from: { c: "inv", slot },
        to: { c: "inv", slot: target },
        count: 1,
      });
    }
  }

  /** Crushes one step down: cobblestone to gravel, gravel to sand, sand to dust. */
  crush(from: string, times: number): void {
    const [x, y] = AT.crush;
    for (let i = 0; i < times; i++) {
      this.place(from, x, y, ON);
      this.hammer();
      this.goNear(x, y);
      this.do({ type: "breakStart", x, y, z: ON });
      this.world.ticksUntil(() => !this.world.block(x, y, ON), 2000);
      this.gather();
    }
  }

  gravel(atLeast: number): void {
    const short = atLeast - this.count("item.gravel");
    if (short <= 0) return;
    this.cobble(short);
    this.crush("item.cobblestone", short);
  }

  sand(atLeast: number): void {
    const short = atLeast - this.count("item.sand");
    if (short <= 0) return;
    this.gravel(short);
    this.crush("item.gravel", short);
  }

  dust(atLeast: number): void {
    const short = atLeast - this.count("item.dust");
    if (short <= 0) return;
    this.sand(short);
    this.crush("item.sand", short);
  }

  // Water and clay

  /** A full bucket of water, scooped from the sky beside the barrel. */
  water(): void {
    if (this.count("item.wood_bucket_water") > 0) return;
    const [x, y] = this.voidBeside(AT.barrel);
    this.hold("item.wood_bucket");
    this.use("fill", x, y, GROUND);
  }

  /** At least this much clay from the rain barrel: dust and water. */
  clay(atLeast: number): void {
    const [x, y] = AT.barrel;
    for (let round = 0; this.count("item.clay") < atLeast; round++) {
      if (round > 200) throw new Error(`still short of ${atLeast} clay`);
      const short = atLeast - this.count("item.clay");
      const barrel = this.world.entity(x, y, ON)?.state;
      if ((barrel?.tank?.mb ?? 0) < 250) {
        this.water();
        this.hold("item.wood_bucket_water");
        this.use("pour", x, y, ON);
      }
      const waiting = barrel?.processor?.in.reduce((n, s) => n + (s?.count ?? 0), 0) ?? 0;
      if (waiting === 0) {
        this.dust(Math.min(short, 4));
        this.hold("item.dust");
        this.use("deposit", x, y, ON);
      }
      this.world.tick(200);
      if (this.world.entity(x, y, ON)?.state.processor?.out[0]) this.use("collect", x, y, ON);
    }
  }

  // Machines that work by themselves

  /** Puts things and their fuel in a kiln or furnace, waits, and takes out what it made. */
  fire(at: Cell2, item: string, count: number, makes: string): void {
    const [x, y] = at;
    const want = this.count(makes) + count;
    this.planks(count);
    this.hold(item);
    const before = this.count(item);
    this.use("deposit", x, y, ON);
    if (this.count(item) !== before - count && this.count(item) !== 0) {
      throw new Error(`the machine took ${before - this.count(item)} of ${count} ${item}`);
    }
    this.hold("item.heartwood_planks");
    this.use("deposit", x, y, ON);
    for (let round = 0; this.count(makes) < want; round++) {
      if (round > 100) throw new Error(`no ${makes} came out`);
      this.world.tick(240);
      if (this.world.entity(x, y, ON)?.state.processor?.out[0]) this.use("collect", x, y, ON);
    }
    // Fuel that was not burnt comes back.
    this.takeAll(at);
  }

  /** Empties a machine's input slots back into the bag. */
  takeAll(at: Cell2): void {
    const [x, y] = at;
    const slots = this.world.entity(x, y, ON)?.state.processor?.in ?? [];
    slots.forEach((stack, slot) => {
      if (!stack) return;
      this.goNear(x, y);
      this.do({
        type: "machineMove",
        x,
        y,
        z: ON,
        from: { c: "in", slot },
        to: { c: "inv", slot: -1 },
        count: stack.count,
      });
    });
  }

  /** A clay bucket of magma from the crucible. */
  magma(): void {
    const [x, y] = AT.crucible;
    if (this.count("item.clay_bucket") === 0) throw new Error("no clay bucket for magma");
    this.cobble(4);
    this.hold("item.cobblestone");
    this.goNear(x, y);
    this.do({
      type: "machineMove",
      x,
      y,
      z: ON,
      from: { c: "inv", slot: this.slotOf("item.cobblestone") },
      to: { c: "in", slot: -1 },
      count: 4,
    });
    this.world.ticksUntil(() => (this.world.entity(x, y, ON)?.state.tank?.mb ?? 0) >= 1000, 5000);
    this.hold("item.clay_bucket");
    this.use("fill", x, y, ON);
  }

  // Ore

  /** Swaps the mesh in the sieve. */
  setMesh(mesh: string): void {
    const [x, y] = SPOT.sieve;
    if (this.slots(x, y)[0]?.item === mesh) return;
    this.pull(mesh);
    this.use("open", x, y, ON);
    const old = this.slots(x, y)[0];
    if (old) {
      this.do({
        type: "moveItem",
        from: { c: "container", slot: 0 },
        to: { c: "inv", slot: -1 },
        count: 1,
      });
    }
    this.do({
      type: "moveItem",
      from: { c: "inv", slot: this.slotOf(mesh) },
      to: { c: "container", slot: 0 },
      count: 1,
    });
    this.do({ type: "containerClose" });
  }

  /** Sieves gravel until there are this many pieces of an ore, chests counted. */
  ore(piece: string, atLeast: number): void {
    for (let round = 0; this.count(piece) < atLeast; round++) {
      if (round > 3000) throw new Error(`still short of ${atLeast} ${piece}`);
      if (round % 20 === 0 && this.pull(piece) >= atLeast) return;
      this.gravel(1);
      this.hold("item.gravel");
      this.use("work", ...SPOT.sieve, ON);
      this.gather();
      if (round % 10 === 9) this.tidy(new Set([...KEEP, piece]));
      if (round % 40 === 39) this.tend();
    }
  }

  /** Chunks of an ore, four pieces each. */
  chunks(ore: string, count: number): void {
    const chunk = `item.${ore}_chunk`;
    const short = count - this.count(chunk);
    if (short <= 0) return;
    this.ore(`item.${ore}_piece`, short * 4);
    this.craft(`recipe.${ore}_chunk`, short, SPOT.workbench);
  }

  /** Ingots from the furnace, a chunk each. */
  smelt(metal: string, count: number): void {
    const ingot = `item.${metal}_ingot`;
    const short = count - this.count(ingot);
    if (short <= 0) return;
    this.chunks(metal, short);
    this.fire(AT.furnace, `item.${metal}_chunk`, short, ingot);
  }

  /** A furnace, with its compressed cobblestone. */
  furnace(): void {
    this.cobble(85);
    this.craft("recipe.compress_cobblestone_x1", 9, SPOT.workbench);
    this.craft("recipe.compress_cobblestone_x2", 1, SPOT.workbench);
    if (this.count("item.brick") < 2) this.pull("item.brick");
    this.craft("recipe.furnace", 1, SPOT.workbench);
  }

  // The Foundry

  /** Holds something and puts it in a machine. */
  give(item: string, at: Cell2, z = ON): void {
    this.hold(item);
    this.use("deposit", at[0], at[1], z);
  }

  /** Waits for the Foundry to melt everything in it. */
  melted(): void {
    const [x, y] = AT.foundry;
    this.world.ticksUntil(() => {
      const state = this.world.entity(x, y, ON)?.state;
      const left = state?.processor?.in.some(Boolean) ?? false;
      return !left && (state?.foundry?.melting.length ?? 0) === 0;
    }, 20_000);
  }

  /** What the Foundry's tank holds of a molten metal. */
  molten(metal: string): number {
    const tank = this.world.entity(...AT.foundry, ON)?.state.foundry?.tank ?? [];
    return tank.find((entry) => entry.fluid === `fluid.molten_${metal}`)?.mb ?? 0;
  }

  /** Casts with a cast on the table until it has made this many, taking each one out. */
  cast(cast: string, makes: string, count: number): void {
    const [x, y] = AT.table;
    const table = () => this.world.entity(x, y, ON)?.state.processor;
    const inTable = table()?.in[0]?.item;
    if (inTable && inTable !== cast) {
      this.goNear(x, y);
      this.do({
        type: "machineMove",
        x,
        y,
        z: ON,
        from: { c: "in", slot: 0 },
        to: { c: "inv", slot: -1 },
        count: 1,
      });
    }
    if (table()?.in[0]?.item !== cast) this.give(cast, AT.table);
    const want = this.count(makes) + count;
    for (let round = 0; this.count(makes) < want; round++) {
      if (round > 100) throw new Error(`the table made no ${makes}`);
      this.world.tick(40);
      if (table()?.out[0]) this.use("collect", x, y, ON);
    }
  }

  // Food

  /** What the farm is growing toward, in the bag and the chests. Empty until it is laid. */
  wants: Readonly<Record<string, number>> = {};

  /** Lays the farm: tilled dirt for crops, and plain dirt beside it for flowers. */
  farm(wants: Readonly<Record<string, number>>): void {
    // Laid from where there is room to stand, outward.
    const reachable = ([x, y]: Cell2) => {
      try {
        this.goNear(x, y);
        return true;
      } catch {
        return false;
      }
    };
    const bare = [...FARM, ...BEDS].filter(([x, y]) => this.top(x, y) === null);
    while (bare.length > 0) {
      const next = bare.findIndex(reachable);
      if (next < 0) throw new Error("nowhere to stand to lay the farm");
      const [x, y] = bare.splice(next, 1)[0] ?? [0, 0];
      if (this.count("item.dirt") === 0 && this.pull("item.dirt") === 0) this.dirt(1);
      this.place("item.dirt", x, y, GROUND);
    }
    for (const [x, y] of FARM) {
      if (!this.world.block(x, y, GROUND)?.startsWith("block.farmland")) {
        this.hold("item.wood_hoe");
        this.use("till", x, y, GROUND);
      }
    }
    this.wants = wants;
    this.tend();
  }

  /** What is still short, counting what is growing. */
  short(): string[] {
    return Object.entries(this.wants)
      .filter(([item, n]) => this.total(item) + this.planted(item) < n)
      .map(([item]) => item);
  }

  /** One round of the farm: plant what is short, water the thirsty, pick the ripe. */
  tend(): void {
    if (Object.keys(this.wants).length === 0) return;
    const sow = (cells: readonly Cell2[], flowers: boolean) => {
      for (const [x, y] of cells) {
        const crop = this.world.entity(x, y, ON);
        if (!crop) {
          const seed = this.short()
            .filter((item) => (item === "item.daisy") === flowers)
            .map((item) => SEED[item])
            .find((item) => item && (this.count(item) > 0 || this.pull(item) > 0));
          if (!seed) continue;
          // Bare farmland goes back to dirt in time.
          if (!flowers && !this.world.block(x, y, GROUND)?.startsWith("block.farmland")) {
            this.hold("item.wood_hoe");
            this.use("till", x, y, GROUND);
          }
          this.goNear(x, y);
          const refused = this.world.act(ME, {
            type: "place",
            slot: this.slotOf(seed),
            x,
            y,
            z: ON,
          });
          if (refused) {
            throw new Error(`${seed} on ${this.world.block(x, y, GROUND)} was refused: ${refused}`);
          }
          continue;
        }
        if (crop.state.growable?.thirsty) {
          this.water();
          this.hold("item.wood_bucket_water");
          this.use("water", x, y, GROUND);
        }
        this.goNear(x, y);
        if (this.world.act(ME, { type: "interact", verb: "harvest", x, y, z: ON }) === undefined) {
          this.gather();
        }
      }
    };
    sow(FARM, false);
    sow(BEDS, true);
  }

  /** Tends the farm until the bag and chests hold what is wanted. */
  grow(): void {
    const done = () => Object.entries(this.wants).every(([item, n]) => this.total(item) >= n);
    for (let round = 0; !done(); round++) {
      if (round > 400) throw new Error(`the farm never grew ${this.short()}`);
      this.tend();
      this.world.tick(600);
      if (round % 4 === 3) this.mowGrass();
    }
  }

  /** How many of a crop or flower are growing. */
  planted(item: string): number {
    const name = item.replace("item.", "");
    return [...FARM, ...BEDS].filter(([x, y]) => {
      const def = this.world.entity(x, y, ON)?.def;
      return def === `te.crop_${name}` || def === `te.flower_${name}`;
    }).length;
  }

  /** Sieves dirt until there is a seed, unless the farm has already grown its crop. */
  seed(seed: string): void {
    const crop = Object.keys(SEED).find((item) => SEED[item] === seed);
    const want = crop ? (this.wants[crop] ?? 0) : 0;
    if (crop && this.total(crop) + this.planted(crop) >= want) return;
    for (let round = 0; this.count(seed) === 0 && this.pull(seed) === 0; round++) {
      if (round > 400) throw new Error(`no ${seed} from the sieve`);
      this.sieveDirt(1);
    }
  }

  /** Casts off the edge of the island and reels in one fish. */
  fish(): string {
    const [x, y] = this.voidBeside(FARM[0] ?? [0, 5]);
    this.hold("item.wood_rod");
    this.goNear(x, y);
    const before = new Set(Object.keys(this.world.player(ME).catches));
    const caught = () =>
      this.world.player(ME).inventory.filter((s) => s && defs.item(s.item)?.tags.includes("fish"));
    const had = caught().reduce((n, s) => n + (s?.count ?? 0), 0);
    for (let tries = 0; tries < 20; tries++) {
      this.do({ type: "cast", x, y, z: GROUND });
      this.world.ticksUntil(() => this.world.player(ME).fishing?.state === "bite", 20_000);
      this.do({ type: "fishInput", kind: "hook", slackTicks: 0 });
      for (let hits = 0; this.world.player(ME).fishing && hits < 10; hits++) {
        const line = this.world.player(ME).fishing;
        if (!line) break;
        const pattern = reelPattern(new Draft(this.world.state, this.world.ctx, 0), line);
        const inZone = () => {
          const at = markerAt(pattern, this.world.state.tick - line.reelStartTick);
          return at >= pattern.zoneFrom && at <= pattern.zoneTo;
        };
        this.world.ticksUntil(inZone, 2000);
        this.do({ type: "fishInput", kind: "tap", slackTicks: 0 });
      }
      this.world.ticksUntil(() => !this.world.player(ME).fishing, 400);
      const now = caught().reduce((n, s) => n + (s?.count ?? 0), 0);
      if (now > had) {
        const fresh = Object.keys(this.world.player(ME).catches).find((id) => !before.has(id));
        return fresh ?? "again";
      }
    }
    throw new Error("nothing bit in twenty casts");
  }

  /** A fish in the bag, any kind. */
  aFish(): string {
    const isFish = (stack: ItemStack | null) =>
      stack !== null && defs.item(stack.item)?.tags.includes("fish") === true;
    const held = this.world.player(ME).inventory.find(isFish);
    if (held) return held.item;
    for (const [x, y] of this.chests()) {
      const stored = this.slots(x, y).find(isFish);
      if (stored) return stored.item;
    }
    throw new Error("no fish");
  }

  /** Puts one of each thing in a station, cooks, and takes the dish out. Returns the dish. */
  cook(at: Cell2, items: readonly string[]): string {
    const [x, y] = at;
    this.tidy(new Set([...KEEP, ...items]));
    for (const item of items) {
      if (this.count(item) === 0) this.pull(item);
      if (this.count(item) < items.filter((one) => one === item).length) {
        throw new Error(`not enough ${item} to cook ${items}: ${this.count(item)}`);
      }
    }
    this.use("open", x, y, ON);
    items.forEach((item, slot) => {
      this.do({
        type: "moveItem",
        from: { c: "inv", slot: this.slotOf(item) },
        to: { c: "container", slot },
        count: 1,
      });
    });
    this.do({ type: "containerClose" });
    this.goNear(x, y);
    this.do({ type: "cook", x, y, z: ON });
    this.world.ticksUntil(() => this.world.entity(x, y, ON)?.state.cooking?.doneAtTick === null);
    const dish = this.slots(x, y).findIndex((stack) => stack?.inst && "dish" in stack.inst);
    const made = this.slots(x, y)[dish];
    if (!made) throw new Error(`nothing cooked from ${items}`);
    this.use("open", x, y, ON);
    this.do({
      type: "moveItem",
      from: { c: "container", slot: dish },
      to: { c: "inv", slot: -1 },
      count: made.count,
    });
    this.do({ type: "containerClose" });
    return made.item;
  }

  /** A clay bucket, shaped at the workbench and fired in the kiln. */
  clayBucket(): void {
    this.clay(3);
    this.craft("recipe.clay_bucket_raw", 1, SPOT.workbench);
    this.fire(AT.kiln, "item.clay_bucket_raw", 1, "item.clay_bucket");
  }

  /** One more stone spring: magma meets water. */
  spring(at: Cell2): void {
    this.magma();
    this.water();
    this.cobble(4);
    this.craft("recipe.stone_spring", 1, SPOT.workbench);
    this.place("item.stone_spring", at[0], at[1], ON);
  }
}

/** The Water chapter: the barrel, clay, the kiln, bricks, the crucible, magma and the first spring. */
function water(me: Hearth): void {
  me.tidy();
  // A strip of yard north of the island for the first machines.
  me.pave([0, -1], [7, -1]);
  me.pave([0, -2], [5, -2]);
  me.rope(1);
  me.planks(6);
  me.craft("recipe.rain_barrel", 1, SPOT.workbench);
  me.place("item.rain_barrel", ...AT.barrel, ON);
  me.claimAll();

  me.clay(4);
  me.claimAll();
  me.cobble(8);
  me.craft("recipe.kiln", 1, SPOT.workbench);
  me.place("item.kiln", ...AT.kiln, ON);
  me.claimAll();

  me.clay(8);
  me.fire(AT.kiln, "item.clay", 8, "item.brick");
  me.claimAll();

  me.clay(6);
  me.craft("recipe.crucible_raw", 1, SPOT.workbench);
  me.fire(AT.kiln, "item.crucible_raw", 1, "item.crucible");
  me.place("item.crucible", ...AT.crucible, ON);
  me.cobble(4);
  me.craft("recipe.campfire", 1, SPOT.workbench);
  me.place("item.campfire", ...AT.fire, ON);
  me.claimAll();

  me.clayBucket();
  me.magma();
  me.claimAll();
  me.pave([0, -3], [7, -4]);
  // The magma already held goes into the first spring.
  me.water();
  me.cobble(4);
  me.craft("recipe.stone_spring", 1, SPOT.workbench);
  me.place("item.stone_spring", ...AT.springs[0], ON);
  me.claimAll();
}

/** The Sprout capstone is handed over, with every quest it needs. Their rewards stay unclaimed. */
function bloom(me: Hearth): void {
  // Exactly the capstone and what it needs, less what was already played.
  const needs = (id: string): string[] => [
    id,
    ...(questDefs.find((quest) => quest.id === id)?.needs ?? []).flatMap(needs),
  ];
  for (const id of needs("quest.sprout.first_petal")) {
    if (!me.done(id)) me.granted.add(id);
  }
  me.world.step({ type: "finishQuests", quests: ["quest.sprout.first_petal"], flags: ["bloom.1"] });
  // The Blooming itself is handed over too: the first petal is open.
  me.world.state = { ...me.world.state, blooms: Math.max(me.world.state.blooms, 1) };

  // Three more springs, then the yard.
  for (const at of AT.springs.slice(1)) me.spring(at);
  me.pave([-5, -1], [10, -12], FOUNDRY_FLOOR);
  me.claimAll();

  // The farm goes in now, at the turn of spring into summer, and is tended between jobs:
  // spring crops rest in summer and grow again in autumn. Onion and pepper seeds are planted
  // as the sieve turns them up (a summer and autumn crop, where strawberries need spring).
  me.farm({
    "item.turnip": 9,
    "item.carrot": 6,
    "item.potato": 5,
    "item.daisy": 3,
    "item.onion": 2,
    "item.pepper": 1,
  });
}

const FOUNDRY_FLOOR = (x: number, y: number) => x >= 2 && x <= 4 && y >= -9 && y <= -7;

/** Ore and fire, and the Foundry, to an iron pickaxe. */
function forge(me: Hearth): void {
  // Copper and tin through the flint mesh.
  me.setMesh("item.flint_mesh");
  me.ore("item.copper_piece", 1);
  me.claimAll();
  me.furnace();
  me.place("item.furnace", ...AT.furnace, ON);
  me.smelt("copper", 1);
  me.claimAll();
  me.planks(4);
  me.pull("item.flint");
  me.craft("recipe.tool_bench", 1, SPOT.workbench);
  me.place("item.tool_bench", ...AT.toolBench, ON);
  me.claimAll();

  // Foundry bricks: seared clay fired in the kiln.
  me.clay(30);
  // Sand is crushed from gravel, so it comes first.
  me.sand(15);
  me.gravel(15);
  me.craft("recipe.seared_clay", 15, SPOT.workbench);
  me.claimAll();
  me.fire(AT.kiln, "item.seared_clay", 30, "item.foundry_brick");
  me.claimAll();

  // The Foundry: a second furnace, copper for its pieces, and the ring on a brick floor.
  me.furnace();
  me.smelt("copper", 5);
  me.clayBucket();
  me.craft("recipe.foundry", 1, SPOT.workbench);
  me.craft("recipe.foundry_drain", 1, SPOT.workbench);
  me.craft("recipe.foundry_faucet", 1, SPOT.workbench);
  me.craft("recipe.casting_table", 1, SPOT.workbench);
  for (let y = -9; y <= -7; y++) {
    for (let x = 2; x <= 4; x++) me.place("item.foundry_brick", x, y, GROUND);
  }
  me.place("item.foundry", ...AT.foundry, ON);
  me.place("item.foundry_drain", 4, -8, ON);
  me.place("item.foundry_faucet", 3, -9, ON);
  for (const [x, y] of [
    [2, -7],
    [4, -7],
    [2, -8],
    [2, -9],
    [4, -9],
  ] as const) {
    me.place("item.foundry_brick", x, y, ON);
  }
  me.place("item.casting_table", ...AT.table, ON);
  me.claimAll();
  me.expectDone("quest.hearth.formed");

  // Magma in through the drain.
  me.magma();
  me.hold("item.clay_bucket_magma");
  me.use("pour", 4, -8, ON);
  me.claimAll();

  // Casts: a pattern carved, pressed into clay, fired.
  me.clay(4);
  for (const shape of ["ingot", "pickaxe_head"]) {
    me.planks(2);
    me.craft(`recipe.pattern_${shape}`, 1, AT.toolBench);
    me.craft(`recipe.cast_${shape}_unfired`, 1, SPOT.workbench);
    me.fire(AT.kiln, `item.cast_${shape}_unfired`, 1, `item.cast_${shape}`);
  }
  me.claimAll();

  // Bronze: three copper to one tin, cast into ingots.
  me.smelt("copper", 3);
  me.smelt("tin", 1);
  me.give("item.copper_ingot", AT.foundry);
  me.give("item.tin_ingot", AT.foundry);
  me.melted();
  me.use("toggle", 3, -9, ON);
  me.cast("item.cast_ingot", "item.bronze_ingot", 4);
  me.claimAll();

  // Copper for the kitchen and the mesh, melted two ingots a chunk.
  me.chunks("copper", 4);
  me.give("item.copper_chunk", AT.foundry);
  me.melted();
  me.cast("item.cast_ingot", "item.copper_ingot", 8);

  // A copper mesh finds iron.
  me.craft("recipe.copper_nuggets", 1, SPOT.workbench);
  me.rope(2);
  me.craft("recipe.copper_mesh", 1, SPOT.workbench);
  me.setMesh("item.copper_mesh");
  me.claimAll();
  me.chunks("iron", 2);
  me.give("item.iron_chunk", AT.foundry);
  me.melted();
  me.cast("item.cast_pickaxe_head", "item.iron_pickaxe_head", 1);
  me.cast("item.cast_ingot", "item.iron_ingot", 1);

  // The pickaxe, put together at the Tool Bench.
  me.twigs(2);
  me.craft("recipe.wood_handle", 1, AT.toolBench);
  me.forage("item.fiber", 2);
  me.craft("recipe.wood_binding", 1, AT.toolBench);
  for (const part of ["item.iron_pickaxe_head", "item.wood_handle", "item.wood_binding"]) {
    if (me.count(part) === 0) me.pull(part);
  }
  me.goNear(...AT.toolBench);
  me.do({
    type: "toolBuild",
    head: me.slotOf("item.iron_pickaxe_head"),
    handle: me.slotOf("item.wood_handle"),
    binding: me.slotOf("item.wood_binding"),
    x: AT.toolBench[0],
    y: AT.toolBench[1],
    z: ON,
  });
  me.claimAll();
}

/** A kitchen, a farm and a line off the edge: 15 different dishes. */
function kitchen(me: Hearth): void {
  me.pave([-5, -1], [-1, -9]);
  me.craft("recipe.pot", 1, SPOT.workbench);
  me.place("item.pot", ...AT.pot, ON);
  me.cobble(4);
  me.craft("recipe.campfire", 1, SPOT.workbench);
  me.place("item.campfire", ...AT.kitchenFire, ON);
  me.twigs(1);
  me.craft("recipe.skillet", 1, SPOT.workbench);
  me.place("item.skillet", ...AT.skillet, ON);
  me.planks(3);
  me.craft("recipe.mixing_bowl", 1, SPOT.workbench);
  me.place("item.mixing_bowl", ...AT.bowl, ON);
  me.clayBucket();
  me.cobble(4);
  me.craft("recipe.sink", 1, SPOT.workbench);
  me.place("item.sink", ...AT.sink, ON);
  if (me.count("item.brick") + me.pull("item.brick") < 8) {
    me.clay(8 - me.count("item.brick"));
    me.fire(AT.kiln, "item.clay", me.count("item.clay"), "item.brick");
  }
  me.craft("recipe.oven", 1, SPOT.workbench);
  me.place("item.oven", ...AT.oven, ON);
  me.claimAll();

  me.seed("item.onion_seeds");
  me.seed("item.pepper_seeds");
  me.grow();
  me.claimAll();

  // A wooden rod: a hook, a handle and a binding.
  me.planks(1);
  me.craft("recipe.wood_hook", 1, AT.toolBench);
  me.twigs(2);
  me.craft("recipe.wood_handle", 1, AT.toolBench);
  me.forage("item.fiber", 2);
  me.craft("recipe.wood_binding", 1, AT.toolBench);
  for (const part of ["item.wood_hook", "item.wood_handle", "item.wood_binding"]) {
    if (me.count(part) === 0) me.pull(part);
  }
  me.goNear(...AT.toolBench);
  me.do({
    type: "toolBuild",
    head: me.slotOf("item.wood_hook"),
    handle: me.slotOf("item.wood_handle"),
    binding: me.slotOf("item.wood_binding"),
    x: AT.toolBench[0],
    y: AT.toolBench[1],
    z: ON,
  });
  for (let i = 0; i < 3; i++) me.fish();
  me.claimAll();

  const cup = () => {
    me.craft("recipe.water_cup", 1, AT.sink);
    return "item.water_cup";
  };
  const dishes = [
    me.cook(AT.pot, ["item.turnip", cup()]),
    me.cook(AT.pot, ["item.daisy", cup()]),
    me.cook(AT.pot, ["item.turnip", "item.carrot", "item.potato"]),
    me.cook(AT.pot, ["item.carrot"]),
    me.cook(AT.pot, [me.aFish(), "item.potato", cup()]),
    me.cook(AT.skillet, [me.aFish()]),
    me.cook(AT.skillet, ["item.turnip"]),
    me.cook(AT.skillet, ["item.potato", "item.onion"]),
    me.cook(AT.bowl, ["item.daisy", "item.turnip", "item.carrot"]),
    me.cook(AT.bowl, ["item.turnip", "item.carrot", "item.potato"]),
    me.cook(AT.bowl, ["item.turnip"]),
    me.cook(AT.skillet, ["item.pepper", "item.turnip", "item.carrot"]),
    me.cook(AT.oven, ["item.turnip", "item.carrot", "item.potato"]),
    me.cook(AT.oven, ["item.turnip"]),
    me.cook(AT.oven, [me.aFish(), "item.onion", "item.daisy"]),
  ];
  me.claimAll();
  if (new Set(dishes).size !== dishes.length) throw new Error(`a dish came twice: ${dishes}`);
}

// The Hearth capstone (docs/25-milestone-v0.4-spec.md, section 14 and build order 21).

/**
 * What the run hands over rather than makes: the stocks a town is built
 * from (planks by the hundred, bricks, ingots, linen, glass) and the
 * Hospitality ingredients Hazel sells. Making them is the v0.3 run again at
 * a larger scale. Everything v0.4 adds is played with its own verbs.
 */
const HANDED: Record<string, number> = {};

function given(me: Hearth, item: string, count: number): void {
  HANDED[item] = (HANDED[item] ?? 0) + count;
  const max = defs.item(item)?.maxStack ?? 1;
  let left = count;
  while (left > 0) {
    const inventory = [...me.world.player(ME).inventory];
    let slot = inventory.findIndex((stack) => stack === null);
    if (slot < 0) {
      me.tidy();
      slot = me.world.player(ME).inventory.findIndex((stack) => stack === null);
      if (slot < 0) throw new Error(`no room in the bag for ${item}`);
      inventory.splice(0, inventory.length, ...me.world.player(ME).inventory);
    }
    const put = Math.min(left, max);
    inventory[slot] = { item, count: put };
    me.world.patch(ME, { inventory });
    left -= put;
  }
}

/** Plays on to the next 6:00, and claims what came of it. */
function dawn(me: Hearth): void {
  const day = me.world.state.clock.day;
  me.world.ticksUntil(() => me.world.state.clock.day > day, DAY_TICKS + 100);
  me.claimAll();
}

const HOUR_TICKS = balance.time.ticksPerHour;
const DAY_TICKS = balance.time.hoursPerDay * HOUR_TICKS;

/** Eight cottages in two rows south of the farm, each a home: a bed, a torch and a stool. */
const COTTAGES: readonly Cell2[] = [
  [-21, 8],
  [-14, 8],
  [-7, 8],
  [0, 8],
  [7, 8],
  [14, 8],
  [-7, 16],
  [0, 16],
];

/** Stands the player inside a cottage-to-be, on the layer its floor will fill. */
function standIn(me: Hearth, x: number, y: number): void {
  me.world.patch(ME, { body: { ...me.world.player(ME).body, x: x + 0.5, y: y + 0.5, h: 2 * ON } });
}

function talkTo(me: Hearth, id: string): void {
  const villager = me.world.state.villagers[id];
  if (!villager) throw new Error(`${id} is not on the island`);
  const { x, y, z } = { x: Math.floor(villager.pos.x), y: Math.floor(villager.pos.y), z: ON };
  me.goNear(x, y);
  me.do({ type: "interact", verb: "talk", x, y, z });
}

/** Eight homes, the villagers who come to them, a notice board and three projects. */
function town(me: Hearth): void {
  for (const [ox, oy] of COTTAGES) {
    me.tidy();
    given(me, "item.kit_cottage", 1);
    standIn(me, ox + 1, oy + 1);
    me.do({
      type: "kitPlace",
      slot: me.slotOf("item.kit_cottage"),
      rotation: 0,
      x: ox,
      y: oy,
      z: GROUND,
    });
    given(me, "item.bed", 1);
    given(me, "item.torch", 1);
    given(me, "item.stool", 1);
    me.place("item.bed", ox + 4, oy + 2, ON);
    me.place("item.torch", ox + 5, oy + 4, ON);
    me.place("item.stool", ox + 2, oy + 4, ON);
  }
  // Coral comes once three kinds of fish have been found.
  // Fish bite by the hour, so a cast that brings no new kind waits an hour for the next.
  for (let i = 0; i < 40 && (me.world.state.counters["fish_found"] ?? 0) < 3; i++) {
    if (me.fish() === "again") me.world.tick(HOUR_TICKS);
  }
  // Posy comes to an island with a loom.
  given(me, "item.loom", 1);
  me.place("item.loom", ...me.freeCell(), ON);
  dawn(me);
  dawn(me);
  const here = Object.keys(me.world.state.villagers);
  if (here.length < 8) {
    const draft = new Draft(me.world.state, me.world.ctx, 0);
    const zone = draft.zone(HOME);
    const beds = [...me.world.zone.tileEntities.values()].filter((one) => one.def === "te.bed");
    const rooms = beds.map((bed) => (zone ? JSON.stringify(findRoom(draft, zone, bed)) : "-"));
    throw new Error(
      `only ${here.length} villagers came: ${here.join(" ")}; blooms ${me.world.state.blooms} cap ${villagerCap(draft)}; ${rooms.join(" ")}`,
    );
  }
  // Everyone is met, and a notice board goes up in the plaza.
  for (const id of here) talkTo(me, id);
  given(me, "item.notice_board", 1);
  me.place("item.notice_board", ...me.freeCell(), ON);
  me.tidy();
  me.claimAll();
  me.expectDone("quest.hearth.six_neighbors");
  me.expectDone("quest.hearth.eight_housed");
}

/** The three projects, on open sky north of the yard: the Town Hearth first. */
const PROJECTS: readonly (readonly [string, Cell2])[] = [
  ["project.town_hearth", [-21, -21]],
  ["project.clock_tower", [-12, -21]],
  ["project.fishing_pier", [-6, -21]],
];

/** Places a project's site, gives it what it needs and waits for the morning it opens. */
function project(me: Hearth, id: string, [ox, oy]: Cell2): void {
  const def = defs.project(id);
  const shape = def ? defs.structure(def.structure) : undefined;
  const piece = shape?.pieces?.find((one) => one.te === def?.piece);
  if (!def || !piece) throw new Error(`no ${id}`);
  const site = { x: ox + piece.dx, y: oy + piece.dy, z: GROUND + piece.dz };
  standIn(me, ox - 1, oy + 1);
  me.do({ type: "projectPlace", project: id, rotation: 0, x: ox, y: oy, z: GROUND });
  for (const need of def.needs) {
    // The soup is cooked on the island; the stocks are handed over.
    if (need.item === "item.turnip_soup") {
      if (me.count(need.item) === 0) me.pull(need.item);
    } else given(me, need.item, need.count);
    while (me.count(need.item) > 0 && !me.world.state.projects[id]?.full) {
      me.hold(need.item);
      standIn(me, site.x - 1, site.y);
      // Refused once this need is met: the rest stays in the bag.
      if (me.world.act(ME, { type: "interact", verb: "donate", ...site })) break;
    }
  }
  if (!me.world.state.projects[id]?.full) throw new Error(`${id} is not full`);
  dawn(me);
  if (!me.world.state.flags[id]) throw new Error(`${id} did not open`);
}

/** Enough of something in the bag: from the island first, handed over only if it has none. */
function ensure(me: Hearth, item: string, count: number): void {
  if (me.count(item) < count) me.pull(item);
  if (me.count(item) < count) given(me, item, count - me.count(item));
}

/** Free ground on the island or the yard: nothing standing on it and nothing above. */
function freeGround(me: Hearth, x: number, y: number): boolean {
  return (
    me.top(x, y) === GROUND &&
    !me.world.entity(x, y, ON) &&
    !me.world.block(x, y, ON) &&
    !me.world.block(x, y, ON + 1)
  );
}

/** Ten more dishes, the new ones of Hospitality among them, and a feast at a laid table. */
function hospitality(me: Hearth): void {
  const cup = () => {
    me.craft("recipe.water_cup", 1, AT.sink);
    return "item.water_cup";
  };
  const plan: [Cell2, string[]][] = [
    [AT.pot, ["item.tomato", "item.tomato", "item.onion"]],
    [AT.pot, ["item.milk", "item.sugar", "item.flour"]],
    [AT.skillet, ["item.carrot", "item.sugar"]],
    [AT.skillet, ["item.egg", "item.egg", "item.onion"]],
    [AT.skillet, ["item.flour", "item.egg", "item.milk"]],
    [AT.skillet, ["fish", "item.potato", "item.flour"]],
    [AT.oven, ["item.flour", "cup"]],
    [AT.oven, ["item.egg", "item.milk", "item.sugar"]],
    [AT.oven, ["item.butter", "item.flour", "item.sugar"]],
    [AT.bowl, ["item.egg", "item.turnip"]],
  ];
  const dishes: string[] = [];
  for (const [at, wanted] of plan) {
    const items = wanted.map((one) => (one === "fish" ? me.aFish() : one === "cup" ? cup() : one));
    for (const item of new Set(items)) ensure(me, item, items.filter((one) => one === item).length);
    dishes.push(me.cook(at, items));
  }
  if (new Set(dishes).size !== dishes.length) throw new Error(`a dish came twice: ${dishes}`);
  me.claimAll();

  // The dining table of the eight homes' reward: two pieces, a stool and three dishes on it.
  let spot: Cell2 | undefined;
  for (let y = -12; y <= 3 && !spot; y++) {
    for (let x = -5; x <= 9 && !spot; x++) {
      if (freeGround(me, x, y) && freeGround(me, x + 1, y) && freeGround(me, x, y + 1))
        spot = [x, y];
    }
  }
  if (!spot) throw new Error("no room for a table");
  const [tx, ty] = spot;
  ensure(me, "item.dining_table", 2);
  ensure(me, "item.stool", 1);
  me.place("item.dining_table", tx, ty, ON);
  me.place("item.dining_table", tx + 1, ty, ON);
  me.place("item.stool", tx, ty + 1, ON);
  const laid = [...new Set(dishes)].slice(0, 3);
  laid.forEach((dish, index) => {
    const x = tx + (index < 2 ? 0 : 1);
    if (me.count(dish) === 0) me.pull(dish);
    me.use("open", x, ty, ON);
    me.do({
      type: "moveItem",
      from: { c: "inv", slot: me.slotOf(dish) },
      to: { c: "container", slot: index % 2 },
      count: 1,
    });
    me.do({ type: "containerClose" });
  });
  me.goNear(tx, ty + 1);
  me.do({ type: "interact", verb: "sit", x: tx, y: ty + 1, z: ON });
  me.world.tick(5);
  me.claimAll();
  me.expectDone("quest.hearth.first_feast");
  me.expectDone("quest.hearth.twenty_five_dishes");
  me.expectDone("quest.hearth.island_drifts");
}

/** The Azalea, where a Bloom opens. */
const AZALEA = [2, 3] as const;

/**
 * A blade from the tool bench, then dawn: Mosswood docks east of the island.
 * The whole Rootcellar is played by the scripted delver (testing/delver.ts),
 * fights by its dodge rule, and the second petal opens at the Azalea.
 */
function adventure(me: Hearth): void {
  me.tidy();
  me.planks(2);
  me.twigs(2);
  me.forage("item.fiber", 2);
  me.craft("recipe.twig_blade", 1, AT.toolBench);
  me.claimAll();
  me.expectDone("quest.hearth.a_blade");
  me.do({
    type: "equip",
    from: { c: "inv", slot: me.slotOf("item.twig_blade") },
    to: { c: "weapon", slot: 0 },
  });
  // Something to eat in the dark: the island's own soups.
  for (let i = 0; i < 12; i++) {
    ensure(me, "item.turnip", 1);
    me.craft("recipe.water_cup", 1, AT.sink);
    me.cook(AT.pot, ["item.turnip", "item.water_cup"]);
  }

  dawn(me);
  const dungeon = content.dungeons.find((one) => one.id === "dungeon.rootcellar");
  if (!dungeon || !me.world.state.zones[dungeon.template]) throw new Error("Mosswood did not dock");
  const [px, py] = dungeon.dock.at;
  me.goNear(px - 1, py);
  me.do({ type: "interact", verb: "travel", x: px, y: py, z: ON });

  const food = ["item.turnip_soup"];
  const soothed = (creature: string) =>
    me.world.state.zones[dungeon.template]?.dungeon?.soothed.includes(creature) ?? false;
  const first = new Delver(me.world, ME, dungeon, { food, pickaxe: "item.iron_pickaxe" });
  first.run(() => soothed(dungeon.miniBoss));
  me.world.tick(5);
  const second = new Delver(me.world, ME, dungeon, {
    food,
    pickaxe: "item.iron_pickaxe",
    item: "item.ember_lantern",
  });
  second.report.rooms.push(...first.report.rooms);
  second.run(() => soothed(dungeon.keeper));
  me.world.tick(5);
  DELVED.rolls = first.report.rolls + second.report.rolls;
  DELVED.sec = (first.report.ticks + second.report.ticks) / 20;
  DELVED.rooms = new Set(second.report.rooms).size;

  // Home by the gangplank, and the Blooming.
  const zone = me.world.state.zones[dungeon.template];
  const plank = [...(zone?.tileEntities.values() ?? [])].find((one) => one.def === "te.gangplank");
  if (!plank) throw new Error("no gangplank in Mosswood");
  me.world.patch(ME, {
    body: { ...me.world.player(ME).body, x: plank.x + 0.5, y: plank.y + 1.5 },
  });
  me.do({ type: "interact", verb: "travel", x: plank.x, y: plank.y, z: plank.z });
  me.claimAll();
  for (const id of [
    "roll",
    "soothed",
    "accessory",
    "into_the_rootcellar",
    "ember_lantern",
    "old_mossback",
  ])
    me.expectDone(`quest.hearth.${id}`);
  me.expectDone("quest.hearth.ready_to_bloom");
  me.goNear(...AZALEA);
  me.do({ type: "interact", verb: "bloom", x: AZALEA[0], y: AZALEA[1], z: ON });
  me.world.ticksUntil(() => me.world.state.flags["bloom.2"] === true, 20 * 120);
  me.claimAll();
  me.expectDone("quest.hearth.second_petal");
}

const DELVED = { rolls: 0, sec: 0, rooms: 0 };

/** From the town to the second petal. */
function hearthCapstone(me: Hearth): void {
  town(me);
  for (const [id, at] of PROJECTS) project(me, id, at);
  me.expectDone("quest.hearth.three_projects");
  hospitality(me);
  adventure(me);
}

/** What a recipe takes, fetched or handed over, then made. */
/** Set as v0.9's part of the run begins. */
const DEEP_ON = { on: false };

/**
 * What v0.9's part makes for itself rather than being handed: each maker
 * makes some more of its item, by the recipe or ritual a player would use.
 */
const DEEP_MADE: Record<string, (me: Hearth) => void> = {
  "item.tablet_blank": (me) => fontMake(me, "recipe.tablet_blank"),
  "item.starstone": (me) => make(me, "recipe.starstone", 1, SPOT.workbench),
  "item.iron_block": (me) => make(me, "recipe.iron_block", 1, SPOT.workbench),
  "item.linking_wand": (me) => make(me, "recipe.linking_wand", 1, SPOT.workbench),
  "item.sapsteel_ingot": (me) => {
    fontMake(me, "recipe.tablet_imbued", 1);
    fontMake(me, "recipe.tablet_imbued", 1);
    expect(atCircle(me, "recipe.ritual_sapsteel", [["item.tablet_imbued", 2]])).toBe(
      "item.sapsteel_ingot",
    );
  },
  "item.thaumium_ingot": (me) => {
    const phials = () => Math.min(jarred(me, "aspect.craft"), jarred(me, "aspect.change"));
    for (let i = 0; i < 8 && phials() < 4; i++) {
      make(me, "recipe.twig_blade", 1, AT.toolBench);
      distill(me, ["item.twig_blade"]);
    }
    ensure(me, "item.iron_ingot", 1);
    expect(infuse(me, "recipe.ritual_thaumium", "item.iron_ingot")).toBe("item.thaumium_ingot");
  },
  "item.essence_shadow": (me) => press(me, { shadow: me.total("item.essence_shadow") + 1 }),
};

/** Has an item in the bag: from the chests, then made (v0.9's part), and only then handed over. */
function got(me: Hearth, item: string, count: number): void {
  if (me.count(item) < count) me.pull(item);
  const maker = DEEP_MADE[item];
  for (let i = 0; maker && me.count(item) < count && i < 24; i++) {
    maker(me);
    if (me.count(item) < count) me.pull(item);
  }
  ensure(me, item, count);
}

function make(me: Hearth, recipeId: string, count: number, at?: Cell2): void {
  const inputs = (defs.recipe(recipeId)?.inputs ?? []).flatMap((input) =>
    "item" in input.ref
      ? [{ item: input.ref.item, need: input.count * (input.consumed === false ? 1 : count) }]
      : [],
  );
  // In v0.9's part, room for every input first: a full bag is tidied, which could put
  // one fetched away. The earlier parts keep the run they had.
  const free = () => me.world.player(ME).inventory.filter((stack) => stack === null).length;
  if (DEEP_ON.on && free() < inputs.length + 1) me.tidy();
  for (let round = 0; round < (DEEP_ON.on ? 3 : 1); round++) {
    const short = inputs.filter(({ item, need }) => me.count(item) < need);
    if (short.length === 0) break;
    for (const { item, need } of short) (DEEP_ON.on ? got : ensure)(me, item, need);
  }
  me.craft(recipeId, count, at);
}

/** Sets a piece down facing a way (belts, funnels and pistons take the way their player faces). */
function setDown(
  me: Hearth,
  item: string,
  x: number,
  y: number,
  facing?: "n" | "e" | "s" | "w",
): void {
  if (me.count(item) === 0) me.pull(item);
  me.goNear(x, y);
  const slot = me.slotOf(item);
  if (slot < 0) throw new Error(`no ${item} to place`);
  me.do({ type: "place", slot, x, y, z: ON, ...(facing ? { facing } : {}) });
}

/**
 * The Gale works on a cobblestone shelf laid east of the yard: a sieve line
 * that runs by itself on a windmill, a hand crank, a piston, the sky dock,
 * and later the mast. The line's chests are copper, so the run's tidying
 * never puts anything into them.
 */
const WORKS = {
  shelf: { x0: 11, x1: 29, y0: -12, y1: -4 },
  line: -5,
  feed: [29, -5],
  out: [15, -5],
  sieve: [22, -5],
  bearing: [22, -6],
  sails: [18, 19, 20, 21, 22, 23, 24, 25].map((x) => [x, -7] as const),
  crank: [15, -6],
  shafts: [
    [16, -6],
    [17, -6],
    [18, -6],
  ],
  piston: [14, -6],
  pushed: [13, -6],
  handle: [13, -4],
  dock: [11, -4],
  mast: [12, -11],
  mastSails: [13, 14, 15, 16, 17, 18, 19, 20].map((x) => [x, -11] as const),
  helm: [12, -10],
} as const;

function works(me: Hearth): void {
  const { shelf } = WORKS;
  for (let x = shelf.x0; x <= shelf.x1; x++) {
    for (let y = shelf.y0; y <= shelf.y1; y++) {
      if (me.top(x, y) !== null) continue;
      ensure(me, "item.cobblestone", 1);
      me.place("item.cobblestone", x, y, GROUND);
    }
  }

  // A crank on three shafts turns the first machine.
  make(me, "recipe.shaft", 1, SPOT.workbench);
  make(me, "recipe.hand_crank", 1, SPOT.workbench);
  setDown(me, "item.hand_crank", ...WORKS.crank);
  for (const [x, y] of WORKS.shafts) setDown(me, "item.shaft", x, y);
  me.claimAll();
  me.expectDone("quest.gale.a_turn_of_the_crank");
  me.expectDone("quest.gale.along_the_shaft");

  // The line: chest, funnel, four belts, funnel, sieve, funnel, four belts, funnel, chest.
  const y = WORKS.line;
  make(me, "recipe.copper_gear", 1, SPOT.workbench);
  make(me, "recipe.auto_sieve", 1, SPOT.workbench);
  make(me, "recipe.belt", 2, SPOT.workbench);
  make(me, "recipe.funnel", 4, SPOT.workbench);
  ensure(me, "item.copper_chest", 2);
  setDown(me, "item.copper_chest", ...WORKS.feed);
  setDown(me, "item.copper_chest", ...WORKS.out);
  setDown(me, "item.auto_sieve", ...WORKS.sieve);
  for (const x of [28, 23, 21, 16]) setDown(me, "item.funnel", x, y, "w");
  for (const x of [27, 26, 25, 24, 20, 19, 18, 17]) setDown(me, "item.belt", x, y, "w");
  // The sieve's mesh stays in it; the dirt waits in the feed chest.
  ensure(me, "item.string_mesh", 1);
  me.hold("item.string_mesh");
  me.use("deposit", ...WORKS.sieve, ON);
  ensure(me, "item.dirt", 220);
  me.use("open", ...WORKS.feed, ON);
  while (me.count("item.dirt") > 0) {
    me.do({
      type: "moveItem",
      from: { c: "inv", slot: me.slotOf("item.dirt") },
      to: { c: "container", slot: -1 },
      count: me.world.player(ME).inventory[me.slotOf("item.dirt")]?.count ?? 0,
    });
  }
  me.do({ type: "containerClose" });

  // The windmill that keeps it going: a bearing on the sieve and eight sails.
  make(me, "recipe.windmill_bearing", 1, SPOT.workbench);
  make(me, "recipe.sail", 8, SPOT.workbench);
  setDown(me, "item.windmill_bearing", ...WORKS.bearing);
  for (const [x, yy] of WORKS.sails) setDown(me, "item.sail", x, yy);
  me.world.tick(20 * 10);
  me.claimAll();
  for (const id of ["the_first_machine", "catch_the_wind", "on_the_belt", "a_funnel_line"])
    me.expectDone(`quest.gale.${id}`);

  // A piston pushes a glued plank west and back, on the same network.
  ensure(me, "item.iron_sheet", 2);
  make(me, "recipe.piston", 1, SPOT.workbench);
  make(me, "recipe.handle", 1, SPOT.workbench);
  make(me, "recipe.glue", 1, SPOT.workbench);
  setDown(me, "item.piston", ...WORKS.piston, "w");
  setDown(me, "item.handle", ...WORKS.handle);
  ensure(me, "item.heartwood_planks", 1);
  me.place("item.heartwood_planks", ...WORKS.pushed, ON);
  me.hold("item.glue");
  me.use("glue", ...WORKS.pushed, ON);
  me.use("pull", ...WORKS.handle, ON);
  me.world.tick(20 * 5);
  me.claimAll();
  me.expectDone("quest.gale.stuck_together");

  // The sky dock and its boat, and a blade of the new Bloom.
  make(me, "recipe.sky_dock", 1, SPOT.workbench);
  make(me, "recipe.copper_gear", 1, SPOT.workbench);
  make(me, "recipe.sky_boat", 1, SPOT.workbench);
  me.place("item.sky_dock", ...WORKS.dock, ON);
  me.place("item.sky_boat", ...WORKS.dock, ON);
  make(me, "recipe.sail", 1, SPOT.workbench);
  make(me, "recipe.gale_cutlass", 1, AT.toolBench);
  me.claimAll();
  me.expectDone("quest.gale.a_boat_of_our_own");
}

/** Ticks until a voyage under way has landed. */
function landed(me: Hearth): void {
  me.world.ticksUntil(() => !me.world.player(ME).zoneId.startsWith("voyage:"), 20 * 90);
}

/** From the dock at home to an island, aboard the boat. */
function sailTo(me: Hearth, island: string): void {
  const [x, y] = WORKS.dock;
  me.goNear(x, y);
  me.do({ type: "boat", op: { op: "board", x, y, z: ON } });
  me.do({ type: "boat", op: { op: "set", to: { kind: "island", id: island } } });
  landed(me);
  expect(me.world.player(ME).zoneId).not.toBe(HOME);
}

/** Back to the island's dock, and home in the boat that waits there. */
function sailHome(me: Hearth): void {
  const zone = me.world.state.zones[me.world.player(ME).zoneId];
  const dock = [...(zone?.tileEntities.values() ?? [])].find((one) => one.def === "te.sky_dock");
  if (!dock) throw new Error("no dock on the island");
  me.world.patch(ME, {
    body: { ...me.world.player(ME).body, x: dock.x + 0.5, y: dock.y + 1.5 },
  });
  me.do({ type: "boat", op: { op: "board", x: dock.x, y: dock.y, z: dock.z } });
  me.do({ type: "boat", op: { op: "set", to: { kind: "home" } } });
  landed(me);
  expect(me.world.player(ME).zoneId).toBe(HOME);
}

/** Soups for the road: the island's own, a pot at a time. */
function soups(me: Hearth, count: number): void {
  for (let i = me.count("item.turnip_soup"); i < count; i++) {
    ensure(me, "item.turnip", 1);
    me.craft("recipe.water_cup", 1, AT.sink);
    me.cook(AT.pot, ["item.turnip", "item.water_cup"]);
  }
}

const EXPLORED = { rooms: 0, rolls: 0, sec: 0 };

/**
 * An island played by the scripted delver: to its mini-boss (or `until`),
 * then with the island's own sling and the hook, until `done`.
 */
function explore(me: Hearth, id: string, done: () => boolean, until?: () => boolean): void {
  const island = content.islands.find((one) => one.id === id);
  const dungeon = content.dungeons.find((one) => one.id === island?.dungeon);
  if (!island || !dungeon) throw new Error(`no ${id}`);
  // A light bag: what the delver uses, and room for what the island gives.
  const kit = [
    "item.grappling_hook",
    "item.ember_lantern",
    "item.iron_pickaxe",
    "item.cobblestone",
  ];
  // A light bag, so what the Foundry's rooms give has room (the Gale tools stay home).
  me.tidy(new Set([...kit, "item.turnip_soup"]), false);
  for (const item of kit) ensure(me, item, 1);
  me.pull("item.turnip_soup");
  sailTo(me, id);
  const soothed = (creature: string) =>
    me.world.state.zones[dungeon.template]?.dungeon?.soothed.includes(creature) ?? false;
  const base = {
    food: ["item.turnip_soup"],
    pickaxe: "item.iron_pickaxe",
    lantern: "item.ember_lantern",
    island,
  };
  const first = new Delver(me.world, ME, dungeon, base);
  first.run(() => done() || soothed(dungeon.miniBoss) || (until?.() ?? false));
  me.world.tick(5);
  const delvers = [first];
  if (!done()) {
    const second = new Delver(me.world, ME, dungeon, {
      ...base,
      sling: dungeon.item,
      hook: "item.grappling_hook",
    });
    second.report.rooms.push(...first.report.rooms);
    second.run(done, 4000);
    delvers.push(second);
  }
  EXPLORED.rooms += new Set(delvers.flatMap((one) => one.report.rooms)).size;
  EXPLORED.rolls += delvers.reduce((sum, one) => sum + one.report.rolls, 0);
  EXPLORED.sec += delvers.reduce((sum, one) => sum + one.report.ticks, 0) / 20;
  sailHome(me);
  me.claimAll();
}

/** The charts and the hook, as Atlas sells them, and a blade in hand. */
function skyward(me: Hearth): void {
  for (const chart of ["item.chart_trade_winds", "item.chart_shallows"]) {
    given(me, chart, 1);
    me.do({ type: "useItem", slot: me.slotOf(chart) });
  }
  given(me, "item.grappling_hook", 1);
  me.do({
    type: "equip",
    from: { c: "inv", slot: me.slotOf("item.gale_cutlass") },
    to: { c: "weapon", slot: 0 },
  });
  soups(me, 30);

  // The Ruins, explored whole: Fennick is freed in the Sealed Vault.
  const ruins = "island.ancient_ruins";
  explore(me, ruins, () => {
    const parts = completionOf(me.world.state, defs, ruins);
    return !!parts && Object.values(parts).every((part) => part.done === part.of);
  });
  expect(me.world.state.flags["freed.villager.fennick"]).toBe(true);
  // Dune Atoll, for a sunstone.
  soups(me, 30);
  explore(me, "island.dune_atoll", () => me.count("item.sunstone") > 0);
  // Frost Spire: Tansy dozes in the Glacier Halls' ice.
  soups(me, 30);
  explore(me, "island.frost_spire", () => me.world.state.flags["freed.villager.tansy"] === true);
  me.claimAll();
  for (const id of ["cast_off", "three_new_shores", "a_wind_in_hand", "a_keeper_far_away"])
    me.expectDone(`quest.gale.${id}`);
}

/** Waits at the Azalea, far from the line, until dawn has brought home to a region. */
function sailHomeTo(me: Hearth, region: string): void {
  const [x, y] = WORKS.helm;
  me.goNear(x, y);
  me.do({ type: "heading", x, y, z: ON, region });
  me.goNear(...AZALEA);
  for (let day = 0; day < 4 && me.world.state.sky.region !== region; day++) dawn(me);
  expect(me.world.state.sky.region).toBe(region);
}

/** A mast of eight sails and the Helm made of what the islands gave, and home sails three skies. */
function sailing(me: Hearth): void {
  make(me, "recipe.mast_bearing", 1, SPOT.workbench);
  make(me, "recipe.sail", 8, SPOT.workbench);
  setDown(me, "item.mast_bearing", ...WORKS.mast);
  for (const [x, y] of WORKS.mastSails) setDown(me, "item.sail", x, y);
  for (const item of ["item.old_gear", "item.sunstone"]) me.pull(item);
  expect(me.count("item.old_gear")).toBeGreaterThanOrEqual(4);
  expect(me.count("item.sunstone")).toBeGreaterThanOrEqual(1);
  make(me, "recipe.helm", 1, SPOT.workbench);
  setDown(me, "item.helm", ...WORKS.helm);
  me.claimAll();
  me.expectDone("quest.gale.the_helm");
  for (const region of ["region.trade_winds", "region.shallows", "region.storm_belt"])
    sailHomeTo(me, region);
  me.claimAll();
  for (const id of [
    "sailed_trade_winds",
    "sailed_shallows",
    "sailed_storm_belt",
    "an_unattended_line",
  ])
    me.expectDone(`quest.gale.${id}`);
  me.expectDone("quest.gale.the_roost_drifts");
}

/**
 * The Gale Roost docks north of home at the next dawn. The scripted delver
 * plays it to the Gale Hen, puts on her Gust Cloak, and glides on to the
 * Squall Matron with Assist off; then the third petal opens at the Azalea.
 */
function roost(me: Hearth): void {
  dawn(me);
  const dungeon = content.dungeons.find((one) => one.id === "dungeon.gale_roost");
  if (!dungeon || !me.world.state.zones[dungeon.template])
    throw new Error("the Roost did not dock");
  expect(me.world.state.assist).toBe(false);
  const kit = [
    "item.grappling_hook",
    "item.ember_lantern",
    "item.iron_pickaxe",
    "item.cobblestone",
    "item.snowball_sling",
  ];
  me.tidy(new Set([...kit, "item.turnip_soup"]));
  soups(me, 30);
  for (const item of kit) ensure(me, item, 1);
  me.pull("item.turnip_soup");
  const [px, py] = dungeon.dock.at;
  me.goNear(px - 1, py);
  me.do({ type: "interact", verb: "travel", x: px, y: py, z: ON });
  expect(me.world.player(ME).zoneId).toBe(dungeon.template);

  const soothed = (creature: string) =>
    me.world.state.zones[dungeon.template]?.dungeon?.soothed.includes(creature) ?? false;
  const base = {
    food: ["item.turnip_soup"],
    pickaxe: "item.iron_pickaxe",
    lantern: "item.ember_lantern",
    sling: "item.snowball_sling",
    hook: "item.grappling_hook",
  };
  const first = new Delver(me.world, ME, dungeon, base);
  first.run(() => soothed(dungeon.miniBoss));
  me.world.tick(5);
  me.do({
    type: "equip",
    from: { c: "inv", slot: me.slotOf("item.gust_cloak") },
    to: { c: "accessory", slot: 0 },
  });
  const glide =
    defs.item("item.gust_cloak")?.accessory?.effects.find((one) => one.stat === "glide")?.value ??
    4;
  const second = new Delver(me.world, ME, dungeon, { ...base, glide, fightTicks: 20 * 600 });
  second.report.rooms.push(...first.report.rooms);
  second.run(() => soothed(dungeon.keeper), 4000);
  me.world.tick(5);
  EXPLORED.rooms += new Set(second.report.rooms).size;
  EXPLORED.rolls += first.report.rolls + second.report.rolls;
  EXPLORED.sec += (first.report.ticks + second.report.ticks) / 20;

  const zone = me.world.state.zones[dungeon.template];
  const plank = [...(zone?.tileEntities.values() ?? [])].find((one) => one.def === "te.gangplank");
  if (!plank) throw new Error("no gangplank on the Roost");
  me.world.patch(ME, {
    body: { ...me.world.player(ME).body, x: plank.x + 0.5, y: plank.y + 1.5 },
  });
  me.do({ type: "interact", verb: "travel", x: plank.x, y: plank.y, z: plank.z });
  me.claimAll();
  for (const id of ["into_the_roost", "the_gust_cloak", "the_squall_matron", "ready_to_bloom"])
    me.expectDone(`quest.gale.${id}`);
  me.goNear(...AZALEA);
  me.do({ type: "interact", verb: "bloom", x: AZALEA[0], y: AZALEA[1], z: ON });
  me.world.ticksUntil(() => me.world.state.flags["bloom.3"] === true, 20 * 120);
  me.claimAll();
  me.expectDone("quest.gale.third_petal");
}

/** From the second petal to the third (v0.5 spec, acceptance 254). */
function gale(me: Hearth): void {
  works(me);
  skyward(me);
  sailing(me);
  roost(me);
}

/**
 * The Canopy works (v0.6 spec, acceptance 297), west of the island: a pond
 * plot raised at (2, 3), and a cobblestone shelf north and west of it for the
 * Spark base, the ladder, the Storm Engine and a train loop. The ore line
 * stands at the pond, where its pump draws.
 */
const CANOPY = {
  plot: [2, 3],
  /** Far plots looked over before the base's plot is chosen. */
  browsed: [[6, 6]] as readonly (readonly [number, number])[],
  shelf: { x0: -42, x1: -5, y0: -18, y1: -1 },
  cable: { y: -12, x0: -36, x1: -13 },
  /** Down from the cable row to the pump of the ore line. */
  column: { x: -13, y0: -11, y1: -1 },
  pumpCable: [-12, -1],
  bearing: [-20, -14],
  dynamo: [-20, -13],
  sails: [-24, -23, -22, -21, -20, -19, -18, -17].map((x) => [x, -15] as const),
  anvil: [-17, -8],
  pulverizer: [-24, -11],
  bath: [-26, -11],
  engine: [-30, -13],
  turbine: [-38, -11],
  stirling: [-20, -17],
  pipes: [
    [-26, -17],
    [-25, -17],
    [-24, -17],
    [-23, -17],
  ],
  tank: [-22, -17],
  lever: [-18, -17],
  door: [-17, -17],
  line: {
    feed: [-11, -5],
    take: [-11, -4],
    ductIn: [-11, -3],
    washer: [-11, -2],
    pump: [-11, -1],
    give: [-10, -2],
    ductOut: [-9, -2],
    out: [-8, -2],
    machineSwitch: [-12, -2],
    /** From the switch up and over to the gate. */
    wires: [
      [-12, -3],
      [-12, -4],
      [-12, -5],
      [-12, -6],
      [-11, -6],
      [-10, -6],
      [-9, -6],
      [-8, -6],
      [-8, -5],
    ],
    gate: [-8, -4],
    sensor: [-8, -3],
  },
  loop: { x0: -40, x1: -30, y0: -10, y1: -5 },
  charging: [-35, -10],
  station: [-35, -5],
  /** Where the player waits while the line runs: far from it, on the Gale works. */
  away: [20, -9],
} as const;

/** More homes for those still waiting to move in, Volt among them. */
const MORE_COTTAGES: readonly Cell2[] = [
  [21, 8],
  [28, 8],
  [35, 8],
  [42, 8],
  [-21, 16],
  [-14, 16],
  [7, 16],
  [14, 16],
  [21, 16],
  [28, 16],
  [35, 16],
  [42, 16],
  [-21, 24],
  [-14, 24],
];

function cottages(me: Hearth, spots: readonly Cell2[]): void {
  for (const [ox, oy] of spots) {
    me.tidy();
    given(me, "item.kit_cottage", 1);
    standIn(me, ox + 1, oy + 1);
    me.do({
      type: "kitPlace",
      slot: me.slotOf("item.kit_cottage"),
      rotation: 0,
      x: ox,
      y: oy,
      z: GROUND,
    });
    given(me, "item.bed", 1);
    given(me, "item.torch", 1);
    given(me, "item.stool", 1);
    me.place("item.bed", ox + 4, oy + 2, ON);
    me.place("item.torch", ox + 5, oy + 4, ON);
    me.place("item.stool", ox + 2, oy + 4, ON);
  }
}

/**
 * Lays cobblestone wherever the sky is in a box, so things can stand there:
 * a cell at a time beside ground already laid, outward from the pond plot.
 */
function shelf(me: Hearth, box: { x0: number; x1: number; y0: number; y1: number }): void {
  const beside = (x: number, y: number) =>
    [
      [0, 1],
      [1, 0],
      [-1, 0],
      [0, -1],
    ].some(([dx, dy]) => me.top(x + (dx ?? 0), y + (dy ?? 0)) !== null);
  for (let laid = true; laid;) {
    laid = false;
    for (let x = box.x1; x >= box.x0; x--) {
      for (let y = box.y1; y >= box.y0; y--) {
        if (me.top(x, y) !== null || !beside(x, y)) continue;
        ensure(me, "item.cobblestone", 1);
        me.place("item.cobblestone", x, y, GROUND);
        laid = true;
      }
    }
  }
}

/** Puts what is in hand into the machine or chest at a cell. */
function putIn(me: Hearth, item: string, x: number, y: number, count = 1): void {
  ensure(me, item, count);
  for (let i = 0; i < count; i++) {
    me.hold(item);
    me.use("deposit", x, y, ON);
  }
}

/**
 * The Spark base (Spark chapter): the pond plot, the shelf, a windmill
 * turning a dynamo, a cable row west to east, and the ladder's pulverizer and
 * bath, each given a chunk by hand while the player watches.
 */
function sparkBase(me: Hearth): void {
  const [px, py] = CANOPY.plot;
  // Choosing where the base goes, the player looks over the far plots first, then the one
  // beside the island's west edge, whose offer has the pond (each offer is kept, D-059).
  for (const [ox, oy] of CANOPY.browsed) me.do({ type: "plotLook", px: ox, py: oy });
  me.do({ type: "plotLook", px, py });
  expect(me.world.state.plots[`${px},${py}`]?.offer).toContain("plot.pond");
  given(me, "item.land_seed", 1);
  me.do({ type: "plotRaise", slot: me.slotOf("item.land_seed"), px, py, feature: "plot.pond" });
  shelf(me, CANOPY.shelf);

  // A windmill on a dynamo.
  make(me, "recipe.windmill_bearing", 1, SPOT.workbench);
  make(me, "recipe.sail", 8, SPOT.workbench);
  ensure(me, "item.anvil", 1);
  me.place("item.anvil", ...CANOPY.anvil, ON);
  make(me, "recipe.conductive_alloy_by_hand", 2, CANOPY.anvil);
  make(me, "recipe.gearbox", 1, SPOT.workbench);
  make(me, "recipe.dynamo", 1, SPOT.workbench);
  setDown(me, "item.windmill_bearing", ...CANOPY.bearing);
  for (const [x, y] of CANOPY.sails) setDown(me, "item.sail", x, y);
  setDown(me, "item.dynamo", ...CANOPY.dynamo);
  const { cable, column } = CANOPY;
  const cables = [
    ...Array.from({ length: cable.x1 - cable.x0 + 1 }, (_, i) => [cable.x0 + i, cable.y] as const),
    ...Array.from(
      { length: column.y1 - column.y0 + 1 },
      (_, i) => [column.x, column.y0 + i] as const,
    ),
    CANOPY.pumpCable,
  ];
  make(me, "recipe.copper_cable", cables.length, SPOT.workbench);
  for (const [x, y] of cables) setDown(me, "item.copper_cable", x, y);
  me.world.tick(20 * 5);
  expect(me.world.state.counters["spark_runs"] ?? 0).toBeGreaterThan(0);

  // Steel folded at the anvil, then the ladder's first and last steps.
  make(me, "recipe.steel_by_hand", 4, CANOPY.anvil);
  make(me, "recipe.crusher", 1, SPOT.workbench);
  make(me, "recipe.pulverizer", 1, SPOT.workbench);
  make(me, "recipe.washer", 2, SPOT.workbench);
  make(me, "recipe.chemical_bath", 1, SPOT.workbench);
  setDown(me, "item.pulverizer", ...CANOPY.pulverizer);
  setDown(me, "item.chemical_bath", ...CANOPY.bath);
  // A full bucket of brine, as the mixer fills one: its four charges.
  given(me, "item.clay_bucket_brine", 1);
  const inventory = me.world
    .player(ME)
    .inventory.map((stack) =>
      stack?.item === "item.clay_bucket_brine" ? { ...stack, inst: { charges: 4 } } : stack,
    );
  me.world.patch(ME, { inventory });
  me.hold("item.clay_bucket_brine");
  me.use("pour", ...CANOPY.bath, ON);
  putIn(me, "item.copper_chunk", ...CANOPY.pulverizer);
  putIn(me, "item.copper_chunk", ...CANOPY.bath);
  me.world.tick(20 * 30);
  for (const at of [CANOPY.pulverizer, CANOPY.bath] as const) {
    me.use("open", at[0], at[1], ON);
    me.do({ type: "containerClose" });
    me.use("collect", at[0], at[1], ON);
  }
  expect(me.count("item.copper_grit")).toBeGreaterThanOrEqual(2);
  expect(me.count("item.copper_crystal")).toBeGreaterThanOrEqual(4);
  me.claimAll();
  for (const id of ["a_spark_of_power", "along_the_cable", "folded_steel", "twice_the_ore"])
    me.expectDone(`quest.canopy.${id}`);
}

/**
 * Volt and those still waiting move into new homes; then the Silent Foundry,
 * found once Volt lives here, is sailed to and played by the scripted delver
 * with a skysilver sabre and, from the Belt Wyrm on, the Charge Glove.
 */
function silentFoundry(me: Hearth): void {
  cottages(me, MORE_COTTAGES);
  dawn(me);
  expect(me.world.state.villagers["villager.volt"]?.home).toBeTruthy();
  make(me, "recipe.skysilver_sabre", 1, AT.toolBench);
  me.do({
    type: "equip",
    from: { c: "inv", slot: me.slotOf("item.skysilver_sabre") },
    to: { c: "weapon", slot: 0 },
  });
  soups(me, 30);
  const island = content.islands.find((one) => one.id === "island.silent_foundry");
  const dungeon = content.dungeons.find((one) => one.id === island?.dungeon);
  if (!island || !dungeon) throw new Error("no Silent Foundry");
  const kit = [
    "item.grappling_hook",
    "item.ember_lantern",
    "item.iron_pickaxe",
    "item.cobblestone",
  ];
  // A light bag, so what the Foundry's rooms give has room (the Gale tools stay home).
  me.tidy(new Set([...kit, "item.turnip_soup"]), false);
  for (const item of kit) ensure(me, item, 1);
  me.pull("item.turnip_soup");
  sailTo(me, island.id);
  expect(me.world.state.assist).toBe(false);
  const soothed = (creature: string) =>
    me.world.state.zones[dungeon.template]?.dungeon?.soothed.includes(creature) ?? false;
  const base = {
    food: ["item.turnip_soup"],
    pickaxe: "item.iron_pickaxe",
    lantern: "item.ember_lantern",
    island,
    hook: "item.grappling_hook",
    // Seeds and odds and ends make room in a full bag for a phial or a reagent.
    spare: (item: string) =>
      defs.item(item)?.tags.includes("seed") === true ||
      ["item.pebble", "item.fiber", "item.paper", "item.wood_bucket"].includes(item),
  };
  const first = new Delver(me.world, ME, dungeon, base);
  first.run(() => soothed(dungeon.miniBoss));
  me.world.tick(5);
  const second = new Delver(me.world, ME, dungeon, { ...base, sling: dungeon.item });
  second.report.rooms.push(...first.report.rooms);
  second.run(
    () => soothed(dungeon.keeper) && me.world.state.flags["freed.villager.nell"] === true,
    4000,
  );
  EXPLORED.rooms += new Set(second.report.rooms).size;
  EXPLORED.rolls += first.report.rolls + second.report.rolls;
  sailHome(me);
  me.claimAll();
  for (const id of [
    "the_silent_works",
    "into_the_halls",
    "the_belt_wyrm",
    "the_gallery",
    "nell_wakes",
    "the_overseer",
  ])
    me.expectDone(`quest.canopy.${id}`);
}

/** A multiblock, cell by cell from its pattern and bottom up, around its controller. */
function formPattern(me: Hearth, patternId: string, [cx, cy]: Cell2): void {
  const pattern = content.patterns.find((one) => one.id === patternId);
  if (!pattern) throw new Error(`no ${patternId}`);
  const itemOf = (id: string) => `item.${id.slice(id.indexOf(".") + 1)}`;
  const idOf = (cell: (typeof pattern.cells)[number]) =>
    "block" in cell && cell.block ? cell.block : (cell as { tileEntity?: string }).tileEntity;
  const cells = [...pattern.cells].filter((cell) => idOf(cell)).sort((a, b) => a.dz - b.dz);
  const wanted = new Map<string, number>();
  for (const cell of cells) {
    const item = itemOf(idOf(cell) as string);
    wanted.set(item, (wanted.get(item) ?? 0) + 1);
  }
  for (const [item, count] of wanted) {
    if (me.count(item) >= count) continue;
    make(me, `recipe.${item.slice(5)}`, count - me.count(item), SPOT.workbench);
  }
  const controller = itemOf(pattern.controller);
  make(me, `recipe.${controller.slice(5)}`, 1, SPOT.workbench);
  setDown(me, controller, cx, cy);
  for (const cell of cells) {
    const item = itemOf(idOf(cell) as string);
    if (me.count(item) === 0) me.pull(item);
    me.place(item, cx + cell.dx, cy + cell.dy, ON + cell.dz);
  }
  me.world.tick(20 * 2);
  me.claimAll();
  expect(me.world.state.counters[`formed:${patternId}`]).toBe(1);
}

/**
 * The Spark chapter's other pieces, on the shelf north of the cable row: a
 * stirling and a Steam Turbine (both on the way to the Storm Engine), then the
 * Storm Engine itself with its heart from the Foundry.
 */
function sparkWorks(me: Hearth): void {
  make(me, "recipe.stirling", 1, SPOT.workbench);
  setDown(me, "item.stirling", ...CANOPY.stirling);
  formPattern(me, "pattern.steam_turbine", CANOPY.turbine);
  make(me, "recipe.storm_heart", 1, SPOT.workbench);
  formPattern(me, "pattern.storm_engine", CANOPY.engine);
}

/**
 * The Logistics chapter's first pieces: a tank on four pipes, and a lever
 * opening a signal door (the lever and the ore line's items sensor are the
 * chapter's two sensors).
 */
function logisticsWorks(me: Hearth): void {
  make(me, "recipe.fluid_pipe", 4, SPOT.workbench);
  make(me, "recipe.fluid_tank", 1, SPOT.workbench);
  for (const [x, y] of CANOPY.pipes) setDown(me, "item.fluid_pipe", x, y);
  setDown(me, "item.fluid_tank", ...CANOPY.tank);
  make(me, "recipe.lever", 1, SPOT.workbench);
  make(me, "recipe.signal_door", 1, SPOT.workbench);
  setDown(me, "item.lever", ...CANOPY.lever);
  setDown(me, "item.signal_door", ...CANOPY.door);
  me.use("toggle", ...CANOPY.lever, ON);
}

/**
 * The ore line at the pond (the Logistics capstone): chunks wait in a feed
 * chest; an extractor sends them to a washer fed by a pump beside it; a
 * second extractor takes the clean grit to a store. An items sensor on the
 * store, a not gate and a wire run the washer's machine switch, so it stops
 * once the store holds a full load. The player waits on the Gale works while
 * 100 chunks go through.
 */
function oreLine(me: Hearth): void {
  const l = CANOPY.line;
  make(me, "recipe.fluid_pipe", 1, SPOT.workbench);
  make(me, "recipe.pump", 1, SPOT.workbench);
  make(me, "recipe.funnel", 2, SPOT.workbench);
  make(me, "recipe.extractor", 2, SPOT.workbench);
  make(me, "recipe.item_duct", 2, SPOT.workbench);
  make(me, "recipe.items_sensor", 1, SPOT.workbench);
  make(me, "recipe.not_gate", 1, SPOT.workbench);
  make(me, "recipe.signal_wire", 2, SPOT.workbench);
  make(me, "recipe.machine_switch", 1, SPOT.workbench);
  // Copper chests, so the run's tidying never puts anything into the line's.
  ensure(me, "item.copper_chest", 2);
  setDown(me, "item.copper_chest", ...l.feed);
  setDown(me, "item.copper_chest", ...l.out);
  setDown(me, "item.extractor", ...l.take, "n");
  setDown(me, "item.item_duct", ...l.ductIn);
  setDown(me, "item.washer", ...l.washer, "e");
  setDown(me, "item.extractor", ...l.give, "w");
  setDown(me, "item.item_duct", ...l.ductOut);
  setDown(me, "item.machine_switch", ...l.machineSwitch);
  for (const [x, y] of l.wires) setDown(me, "item.signal_wire", x, y);
  setDown(me, "item.not_gate", ...l.gate, "n");
  setDown(me, "item.items_sensor", ...l.sensor);
  me.goNear(...l.sensor);
  me.do({
    type: "signalSet",
    ...cellAt(l.sensor),
    set: { item: "item.copper_clean_grit", count: balance.signals.countMax },
  });
  setDown(me, "item.pump", ...l.pump);
  given(me, "item.copper_chunk", 100);
  me.use("open", ...l.feed, ON);
  while (me.count("item.copper_chunk") > 0) {
    me.do({
      type: "moveItem",
      from: { c: "inv", slot: me.slotOf("item.copper_chunk") },
      to: { c: "container", slot: -1 },
      count: me.world.player(ME).inventory[me.slotOf("item.copper_chunk")]?.count ?? 0,
    });
  }
  me.do({ type: "containerClose" });
  me.goNear(...CANOPY.away);
  const laddered = () => me.world.state.counters["laddered"] ?? 0;
  const ticks = me.world.ticksUntil(() => laddered() >= 100, 20 * 60 * 30);
  LINE.sec = ticks / 20;
  // A quest opens once the one before it is claimed: twice, for the washer then the bath.
  me.claimAll();
  me.claimAll();
  for (const id of ["duct_work", "rinse_and_repeat", "a_good_soak"])
    me.expectDone(`quest.canopy.${id}`);
}

const LINE = { sec: 0 };

const cellAt = ([x, y]: Cell2) => ({ x, y, z: ON });

/**
 * A train on a schedule: a loop of track on the shelf with a charging
 * station on the cable and a plain station, and a Spark engine pulling a
 * rider cart between them, set down on the charging station.
 */
function train(me: Hearth): void {
  const { x0, x1, y0, y1 } = CANOPY.loop;
  const pieces: { item: string; at: Cell2; facing: "n" | "e" | "s" | "w" }[] = [];
  const special = (x: number, y: number) =>
    x === CANOPY.charging[0] && y === CANOPY.charging[1]
      ? "item.charging_station"
      : x === CANOPY.station[0] && y === CANOPY.station[1]
        ? "item.station"
        : "item.track_straight";
  for (let x = x0 + 1; x < x1; x++) {
    for (const y of [y0, y1]) pieces.push({ item: special(x, y), at: [x, y], facing: "e" });
  }
  for (let y = y0 + 1; y < y1; y++) {
    pieces.push({ item: "item.track_straight", at: [x0, y], facing: "s" });
    pieces.push({ item: "item.track_straight", at: [x1, y], facing: "s" });
  }
  pieces.push(
    { item: "item.track_curve", at: [x0, y0], facing: "e" },
    { item: "item.track_curve", at: [x1, y0], facing: "s" },
    { item: "item.track_curve", at: [x1, y1], facing: "w" },
    { item: "item.track_curve", at: [x0, y1], facing: "n" },
  );
  const count = (item: string) => pieces.filter((one) => one.item === item).length;
  make(me, "recipe.station", 2, SPOT.workbench);
  make(me, "recipe.charger", 1, SPOT.workbench);
  make(me, "recipe.charging_station", 1, SPOT.workbench);
  make(me, "recipe.track_curve", count("item.track_curve"), SPOT.workbench);
  make(me, "recipe.track_straight", count("item.track_straight"), SPOT.workbench);
  for (const piece of pieces) setDown(me, piece.item, ...piece.at, piece.facing);
  // The charging station's cable, up to the row.
  make(me, "recipe.copper_cable", 1, SPOT.workbench);
  setDown(me, "item.copper_cable", CANOPY.charging[0], CANOPY.charging[1] - 1);

  make(me, "recipe.engine_cart", 1, SPOT.workbench);
  make(me, "recipe.copper_capacitor", 1, SPOT.workbench);
  make(me, "recipe.spark_engine_cart", 1, SPOT.workbench);
  make(me, "recipe.rider_cart", 1, SPOT.workbench);
  const [sx, sy] = CANOPY.charging;
  setDown(me, "item.spark_engine_cart", sx, sy);
  setDown(me, "item.rider_cart", sx - 1, sy);
  const carts = me.world.zone.carts ?? [];
  const engine = carts.find((one) => one.item === "item.spark_engine_cart");
  const rider = carts.find((one) => one.item === "item.rider_cart");
  if (!engine || !rider) throw new Error("the carts were not set down");
  me.goNear(sx, sy + 1);
  me.do({ type: "cart", op: { op: "couple", cart: engine.id, other: rider.id } });
  // A minute on the charger holds about 380 tiles, many laps of the loop.
  const stop = (x: number, y: number, n: number) => ({ x, y, z: ON, wait: "seconds" as const, n });
  me.do({
    type: "schedule",
    cart: engine.id,
    stops: [stop(sx, sy, 60), stop(...CANOPY.station, 4)],
  });
  me.goNear(...CANOPY.away);
  me.world.ticksUntil(() => (me.world.state.counters["train_stops"] ?? 0) >= 3, 20 * 60 * 10);
  me.claimAll();
  me.expectDone("quest.canopy.on_time");
}

/** Takes up a calling at the nearest Calling Stone (v0.7, 5.1). */
function takeCalling(me: Hearth, calling: string): void {
  const stone = [...me.world.zone.tileEntities.values()].find(
    (one) => one.def === "te.calling_stone",
  );
  if (!stone) throw new Error("no Calling Stone");
  me.goNear(stone.x, stone.y);
  me.do({ type: "calling", calling, x: stone.x, y: stone.y, z: stone.z });
}

/** From the third petal (v0.6 spec, acceptance 297). */
function canopy(me: Hearth): void {
  // Planks for the chests the Canopy's finds fill (the island's trees are cut by now).
  given(me, "item.heartwood_planks", 48);
  sparkBase(me);
  silentFoundry(me);
  sparkWorks(me);
  logisticsWorks(me);
  oreLine(me);
  train(me);
}

// v0.7, First Magic (docs/28-milestone-v0.7-spec.md, acceptance 333).

/**
 * Where the magic goes: a dirt shelf laid south of the third row of cottages,
 * far from every Torque and Spark piece. The flower farm is in its west part,
 * the ritual circle with its two living pools and their Dayblossoms in its
 * east part, and the workshops (apothecary, press, cauldron, desk, alembic)
 * along its south edge.
 */
const MAGIC = {
  shelf: { x0: -20, x1: 12, y0: 31, y1: 47 },
  /** The Harvest Daisy, its chest, its two lotuses and its field of 7 by 7. */
  daisy: [-14, 37],
  daisyChest: [-13, 37],
  lotuses: [
    [-14, 36],
    [-14, 38],
  ],
  farmPool: [-14, 42],
  farmBlossoms: [
    [-17, 44],
    [-11, 44],
    [-14, 45],
  ],
  spreader: [-17, 41],
  /** Purifying Daisies, each with four cells round it for cobblestone and logs. */
  purifiers: [
    [-7, 33],
    [-7, 37],
    [-7, 41],
    [-4, 33],
  ],
  altar: [3, 38],
  pools: [
    [-1, 38],
    [7, 38],
  ],
  pedestals: [
    [2, 36],
    [4, 36],
    [2, 40],
    [4, 40],
  ],
  blossoms: [
    [-4, 35],
    [-4, 38],
    [-4, 41],
    [-1, 35],
    [-1, 41],
    [-1, 32],
    [-1, 44],
    [10, 35],
    [10, 38],
    [10, 41],
    [7, 35],
    [7, 41],
    [7, 32],
    [7, 44],
  ],
  /** Twelve jars, six north and six south of the altar, all within 6 tiles. */
  jars: [33, 43].flatMap((y) => [0, 1, 2, 3, 4, 5].map((x) => [x, y] as const)),
  runicTable: [-2, 42],
  lectern: [9, 43],
  apothecary: [-6, 46],
  press: [-4, 46],
  cauldron: [-2, 46],
  cauldronFire: [-2, 47],
  desk: [6, 46],
  alembic: [9, 46],
  alembicFire: [9, 47],
  /** Where the player waits while the flowers work. */
  away: [-6, 44],
} as const;

/** Three more homes, for Juniper, Quill and Wick. */
const MAGIC_COTTAGES: readonly Cell2[] = [
  [7, 24],
  [14, 24],
  [21, 24],
];

/** A flower of each of the twelve types, for the apothecary, the press and the runes. */
const FLOWER_OF: Record<string, string> = {
  solar: "item.daisy",
  grove: "item.clover",
  tide: "item.bluebell",
  blaze: "item.poppy",
  fairy: "item.marigold",
  lunar: "item.moon_lily",
  arcane: "item.arcanum",
  stellar: "item.moonbell",
  shadow: "item.duskpetal",
  frost: "item.rimebell",
  storm: "item.stormwort",
  zephyr: "item.windwisp",
};

/** The 3 by 3 under the altar, which the Verdant Conclave asks to be livingstone. */
const underAltar = (x: number, y: number) =>
  Math.abs(x - MAGIC.altar[0]) <= 1 && Math.abs(y - MAGIC.altar[1]) <= 1;

/** A dirt shelf, laid like the cobblestone ones: a cell at a time beside ground already laid. */
function dirtShelf(me: Hearth, box: { x0: number; x1: number; y0: number; y1: number }): void {
  const beside = (x: number, y: number) =>
    [
      [0, 1],
      [1, 0],
      [-1, 0],
      [0, -1],
    ].some(([dx, dy]) => me.top(x + (dx ?? 0), y + (dy ?? 0)) !== null);
  for (let laid = true; laid;) {
    laid = false;
    for (let y = box.y0; y <= box.y1; y++) {
      for (let x = box.x0; x <= box.x1; x++) {
        if (me.top(x, y) !== null || !beside(x, y) || underAltar(x, y)) continue;
        ensure(me, "item.dirt", 1);
        me.place("item.dirt", x, y, GROUND);
        laid = true;
      }
    }
  }
}

/** Makes a recipe at a station whose inputs may be tags: one item of each tag is fetched. */
function makeWith(
  me: Hearth,
  recipeId: string,
  count: number,
  at: Cell2,
  tags: Record<string, string>,
): void {
  for (const input of defs.recipe(recipeId)?.inputs ?? []) {
    if (!("tag" in input.ref)) continue;
    const item = tags[input.ref.tag];
    if (!item) throw new Error(`no item for #${input.ref.tag}`);
    ensure(me, item, input.count * count);
  }
  make(me, recipeId, count, at);
}

/** Florist first: the flowers are where v0.7 begins. */
function magicBegins(me: Hearth): void {
  // Planks for chests and pieces, as in the Canopy (the island's trees are cut by now).
  given(me, "item.heartwood_planks", 64);
  takeCalling(me, "calling.florist");
  me.claimAll();
  me.expectDone("quest.canopy.the_stones_wake");
  me.expectDone("quest.canopy.a_calling");
  dirtShelf(me, MAGIC.shelf);
  // The Storm Engine is built, so home sails back to the Home Skies for the sun its first
  // magic flowers want; Wisteria Reach lies there too.
  homeSkies(me);
}

/** Sets the Helm for the Home Skies, and waits the mornings out until home is there. */
function homeSkies(me: Hearth): void {
  if (me.world.state.sky.region === "region.home_skies") return;
  const [hx, hy] = WORKS.helm;
  me.goNear(hx, hy);
  me.do({ type: "heading", x: hx, y: hy, z: ON, region: "region.home_skies" });
  me.goNear(...AZALEA);
  for (let day = 0; day < 4 && me.world.state.sky.region !== "region.home_skies"; day++) dawn(me);
  expect(me.world.state.sky.region).toBe("region.home_skies");
}

/** Flowers of every type, as a garden of the island's own would give them (handed over). */
function flowers(me: Hearth, each: number): void {
  for (const item of Object.values(FLOWER_OF)) {
    if (me.total(item) < each) given(me, item, each - me.total(item));
  }
}

const TAGS: Record<string, string> = {
  ...Object.fromEntries(Object.entries(FLOWER_OF).map(([type, item]) => [`flower_${type}`, item])),
  seed: "item.turnip_seeds",
  bucket_water: "item.wood_bucket_water",
};

/** A piece made at a station and set down at a cell. */
function stand(me: Hearth, recipe: string, at: Cell2, station: Cell2 = SPOT.workbench): void {
  const item = defs.recipe(recipe)?.outputs[0]?.item;
  if (!item) throw new Error(`no ${recipe}`);
  if (me.count(item) === 0 && me.pull(item) === 0) makeWith(me, recipe, 1, station, TAGS);
  setDown(me, item, ...at);
}

/**
 * The Florabinding chapter's first steps: the apothecary, a Dayblossom field
 * round a stone pool, the Harvest Daisy's farm with its lotuses, a spreader
 * bound with the wand, and the Purifying Daisies, each with cobblestone round it.
 */
function florabinding(me: Hearth): void {
  flowers(me, 24);
  ensure(me, "item.wood_bucket_water", 1);
  stand(me, "recipe.petal_apothecary", MAGIC.apothecary);
  const A = MAGIC.apothecary;
  for (const at of MAGIC.farmBlossoms) stand(me, "recipe.dayblossom", at, A);
  me.claimAll();
  me.expectDone("quest.canopy.a_magic_flower");
  stand(me, "recipe.stone_pool", MAGIC.farmPool);
  // A few minutes in the sun fill the pool's first thousand (after a night or a rainy day,
  // if one falls first).
  me.goNear(...MAGIC.away);
  me.world.ticksUntil(() => (me.world.state.counters["nectar_made"] ?? 0) >= 2500, 20 * 60 * 60);
  me.claimAll();
  me.expectDone("quest.canopy.first_nectar");
  me.expectDone("quest.canopy.a_pool");
  // Nectar copper at the pool, a spreader, and the wand that binds it to the pool.
  make(me, "recipe.pool_nectar_copper", 2, MAGIC.farmPool);
  makeWith(me, "recipe.tending_wand", 1, SPOT.workbench, TAGS);
  stand(me, "recipe.copper_spreader", MAGIC.spreader);
  me.hold("item.tending_wand");
  me.goNear(...MAGIC.spreader);
  me.do({ type: "bind", from: cellAt(MAGIC.spreader), to: cellAt(MAGIC.farmPool) });
  me.claimAll();
  me.expectDone("quest.canopy.a_spreader_bound");
}

/**
 * The flower farm (acceptance 330): a Harvest Daisy in the middle of a 7 by 7
 * field of snow peas, which regrow, two Watering Lotuses and a chest; nothing
 * on Torque or Spark within 16 tiles. The player is away while it works.
 */
function flowerFarm(me: Hearth): void {
  const A = MAGIC.apothecary;
  stand(me, "recipe.harvest_daisy", MAGIC.daisy, A);
  for (const at of MAGIC.lotuses) stand(me, "recipe.watering_lotus", at, A);
  ensure(me, "item.copper_chest", 1);
  setDown(me, "item.copper_chest", ...MAGIC.daisyChest);
  me.claimAll();
  me.expectDone("quest.canopy.a_helping_flower");
  const [dx, dy] = MAGIC.daisy;
  const field: Cell2[] = [];
  for (let y = dy - 3; y <= dy + 3; y++) {
    for (let x = dx - 3; x <= dx + 3; x++) {
      if (!me.world.entity(x, y, ON)) field.push([x, y]);
    }
  }
  ensure(me, "item.wood_hoe", 1);
  given(me, "item.snow_pea_seeds", field.length);
  for (const [x, y] of field) {
    me.hold("item.wood_hoe");
    me.use("till", x, y, GROUND);
    me.place("item.snow_pea_seeds", x, y, ON);
  }
  me.goNear(...MAGIC.away);
  const harvests = () => me.world.state.counters["daisy_harvests"] ?? 0;
  FARM_RUN.sec = me.world.ticksUntil(() => harvests() >= 50, 20 * 60 * 60) / 20;
  me.claimAll();
  me.expectDone("quest.canopy.a_flower_farm");
}

const FARM_RUN = { sec: 0 };

/** Juniper and Quill's homes, and Juniper, who comes once the island has made Nectar. */
function magicNeighbors(me: Hearth): void {
  cottages(me, MAGIC_COTTAGES);
  dawn(me);
  expect(me.world.state.villagers["villager.juniper"]?.home).toBeTruthy();
}

/**
 * Livingstone and livingwood from the Purifying Daisies: cobblestone and logs
 * set round each, turned one a daisy every 30 s, broken and set again.
 */
function purify(me: Hearth, stone: number, wood: number): void {
  const A = MAGIC.apothecary;
  for (const at of MAGIC.purifiers) {
    if (!me.world.entity(at[0], at[1], ON)) stand(me, "recipe.purifying_daisy", at, A);
  }
  ensure(me, "item.iron_pickaxe", 1);
  ensure(me, "item.stone_axe", 1);
  const sides = MAGIC.purifiers.flatMap(([x, y]) =>
    [
      [x, y - 1],
      [x + 1, y],
      [x, y + 1],
      [x - 1, y],
    ].map(([cx, cy]) => [cx ?? 0, cy ?? 0] as const),
  );
  for (
    let round = 0;
    me.total("item.livingstone") < stone || me.total("item.livingwood") < wood;
    round++
  ) {
    if (round > 10) throw new Error("the daisies turned too little");
    const logs = Math.max(0, wood - me.total("item.livingwood"));
    sides.forEach(([x, y], i) => {
      const block = i < logs ? "item.heartwood_log" : "item.cobblestone";
      ensure(me, block, 1);
      me.place(block, x, y, ON);
    });
    me.goNear(...MAGIC.away);
    me.world.tick(20 * 30 * 4 + 20);
    for (const [x, y] of sides) {
      const block = me.world.block(x, y, ON);
      me.breakAt(
        x,
        y,
        ON,
        block === "block.livingwood" || block === "block.heartwood_log"
          ? "item.stone_axe"
          : "item.iron_pickaxe",
      );
    }
  }
  me.claimAll();
  me.expectDone("quest.canopy.the_purifying_daisy");
}

/** What a Nectar store holds now, counted on from when it was read. */
function nectarIn(me: Hearth, [x, y]: Cell2): number {
  const store = me.world.entity(x, y, ON)?.state.store;
  if (!store) return 0;
  const tick = me.world.state.tick;
  return store.stored + (store.rate * (tick - (store.at ?? tick))) / 20;
}

/** Waits at noon in banked time (an hour at a time) until a pool holds enough. */
function fill(me: Hearth, pool: Cell2, amount: number): void {
  for (let hours = 0, still = 0; nectarIn(me, pool) < amount; hours++) {
    if (hours > 12 + still)
      throw new Error(`the pool at ${pool} filled to ${nectarIn(me, pool)} of ${amount}`);
    me.goNear(...MAGIC.away);
    const before = nectarIn(me, pool);
    me.world.catchUp(HOUR_TICKS * 60);
    NECTAR_WAIT.hours += 1;
    // Banked time keeps the hour where it is: at night or in rain, play on to a sunny hour.
    if (nectarIn(me, pool) <= before && still < 60) {
      still += 1;
      me.world.tick(HOUR_TICKS);
    }
  }
}

const NECTAR_WAIT = { hours: 0 };

/** Puts a stack (or part of one) from the bag into a slot of a container at a cell. */
function into(me: Hearth, [x, y]: Cell2, item: string, count: number, slot: number): void {
  ensure(me, item, count);
  me.use("open", x, y, ON);
  // From as many of the bag's stacks as it takes.
  for (let left = count; left > 0;) {
    const from = me.slotOf(item);
    const take = Math.min(left, me.world.player(ME).inventory[from]?.count ?? 0);
    me.do({
      type: "moveItem",
      from: { c: "inv", slot: from },
      to: { c: "container", slot },
      count: take,
    });
    left -= take;
  }
  me.do({ type: "containerClose" });
}

/** Takes everything out of a container at a cell. */
function emptyOut(me: Hearth, [x, y]: Cell2): void {
  me.use("open", x, y, ON);
  me.slots(x, y).forEach((stack, slot) => {
    if (stack)
      me.do({
        type: "moveItem",
        from: { c: "container", slot },
        to: { c: "inv", slot: -1 },
        count: stack.count,
      });
  });
  me.do({ type: "containerClose" });
}

/** Presses flowers into essences: as many of each type's flower as it takes, then collected. */
function press(me: Hearth, types: Readonly<Record<string, number>>): void {
  const [x, y] = MAGIC.press;
  for (const [type, essences] of Object.entries(types)) {
    const flower = FLOWER_OF[type] ?? "";
    const n = Math.ceil((essences - me.total(`item.essence_${type}`)) / balance.press.essences);
    if (n <= 0) continue;
    ensure(me, flower, n);
    me.tidy(new Set([...KEEP, flower]));
    // Only `n` go in: the rest of the stack is set aside in the bag first.
    const inventory = me.world.player(ME).inventory;
    const slot = me.slotOf(flower);
    const extra = (inventory[slot]?.count ?? 0) - n;
    if (extra > 0) {
      const free = inventory.findIndex((stack, i) => stack === null && i > slot);
      if (free < 0) throw new Error("no room to set flowers aside");
      me.do({
        type: "moveItem",
        from: { c: "inv", slot },
        to: { c: "inv", slot: free },
        count: extra,
      });
    }
    putIn(me, flower, x, y, 1);
    const idle = () => {
      const processor = me.world.entity(x, y, ON)?.state.processor;
      return !processor?.recipe && (processor?.in ?? []).every((stack) => stack === null);
    };
    me.world.ticksUntil(idle, 20 * (balance.press.sec * n + 10));
    me.use("collect", x, y, ON);
  }
}

/** A flower tea, cooked at the kitchen's pot from a flower and a cup of water. */
function flowerTea(me: Hearth): void {
  me.craft("recipe.water_cup", 1, AT.sink);
  expect(me.cook(AT.pot, ["item.daisy", "item.water_cup"])).toBe("item.flower_tea");
}

/** Fills the cauldron (base, reagents in order, three bottles), stirs it and takes what it made. */
function brew(
  me: Hearth,
  base: string,
  reagents: readonly string[],
  stirs: number,
): string | undefined {
  const at = MAGIC.cauldron;
  if (base === "item.wood_bucket_water") {
    if (me.count(base) === 0) me.pull("item.wood_bucket");
    me.water();
  } else if (base === "item.flower_tea" && me.count(base) === 0) flowerTea(me);
  into(me, at, base, 1, 0);
  reagents.forEach((item, i) => into(me, at, item, 1, i + 1));
  if (me.total("item.bottle") < 3) make(me, "recipe.bottle", 1, SPOT.workbench);
  into(me, at, "item.bottle", 3, 5);
  for (let i = 0; i < stirs; i++) {
    me.goNear(...at);
    me.do({ type: "interact", verb: "work", x: at[0], y: at[1], z: ON });
  }
  me.world.tick(20 * balance.brewing.settleSec + 2);
  const made = me.slots(...at)[6]?.item;
  emptyOut(me, at);
  return made;
}

/**
 * Brewing: the Essence Press, the cauldron on a campfire, a first try that
 * comes out cloudy and leaves a hint, the brew that follows it, a splash
 * tonic thrown on the farm, an elixir drunk, and the Eclipse Tonic at the Azalea.
 */
function brewing(me: Hearth): void {
  stand(me, "recipe.essence_press", MAGIC.press);
  me.claimAll();
  me.expectDone("quest.canopy.the_essence_press");
  press(me, { stellar: 4, grove: 6, tide: 4, solar: 6, fairy: 4, lunar: 2, shadow: 2 });
  stand(me, "recipe.cauldron", MAGIC.cauldron);
  stand(me, "recipe.campfire", MAGIC.cauldronFire);
  ensure(me, "item.glow_moss", 2);
  ensure(me, "item.ash", 2);
  // The glow potion's reagents in the wrong order: cloudy, and the book marks both as moved.
  const water = "item.wood_bucket_water";
  expect(brew(me, water, ["item.essence_stellar", "item.glow_moss"], 1)).toBe("item.cloudy_brew");
  const hint = me.world.state.brewBook?.hints.find(
    (one) => one.recipe === "recipe.brew_potion_glow",
  );
  expect(hint?.marks).toEqual(["moved", "moved"]);
  // Swapped as the marks say, it comes out right.
  expect(brew(me, water, ["item.glow_moss", "item.essence_stellar"], 1)).toBe("item.potion_glow");
  me.claimAll();
  me.claimAll();
  me.expectDone("quest.canopy.a_first_brew");
  me.expectDone("quest.canopy.a_hint_followed");
  // A splash tonic of growth over the farm, an elixir, then the Eclipse Tonic.
  const tea = "item.flower_tea";
  const growth = ["item.essence_grove", "item.essence_tide", "item.ash"];
  expect(brew(me, tea, growth, 3)).toBe("item.splash_growth");
  me.goNear(...MAGIC.daisy);
  me.do({ type: "useItem", slot: me.slotOf("item.splash_growth") });
  const green = [
    "item.essence_grove",
    "item.essence_tide",
    "item.essence_solar",
    "item.essence_fairy",
  ];
  expect(brew(me, water, green, 5)).toBe("item.elixir_green");
  me.do({ type: "useItem", slot: me.slotOf("item.elixir_green") });
  me.claimAll();
  me.claimAll();
  me.expectDone("quest.canopy.a_splash_tonic");
  me.expectDone("quest.canopy.an_elixir");
  const eclipse = [
    "item.essence_lunar",
    "item.essence_solar",
    "item.essence_shadow",
    "item.essence_stellar",
  ];
  expect(brew(me, tea, eclipse, 5)).toBe("item.eclipse_tonic");
  me.goNear(...AZALEA);
  me.do({ type: "useItem", slot: me.slotOf("item.eclipse_tonic") });
  me.claimAll();
  me.expectDone("quest.canopy.the_eclipse_tonic");
}

/** The altar on its livingstone, four pedestals, and the Rite of Blossoming over the farm. */
function rituals(me: Hearth): void {
  const [ax, ay] = MAGIC.altar;
  for (let y = ay - 1; y <= ay + 1; y++) {
    for (let x = ax - 1; x <= ax + 1; x++) {
      if (me.top(x, y) === null) {
        ensure(me, "item.livingstone", 1);
        me.place("item.livingstone", x, y, GROUND);
      }
    }
  }
  make(me, "recipe.rune_stone", 1, MAGIC.runicTable);
  stand(me, "recipe.ritual_altar", MAGIC.altar, MAGIC.runicTable);
  for (const at of MAGIC.pedestals) stand(me, "recipe.pedestal", at, MAGIC.runicTable);
  press(me, { grove: 8, solar: 8, fairy: 6 });
  ensure(me, "item.bone_meal", 4);
  into(me, MAGIC.altar, "item.essence_grove", 1, 0);
  const [p1, p2, p3] = MAGIC.pedestals;
  into(me, p1 ?? [0, 0], "item.bone_meal", 4, 0);
  into(me, p2 ?? [0, 0], "item.essence_solar", 1, 0);
  into(me, p3 ?? [0, 0], "item.essence_fairy", 1, 0);
  fill(me, MAGIC.pools[0], 20_000);
  me.goNear(ax, ay);
  me.do({ type: "ritual", x: ax, y: ay, z: ON, ritual: "recipe.ritual_blossoming" });
  me.world.ticksUntil(() => me.world.entity(ax, ay, ON)?.state.ritual === undefined, 20 * 120);
  me.claimAll();
  me.expectDone("quest.canopy.a_ritual");
}

/**
 * The circle's two living pools, each with its own Dayblossoms, and the
 * Runic Table between them; nectar glass and bloomsteel from the farm's pool.
 */
function circle(me: Hearth): void {
  purify(me, 49, 6);
  ensure(me, "item.glass", 6);
  fill(me, MAGIC.farmPool, 3000);
  make(me, "recipe.pool_nectar_glass", 5, MAGIC.farmPool);
  fill(me, MAGIC.farmPool, 3500);
  make(me, "recipe.pool_bloomsteel", 1, MAGIC.farmPool);
  me.claimAll();
  me.expectDone("quest.canopy.bloomsteel");
  make(me, "recipe.livingwood_planks", 3, SPOT.workbench);
  for (const at of MAGIC.pools) stand(me, "recipe.living_pool", at);
  for (const at of MAGIC.blossoms) stand(me, "recipe.dayblossom", at, MAGIC.apothecary);
  stand(me, "recipe.runic_table", MAGIC.runicTable);
  me.claimAll();
  me.expectDone("quest.canopy.the_runic_table");
  fill(me, MAGIC.pools[0], 6000);
  make(me, "recipe.compress_cobblestone_x1", 9, SPOT.workbench);
  make(me, "recipe.compress_cobblestone_x2", 1, SPOT.workbench);
  make(me, "recipe.rune_stone", 1, MAGIC.runicTable);
  me.claimAll();
  me.expectDone("quest.canopy.a_rune");
}

/** Every kind of piece and block at home the lens has not read, each read once from beside it. */
function scanAll(me: Hearth): void {
  const seen = new Set(me.world.player(ME).research?.scanned ?? []);
  const cells = new Map<string, readonly [number, number, number]>();
  for (const entity of me.world.zone.tileEntities.values()) {
    if (!cells.has(entity.def)) cells.set(entity.def, [entity.x, entity.y, entity.z]);
  }
  for (let y = -46; y <= 49; y++) {
    for (let x = -46; x <= 49; x++) {
      const top = me.top(x, y);
      const id = top === null ? undefined : me.world.block(x, y, top);
      if (id && !cells.has(id)) cells.set(id, [x, y, top ?? 0]);
    }
  }
  for (const [id, [x, y, z]] of cells) {
    if (seen.has(id)) continue;
    me.hold("item.lens_of_inquiry");
    try {
      me.goNear(x, y);
    } catch {
      continue;
    }
    me.world.act(ME, { type: "interact", verb: "scan", x, y, z });
  }
}

/** The Arcanist takes up the Lens: everything at home is scanned, and Quill comes. */
function aspectry(me: Hearth): void {
  takeCalling(me, "calling.arcanist");
  ensure(me, "item.livingwood", 1);
  make(me, "recipe.glass_lens", 1, SPOT.workbench);
  make(me, "recipe.lens_of_inquiry", 1, SPOT.workbench);
  me.claimAll();
  me.expectDone("quest.canopy.a_change_of_hats");
  me.expectDone("quest.canopy.the_lens_of_inquiry");
  scanAll(me);
  me.claimAll();
  me.expectDone("quest.canopy.ten_things_scanned");
  dawn(me);
  expect(me.world.state.villagers["villager.quill"]?.home).toBeTruthy();
}

const ASPECTS = new Map(content.aspects.map((one) => [one.id, one]));

/** An entry researched at the desk: its puzzle, as the host makes it, solved and placed. */
function research(me: Hearth, entryId: string): void {
  const entry = content.research.find((one) => one.id === entryId);
  if (!entry) throw new Error(`no ${entryId}`);
  const [x, y] = MAGIC.desk;
  me.goNear(x, y);
  me.do({ type: "research", entry: entryId, x, y, z: ON });
  const puzzle = makePuzzle(entry, ME, ASPECTS, balance.research);
  const placements = solvePuzzle(puzzle, ASPECTS);
  if (!placements) throw new Error(`no layout solves ${entryId}`);
  me.do({ type: "research", entry: entryId, placements, x, y, z: ON });
}

/** Distills things in the Alembic and stores every phial in the jar of its aspect. */
function distill(me: Hearth, items: readonly string[]): void {
  const [x, y] = MAGIC.alembic;
  for (const item of items) {
    putIn(me, item, x, y, 1);
    const idle = () => {
      const processor = me.world.entity(x, y, ON)?.state.processor;
      return !processor?.recipe && (processor?.in ?? []).every((stack) => stack === null);
    };
    me.world.ticksUntil(idle, 20 * 120);
    me.use("collect", x, y, ON);
  }
  for (const stack of [...me.world.player(ME).inventory]) {
    if (!stack?.item.startsWith("item.phial_")) continue;
    const aspect = `aspect.${stack.item.slice("item.phial_".length)}`;
    const jars = MAGIC.jars.map(([jx, jy]) => ({
      at: [jx, jy] as const,
      jar: me.world.entity(jx, jy, ON)?.state.jar,
    }));
    const jar =
      jars.find((one) => one.jar?.aspect === aspect) ?? jars.find((one) => !one.jar?.aspect);
    if (!jar) throw new Error(`no jar for ${aspect}`);
    while (me.count(stack.item) > 0) {
      me.hold(stack.item);
      me.use("store", jar.at[0], jar.at[1], ON);
    }
  }
}

/** What the jars hold of an aspect. */
function jarred(me: Hearth, aspect: string): number {
  return MAGIC.jars.reduce((sum, [x, y]) => {
    const jar = me.world.entity(x, y, ON)?.state.jar;
    return sum + (jar?.aspect === aspect ? jar.count : 0);
  }, 0);
}

/** An infusion at the altar: its catalyst on the altar, its phials from the jars, until it is done. */
function infuse(
  me: Hearth,
  ritual: string,
  catalyst: string,
  onPedestals: readonly string[] = [],
): string | undefined {
  const [ax, ay] = MAGIC.altar;
  into(me, MAGIC.altar, catalyst, 1, 0);
  onPedestals.forEach((item, i) => into(me, MAGIC.pedestals[i] ?? MAGIC.altar, item, 1, 0));
  me.goNear(ax, ay);
  me.do({ type: "ritual", x: ax, y: ay, z: ON, ritual });
  me.world.ticksUntil(() => me.world.entity(ax, ay, ON)?.state.ritual === undefined, 20 * 600);
  const made = me.slots(ax, ay)[0]?.item;
  emptyOut(me, MAGIC.altar);
  return made;
}

/**
 * The desk and four entries (First Steps, Infusion, Thaumium, Enchanting), a
 * Shared Note, the Alembic and twelve jars filled from twig blades distilled,
 * and thaumium by infusion.
 */
function infusion(me: Hearth): void {
  make(me, "recipe.glass_lens", 1, SPOT.workbench);
  make(me, "recipe.paper", 2, SPOT.workbench);
  stand(me, "recipe.research_desk", MAGIC.desk);
  for (const entry of ["first_steps", "infusion", "thaumium", "enchanting"])
    research(me, `research.${entry}`);
  me.claimAll();
  me.expectDone("quest.canopy.an_entry_researched");
  // A Shared Note of First Steps, for a friend.
  make(me, "recipe.ink", 1, SPOT.workbench);
  me.goNear(...MAGIC.desk);
  me.do({ type: "research", entry: "research.first_steps", note: true, ...cellAt(MAGIC.desk) });
  me.claimAll();
  me.expectDone("quest.canopy.a_shared_note");
  stand(me, "recipe.alembic", MAGIC.alembic);
  stand(me, "recipe.campfire", MAGIC.alembicFire);
  for (const at of MAGIC.jars) stand(me, "recipe.aspect_jar", at);
  me.claimAll();
  me.expectDone("quest.canopy.the_alembic");
  // Twig blades give Craft and Change: eight for two ingots of thaumium.
  make(me, "recipe.twig_blade", 8, AT.toolBench);
  distill(
    me,
    Array.from({ length: 8 }, () => "item.twig_blade"),
  );
  // One more blade for each phial short, if a blade went astray on the way.
  for (
    let i = 0;
    i < 4 && Math.min(jarred(me, "aspect.craft"), jarred(me, "aspect.change")) < 8;
    i++
  ) {
    make(me, "recipe.twig_blade", 1, AT.toolBench);
    distill(me, ["item.twig_blade"]);
  }
  me.claimAll();
  me.expectDone("quest.canopy.a_jar_of_phials");
  for (let i = 0; i < 2; i++) {
    expect(infuse(me, "recipe.ritual_thaumium", "item.iron_ingot")).toBe("item.thaumium_ingot");
  }
  me.claimAll();
  me.claimAll();
  me.expectDone("quest.canopy.an_infusion");
  me.expectDone("quest.canopy.thaumium");
}

/** The lectern by the second pool, and an enchant on a twig blade. */
function lectern(me: Hearth): void {
  fill(me, MAGIC.pools[1], 4000);
  make(me, "recipe.pool_bloomsteel", 1, MAGIC.pools[1]);
  make(me, "recipe.livingwood_planks", 1, SPOT.workbench);
  make(me, "recipe.paper", 2, SPOT.workbench);
  stand(me, "recipe.enchanting_lectern", MAGIC.lectern, MAGIC.runicTable);
  me.claimAll();
  me.expectDone("quest.canopy.the_enchanting_lectern");
  make(me, "recipe.twig_blade", 1, AT.toolBench);
  into(me, MAGIC.lectern, "item.twig_blade", 1, 0);
  const [x, y] = MAGIC.lectern;
  me.goNear(x, y);
  me.world.events = [];
  me.do({ type: "enchant", x, y, z: ON });
  const told = me.world.events.filter((event) => event.type === "lectern").at(-1);
  if (told?.type !== "lectern") throw new Error("the lectern said nothing");
  const offer = told.offers[0];
  if (!offer) throw new Error("the lectern offered nothing");
  const type = offer.essence.slice("item.essence_".length);
  press(me, { [type]: offer.essences });
  if (offer.rune) make(me, `recipe.${offer.rune.slice("item.".length)}`, 1, MAGIC.runicTable);
  fill(me, MAGIC.pools[1], offer.nectar);
  me.goNear(x, y);
  me.do({ type: "enchant", offer: 0, x, y, z: ON });
  emptyOut(me, MAGIC.lectern);
  me.claimAll();
  me.expectDone("quest.canopy.an_enchant");
}

/**
 * The Verdant Conclave as a Heartwright: an essence of every type pressed and
 * blended at the Runic Table, a bloomsteel and a skysilver ingot, and both
 * living pools filled to 200,000 by their Dayblossoms while away.
 */
function conclave(me: Hearth): void {
  takeCalling(me, "calling.heartwright");
  me.claimAll();
  me.expectDone("quest.canopy.three_hats");
  press(me, Object.fromEntries(Object.keys(FLOWER_OF).map((type) => [type, 1])));
  fill(me, MAGIC.pools[0], 10_000);
  make(me, "recipe.verdant_blend", 1, MAGIC.runicTable);
  fill(me, MAGIC.pools[1], 3000);
  make(me, "recipe.pool_bloomsteel", 1, MAGIC.pools[1]);
  ensure(me, "item.skysilver_ingot", 1);
  const held = () => MAGIC.pools.reduce((sum, pool) => sum + nectarIn(me, pool), 0);
  const before = NECTAR_WAIT.hours;
  for (let hours = 0; held() < 200_000; hours++) {
    if (hours > 12) throw new Error(`the circle's pools hold ${held()} of 200,000`);
    me.goNear(...MAGIC.away);
    me.world.catchUp(HOUR_TICKS * 60);
    NECTAR_WAIT.hours += 1;
  }
  CONCLAVE.hours = NECTAR_WAIT.hours - before;
  const made = infuse(me, "recipe.ritual_verdant_conclave", "item.bloomsteel_ingot", [
    "item.skysilver_ingot",
    "item.verdant_blend",
  ]);
  expect(made).toBe("item.verdant_ingot");
  me.claimAll();
  me.expectDone("quest.canopy.the_verdant_conclave");
}

const CONCLAVE = { hours: 0 };

/**
 * Wisteria Reach, which Quill opens, played by the scripted delver with
 * Assist off: to the Bookwyrm, then with the Phial Sling until Wick is free
 * and the Unraveled soothed.
 */
function wisteria(me: Hearth): void {
  soups(me, 30);
  const island = content.islands.find((one) => one.id === "island.wisteria_reach");
  const dungeon = content.dungeons.find((one) => one.id === island?.dungeon);
  if (!island || !dungeon) throw new Error("no Wisteria Reach");
  const kit = [
    "item.grappling_hook",
    "item.ember_lantern",
    "item.iron_pickaxe",
    "item.cobblestone",
  ];
  me.tidy(new Set([...kit, "item.turnip_soup"]), false);
  for (const item of kit) ensure(me, item, 1);
  me.pull("item.turnip_soup");
  sailTo(me, island.id);
  expect(me.world.state.assist).toBe(false);
  const soothed = (creature: string) =>
    me.world.state.zones[dungeon.template]?.dungeon?.soothed.includes(creature) ?? false;
  const base = {
    food: ["item.turnip_soup"],
    pickaxe: "item.iron_pickaxe",
    lantern: "item.ember_lantern",
    island,
    hook: "item.grappling_hook",
    // Seeds, odds and ends and found gear make room in a full bag for a phial or a
    // reagent; what is set down goes to the lost and found in time (D-058).
    spare: (item: string) => {
      const def = defs.item(item);
      return (
        def?.tags.includes("seed") === true ||
        def?.weapon !== undefined ||
        def?.accessory !== undefined ||
        def?.armor !== undefined ||
        [
          "item.pebble",
          "item.fiber",
          "item.paper",
          "item.wood_bucket",
          "item.glass",
          "item.silk",
          "item.spire_shard",
        ].includes(item)
      );
    },
  };
  const first = new Delver(me.world, ME, dungeon, base);
  first.run(() => soothed(dungeon.miniBoss));
  me.world.tick(5);
  const second = new Delver(me.world, ME, dungeon, { ...base, sling: dungeon.item });
  second.report.rooms.push(...first.report.rooms);
  second.run(
    () => soothed(dungeon.keeper) && me.world.state.flags["freed.villager.wick"] === true,
    4000,
  );
  EXPLORED.rooms += new Set(second.report.rooms).size;
  EXPLORED.rolls += first.report.rolls + second.report.rolls;
  sailHome(me);
  me.claimAll();
  for (const id of ["the_study_garden", "into_the_archive", "the_bookwyrm", "wick_wakes"]) {
    me.expectDone(`quest.canopy.${id}`);
  }
}

/** The callings' ranks as the run earned them, before the Arcanist's is handed over (D-272). */
const EARNED: Record<string, { rank: number; xp: number }> = {};

/**
 * The Thaum Core as an Arcanist at rank 8 with Steady hands: a phial of every
 * aspect distilled into the jars, the Unraveled's Loose Thread, the Tender's
 * ink and the verdant ingot on the pedestals. Then the first bud at dawn.
 */
function thaumCore(me: Hearth): void {
  takeCalling(me, "calling.arcanist");
  const callings = me.world.player(ME).callings;
  for (const [id, one] of Object.entries(callings?.ranks ?? {}))
    EARNED[id] = { rank: one.rank, xp: one.xp };
  // The Arcanist's rank 8 is handed over: the run earns ranks 3 to 5, not 8 (D-272).
  if (callings) {
    const ranks = { ...callings.ranks, "calling.arcanist": { rank: 8, xp: 0 } };
    me.world.patch(ME, { callings: { ...callings, ranks } });
  }
  me.do({ type: "capstone" });
  me.claimAll();
  me.expectDone("quest.canopy.a_capstone");
  expect(me.world.player(ME).callings?.steady).toBe(true);
  // A phial of every aspect: sand, the Tender's ink, bone meal, ink, iron and a glow potion.
  const things = [
    "item.sand",
    "item.tenders_ink",
    "item.bone_meal",
    "item.ink",
    "item.iron_ingot",
    "item.potion_glow",
  ];
  for (const item of things) ensure(me, item, 1);
  ensure(me, "item.tenders_ink", 2);
  distill(me, things);
  for (const aspect of content.aspects) expect(jarred(me, aspect.id)).toBeGreaterThan(0);
  const made = infuse(me, "recipe.ritual_thaum_core", "item.thaumium_ingot", [
    "item.loose_thread",
    "item.tenders_ink",
    "item.verdant_ingot",
  ]);
  expect(made).toBe("item.thaum_core");
  expect(me.world.player(ME).callings?.steady).toBeUndefined();
  me.claimAll();
  me.expectDone("quest.canopy.the_unraveled");
  me.expectDone("quest.canopy.the_thaum_core");
  dawn(me);
  me.claimAll();
  me.expectDone("quest.canopy.the_first_bud");
}

/**
 * First Magic (v0.7 spec, acceptance 333), played on from both v0.6 capstones:
 * a flower farm, brews, rituals and the Verdant Conclave, Aspectry to
 * thaumium and an enchant, three callings and a capstone, Wisteria Reach to
 * Wick and the Unraveled with Assist off, the Thaum Core and the first bud.
 */
function v07(me: Hearth): void {
  for (const stage of [
    magicBegins,
    florabinding,
    flowerFarm,
    magicNeighbors,
    circle,
    brewing,
    rituals,
    aspectry,
    infusion,
    lectern,
    conclave,
    wisteria,
    thaumCore,
  ])
    stage(me);
}

// v0.8, Living Things (docs/29-milestone-v0.8-spec.md, acceptance 365)

/** The Life works: a dirt shelf east of the Gale works, the new homes and the barns. */
const LIFE = {
  shelf: { x0: 30, x1: 48, y0: -26, y1: 6 },
  cottages: [
    [28, 24],
    [35, 24],
    [42, 24],
    [-7, 24],
  ] as readonly Cell2[],
  /** Bee houses and apiaries in a row, with a bed of flowers on each side. */
  hives: [
    [32, -23],
    [35, -23],
    [38, -23],
    [41, -23],
    [44, -23],
    [47, -23],
  ] as readonly Cell2[],
  flowerRows: [-25, -21],
  centrifuge: [31, -19] as Cell2,
  /** Farm blocks of 3 by 3 round an iron sprinkler: crop sticks north and south of it. */
  blocks: [
    [32, -15],
    [35, -15],
    [38, -15],
    [41, -15],
    [44, -15],
    [32, -12],
    [35, -12],
    [38, -12],
    [41, -12],
    [44, -12],
  ] as readonly Cell2[],
  infuser: [47, -15] as Cell2,
  analyzer: [47, -13] as Cell2,
  /** How many animals a barn keeps for its breeding line: the best, and their young. */
  herdSize: 5,
  barns: [
    [31, -2],
    [39, -2],
  ] as readonly Cell2[],
  keg: [47, -8] as Cell2,
  cask: [47, -6] as Cell2,
  jars: [
    [47, -4],
    [47, -2],
  ] as readonly Cell2[],
} as const;

/** Buys from a villager's shop, standing beside them. */
function buy(me: Hearth, villager: string, recipeId: string, count = 1): void {
  const one = me.world.state.villagers[villager];
  if (!one) throw new Error(`${villager} is not on the island`);
  me.goNear(Math.floor(one.pos.x), Math.floor(one.pos.y));
  me.do({ type: "craft", recipeId, count, villager });
}

/** The bag slot of a bee of a species in a role. */
function beeSlot(me: Hearth, role: "princess" | "drone" | "queen", species?: string): number {
  return me.world.player(ME).inventory.findIndex((stack) => {
    const bee = stack?.inst && "bee" in stack.inst ? stack.inst.bee : undefined;
    return bee?.role === role && (!species || activeAllele(bee.genes, "species") === species);
  });
}

/** A princess and a drone moved into a bee house or apiary. */
function pairUp(me: Hearth, [x, y]: Cell2, princess: string, drone: string): void {
  me.use("open", x, y, ON);
  for (const [role, species, slot] of [
    ["princess", princess, 0],
    ["drone", drone, 1],
  ] as const) {
    const from = beeSlot(me, role, species);
    if (from < 0) throw new Error(`no ${species} ${role} in the bag`);
    me.do({
      type: "moveItem",
      from: { c: "inv", slot: from },
      to: { c: "container", slot },
      count: 1,
    });
  }
  me.do({ type: "containerClose" });
}

/** Puts a stack from the bag into a machine's input. */
function feedMachine(me: Hearth, [x, y]: Cell2, item: string, count = 1): void {
  ensure(me, item, count);
  me.goNear(x, y);
  me.do({
    type: "machineMove",
    x,
    y,
    z: ON,
    from: { c: "inv", slot: me.slotOf(item) },
    to: { c: "in", slot: -1 },
    count,
  });
}

/** Tills a cell with a hoe that still has wear in it: a stone hoe when the old ones are worn. */
function tillAt(me: Hearth, x: number, y: number): void {
  const hoes = ["item.stone_hoe", "item.wood_hoe"];
  const good = () =>
    me.world
      .player(ME)
      .inventory.find((stack) => stack && hoes.includes(stack.item) && !worn(stack))?.item;
  if (!good()) make(me, "recipe.stone_hoe", 1, SPOT.workbench);
  const hoe = good();
  if (!hoe) throw new Error("no hoe");
  me.goNear(x, y);
  if (
    me.world.player(ME).inventory.some((stack) => stack && hoes.includes(stack.item) && worn(stack))
  )
    me.tidy();
  me.hold(hoe);
  me.use("till", x, y, GROUND);
}

/** Plants a seed on the cell (tilling dirt first for a crop). */
function sow(me: Hearth, seed: string, x: number, y: number, till = false): void {
  if (till && !me.world.block(x, y, GROUND)?.startsWith("block.farmland")) tillAt(me, x, y);
  ensure(me, seed, 1);
  me.goNear(x, y);
  me.do({ type: "place", slot: me.slotOf(seed), x, y, z: ON });
}

/** Fills a trough to the brim from buckets of sky water. */
function fillTrough(me: Hearth, [x, y]: Cell2): void {
  const full = (stack: ItemStack | null | undefined) =>
    stack?.item === "item.wood_bucket_water" && !!stack.inst && "charges" in stack.inst;
  for (let i = 0; i < 6; i++) {
    const tank = me.world.entity(x, y, ON)?.state.tank;
    if ((tank?.mb ?? 0) > balance.animals.troughMb - 1000) return;
    // A bucket scooped full from the sky beside the barrel.
    if (!me.world.player(ME).inventory.some(full)) {
      ensure(me, "item.wood_bucket", 1);
      const [vx, vy] = me.voidBeside(AT.barrel);
      me.hold("item.wood_bucket");
      me.use("fill", vx, vy, GROUND);
    }
    const slot = me.world.player(ME).inventory.findIndex(full);
    me.goNear(x, y);
    me.do({ type: "selectSlot", slot });
    me.do({ type: "interact", verb: "pour", x, y, z: ON });
  }
}

const FLOWER_SEEDS = ["item.rimebell_seeds", "item.daisy_seeds", "item.clover_seeds"] as const;

/** The Life works laid out: bee houses, the farm blocks, the artisan machines and two barns. */
function lifeWorks(me: Hearth): void {
  // Planks for the pieces (the island's trees are cut by now).
  given(me, "item.heartwood_planks", 128);
  // Flowers round the hives: daisies (solar) and clover (grove), with rimebells (frost) from Juniper.
  buy(me, "villager.juniper", "recipe.trade.juniper.rimebell_seeds", 3);
  LIFE.flowerRows.forEach((y, row) => {
    for (let x = 31; x <= 47; x++) {
      const seed = FLOWER_SEEDS[(x + row) % 3] ?? "item.daisy_seeds";
      if (me.total(seed) === 0) continue;
      sow(me, seed, x, y);
    }
  });
  for (let i = 0; i < 4; i++) make(me, "recipe.bee_house", 1, SPOT.workbench);
  make(me, "recipe.hand_centrifuge", 1, SPOT.workbench);
  setDown(me, "item.hand_centrifuge", ...LIFE.centrifuge);
  for (const at of LIFE.hives.slice(0, 4)) setDown(me, "item.bee_house", ...at);
  // The frost and rocky lines start now, for wax and for drones later; the forest pair waits for a meadow bee.
  pairUp(me, LIFE.hives[2] ?? [0, 0], "bee.frost", "bee.frost");
  pairUp(me, LIFE.hives[3] ?? [0, 0], "bee.rocky", "bee.rocky");
}

/** Stands the player beside a cell of a zone that is not home, on its ground. */
function standOn(me: Hearth, zoneId: string, x: number, y: number): void {
  const zone = me.world.state.zones[zoneId];
  if (!zone) throw new Error(`no ${zoneId}`);
  const topOf = (cx: number, cy: number) => {
    for (let z = 15; z >= 0; z--) if (blockAt(zone.grid, cx, cy, z)) return z;
    return null;
  };
  for (const [dx, dy] of [
    [0, 1],
    [1, 0],
    [-1, 0],
    [0, -1],
    [1, 1],
    [-1, 1],
    [1, -1],
    [-1, -1],
  ] as const) {
    const top = topOf(x + dx, y + dy);
    if (top === null) continue;
    if (zone.tileEntities.get(`${x + dx},${y + dy},${top + 1}`)) continue;
    if (blockAt(zone.grid, x + dx, y + dy, top + 1)) continue;
    me.world.patch(ME, { body: bodyAt(x + dx + 0.5, y + dy + 0.5, 2 * (top + 1)) });
    return;
  }
  throw new Error(`nowhere to stand by ${x},${y} in ${zoneId}`);
}

/** Sails to an island, scoops its wild hive and sails home with its princess and drone. */
function scoopOn(me: Hearth, island: string): void {
  const def = content.islands.find((one) => one.id === island);
  const dungeon = content.dungeons.find((one) => one.id === def?.dungeon);
  if (!dungeon) throw new Error(`no ${island}`);
  ensure(me, "item.bee_scoop", 1);
  sailTo(me, island);
  const zone = me.world.state.zones[dungeon.template];
  const hive = [...(zone?.tileEntities.values() ?? [])].find((one) =>
    one.def.startsWith("te.wild_hive_"),
  );
  if (!hive) throw new Error(`no wild hive on ${island}`);
  standOn(me, dungeon.template, hive.x, hive.y);
  me.hold("item.bee_scoop");
  me.do({ type: "breakStart", x: hive.x, y: hive.y, z: hive.z });
  me.world.ticksUntil(
    () =>
      !me.world.state.zones[dungeon.template]?.tileEntities.get(`${hive.x},${hive.y},${hive.z}`),
    2000,
  );
  sailHome(me);
}

/** The new homes, the Life shelf, and the first wild hives scooped on the islands. */
function lifeArrivals(me: Hearth): void {
  cottages(me, LIFE.cottages);
  dirtShelf(me, LIFE.shelf);
  make(me, "recipe.bee_scoop", 1, SPOT.workbench);
  // Home is in the Home Skies, where its temperate bees can work, unless it sailed since.
  homeSkies(me);
  // The islands' hives come at 6:00.
  dawn(me);
  scoopOn(me, "island.ancient_ruins");
  scoopOn(me, "island.frost_spire");
  me.goNear(...AZALEA);
  // Mushroom Hollow was never found: a first landing builds it, and its hive comes at 6:00.
  sailTo(me, "island.mushroom_hollow");
  sailHome(me);
  dawn(me);
  scoopOn(me, "island.mushroom_hollow");
  me.claimAll();
  me.expectDone("quest.canopy.a_wild_hive");
}

/** The cells of a farm block round its sprinkler. */
function blockCells([cx, cy]: Cell2): { sticks: Cell2[]; corners: Cell2[]; sides: Cell2[] } {
  return {
    sticks: [
      [cx, cy - 1],
      [cx, cy + 1],
    ],
    corners: [
      [cx - 1, cy - 1],
      [cx + 1, cy - 1],
      [cx - 1, cy + 1],
      [cx + 1, cy + 1],
    ],
    sides: [
      [cx - 1, cy],
      [cx + 1, cy],
    ],
  };
}

/** The farm blocks, the artisan machines, the barns and their cluckers. */
function lifeFarm(me: Hearth): void {
  // The farm: every cell of a block tilled, an iron sprinkler in the middle.
  for (const block of LIFE.blocks) {
    const { sticks, corners, sides } = blockCells(block);
    for (const [x, y] of [...sticks, ...corners, ...sides]) tillAt(me, x, y);
    make(me, "recipe.sprinkler_copper", 1, SPOT.workbench);
    make(me, "recipe.sprinkler_iron", 1, SPOT.workbench);
    setDown(me, "item.sprinkler_iron", ...block);
  }
  // Turnips and potatoes on the corners of the first four blocks, crop sticks between them.
  for (const block of LIFE.blocks.slice(0, 4)) {
    const { corners } = blockCells(block);
    corners.forEach(([x, y], i) =>
      sow(me, i % 2 === 0 ? "item.turnip_seeds" : "item.potato", x, y),
    );
  }
  // The artisan machines: hoops, a keg, a cask and two preserves jars.
  make(me, "recipe.hoop", 6, SPOT.workbench);
  make(me, "recipe.keg", 1, SPOT.workbench);
  make(me, "recipe.aging_cask", 1, SPOT.workbench);
  make(me, "recipe.preserves_jar", 2, SPOT.workbench);
  setDown(me, "item.keg", ...LIFE.keg);
  setDown(me, "item.aging_cask", ...LIFE.cask);
  for (const at of LIFE.jars) setDown(me, "item.preserves_jar", ...at);
  // Apples from the orchard's season, as the island would have kept them (handed over).
  feedMachine(me, LIFE.keg, "item.apple", 1);
  for (const at of LIFE.jars) feedMachine(me, at, "item.potato", 1);
  me.claimAll();
  me.expectDone("quest.canopy.a_keg");
  // Two barns: a cottage kit with no bed, a trough and a feeder.
  for (const [ox, oy] of LIFE.barns) {
    me.tidy();
    given(me, "item.kit_cottage", 1);
    standIn(me, ox + 1, oy + 1);
    me.do({
      type: "kitPlace",
      slot: me.slotOf("item.kit_cottage"),
      rotation: 0,
      x: ox,
      y: oy,
      z: GROUND,
    });
    make(me, "recipe.trough", 1, SPOT.workbench);
    make(me, "recipe.feeder", 1, SPOT.workbench);
    setDown(me, "item.trough", ox + 1, oy + 1);
    setDown(me, "item.feeder", ox + 5, oy + 1);
    fillTrough(me, [ox + 1, oy + 1]);
    into(me, [ox + 5, oy + 1], "item.hay", 20, 0);
    // Four cluckers in each, from Thatch's baskets (handed over, as his stock).
    for (let i = 0; i < 4; i++) {
      ensure(me, "item.clucker_basket", 1);
      const [x, y] = [ox + 2 + (i % 3), oy + 3 + Math.floor(i / 3)];
      me.goNear(x, y);
      me.do({ type: "place", slot: me.slotOf("item.clucker_basket"), x, y, z: ON });
    }
  }
  me.claimAll();
}

/** The pairs a queen and her drone are bred from, the best first (5.3). */
const BEE_PAIRS: readonly (readonly [string, string])[] = [
  ["bee.iron", "bee.frost"],
  ["bee.copper", "bee.diligent"],
  ["bee.rocky", "bee.cultivated"],
  ["bee.cultivated", "bee.common"],
  ["bee.common", "bee.meadow"],
  ["bee.meadow", "bee.forest"],
];

interface BagBee {
  slot: number;
  role: string;
  species: string;
}

function bagBees(me: Hearth): BagBee[] {
  return me.world.player(ME).inventory.flatMap((stack, slot) => {
    const bee = stack?.inst && "bee" in stack.inst ? stack.inst.bee : undefined;
    return bee ? [{ slot, role: bee.role, species: activeAllele(bee.genes, "species") }] : [];
  });
}

/** Every bee the island holds, in the bag and the chests (the slot is the bag's, or -1). */
function islandBees(me: Hearth): BagBee[] {
  const chested = me.chests().flatMap(([x, y]) =>
    me.slots(x, y).flatMap((stack) => {
      const bee = stack?.inst && "bee" in stack.inst ? stack.inst.bee : undefined;
      return bee ? [{ slot: -1, role: bee.role, species: activeAllele(bee.genes, "species") }] : [];
    }),
  );
  return [...bagBees(me), ...chested];
}

/** One bee of a role and species from the chests into the bag, unless the bag has one. */
function fetchBee(me: Hearth, role: "princess" | "drone", species: string): void {
  if (beeSlot(me, role, species) >= 0) return;
  if (!me.world.player(ME).inventory.includes(null)) me.tidy();
  for (const [x, y] of me.chests()) {
    const slot = me.slots(x, y).findIndex((stack) => {
      const bee = stack?.inst && "bee" in stack.inst ? stack.inst.bee : undefined;
      return bee?.role === role && activeAllele(bee.genes, "species") === species;
    });
    if (slot < 0) continue;
    me.use("open", x, y, ON);
    me.do({
      type: "moveItem",
      from: { c: "container", slot },
      to: { c: "inv", slot: -1 },
      count: 1,
    });
    me.do({ type: "containerClose" });
    return;
  }
}

/** The first slot of a hive's combs and offspring. */
const hiveOut = (me: Hearth, [x, y]: Cell2) =>
  me.world.entity(x, y, ON)?.def === "te.bee_house" ? 2 : 5;

/**
 * A round of the apiary: combs and offspring out, combs spun, and every empty
 * hive given the best pair the bag holds (a mutation pair first, else a
 * princess and a drone of her own line). In the Storm Belt only an iron queen
 * works, with a frost drone, for the skysilver bee.
 */
function beeKeeping(
  me: Hearth,
  picker?: (me: Hearth, bees: BagBee[]) => [string, string] | undefined,
): void {
  const hives = LIFE.hives.filter(([x, y]) => me.world.entity(x, y, ON));
  me.tidy();
  // With a picker the offspring come out first: the island's drones would fill the bag.
  if (!picker) {
    me.pull("item.princess");
    me.pull("item.drone");
  }
  for (const at of hives) {
    const [x, y] = at;
    const out = hiveOut(me, at);
    if (!me.slots(x, y).some((stack, i) => i >= out && stack)) continue;
    me.use("open", x, y, ON);
    me.slots(x, y).forEach((stack, slot) => {
      if (slot < out || !stack) return;
      if (!me.world.player(ME).inventory.includes(null)) return;
      me.do({
        type: "moveItem",
        from: { c: "container", slot },
        to: { c: "inv", slot: -1 },
        count: stack.count,
      });
    });
    me.do({ type: "containerClose" });
  }
  // Combs spun at the hand centrifuge into honey, wax and what each species gives.
  const combs = me.world
    .player(ME)
    .inventory.flatMap((stack) => (stack?.item.startsWith("item.comb_") ? [stack.item] : []));
  if (me.world.player(ME).inventory.filter((stack) => !stack).length < 4) {
    me.tidy(new Set([...KEEP, ...combs]));
  }
  for (const stack of [...me.world.player(ME).inventory]) {
    if (!stack?.item.startsWith("item.comb_")) continue;
    const count = me.count(stack.item);
    if (count === 0) continue;
    me.craft(`recipe.spin_${stack.item.slice("item.comb_".length)}`, count, LIFE.centrifuge);
  }
  // With a picker, the frames go in first: a bag full of drones would put the bees away again.
  if (picker) for (const at of hives) frameUp(me, at);
  if (!picker) {
    me.pull("item.princess");
    me.pull("item.drone");
  }
  const storm = me.world.state.sky.region === "region.storm_belt";
  // Apiaries first: their mutation frames make the rare pairs worth more there.
  const apiary = ([x, y]: Cell2) => me.world.entity(x, y, ON)?.def === "te.apiary";
  for (const at of [...hives.filter(apiary), ...hives.filter((at) => !apiary(at))]) {
    const [x, y] = at;
    if (!picker) frameUp(me, at);
    if (me.slots(x, y)[0]) continue;
    if (picker) {
      // The island's bees, in the bag and the chests; the two picked are fetched as needed.
      const picked = picker(me, islandBees(me));
      if (picked) {
        fetchBee(me, "princess", picked[0]);
        fetchBee(me, "drone", picked[1]);
        pairUp(me, at, picked[0], picked[1]);
      }
      continue;
    }
    const bees = bagBees(me);
    const princess = (species: string) =>
      bees.find((one) => one.role === "princess" && one.species === species);
    const drone = (species: string) =>
      bees.find((one) => one.role === "drone" && one.species === species);
    let pick: [string, string] | undefined;
    for (const [a, b] of BEE_PAIRS) {
      const stormPair = a === "bee.iron" && b === "bee.frost";
      if (stormPair !== storm) continue;
      if (princess(a) && drone(b)) pick = [a, b];
      else if (!storm && princess(b) && drone(a)) pick = [b, a];
      if (pick) break;
    }
    if (!pick && !storm) {
      // A line kept going: a princess with a drone of her own kind, or any drone.
      // Meadow and forest princesses wait for each other until the first common bee.
      const keep = (species: string) =>
        (species === "bee.meadow" || species === "bee.forest") &&
        !me.world.state.counters["bee_mutations:bee.common"];
      const own = bees.find(
        (one) => one.role === "princess" && !keep(one.species) && drone(one.species),
      );
      const first = bees.find((one) => one.role === "princess" && !keep(one.species));
      const anyDrone = bees.find((one) => one.role === "drone");
      if (own) pick = [own.species, own.species];
      else if (first && anyDrone) pick = [first.species, anyDrone.species];
    }
    if (pick) pairUp(me, at, pick[0], pick[1]);
  }
}

/** Puts some of an item into a container, from as many of the bag's stacks as it takes. */
function stock(me: Hearth, [x, y]: Cell2, item: string, count: number): void {
  ensure(me, item, count);
  me.use("open", x, y, ON);
  let left = count;
  me.world.player(ME).inventory.forEach((stack, slot) => {
    if (left <= 0 || stack?.item !== item) return;
    const n = Math.min(left, stack.count);
    me.do({
      type: "moveItem",
      from: { c: "inv", slot },
      to: { c: "container", slot: -1 },
      count: n,
    });
    left -= n;
  });
  me.do({ type: "containerClose" });
}

/** Lifts an animal back into its basket with an empty hand (D-313), once it stands alone. */
function liftOut(me: Hearth, id: string): void {
  for (let tries = 0; tries < 40 && me.world.state.animals[id]; tries++) {
    const now = me.world.state.animals[id];
    if (!now) return;
    const [x, y] = [Math.floor(now.pos.x), Math.floor(now.pos.y)];
    if (nearestAt(me, x, y) === id) {
      if (!me.world.player(ME).inventory.includes(null)) me.tidy();
      me.goNear(x, y);
      me.hold(null);
      me.world.act(ME, { type: "interact", verb: "lift", x, y, z: ON });
    }
    me.world.tick(10);
  }
  if (me.world.state.animals[id]) throw new Error(`could not lift ${id}`);
}

/** The animal an aim at a cell finds: the nearest to its middle, within a tile. */
function nearestAt(me: Hearth, x: number, y: number): string | undefined {
  let best: string | undefined;
  let bestDistance = 1;
  for (const one of herd(me)) {
    const d = Math.hypot(one.pos.x - (x + 0.5), one.pos.y - (y + 0.5));
    if (d <= bestDistance) {
      best = one.id;
      bestDistance = d;
    }
  }
  return best;
}

/** Every animal at home, in the order of its id. */
function herd(me: Hearth) {
  return Object.values(me.world.state.animals).sort((a, b) => (a.id < b.id ? -1 : 1));
}

/**
 * A morning at the barns: the troughs filled and the feeders topped up with
 * hay, every animal petted (its product picked up), the grown ones off their
 * cooldown given their love item, and the Rancher's Golden morning.
 */
function ranchDay(me: Hearth): void {
  const day = me.world.state.clock.day;
  for (const [ox, oy] of LIFE.barns) {
    fillTrough(me, [ox + 1, oy + 1]);
    const feeder = me.slots(ox + 5, oy + 1);
    const hay = feeder.reduce(
      (sum, stack) => sum + (stack?.item === "item.hay" ? stack.count : 0),
      0,
    );
    if (hay < 16) stock(me, [ox + 5, oy + 1], "item.hay", 32 - hay);
  }
  // Every animal petted, which also picks up what it has waiting.
  for (const animal of herd(me)) {
    const [x, y] = [Math.floor(animal.pos.x), Math.floor(animal.pos.y)];
    me.hold(null);
    me.goNear(x, y);
    me.world.act(ME, { type: "interact", verb: "pet", x, y, z: ON });
  }
  // In each barn with room, the two best grown animals of a kind that may breed get their love item.
  const score = (one: Animal) =>
    (one.genes?.yield ?? 1) + (one.genes?.speed ?? 1) + (one.genes?.temperament ?? 1);
  const barns = new Map<string, Animal[]>();
  for (const one of herd(me)) {
    const at = `${one.barn.x},${one.barn.y}`;
    barns.set(at, [...(barns.get(at) ?? []), one]);
  }
  for (const all of barns.values()) {
    // The plainest grown animals go back into their baskets (D-313), so the line has room.
    const keep = [...all].sort((p, q) => score(q) - score(p) || (p.id < q.id ? -1 : 1));
    for (const plain of keep.splice(LIFE.herdSize)) {
      if (plain.youngUntil !== undefined && plain.youngUntil > day) continue;
      liftOut(me, plain.id);
    }
    const animals = all.filter((one) => me.world.state.animals[one.id]);
    if (animals.length >= balance.animals.barnMax) continue;
    const ready = animals
      .filter((one) => one.youngUntil === undefined || one.youngUntil <= day + 1)
      .filter(
        (one) => one.bredDay === undefined || day + 1 - one.bredDay >= balance.animals.breedDays,
      )
      .sort((p, q) => score(q) - score(p));
    for (const kind of new Set(ready.map((one) => one.def))) {
      const def = defs.animal(kind);
      if (!def || !("item" in def.love)) continue;
      for (const animal of ready.filter((one) => one.def === kind).slice(0, 2)) {
        ensure(me, def.love.item, 1);
        me.hold(def.love.item);
        // Animals step about: wait until it stands alone in its cell, then give it.
        for (let tries = 0; tries < 40; tries++) {
          const now = me.world.state.animals[animal.id];
          if (!now || now.lovedDay === me.world.state.clock.day) break;
          const [x, y] = [Math.floor(now.pos.x), Math.floor(now.pos.y)];
          if (nearestAt(me, x, y) === now.id) {
            me.goNear(x, y);
            me.world.act(ME, { type: "interact", verb: "feed", x, y, z: ON });
          }
          me.world.tick(10);
        }
      }
    }
  }
  if (me.world.player(ME).callings?.active === "calling.rancher") {
    me.world.act(ME, { type: "capstone" });
  }
}
/** The Rancher taken up at a Calling Stone, with rank 8 handed over for Golden morning (as D-272). */
function rancher(me: Hearth): void {
  takeCalling(me, "calling.rancher");
  const callings = me.world.player(ME).callings;
  if (callings) {
    const ranks = { ...callings.ranks, "calling.rancher": { rank: 8, xp: 0 } };
    me.world.patch(ME, { callings: { ...callings, ranks } });
  }
}

/** One day of the Life works, from its morning to the next. */
function lifeDay(me: Hearth): void {
  if (me.world.player(ME).callings?.active !== "calling.rancher") rancher(me);
  // At 7:00, once the queens can fly.
  me.world.ticksUntil(() => me.world.state.clock.tickOfDay >= HOUR_TICKS, DAY_TICKS);
  ranchDay(me);
  // The meadow hive at home, scooped whenever it has grown back.
  const meadow = [...me.world.zone.tileEntities.values()].find(
    (one) => one.def === "te.wild_hive_meadow",
  );
  if (meadow) {
    me.hold("item.bee_scoop");
    me.goNear(meadow.x, meadow.y);
    me.do({ type: "breakStart", x: meadow.x, y: meadow.y, z: meadow.z });
    me.world.ticksUntil(() => !me.world.entity(meadow.x, meadow.y, meadow.z), 2000);
  }
  beeKeeping(me);
  cropRound(me);
  me.tidy();
  me.claimAll();
  // Again at 14:00: short-lived queens finish within a day.
  me.world.ticksUntil(() => me.world.state.clock.tickOfDay >= 8 * HOUR_TICKS, DAY_TICKS);
  beeKeeping(me);
  cropRound(me);
  me.tidy();
  // And once more in the evening, for the crops.
  me.world.ticksUntil(() => me.world.state.clock.tickOfDay >= 13 * HOUR_TICKS, DAY_TICKS);
  cropRound(me);
  me.claimAll();
  dawn(me);
}

/** Frames for an apiary, best first: a mutation frame, a proven frame, a plain one. */
const FRAME_ORDER = ["item.frame_mutation", "item.frame_proven", "item.frame_plain"] as const;

/** Tops up an apiary's frames from the bag and the chests, one of each kind it lacks. */
function frameUp(me: Hearth, [x, y]: Cell2): void {
  if (me.world.entity(x, y, ON)?.def !== "te.apiary") return;
  const slots = me.slots(x, y);
  FRAME_ORDER.forEach((frame, i) => {
    const slot = 2 + i;
    if (slots[slot]) return;
    if (me.count(frame) === 0) me.pull(frame);
    const from = me.slotOf(frame);
    if (from < 0) return;
    me.use("open", x, y, ON);
    me.do({
      type: "moveItem",
      from: { c: "inv", slot: from },
      to: { c: "container", slot },
      count: 1,
    });
    me.do({ type: "containerClose" });
  });
}

/**
 * Two apiaries beside the bee houses, with frames: mutation frames made of
 * fairy essence from the press, proven ones of honey and wax, plain ones of
 * planks and wax. Copper ingots and planks are handed over.
 */
function lifeApiaries(me: Hearth): void {
  me.tidy();
  given(me, "item.copper_ingot", 4);
  given(me, "item.heartwood_planks", 32);
  for (let i = 0; i < 2; i++) make(me, "recipe.apiary", 1, SPOT.workbench);
  for (const at of LIFE.hives.slice(4, 6)) setDown(me, "item.apiary", ...at);
  me.pull("item.essence_fairy");
  const mutation = Math.floor(me.count("item.essence_fairy") / 2);
  make(me, "recipe.frame_plain", 4 + mutation, SPOT.workbench);
  for (let i = 0; i < mutation; i++) make(me, "recipe.frame_mutation", 1, SPOT.workbench);
  // One at a time: a frame is a stack of one, and a full bag keeps one stack of each input.
  for (let i = 0; i < 2; i++) make(me, "recipe.frame_proven", 1, SPOT.workbench);
  for (const at of LIFE.hives.slice(4, 6)) frameUp(me, at);
}

/** The resource crops up their tiers, each on its own farm blocks (5.2, D-291). */
const RESOURCE_LINE = [
  { name: "wood", blocks: [4] },
  { name: "copper", blocks: [5] },
  { name: "iron", blocks: [6, 7] },
  { name: "skysilver", blocks: [8] },
] as const;

/** The cells of a farm block a crop grows on: all but the sprinkler. */
function blockFarm(block: Cell2): Cell2[] {
  const { sticks, corners, sides } = blockCells(block);
  return [...sticks, ...corners, ...sides];
}

/**
 * Crop sticks between the turnips and the potatoes, a Seed Infuser, and the
 * first wood seeds on their blocks.
 */
function lifeCrops(me: Hearth): void {
  me.tidy();
  // Sorrel comes once the island has harvested eight kinds: a rimebell and a
  // clover picked from the hive beds (and sown again) make them eight.
  for (const kind of ["rimebell", "clover"]) {
    const seed = `item.${kind}_seeds`;
    const flower = [...me.world.zone.tileEntities.values()].find(
      (one) =>
        (LIFE.flowerRows as readonly number[]).includes(one.y) &&
        defs
          .tileEntityDef(one.def)
          ?.components.some((c) => c.kind === "growable" && c.species === `species.${kind}`) &&
        (one.state.growable?.stage ?? 0) >= 2,
    );
    if (!flower) throw new Error(`no ${kind} in bloom`);
    me.goNear(flower.x, flower.y);
    me.do({ type: "interact", verb: "harvest", x: flower.x, y: flower.y, z: ON });
    if (!me.world.entity(flower.x, flower.y, ON)) sow(me, seed, flower.x, flower.y);
  }
  if (!me.world.state.villagers["villager.sorrel"]) dawn(me);
  buy(me, "villager.sorrel", "recipe.trade.sorrel.crop_sticks", 2);
  for (const block of LIFE.blocks.slice(0, 4)) {
    for (const [x, y] of blockCells(block).sticks) {
      if (me.count("item.crop_sticks") === 0) break;
      // Bare farmland settles back to dirt: till it again first.
      if (!me.world.block(x, y, GROUND)?.startsWith("block.farmland")) tillAt(me, x, y);
      me.goNear(x, y);
      me.do({ type: "place", slot: me.slotOf("item.crop_sticks"), x, y, z: ON });
    }
  }
  buy(me, "villager.sorrel", "recipe.trade.sorrel.base_seed", 4);
  make(me, "recipe.seed_infuser", 1, SPOT.workbench);
  setDown(me, "item.seed_infuser", ...LIFE.infuser);
  cropRound(me);
}

/**
 * A round of the farm: ripe resource crops harvested (they grow again), and
 * each tier's empty cells planted with seeds infused from the tier below.
 */
function cropRound(me: Hearth): void {
  if (!me.world.entity(...LIFE.infuser, ON)) return;
  // Once skysilver essence is in hand, the line has done what the Almanac asks.
  if (me.total("item.skysilver_essence") > 0) return;
  for (const line of RESOURCE_LINE) {
    for (const index of line.blocks) {
      const block = LIFE.blocks[index];
      if (!block) continue;
      for (const [x, y] of blockFarm(block)) {
        const crop = me.world.entity(x, y, ON);
        if (crop) {
          const species = defs.species(`species.res_${line.name}`);
          if (
            (crop.state.growable?.stage ?? 0) <
            (species && "stages" in species ? species.stages : 4)
          )
            continue;
          if (!me.world.player(ME).inventory.includes(null)) me.tidy();
          me.goNear(x, y);
          me.world.act(ME, { type: "interact", verb: "harvest", x, y, z: ON });
          continue;
        }
        const seed = `item.${line.name}_seeds`;
        if (me.total(seed) === 0) {
          const recipe = defs.recipe(`recipe.infuse_${line.name}`);
          const lower = recipe?.inputs.find((input) => "tag" in input.ref);
          const tier = lower && "tag" in lower.ref ? lower.ref.tag : undefined;
          const below = RESOURCE_LINE[RESOURCE_LINE.indexOf(line) - 1];
          const essence = below ? `item.${below.name}_essence` : undefined;
          // A tier past the first waits for four essences of the one below (keeping one for its quest).
          if (tier && essence && me.total(essence) < 5) break;
          if (me.total("item.base_seed") === 0) {
            // More base seeds from Sorrel, as many as her shelf has today.
            const sorrel = me.world.state.villagers["villager.sorrel"];
            if (sorrel) me.goNear(Math.floor(sorrel.pos.x), Math.floor(sorrel.pos.y));
            me.world.act(ME, {
              type: "craft",
              recipeId: "recipe.trade.sorrel.base_seed",
              count: 1,
              villager: "villager.sorrel",
            });
          }
          if (me.total("item.base_seed") === 0) break;
          // Room in the bag first: a full bag keeps one stack of each item input, not the essence.
          me.tidy();
          for (const input of recipe?.inputs ?? []) {
            if ("item" in input.ref) ensure(me, input.ref.item, input.count);
          }
          if (essence) ensure(me, essence, 4);
          me.craft(`recipe.infuse_${line.name}`, 1, LIFE.infuser);
        }
        sow(me, seed, x, y, true);
      }
    }
  }
}

/**
 * The Overgrown Ark, which Sorrel opens, played by the scripted delver with
 * Assist off: to the Seed Warden, then with the Bellows (pollen at the seed
 * locks, smoke at the comb wards) until Hollis is free and the Hive Mother
 * soothed.
 */
function overgrownArk(me: Hearth): void {
  soups(me, 30);
  const island = content.islands.find((one) => one.id === "island.overgrown_ark");
  const dungeon = content.dungeons.find((one) => one.id === island?.dungeon);
  if (!island || !dungeon) throw new Error("no Overgrown Ark");
  const kit = [
    "item.grappling_hook",
    "item.ember_lantern",
    "item.iron_pickaxe",
    "item.cobblestone",
  ];
  me.tidy(new Set([...kit, "item.turnip_soup"]), false);
  for (const item of kit) ensure(me, item, 1);
  me.pull("item.turnip_soup");
  sailTo(me, island.id);
  expect(me.world.state.assist).toBe(false);
  const soothed = (creature: string) =>
    me.world.state.zones[dungeon.template]?.dungeon?.soothed.includes(creature) ?? false;
  const base = {
    food: ["item.turnip_soup"],
    pickaxe: "item.iron_pickaxe",
    lantern: "item.ember_lantern",
    island,
    hook: "item.grappling_hook",
    // Seeds and odds and ends make room in a full bag for what a room gives.
    spare: (item: string) =>
      defs.item(item)?.tags.includes("seed") === true ||
      ["item.pebble", "item.fiber", "item.paper", "item.wood_bucket"].includes(item),
  };
  const first = new Delver(me.world, ME, dungeon, base);
  first.run(() => soothed(dungeon.miniBoss));
  me.world.tick(5);
  const second = new Delver(me.world, ME, dungeon, { ...base, sling: dungeon.item });
  second.report.rooms.push(...first.report.rooms);
  second.run(
    () => soothed(dungeon.keeper) && me.world.state.flags["freed.villager.hollis"] === true,
    4000,
  );
  EXPLORED.rooms += new Set(second.report.rooms).size;
  EXPLORED.rolls += first.report.rolls + second.report.rolls;
  sailHome(me);
  me.tidy();
  me.claimAll();
  for (const id of [
    "the_overgrown_ark",
    "into_the_vaults",
    "the_seed_warden",
    "hollis_wakes",
    "the_hive_mother",
  ]) {
    me.expectDone(`quest.canopy.${id}`);
  }
}

/**
 * Life (v0.8 spec, acceptance 365), played on from the first bud: wild hives
 * scooped at home and on three islands and bred in bee houses and apiaries,
 * a clucker line bred to every stat at the top and a rare coat, turnips and
 * potatoes crossed on crop sticks, and the resource crops infused up their
 * four tiers to skysilver essence.
 */
/**
 * The Life tab's town (v0.8 spec, 5.7 to 5.10): a shelf north of the Life
 * works with three cottages, the cafe, a cannery workshop, the caravan dock
 * and two compost heaps for villagers' jobs; the museum and its relics wing
 * stand over the sky west of it, as projects do.
 */
const TOWN = {
  shelf: { x0: 9, x1: 48, y0: -42, y1: -27 },
  cottages: [
    [9, -41],
    [16, -41],
    [23, -41],
  ] as readonly Cell2[],
  cafe: [30, -41] as Cell2,
  cannery: [38, -41] as Cell2,
  dock: [22, -31] as Cell2,
  stalls: [
    [25, -31],
    [27, -31],
  ] as readonly Cell2[],
  heaps: [
    [42, -31],
    [45, -31],
  ] as readonly Cell2[],
  heapChests: [
    [42, -29],
    [45, -29],
  ] as readonly Cell2[],
  museum: [-2, -41] as Cell2,
  wing: [-2, -33] as Cell2,
} as const;

/** The cafe's pieces, from the corner of its kit. */
function cafeCells([ox, oy]: Cell2) {
  return {
    fridge: [ox + 1, oy + 1] as Cell2,
    grill: [ox + 2, oy + 1] as Cell2,
    fire: [ox + 3, oy + 1] as Cell2,
    counter: [ox + 5, oy + 1] as Cell2,
    bell: [ox + 5, oy + 3] as Cell2,
    tables: [
      [ox + 1, oy + 4],
      [ox + 5, oy + 4],
    ] as readonly Cell2[],
    chairs: [
      [ox + 1, oy + 5],
      [ox + 5, oy + 5],
    ] as readonly Cell2[],
  };
}

/** The cannery's pieces, from the corner of its kit. */
function canneryCells([ox, oy]: Cell2) {
  return {
    jars: [
      [ox + 1, oy + 1],
      [ox + 2, oy + 1],
    ] as readonly Cell2[],
    board: [ox + 4, oy + 1] as Cell2,
    sign: [ox + 5, oy + 1] as Cell2,
    chest: [ox + 1, oy + 4] as Cell2,
  };
}

/** A kit's room set down on the ground, its corner at a cell. */
function kitRoom(me: Hearth, [ox, oy]: Cell2): void {
  me.tidy();
  given(me, "item.kit_cottage", 1);
  standIn(me, ox + 1, oy + 1);
  me.do({
    type: "kitPlace",
    slot: me.slotOf("item.kit_cottage"),
    rotation: 0,
    x: ox,
    y: oy,
    z: GROUND,
  });
}

/** The nearest free ground to a cell, spiralling out. */
function freeNear(me: Hearth, x: number, y: number): Cell2 {
  for (let r = 0; r <= 8; r++) {
    for (let dy = -r; dy <= r; dy++) {
      for (let dx = -r; dx <= r; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
        if (freeGround(me, x + dx, y + dy)) return [x + dx, y + dy];
      }
    }
  }
  throw new Error(`no free ground near ${x},${y}`);
}

/** A district banner of a kind on free ground near a cell (5.8). */
function banner(me: Hearth, kind: string, x: number, y: number): void {
  const [bx, by] = freeNear(me, x, y);
  make(me, "recipe.district_banner", 1, SPOT.workbench);
  setDown(me, "item.district_banner", bx, by);
  me.do({ type: "banner", x: bx, y: by, z: ON, kind });
}

/** Villagers whose work block covers the cafe's morning, in the rain too when asked. */
function morningWorkers(me: Hearth, rain: boolean): string[] {
  return Object.keys(me.world.state.villagers).filter((id) =>
    defs
      .villager(id)
      ?.schedule.some(
        (block) =>
          block.at === "work" &&
          (!rain || block.rain === "work") &&
          block.from <= 9 &&
          block.to >= 12,
      ),
  );
}

const TOWN_STAFF = { level: ["", ""], server: "", cook: "" };

/** The town laid out, the Life tab's verbs started, and the cask filled. */
function lifeTown(me: Hearth): void {
  dirtShelf(me, TOWN.shelf);
  cottages(me, TOWN.cottages);
  // The cafe: a kit's room with a fridge, a grill by a campfire, a counter, a bell and two tables.
  kitRoom(me, TOWN.cafe);
  const cafe = cafeCells(TOWN.cafe);
  ensure(me, "item.pantry", 1);
  make(me, "recipe.fridge", 1, SPOT.workbench);
  make(me, "recipe.grill", 1, SPOT.workbench);
  make(me, "recipe.campfire", 1, SPOT.workbench);
  make(me, "recipe.cafe_counter", 1, SPOT.workbench);
  make(me, "recipe.cafe_bell", 1, SPOT.workbench);
  make(me, "recipe.cafe_table", 2, SPOT.workbench);
  make(me, "recipe.cafe_chair", 2, SPOT.workbench);
  setDown(me, "item.fridge", ...cafe.fridge);
  setDown(me, "item.grill", ...cafe.grill);
  setDown(me, "item.campfire", ...cafe.fire);
  setDown(me, "item.cafe_counter", ...cafe.counter);
  setDown(me, "item.cafe_bell", ...cafe.bell);
  cafe.tables.forEach((at) => setDown(me, "item.cafe_table", ...at));
  cafe.chairs.forEach((at) => setDown(me, "item.cafe_chair", ...at));
  me.claimAll();
  me.expectDone("quest.canopy.a_new_station");
  // The soup the run has cooked 160 times is mastered: it gets a name.
  const mastered = Object.entries(me.world.player(ME).mastery ?? {}).find(
    ([, cooks]) => cooks >= 60,
  );
  if (!mastered) throw new Error("no recipe mastered");
  me.claimAll();
  me.do({ type: "signature", recipe: mastered[0], name: "Island Soup" });
  me.claimAll();
  me.expectDone("quest.canopy.a_signature_dish");
  // The cafe permit, with the Merit the run has earned.
  me.do({ type: "licenseBuy", license: "license.cafe" });

  // The cannery: two preserves jars, a cutting board and a workshop sign.
  kitRoom(me, TOWN.cannery);
  const cannery = canneryCells(TOWN.cannery);
  make(me, "recipe.preserves_jar", 2, SPOT.workbench);
  make(me, "recipe.cutting_board", 1, SPOT.workbench);
  make(me, "recipe.workshop_sign", 1, SPOT.workbench);
  make(me, "recipe.wood_chest", 1, SPOT.workbench);
  cannery.jars.forEach((at) => setDown(me, "item.preserves_jar", ...at));
  setDown(me, "item.cutting_board", ...cannery.board);
  setDown(me, "item.workshop_sign", ...cannery.sign);
  me.do({ type: "workshopSign", x: cannery.sign[0], y: cannery.sign[1], z: ON, kind: "cannery" });
  setDown(me, "item.wood_chest", ...cannery.chest);
  me.pull("item.snow_pea");
  into(me, cannery.chest, "item.snow_pea", 64, 0);
  // Pickles in every jar, for Brie: she comes once the island has made ten goods.
  for (const at of [...LIFE.jars, ...cannery.jars]) feedMachine(me, at, "item.snow_pea", 1);

  // Market pieces: the caravan dock the Rootcellar gave, and two stalls.
  setDown(me, "item.caravan_dock", ...TOWN.dock);
  make(me, "recipe.market_stall", TOWN.stalls.length, SPOT.workbench);
  TOWN.stalls.forEach((at) => setDown(me, "item.market_stall", ...at));

  // Two compost heaps with a chest each, for villagers' jobs to grow into.
  make(me, "recipe.compost_heap", TOWN.heaps.length, SPOT.workbench);
  TOWN.heaps.forEach((at, i) => {
    setDown(me, "item.compost_heap", ...at);
    make(me, "recipe.wood_chest", 1, SPOT.workbench);
    setDown(me, "item.wood_chest", ...(TOWN.heapChests[i] ?? at));
    ensure(me, "item.snow_pea", 64);
    for (let fed = 0; fed < 64;) {
      const count = Math.min(
        64 - fed,
        me.world.player(ME).inventory[me.slotOf("item.snow_pea")]?.count ?? 0,
      );
      feedMachine(me, at, "item.snow_pea", count);
      fed += count;
    }
  });
  // Staff who work the cafe's morning in the rain too, and two others whose jobs grow.
  const rainy = morningWorkers(me, true);
  TOWN_STAFF.server = rainy[0] ?? "";
  TOWN_STAFF.cook = rainy[1] ?? "";
  TOWN_STAFF.level = morningWorkers(me, false)
    .filter((id) => !rainy.slice(0, 2).includes(id))
    .slice(0, 2);
  TOWN_STAFF.level.forEach((villager, i) => {
    const [x, y] = TOWN.heaps[i] ?? [0, 0];
    const [cx, cy] = TOWN.heapChests[i] ?? [0, 0];
    me.do({
      type: "jobAssign",
      villager,
      kind: "machine",
      site: { x, y, z: ON },
      chest: { x: cx, y: cy, z: ON },
    });
  });
  const bell = { x: cafe.bell[0], y: cafe.bell[1], z: ON };
  const fridge = { x: cafe.fridge[0], y: cafe.fridge[1], z: ON };
  me.do({
    type: "jobAssign",
    villager: TOWN_STAFF.server,
    kind: "cafe",
    role: "server",
    site: bell,
    chest: fridge,
  });
  me.do({
    type: "jobAssign",
    villager: TOWN_STAFF.cook,
    kind: "cafe",
    role: "cook",
    site: bell,
    chest: fridge,
  });

  // The keg's wine goes into the cask to age.
  me.goNear(...LIFE.keg);
  me.do({
    type: "machineMove",
    x: LIFE.keg[0],
    y: LIFE.keg[1],
    z: ON,
    from: { c: "out", slot: 0 },
    to: { c: "inv", slot: -1 },
    count: 1,
  });
  feedMachine(me, LIFE.cask, "item.wine", 1);

  // Two moo-ffins and a truffle snuffler join the second barn (Thatch's baskets, handed over).
  const [bx, by] = LIFE.barns[1] ?? [0, 0];
  for (const basket of [
    "item.moo_ffin_basket",
    "item.moo_ffin_basket",
    "item.truffle_snuffler_basket",
  ]) {
    ensure(me, basket, 1);
    const spots = [0, 1, 2, 3, 4, 5].map(
      (i) => [bx + 2 + (i % 3), by + 3 + Math.floor(i / 3)] as Cell2,
    );
    const placed = spots.some(([x, y]) => {
      me.goNear(x, y);
      return !me.world.act(ME, { type: "place", slot: me.slotOf(basket), x, y, z: ON });
    });
    if (!placed) throw new Error("no room in the barn");
  }

  // Six districts, each with its banner.
  banner(me, "market", 29, -32);
  banner(me, "workshop", 43, -33);
  banner(me, "farm", 39, -18);
  banner(me, "harbor", 12, -7);
  banner(me, "residential", -5, 31);
  banner(me, "arcane", 3, 38);
  me.claimAll();
  me.expectDone("quest.canopy.a_district");
}

/** Where Brie's cheese press stands, by the cannery. */
const PRESS: Cell2 = [39, -29];

/** Plays on to an hour of today. */
function untilHour(me: Hearth, hour: number): void {
  const at = (hour - balance.time.dayStartHour) * HOUR_TICKS;
  me.world.ticksUntil(() => me.world.state.clock.tickOfDay >= at, DAY_TICKS);
}

/** The villagers given a job of a kind. */
const jobbed = (me: Hearth, kind: string): string[] =>
  Object.entries(me.world.state.villagers)
    .filter(([, one]) => one.job?.kind === kind)
    .map(([id]) => id);

/** A morning at the barns with no breeding: troughs and feeders, a pat each, Golden morning. */
function townRanch(me: Hearth): void {
  for (const [ox, oy] of LIFE.barns) {
    fillTrough(me, [ox + 1, oy + 1]);
    const hay = me
      .slots(ox + 5, oy + 1)
      .reduce((sum, stack) => sum + (stack?.item === "item.hay" ? stack.count : 0), 0);
    if (hay < 16) stock(me, [ox + 5, oy + 1], "item.hay", 32 - hay);
  }
  for (const animal of herd(me)) {
    const [x, y] = [Math.floor(animal.pos.x), Math.floor(animal.pos.y)];
    me.hold(null);
    me.goNear(x, y);
    me.world.act(ME, { type: "interact", verb: "pet", x, y, z: ON });
  }
  if (me.world.player(ME).callings?.active === "calling.rancher") {
    me.world.act(ME, { type: "capstone" });
  }
}

/** A talk with Fennick, his story's next step and an old gear he loves, twice a week. */
function befriendFennick(me: Hearth): void {
  const id = "villager.fennick";
  talkTo(me, id);
  me.world.act(ME, { type: "claimChain", villager: id });
  ensure(me, "item.old_gear", 1);
  const villager = me.world.state.villagers[id];
  if (!villager) return;
  const [x, y] = [Math.floor(villager.pos.x), Math.floor(villager.pos.y)];
  me.hold("item.old_gear");
  me.goNear(x, y);
  me.world.act(ME, { type: "interact", verb: "gift", x, y, z: ON });
  me.hold(null);
}

/** Takes what a machine made into the bag. */
function machineOut(me: Hearth, [x, y]: Cell2): void {
  const out = me.world.entity(x, y, ON)?.state.processor?.out ?? [];
  out.forEach((stack, slot) => {
    if (!stack) return;
    me.goNear(x, y);
    me.world.act(ME, {
      type: "machineMove",
      x,
      y,
      z: ON,
      from: { c: "out", slot },
      to: { c: "inv", slot: -1 },
      count: stack.count,
    });
  });
}

/** A day in the town: the barns, Fennick, the goods, the workshop, the museum and the bees. */
function townDay(me: Hearth): void {
  untilHour(me, 7);
  townRanch(me);
  befriendFennick(me);
  me.pull("item.truffle");
  beeKeeping(me, ironLine);
  // With iron princesses in hand, home sails for the Storm Belt and its skysilver bee.
  const sky = me.world.state.sky;
  if (
    !me.world.state.counters["bees_bred:bee.skysilver"] &&
    sky.region !== "region.storm_belt" &&
    !sky.voyage &&
    princesses(me, "bee.iron") >= IRON_PRINCESSES &&
    LIFE.hives.every(([x, y]) => !me.slots(x, y)[0])
  ) {
    me.goNear(...WORKS.helm);
    me.do({
      type: "heading",
      x: WORKS.helm[0],
      y: WORKS.helm[1],
      z: ON,
      region: "region.storm_belt",
    });
  }
  me.claimAll();
  me.tidy();
  // Brie's cheese press, and the three-star milk of Golden morning pressed into cheese.
  const press = me.world.entity(...PRESS, ON);
  if (!press && me.world.state.villagers["villager.brie"]) {
    if (
      me.world.act(ME, {
        type: "craft",
        recipeId: "recipe.trade.brie.cheese_press",
        count: 1,
        villager: "villager.brie",
      })
    ) {
      ensure(me, "item.cheese_press", 1);
    }
    setDown(me, "item.cheese_press", ...PRESS);
  }
  if (me.world.entity(...PRESS, ON)) {
    machineOut(me, PRESS);
    me.pull("item.milk");
    const idle = !me.world.entity(...PRESS, ON)?.state.processor?.recipe;
    if (idle && me.count("item.milk") > 0) feedMachine(me, PRESS, "item.milk", 1);
  }
  // Fennick appraises a relic at three hearts, and the museum is proposed.
  const fennick = me.world.player(ME).friendship["villager.fennick"]?.points ?? 0;
  if (!me.world.state.counters["appraised"] && fennick >= 3 * balance.villagers.pointsPerHeart) {
    me.pull("item.relic_spring_stone");
    const one = me.world.state.villagers["villager.fennick"];
    if (one) me.goNear(Math.floor(one.pos.x), Math.floor(one.pos.y));
    me.do({
      type: "service",
      service: "service.fennick.appraise",
      slot: me.slotOf("item.relic_spring_stone"),
    });
  }
  if (me.world.state.counters["appraised"] && !me.world.state.flags["project.museum"]) {
    project(me, "project.museum", TOWN.museum);
  }
  if (me.world.state.flags["project.museum"] && !me.world.state.flags["project.museum_relics"]) {
    project(me, "project.museum_relics", TOWN.wing);
  }
  if (me.world.state.flags["project.museum_relics"] && !me.world.state.counters["museum_sets"]) {
    museumDisplays(me);
  }
  // The cafe: its fridge stocked the day before a caravan day the run can cook the trend for,
  // and its bell rung on the day, until a critic has come.
  const day = me.world.state.clock.day;
  if (!me.world.state.counters["critics"]) {
    const fridge = me.slots(...cafeCells(TOWN.cafe).fridge);
    const trend = trendOn(defs, day) ?? "";
    if (
      me.world.state.caravan?.day === day &&
      fridge.some((stack) => stack && isTrendDish(stack.item, trend))
    ) {
      ringCafe(me);
    } else if (caravanDay(day + 1) && canCook(me, trendOn(defs, day + 1) ?? "")) {
      stockCafe(me, trendOn(defs, day + 1) ?? "");
    }
  }
  me.tidy();
  // The preserves jars, emptied and filled again with snow peas.
  const cannery = canneryCells(TOWN.cannery);
  for (const at of [...LIFE.jars, ...cannery.jars]) {
    machineOut(me, at);
    const busy = me.world.entity(...at, ON)?.state.processor;
    if (!busy?.recipe && !busy?.in.some((one) => one)) feedMachine(me, at, "item.snow_pea", 1);
  }
  // The cannery's chest kept in snow peas for its pickles.
  const peas = me
    .slots(...cannery.chest)
    .reduce((sum, stack) => sum + (stack?.item === "item.snow_pea" ? stack.count : 0), 0);
  if (peas < 32) stock(me, cannery.chest, "item.snow_pea", 64 - peas);
  // A villager whose job has reached level 3 moves to the cannery, which writes its ledger at 6:00.
  for (const id of jobbed(me, "machine")) {
    if ((me.world.state.villagers[id]?.work?.steps ?? 0) < (balance.jobs.levels[1] ?? 0)) continue;
    if (jobbed(me, "workshop").length > 0) break;
    me.do({
      type: "jobAssign",
      villager: id,
      kind: "workshop",
      site: { x: cannery.sign[0], y: cannery.sign[1], z: ON },
      chest: { x: cannery.chest[0], y: cannery.chest[1], z: ON },
    });
  }
  me.tidy();
  // The hives again in the afternoon and the evening: short-lived queens finish within hours.
  for (const hour of [14, 20]) {
    untilHour(me, hour);
    beeKeeping(me, ironLine);
    me.tidy();
  }
  me.claimAll();
  dawn(me);
}

/** Iron princesses wanted before home sails for the Storm Belt. */
const IRON_PRINCESSES = 2;

/** The princesses of a species the island holds, in the bag and the chests. */
function princesses(me: Hearth, species: string): number {
  const stacks = [
    ...me.world.player(ME).inventory,
    ...me.chests().flatMap(([x, y]) => me.slots(x, y)),
  ];
  return stacks.reduce((sum, stack) => {
    const bee = stack?.inst && "bee" in stack.inst ? stack.inst.bee : undefined;
    return bee?.role === "princess" && activeAllele(bee.genes, "species") === species
      ? sum + (stack?.count ?? 0)
      : sum;
  }, 0);
}

/** What the island makes for the cafe: three-star eggs, milk and cheese (Golden morning), and honey. */
const ISLAND_GOODS: readonly string[] = ["item.egg", "item.milk", "item.cheese", "item.honey"];

/** The drink bar and the dessert bench, set down beside the cafe when a trend first asks for them. */
const SWEETS = { bar: [33, -33] as Cell2, bench: [35, -33] as Cell2 };

/**
 * The trend dishes the run can cook at two stars or more: the island's goods
 * with a plain ingredient at most for each.
 */
const TREND_DISHES: Readonly<
  Record<string, { at: Cell2; station?: string; items: readonly string[] }>
> = {
  "station.grill": { at: cafeCells(TOWN.cafe).grill, items: ["item.cheese", "item.flour"] },
  "station.drink_bar": { at: SWEETS.bar, station: "drink_bar", items: ["item.milk", "item.honey"] },
  "station.dessert_bench": {
    at: SWEETS.bench,
    station: "dessert_bench",
    items: ["item.cheese", "item.sugar", "item.egg"],
  },
  "station.skillet": { at: AT.skillet, items: ["item.egg", "item.egg", "item.onion"] },
  "station.mixing_bowl": { at: AT.bowl, items: ["item.egg", "item.potato"] },
  "group.veg": { at: AT.bowl, items: ["item.egg", "item.potato"] },
  "station.oven": { at: AT.oven, items: ["item.egg", "item.milk", "item.sugar"] },
};

/** Every dish in the bag goes into a container. */
function dishesInto(me: Hearth, [x, y]: Cell2): void {
  me.use("open", x, y, ON);
  me.world.player(ME).inventory.forEach((stack, slot) => {
    if (!stack?.inst || !("dish" in stack.inst)) return;
    me.do({
      type: "moveItem",
      from: { c: "inv", slot },
      to: { c: "container", slot: -1 },
      count: stack.count,
    });
  });
  me.do({ type: "containerClose" });
}

/** True on a day of the season the sky caravan comes. */
const caravanDay = (day: number): boolean =>
  (balance.caravan.days as readonly number[]).includes(
    ((day - 1) % balance.time.daysPerSeason) + 1,
  );

/** True for a dish of a named recipe in a week's trend: made at its station, or of its food group. */
const isTrendDish = (dish: string, trend: string): boolean =>
  defs.cookRecipes.some(
    (recipe) =>
      recipe.dish === dish &&
      (recipe.station === trend ||
        recipe.needs.some((need) => "group" in need && `group.${need.group}` === trend)),
  );

/** True when the island holds the three-star things for three of a trend's dishes. */
function canCook(me: Hearth, trend: string): boolean {
  const dish = TREND_DISHES[trend];
  return (
    dish !== undefined &&
    dish.items.every(
      (item) =>
        !ISLAND_GOODS.includes(item) ||
        me.total(item) >= 3 * dish.items.filter((one) => one === item).length,
    )
  );
}

/**
 * The cafe's fridge stocked the day before a caravan day: three of the
 * week's trend dish and plain three-star egg dishes from four stations.
 */
function stockCafe(me: Hearth, trend: string): void {
  const dish = TREND_DISHES[trend];
  if (!dish) throw new Error(`no dish for ${trend}`);
  for (const item of dish.items) {
    // Plain stocks (flour, sugar, onions) are Hazel's and Fern's; the rest is the island's.
    if (!ISLAND_GOODS.includes(item)) ensure(me, item, 3);
    else me.pull(item);
  }
  if (dish.station && !me.world.entity(...dish.at, ON)) {
    make(me, `recipe.${dish.station}`, 1, SPOT.workbench);
    setDown(me, `item.${dish.station}`, ...dish.at);
  }
  // Each dish into the fridge as it is made, before the next cook tidies the bag.
  const fridge = cafeCells(TOWN.cafe).fridge;
  for (let i = 0; i < 3; i++) {
    me.cook(dish.at, dish.items);
    dishesInto(me, fridge);
  }
  for (const at of [AT.pot, AT.oven, AT.bowl, AT.skillet]) {
    for (let i = 0; i < 2; i++) {
      me.cook(at, ["item.egg"]);
      dishesInto(me, fridge);
    }
  }
}

/**
 * A caravan day at the cafe: the bell rung through the staff's morning. The
 * server serves from the fridge; a critic comes for the trend dish once the
 * rating is 4.
 */
function ringCafe(me: Hearth): void {
  untilHour(me, 8.5);
  const [bx, by] = cafeCells(TOWN.cafe).bell;
  const bell = () => me.world.entity(bx, by, ON)?.state.cafe;
  while (me.world.state.clock.tickOfDay < (11.5 - balance.time.dayStartHour) * HOUR_TICKS) {
    me.goNear(bx, by);
    me.do({ type: "interact", verb: "ring", x: bx, y: by, z: ON });
    const until = bell()?.openUntil ?? me.world.state.tick;
    me.world.ticksUntil(() => me.world.state.tick > until + 20, DAY_TICKS);
  }
}

/**
 * The museum's displays: the smallest set of the open wings whose things the
 * island holds, each on a display made at the workbench and set down in a row
 * south of the museum, then garden things until ten are shown.
 */
function museumDisplays(me: Hearth): void {
  const open = (wing: string) =>
    me.world.state.flags[DISPLAYS[wing as keyof typeof DISPLAYS].flag] === true;
  const set = museum.sets
    .filter((one) => open(one.wing) && one.items.every((item) => me.total(item) > 0))
    .sort((a, b) => a.items.length - b.items.length)[0];
  if (!set) throw new Error("no museum set the island can show");
  const garden = [...museum.wingOf.entries()]
    .filter(([item, wing]) => wing === "garden" && !set.items.includes(item) && me.total(item) > 0)
    .map(([item]) => item);
  const shown = [...set.items, ...garden].slice(0, Math.max(set.items.length, 10));
  shown.forEach((item, i) => {
    const wing = museum.wingOf.get(item) as keyof typeof DISPLAYS;
    const piece = DISPLAYS[wing].piece;
    const [x, y] = freeNear(me, 10 + (i % 10), -28);
    make(me, `recipe.${piece}`, 1, SPOT.workbench);
    setDown(me, `item.${piece}`, x, y);
    me.pull(item);
    me.hold(item);
    me.goNear(x, y);
    me.do({ type: "interact", verb: "donate", x, y, z: ON });
  });
  me.hold(null);
}

/** The mutation pairs on the way to the iron bee, the nearest to it first (5.3). */
const IRON_PAIRS: readonly (readonly [string, string])[] = [
  ["bee.copper", "bee.diligent"],
  ["bee.cultivated", "bee.common"],
  ["bee.rocky", "bee.cultivated"],
  ["bee.common", "bee.meadow"],
];

/**
 * The hives' pairs on the way to the skysilver bee: a mutation pair in either
 * order, else a princess with a drone of her own line. Iron and frost
 * princesses wait for the Storm Belt, where only an iron queen with a frost
 * drone is given.
 */
function ironLine(me: Hearth, bees: BagBee[]): [string, string] | undefined {
  const has = (role: string, species: string) =>
    bees.some((one) => one.role === role && one.species === species);
  if (me.world.state.sky.region === "region.storm_belt") {
    return has("princess", "bee.iron") && has("drone", "bee.frost")
      ? ["bee.iron", "bee.frost"]
      : undefined;
  }
  // With the iron princesses in hand the hives rest, so every queen has finished before home sails:
  // a queen of a temperate kind would only wait in the Storm Belt.
  if (
    !me.world.state.counters["bees_bred:bee.skysilver"] &&
    princesses(me, "bee.iron") >= IRON_PRINCESSES
  ) {
    return undefined;
  }
  for (const [a, b] of IRON_PAIRS) {
    if (has("princess", a) && has("drone", b)) return [a, b];
    if (has("princess", b) && has("drone", a)) return [b, a];
  }
  const spare = bees.find(
    (one) =>
      one.role === "princess" &&
      !["bee.iron", "bee.frost", "bee.copper", "bee.diligent", "bee.rocky"].includes(one.species) &&
      has("drone", one.species),
  );
  return spare ? [spare.species, spare.species] : undefined;
}

/** The most days the town and the skysilver bee may take after the Ark: three seasons. */
const TOWN_DAYS = 3 * balance.time.daysPerSeason;

/** The capstones and the set the town days play toward. */
const TOWN_GOALS = ["a_five_star_town", "a_museum_set", "the_perfect_herd"];

/**
 * The town after the Ark: the shelf, the cafe, the cannery and the banners, then
 * days in the town until the Culinary and Husbandry capstones and a museum set
 * are done, and the royal comb from the Hive Mother held up for the Almanac.
 */
function v08Town(me: Hearth): void {
  lifeTown(me);
  for (
    let day = 0;
    day < TOWN_DAYS && !TOWN_GOALS.every((id) => me.done(`quest.canopy.${id}`));
    day++
  ) {
    townDay(me);
  }
  me.pull("item.royal_comb");
  for (let i = 0; i < 3; i++) {
    me.world.tick(1);
    me.claimAll();
  }
}

function v08(me: Hearth): void {
  lifeArrivals(me);
  lifeWorks(me);
  lifeFarm(me);
  for (let day = 0; day < 20; day++) lifeDay(me);
  lifeApiaries(me);
  lifeCrops(me);
  for (let day = 0; day < 8; day++) lifeDay(me);
  overgrownArk(me);
  // The Almanac asks to hold each tier's essence: from the chests into the bag.
  for (const name of RESOURCE_LINE.map((line) => line.name)) me.pull(`item.${name}_essence`);
  for (let i = 0; i < 6; i++) {
    me.world.tick(1);
    me.claimAll();
  }
}

/** What a snapshot of the run keeps: the world, its dice, and what the run has noted so far. */
interface Saved {
  readonly state: World["state"];
  readonly rng: number;
  readonly granted: readonly string[];
  readonly actions: Record<string, number>;
  readonly handed: Record<string, number>;
  readonly earned: Record<string, { rank: number; xp: number }>;
  readonly delved: typeof DELVED;
  readonly explored: typeof EXPLORED;
  readonly farm: typeof FARM_RUN;
}

interface SnapshotIo {
  readonly path: string;
  load(): Saved | undefined;
  save(saved: Saved): void;
}

/**
 * A shortcut for working on the run's latest part on a slow machine: with
 * AZALEA_SOLO_SNAPSHOT naming a file, the run keeps itself there at the end of
 * the Life part and starts from it next time. CI never sets it, so CI plays
 * the whole run. Node is reached by a dynamic import, since sim has no Node types.
 */
async function snapshotIo(): Promise<SnapshotIo | undefined> {
  const env = (globalThis as { process?: { env: Record<string, string | undefined> } }).process
    ?.env;
  const path = env?.["AZALEA_SOLO_SNAPSHOT"];
  if (!path) return undefined;
  const v8 = (await import(/* @vite-ignore */ `node:${"v8"}`)) as {
    serialize(value: unknown): Uint8Array;
    deserialize(bytes: Uint8Array): unknown;
  };
  const fs = (await import(/* @vite-ignore */ `node:${"fs"}`)) as {
    existsSync(path: string): boolean;
    readFileSync(path: string): Uint8Array;
    writeFileSync(path: string, bytes: Uint8Array): void;
  };
  return {
    path,
    load: () =>
      fs.existsSync(path) ? (v8.deserialize(fs.readFileSync(path)) as Saved) : undefined,
    save: (saved) => fs.writeFileSync(path, v8.serialize(saved)),
  };
}

function keep(me: Hearth): Saved {
  return {
    state: me.world.state,
    rng: me.world.ctx.rng.state,
    granted: [...me.granted],
    actions: { ...me.actions },
    handed: { ...HANDED },
    earned: { ...EARNED },
    delved: { ...DELVED },
    explored: { ...EXPLORED },
    farm: { ...FARM_RUN },
  };
}

function restore(saved: Saved): Hearth {
  const me = new Hearth(new World(saved.state, { rng: createRng(saved.rng) }));
  for (const id of saved.granted) me.granted.add(id);
  Object.assign(me.actions, saved.actions);
  Object.assign(HANDED, saved.handed);
  Object.assign(EARNED, saved.earned);
  Object.assign(DELVED, saved.delved);
  Object.assign(EXPLORED, saved.explored);
  Object.assign(FARM_RUN, saved.farm);
  return me;
}

/** The run from the first tree to the end of the Life part (v0.3 to v0.8), with its checks. */
function throughLife(): Hearth {
  {
    const world = World.starter({ seed: 5 });
    rootsAndStone(world);
    const me = new Hearth(world);

    water(me);
    for (const id of ["quest.sprout.rain_barrel", "quest.sprout.kiln", "quest.sprout.stone_spring"])
      expect(me.done(id), id).toBe(true);
    bloom(me);
    forge(me);
    expect(me.count("item.iron_pickaxe")).toBe(1);
    expect(me.done("quest.hearth.iron_tool")).toBe(true);
    kitchen(me);
    expect(me.world.player(ME).cookbook.length).toBeGreaterThanOrEqual(15);
    expect(me.done("quest.hearth.fifteen_dishes")).toBe(true);
    // Roots, Stone and Water were played, not handed over, and no reward of what was handed
    // over was claimed: everything else came from the island.
    const played = questDefs
      .filter((quest) => ["roots", "stone", "water"].includes(quest.chapter))
      .map((quest) => quest.id);
    expect(played.filter((id) => me.granted.has(id))).toEqual([]);
    expect(world.player(ME).claimed.filter((id) => me.granted.has(id))).toEqual([]);
    // All of it before the first winter: about 21 days of play on this seed, some 7 hours of
    // game time with no walking and no wrong turns, then a wait for the turnips, which rest in
    // summer, to grow in autumn (day 29 on this seed). A player who walks and learns as they go
    // takes longer, which is the 8 to 12 hours alone that the v0.3 spec aims for (the balance
    // pass).
    expect(world.state.clock.day).toBeLessThanOrEqual(3 * balance.time.daysPerSeason);

    // The Hearth capstone (v0.4 spec, section 14): the town, the kitchen's next ten dishes
    // and a feast, then the Rootcellar with combat played by a scripted dodge rule, to the
    // second petal. What was handed over is listed in HANDED; nothing of it is a quest reward.
    const day = world.state.clock.day;
    hearthCapstone(me);
    expect(world.state.flags["bloom.2"]).toBe(true);
    expect(world.state.blooms).toBe(2);
    expect(DELVED.rolls).toBeGreaterThan(0);
    expect(DELVED.rooms).toBeGreaterThanOrEqual(36);
    expect(world.state.clock.day - day).toBeLessThanOrEqual(balance.time.daysPerSeason);

    // Gale (v0.5 spec, acceptance 254): the works, three islands by sky-boat (the Ruins
    // explored whole, both trapped villagers freed), home sailed through three skies, and
    // the Roost to the Squall Matron with Assist off, then the third petal. What was handed
    // over is in HANDED again, stocks only.
    const galeDay = world.state.clock.day;
    gale(me);
    expect(world.state.flags["bloom.3"]).toBe(true);
    expect(world.state.blooms).toBe(3);
    expect(world.state.flags["freed.villager.fennick"]).toBe(true);
    expect(world.state.flags["freed.villager.tansy"]).toBe(true);
    const ruins = completionOf(world.state, defs, "island.ancient_ruins");
    expect(ruins && Object.values(ruins).every((part) => part.done === part.of)).toBe(true);
    expect(world.state.counters["unattended_sieved:te.auto_sieve"]).toBeGreaterThanOrEqual(200);
    expect(EXPLORED.rolls).toBeGreaterThan(0);
    expect(world.state.clock.day - galeDay).toBeLessThanOrEqual(balance.time.daysPerSeason);

    // Canopy (v0.6 spec, acceptance 297): a Spark base from a dynamo, the ladder to 4x,
    // the Silent Foundry with Nell freed and the Overseer soothed with Assist off, the
    // Storm Engine, the capstone ore line run by logic with nobody near, and a train on a
    // schedule. What was handed over is in HANDED again, stocks only.
    const canopyDay = world.state.clock.day;
    canopy(me);
    expect(world.state.flags["freed.villager.nell"]).toBe(true);
    expect(world.state.counters["formed:pattern.storm_engine"]).toBe(1);
    expect(world.state.counters["laddered"]).toBeGreaterThanOrEqual(100);
    expect(world.state.counters["train_stops"]).toBeGreaterThanOrEqual(3);
    // Each claim opens the next quests of a chain, whose counts are already met.
    for (let i = 0; i < 6; i++) me.claimAll();
    for (const id of ["heart_of_the_storm", "the_ore_line", "the_overseer"]) {
      expect(me.done(`quest.canopy.${id}`), id).toBe(true);
    }
    expect(world.state.clock.day - canopyDay).toBeLessThanOrEqual(balance.time.daysPerSeason);

    // First Magic (v0.7 spec, acceptance 333): the flower farm, a brew from a hint, the
    // Verdant Conclave, thaumium, an enchant, three callings and Steady hands, Wisteria
    // Reach with Wick freed and the Unraveled soothed with Assist off, the Thaum Core and
    // the first bud. Stocks are handed over as before, and the Arcanist's rank 8 (D-272).
    const magicDay = world.state.clock.day;
    v07(me);
    expect(FARM_RUN.sec).toBeGreaterThan(0);
    expect(world.state.counters["daisy_harvests"]).toBeGreaterThanOrEqual(50);
    expect(world.state.counters["hint_brewed"]).toBeGreaterThanOrEqual(1);
    expect(world.state.counters["rituals:recipe.ritual_verdant_conclave"]).toBe(1);
    expect(world.state.counters["infusions:recipe.ritual_thaumium"]).toBe(2);
    expect(world.state.counters["enchants"]).toBeGreaterThanOrEqual(1);
    expect(world.state.counters["callings_tried:3"]).toBe(1);
    expect(world.state.counters["capstones"]).toBeGreaterThanOrEqual(1);
    expect(world.state.flags["freed.villager.wick"]).toBe(true);
    expect(world.state.assist).toBe(false);
    // The callings were earned by their own work until the hand-over: the Arcanist to rank 3
    // by its scans, entries, infusions and enchant, the Florist to rank 2 (D-272).
    expect(EARNED["calling.arcanist"]?.rank).toBeGreaterThanOrEqual(3);
    expect(EARNED["calling.florist"]?.rank).toBeGreaterThanOrEqual(2);
    expect(world.state.counters["buds"]).toBe(1);
    expect(me.done("quest.canopy.the_first_bud")).toBe(true);
    expect(world.state.clock.day - magicDay).toBeLessThanOrEqual(balance.time.daysPerSeason);

    // Life (v0.8 spec, acceptance 365): bees, a perfect clucker and a rare coat, a cross
    // on crop sticks and the resource crops to skysilver essence. Stocks are handed over
    // as before, and the Rancher's rank 8 for Golden morning (D-313).
    const lifeDay0 = world.state.clock.day;
    v08(me);
    expect(world.state.counters["hives_scooped"]).toBeGreaterThanOrEqual(4);
    expect(world.state.counters["bee_mutations"]).toBeGreaterThanOrEqual(1);
    expect(world.state.counters["perfect_animals"]).toBeGreaterThanOrEqual(1);
    expect(world.state.counters["rare_coats"]).toBeGreaterThanOrEqual(1);
    expect(world.state.counters["crossed"]).toBeGreaterThanOrEqual(1);
    for (const id of [
      "a_wild_hive",
      "a_queen",
      "a_new_species",
      "a_baby_animal",
      "a_rare_coat",
      "a_cross",
      "a_skysilver_harvest",
    ]) {
      expect(me.done(`quest.canopy.${id}`), id).toBe(true);
    }
    // The Overgrown Ark with Assist off: Hollis freed and the Hive Mother soothed.
    expect(world.state.flags["freed.villager.hollis"]).toBe(true);
    expect(world.state.counters["soothed:creature.hive_mother"]).toBe(1);
    expect(world.state.assist).toBe(false);
    expect(world.state.clock.day - lifeDay0).toBeLessThanOrEqual(3 * balance.time.daysPerSeason);

    // The town (acceptance 365): an aged good, a signature dish, a workshop's ledger, six
    // districts, the cafe staffed to five stars with a critic, the museum with a set shown
    // whole, then the skysilver bee in the Storm Belt and the royal comb (D-313).
    const townDay0 = world.state.clock.day;
    v08Town(me);
    expect(world.state.counters["cafe_rating"]).toBe(5);
    expect(world.state.counters["critics"]).toBeGreaterThanOrEqual(1);
    for (const kind of ["farm", "workshop", "arcane", "market", "harbor", "residential"]) {
      expect(world.state.counters[`district:${kind}`], kind).toBeGreaterThanOrEqual(1);
    }
    expect(world.state.counters["ledgers"]).toBeGreaterThanOrEqual(1);
    expect(world.state.counters["museum_sets"]).toBeGreaterThanOrEqual(1);
    expect(world.state.counters["bees_bred:bee.skysilver"]).toBeGreaterThanOrEqual(1);
    for (const id of [
      "an_aged_good",
      "a_mastery_star",
      "a_signature_dish",
      "a_job_level",
      "a_workshop",
      "the_cafe_staffed",
      "a_critic",
      "a_district",
      "a_five_star_town",
      "the_museum",
      "ten_donations",
      "a_wing",
      "a_museum_set",
      "a_truffle",
      "an_iron_bee",
      "the_perfect_herd",
      "the_royal_comb",
    ]) {
      expect(me.done(`quest.canopy.${id}`), id).toBe(true);
    }
    expect(world.state.clock.day - townDay0).toBeLessThanOrEqual(TOWN_DAYS);
    return me;
  }
}

describe("a scripted solo run to iron and 15 dishes (v0.3 spec, build order 17)", () => {
  test("one player goes from the first tree to an iron tool and 15 dishes, then the third petal", async () => {
    const io = await snapshotIo();
    const saved = io?.load();
    const me = saved ? restore(saved) : throughLife();
    if (io && !saved) io.save(keep(me));
    deepMagic(me);
  }, 2_400_000);
});

// v0.9, Deep Magic (docs/30-milestone-v0.9-spec.md, acceptance 403)

/** Cells v0.9's pieces have claimed, a margin round each, so no two overlap. */
const CLAIMED = new Set<string>();

/**
 * The free square of ground of a size nearest a point (its middle), claimed
 * with a margin of one: by now the island is built over, so v0.9 finds room.
 */
function claimSquare(me: Hearth, w: number, h: number, near: Cell2): Cell2 {
  const { minX, minY, maxX, maxY } = me.world.zone.bounds;
  const open = (x: number, y: number) => !CLAIMED.has(`${x},${y}`) && freeGround(me, x, y);
  let best: { x: number; y: number; far: number } | undefined;
  for (let y = minY + 1; y + h <= maxY; y++) {
    for (let x = minX + 1; x + w <= maxX; x++) {
      const far = Math.abs(x + w / 2 - near[0]) + Math.abs(y + h / 2 - near[1]);
      if (best && far >= best.far) continue;
      let fits = true;
      for (let dy = 0; dy < h && fits; dy++) {
        for (let dx = 0; dx < w && fits; dx++) fits = open(x + dx, y + dy);
      }
      if (fits) best = { x, y, far };
    }
  }
  if (!best) throw new Error(`no free ${w} by ${h} square left`);
  for (let dy = -1; dy <= h; dy++) {
    for (let dx = -1; dx <= w; dx++) CLAIMED.add(`${best.x + dx},${best.y + dy}`);
  }
  return [best.x, best.y];
}

/** The middle of a claimed square of an odd size. */
function claimMiddle(me: Hearth, size: number, near: Cell2): Cell2 {
  const [x, y] = claimSquare(me, size, size, near);
  const half = Math.floor(size / 2);
  return [x + half, y + half];
}

/** Where v0.9's pieces stand at home, claimed as the run comes to them. */
const DEEP = {
  /** The Vitality Font, its rings 9 by 9. */
  font: [0, 0] as Cell2,
  /** A heartwood log set on the ground with a sap tap on each side. */
  log: [0, 0] as Cell2,
  /** Rowan's home. */
  cottage: [0, 0] as Cell2,
  /** A Master Stone with a ring of water stones round it: the Deep Well. */
  master: [0, 0] as Cell2,
};

const RING_3: readonly Cell2[] = [-1, 0, 1].flatMap((dy) =>
  [-1, 0, 1].filter((dx) => dx !== 0 || dy !== 0).map((dx) => [dx, dy] as const),
);
const RING_5: readonly Cell2[] = [
  [-2, -1],
  [-2, 1],
  [2, -1],
  [2, 1],
  [-1, -2],
  [1, -2],
  [-1, 2],
  [1, 2],
];
const RING_7: readonly Cell2[] = [
  [-3, -1],
  [-3, 1],
  [3, -1],
  [3, 1],
  [-1, -3],
  [1, -3],
  [-1, 3],
  [1, 3],
];
const CORNERS_9: readonly Cell2[] = [
  [-4, -4],
  [4, -4],
  [-4, 4],
  [4, 4],
];
const PILLARS: readonly Cell2[] = [
  [-2, -2],
  [2, -2],
  [-2, 2],
  [2, 2],
];

/** What the Font makes that other Font recipes take, by item. */
const FONT_MADE: Record<string, string> = {
  "item.tablet_blank": "recipe.tablet_blank",
  "item.tablet_reinforced": "recipe.tablet_reinforced",
  "item.tablet_imbued": "recipe.tablet_imbued",
  "item.tablet_enchanted": "recipe.tablet_enchanted",
  "item.heartglass": "recipe.heartglass",
};

/** How the Vitality was come by, for the balance pass. */
const VITALITY = { hearts: 0, sap: 0, sec: 0 };

const fontCell = () => cellAt(DEEP.font);
const fontState = (me: Hearth) => me.world.entity(DEEP.font[0], DEEP.font[1], ON)?.state.font;

/**
 * A minute of tending the Font: every heart the player can give, the sap of
 * a full tap poured in, then a minute of play while the hearts grow back.
 */
function tendFont(me: Hearth): void {
  const [fx, fy] = DEEP.font;
  // Food heals (D-087), so the player eats up before giving.
  const full = () => me.world.player(ME).maxHearts * balance.character.hpPerHeart;
  while (me.world.player(ME).health <= full() - 20) {
    ensure(me, "item.smoked_fish", 1);
    if (me.world.act(ME, { type: "useItem", slot: me.slotOf("item.smoked_fish") })) break;
  }
  me.goNear(fx, fy);
  while (!me.world.act(ME, { type: "thorn", ...fontCell() })) VITALITY.hearts += 1;
  const [lx, ly] = DEEP.log;
  for (const [dx, dy] of SIDES2) {
    const tap = me.world.entity(lx + dx, ly + dy, ON);
    if ((tap?.state.tank?.mb ?? 0) < 1000) continue;
    ensure(me, "item.wood_bucket", 1);
    me.hold("item.wood_bucket");
    me.use("fill", lx + dx, ly + dy, ON);
    me.hold("item.wood_bucket_sap");
    me.goNear(fx, fy);
    if (!me.world.act(ME, { type: "interact", verb: "pour", ...fontCell() })) VITALITY.sap += 1000;
  }
  me.world.tick(20 * 60);
  VITALITY.sec += 60;
}

const SIDES2: readonly Cell2[] = [
  [0, -1],
  [1, 0],
  [0, 1],
  [-1, 0],
];

/**
 * Makes a recipe at the Font, making first the tablets it takes, and tending
 * the Font a minute at a time while it is short of Vitality.
 */
function fontMake(me: Hearth, recipeId: string, count = 1): void {
  for (const input of defs.recipe(recipeId)?.inputs ?? []) {
    if (!("item" in input.ref)) continue;
    const need = input.count * count;
    const sub = FONT_MADE[input.ref.item];
    while (sub && me.total(input.ref.item) < need) fontMake(me, sub, 1);
    if (input.ref.item === "item.heart_rune_blank" && me.total(input.ref.item) < need) {
      make(
        me,
        "recipe.heart_rune_blank",
        Math.ceil((need - me.total(input.ref.item)) / 2),
        SPOT.workbench,
      );
    }
    got(me, input.ref.item, need);
  }
  if (!me.world.player(ME).inventory.includes(null)) me.tidy();
  const [fx, fy] = DEEP.font;
  for (let minute = 0; ; minute++) {
    me.goNear(fx, fy);
    const refused = me.world.act(ME, { type: "craft", recipeId, count, station: fontCell() });
    if (!refused) break;
    if (refused !== "no_vitality" || minute > 40 * 24 * 60) {
      throw new Error(`${recipeId} at the Font: ${refused}`);
    }
    tendFont(me);
  }
  if (me.world.player(ME).activity) me.world.ticksUntil(() => !me.world.player(ME).activity);
}

/** A ring of runes in the ground round the Font, one layer under it. */
function runeRing(me: Hearth, cells: readonly Cell2[], rune = "item.heart_rune_blank"): void {
  const [fx, fy] = DEEP.font;
  for (const [dx, dy] of cells) {
    const [x, y] = [fx + dx, fy + dy];
    if (me.world.block(x, y, GROUND) === rune.replace("item.", "block.")) continue;
    if (me.total(rune) === 0) {
      if (rune === "item.heart_rune_blank") make(me, "recipe.heart_rune_blank", 4, SPOT.workbench);
      else fontMake(me, rune.replace("item.", "recipe."), 1);
    }
    // The totem stands on the first ring: it is lifted while its rune goes in.
    const totem = me.world.entity(x, y, ON)?.def === "te.hearth_totem";
    if (totem) me.breakAt(x, y, ON);
    if (me.world.block(x, y, GROUND)) me.breakAt(x, y, GROUND);
    me.place(rune, x, y, GROUND);
    if (totem) setDown(me, "item.hearth_totem", x, y);
  }
}

/** A column of blocks on each pillar of the Font, from the ground up to a layer. */
function pillars(me: Hearth, item: string, z: number): void {
  const [fx, fy] = DEEP.font;
  for (const [dx, dy] of PILLARS) {
    ensure(me, item, 1);
    me.place(item, fx + dx, fy + dy, z);
  }
}

/** Sap for the pillars: a bucket from each tap as it fills. */
function sapBuckets(me: Hearth, count: number): void {
  const [lx, ly] = DEEP.log;
  while (me.total("item.wood_bucket_sap") < count) {
    let filled = false;
    for (const [dx, dy] of SIDES2) {
      const tap = me.world.entity(lx + dx, ly + dy, ON);
      if ((tap?.state.tank?.mb ?? 0) < 1000 || me.total("item.wood_bucket_sap") >= count) continue;
      ensure(me, "item.wood_bucket", 1);
      me.hold("item.wood_bucket");
      me.use("fill", lx + dx, ly + dy, ON);
      filled = true;
    }
    if (!filled) tendFont(me);
  }
}

/**
 * Heartcraft to the Font at tier 5 (acceptance 403): the Thorn Charm and the
 * Font by the barns, hearts given each minute, four taps on a heartwood log,
 * Rowan, the totem, an orb, the rings of runes with charging runes in them,
 * sapwood pillars, heartglass and star lanterns, the Deep Well rite and a
 * sapsteel cap that learns from the harvest.
 */
function heartcraft(me: Hearth): void {
  DEEP.font = claimMiddle(me, 9, [-23, -5]);
  DEEP.log = claimMiddle(me, 3, DEEP.font);
  DEEP.cottage = claimSquare(me, 7, 7, DEEP.font);
  DEEP.master = claimMiddle(me, 5, DEEP.font);
  given(me, "item.heartwood_planks", 64);
  make(me, "recipe.thorn_charm", 1, SPOT.workbench);
  make(me, "recipe.vitality_font", 1, SPOT.workbench);
  setDown(me, "item.vitality_font", ...DEEP.font);
  expect(fontState(me)?.tier).toBe(1);
  tendFont(me);
  me.world.tick(40);
  me.claimAll();
  me.expectDone("quest.canopy.a_heart_given");
  me.expectDone("quest.canopy.the_font");
  // The taps on a heartwood log of their own.
  ensure(me, "item.heartwood_log", 1);
  me.place("item.heartwood_log", DEEP.log[0], DEEP.log[1], ON);
  for (const [dx, dy] of SIDES2) {
    make(me, "recipe.sap_tap", 1, SPOT.workbench);
    setDown(me, "item.sap_tap", DEEP.log[0] + dx, DEEP.log[1] + dy);
  }
  me.claimAll();
  me.expectDone("quest.canopy.a_sap_tap");
  cottages(me, [DEEP.cottage]);
  // The totem beside the Font, which the barns' animals reach.
  fontMake(me, "recipe.tablet_blank");
  make(me, "recipe.hearth_totem", 1, SPOT.workbench);
  setDown(me, "item.hearth_totem", DEEP.font[0] + 1, DEEP.font[1]);
  me.claimAll();
  me.expectDone("quest.canopy.a_hearth_totem");
  // An orb bound in the Font: it pours into the Wellspring.
  fontMake(me, "recipe.orb_weak");
  into(me, DEEP.font, "item.orb_weak", 1, 0);
  me.claimAll();
  me.expectDone("quest.canopy.an_orb_bound");
  me.expectDone("quest.canopy.a_charm");
  // Tier 2: the first ring of runes.
  runeRing(me, RING_3);
  expect(fontState(me)?.tier).toBe(2);
  me.claimAll();
  me.expectDone("quest.canopy.font_tier_two");
  // Charging runes in the first ring: each banks Vitality while the Font rests.
  for (const cell of RING_3) runeRing(me, [cell], "item.heart_rune_charging");
  // Tier 3: the second ring and sapwood pillars two high.
  runeRing(me, RING_5, "item.heart_rune_charging");
  sapBuckets(me, 4);
  make(me, "recipe.sapwood_pillar", 4, SPOT.workbench);
  pillars(me, "item.sapwood_pillar", ON);
  pillars(me, "item.sapwood_pillar", ON + 1);
  expect(fontState(me)?.tier).toBe(3);
  me.claimAll();
  me.expectDone("quest.canopy.font_tier_three");
  // Rowan has come by now (1,000 given): met, and the Deep Well begun.
  talkTo(me, "villager.rowan");
  deepWell(me);
  me.claimAll();
  me.expectDone("quest.canopy.rowan_met");
  me.expectDone("quest.canopy.a_lasting_rite");
  livingCap(me);
  me.claimAll();
  me.expectDone("quest.canopy.a_living_trait");
  // Tier 4: the third ring and heartglass on the pillars.
  runeRing(me, RING_7, "item.heart_rune_charging");
  fontMake(me, "recipe.heartglass");
  pillars(me, "item.heartglass", ON + 2);
  expect(fontState(me)?.tier).toBe(4);
  me.claimAll();
  me.expectDone("quest.canopy.font_tier_four");
  // Tier 5: the corners and star lanterns on top.
  runeRing(me, CORNERS_9, "item.heart_rune_charging");
  for (let i = 0; i < 4; i++) fontMake(me, "recipe.star_lantern");
  pillars(me, "item.star_lantern", ON + 3);
  expect(fontState(me)?.tier).toBe(5);
  me.claimAll();
  me.expectDone("quest.canopy.the_radiant_font");
}

/**
 * A ritual at the circle of the magic shelf whose Vitality comes from the
 * Wellspring: its first input on the altar, the rest a stack a pedestal.
 */
function atCircle(
  me: Hearth,
  ritual: string,
  onPedestals: readonly (readonly [string, number])[],
): string | undefined {
  const first = defs.recipe(ritual)?.inputs[0]?.ref;
  if (!first || !("item" in first)) throw new Error(`${ritual} has no item first`);
  ensure(me, first.item, 1);
  into(me, MAGIC.altar, first.item, 1, 0);
  onPedestals.forEach(([item, count], i) => {
    ensure(me, item, count);
    into(me, MAGIC.pedestals[i] ?? MAGIC.altar, item, count, 0);
  });
  const [ax, ay] = MAGIC.altar;
  me.goNear(ax, ay);
  me.do({ type: "ritual", x: ax, y: ay, z: ON, ritual });
  me.world.ticksUntil(() => me.world.entity(ax, ay, ON)?.state.ritual === undefined, 20 * 600);
  const made = me.slots(ax, ay)[0]?.item;
  emptyOut(me, MAGIC.altar);
  for (const pedestal of MAGIC.pedestals) emptyOut(me, pedestal);
  return made;
}

/** The Deep Well: a Master Stone with four water stones two tiles out, begun with the crystal. */
function deepWell(me: Hearth): void {
  fontMake(me, "recipe.master_stone");
  fontMake(me, "recipe.activation_crystal");
  setDown(me, "item.master_stone", ...DEEP.master);
  // The water stones are a circle ritual paid from the Wellspring.
  fontMake(me, "recipe.tablet_blank");
  const made = atCircle(me, "recipe.ritual_stone_water", [
    ["item.livingstone", 4],
    ["item.wood_bucket_water", 1],
  ]);
  expect(made).toBe("item.ritual_stone_water");
  const [mx, my] = DEEP.master;
  for (const [dx, dy] of [
    [2, 0],
    [-2, 0],
    [0, 2],
    [0, -2],
  ] as const) {
    setDown(me, "item.ritual_stone_water", mx + dx, my + dy);
  }
  me.goNear(mx, my);
  me.do({ type: "rite", start: true, x: mx, y: my, z: ON });
}

/**
 * A sapsteel cap, worn while the snow peas of the flower farm are picked by
 * hand: three points of green thumb.
 */
function livingCap(me: Hearth): void {
  make(me, "recipe.sapsteel_hat", 1, AT.toolBench);
  me.do({
    type: "equip",
    from: { c: "inv", slot: me.slotOf("item.sapsteel_hat") },
    to: { c: "armor", slot: 0 },
  });
  pickPeas(me, 3);
}

/** The flower farm's snow peas picked by hand, a round at a time as they regrow, until the cap has learned. */
function pickPeas(me: Hearth, points: number): void {
  const [dx, dy] = MAGIC.daisy;
  const green = () => {
    const inst = me.world.player(ME).armor?.[0]?.inst;
    return inst && "living" in inst ? (inst.living.green ?? 0) : 0;
  };
  for (let round = 0; green() < points; round++) {
    if (round > 400) throw new Error(`the cap learned only ${green()} of green thumb`);
    for (let y = dy - 3; y <= dy + 3; y++) {
      for (let x = dx - 3; x <= dx + 3; x++) {
        if (me.world.entity(x, y, ON)?.def !== "te.crop_snow_pea") continue;
        me.goNear(x, y);
        me.world.act(ME, { type: "interact", verb: "harvest", x, y, z: ON });
      }
    }
    me.tidy();
    me.world.tick(20 * 60);
  }
}

/** Star XP handed over on top of what the run earned, for the balance pass (D-373). */
const STAR_XP = { earned: 0, handed: 0 };

/** Plays on to 20:00 of the first night whose sky passes the test. */
function nightWhen(me: Hearth, ok: (sky: ReturnType<typeof skyTonight>) => boolean): void {
  for (let days = 0; ; days++) {
    if (days > 60) throw new Error("no such night in 60 days");
    const { day, tickOfDay } = me.world.state.clock;
    if (ok(skyTonight(day)) && tickOfDay < tickOfDayAt(23)) {
      me.world.ticksUntil(() => me.world.state.clock.tickOfDay >= tickOfDayAt(20), DAY_TICKS);
      return;
    }
    dawn(me);
  }
}

const brightUp = (sky: ReturnType<typeof skyTonight>) =>
  sky.up.find((id) => constellationDef(id)?.class === "bright");

/** The lines of a constellation, as a trace draws them. */
const linesOf = (id: string) => constellationDef(id)?.lines.map(([a, b]) => [a, b] as const) ?? [];

/** Starstone laid in the ground in a square round a cell, one layer under it. */
function starstoneUnder(me: Hearth, [cx, cy]: Cell2, half: number): void {
  for (let dy = -half; dy <= half; dy++) {
    for (let dx = -half; dx <= half; dx++) {
      const [x, y] = [cx + dx, cy + dy];
      if (me.world.block(x, y, GROUND) === "block.starstone") continue;
      if (me.total("item.starstone") === 0) make(me, "recipe.starstone", 1, SPOT.workbench);
      got(me, "item.starstone", 1);
      if (me.world.block(x, y, GROUND)) me.breakAt(x, y, GROUND);
      me.place("item.starstone", x, y, GROUND);
    }
  }
}

/** A collector, lens or store bound with the linking wand to a cell. */
function beam(me: Hearth, [x, y]: Cell2, [tx, ty]: Cell2, tz = ON): void {
  got(me, "item.linking_wand", 1);
  me.hold("item.linking_wand");
  me.goNear(x, y);
  me.do({ type: "bind", from: { x, y, z: ON }, to: { x: tx, y: ty, z: tz } });
}

/** Where the Starlight pieces stand, claimed when the stage begins. */
const STAR = {
  altar: [0, 0] as Cell2,
  telescope: [0, 0] as Cell2,
  collectors: [] as Cell2[],
  iron: [0, 0] as Cell2,
  store: [0, 0] as Cell2,
  well: [0, 0] as Cell2,
};

/**
 * Stargazing (acceptance 403): a bright constellation traced with the Looking
 * Glass, the attunement altar and its web, collectors bound to a block of
 * iron (starmetal), the starlight altar (ingots and a mantle), a faint
 * constellation traced at the observatory in a star shower (stardust), and a
 * lightwell on starmetal ore that turns a rock crystal celestial.
 */
function stargazing(me: Hearth): void {
  const [x0, y0] = shelfSquare(me, 13, 11, DEEP.font);
  STAR.altar = [x0 + 2, y0 + 2];
  STAR.telescope = [x0 + 8, y0 + 2];
  STAR.collectors = [0, 4, 8, 12].map((dx) => [x0 + dx, y0 + 6] as Cell2);
  STAR.iron = [x0 + 2, y0 + 9];
  STAR.store = [x0 + 6, y0 + 9];
  STAR.well = [x0 + 10, y0 + 9];
  make(me, "recipe.looking_glass", 1, SPOT.workbench);
  // The attunement altar: starstone under it, a lens pillar at each far corner.
  starstoneUnder(me, STAR.altar, 1);
  for (const [dx, dy] of PILLARS)
    stand(me, "recipe.lens_pillar", [STAR.altar[0] + dx, STAR.altar[1] + dy]);
  stand(me, "recipe.attunement_altar", STAR.altar);
  expect(me.world.entity(STAR.altar[0], STAR.altar[1], ON)?.state.formed).toBeDefined();
  // A bright constellation traced on the first night one is up, and attuned to.
  nightWhen(me, (sky) => brightUp(sky) !== undefined);
  const bright = brightUp(skyTonight(me.world.state.clock.day));
  if (!bright) throw new Error("no bright constellation up");
  me.do({ type: "trace", constellation: bright, pairs: linesOf(bright) });
  me.goNear(...STAR.altar);
  me.do({ type: "attune", constellation: bright, x: STAR.altar[0], y: STAR.altar[1], z: ON });
  me.claimAll();
  me.expectDone("quest.canopy.a_constellation");
  me.expectDone("quest.canopy.an_attunement");
  // The collectors, each with a rock crystal, and the starlight altar.
  for (const at of STAR.collectors) {
    stand(me, "recipe.collector_crystal", at);
    into(me, at, "item.rock_crystal", 1, 0);
  }
  stand(me, "recipe.starlight_altar", STAR.store);
  got(me, "item.iron_block", 1);
  me.place("item.iron_block", ...STAR.iron, ON);
  beam(me, STAR.collectors[0] ?? STAR.iron, STAR.iron);
  beam(me, STAR.collectors[1] ?? STAR.store, STAR.store);
  beam(me, STAR.collectors[2] ?? STAR.store, STAR.store);
  me.claimAll();
  me.expectDone("quest.canopy.a_collector");
  me.expectDone("quest.canopy.a_beam");
  // Four starmetal ore by the night: the block of iron turns, is mined and set again.
  const ores = () => me.total("item.starmetal_ore") + me.total("item.starmetal_ingot");
  for (let hours = 0; ores() < 4; hours++) {
    if (hours > 80) throw new Error(`only ${ores()} starmetal ore`);
    if (me.world.block(...STAR.iron, ON) === "block.starmetal_ore") {
      me.breakAt(...STAR.iron, ON, "item.iron_pickaxe");
      got(me, "item.iron_block", 1);
      me.place("item.iron_block", ...STAR.iron, ON);
    }
    if (me.world.state.clock.tickOfDay < tickOfDayAt(18)) {
      me.world.ticksUntil(() => me.world.state.clock.tickOfDay >= tickOfDayAt(18), DAY_TICKS);
    }
    me.world.tick(HOUR_TICKS);
  }
  me.claimAll();
  me.expectDone("quest.canopy.starmetal");
  // Three ingots at the altar, and a mantle of the constellation attuned to.
  const store = () => me.world.entity(...STAR.store, ON)?.state.starlight?.stored ?? 0;
  const atAltar = (recipe: string, cost: number) => {
    for (let hours = 0; store() < cost; hours++) {
      if (hours > 120) throw new Error(`the starlight altar holds ${store()} of ${cost}`);
      me.world.tick(HOUR_TICKS);
    }
    make(me, recipe, 1, STAR.store);
  };
  for (let i = 0; i < 3; i++) atAltar("recipe.starmetal_ingot", 200);
  atAltar(`recipe.mantle_${bright.slice("constellation.".length)}`, balance.starlight.mantle);
  me.claimAll();
  me.expectDone("quest.canopy.a_mantle");
  // The observatory, and a faint constellation traced in a star shower: stardust.
  starstoneUnder(me, STAR.telescope, 2);
  stand(me, "recipe.brass_telescope", STAR.telescope);
  nightWhen(me, (sky) => sky.up.some((id) => constellationDef(id)?.class === "faint"));
  const faint = skyTonight(me.world.state.clock.day).up.find(
    (id) => constellationDef(id)?.class === "faint",
  );
  if (!faint) throw new Error("no faint constellation up");
  me.goNear(...STAR.telescope);
  me.do({
    type: "trace",
    constellation: faint,
    pairs: linesOf(faint),
    x: STAR.telescope[0],
    y: STAR.telescope[1],
    z: ON,
  });
  expect(me.count("item.stardust")).toBeGreaterThan(0);
  // The lightwell on starmetal ore: a night of liquid starlight, then stardust turns a crystal.
  const [wx, wy] = STAR.well;
  if (me.world.block(wx, wy, GROUND)) me.breakAt(wx, wy, GROUND);
  me.place("item.starmetal_ore", wx, wy, GROUND);
  stand(me, "recipe.lightwell", STAR.well);
  into(me, STAR.well, "item.rock_crystal", 1, 0);
  into(me, STAR.well, "item.rock_crystal", 1, 1);
  beam(me, STAR.collectors[3] ?? STAR.well, STAR.well);
  const tank = () => me.world.entity(wx, wy, ON)?.state.tank?.mb ?? 0;
  for (let hours = 0; tank() < balance.starlight.celestialMb; hours++) {
    if (hours > 24 * 4) throw new Error(`the lightwell holds ${tank()} mb`);
    me.world.tick(HOUR_TICKS);
  }
  emptySlot(me, STAR.well, 1);
  into(me, STAR.well, "item.stardust", 1, 1);
  for (let hours = 0; me.slots(wx, wy)[0]?.item !== "item.celestial_crystal"; hours++) {
    if (hours > 24 * 2) throw new Error("no celestial crystal");
    me.world.tick(HOUR_TICKS);
  }
  emptyOut(me, STAR.well);
  expect(me.count("item.celestial_crystal")).toBe(1);
  // Six perks of the web, with the star XP the run lacks handed over.
  const stars = () => me.world.player(ME).stars;
  STAR_XP.earned = stars()?.xp ?? 0;
  const want = 6 * balance.stars.levelXp;
  const now = stars();
  if (now && now.xp < want) {
    STAR_XP.handed = want - now.xp;
    me.world.patch(ME, { stars: { ...now, xp: want } });
  }
  for (let i = 0; (stars()?.perks.length ?? 0) < 6 && i < 12; i++) {
    for (let index = 0; index < balance.stars.webPerks; index++) {
      if (!me.world.act(ME, { type: "perk", perk: `${bright}:${index}` })) break;
    }
  }
  expect(stars()?.perks.length).toBe(6);
}

/** A slot of a container emptied into the bag. */
function emptySlot(me: Hearth, [x, y]: Cell2, slot: number): void {
  me.use("open", x, y, ON);
  const stack = me.slots(x, y)[slot];
  if (stack) {
    me.do({
      type: "moveItem",
      from: { c: "container", slot },
      to: { c: "inv", slot: -1 },
      count: stack.count,
    });
  }
  me.do({ type: "containerClose" });
}

/** Where the Scribe's Table stands. */
const SCRIBE: { table: Cell2 } = { table: [0, 0] };

const SPELL_BOOK: Spell = {
  name: "Reap",
  color: 2,
  form: "glyph.touch",
  effects: [{ glyph: "glyph.harvest", augments: [] }],
};
const SPELL_LONG: Spell = {
  name: "Starfall",
  color: 5,
  form: "glyph.projectile",
  effects: [{ glyph: "glyph.harm", augments: Array<string>(8).fill("glyph.amplify") }],
};

/**
 * Spellweaving (acceptance 403): the Scribe's Table, five glyphs learned and
 * a spellbook that reaps the snow peas each day.
 */
function spellweaving(me: Hearth): void {
  SCRIBE.table = claimMiddle(me, 3, DEEP.font);
  stand(me, "recipe.scribes_table", SCRIBE.table);
  for (const glyph of ["touch", "harvest", "projectile", "harm", "amplify"]) {
    make(me, `recipe.glyph_${glyph}`, 1, SCRIBE.table);
    me.do({ type: "useItem", slot: me.slotOf(`item.glyph_${glyph}`) });
  }
  me.claimAll();
  me.expectDone("quest.canopy.the_scribes_table");
  me.expectDone("quest.canopy.five_glyphs");
  make(me, "recipe.spellbook_apprentice", 1, SCRIBE.table);
  inscribe(me, 0, SPELL_BOOK, "item.spellbook_apprentice");
  // The book reaps a ripe snow pea each morning for three days.
  for (let day = 0; day < 3; day++) {
    castOnPea(me);
    if (day < 2) dawn(me);
  }
  me.claimAll();
  me.expectDone("quest.canopy.a_spell_cast");
}

/** A spell kept at the Scribe's Table and inscribed on a holder from the bag. */
function inscribe(me: Hearth, index: number, spell: Spell, holder: string): void {
  const [tx, ty] = SCRIBE.table;
  if (me.slotOf(holder) < 0) me.pull(holder);
  me.goNear(tx, ty);
  me.do({ type: "spell", x: tx, y: ty, z: ON, op: "keep", index, spell });
  me.do({ type: "spell", x: tx, y: ty, z: ON, op: "inscribe", index, slot: me.slotOf(holder) });
}

/**
 * The focus up to the archmage's, of the starmetal and the celestial crystal
 * Stargazing made, and the long spell on it.
 */
function archmageFocus(me: Hearth): void {
  make(me, "recipe.focus_apprentice", 1, SCRIBE.table);
  make(me, "recipe.focus_adept", 1, SCRIBE.table);
  make(me, "recipe.focus_archmage", 1, SCRIBE.table);
  inscribe(me, 1, SPELL_LONG, "item.focus_archmage");
  expect(me.world.state.counters["long_spells:item.focus_archmage"]).toBeGreaterThan(0);
}

/** The spellbook cast on the first ripe snow pea of the flower farm. */
function castOnPea(me: Hearth): void {
  const [dx, dy] = MAGIC.daisy;
  const before = me.world.state.counters["spells_cast:book"] ?? 0;
  for (let hours = 0; (me.world.state.counters["spells_cast:book"] ?? 0) === before; hours++) {
    if (hours > 24) throw new Error("no ripe snow pea to reap");
    me.hold("item.spellbook_apprentice");
    for (let y = dy - 3; y <= dy + 3; y++) {
      for (let x = dx - 3; x <= dx + 3; x++) {
        if (me.world.entity(x, y, ON)?.def !== "te.crop_snow_pea") continue;
        me.goNear(x, y);
        if (!me.world.act(ME, { type: "interact", verb: "cast", x, y, z: ON })) return;
      }
    }
    me.world.tick(HOUR_TICKS);
  }
}

/** The jobs of the golem crew, beside the Font they draw their Vitality from. */
const CREW = ["harvest", "harvest", "plant", "water", "carry", "carry"] as const;

/**
 * A golem crew keeping a farm (acceptance 403): a field of 5 by 5 turnips
 * beside the Font, six wooden golems on Vitality cores (two harvest, one
 * plants, one waters, two carry the harvest on to a store), left to keep it
 * for game days while the player is about other things.
 */
function golemCrew(me: Hearth): void {
  const [x0, y0] = shelfSquare(me, 8, 9, DEEP.font);
  const field = { x: x0 + 1, y: y0 + 1 };
  const flag: Cell2 = [x0, y0];
  const put: Cell2 = [x0 + 7, y0 + 1];
  const take: Cell2 = [x0 + 7, y0 + 3];
  const store: Cell2 = [x0 + 7, y0 + 5];
  const benches = CREW.map((_, i) => [x0 + 1 + i, y0 + 7] as Cell2);
  for (let dy = 0; dy < 5; dy++) {
    for (let dx = 0; dx < 5; dx++) sow(me, "item.turnip_seeds", field.x + dx, field.y + dy, true);
  }
  make(me, "recipe.field_flag", 1, SPOT.workbench);
  setDown(me, "item.field_flag", ...flag);
  for (const at of [put, take, store]) stand(me, "recipe.wood_chest", at);
  for (const [i, job] of CREW.entries()) {
    const bench = benches[i] ?? benches[0];
    if (!bench) continue;
    stand(me, "recipe.golem_bench", bench);
    make(me, "recipe.golem_body_wood", 1, SPOT.workbench);
    fontMake(me, `recipe.golem_core_${job}_vitality`);
    me.goNear(...bench);
    me.do({
      type: "golemBuild",
      x: bench[0],
      y: bench[1],
      z: ON,
      body: me.slotOf("item.golem_body_wood"),
      core: me.slotOf(`item.golem_core_${job}_vitality`),
    });
    const golem = me.world.state.golems?.at(-1);
    if (!golem) throw new Error("no golem");
    const cell = ([x, y]: Cell2) => ({ x, y, z: ON });
    me.do({
      type: "golemSet",
      golem: golem.id,
      ...(job === "carry"
        ? { flags: [], take: [cell(put)], put: [cell(store)] }
        : { flags: [cell(flag)], take: [cell(take)], put: [cell(put)] }),
    });
  }
  // The seeds last: the planter's core takes seeds, which would come from this chest.
  into(me, take, "item.turnip_seeds", 32, 0);
  me.claimAll();
  me.expectDone("quest.canopy.a_golem");
}

/** The crew's counts, worked on while the rest of the run plays: checked at its end. */
function crewKept(me: Hearth): void {
  me.claimAll();
  me.expectDone("quest.canopy.a_field_tended");
  me.expectDone("quest.canopy.a_carry_line");
  me.expectDone("quest.canopy.a_golem_crew");
}

/**
 * New ground for v0.9's works: the island is built over by now, so a dirt
 * shelf is laid over open sky beside it, as the run laid its others, the
 * nearest such box to a point. It is claimed whole.
 */
function shelfSquare(me: Hearth, w: number, h: number, near: Cell2): Cell2 {
  const { minX, minY, maxX, maxY } = me.world.zone.bounds;
  const sky = (x: number, y: number) => me.top(x, y) === null && !CLAIMED.has(`${x},${y}`);
  let best: { x: number; y: number; far: number } | undefined;
  for (let y = minY + 2; y + h <= maxY - 1; y++) {
    for (let x = minX + 2; x + w <= maxX - 1; x++) {
      const far = Math.abs(x + w / 2 - near[0]) + Math.abs(y + h / 2 - near[1]);
      if (best && far >= best.far) continue;
      let fits = true;
      for (let dy = -1; dy <= h && fits; dy++) {
        for (let dx = -1; dx <= w && fits; dx++) fits = sky(x + dx, y + dy);
      }
      // It touches ground-level land along one side, two tiles out (the margin stays sky).
      const touches =
        Array.from({ length: w }, (_, i) => x + i).some(
          (cx) => me.top(cx, y - 2) === GROUND || me.top(cx, y + h + 1) === GROUND,
        ) ||
        Array.from({ length: h }, (_, i) => y + i).some(
          (cy) => me.top(x - 2, cy) === GROUND || me.top(x + w + 1, cy) === GROUND,
        );
      if (fits && touches) best = { x, y, far };
    }
  }
  if (!best) throw new Error(`no open sky for a ${w} by ${h} shelf`);
  // A path of dirt from the land, then the shelf itself.
  dirtShelf(me, { x0: best.x - 1, x1: best.x + w, y0: best.y - 1, y1: best.y + h });
  for (let dy = -1; dy <= h; dy++) {
    for (let dx = -1; dx <= w; dx++) CLAIMED.add(`${best.x + dx},${best.y + dy}`);
  }
  return [best.x, best.y];
}

/**
 * Starwatch (acceptance 403), which Astra opens: homes for Astra and Sable on
 * a shelf, then the island played by the scripted delver with Assist off and
 * the archmage focus fighting beside the blade: to the Head Golem, then with
 * the Starbeam Lens until Otis is free and the Fallen Star soothed, traced in
 * its openings. The Stargazing capstone follows.
 */
function starwatch(me: Hearth): void {
  for (let i = 0; i < 2; i++) cottages(me, [shelfSquare(me, 7, 7, DEEP.font)]);
  const home = (id: string) => !!me.world.state.villagers[id]?.home;
  for (let days = 0; !home("villager.astra"); days++) {
    if (days > 6) throw new Error("Astra never came");
    dawn(me);
  }
  // The focus fights from the second weapon slot.
  if (me.slotOf("item.focus_archmage") < 0) me.pull("item.focus_archmage");
  me.do({
    type: "equip",
    from: { c: "inv", slot: me.slotOf("item.focus_archmage") },
    to: { c: "weapon", slot: 1 },
  });
  soups(me, 30);
  const island = content.islands.find((one) => one.id === "island.starwatch");
  const dungeon = content.dungeons.find((one) => one.id === island?.dungeon);
  if (!island || !dungeon) throw new Error("no Starwatch");
  const kit = ["item.grappling_hook", "item.iron_pickaxe", "item.cobblestone"];
  me.tidy(new Set([...kit, "item.turnip_soup"]), false);
  for (const item of kit) ensure(me, item, 1);
  me.pull("item.turnip_soup");
  sailTo(me, island.id);
  expect(me.world.state.assist).toBe(false);
  const soothed = (creature: string) =>
    me.world.state.zones[dungeon.template]?.dungeon?.soothed.includes(creature) ?? false;
  const base = {
    food: ["item.turnip_soup"],
    pickaxe: "item.iron_pickaxe",
    island,
    hook: "item.grappling_hook",
    spare: (item: string) => {
      const def = defs.item(item);
      return (
        def?.tags.includes("seed") === true ||
        def?.weapon !== undefined ||
        def?.accessory !== undefined ||
        def?.armor !== undefined ||
        ["item.pebble", "item.fiber", "item.paper", "item.wood_bucket", "item.glass"].includes(item)
      );
    },
  };
  const first = new Delver(me.world, ME, dungeon, base);
  first.run(() => soothed(dungeon.miniBoss));
  me.world.tick(5);
  const second = new Delver(me.world, ME, dungeon, { ...base, sling: dungeon.item });
  second.report.rooms.push(...first.report.rooms);
  second.run(
    () => soothed(dungeon.keeper) && me.world.state.flags["freed.villager.otis"] === true,
    4000,
  );
  EXPLORED.rooms += new Set(second.report.rooms).size;
  EXPLORED.rolls += first.report.rolls + second.report.rolls;
  sailHome(me);
  me.claimAll();
  for (const id of [
    "the_starwatch",
    "under_the_dome",
    "the_head_golem",
    "otis_wakes",
    "the_fallen_star",
  ]) {
    me.expectDone(`quest.canopy.${id}`);
  }
  me.expectDone("quest.canopy.a_focus_fighting");
  me.expectDone("quest.canopy.the_woven_sky");
}

/** v0.9, played on from the Life capstones. */
function deepMagic(me: Hearth): void {
  DEEP_ON.on = true;
  heartcraft(me);
  dawn(me);
  me.claimAll();
  me.expectDone("quest.canopy.the_second_bud");
  golemCrew(me);
  spellweaving(me);
  stargazing(me);
  archmageFocus(me);
  crewKept(me);
  starwatch(me);
}

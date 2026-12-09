import { describe, expect, test } from "vitest";
import { balance, content, quests as questDefs } from "@azalea/content";
import { Draft } from "./draft";
import { completionOf } from "./sky";
import { findRoom } from "./rooms";
import { villagerCap } from "./villagers";
import { markerAt, reelPattern } from "./fishing";
import { Delver } from "../testing/delver";
import { HOME, World, defs } from "../testing/game";
import { GROUND, ME, ON, SPOT, Solo, rootsAndStone } from "../testing/solo";
import type { ItemStack } from "../world/tileEntities";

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
    if (!this.world.player(ME).inventory.includes(null)) this.tidy();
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
function make(me: Hearth, recipeId: string, count: number, at?: Cell2): void {
  for (const input of defs.recipe(recipeId)?.inputs ?? []) {
    if (!("item" in input.ref)) continue;
    const need = input.count * (input.consumed === false ? 1 : count);
    ensure(me, input.ref.item, need);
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

describe("a scripted solo run to iron and 15 dishes (v0.3 spec, build order 17)", () => {
  test("one player goes from the first tree to an iron tool and 15 dishes, then the third petal", () => {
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
  }, 300_000);
});

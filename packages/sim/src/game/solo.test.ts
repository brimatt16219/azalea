import { describe, expect, test } from "vitest";
import { balance, quests as questDefs } from "@azalea/content";
import { bodyAt } from "../movement";
import { forEachBlock } from "../world/grid";
import { defs, World } from "../testing/game";
import type { GameReject } from "./state";

/**
 * The scripted solo run of the v0.2 wrap-up (docs/23-milestone-v0.2-spec.md,
 * build order 17): one player on the real starter island plays the first two
 * chapters of the Almanac, Roots and Stone, with nothing given but what the
 * island and the quests give. Every step is a real action under the real
 * rules, and time passes by ticking. Only the walking is skipped: the player
 * steps straight to where the next job is (walking has its own tests).
 */

const ME = "solo";
const GROUND = 8;
const ON = GROUND + 1;
const HOTBAR = balance.inventory.hotbarSlots;
const TREE = defs.structure("structure.heartwood_tree");

const chapter = (name: string) =>
  questDefs.filter((quest) => quest.chapter === name).map((quest) => quest.id);
const ROOTS = chapter("roots");
const STONE = chapter("stone");

/** Where the machines stand: the south row of the starter island. */
const SPOT = {
  workbench: [0, 4],
  chest: [1, 4],
  compost: [3, 4],
  sieve: [4, 4],
} as const;

class Solo {
  readonly actions: Record<string, number> = {};

  constructor(readonly world: World) {}

  count(item: string): number {
    return this.world.has(ME, item);
  }

  /** Does something and expects it to work. */
  do(intent: Parameters<World["act"]>[1]): void {
    const reject: GameReject | undefined = this.world.act(ME, intent);
    if (reject) throw new Error(`${intent.type} ${JSON.stringify(intent)} was refused: ${reject}`);
    this.actions[intent.type] = (this.actions[intent.type] ?? 0) + 1;
  }

  /** The highest block of a column, or null over the void. */
  top(x: number, y: number): number | null {
    for (let z = 15; z >= 0; z--) if (this.world.block(x, y, z)) return z;
    return null;
  }

  /** Steps onto a free cell beside a cell (or onto it), where the job is in reach. */
  goNear(x: number, y: number): void {
    const free = (cx: number, cy: number) => {
      const top = this.top(cx, cy);
      if (top === null) return false;
      const entity = this.world.entity(cx, cy, top + 1);
      return !entity || defs.tileEntityDef(entity.def)?.blocksMovement !== true;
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
      [0, 0],
      [0, 2],
      [2, 0],
      [-2, 0],
      [0, -2],
    ] as const) {
      const cx = x + dx;
      const cy = y + dy;
      if (!free(cx, cy)) continue;
      const top = this.top(cx, cy) ?? GROUND;
      const body = bodyAt(cx + 0.5, cy + 0.5, 2 * (top + 1));
      this.world.patch(ME, { body });
      return;
    }
    throw new Error(`nowhere to stand near ${x},${y}`);
  }

  /** A cell on the ground with nothing in it or above it, away from the machines. */
  freeCell(): [number, number] {
    for (let y = 0; y <= 4; y++) {
      for (let x = 0; x <= 8; x++) {
        if (this.top(x, y) !== GROUND || y === 4) continue;
        if (this.world.entity(x, y, ON) || this.world.block(x, y, ON + 1)) continue;
        return [x, y];
      }
    }
    throw new Error("no free cell");
  }

  slotOf(item: string): number {
    return this.world.player(ME).inventory.findIndex((stack) => stack?.item === item);
  }

  /** Puts something in hand, from the bag onto the hotbar first if it must. */
  hold(item: string | null): void {
    const inventory = () => this.world.player(ME).inventory;
    let slot = item === null ? -1 : this.slotOf(item);
    if (item !== null && slot < 0) throw new Error(`no ${item} to hold`);
    if (item === null || slot >= HOTBAR) {
      let target = inventory().findIndex((stack, index) => index < HOTBAR && stack === null);
      if (target < 0) {
        // Make room on the hotbar: its last slot goes into the bag.
        target = HOTBAR - 1;
        const away = inventory()[target];
        if (away) {
          this.do({
            type: "moveItem",
            from: { c: "inv", slot: target },
            to: { c: "inv", slot: inventory().findIndex((s, i) => i >= HOTBAR && s === null) },
            count: away.count,
          });
        }
      }
      if (item !== null) {
        const stack = inventory()[slot];
        this.do({
          type: "moveItem",
          from: { c: "inv", slot },
          to: { c: "inv", slot: target },
          count: stack?.count ?? 1,
        });
      }
      slot = target;
    }
    if (this.world.player(ME).selected !== slot) this.do({ type: "selectSlot", slot });
  }

  /** The best tool carried for a block or tile entity, or empty hands. */
  toolFor(kind: string | undefined): string | null {
    if (!kind || kind === "any") return null;
    const order = [`item.stone_${kind}`, `item.wood_${kind}`];
    return order.find((item) => this.count(item) > 0) ?? null;
  }

  /** Breaks what is in a cell, waits for it to go, and picks up what it gave. */
  breakAt(x: number, y: number, z: number, tool?: string): void {
    const block = this.world.block(x, y, z);
    const kind = block ? defs.blockDef(block)?.tool : undefined;
    this.goNear(x, y);
    this.hold(tool ?? this.toolFor(kind));
    this.do({ type: "breakStart", x, y, z });
    const gone = () => !this.world.block(x, y, z) && !this.world.entity(x, y, z);
    this.world.ticksUntil(gone, 2000);
    this.gather();
  }

  /** Picks up everything lying on the island. */
  gather(): void {
    for (let round = 0; round < 3 && this.world.zone.drops.length > 0; round++) {
      for (const drop of this.world.zone.drops) {
        const body = bodyAt(drop.x, drop.y, Math.max(drop.h, 2 * ON));
        if (this.top(Math.floor(drop.x), Math.floor(drop.y)) === null) continue;
        this.world.patch(ME, { body });
        this.world.tick(10);
      }
    }
  }

  craft(recipeId: string, count = 1, at?: readonly [number, number]): void {
    const station = at ? { x: at[0], y: at[1], z: ON } : undefined;
    if (at) this.goNear(at[0], at[1]);
    this.do(
      station ? { type: "craft", recipeId, count, station } : { type: "craft", recipeId, count },
    );
    // A recipe that takes time keeps the hands busy until it is done.
    if (this.world.player(ME).activity)
      this.world.ticksUntil(() => !this.world.player(ME).activity);
  }

  place(item: string, x: number, y: number, z: number): void {
    this.goNear(x, y);
    const slot = this.slotOf(item);
    if (slot < 0) throw new Error(`no ${item} to place`);
    this.do({ type: "place", slot, x, y, z });
  }

  use(
    verb: "till" | "fill" | "water" | "harvest" | "deposit" | "collect" | "work" | "open",
    x: number,
    y: number,
    z: number,
  ): void {
    this.goNear(x, y);
    this.do({ type: "interact", verb, x, y, z });
    if (this.world.player(ME).activity)
      this.world.ticksUntil(() => !this.world.player(ME).activity);
  }

  /** Claims the reward of every quest that is done and not yet claimed. */
  claimAll(): void {
    this.world.tick(1);
    const claimed = new Set(this.world.player(ME).claimed);
    for (const id of Object.keys(this.world.state.quests)) {
      if (!claimed.has(id)) this.do({ type: "claimQuest", questId: id });
    }
  }

  done(id: string): boolean {
    return this.world.state.quests[id] !== undefined;
  }

  // Wood

  /** Every block of a kind on the island. */
  blocks(id: string): [number, number, number][] {
    const found: [number, number, number][] = [];
    const number = defs.blockTable.numberOf(id);
    forEachBlock(this.world.zone.grid, (x, y, z, block) => {
      if (block === number) found.push([x, y, z]);
    });
    return found;
  }

  /** Takes down every grown tree: leaves first, by hand, then the logs. */
  fellTrees(): void {
    for (const [x, y, z] of this.blocks("block.heartwood_leaves")) {
      if (this.world.block(x, y, z)) this.breakAt(x, y, z);
    }
    for (const [x, y, z] of this.blocks("block.heartwood_log").sort((a, b) => b[2] - a[2])) {
      this.breakAt(x, y, z);
    }
  }

  /** True when a tree could grow from a sapling in this cell. */
  roomForTree(x: number, y: number): boolean {
    if (this.top(x, y) !== GROUND) return false;
    if (!this.world.block(x, y, GROUND)?.match(/grass|dirt/)) return false;
    const taken = new Set(Object.values(SPOT).map(([sx, sy]) => `${sx},${sy}`));
    taken.add("2,3");
    return (TREE?.cells ?? []).every((cell) => {
      const cx = x + cell.dx;
      const cy = y + cell.dy;
      if (taken.has(`${cx},${cy}`)) return false;
      return !this.world.block(cx, cy, ON + cell.dz) && !this.world.entity(cx, cy, ON + cell.dz);
    });
  }

  /** Plants every sapling carried where a tree has room, and waits for them to grow. */
  growTrees(): void {
    let planted = 0;
    for (let y = -4; y <= 8 && this.count("item.sapling") > 0; y++) {
      for (let x = -4; x <= 8 && this.count("item.sapling") > 0; x++) {
        if (!this.roomForTree(x, y)) continue;
        const busy = [...this.world.zone.tileEntities.values()].some(
          (entity) =>
            entity.def === "te.sapling" &&
            Math.abs(entity.x - x) <= 2 &&
            Math.abs(entity.y - y) <= 2,
        );
        if (busy) continue;
        this.place("item.sapling", x, y, ON);
        planted += 1;
      }
    }
    if (planted === 0 && this.saplings() === 0)
      throw new Error("no sapling and nowhere to grow one");
    // Out of the way while they grow: a sapling is held back by someone standing on it.
    this.goNear(SPOT.workbench[0], SPOT.workbench[1]);
    this.world.ticksUntil(() => this.saplings() === 0, 20_000);
  }

  saplings(): number {
    return [...this.world.zone.tileEntities.values()].filter((e) => e.def === "te.sapling").length;
  }

  /** One round of forestry: grow what saplings there are, then take the trees down. */
  forestry(): void {
    if (this.count("item.sapling") > 0) this.growTrees();
    this.fellTrees();
    this.claimAll();
  }

  logsToPlanks(): void {
    const logs = this.count("item.heartwood_log");
    if (logs > 0) this.craft("recipe.planks", logs);
  }

  /** Makes sure of at least this many planks, felling trees as needed. */
  planks(atLeast: number): void {
    for (let round = 0; this.count("item.heartwood_planks") < atLeast; round++) {
      if (round > 40) throw new Error(`still short of ${atLeast} planks`);
      this.logsToPlanks();
      if (this.count("item.heartwood_planks") >= atLeast) return;
      this.forestry();
    }
  }

  twigs(atLeast: number): void {
    while (this.count("item.twig") < atLeast) {
      this.planks(1);
      this.craft("recipe.twigs");
    }
  }

  // Grass and dirt

  /** Breaks the tall grass that has sprouted, for fiber and seeds. */
  mowGrass(): void {
    for (const entity of [...this.world.zone.tileEntities.values()]) {
      if (entity.def === "te.tall_grass") this.breakAt(entity.x, entity.y, entity.z);
    }
  }

  /** Waits for tall grass and mows it until there is enough of an item. */
  forage(item: string, atLeast: number): void {
    for (let round = 0; this.count(item) < atLeast; round++) {
      if (round > 200) throw new Error(`still short of ${atLeast} ${item}`);
      this.world.tick(2400);
      this.mowGrass();
    }
  }

  rope(atLeast: number): void {
    while (this.count("item.rope") < atLeast) {
      this.forage("item.fiber", 3);
      this.craft("recipe.rope");
    }
  }

  /** Puts everything compostable carried into the barrel, and takes out the dirt. */
  compost(): void {
    const [x, y] = SPOT.compost;
    for (const item of ["item.leaves", "item.fiber", "item.turnip_seeds", "item.flax_seeds"]) {
      while (this.count(item) > 0) {
        this.hold(item);
        const before = this.count(item);
        this.goNear(x, y);
        const reject = this.world.act(ME, { type: "interact", verb: "deposit", x, y, z: ON });
        if (reject === "not_empty" || reject === "busy" || this.count(item) === before) {
          // Full: wait for the dirt, take it, and go on.
          this.world.tick(400);
          this.world.act(ME, { type: "interact", verb: "collect", x, y, z: ON });
        }
      }
    }
    this.world.tick(400);
    this.world.act(ME, { type: "interact", verb: "collect", x, y, z: ON });
  }

  /** Makes sure of at least this much dirt, from trees and grass through the barrel. */
  dirt(atLeast: number): void {
    for (let round = 0; this.count("item.dirt") < atLeast; round++) {
      if (round > 60) throw new Error(`still short of ${atLeast} dirt`);
      this.forestry();
      this.mowGrass();
      // Keep a few twigs and saplings for later, compost the rest of the leaves.
      this.compost();
    }
  }
}

describe("a scripted solo run (v0.2 spec, build order 17)", () => {
  test("one player on the starter island finishes Roots and Stone with only what the island gives", () => {
    const world = World.starter({ seed: 5 });
    world.join(ME, 2.5, 4.5);
    const me = new Solo(world);

    // Roots: the first tree, by hand.
    me.fellTrees();
    me.claimAll();
    expect(me.done("quest.sprout.first_leaves")).toBe(true);
    expect(me.done("quest.sprout.timber")).toBe(true);
    me.logsToPlanks();
    me.planks(4);
    me.craft("recipe.workbench");
    me.place("item.workbench", ...SPOT.workbench, ON);
    me.claimAll();

    me.twigs(2);
    me.planks(3);
    me.craft("recipe.wood_axe", 1, SPOT.workbench);
    me.planks(8);
    me.craft("recipe.wood_chest", 1, SPOT.workbench);
    me.place("item.wood_chest", ...SPOT.chest, ON);
    me.planks(9);
    me.craft("recipe.plank_slab", 1, SPOT.workbench);
    me.craft("recipe.compost_barrel", 1, SPOT.workbench);
    me.place("item.compost_barrel", ...SPOT.compost, ON);
    me.claimAll();

    me.dirt(1);
    me.claimAll();
    expect(me.done("quest.sprout.first_dirt")).toBe(true);

    // Land: slabs set out into the sky until the island has 40 tiles.
    for (let x = 5; me.done("quest.sprout.room_to_breathe") === false; x++) {
      for (let y = 0; y <= 4; y++) {
        if (me.count("item.plank_slab") === 0) {
          me.planks(3);
          me.craft("recipe.plank_slab", 1, SPOT.workbench);
        }
        me.place("item.plank_slab", x, y, GROUND);
      }
      // Tiles are counted on the slow census.
      world.tick(200);
      if (x > 12) throw new Error("the island never reached 40 tiles");
    }
    me.claimAll();

    // The first harvest: a turnip from a seed in the tall grass.
    me.planks(2);
    me.twigs(2);
    me.craft("recipe.wood_hoe", 1, SPOT.workbench);
    me.rope(1);
    me.planks(3);
    me.craft("recipe.wood_bucket", 1, SPOT.workbench);
    me.forage("item.turnip_seeds", 1);
    me.hold("item.wood_hoe");
    me.use("till", 1, 2, GROUND);
    me.place("item.turnip_seeds", 1, 2, ON);
    for (let round = 0; !me.done("quest.sprout.first_harvest"); round++) {
      if (round > 40) throw new Error("the turnip never ripened");
      const crop = world.entity(1, 2, ON);
      if (crop?.state.growable?.thirsty) {
        // Water scooped from the open sky off the island's edge.
        if (me.count("item.wood_bucket_water") === 0) {
          me.hold("item.wood_bucket");
          me.use("fill", -1, 2, GROUND);
        }
        me.hold("item.wood_bucket_water");
        me.use("water", 1, 2, GROUND);
      }
      world.tick(1200);
      const grown = world.entity(1, 2, ON);
      if (grown?.state.growable?.stage === 4) {
        me.use("harvest", 1, 2, ON);
        me.gather();
      }
      me.claimAll();
    }
    for (const id of ROOTS) expect(me.done(id), id).toBe(true);

    // Stone: dirt through a string mesh gives pebbles.
    me.twigs(4);
    me.planks(4);
    me.craft("recipe.sieve", 1, SPOT.workbench);
    me.place("item.sieve", ...SPOT.sieve, ON);
    me.claimAll();
    me.rope(2);
    me.twigs(4);
    me.craft("recipe.string_mesh", 1, SPOT.workbench);
    // The mesh sits in the sieve: open it and move the mesh in.
    me.use("open", ...SPOT.sieve, ON);
    me.do({
      type: "moveItem",
      from: { c: "inv", slot: me.slotOf("item.string_mesh") },
      to: { c: "container", slot: 0 },
      count: 1,
    });
    me.do({ type: "containerClose" });

    const sieve = (until: () => boolean) => {
      for (let round = 0; !until(); round++) {
        if (round > 200) throw new Error("sieving never got there");
        me.dirt(1);
        me.hold("item.dirt");
        me.use("work", ...SPOT.sieve, ON);
        me.gather();
        me.claimAll();
      }
    };
    sieve(() => me.done("quest.sprout.pebbles"));
    const cobble = (n: number) => {
      sieve(() => me.count("item.pebble") >= 4 * n);
      me.craft("recipe.cobblestone", n);
      me.claimAll();
    };
    cobble(4);
    expect(me.done("quest.sprout.cobblestone")).toBe(true);

    // A hammer crushes cobblestone into gravel, gravel into sand, sand into dust.
    me.twigs(2);
    if (me.count("item.cobblestone") < 2) cobble(2 - me.count("item.cobblestone"));
    me.craft("recipe.stone_hammer", 1, SPOT.workbench);
    me.claimAll();
    if (me.count("item.cobblestone") < 3) cobble(3 - me.count("item.cobblestone"));
    const [cx, cy] = me.freeCell();
    const crush = (item: string, times: number) => {
      for (let i = 0; i < times; i++) {
        me.place(item, cx, cy, ON);
        me.breakAt(cx, cy, ON, "item.stone_hammer");
      }
    };
    // Three to gravel, two of those to sand, one of those to dust: one of each is left.
    crush("item.cobblestone", 3);
    crush("item.gravel", 2);
    crush("item.sand", 1);
    me.claimAll();
    expect(me.done("quest.sprout.smaller")).toBe(true);

    for (const tool of ["stone_axe", "stone_pickaxe"]) {
      if (me.count("item.cobblestone") < 3) cobble(3 - me.count("item.cobblestone"));
      me.twigs(2);
      me.craft(`recipe.${tool}`, 1, SPOT.workbench);
    }
    me.claimAll();

    // Flint from the sieve makes the finer mesh.
    sieve(() => me.count("item.flint") >= 4);
    me.rope(2);
    me.twigs(4);
    me.craft("recipe.flint_mesh", 1, SPOT.workbench);
    me.claimAll();
    for (const id of STONE) expect(me.done(id), id).toBe(true);
    // The two chapters and nothing else, every reward claimed, in well under a week:
    // about 100 minutes of play on this seed.
    expect(Object.keys(world.state.quests).sort()).toEqual([...ROOTS, ...STONE].sort());
    expect(me.actions["claimQuest"]).toBe(ROOTS.length + STONE.length);
    expect(world.state.clock.day).toBeLessThanOrEqual(7);
  }, 60_000);
});

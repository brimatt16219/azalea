import { content } from "@azalea/content";
import { describe, expect, test } from "vitest";
import { World, stacks } from "../testing/game";
import { blockAt, forEachBlock } from "../world/grid";
import type { Drop } from "./state";

const FARM = { block: "block.farmland", from: [0, 0, 8], to: [6, 4, 8] } as const;
const loose = (id: number, x: number, y: number): Drop => ({
  id,
  stack: { item: "item.pebble", count: 1 },
  x,
  y,
  h: 18,
  despawnAtTick: 1_000_000,
});

function snapshot(world: World) {
  const blocks: string[] = [];
  forEachBlock(world.zone.grid, (x, y, z, block) => blocks.push(`${x},${y},${z}:${block}`));
  const entities = [...world.zone.tileEntities].map(([key, entity]) => `${key}:${entity.def}`);
  return { blocks: blocks.sort(), entities: entities.sort() };
}

describe("mystery pods (6.8, acceptance 73)", () => {
  test("every outcome leaves every block and tile entity as it was, and a gust moves no drop off the island", () => {
    const seen = new Map<string, number>();
    for (let seed = 1; seed <= 60; seed++) {
      const world = World.of(
        [FARM],
        [
          { def: "te.crop_turnip", at: [3, 2, 9] },
          { def: "te.flower_daisy", at: [4, 2, 9] },
          { def: "te.wood_chest", at: [1, 1, 9] },
        ],
        {
          seed,
          drops: [loose(1, 5.5, 2.5), loose(2, 6.5, 0.5), loose(3, 0.5, 4.5), loose(4, 3.5, 2.9)],
        },
      );
      world.join("a", 3.5, 2.5, stacks("item.mystery_pod"));
      const before = snapshot(world);
      const stage = world.entity(3, 2, 9)?.state.growable?.stage;
      expect(world.act("a", { type: "useItem", slot: 0 })).toBeUndefined();
      expect(world.has("a", "item.mystery_pod")).toBe(0);
      expect(snapshot(world)).toEqual(before);

      const event = world.events.find((one) => one.type === "pod");
      if (event?.type !== "pod") throw new Error("no pod event");
      expect(event).toMatchObject({ zoneId: "home", x: 3.5, y: 2.5 });
      seen.set(event.outcome, (seen.get(event.outcome) ?? 0) + 1);

      // Whatever happened, every drop still has ground under it.
      for (const drop of world.zone.drops) {
        const column = [...Array(16).keys()].some(
          (z) => blockAt(world.zone.grid, Math.floor(drop.x), Math.floor(drop.y), z) !== 0,
        );
        expect(column).toBe(true);
      }
      const drop = (id: number) => world.zone.drops.find((one) => one.id === id);
      if (event.outcome === "pod.gust") {
        // Blown two tiles east, or as far as the ground goes.
        expect(drop(1)?.x).toBeGreaterThan(6.4);
        expect(drop(1)?.x).toBeLessThan(7);
        expect(drop(1)?.y).toBe(2.5);
        expect(drop(4)?.y).toBeCloseTo(4.9);
      } else {
        expect(drop(1)).toMatchObject({ x: 5.5, y: 2.5 });
      }
      if (event.outcome === "pod.butterflies") {
        expect(world.entity(3, 2, 9)?.state.growable?.stage).toBe((stage ?? 0) + 1);
        expect(world.entity(4, 2, 9)?.state.growable?.stage).toBe(2);
      }
      if (event.outcome === "pod.seed_shower") {
        const seeds = world.zone.drops.filter((one) => one.stack.item.endsWith("_seeds"));
        const count = seeds.reduce((sum, one) => sum + one.stack.count, 0);
        expect(count).toBeGreaterThanOrEqual(6);
        expect(count).toBeLessThanOrEqual(10);
      }
    }
    // Sixty pods are enough to meet all of them.
    // This world has not bloomed, so the fruit saplings of v0.3 stay out.
    const open = content.podOutcomes.filter((def) => def.minBloom === 0);
    expect([...seen.keys()].sort()).toEqual(open.map((def) => def.id).sort());
    expect(seen.get("pod.seed_shower")).toBeGreaterThan(seen.get("pod.gust") ?? 0);
  });

  test("a Land Seed is not opened like a pod", () => {
    const world = World.of([FARM]).join("a", 3.5, 2.5, stacks("item.land_seed"));
    expect(world.act("a", { type: "useItem", slot: 0 })).toBe("wrong_target");
    expect(world.has("a", "item.land_seed")).toBe(1);
  });
});

describe("the fine satchel (5.7)", () => {
  const SEED_SPECIES = content.species.filter((species) => species.kind !== "tree");

  function open(harvested: string[], seed: number): string[] {
    const world = World.of([FARM], [], { seed }).join(
      "a",
      3.5,
      2.5,
      stacks("item.satchel_fine", 20),
    );
    world.state = { ...world.state, seen: { harvested } };
    for (let i = 0; i < 20; i++) world.act("a", { type: "useItem", slot: 0 });
    return world
      .player("a")
      .inventory.flatMap((stack) => (stack?.item.endsWith("_seeds") ? [stack.item] : []));
  }

  test("gives seeds only of what the world has not harvested yet", () => {
    const all = SEED_SPECIES.map((species) => species.id);
    const got = new Set<string>();
    for (let seed = 1; seed <= 5; seed++) {
      for (const item of open(
        all.filter((id) => id !== "species.poppy"),
        seed,
      ))
        got.add(item);
    }
    expect([...got]).toEqual(["item.poppy_seeds"]);
    // A world that has grown everything gets the other things.
    for (let seed = 1; seed <= 5; seed++) expect(open(all, seed)).toEqual([]);
    // A new world can get any of them.
    const fresh = new Set<string>();
    for (let seed = 1; seed <= 10; seed++) for (const item of open([], seed)) fresh.add(item);
    expect(fresh.size).toBeGreaterThan(3);
  });
});

import { balance, content } from "@azalea/content";
import { describe, expect, test } from "vitest";
import { HOME, World, defs } from "../testing/game";
import type { Box } from "../testing/zones";
import type { ItemStack, TileEntity } from "../world/tileEntities";
import { canopyCapstonesDone } from "./buds";
import { Draft } from "./draft";
import { plotCap } from "./plots";
import type { GameEvent } from "./state";

/**
 * Stage G, the capstones and the bud (docs/28-milestone-v0.7-spec.md, 5.13,
 * 6.10, D-241, D-270): the Thaum Core's infusion and the Aspectry chapter's
 * capstone (acceptance 331), and Canopy's first bud (acceptance 332).
 */

const Z = 9;
const SEC = 20;
const ALTAR = { x: 6, y: 4, z: Z } as const;
const PEDESTALS = [
  { x: 5, y: 4, z: Z },
  { x: 7, y: 4, z: Z },
  { x: 6, y: 5, z: Z },
] as const;
const GROUND: Box = { block: "block.grass", from: [0, 0, 8], to: [14, 10, 8] };
const CORE = "recipe.ritual_thaum_core";
const CAPSTONES = [
  "quest.canopy.heart_of_the_storm",
  "quest.canopy.the_ore_line",
  "quest.canopy.the_verdant_conclave",
  "quest.canopy.the_thaum_core",
] as const;
const one = (item: string, count = 1): ItemStack => ({ item, count });

type At = { readonly x: number; readonly y: number; readonly z: number };

/** Twelve jars along the north of the circle, all within reach of the altar. */
const ASPECTS = content.aspects.map((aspect) => aspect.id);
const JARS: readonly At[] = ASPECTS.map((_, i) =>
  i < 11 ? { x: 1 + i, y: 2, z: Z } : { x: 6, y: 1, z: Z },
);

function put(world: World, at: At, entity: TileEntity): void {
  const tileEntities = new Map(world.zone.tileEntities);
  tileEntities.set(`${at.x},${at.y},${at.z}`, entity);
  world.state = {
    ...world.state,
    zones: { ...world.state.zones, [HOME]: { ...world.zone, tileEntities } },
  };
}

function setState(world: World, at: At, change: Partial<TileEntity["state"]>): void {
  const entity = world.entity(at.x, at.y, at.z);
  if (!entity) throw new Error(`nothing at ${at.x},${at.y}`);
  put(world, at, { ...entity, state: { ...entity.state, ...change } });
}

const lay = (world: World, at: At, stack: ItemStack | null) =>
  setState(world, at, { container: { slots: [stack] } });
const slot = (world: World, at: At) => world.entity(at.x, at.y, at.z)?.state.container?.slots[0];

function circle(): World {
  const world = World.of(
    [GROUND],
    [
      { def: "te.ritual_altar", at: [ALTAR.x, ALTAR.y, Z] as const },
      ...PEDESTALS.map((at) => ({ def: "te.pedestal", at: [at.x, at.y, Z] as const })),
      ...JARS.map((at) => ({ def: "te.aspect_jar", at: [at.x, at.y, Z] as const })),
    ],
    { hour: 10 },
  );
  world.state = {
    ...world.state,
    blooms: 3,
    flags: { "bloom.1": true, "bloom.2": true, "bloom.3": true },
  };
  world.join("a", 6.5, 6.5);
  const known = ["research.first_steps", "research.infusion", "research.thaumium"];
  world.patch("a", { research: { points: {}, known, scanned: [] } });
  ASPECTS.forEach((aspect, i) => {
    const at = JARS[i];
    if (at) setState(world, at, { jar: { aspect, count: 1 } });
  });
  lay(world, ALTAR, one("item.thaumium_ingot"));
  return world;
}

const begin = (world: World) => world.act("a", { type: "ritual", ...ALTAR, ritual: CORE });

describe("the Thaum Core (acceptance 331)", () => {
  test("331: its infusion needs the Loose Thread and the verdant ingot, and takes nothing while it lacks them", () => {
    const world = circle();
    lay(world, PEDESTALS[0], one("item.tenders_ink"));
    lay(world, PEDESTALS[1], one("item.verdant_ingot"));
    expect(begin(world)).toBe("missing");
    expect(slot(world, ALTAR)).toEqual(one("item.thaumium_ingot"));
    expect(world.entity(JARS[0]?.x ?? 0, 2, Z)?.state.jar?.count).toBe(1);
    lay(world, PEDESTALS[1], null);
    lay(world, PEDESTALS[2], one("item.loose_thread"));
    expect(begin(world)).toBe("missing");
  });

  test("331: with all four and a phial of every aspect it makes the Thaum Core", () => {
    const world = circle();
    lay(world, PEDESTALS[0], one("item.tenders_ink"));
    lay(world, PEDESTALS[1], one("item.verdant_ingot"));
    lay(world, PEDESTALS[2], one("item.loose_thread"));
    expect(begin(world)).toBeUndefined();
    // One phial from each of the twelve jars, so every jar is empty.
    for (const at of JARS) expect(world.entity(at.x, at.y, at.z)?.state.jar).toBeUndefined();
    // Instability 8, less the mirrored pair west and east of the altar.
    expect(world.entity(ALTAR.x, ALTAR.y, Z)?.state.ritual?.instability).toBe(7);
    world.tick(SEC * 120);
    expect(world.entity(ALTAR.x, ALTAR.y, Z)?.state.ritual).toBeUndefined();
    expect(slot(world, ALTAR)).toEqual(one("item.thaum_core"));
    expect(world.state.counters[`rituals:${CORE}`]).toBe(1);
  });

  test("331: the Aspectry chapter's capstone counts the Thaum Core with the Unraveled soothed", () => {
    const quest = defs.quest("quest.canopy.the_thaum_core");
    expect(quest?.capstone).toBe(true);
    expect(quest?.objectives).toEqual([
      { count: `rituals:${CORE}`, atLeast: 1 },
      { count: "soothed:creature.unraveled", atLeast: 1 },
    ]);
    const world = circle();
    world.state = { ...world.state, counters: { [`rituals:${CORE}`]: 1 } };
    world.tick(1);
    expect(world.state.quests["quest.canopy.the_thaum_core"]).toBeUndefined();
  });
});

describe("Canopy's first bud (acceptance 332)", () => {
  const DAY = balance.time.hoursPerDay * balance.time.ticksPerHour;
  const buds = (world: World) =>
    world.events.filter(
      (event): event is Extract<GameEvent, { type: "bud" }> => event.type === "bud",
    );

  function canopy(done: readonly string[]): World {
    const world = World.starter();
    world.join("ada", 2.5, 4.5);
    world.state = {
      ...world.state,
      blooms: 3,
      flags: { ...world.state.flags, "bloom.1": true, "bloom.2": true, "bloom.3": true },
      quests: Object.fromEntries(done.map((id) => [id, { doneOnDay: 1 }])),
    };
    return world;
  }

  function dawn(world: World): void {
    world.step({ type: "setClock", day: world.state.clock.day, tickOfDay: DAY - 1 });
    world.tick(1);
  }

  test("332: the Canopy tab has its chapter capstones, one a chapter", () => {
    const closing = defs.quests.filter((quest) => quest.tab === "canopy" && quest.capstone);
    // v0.7's four, v0.8's three Life capstones (5.17, D-311) and v0.9's two (D-366): nine, past
    // the second bud's eight.
    expect(closing.map((quest) => quest.id).sort()).toEqual(
      [
        ...CAPSTONES,
        "quest.canopy.the_perfect_herd",
        "quest.canopy.a_skysilver_harvest",
        "quest.canopy.a_five_star_town",
        "quest.canopy.the_radiant_font",
        "quest.canopy.the_woven_sky",
      ].sort(),
    );
    expect(closing.length).toBeGreaterThanOrEqual(balance.buds.chapters[1] ?? 0);
    expect(new Set(closing.map((quest) => quest.chapter)).size).toBe(closing.length);
  });

  test("332: three capstones done open nothing at dawn", () => {
    const world = canopy(CAPSTONES.slice(0, 3));
    dawn(world);
    expect(world.state.buds).toBeUndefined();
    expect(buds(world)).toEqual([]);
  });

  test("332: the 6:00 after the fourth capstone opens the bud once, with the plot cap 4 more", () => {
    const world = canopy(CAPSTONES);
    const draft = new Draft(world.state, world.ctx, world.state.tick);
    expect(canopyCapstonesDone(draft)).toBe(4);
    const capBefore = plotCap(draft);
    // Not before the morning.
    world.tick(5);
    expect(world.state.buds).toBeUndefined();
    dawn(world);
    expect(world.state.buds).toBe(1);
    expect(world.state.counters["buds"]).toBe(1);
    expect(buds(world)).toEqual([{ type: "bud", count: 1 }]);
    const after = new Draft(world.state, world.ctx, world.state.tick);
    expect(plotCap(after)).toBe(capBefore + balance.buds.plotCap);
    // The bud's quest completes, and each member claims its radiant satchel once.
    world.tick(1);
    expect(world.state.quests["quest.canopy.the_first_bud"]).toBeDefined();
    expect(world.act("ada", { type: "claimQuest", questId: "quest.canopy.the_first_bud" })).toBe(
      undefined,
    );
    expect(world.has("ada", "item.satchel_radiant")).toBe(1);
    expect(world.act("ada", { type: "claimQuest", questId: "quest.canopy.the_first_bud" })).toBe(
      "already_claimed",
    );
    // Once: another dawn with the same four opens nothing more.
    dawn(world);
    expect(world.state.buds).toBe(1);
    expect(buds(world)).toHaveLength(1);
  });
});

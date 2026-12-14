import { balance } from "@azalea/content";
import { describe, expect, test } from "vitest";
import { World, defs } from "../testing/game";
import { budTemper } from "./combat";
import { settleAlmanac } from "./almanac";
import { Draft } from "./draft";
import { plotCap } from "./plots";
import type { GameEvent } from "./state";

/**
 * Stage G of v0.9 (docs/30-milestone-v0.9-spec.md, 5.11, call 41, D-366):
 * the Heartcraft and the Stargazing and Spellweaving chapters with their
 * capstones, the golem quests after the Thaum Core (acceptance 400), and the
 * second bud (acceptance 401).
 */

const DAY = balance.time.hoursPerDay * balance.time.ticksPerHour;
const quest = (key: string) => defs.quests.find((one) => one.id === `quest.canopy.${key}`);
const EIGHT = [
  "quest.canopy.heart_of_the_storm",
  "quest.canopy.the_ore_line",
  "quest.canopy.the_verdant_conclave",
  "quest.canopy.the_thaum_core",
  "quest.canopy.the_perfect_herd",
  "quest.canopy.a_skysilver_harvest",
  "quest.canopy.a_five_star_town",
  "quest.canopy.the_radiant_font",
] as const;

function canopy(done: readonly string[], buds = 0, counters: Record<string, number> = {}): World {
  const world = World.starter();
  world.join("ada", 2.5, 4.5);
  world.state = {
    ...world.state,
    blooms: 3,
    ...(buds > 0 ? { buds } : {}),
    counters: { ...world.state.counters, ...(buds > 0 ? { buds } : {}), ...counters },
    flags: { ...world.state.flags, "bloom.1": true, "bloom.2": true, "bloom.3": true },
    quests: Object.fromEntries(done.map((id) => [id, { doneOnDay: 1 }])),
  };
  return world;
}

function dawn(world: World): void {
  world.step({ type: "setClock", day: world.state.clock.day, tickOfDay: DAY - 1 });
  world.tick(1);
}

describe("v0.9's Canopy chapters (acceptance 400)", () => {
  test("400: Heartcraft ends on the Font at tier 5, and every quest before it leads there", () => {
    const heart = defs.quests.filter((one) => one.chapter === "heartcraft");
    expect(heart.length).toBeGreaterThanOrEqual(12);
    const capstone = heart.filter((one) => one.capstone);
    expect(capstone.map((one) => one.id)).toEqual(["quest.canopy.the_radiant_font"]);
    expect(capstone[0]?.objectives).toEqual([{ count: "font_tier", atLeast: 5 }]);
  });

  test("400: Stargazing and Spellweaving ends on 6 perks and a spell of 10 glyphs on a tier 3 focus", () => {
    const stars = defs.quests.filter((one) => one.chapter === "stargazing");
    expect(stars.length).toBeGreaterThanOrEqual(14);
    const capstone = stars.filter((one) => one.capstone);
    expect(capstone.map((one) => one.id)).toEqual(["quest.canopy.the_woven_sky"]);
    expect(capstone[0]?.objectives).toEqual([
      { count: "perks", atLeast: 6 },
      { count: "long_spells:item.focus_archmage", atLeast: 1 },
    ]);
  });

  test("400: the golem quests join the Aspectry chapter after the Thaum Core", () => {
    const first = quest("a_golem");
    expect(first?.chapter).toBe("aspectry");
    expect(first?.needs).toEqual(["quest.canopy.the_thaum_core"]);
    const golems = defs.quests.filter(
      (one) => one.chapter === "aspectry" && one.id.includes("golem"),
    );
    expect(golems.every((one) => !one.capstone)).toBe(true);
    expect(quest("a_golem_crew")?.objectives).toEqual([{ count: "golems", atLeast: 6 }]);
  });

  test("400: the Font at tier 5 completes the capstone once the rings before it are done", () => {
    const before = defs.quests
      .filter((one) => one.chapter === "heartcraft" && !one.capstone)
      .map((one) => one.id);
    const world = canopy(["quest.canopy.the_first_bud", ...before], 1, { font_tier: 3 });
    const draft = new Draft(world.state, world.ctx, world.state.tick);
    // A Font read at tier 4 counts up to 4: not yet.
    draft.tally("font_tier", 1);
    settleAlmanac(draft);
    expect(draft.quests["quest.canopy.the_radiant_font"]).toBeUndefined();
    // At tier 5 the capstone is done.
    draft.tally("font_tier", 1);
    settleAlmanac(draft);
    expect(draft.quests["quest.canopy.the_radiant_font"]).toBeDefined();
  });
});

describe("the second bud (acceptance 401)", () => {
  const buds = (world: World) =>
    world.events.filter(
      (event): event is Extract<GameEvent, { type: "bud" }> => event.type === "bud",
    );

  test("401: seven capstones and one bud open nothing more at dawn", () => {
    const world = canopy(EIGHT.slice(0, 7), 1);
    dawn(world);
    expect(world.state.buds).toBe(1);
    expect(buds(world)).toEqual([]);
  });

  test("401: the 6:00 after the eighth grows home to 120, raises the plot cap and tempers every slot", () => {
    const world = canopy(["quest.canopy.the_first_bud", ...EIGHT], 1);
    const draft = new Draft(world.state, world.ctx, world.state.tick);
    const capBefore = plotCap(draft);
    expect(budTemper(draft)).toBe(0);
    dawn(world);
    expect(world.state.buds).toBe(2);
    expect(buds(world)).toEqual([{ type: "bud", count: 2 }]);
    const home = world.state.zones["home"];
    expect(home?.bounds).toEqual(balance.buds.home[2]);
    expect((home?.bounds.maxX ?? 0) - (home?.bounds.minX ?? 0) + 1).toBe(120);
    const after = new Draft(world.state, world.ctx, world.state.tick);
    expect(plotCap(after)).toBe(capBefore + balance.buds.plotCap);
    expect(budTemper(after)).toBe(1);
    expect(world.events.some((event) => event.type === "zoneGrew")).toBe(true);
    // The bud's quest completes, sets the flag that opens Starfall, and gives its satchel.
    world.tick(1);
    expect(world.state.quests["quest.canopy.the_second_bud"]).toBeDefined();
    expect(world.act("ada", { type: "claimQuest", questId: "quest.canopy.the_second_bud" })).toBe(
      undefined,
    );
    expect(world.has("ada", "item.satchel_radiant")).toBe(1);
    expect(world.state.flags["bud.2"]).toBe(true);
  });
});

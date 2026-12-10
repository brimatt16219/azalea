import { balance, solvePuzzle, type Placement } from "@azalea/content";
import { describe, expect, test } from "vitest";
import { defs, stacks, World } from "../testing/game";
import { BIG_LAWN } from "../testing/house";
import { objectivesHold } from "./almanac";
import { Draft } from "./draft";
import { conditionHolds } from "./skills";
import {
  aspectMap,
  puzzleOf,
  researchCost,
  researchHint,
  researchOf,
  tradePoints,
} from "./research";
import type { GameEvent, Player } from "./state";

/**
 * Aspectry's research (docs/28-milestone-v0.7-spec.md, 5.6 and 6.5, D-236,
 * D-255), acceptance 316, 317, 319 and 320. Test 315 (every thing has
 * aspects, every puzzle solvable) is in content's v07.test.ts.
 */

const DESK = { def: "te.research_desk", at: [4, 1, 9] as const };
const LENS = "item.lens_of_inquiry";
const ENTRY = "research.first_steps";

function atDesk(items = stacks(LENS, 1)): World {
  const world = World.of([BIG_LAWN], [DESK], { hour: 12 });
  world.state = {
    ...world.state,
    blooms: 3,
    flags: { "bloom.1": true, "bloom.2": true, "bloom.3": true },
  };
  world.join("ada", 2.5, 2.5, items);
  return world;
}

const scanAt = (world: World, x: number, y: number, z: number, who = "ada") =>
  world.act(who, { type: "interact", verb: "scan", x, y, z });

const research = (world: World, who = "ada") => researchOf(world.player(who));

const of = <T extends GameEvent["type"]>(world: World, type: T) =>
  world.events.filter((event): event is Extract<GameEvent, { type: T }> => event.type === type);

/** A layout that solves the entry's puzzle for a character. */
function solution(world: World, entry: string, who = "ada"): Placement[] {
  const def = defs.research(entry);
  if (!def) throw new Error(`no ${entry}`);
  const draft = new Draft(world.state, world.ctx, world.state.tick);
  const found = solvePuzzle(puzzleOf(draft, def, who), aspectMap(defs));
  if (!found) throw new Error("unsolvable");
  return found;
}

/** Enough points of every aspect for anything. */
function rich(world: World, who = "ada"): void {
  const points = Object.fromEntries(defs.aspects.map((one) => [one.id, 200]));
  world.patch(who, { research: { ...research(world, who), points } });
}

const solve = (world: World, placements: readonly Placement[], who = "ada") =>
  world.act(who, { type: "research", entry: ENTRY, x: 4, y: 1, z: 9, placements });

describe("scanning (acceptance 316)", () => {
  test("316: a first scan gives its points once per character; a second answers already_known", () => {
    const world = atDesk();
    const grass = defs.aspectsOf("block.grass");
    expect(grass.length).toBeGreaterThan(0);
    expect(scanAt(world, 6, 2, 8)).toBeUndefined();
    const per = balance.research.pointsPerAspect;
    for (const one of grass) expect(research(world).points[one.aspect]).toBe(one.amount * per);
    expect(research(world).scanned).toEqual(["block.grass"]);
    expect(world.state.counters["scanned"]).toBe(1);
    expect(of(world, "research")).toHaveLength(1);
    // The same kind of thing, anywhere, is known already.
    expect(scanAt(world, 7, 3, 8)).toBe("already_known");
    expect(world.state.counters["scanned"]).toBe(1);
    // A friend scans it for their own points.
    world.join("bo", 3.5, 2.5, stacks(LENS, 1));
    expect(scanAt(world, 6, 2, 8, "bo")).toBeUndefined();
    expect(research(world, "bo").scanned).toEqual(["block.grass"]);
  });

  test("316: a lens reads past the hand, and only a lens scans", () => {
    const world = atDesk();
    expect(scanAt(world, 7, 2, 8)).toBeUndefined();
    expect(scanAt(world, 2, 2 + balance.research.lensReach + 2, 8)).toBe("too_far");
    const bare = atDesk([]);
    expect(scanAt(bare, 3, 2, 8)).toBe("not_allowed");
  });

  test("316: the scrying lens reads twice as far", () => {
    const world = atDesk(stacks("item.scrying_lens", 1));
    expect(scanAt(world, 2, 2 + 9, 8)).toBeUndefined();
  });

  test("316: a piece standing on a cell is what a scan there reads", () => {
    const world = atDesk();
    expect(scanAt(world, 4, 1, 9)).toBeUndefined();
    expect(research(world).scanned).toEqual(["te.research_desk"]);
  });
});

describe("the Research Desk (acceptance 317)", () => {
  test("317: asking for an entry sends its puzzle, the same every time for a character", () => {
    const world = atDesk();
    expect(world.act("ada", { type: "research", entry: ENTRY, x: 4, y: 1, z: 9 })).toBeUndefined();
    const first = of(world, "researchPuzzle")[0]?.puzzle;
    expect(first?.ends.length).toBeGreaterThanOrEqual(2);
    world.events.length = 0;
    world.act("ada", { type: "research", entry: ENTRY, x: 4, y: 1, z: 9 });
    expect(of(world, "researchPuzzle")[0]?.puzzle).toEqual(first);
  });

  test("317: a layout that joins the ends is accepted and spends its points", () => {
    const world = atDesk();
    rich(world);
    const placements = solution(world, ENTRY);
    const def = defs.research(ENTRY);
    if (!def) throw new Error("no entry");
    const cost = researchCost(def, placements, 1);
    expect(solve(world, placements)).toBeUndefined();
    expect(research(world).known).toEqual([ENTRY]);
    for (const [aspect, n] of Object.entries(cost)) {
      expect(research(world).points[aspect]).toBe(200 - n);
    }
    expect(world.state.counters["researched"]).toBe(1);
    expect(solve(world, placements)).toBe("already_known");
  });

  test("317: a wrong layout spends nothing", () => {
    const world = atDesk();
    rich(world);
    const before = research(world).points;
    expect(solve(world, solution(world, ENTRY).slice(1))).toBe("wrong");
    expect(research(world).points).toEqual(before);
    expect(research(world).known).toEqual([]);
  });

  test("317: short of points is refused, and an entry waits for what it needs", () => {
    const world = atDesk();
    expect(solve(world, solution(world, ENTRY))).toBe("no_points");
    rich(world);
    const infusion = defs.research("research.infusion");
    expect(infusion?.needs.length).toBeGreaterThan(0);
    expect(
      world.act("ada", {
        type: "research",
        entry: "research.infusion",
        x: 4,
        y: 1,
        z: 9,
        placements: solution(world, "research.infusion"),
      }),
    ).toBe("locked");
  });

  test("317: the Arcanist's study makes an entry cost less", () => {
    const def = defs.research(ENTRY);
    if (!def) throw new Error("no entry");
    const plain = researchCost(def, [], 1);
    const study = researchCost(def, [], 0.8);
    const sum = (cost: Record<string, number>) => Object.values(cost).reduce((a, b) => a + b, 0);
    expect(sum(study)).toBeLessThanOrEqual(sum(plain));
  });
});

describe("Shared Notes (acceptance 319)", () => {
  function knowing(): World {
    const world = atDesk([
      ...stacks(LENS, 1),
      ...stacks("item.paper", 2),
      ...stacks("item.ink", 2),
    ]);
    rich(world);
    solve(world, solution(world, ENTRY));
    return world;
  }
  const noteSlot = (player: Player) =>
    player.inventory.findIndex((one) => one?.item === "item.shared_note");

  test("319: a known entry is copied into a note for paper and ink", () => {
    const world = knowing();
    const copy = { type: "research", entry: ENTRY, x: 4, y: 1, z: 9, note: true } as const;
    expect(world.act("ada", copy)).toBeUndefined();
    expect(world.has("ada", "item.paper")).toBe(1);
    expect(world.has("ada", "item.ink")).toBe(1);
    const note = world.player("ada").inventory[noteSlot(world.player("ada"))];
    expect(note?.inst).toEqual({ note: ENTRY });
    // An entry not known cannot be copied.
    expect(world.act("ada", { ...copy, entry: "research.aspect_lore" })).toBe("locked");
  });

  test("319: a Shared Note teaches its entry to whoever reads it, and is kept", () => {
    const world = knowing();
    world.act("ada", { type: "research", entry: ENTRY, x: 4, y: 1, z: 9, note: true });
    const note = world.player("ada").inventory[noteSlot(world.player("ada"))];
    if (!note) throw new Error("no note");
    world.join("bo", 3.5, 2.5, [note]);
    const slot = noteSlot(world.player("bo"));
    expect(world.act("bo", { type: "useItem", slot })).toBeUndefined();
    expect(research(world, "bo").known).toEqual([ENTRY]);
    expect(world.has("bo", "item.shared_note")).toBe(1);
    expect(world.state.counters["notes_read"]).toBe(1);
    expect(world.act("bo", { type: "useItem", slot })).toBe("already_known");
  });

  test("319: the research condition holds for a character who knows the entry", () => {
    const world = knowing();
    world.join("bo", 3.5, 2.5, []);
    const draft = new Draft(world.state, world.ctx, world.state.tick);
    expect(conditionHolds(draft, { research: ENTRY }, world.player("ada"))).toBe(true);
    expect(conditionHolds(draft, { research: ENTRY }, world.player("bo"))).toBe(false);
  });
});

describe("Quill (acceptance 320)", () => {
  test("320: Quill arrives once 10 things have been scanned", () => {
    const quill = defs.villager("villager.quill");
    if (!quill) throw new Error("no Quill");
    const world = atDesk();
    const holds = () =>
      objectivesHold(new Draft(world.state, world.ctx, world.state.tick), quill.arrival);
    world.state = { ...world.state, counters: { ...world.state.counters, scanned: 9 } };
    expect(holds()).toBe(false);
    world.state = { ...world.state, counters: { ...world.state.counters, scanned: 10 } };
    expect(holds()).toBe(true);
  });
});

describe("Quill's services (5.1)", () => {
  test("trade points: two of one aspect for one of another", () => {
    const world = atDesk();
    world.patch("ada", { research: { points: { "aspect.stone": 3 }, known: [], scanned: [] } });
    const draft = new Draft(world.state, world.ctx, world.state.tick);
    const trade = { from: "aspect.stone", to: "aspect.light" };
    expect(tradePoints(draft, world.player("ada"), trade)).toBeUndefined();
    const after = draft.player("ada");
    expect(after?.research?.points).toEqual({ "aspect.stone": 1, "aspect.light": 1 });
    if (!after) throw new Error("no player");
    expect(tradePoints(draft, after, trade)).toBe("no_points");
  });

  test("a hint is one right hex of the puzzle", () => {
    const world = atDesk();
    const draft = new Draft(world.state, world.ctx, world.state.tick);
    expect(researchHint(draft, world.player("ada"), ENTRY)).toBeUndefined();
    const told = draft.out.find((event) => event.type === "researchPuzzle");
    expect(told?.type === "researchPuzzle" && told.hint).toBeTruthy();
  });
});

describe("Arcana for the callings that earn it (D-272)", () => {
  const ARCANIST = "calling.arcanist";
  const HEARTWRIGHT = "calling.heartwright";
  const callingXp = (world: World, calling: string) =>
    world.player("ada").callings?.ranks[calling]?.xp ?? 0;
  const active = (world: World, calling: string) =>
    world.patch("ada", { callings: { active: calling, ranks: { [calling]: { rank: 1, xp: 0 } } } });

  test("a scan and an entry are Aspectry: the Arcanist earns them", () => {
    const world = atDesk();
    active(world, ARCANIST);
    expect(scanAt(world, 4, 1, 9)).toBeUndefined();
    expect(callingXp(world, ARCANIST)).toBe(balance.research.scanXp);
  });

  test("the Heartwright, who earns Arcana from rituals, earns nothing from a scan", () => {
    const world = atDesk();
    active(world, HEARTWRIGHT);
    expect(scanAt(world, 4, 1, 9)).toBeUndefined();
    expect(callingXp(world, HEARTWRIGHT)).toBe(0);
    expect(world.player("ada").skills["skill.arcana"]?.xp).toBe(balance.research.scanXp);
  });
});

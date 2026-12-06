import { balance } from "@azalea/content";
import type { ClientMessage, ItemStack } from "@azalea/protocol";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { createSeq, createSnapshotFeed, type WorldLink } from "../net/WorldLink";
import { homeMirror } from "../testing/world";
import { needText, previewMix } from "../ui/cooking";
import { plainDishName, stackLabel } from "../ui/quality";
import { createPlayStore } from "./play";

/**
 * The kitchen on the client (docs/24-milestone-v0.3-spec.md, 11.4): the
 * cooking screen, what a mix will make, the cookbook and the food journal.
 */

const POT = { x: 3, y: 3, z: 9 };
const one = (item: string, count = 1): ItemStack => ({ item, count });

function setup() {
  const mirror = homeMirror();
  const feed = createSnapshotFeed();
  const sent: ClientMessage[] = [];
  const link: WorldLink = {
    mirror,
    sessionId: "s1",
    send: (message) => sent.push(message),
    nextSeq: createSeq(),
    snapshot: feed.snapshot,
    onSnapshot: feed.onSnapshot,
    rttMs: () => 0,
  };
  const store = createPlayStore();
  store.getState().attach(link);
  const pot = (doneAtTick: number | null = null) =>
    mirror.apply({
      type: "tileEntityDelta",
      payload: {
        zoneId: "home",
        changes: [{ def: "te.pot", ...POT, state: { cooking: { doneAtTick } } }],
      },
    });
  return { mirror, sent, store, pot, state: () => store.getState() };
}

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
});

describe("the cooking screen (11.4)", () => {
  test("a cooking station opens its own screen, and Cook names the station", () => {
    const { mirror, sent, pot, state } = setup();
    pot();
    mirror.apply({ type: "containerOpen", payload: { ...POT, slots: Array(5).fill(null) } });
    expect(state().panel).toEqual({ kind: "cook" });
    state().cook();
    expect(sent.at(-1)).toEqual({ type: "cook", payload: { seq: 1, ...POT } });
    state().close();
    expect(sent.at(-1)).toEqual({ type: "containerClose", payload: {} });
    expect(state().panel).toBeNull();
  });

  test("a kitchen's offer arrives after the station opens, and cooking from it names the recipe", () => {
    const { mirror, sent, pot, state } = setup();
    pot();
    mirror.apply({ type: "containerOpen", payload: { ...POT, slots: Array(5).fill(null) } });
    const offer = {
      ...POT,
      can: [{ recipeId: "cook.turnip_soup", missing: [{ item: "item.water_cup" }] }],
    };
    mirror.apply({ type: "kitchen", payload: offer });
    expect(state().kitchen).toEqual(offer);
    state().kitchenCook("cook.turnip_soup");
    expect(sent.at(-1)).toEqual({
      type: "kitchenCook",
      payload: { seq: 1, ...POT, recipeId: "cook.turnip_soup" },
    });
    // Closing forgets it.
    mirror.apply({ type: "containerClosed", payload: POT });
    expect(state().kitchen).toBeNull();
  });

  test("the pot at work shows its bar until the dish is done", () => {
    const { mirror, pot, state } = setup();
    pot();
    mirror.apply({ type: "containerOpen", payload: { ...POT, slots: Array(5).fill(null) } });
    expect(state().cooking).toBeNull();
    pot(600);
    expect(state().cooking).toMatchObject({ doneAtTick: 600 });
    pot(null);
    expect(state().cooking).toBeNull();
  });

  test("what a mix will make: a known dish, something new, or a plain dish by name", () => {
    const pot = (items: string[], cookbook: string[] = []) =>
      previewMix(
        items.map((item) => one(item)),
        "station.pot",
        "item.plain_soup",
        cookbook,
      );
    expect(pot([])).toEqual({ kind: "empty" });
    expect(pot(["item.twig"])).toEqual({ kind: "notFood" });
    expect(pot(["item.turnip", "item.water_cup"])).toEqual({
      kind: "named",
      dish: "item.turnip_soup",
      known: false,
    });
    expect(pot(["item.turnip", "item.water_cup"], ["item.turnip_soup"])).toMatchObject({
      known: true,
    });
    expect(pot(["item.bean", "item.potato"])).toEqual({
      kind: "plain",
      dish: "item.plain_soup",
      name: "Potato and beans soup",
    });
  });

  test("needs read as words, and a plain dish carries its name and stars", () => {
    expect(needText({ item: "item.onion" })).toBe("Onion");
    expect(needText({ group: "veg" })).toBe("any vegetable");
    expect(needText({ tag: "berry" })).toBe("any berry");
    expect(plainDishName("item.plain_salad", ["item.turnip"])).toBe("Turnip salad");
    const dish = { stars: 2 as const, energy: 10, buffs: [], from: ["item.potato", "item.bean"] };
    expect(stackLabel({ item: "item.plain_soup", count: 1, inst: { dish } })).toBe(
      "Potato and beans soup, 2 of 3 stars",
    );
  });
});

describe("the cookbook, the journal and buffs (6.1, 6.7)", () => {
  test("a new dish joins the cookbook with a line, and a first taste joins the journal", () => {
    const { mirror, state } = setup();
    expect(state().cookbook).toEqual([]);
    mirror.apply({
      type: "event",
      payload: { kind: "dish", data: { dish: "item.turnip_soup", discovered: true } },
    });
    expect(state().cookbook).toEqual(["item.turnip_soup"]);
    expect(state().toasts.at(-1)).toMatchObject({ key: "ui.toast.dishFound" });
    // Cooking it again is nothing new.
    mirror.apply({
      type: "event",
      payload: { kind: "dish", data: { dish: "item.turnip_soup", discovered: false } },
    });
    expect(state().cookbook).toEqual(["item.turnip_soup"]);

    mirror.apply({
      type: "event",
      payload: { kind: "journal", data: { dish: "item.turnip_soup" } },
    });
    expect(state().journal).toEqual(["item.turnip_soup"]);
    mirror.apply({ type: "event", payload: { kind: "varietyHeart", data: { hearts: 1 } } });
    expect(state().toasts.at(-1)).toMatchObject({ key: "ui.toast.varietyHeart" });
  });

  test("buffs follow the host's word", () => {
    const { mirror, state } = setup();
    const untilTick = balance.cooking.buffSec * 20;
    mirror.apply({
      type: "modifierDelta",
      payload: {
        added: [{ id: "modifier.dish.turnip_soup", untilTick, from: "meal" }],
        removed: [],
      },
    });
    expect(state().modifiers).toEqual([
      { id: "modifier.dish.turnip_soup", untilTick, from: "meal" },
    ]);
  });
});

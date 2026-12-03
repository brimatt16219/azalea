import { INVENTORY_SLOTS, type ClientMessage, type ItemStack } from "@azalea/protocol";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { rejectKey } from "../errors";
import { createSeq, createSnapshotFeed, type WorldLink } from "../net/WorldLink";
import { homeMirror } from "../testing/world";
import { bagOrder } from "../ui/bagOrder";
import { craftable, sortedRecipes } from "../ui/recipes";
import { lookups } from "../net/WorldMirror";
import { createPlayStore } from "./play";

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
  };
  const store = createPlayStore();
  store.getState().attach(link);
  const give = (slot: number, stack: ItemStack | null) =>
    mirror.apply({
      type: "inventoryDelta",
      payload: { container: "inv", slots: [{ slot, stack }] },
    });
  return { mirror, feed, sent, store, give, state: () => store.getState() };
}

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
});

describe("the play store (11.4)", () => {
  test("follows the bag of the mirror", () => {
    const { give, state } = setup();
    expect(state().active).toBe(true);
    expect(state().inventory).toHaveLength(INVENTORY_SLOTS);
    give(0, { item: "item.heartwood_log", count: 2 });
    expect(state().inventory[0]).toEqual({ item: "item.heartwood_log", count: 2 });
  });

  test("picking a hotbar slot shows at once and tells the host", () => {
    const { sent, state } = setup();
    state().select(3);
    expect(state().selected).toBe(3);
    state().select(3);
    state().select(20);
    state().cycle(-1);
    state().cycle(1);
    state().cycle(1);
    expect(sent).toEqual([
      { type: "selectSlot", payload: { slot: 3 } },
      { type: "selectSlot", payload: { slot: 2 } },
      { type: "selectSlot", payload: { slot: 3 } },
      { type: "selectSlot", payload: { slot: 4 } },
    ]);
  });

  test("the hotbar wraps around at both ends", () => {
    const { state } = setup();
    state().cycle(-1);
    expect(state().selected).toBe(8);
    state().cycle(1);
    expect(state().selected).toBe(0);
  });

  test("crafting by hand names no station, at the workbench it names the cell", () => {
    const { sent, state } = setup();
    state().open({ kind: "bag" });
    state().craft("recipe.planks", 1);
    state().open({ kind: "workbench", cell: { x: 3, y: 3, z: 9 } });
    state().craft("recipe.wood_axe", 2);
    state().repair(4);
    expect(sent).toEqual([
      { type: "craft", payload: { seq: 1, recipeId: "recipe.planks", count: 1 } },
      {
        type: "craft",
        payload: { seq: 2, recipeId: "recipe.wood_axe", count: 2, x: 3, y: 3, z: 9 },
      },
      { type: "repair", payload: { seq: 3, slot: 4, x: 3, y: 3, z: 9 } },
    ]);
  });

  test("mending is only asked for at a workbench", () => {
    const { sent, state } = setup();
    state().open({ kind: "bag" });
    state().repair(0);
    expect(sent).toEqual([]);
  });

  test("moving and dropping send whole stacks, and nothing for an empty slot", () => {
    const { sent, give, state } = setup();
    give(9, { item: "item.heartwood_planks", count: 12 });
    state().move({ c: "inv", slot: 9 }, { c: "inv", slot: 0 });
    state().move({ c: "inv", slot: 5 }, { c: "inv", slot: 0 });
    state().drop(9);
    state().drop(5);
    expect(sent).toEqual([
      {
        type: "moveItem",
        payload: { seq: 1, from: { c: "inv", slot: 9 }, to: { c: "inv", slot: 0 }, count: 12 },
      },
      { type: "dropItem", payload: { seq: 2, slot: 9, count: 12 } },
    ]);
  });

  test("the chest screen opens and closes with the host's word", () => {
    const { mirror, sent, state } = setup();
    const slots = Array.from({ length: 18 }, () => null);
    mirror.apply({ type: "containerOpen", payload: { x: 3, y: 3, z: 9, slots } });
    expect(state().panel).toEqual({ kind: "chest" });
    expect(state().container?.slots).toHaveLength(18);

    mirror.apply({
      type: "inventoryDelta",
      payload: {
        container: { x: 3, y: 3, z: 9 },
        slots: [{ slot: 2, stack: { item: "item.dirt", count: 5 } }],
      },
    });
    state().move({ c: "container", slot: 2 }, { c: "inv", slot: -1 });
    expect(sent.at(-1)).toEqual({
      type: "moveItem",
      payload: { seq: 1, from: { c: "container", slot: 2 }, to: { c: "inv", slot: -1 }, count: 5 },
    });

    // Someone broke it, or we walked away: the host closes it for us.
    mirror.apply({ type: "containerClosed", payload: { x: 3, y: 3, z: 9 } });
    expect(state().panel).toBeNull();
  });

  test("closing the chest ourselves tells the host", () => {
    const { mirror, sent, state } = setup();
    const slots = Array.from({ length: 18 }, () => null);
    mirror.apply({ type: "containerOpen", payload: { x: 3, y: 3, z: 9, slots } });
    state().close();
    expect(sent).toEqual([{ type: "containerClose", payload: {} }]);
    expect(state().panel).toBeNull();
  });

  test("pickups of one kind add up in one line, and lines go away", () => {
    const { mirror, state } = setup();
    const pickup = (item: string, count: number) =>
      mirror.apply({ type: "event", payload: { kind: "pickup", data: { item, count } } });
    pickup("item.heartwood_log", 1);
    pickup("item.heartwood_log", 2);
    pickup("item.sapling", 1);
    expect(state().toasts.map((toast) => [toast.item, toast.count])).toEqual([
      ["item.heartwood_log", 3],
      ["item.sapling", 1],
    ]);
    vi.advanceTimersByTime(3100);
    expect(state().toasts).toEqual([]);
  });

  test("a refusal becomes a kind line, except the ones about pace", () => {
    const { mirror, state } = setup();
    mirror.apply({ type: "reject", payload: { seq: 1, reason: "too_fast" } });
    expect(state().toasts).toEqual([]);
    mirror.apply({ type: "reject", payload: { seq: 2, reason: "too_far" } });
    mirror.apply({ type: "reject", payload: { seq: 3, reason: "too_far" } });
    expect(state().toasts.map((toast) => toast.key)).toEqual([rejectKey("too_far")]);
    // Inside a world, "not allowed" is about the thing, not about coming in.
    expect(rejectKey("not_allowed")).toBe("refuse.notAllowed");
  });

  test("chat lines arrive, and what we say is trimmed and sent", () => {
    const { mirror, sent, state } = setup();
    mirror.apply({
      type: "chat",
      payload: { from: { profileId: "p2", name: "Ben" }, text: "hello", ts: 5 },
    });
    expect(state().chat.map((line) => line.text)).toEqual(["hello"]);
    state().say("   ");
    state().say("  hi Ben ");
    expect(sent).toEqual([{ type: "chat", payload: { seq: 1, text: "hi Ben" } }]);
  });

  test("the bar of something being made runs from the tick it began", () => {
    const { mirror, feed, state } = setup();
    feed.push({ tick: 400, players: [], drops: [] });
    const activity = { kind: "craft" as const, recipe: "recipe.planks", count: 1, endsAtTick: 440 };
    mirror.apply({ type: "event", payload: { kind: "activity", data: { activity } } });
    expect(state().activity).toEqual(activity);
    expect(state().activityFromTick).toBe(400);
    feed.push({ tick: 420, players: [], drops: [] });
    expect(state().tick).toBe(420);
    mirror.apply({ type: "event", payload: { kind: "activity", data: { activity: null } } });
    expect(state().activity).toBeNull();
  });

  test("a new look shows at once", () => {
    const { sent, state } = setup();
    state().setLook({ hair: 2, outfit: 1 });
    expect(state().appearance).toEqual({ hair: 2, outfit: 1 });
    expect(sent).toEqual([{ type: "setAppearance", payload: { hair: 2, outfit: 1 } }]);
  });

  test("leaving the world puts everything away", () => {
    const { sent, state } = setup();
    state().open({ kind: "bag" });
    state().attach(null);
    expect(state()).toMatchObject({ active: false, panel: null, inventory: [] });
    state().open({ kind: "bag" });
    state().say("anyone?");
    expect(state().panel).toBeNull();
    expect(sent).toEqual([]);
  });
});

describe("recipes on screen (11.4)", () => {
  const bag = (...stacks: ItemStack[]) => [...stacks, null, null];
  const recipe = (id: string) => {
    const found = lookups.recipe(id);
    if (!found) throw new Error(`no recipe ${id}`);
    return found;
  };

  test("how many times a recipe can be made", () => {
    expect(craftable(bag(), recipe("recipe.planks"))).toBe(0);
    expect(craftable(bag({ item: "item.heartwood_log", count: 3 }), recipe("recipe.planks"))).toBe(
      3,
    );
    expect(
      craftable(
        bag(
          { item: "item.heartwood_planks", count: 5 },
          { item: "item.heartwood_planks", count: 4 },
        ),
        recipe("recipe.workbench"),
      ),
    ).toBe(2);
  });

  test("what can be made now comes first, and stations do not mix", () => {
    const list = sortedRecipes(bag({ item: "item.heartwood_planks", count: 1 }), "hand");
    expect(list[0]?.times).toBeGreaterThan(0);
    expect(list.every(({ recipe: entry }) => entry.station === "hand")).toBe(true);
    expect(list.at(-1)?.times).toBe(0);
    const bench = sortedRecipes(bag(), "station.workbench");
    expect(bench.length).toBeGreaterThan(0);
    expect(bench.every(({ recipe: entry }) => entry.station === "station.workbench")).toBe(true);
  });

  test("the bag shows its own slots first and the hotbar last, as on the HUD", () => {
    const order = bagOrder(36);
    expect(order).toHaveLength(36);
    expect(order[0]).toBe(9);
    expect(order.slice(-9)).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8]);
  });
});

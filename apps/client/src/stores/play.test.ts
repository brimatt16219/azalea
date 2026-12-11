import { balance, en, type QuestDef, type RecipeDef } from "@azalea/content";
import {
  INVENTORY_SLOTS,
  PLAYER_ACTIONS,
  codeOf,
  type ClientMessage,
  type GameEventMessage,
  type ItemStack,
  type ServerMessage,
} from "@azalea/protocol";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { rejectKey } from "../errors";
import { FIRST_SKY } from "../net/GameConnection";
import { createSeq, createSnapshotFeed, type WorldLink } from "../net/WorldLink";
import { homeMessages, homeMirror } from "../testing/world";
import { objectiveLines, questState, waitingClaims, whatNow } from "../ui/almanac";
import { bagOrder } from "../ui/bagOrder";
import { chatText } from "../ui/chatLine";
import { plotGrid } from "../ui/plots";
import { awayLines, canSleepAt, clockText, seasonOfDay, spanText } from "../ui/days";
import { lockOf, usesOf, waysToGet } from "../ui/lookup";
import { craftable, sortedRecipes, tagName } from "../ui/recipes";
import { lookups } from "../net/WorldMirror";
import { keepBindings, lastBindings } from "../settings";
import { gameBus } from "../bus";
import { MORNING_MS, createPlayStore } from "./play";

/** What a v0.4 talk adds, when nothing was given and nothing began. */
const NO_NEWS = { points: 0, gave: null, paid: 0, chain: null, scene: null } as const;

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
    state().open({ kind: "workbench", cell: { x: 3, y: 3, z: 9 }, station: "station.workbench" });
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

  test("the machine screen opens and closes with the host's word, and moves whole stacks", () => {
    const { mirror, sent, store, give, state } = setup();
    const cell = { x: 3, y: 3, z: 9 };
    const crucible = { def: "te.crucible", ...cell, state: {} };
    const put = (changes: object[]) =>
      mirror.apply({
        type: "tileEntityDelta",
        payload: { zoneId: "home", changes },
      } as Parameters<typeof mirror.apply>[0]);
    put([crucible]);
    give(0, { item: "item.cobblestone", count: 4 });
    const view = { ...cell, in: [null], out: [], tank: { fluid: null, mb: 0 } };
    mirror.apply({ type: "machineOpen", payload: view });
    expect(state().panel).toEqual({ kind: "machine" });
    expect(state().machineDef).toBe("te.crucible");
    // Nothing burns beside it yet. A campfire one step away warms it.
    expect(state().machineWarm).toBe(false);
    put([{ def: "te.campfire", x: 4, y: 3, z: 9, state: {} }]);
    expect(state().machineWarm).toBe(true);

    state().machineMove({ c: "inv", slot: 0 }, { c: "in", slot: -1 });
    expect(sent.at(-1)).toEqual({
      type: "machineMove",
      payload: {
        seq: 1,
        ...cell,
        from: { c: "inv", slot: 0 },
        to: { c: "in", slot: -1 },
        count: 4,
      },
    });
    state().machineMove({ c: "in", slot: 0 }, { c: "inv", slot: -1 });
    expect(sent).toHaveLength(1);

    // While it works the bar follows the host's tick.
    mirror.apply({
      type: "machineState",
      payload: { ...view, recipe: "recipe.magma", doneAtTick: 900 },
    });
    expect(store.getState().machine?.recipe).toBe("recipe.magma");

    state().close();
    expect(sent.at(-1)).toEqual({ type: "containerClose", payload: {} });
    mirror.apply({ type: "machineOpen", payload: view });
    mirror.apply({ type: "machineClosed", payload: cell });
    expect(state().panel).toBeNull();
    expect(state().machine).toBeNull();
  });

  test("a machine's cards and sides come from the mirror, and are sent as the host asks (v0.6, 6.3)", () => {
    const { mirror, sent, give, state } = setup();
    const cell = { x: 3, y: 3, z: 9 };
    const put = (changes: object[]) =>
      mirror.apply({
        type: "tileEntityDelta",
        payload: { zoneId: "home", changes },
      } as Parameters<typeof mirror.apply>[0]);
    put([
      {
        def: "te.pulverizer",
        ...cell,
        state: { facing: "e", cards: [{ item: "item.speed_card", count: 1 }, null, null] },
      },
    ]);
    give(0, { item: "item.efficiency_card", count: 2 });
    mirror.apply({ type: "machineOpen", payload: { ...cell, in: [null], out: [null] } });
    expect(state().machineCards[0]).toEqual({ item: "item.speed_card", count: 1 });
    expect(state().machineFacing).toBe("e");
    expect(state().machineSides).toBeNull();

    state().machineMove({ c: "inv", slot: 0 }, { c: "cards", slot: -1 });
    state().machineMove({ c: "cards", slot: 0 }, { c: "inv", slot: -1 });
    state().setMachineSides(["off", "out", "in", "in"]);
    expect(sent).toEqual([
      {
        type: "machineMove",
        payload: {
          seq: 1,
          ...cell,
          from: { c: "inv", slot: 0 },
          to: { c: "cards", slot: -1 },
          count: 2,
        },
      },
      {
        type: "machineMove",
        payload: {
          seq: 2,
          ...cell,
          from: { c: "cards", slot: 0 },
          to: { c: "inv", slot: -1 },
          count: 1,
        },
      },
      { type: "sides", payload: { seq: 3, ...cell, sides: ["off", "out", "in", "in"] } },
    ]);
    put([{ def: "te.pulverizer", ...cell, state: { sides: ["off", "out", "in", "in"] } }]);
    expect(state().machineSides).toEqual(["off", "out", "in", "in"]);
  });

  test("a chest's and the backpack's cards and the filter list go to the host (v0.6, call 45)", () => {
    const { mirror, sent, state } = setup();
    const cell = { x: 3, y: 3, z: 9 };
    mirror.apply({
      type: "tileEntityDelta",
      payload: {
        zoneId: "home",
        changes: [
          {
            def: "te.iron_chest",
            ...cell,
            state: {
              cards: [{ item: "item.filter_card", count: 1 }, null],
              filter: { items: ["item.dirt"], allow: false },
            },
          },
        ],
      },
    } as Parameters<typeof mirror.apply>[0]);
    mirror.apply({ type: "containerOpen", payload: { ...cell, slots: [null, null] } });
    expect(state().containerCards).toHaveLength(2);
    expect(state().containerFilter).toEqual({ items: ["item.dirt"], allow: false });
    state().card("chest", true, 4);
    state().chestFilter(["item.dirt", "item.sand"], true);
    state().close();
    state().card("backpack", false, 1);
    mirror.apply({
      type: "inventoryDelta",
      payload: {
        container: "card",
        slots: [{ slot: 1, stack: { item: "item.magnet_card", count: 1 } }],
      },
    });
    expect(state().backpackCards[1]).toEqual({ item: "item.magnet_card", count: 1 });
    expect(sent).toEqual([
      { type: "card", payload: { seq: 1, put: true, slot: 4, ...cell } },
      {
        type: "filter",
        payload: { seq: 2, ...cell, items: ["item.dirt", "item.sand"], allow: true },
      },
      { type: "containerClose", payload: {} },
      { type: "card", payload: { seq: 3, put: false, slot: 1 } },
    ]);
  });

  test("what comes into the bag or leaves it adds up in one line per kind, and lines go away", () => {
    const { give, state } = setup();
    give(0, { item: "item.heartwood_log", count: 1 });
    give(0, { item: "item.heartwood_log", count: 3 });
    give(1, { item: "item.sapling", count: 1 });
    give(0, { item: "item.heartwood_log", count: 2 });
    expect(state().toasts.map((toast) => [toast.key, toast.item, toast.count])).toEqual([
      ["ui.toast.pickup", "item.heartwood_log", 3],
      ["ui.toast.pickup", "item.sapling", 1],
      ["ui.toast.lost", "item.heartwood_log", -1],
    ]);
    expect(state().toasts[2]?.vars).toEqual({ count: 1 });
    vi.advanceTimersByTime(3100);
    expect(state().toasts).toEqual([]);
  });

  test("moving a stack inside the bag says nothing, nor does anything under an open screen", () => {
    const { mirror, give, state } = setup();
    give(0, { item: "item.heartwood_log", count: 2 });
    vi.advanceTimersByTime(3100);
    mirror.apply({
      type: "inventoryDelta",
      payload: {
        container: "inv",
        slots: [
          { slot: 0, stack: null },
          { slot: 5, stack: { item: "item.heartwood_log", count: 2 } },
        ],
      },
    });
    expect(state().toasts).toEqual([]);
    state().open({ kind: "bag" });
    give(1, { item: "item.sapling", count: 1 });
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

  test("dev tools send only when the welcome offered them (D-086)", () => {
    const { mirror, sent, state } = setup();
    state().dev({ do: "pels", pels: 1000 });
    expect(sent).toEqual([]);
    const { welcome } = homeMessages();
    const kits = [{ id: "waters", label: "Hearth: waters" }];
    mirror.apply({ ...welcome, payload: { ...welcome.payload, devTools: { kits } } });
    expect(state().devTools?.kits).toEqual(kits);
    state().dev({ do: "kit", kit: "waters" });
    expect(sent).toEqual([{ type: "dev", payload: { seq: 1, do: "kit", kit: "waters" } }]);
  });

  test("someone coming or going shows in the chat log, never over a head", () => {
    const { mirror, state } = setup();
    state().setHeads({ ben: { x: 10, y: 20, name: "Ben", self: false } });
    const line = { from: { profileId: "ben", name: "Ben" }, text: "", ts: 1 };
    mirror.apply({ type: "chat", payload: { ...line, about: "join" } });
    expect(state().chat.map(chatText)).toEqual([en["ui.chat.joined"].replace("{name}", "Ben")]);
    expect(state().bubbles).toEqual({});
    mirror.apply({ type: "chat", payload: { ...line, about: "leave" } });
    expect(chatText(state().chat[1] ?? line)).toBe(en["ui.chat.left"].replace("{name}", "Ben"));
  });

  test("quick chat lines stack over their speaker, three at most, each fading on its own (issue #173)", () => {
    const { mirror, state } = setup();
    const say = (profileId: string, text: string) =>
      mirror.apply({
        type: "chat",
        payload: { from: { profileId, name: profileId }, text, ts: 1 },
      });
    const ada = { x: 10, y: 20, name: "Ada", self: false };
    state().setHeads({ ada });
    expect(state().heads).toEqual({ ada });
    say("ada", "hello");
    vi.advanceTimersByTime(2000);
    say("ada", "over here!");
    expect(state().bubbles["ada"]?.map((one) => one.text)).toEqual(["hello", "over here!"]);
    // The first line's timer takes only it; the second stays its own time.
    vi.advanceTimersByTime(2500);
    expect(state().bubbles["ada"]?.map((one) => one.text)).toEqual(["over here!"]);
    say("ada", "three");
    say("ada", "four");
    expect(state().bubbles["ada"]?.map((one) => one.text)).toEqual(["over here!", "three", "four"]);
    say("ada", "five");
    expect(state().bubbles["ada"]?.map((one) => one.text)).toEqual(["three", "four", "five"]);
    vi.advanceTimersByTime(6000);
    expect(state().bubbles).toEqual({});
  });

  test("hearts float over a player after their health changes, and a new change restarts the time (issue #183)", () => {
    const { state } = setup();
    const ben = (hearts: number) => ({
      ben: { x: 10, y: 20, name: "Ben", self: false, hearts, maxHearts: 5 },
    });
    state().setHeads(ben(5));
    expect(state().heartsShown).toEqual({});
    state().setHeads(ben(4));
    expect(state().heartsShown).toEqual({ ben: true });
    vi.advanceTimersByTime(2000);
    state().setHeads(ben(5));
    vi.advanceTimersByTime(2000);
    expect(state().heartsShown).toEqual({ ben: true });
    vi.advanceTimersByTime(1500);
    expect(state().heartsShown).toEqual({});
    // A frame that draws the same changes nothing in the store.
    const before = state().heads;
    state().setHeads(ben(5));
    expect(state().heads).toBe(before);
  });

  test("the bar of something being made runs from the tick it began", () => {
    const { mirror, feed, state } = setup();
    feed.push({ tick: 400, players: [], drops: [], villagers: [], creatures: [], sky: FIRST_SKY });
    const activity = { kind: "craft" as const, recipe: "recipe.planks", count: 1, endsAtTick: 440 };
    mirror.apply({ type: "event", payload: { kind: "activity", data: { activity } } });
    expect(state().activity).toEqual(activity);
    expect(state().activityFromTick).toBe(400);
    feed.push({ tick: 420, players: [], drops: [], villagers: [], creatures: [], sky: FIRST_SKY });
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

const LEAVES = "quest.sprout.first_leaves";
const TREE = "quest.sprout.next_tree";
const TIMBER = "quest.sprout.timber";

describe("the Almanac in the play store (docs/23-milestone-v0.2-spec.md, 11.1)", () => {
  test("follows quests and skills, and says so when a quest completes or a skill levels", () => {
    const { mirror, state } = setup();
    mirror.apply({ type: "questDelta", payload: { done: [LEAVES], progress: { [TIMBER]: [0] } } });
    mirror.apply({ type: "event", payload: { kind: "questDone", data: { questId: LEAVES } } });
    expect(state().quests.done).toEqual([LEAVES]);
    expect(waitingClaims(state().quests)).toBe(1);
    expect(state().toasts.at(-1)).toMatchObject({
      key: "ui.toast.questDone",
      vars: { name: en["quest.sprout.first_leaves.name"] },
    });

    mirror.apply({
      type: "skillDelta",
      payload: { skill: "skill.foraging", level: 2, xp: 4, gained: 6 },
    });
    mirror.apply({
      type: "event",
      payload: { kind: "levelUp", data: { skill: "skill.foraging", level: 2 } },
    });
    expect(state().skills["skill.foraging"]).toEqual({ level: 2, xp: 4 });
    expect(state().toasts.at(-1)).toMatchObject({
      key: "ui.toast.levelUp",
      vars: { name: en["skill.foraging.name"], level: 2 },
    });
    mirror.apply({ type: "flagDelta", payload: { set: ["age.sprout"] } });
    expect(state().flags).toEqual(["age.sprout"]);
  });

  test("claiming, pinning and opening a satchel only ask the host", () => {
    const { sent, give, state } = setup();
    state().claim(LEAVES);
    state().pin(TREE, true);
    give(4, { item: "item.satchel_common", count: 1 });
    state().useItem(4);
    state().useItem(5);
    expect(sent).toEqual([
      { type: "claimQuest", payload: { seq: 1, questId: LEAVES } },
      { type: "pinQuest", payload: { questId: TREE, pinned: true } },
      { type: "interact", payload: { seq: 2, verb: "use", slot: 4 } },
    ]);
    // Nothing is taken for granted: the book changes when the host says so.
    expect(state().quests).toEqual({ done: [], claimed: [], pins: [], progress: {} });
  });

  test("claim all, pin these and quick stack are one message each, and a claim all says what waited", () => {
    const { sent, state, mirror } = setup();
    state().claimAll();
    state().pinAll([LEAVES, TREE]);
    state().pinAll([]);
    state().stash();
    expect(sent).toEqual([
      { type: "claimAll", payload: { seq: 1 } },
      { type: "pinQuests", payload: { questIds: [LEAVES, TREE] } },
      { type: "stash", payload: { seq: 2 } },
    ]);
    mirror.apply({ type: "event", payload: { kind: "claimed", data: { quests: 3, waiting: 1 } } });
    expect(state().toasts.at(-1)).toMatchObject({
      key: "ui.toast.claimedWaiting",
      vars: { count: 3, waiting: 1 },
    });
  });

  test("closing goes back a step: a quest's page to the graph, a lookup to where it was asked", () => {
    const { state } = setup();
    state().open({ kind: "almanac", questId: TIMBER });
    state().lookUp("item.heartwood_planks");
    state().lookUp("item.twig");
    expect(state().panel).toEqual({
      kind: "lookup",
      item: "item.twig",
      back: { kind: "almanac", questId: TIMBER },
    });
    state().close();
    expect(state().panel).toEqual({ kind: "almanac", questId: TIMBER });
    state().close();
    expect(state().panel).toEqual({ kind: "almanac" });
    state().close();
    expect(state().panel).toBeNull();
    state().lookUp("item.nothing_at_all");
    expect(state().panel).toBeNull();
  });
});

describe("what the Almanac screens work out", () => {
  const quest = (id: string) => {
    const found = lookups.quest(id);
    if (!found) throw new Error(`no quest ${id}`);
    return found;
  };
  const book = {
    done: [LEAVES],
    claimed: [] as string[],
    pins: [],
    progress: { [TREE]: [0], [TIMBER]: [0] },
  };

  test("a quest is locked, open, done or claimed", () => {
    expect(questState(book, quest(LEAVES))).toBe("done");
    expect(questState({ ...book, claimed: [LEAVES] }, quest(LEAVES))).toBe("claimed");
    expect(questState(book, quest(TIMBER))).toBe("open");
    expect(questState(book, quest("quest.sprout.workbench"))).toBe("locked");
  });

  test("objectives read as words with how far along they are, full once the quest is done", () => {
    const open = { ...book, done: [], progress: { [LEAVES]: [3] } };
    expect(objectiveLines(open, quest(LEAVES))).toEqual([
      { text: `Hold 4 ${en["item.leaves.name"]}`, value: 3, target: 4, counted: true },
    ]);
    // A locked quest is not counted yet (D-060), so it shows no numbers rather than zeros.
    expect(objectiveLines(book, quest("quest.sprout.workbench"))[0]?.counted).toBe(false);
    expect(objectiveLines(book, quest(TIMBER))[0]?.counted).toBe(true);
    expect(objectiveLines(book, quest(LEAVES))[0]).toMatchObject({ value: 4, target: 4 });
    expect(objectiveLines(book, quest(TREE))[0]?.text).toBe(
      `Hold 1 ${en["item.sapling.name"]} or 1 ${en["te.sapling.name"]} standing on the island`,
    );
    expect(objectiveLines(book, quest("quest.sprout.first_harvest"))[0]?.text).toBe(
      `Harvest 1 ${en["item.turnip.name"]}`,
    );
  });

  test('"What now?" lists up to three open quests, the furthest along first', () => {
    expect(whatNow(book).map((next) => next.id)).toEqual([TREE, TIMBER]);
    expect(
      whatNow({ ...book, progress: { [TREE]: [0], [TIMBER]: [1] } }).map((next) => next.id),
    ).toEqual([TIMBER, TREE]);
    const far = lookups.quests.filter((entry) => entry.id !== "quest.sprout.first_harvest");
    const late = { ...book, done: far.map((entry) => entry.id) };
    expect(whatNow(late).map((next) => next.id)).toEqual(["quest.sprout.first_harvest"]);
    expect(whatNow({ ...book, done: [] }).map((next) => next.id)).toEqual([LEAVES]);
  });
});

describe("the recipe lookup (11.1)", () => {
  const recipe = (id: string): RecipeDef => {
    const found = lookups.recipe(id);
    if (!found) throw new Error(`no recipe ${id}`);
    return found;
  };

  test("says how a thing is come by: recipes, drops, harvests, the barrel, satchels and rewards", () => {
    expect(waysToGet("item.heartwood_planks")).toEqual([
      { kind: "recipe", recipe: recipe("recipe.planks") },
      // The saw of v0.5 (5.2).
      { kind: "recipe", recipe: recipe("recipe.saw_log") },
      { kind: "reward", quest: TIMBER },
      { kind: "reward", quest: "quest.sprout.up_and_over" },
      { kind: "reward", quest: "quest.hearth.notice_board" },
    ]);
    const kinds = (item: string) => waysToGet(item).map((way) => way.kind);
    expect(waysToGet("item.sapling")).toContainEqual({
      kind: "drop",
      from: "block.heartwood_leaves",
      sure: false,
    });
    // Dirt essence makes dirt at the workbench (v0.8, 5.2).
    expect(kinds("item.dirt")).toEqual([
      "recipe",
      "drop",
      "drop",
      "drop",
      "accumulator",
      "satchel",
      "reward",
      "reward",
    ]);
    expect(waysToGet("item.turnip")).toEqual([
      { kind: "harvest", species: "species.turnip", ripe: true },
    ]);
    // A sieve's table and a hammer's drop are ways too.
    expect(
      waysToGet("item.flint").map((way) => (way.kind === "recipe" ? way.recipe.id : way.kind)),
    ).toEqual([
      "recipe.sieve_dirt_string",
      "recipe.sieve_dirt_flint",
      "recipe.sieve_gravel_string",
      "recipe.sieve_gravel_flint",
      "recipe.sieve_gravel_copper",
      "recipe.sieve_dirt_copper",
      "recipe.sieve_gravel_iron",
      "recipe.sieve_dirt_iron",
      "recipe.sieve_gravel_skysilver",
      "recipe.sieve_dirt_skysilver",
      // A transmutation in the cauldron (v0.7, 5.4).
      "recipe.brew_gravel_to_flint",
      "satchel",
      "reward",
      // The Hearth tab's Tool Bench quest.
      "reward",
    ]);
    // (Hearth quests give gravel too.)
    expect(waysToGet("item.gravel").filter((way) => way.kind !== "reward")).toEqual([
      // A rocky bee's comb spun at the hand centrifuge (v0.8, 5.3).
      { kind: "recipe", recipe: recipe("recipe.spin_rocky") },
      // The auto-hammer of v0.5 (5.2).
      { kind: "recipe", recipe: recipe("recipe.hammer_cobblestone") },
      // The pulverizer of v0.6 (5.3).
      { kind: "recipe", recipe: recipe("recipe.pulverize_cobblestone") },
      { kind: "drop", from: "block.cobblestone", sure: true, tool: "hammer" },
    ]);
    // A spring makes stone by itself, and a bucket is filled from a tank.
    expect(waysToGet("item.cobblestone")).toContainEqual({
      kind: "generator",
      entity: "te.stone_spring",
    });
    expect(waysToGet("item.clay_bucket_magma")).toEqual([
      { kind: "fill", from: "item.clay_bucket", fluid: "fluid.magma" },
    ]);
    // Unpacking a packed block is no way to come by its material, packing is how the block is made.
    expect(
      waysToGet("item.cobblestone_x1").map((way) =>
        way.kind === "recipe" ? way.recipe.id : way.kind,
      ),
    ).toEqual(["recipe.compress_cobblestone_x1", "recipe.compressor_cobblestone_x1"]);
    // A chest gives itself back when it is broken, which is no way to come by one.
    expect(kinds("item.wood_chest")).toEqual(["recipe"]);
  });

  test("says what a thing goes into, by item and by tag", () => {
    expect(usesOf("item.leaves")).toContainEqual({ kind: "feeds", entity: "te.compost_barrel" });
    // Charcoal is fuel, so every kiln recipe takes it. A bucket of water pours into the barrel.
    expect(
      usesOf("item.charcoal").flatMap((use) => (use.kind === "recipe" ? use.recipe.id : [])),
    ).toEqual(expect.arrayContaining(["recipe.brick", "recipe.glass", "recipe.torch"]));
    // Every brew on water takes a bucket too (v0.7, 5.4); those are left out here.
    const notBrews = (uses: ReturnType<typeof usesOf>) =>
      uses.filter((use) => use.kind !== "recipe" || !use.recipe.brew);
    expect(notBrews(usesOf("item.wood_bucket_water"))).toEqual([
      { kind: "recipe", recipe: recipe("recipe.stone_spring") },
      // The Petal Apothecary is a basin with a bucket of water in it (v0.7, 5.3).
      // The water charm is made at the Font with a bucket of water (v0.9, 5.2).
      { kind: "recipe", recipe: recipe("recipe.charm_water") },
      // And the water ritual stone at the altar (v0.9, 5.2).
      { kind: "recipe", recipe: recipe("recipe.ritual_stone_water") },
      { kind: "recipe", recipe: recipe("recipe.petal_apothecary") },
      { kind: "pours", entity: "te.rain_barrel" },
      { kind: "pours", entity: "te.trough" },
      // The Steam Turbine's boiler inlet (5.6).
      { kind: "pours", entity: "te.boiler_inlet" },
      // The washer and the mixer of v0.6 (5.3).
      { kind: "pours", entity: "te.washer" },
      { kind: "pours", entity: "te.mixer" },
      // And the fluid tank (5.4).
      { kind: "pours", entity: "te.fluid_tank" },
    ]);
    expect(tagName("fuel")).toBe("something to burn");
    // A recipe that hands a bucket back empty is listed like any other, and made from full buckets.
    expect(sortedRecipes([], "station.workbench").map((entry) => entry.recipe.id)).toContain(
      "recipe.stone_spring",
    );
    const spring = sortedRecipes(
      [
        { item: "item.clay_bucket_magma", count: 1 },
        { item: "item.wood_bucket_water", count: 1 },
        { item: "item.cobblestone", count: 4 },
        null,
      ],
      "station.workbench",
    ).find((entry) => entry.recipe.id === "recipe.stone_spring");
    expect(spring?.times).toBe(1);
    // A recipe that waits for the first Blooming shows once the world has bloomed.
    const anvil = (flags: string[]) =>
      sortedRecipes([], "station.anvil", { flags, skills: {} }).map((entry) => entry.recipe.id);
    expect(anvil([])).not.toContain("recipe.forge_copper_pickaxe_head");
    expect(anvil(["bloom.1"])).toContain("recipe.forge_copper_pickaxe_head");
    const into = usesOf("item.heartwood_planks").flatMap((use) =>
      use.kind === "recipe" ? use.recipe.id : [],
    );
    expect(into).toEqual(expect.arrayContaining(["recipe.twigs", "recipe.workbench"]));
  });

  test("a locked recipe names the quest that opens it", () => {
    const locked: RecipeDef = { ...recipe("recipe.planks"), requires: { flag: "tech.kiln" } };
    const first = lookups.quests[0];
    if (!first) throw new Error("no quests");
    const opener: QuestDef = { ...first, rewards: { flags: ["tech.kiln"] } };
    const known = { flags: [], skills: {} };
    expect(lockOf(recipe("recipe.planks"), known)).toBeNull();
    expect(lockOf(locked, known, [opener])).toEqual({ quest: opener });
    expect(lockOf(locked, known)).toEqual({ quest: undefined });
    expect(lockOf(locked, { ...known, flags: ["tech.kiln"] }, [opener])).toBeNull();
    const skilled: RecipeDef = { ...locked, requires: { skill: "skill.smithing", level: 3 } };
    expect(lockOf(skilled, known)).toEqual({ quest: undefined });
    expect(
      lockOf(skilled, { flags: [], skills: { "skill.smithing": { level: 3, xp: 0 } } }),
    ).toBeNull();
  });

  describe("days (11.1)", () => {
    const player = (sessionId: string, profileId: string, action: string, woozy = false) => ({
      sessionId,
      profileId,
      name: profileId === "p1" ? "Sol" : "Fern",
      x: 2.5,
      y: 4.5,
      h: 18,
      facing: 0,
      action: codeOf(PLAYER_ACTIONS, action as (typeof PLAYER_ACTIONS)[number]),
      held: "",
      hair: 0,
      outfit: 0,
      lastSeq: 0,
      woozy,
      line: 0,
    });
    const event = (payload: GameEventMessage) => ({ type: "event" as const, payload });

    test("the clock, the weather and woozy follow the host", () => {
      const { feed, state } = setup();
      expect(state().sky).toEqual(FIRST_SKY);
      const sky = { day: 3, minute: 510, weather: "weather.rain", current: 2 };
      feed.push({
        tick: 1,
        players: [player("s1", "p1", "idle", true)],
        drops: [],
        villagers: [],
        creatures: [],
        sky,
      });
      expect(state().sky).toEqual(sky);
      expect(state().woozy).toBe(true);
      expect(state().lying).toBe(false);
      feed.push({
        tick: 2,
        players: [player("s1", "p1", "sleep")],
        drops: [],
        villagers: [],
        creatures: [],
        sky,
      });
      expect(state().lying).toBe(true);
      expect(state().woozy).toBe(false);
    });

    test("someone else in bed asks once, and Stay up answers", () => {
      const { mirror, feed, sent, state } = setup();
      const players = [player("s1", "p1", "idle"), player("s2", "p2", "sleep")];
      feed.push({ tick: 1, players, drops: [], villagers: [], creatures: [], sky: FIRST_SKY });
      mirror.apply(event({ kind: "sleepVote", data: { secondsLeft: 60, sleepers: ["p2"] } }));
      expect(state().vote).toMatchObject({ secondsLeft: 60, names: ["Fern"] });
      expect(state().panel).toEqual({ kind: "sleepVote" });

      // Closing the sheet is "good night". A later word on the vote does not ask again.
      state().close();
      mirror.apply(event({ kind: "sleepVote", data: { secondsLeft: 40, sleepers: ["p2"] } }));
      expect(state().panel).toBeNull();
      expect(state().vote?.secondsLeft).toBe(40);

      state().stayUp();
      expect(sent.at(-1)).toEqual({ type: "sleepVote", payload: { stayUp: true } });
      mirror.apply(event({ kind: "sleepVote", data: { secondsLeft: 0, sleepers: [] } }));
      expect(state().vote).toBeNull();
      vi.advanceTimersByTime(600);
      expect(state().toasts.at(-1)?.key).toBe("ui.sleep.stayedUp");
    });

    test("whoever is in bed is not asked", () => {
      const { mirror, feed, state } = setup();
      feed.push({
        tick: 1,
        players: [player("s1", "p1", "sleep")],
        drops: [],
        villagers: [],
        creatures: [],
        sky: FIRST_SKY,
      });
      mirror.apply(event({ kind: "sleepVote", data: { secondsLeft: 60, sleepers: ["p1"] } }));
      expect(state().panel).toBeNull();
      expect(state().vote?.names).toEqual(["Sol"]);
    });

    test("a night slept through opens on the new day, a night that ran out only says so", () => {
      const { mirror, state } = setup();
      const morning = { day: 2, season: "season.spring", weather: "weather.rain" };
      mirror.apply(event({ kind: "sleepVote", data: { secondsLeft: 60, sleepers: [] } }));
      mirror.apply(event({ kind: "nightSkipped", data: {} }));
      mirror.apply(event({ kind: "morning", data: morning }));
      expect(state().morning).toMatchObject({ ...morning, slept: true });
      expect(state().vote).toBeNull();
      expect(state().panel).toBeNull();
      vi.advanceTimersByTime(MORNING_MS + 100);
      expect(state().morning).toBeNull();

      mirror.apply(event({ kind: "morning", data: { ...morning, day: 3 } }));
      expect(state().morning).toMatchObject({ day: 3, slept: false });
    });

    test("the away summary opens its sheet, and reads as short lines", () => {
      const { mirror, state } = setup();
      const summary = {
        awaySec: 7500,
        bankedSec: 3600,
        grown: { "species.turnip": 3 },
        trees: 1,
        made: { "item.brick": 12 },
        caught: {},
        rainMb: 250,
      };
      mirror.apply(event({ kind: "away", data: { summary } }));
      expect(state().away).toEqual(summary);
      expect(state().panel).toEqual({ kind: "away" });
      expect(spanText(summary.awaySec)).toBe("2 h 5 min");
      expect(spanText(summary.bankedSec)).toBe("1 h");
      expect(awayLines(summary).map((line) => [line.item, line.text])).toEqual([
        [null, en["ui.away.tree"]],
        [null, `${en["te.crop_turnip.name"]}: 3 steps closer to harvest.`],
        ["item.brick", `12 ${en["item.brick.name"]}, made and waiting.`],
        [null, "The rain left 250 mB in the barrels."],
      ]);
      expect(awayLines({ ...summary, grown: {}, trees: 0, made: {}, rainMb: 0 })).toEqual([
        { item: null, text: en["ui.away.quiet"] },
      ]);
    });

    test("the clock moves in tens of minutes from 6:00 to 2:00, and seasons turn", () => {
      expect(clockText(0)).toBe("6:00");
      expect(clockText(519)).toBe("14:30");
      expect(clockText(18 * 60 + 5)).toBe("0:00");
      expect(clockText(1199)).toBe("1:50");
      expect(canSleepAt(14 * 60 - 1)).toBe(false);
      expect(canSleepAt(14 * 60)).toBe(true);
      expect(seasonOfDay(1)?.id).toBe("season.spring");
      const season = balance.time.daysPerSeason;
      expect(seasonOfDay(season)?.id).toBe("season.spring");
      expect(seasonOfDay(season + 1)?.id).toBe("season.summer");
      expect(seasonOfDay(4 * season + 1)?.id).toBe("season.spring");
    });
  });
});

describe("the plot picker (11.1, 6.9)", () => {
  const OFFER = ["plot.pond", "plot.grove", "plot.clay_bank"];

  test("a Land Seed opens the picker, looking asks once, raising names the seed and the feature", () => {
    const { sent, give, state, mirror } = setup();
    give(6, { item: "item.land_seed", count: 1 });
    state().useItem(6);
    expect(state().panel).toEqual({ kind: "plots", slot: 6, at: null });
    // Nothing is used up by opening the picker.
    expect(sent).toEqual([]);

    state().lookPlot(1, 0);
    expect(state().panel).toEqual({ kind: "plots", slot: 6, at: { px: 1, py: 0 } });
    mirror.apply({ type: "plotOffer", payload: { px: 1, py: 0, features: OFFER } });
    expect(state().offers["1,0"]).toEqual(OFFER);
    state().lookPlot(0, 1);
    state().lookPlot(1, 0);
    state().raisePlot("plot.grove");
    expect(sent).toEqual([
      { type: "plotLook", payload: { seq: 1, px: 1, py: 0 } },
      { type: "plotLook", payload: { seq: 2, px: 0, py: 1 } },
      { type: "plotRaise", payload: { seq: 3, slot: 6, px: 1, py: 0, feature: "plot.grove" } },
    ]);
  });

  test("when the plot rises, the picker gives way to it and everyone hears of it", () => {
    const { give, state, mirror } = setup();
    give(0, { item: "item.land_seed", count: 1 });
    state().useItem(0);
    state().lookPlot(1, 0);
    // Someone else's plot rising leaves the picker open.
    mirror.apply({ type: "plotRaised", payload: { px: 0, py: 1, feature: "plot.cove" } });
    expect(state().panel?.kind).toBe("plots");
    mirror.apply({ type: "plotRaised", payload: { px: 1, py: 0, feature: "plot.pond" } });
    expect(state().panel).toBeNull();
    expect(state().plots).toEqual({
      "0,1": { feature: "plot.cove" },
      "1,0": { feature: "plot.pond" },
    });
    expect(state().toasts.at(-1)).toMatchObject({
      key: "ui.toast.plotRaised",
      vars: { name: en["plot.pond.name"] },
    });
  });

  test("the grid: home in the middle, its neighbors open, corners too far, and the cap", () => {
    const looks = (plots: Record<string, { feature?: string }>, blooms = 0) =>
      plotGrid(plots, blooms).cells.map((cell) => cell.look);
    expect(looks({})).toEqual(["far", "open", "far", "open", "home", "open", "far", "open", "far"]);
    const north = { "1,0": { feature: "plot.pond" } };
    expect(looks(north).slice(0, 3)).toEqual(["open", "raised", "open"]);
    expect(plotGrid(north, 0)).toMatchObject({ count: 2, cap: 6 });
    // Six with the starter island is all Bloom 1 allows: the rest wait for a petal.
    const five = { "1,0": {}, "0,1": {}, "2,1": {}, "1,2": {}, "0,0": {} };
    expect(looks(five)).toEqual([
      "raised",
      "raised",
      "full",
      "raised",
      "home",
      "raised",
      "full",
      "raised",
      "full",
    ]);
    expect(looks(five, 1)).toContain("open");
  });
});

describe("villagers in the play store (docs/23-milestone-v0.2-spec.md, 11.1)", () => {
  const FERN = "villager.fern";
  const SEEDS = "recipe.trade.fern.carrot_seeds";
  const talk = (left: number): ServerMessage => ({
    type: "talk",
    payload: {
      villager: FERN,
      line: "villager.fern.morning.1",
      trades: [{ recipeId: SEEDS, left, pels: 20, hearts: 0 }],
      missing: ["no_light"],
      buysLeft: 40,
      ...NO_NEWS,
    },
  });

  test("an answer opens the talk screen, and Trade turns it to the trades", () => {
    const { mirror, state } = setup();
    mirror.apply(talk(3));
    const panel = state().panel;
    expect(panel?.kind).toBe("talk");
    if (panel?.kind !== "talk") return;
    expect(panel.talk.missing).toEqual(["no_light"]);
    state().trade();
    expect(state().panel?.kind).toBe("trade");
  });

  test("a trade names the villager and counts down what is left today", () => {
    const { mirror, sent, state } = setup();
    mirror.apply(talk(3));
    state().trade();
    state().craft(SEEDS, 2);
    const craft = sent.find((message) => message.type === "craft");
    expect(craft?.payload).toMatchObject({ recipeId: SEEDS, count: 2, villager: FERN });
    expect(craft?.payload).not.toHaveProperty("x");
    const panel = state().panel;
    expect(panel?.kind === "trade" && panel.talk.trades[0]?.left).toBe(1);
  });

  test("a refused trade asks again, and the answer only changes the counts", () => {
    const { mirror, feed, sent, state } = setup();
    feed.push({
      tick: 1,
      players: [],
      drops: [],
      villagers: [{ id: FERN, x: 5.5, y: 6.5, h: 18, facing: 0, action: 0 }],
      creatures: [],
      sky: FIRST_SKY,
    });
    mirror.apply(talk(3));
    state().trade();
    state().craft(SEEDS, 1);
    mirror.apply({ type: "reject", payload: { seq: 1, reason: "sold_out" } });
    expect(sent.at(-1)).toMatchObject({
      type: "interact",
      payload: { verb: "talk", x: 5, y: 6, z: 9 },
    });
    mirror.apply(talk(0));
    const panel = state().panel;
    expect(panel?.kind).toBe("trade");
    expect(panel?.kind === "trade" && panel.talk.trades[0]?.left).toBe(0);
  });

  test("a villager moving in is a toast with their name", () => {
    const { mirror, state } = setup();
    mirror.apply({ type: "event", payload: { kind: "arrived", data: { villager: FERN } } });
    expect(state().toasts.at(-1)).toMatchObject({
      key: "ui.toast.arrived",
      vars: { name: en["villager.fern.name"] },
    });
  });
});

describe("the Blooming in the play store (6.12)", () => {
  test("the capstone, the ritual and the petal each say so, and the petal count follows", () => {
    const { mirror, state } = setup();
    const event = (payload: GameEventMessage) => mirror.apply({ type: "event", payload });
    event({ kind: "questDone", data: { questId: "quest.sprout.ready_to_bloom" } });
    expect(state().toasts.map((toast) => toast.key)).toContain("ui.toast.bloomReady");
    event({ kind: "ritual", data: { x: 2, y: 3, z: 9, seconds: 10 } });
    expect(state().toasts.at(-1)?.key).toBe("ui.toast.ritual");
    event({ kind: "bloom", data: { index: 1 } });
    expect(state().toasts.at(-1)?.key).toBe("ui.toast.bloom");
    expect(mirror.blooms).toBe(1);
    expect(state().blooms).toBe(1);
  });

  test("the third petal says what it brought: a wider home and the sleeping Calling Stones", () => {
    const { mirror, state } = setup();
    mirror.apply({ type: "event", payload: { kind: "bloom", data: { index: 3 } } });
    const keys = state().toasts.map((toast) => toast.key);
    expect(keys).toContain("ui.toast.bloom");
    expect(keys.at(-1)).toBe("ui.toast.bloomNews.3");
    expect(state().blooms).toBe(3);
  });
});

describe("Waters and Pels in the play store (docs/24-milestone-v0.3-spec.md, 11.1)", () => {
  const fish = lookups.fish[0];
  if (!fish) throw new Error("no fish");
  const keys = (toasts: readonly { key: string }[]) => toasts.map((toast) => toast.key);

  test("the wallet follows the host, and a sale says what it made", () => {
    const { mirror, state } = setup();
    mirror.apply({ type: "walletDelta", payload: { pels: 30, gained: 30, reason: "crate" } });
    expect(state().pels).toBe(30);
    mirror.apply({ type: "walletDelta", payload: { pels: 42, gained: 12, reason: "sale" } });
    expect(state().pels).toBe(42);
    expect(keys(state().toasts)).toContain("ui.toast.sold");
    mirror.apply({
      type: "event",
      payload: { kind: "payout", data: { pels: 30, lines: [], away: true } },
    });
    expect(keys(state().toasts)).toContain("ui.toast.payoutAway");
  });

  test("a line shows while out, a catch is a toast and joins the catch log", () => {
    const { mirror, state } = setup();
    const at = { x: 3, y: 3, z: 8 };
    mirror.apply({ type: "fishing", payload: { state: "waiting", at } });
    expect(state().line?.state).toBe("waiting");
    mirror.apply({
      type: "fishing",
      payload: { state: "caught", item: fish.item, fish: fish.id, size: 31 },
    });
    expect(state().line).toBeNull();
    expect(state().catches[fish.id]).toBe(31);
    expect(keys(state().toasts)).toContain("ui.toast.caught");
    mirror.apply({ type: "fishing", payload: { state: "lost" } });
    expect(keys(state().toasts)).toContain("ui.toast.gotAway");
  });

  test("selling names the villager and the slot, and asks again for what is left", () => {
    const buyer = lookups.villagers.find((villager) => villager.buys);
    if (!buyer) throw new Error("nobody buys");
    const { mirror, feed, sent, state } = setup();
    feed.push({
      tick: 1,
      players: [],
      drops: [],
      villagers: [{ id: buyer.id, x: 5.5, y: 6.5, h: 18, facing: 0, action: 0 }],
      creatures: [],
      sky: FIRST_SKY,
    });
    const talk = (buysLeft: number): ServerMessage => ({
      type: "talk",
      payload: { villager: buyer.id, line: "", trades: [], missing: [], buysLeft, ...NO_NEWS },
    });
    mirror.apply(talk(5));
    state().sellMenu();
    expect(state().panel?.kind).toBe("sell");
    state().sellTo(4, 1);
    expect(sent.at(-1)).toMatchObject({
      type: "sellTo",
      payload: { villager: buyer.id, slot: 4, count: 1 },
    });
    mirror.apply({ type: "walletDelta", payload: { pels: 3, gained: 3, reason: "sale" } });
    expect(sent.at(-1)).toMatchObject({ type: "interact", payload: { verb: "talk" } });
    mirror.apply(talk(4));
    const panel = state().panel;
    expect(panel?.kind === "sell" && panel.talk.buysLeft).toBe(4);
  });

  test("easy minigames are told to the host", () => {
    const { sent, state } = setup();
    state().setEasy(true);
    expect(state().easy).toBe(true);
    expect(sent.at(-1)).toEqual({ type: "setEasy", payload: { easy: true } });
    state().setEasy(false);
  });
});

describe("remapped controls (12)", () => {
  afterEach(() => keepBindings({}));

  test("a character with none takes this device's last bindings, and tells the host", () => {
    keepBindings({ "key.openBag": "KeyB" });
    const { sent, state } = setup();
    expect(state().bindings).toEqual({ "key.openBag": "KeyB" });
    expect(sent).toContainEqual({
      type: "setBindings",
      payload: { bindings: { "key.openBag": "KeyB" } },
    });
  });

  test("a remap is sent whole and kept on this device", () => {
    const { sent, state } = setup();
    expect(state().bindings).toEqual({});
    expect(sent.some((message) => message.type === "setBindings")).toBe(false);
    state().setBindings({ "pad.leap": "b1" });
    expect(sent.at(-1)).toEqual({
      type: "setBindings",
      payload: { bindings: { "pad.leap": "b1" } },
    });
    expect(lastBindings()).toEqual({ "pad.leap": "b1" });
  });
});

describe("neighbors in the play store (docs/25-milestone-v0.4-spec.md, 11.1)", () => {
  const FERN = "villager.fern";
  const SCENE = "scene.fern.4";
  const fernStands = (feed: ReturnType<typeof setup>["feed"]) =>
    feed.push({
      tick: 1,
      players: [],
      drops: [],
      villagers: [{ id: FERN, x: 5.5, y: 6.5, h: 18, facing: 0, action: 0 }],
      creatures: [],
      sky: FIRST_SKY,
    });
  const talk = (news: Partial<typeof NO_NEWS> | Record<string, unknown> = {}): ServerMessage =>
    ({
      type: "talk",
      payload: {
        villager: FERN,
        line: "villager.fern.morning.1",
        trades: [],
        missing: [],
        buysLeft: 0,
        ...NO_NEWS,
        ...news,
      },
    }) as ServerMessage;

  test("Give hands the held thing over with the gift verb, at the villager's cell (D-104)", () => {
    const { mirror, feed, sent, state } = setup();
    fernStands(feed);
    mirror.apply(talk());
    state().give();
    expect(sent.at(-1)).toMatchObject({
      type: "interact",
      payload: { verb: "gift", x: 5, y: 6, z: 9 },
    });
  });

  test("friendship follows the talk and the news, and a new heart is a toast", () => {
    const { mirror, state } = setup();
    mirror.apply(talk({ points: 20 }));
    expect(state().friendship[FERN]?.points).toBe(20);
    mirror.apply({ type: "friendship", payload: { villager: FERN, points: 250, heartUp: true } });
    expect(state().friendship[FERN]?.points).toBe(250);
    expect(state().toasts.at(-1)).toMatchObject({ key: "ui.toast.heartUp", vars: { hearts: 1 } });
  });

  test("a claimed story step leaves the dialogue and counts on the character", () => {
    const { mirror, sent, state } = setup();
    mirror.apply(talk({ chain: { step: "chain.fern.1", progress: [3], ready: true } }));
    state().claimChain();
    expect(sent.at(-1)).toMatchObject({ type: "claimChain", payload: { villager: FERN } });
    mirror.apply({ type: "chain", payload: { villager: FERN, step: 1 } });
    expect(state().chains).toEqual({ [FERN]: 1 });
    const panel = state().panel;
    expect(panel?.kind === "talk" && panel.talk.chain).toBeNull();
    expect(state().toasts.at(-1)?.key).toBe("ui.toast.chainStep");
  });

  test("a scene plays in the box line by line, is kept when seen, and walking off closes it", () => {
    const { mirror, state } = setup();
    mirror.apply(talk({ scene: SCENE }));
    expect(state().panel).toEqual({ kind: "scene", villager: FERN, scene: SCENE, line: 0 });
    const lines = lookups.villager(FERN)?.scenes.find((one) => one.id === SCENE)?.steps;
    const says = lines?.filter((step) => "say" in step).length ?? 0;
    expect(says).toBeGreaterThan(1);
    state().sceneNext();
    expect(state().panel).toMatchObject({ kind: "scene", line: 1 });
    mirror.apply({ type: "scene", payload: { villager: FERN, scene: SCENE, state: "done" } });
    expect(state().friendship[FERN]?.scenes).toEqual([SCENE]);
    for (let i = 1; i < says; i++) state().sceneNext();
    expect(state().panel).toBeNull();

    mirror.apply({ type: "scene", payload: { villager: FERN, scene: SCENE, state: "play" } });
    expect(state().panel?.kind).toBe("scene");
    mirror.apply({ type: "scene", payload: { villager: FERN, scene: SCENE, state: "left" } });
    expect(state().panel).toBeNull();
    expect(state().toasts.at(-1)?.key).toBe("ui.toast.sceneLeft");
  });

  test("the day's requests follow the host", () => {
    const { mirror, state } = setup();
    const list = [
      { villager: FERN, kind: "bring", ref: { item: "item.turnip" }, count: 3, doneBy: null },
    ] as const;
    mirror.apply({ type: "requests", payload: { list: [...list] } });
    expect(state().requests).toEqual(list);
  });
});

describe("the dungeon on the HUD (v0.4, 7.2)", () => {
  const self = {
    sessionId: "s1",
    profileId: "p1",
    name: "Sol",
    x: 2.5,
    y: 4.5,
    h: 18,
    facing: 0,
    action: 0,
    held: "",
    hair: 0,
    outfit: 0,
    lastSeq: 0,
    woozy: false,
    line: 0,
  };

  test("an island docking, our own thank-you and a new wave each have a line; a friend's gift does not", () => {
    const { mirror, feed, state } = setup();
    feed.push({
      tick: 1,
      players: [self],
      drops: [],
      villagers: [],
      creatures: [],
      sky: FIRST_SKY,
    });
    mirror.apply({
      type: "docked",
      payload: { dungeon: "dungeon.hollow_burrow", zoneId: "zone.meadow_shelf" },
    });
    expect(state().toasts.at(-1)).toMatchObject({
      key: "ui.toast.docked",
      vars: { name: en["dungeon.hollow_burrow.floor.meadow"] },
    });
    const gave = (profileId: string) =>
      mirror.apply({
        type: "dungeonEvent",
        payload: { kind: "gave", profileId, creature: "creature.great_puffbun", items: [] },
      });
    gave("p2");
    expect(state().toasts.at(-1)?.key).toBe("ui.toast.docked");
    gave("p1");
    expect(state().toasts.at(-1)?.key).toBe("ui.toast.gave");
    // Two waves in a row are two lines: each is news.
    const wave = (n: number) =>
      mirror.apply({
        type: "dungeonEvent",
        payload: { kind: "trialWave", room: "room.vault_thicket_trial", wave: n },
      });
    wave(0);
    wave(1);
    expect(
      state()
        .toasts.slice(-2)
        .map((toast) => toast.vars),
    ).toEqual([
      { wave: 1, waves: 3 },
      { wave: 2, waves: 3 },
    ]);
  });

  test("the boss bar follows the scene, and a dungeon brings out the touch roll", () => {
    const { mirror, state } = setup();
    expect(state().inDungeon).toBe(false);
    mirror.apply({
      type: "dungeon",
      payload: {
        zoneId: mirror.zoneId ?? "home",
        dungeon: "dungeon.hollow_burrow",
        keys: {},
        keeperKey: false,
        cleared: [],
        solved: [],
        murals: [],
        soothed: [],
        visited: [],
        mapFound: false,
      },
    });
    expect(state().inDungeon).toBe(true);
    state().showBoss({ id: "c1", def: "creature.great_puffbun", health: 200 });
    const shown = state().boss;
    state().showBoss({ id: "c1", def: "creature.great_puffbun", health: 200 });
    // The same numbers again change nothing, so the HUD does not redraw each patch.
    expect(state().boss).toBe(shown);
    // A shield cut further is news for the bar (the Overseer's pylons, D-224).
    state().showBoss({
      id: "c2",
      def: "creature.overseer",
      health: 255,
      shield: { cut: 0, down: 2 },
    });
    const shielded = state().boss;
    state().showBoss({
      id: "c2",
      def: "creature.overseer",
      health: 255,
      shield: { cut: 1, down: 2 },
    });
    expect(state().boss).not.toBe(shielded);
    expect(state().boss?.shield?.cut).toBe(1);
    state().showBoss(null);
    expect(state().boss).toBeNull();
  });

  test("our weapon's bar starts when it fires, down and up are ours alone, Assist and a friend along are told", () => {
    const { mirror, feed, sent, state } = setup();
    feed.push({
      tick: 1,
      players: [self],
      drops: [],
      villagers: [],
      creatures: [],
      sky: FIRST_SKY,
    });
    const fired = (profileId: string) =>
      mirror.apply({
        type: "fired",
        payload: {
          profileId,
          villager: null,
          weapon: "weapon.twig_blade",
          attack: 0,
          x: 1,
          y: 1,
          tx: 2,
          ty: 1,
        },
      });
    fired("p2");
    expect(state().weaponReady).toEqual({});
    fired("p1");
    const ready = state().weaponReady["weapon.twig_blade"];
    expect(ready && ready.untilMs - ready.fromMs).toBe(900);

    mirror.apply({ type: "down", payload: { profileId: "p2", seconds: 20 } });
    expect(state().down).toBeNull();
    mirror.apply({ type: "down", payload: { profileId: "p1", seconds: 40 } });
    expect(state().down?.totalMs).toBe(40_000);
    mirror.apply({ type: "revived", payload: { profileId: "p1", by: "p2" } });
    expect(state().down).toBeNull();

    mirror.apply({ type: "assist", payload: { on: true } });
    expect(state().assist).toBe(true);
    expect(state().toasts.at(-1)?.key).toBe("ui.toast.assistOn");
    mirror.apply({ type: "companion", payload: { villager: "villager.fern", worn: false } });
    expect(state().companion).toBe("villager.fern");
    mirror.apply({ type: "companion", payload: { villager: null, worn: true } });
    expect(state().companion).toBeNull();
    expect(state().toasts.at(-1)?.key).toBe("ui.toast.companionWorn");

    // And the buttons say so to the host.
    state().equip({ c: "inv", slot: 0 }, { c: "weapon", slot: 0 });
    state().invite("villager.fern");
    state().setAssist(false);
    expect(sent.slice(-3).map((message) => message.type)).toEqual([
      "equip",
      "companionInvite",
      "setAssist",
    ]);
  });

  test("the name of a new place shows for a while", () => {
    const { state } = setup();
    state().showPlace("dungeon.hollow_burrow.floor.warren");
    expect(state().place?.key).toBe("dungeon.hollow_burrow.floor.warren");
    vi.advanceTimersByTime(4000);
    expect(state().place).toBeNull();
  });

  test("an Eddy run shows on the HUD, puts its boon cards up, and says when it ends (5.10)", () => {
    const { mirror, sent, state } = setup();
    const run = { depth: 1, wave: 0, waves: 10, sec: 10, tokens: 0, offers: [], picked: [] };
    mirror.apply({ type: "eddy", payload: { run } });
    expect(state().eddy?.wave).toBe(0);
    expect(state().panel).toBeNull();
    // An offer puts the cards up; put off, they wait until the next wave.
    const offered = { ...run, wave: 1, tokens: 2, offers: [["might", "swift", "mend"]] };
    mirror.apply({ type: "eddy", payload: { run: offered } });
    expect(state().panel).toEqual({ kind: "boons" });
    state().close();
    mirror.apply({ type: "eddy", payload: { run: { ...offered, sec: 30 } } });
    expect(state().panel).toBeNull();
    mirror.apply({ type: "eddy", payload: { run: { ...offered, wave: 2 } } });
    expect(state().panel).toEqual({ kind: "boons" });
    state().eddyOp({ op: "boon", boon: "might" });
    expect(sent.at(-1)).toMatchObject({ type: "eddy", payload: { op: "boon", boon: "might" } });
    mirror.apply({
      type: "eddy",
      payload: { run: { ...offered, wave: 2, offers: [], picked: ["might"] } },
    });
    expect(state().panel).toBeNull();
    expect(state().eddy?.picked).toEqual(["might"]);
    // The run ends: the HUD goes and a line says how far it got.
    mirror.apply({ type: "eddy", payload: { run: null, ended: { wave: 2, cleared: false } } });
    expect(state().eddy).toBeNull();
    expect(state().toasts.at(-1)).toMatchObject({ key: "ui.toast.eddyEnded", vars: { wave: 2 } });
  });
});

describe("Aspectry in the play store (v0.7, 11.1, D-257)", () => {
  const DESK = { x: 3, y: 3, z: 9 };
  const PUZZLE: {
    entry: string;
    radius: number;
    ends: { q: number; r: number; aspect: string }[];
    blocked: { q: number; r: number }[];
    hint: { q: number; r: number; aspect: string } | null;
  } = {
    entry: "research.first_steps",
    radius: 3,
    ends: [
      { q: -3, r: 0, aspect: "aspect.stone" },
      { q: 3, r: 0, aspect: "aspect.stone" },
    ],
    blocked: [],
    hint: null,
  };

  test("a scan and an entry learned each say so", () => {
    const { mirror, state } = setup();
    mirror.apply({
      type: "research",
      payload: { points: { "aspect.growth": 4 }, known: [], scanned: ["block.grass"] },
    });
    expect(state().research.scanned).toEqual(["block.grass"]);
    expect(state().toasts.at(-1)?.key).toBe("ui.toast.scanned");
    mirror.apply({
      type: "research",
      payload: { points: {}, known: ["research.first_steps"], scanned: ["block.grass"] },
    });
    expect(state().toasts.at(-1)?.key).toBe("ui.toast.researched");
  });

  test("the desk asks for a puzzle, places and takes back hexes, and sends the layout", () => {
    const { mirror, sent, state } = setup();
    state().open({ kind: "desk", cell: DESK, entry: null, aspect: null, placements: [] });
    state().deskEntry("research.first_steps");
    expect(sent.at(-1)).toMatchObject({
      type: "research",
      payload: { ...DESK, entry: "research.first_steps" },
    });
    expect(sent.at(-1)?.payload).not.toHaveProperty("placements");
    mirror.apply({ type: "researchPuzzle", payload: PUZZLE });
    expect(state().puzzle?.entry).toBe("research.first_steps");
    state().deskAspect("aspect.growth");
    state().deskPress({ q: -2, r: 0 });
    state().deskPress({ q: -1, r: 0 });
    let panel = state().panel;
    expect(panel?.kind === "desk" && panel.placements).toHaveLength(2);
    expect(state().deskTakeBack()).toBe(true);
    state().deskSolve();
    expect(sent.at(-1)).toMatchObject({
      type: "research",
      payload: { entry: "research.first_steps", placements: [{ q: -2, r: 0 }] },
    });
    // Learned: back to the journal.
    mirror.apply({
      type: "research",
      payload: { points: {}, known: ["research.first_steps"], scanned: [] },
    });
    panel = state().panel;
    expect(panel?.kind === "desk" && panel.entry).toBeNull();
    state().copyNote("research.first_steps");
    expect(sent.at(-1)).toMatchObject({ type: "research", payload: { note: true } });
  });

  test("Quill's hint is kept for its entry and said", () => {
    const { mirror, state } = setup();
    const hint = { q: -2, r: 0, aspect: "aspect.growth" };
    mirror.apply({ type: "researchPuzzle", payload: { ...PUZZLE, hint } });
    expect(state().hints["research.first_steps"]).toEqual(hint);
    expect(state().toasts.at(-1)?.key).toBe("ui.toast.hint");
  });
});

describe("a brew used from the bag (D-258)", () => {
  test("drinking or throwing from the bag tells the scene, as the use button does", () => {
    const { give, sent, state } = setup();
    const seen: boolean[] = [];
    const off = gameBus.on("ui:brewUsed", ({ splash }) => seen.push(splash));
    give(4, { item: "item.splash_mending", count: 1 });
    give(5, { item: "item.cloudy_brew", count: 1 });
    give(6, { item: "item.dirt", count: 1 });
    state().useItem(4);
    state().useItem(5);
    state().useItem(6);
    off();
    expect(seen).toEqual([true, false]);
    expect(sent.filter((one) => one.type === "interact")).toHaveLength(3);
  });
});

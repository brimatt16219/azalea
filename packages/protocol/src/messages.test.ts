import { balance, en } from "@azalea/content";
import { describe, expect, test } from "vitest";
import {
  INVENTORY_SLOTS,
  packStatuses,
  unpackStatuses,
  MAX_INVENTORY_SLOTS,
  JoinOptionsSchema,
  PROTOCOL_VERSION,
  RATE_CLASS,
  RejectReasonSchema,
  clientMessages,
  closeCodeForReject,
  keepKnownBindings,
  parseClientMessage,
  parseServerMessage,
  rejectForCloseCode,
  serverMessages,
  type ClientMessageType,
  type ServerMessageType,
} from "./index";

const ok = (type: string, payload: unknown) => parseClientMessage(type, payload).ok;
const cell = { x: 2, y: 1, z: 9 };

/** One good payload per client message. Every test below starts from these. */
const GOOD_CLIENT: Record<ClientMessageType, unknown> = {
  ping: { seq: 3 },
  input: { seq: 7, dx: 1, dy: -1, leap: false, dtMs: 50 },
  requestChunks: { zoneId: "home", coords: [{ cx: -2, cy: 1 }] },
  selectSlot: { slot: 8 },
  breakStart: { seq: 1, ...cell },
  breakCancel: {},
  place: { seq: 1, slot: 35, ...cell },
  swap: { seq: 1, slot: 35, ...cell, facing: "e" },
  interact: { seq: 1, verb: "till", ...cell },
  containerClose: {},
  craft: { seq: 1, recipeId: "recipe.planks", count: 99 },
  repair: { seq: 1, slot: 0, ...cell },
  toolBuild: { seq: 1, ...cell, head: 0, handle: 1, binding: 2 },
  toolModify: { seq: 1, ...cell, tool: 0, item: 3 },
  moveItem: { seq: 1, from: { c: "inv", slot: 0 }, to: { c: "container", slot: -1 }, count: 1 },
  machineMove: {
    seq: 1,
    ...cell,
    from: { c: "inv", slot: 0 },
    to: { c: "in", slot: -1 },
    count: 8,
  },
  dropItem: { seq: 1, slot: 4, count: 10 },
  setAppearance: { hair: 2, outfit: 0 },
  chat: { seq: 1, text: "hello!" },
  claimQuest: { seq: 1, questId: "quest.sprout.first_leaves" },
  pinQuest: { questId: "quest.sprout.timber", pinned: true },
  claimAll: { seq: 1 },
  stash: { seq: 1 },
  pinQuests: { questIds: ["quest.sprout.timber"] },
  pin: {
    seq: 5,
    op: { kind: "add", shared: true, zone: "zone.home", x: 3, y: -2, icon: 4, label: "Mill" },
  },
  wire: { seq: 6, from: { x: 1, y: 2, z: 9 }, to: { x: 13, y: 2, z: 9 } },
  bind: { seq: 6, from: { x: 1, y: 2, z: 9 }, to: { x: 9, y: 2, z: 9 } },
  sides: { seq: 7, ...cell, sides: ["in", "out", "both", "off"] },
  ductPriority: { seq: 7, ...cell, priority: -2 },
  crafterSet: { seq: 7, ...cell, recipeId: "recipe.planks" },
  signalSet: { seq: 7, ...cell, period: 4 },
  probe: { seq: 7, ...cell },
  card: { seq: 8, put: true, slot: 12 },
  filter: { seq: 9, ...cell, items: ["item.cobblestone"], allow: true },
  sleepVote: { stayUp: true },
  cook: { seq: 4, ...cell },
  kitchenCook: { seq: 5, ...cell, recipeId: "cook.turnip_soup" },
  plotLook: { seq: 1, px: 1, py: 0 },
  plotRaise: { seq: 2, slot: 0, px: 1, py: 0, feature: "plot.pond" },
  cast: { seq: 6, ...cell },
  fishInput: { kind: "tap", clientTick: 1200 },
  reelCancel: {},
  minigameInput: { session: 400, kind: "press", clientTick: 410 },
  minigameSkip: { session: 400 },
  buildLine: {
    seq: 30,
    from: { x: 2, y: 3, z: 9 },
    to: { x: 6, y: 3, z: 9 },
    shape: "line",
    slot: 0,
    facing: "e",
  },
  undoPlace: { seq: 31 },
  sellTo: { seq: 7, villager: "villager.pip", slot: 3, count: 2 },
  claimChain: { seq: 8, villager: "villager.fern" },
  playScene: { seq: 9, villager: "villager.fern", scene: "scene.fern.4" },
  setEasy: { easy: true },
  setBindings: { bindings: { "key.openBag": "KeyB", "pad.leap": "b1", "key.undo": "Ctrl+KeyY" } },
  setCombatMode: { mode: "manual" },
  draw: { on: true },
  equip: { seq: 9, from: { c: "inv", slot: 3 }, to: { c: "weapon", slot: 0 } },
  companionInvite: { seq: 9, villager: "villager.bram" },
  setAssist: { seq: 9, on: true },
  licenseBuy: { seq: 10, license: "license.cozy_bench" },
  kitPlace: { seq: 11, slot: 0, x: 4, y: 5, z: 8, rotation: 1 },
  projectPlace: { seq: 12, project: "project.town_hearth", x: 4, y: 4, z: 8, rotation: 0 },
  service: { seq: 13, service: "service.odette.temper", weaponSlot: 0 },
  ritual: { seq: 14, x: 6, y: 4, z: 9, ritual: "recipe.ritual_verdant_conclave" },
  jobAssign: { seq: 14, villager: "villager.fern", kind: null },
  signWrite: { seq: 15, ...cell, lines: ["Welcome home!", "Mind the bees"] },
  signClear: { seq: 16, ...cell },
  setFilter: { seq: 17, on: false },
  draughts: { seq: 18, ...cell, op: "move", path: [25, 20] },
  wardrobe: { seq: 18, ...cell, skin: 4, eyes: 2, hair: 1, outfit: 0, dye: "blue" },
  petAdopt: { seq: 19, slot: 2, pet: "pet.pup" },
  signature: { seq: 20, recipe: "cook.honey_cake", name: "Nana's cake" },
  thorn: { seq: 21, x: 3, y: 4, z: 9 },
  charm: { seq: 22, op: "use", slot: 1, x: 3, y: 4, z: 9 },
  rite: { seq: 23, x: 3, y: 4, z: 9, start: true },
  golemBuild: { seq: 24, x: 3, y: 4, z: 9, body: 0, core: 1 },
  golemSet: {
    seq: 25,
    golem: "golem.1",
    flags: [{ x: 5, y: 5, z: 9 }],
    take: [{ x: 2, y: 9, z: 9 }],
    put: [{ x: 2, y: 6, z: 9 }],
  },
  golemRecall: { seq: 26, golem: "golem.1" },
  familiar: { seq: 27, x: 1, y: 2, z: 9, op: "set", familiar: "familiar.owl" },
  programWrite: {
    seq: 27,
    x: 3,
    y: 4,
    z: 9,
    slot: 2,
    steps: [
      { op: "go", flag: 0 },
      { op: "take", item: "item.turnip_seeds", count: 8, if: { kind: "signal" } },
      { op: "job" },
      { op: "put", if: { kind: "count", item: "item.turnip", below: 20 } },
      { op: "wait", sec: 5 },
    ],
  },
  trace: {
    seq: 24,
    constellation: "constellation.plough",
    pairs: [
      [0, 1],
      [1, 2],
    ],
  },
  attune: { seq: 25, x: 3, y: 4, z: 9, constellation: "constellation.plough" },
  turretSet: { seq: 27, x: 3, y: 4, z: 9, every: 10 },
  spell: {
    seq: 26,
    x: 3,
    y: 4,
    z: 9,
    op: "keep",
    index: 0,
    spell: {
      name: "Pick",
      color: 2,
      form: "glyph.touch",
      effects: [{ glyph: "glyph.harvest", augments: ["glyph.area"] }],
    },
  },
  perk: { seq: 26, perk: "constellation.plough:0" },
  crystal: { seq: 27, x: 3, y: 4, z: 9, op: "merge", slot: 0, other: 1 },
  jobGive: { seq: 21, villager: "villager.fern", slot: 3 },
  banner: { seq: 22, x: 4, y: 5, z: 9, kind: "farm" },
  workshopSign: { seq: 23, x: 4, y: 5, z: 9, kind: "bakery" },
  calling: { seq: 19, ...cell, calling: "calling.mason" },
  enchant: { seq: 19, ...cell, offer: 0 },
  socket: { seq: 19, slot: 2, at: { c: "weapon", slot: 0 } },
  research: {
    seq: 20,
    ...cell,
    entry: "research.first_steps",
    placements: [{ q: 1, r: -1, aspect: "aspect.order" }],
  },
  capstone: { seq: 19, at: cell },
  petName: { seq: 20, name: "Biscuit" },
  petOpen: { seq: 21 },
  cart: { seq: 22, op: "couple", cart: 1, other: 2 },
  schedule: { seq: 22, cart: 1, stops: [{ ...cell, wait: "seconds", n: 5 }] },
  stationName: { seq: 22, ...cell, name: "Mill" },
  blueprintSave: { seq: 22, from: cell, to: { x: 4, y: 5, z: 9 }, height: 3, name: "Mill" },
  blueprintPlace: { seq: 22, ...cell, code: "ABCDEFGH", rotation: 1 },
  blueprintRemove: { seq: 22, id: 1 },
  blueprintForget: { seq: 22, code: "ABCDEFGH" },
  boat: { seq: 23, op: "set", to: { kind: "island", id: "island.mushroom_hollow" } },
  eddy: { seq: 24, op: "start", depth: 3 },
  setHeading: { seq: 25, x: 2, y: 3, z: 9, region: "region.trade_winds" },
  helm: { seq: 26, x: 2, y: 3, z: 9 },
  dev: { seq: 9, do: "kit", kit: "waters" },
};

describe("client messages (7.1)", () => {
  test("there is a schema, a good example and a rate class for exactly the same 105 messages", () => {
    const types = Object.keys(clientMessages).sort();
    expect(types).toHaveLength(105);
    expect(Object.keys(GOOD_CLIENT).sort()).toEqual(types);
    expect(Object.keys(RATE_CLASS).sort()).toEqual(types);
  });

  test.each(Object.entries(GOOD_CLIENT))("%s: a good payload parses to itself", (type, payload) => {
    expect(parseClientMessage(type, payload)).toEqual({ ok: true, message: { type, payload } });
  });

  test.each(Object.entries(GOOD_CLIENT))("%s: an extra field is refused", (type, payload) => {
    expect(ok(type, { ...(payload as object), admin: true })).toBe(false);
  });

  test.each(Object.entries(GOOD_CLIENT))("%s: no payload is refused", (type) => {
    expect(ok(type, undefined)).toBe(false);
    expect(ok(type, null)).toBe(false);
    expect(ok(type, "x")).toBe(false);
  });

  test("an unknown type is refused", () => {
    expect(ok("giveItems", { item: "item.gold", count: 999 })).toBe(false);
  });

  test("object prototype keys are not message types", () => {
    expect(ok("constructor", {})).toBe(false);
    expect(ok("__proto__", {})).toBe(false);
  });

  test("a non-string type is refused", () => {
    expect(parseClientMessage(7, { seq: 1 }).ok).toBe(false);
  });

  test.each([
    ["a missing field", {}],
    ["a wrong type", { seq: "3" }],
    ["a negative sequence", { seq: -1 }],
    ["a fractional sequence", { seq: 1.5 }],
  ])("ping with %s is refused", (_name, payload) => {
    expect(ok("ping", payload)).toBe(false);
  });

  test("input takes only -1, 0 or 1 and 1 to 100 ms", () => {
    const input = GOOD_CLIENT.input as object;
    expect(ok("input", { ...input, dx: 2 })).toBe(false);
    expect(ok("input", { ...input, dy: 0.5 })).toBe(false);
    expect(ok("input", { ...input, leap: 1 })).toBe(false);
    expect(ok("input", { ...input, dtMs: 0 })).toBe(false);
    expect(ok("input", { ...input, dtMs: balance.net.maxInputDtMs })).toBe(true);
    expect(ok("input", { ...input, dtMs: balance.net.maxInputDtMs + 1 })).toBe(false);
    expect(ok("input", { ...input, dtMs: 16.7 })).toBe(false);
  });

  test("cells must be whole numbers inside the zone limits (acceptance test 36)", () => {
    const at = (x: number, y: number, z: number) => ok("breakStart", { seq: 1, x, y, z });
    expect(at(-22, -22, 0)).toBe(true);
    expect(at(25, 25, 15)).toBe(true);
    // The widest zone is the Meadow Shelf, its floors side by side (D-095),
    // and the tallest Mushroom Hollow's surface (D-181).
    expect(at(239, 76, 8)).toBe(true);
    expect(at(240, 0, 8)).toBe(false);
    expect(at(0, 77, 8)).toBe(false);
    expect(at(0, -23, 8)).toBe(false);
    expect(at(0, 0, 16)).toBe(false);
    expect(at(0, 0, -1)).toBe(false);
    expect(at(0.5, 0, 8)).toBe(false);
    expect(at(Number.NaN, 0, 8)).toBe(false);
    expect(at(Number.POSITIVE_INFINITY, 0, 8)).toBe(false);
    for (const type of ["place", "interact", "repair"] as const) {
      expect(ok(type, { ...(GOOD_CLIENT[type] as object), x: 1000 })).toBe(false);
    }
  });

  test("slots must be 0 to 53 (35 without a backpack, 44 without the larger one), and the held slot 0 to 8 (acceptance test 36)", () => {
    expect(INVENTORY_SLOTS).toBe(36);
    expect(MAX_INVENTORY_SLOTS).toBe(54);
    for (const type of ["place", "repair", "dropItem"] as const) {
      const good = GOOD_CLIENT[type] as object;
      expect(ok(type, { ...good, slot: 53 })).toBe(true);
      expect(ok(type, { ...good, slot: 54 })).toBe(false);
      expect(ok(type, { ...good, slot: -1 })).toBe(false);
      expect(ok(type, { ...good, slot: 1.5 })).toBe(false);
    }
    expect(ok("selectSlot", { slot: 0 })).toBe(true);
    expect(ok("selectSlot", { slot: 9 })).toBe(false);
  });

  test("counts are 1 to 99", () => {
    for (const type of ["craft", "moveItem", "machineMove", "dropItem"] as const) {
      const good = GOOD_CLIENT[type] as object;
      expect(ok(type, { ...good, count: 1 })).toBe(true);
      expect(ok(type, { ...good, count: 0 })).toBe(false);
      expect(ok(type, { ...good, count: 100 })).toBe(false);
      expect(ok(type, { ...good, count: 2.5 })).toBe(false);
    }
  });

  test("only the receiving side of a move may say -1, and sides are inv or container", () => {
    const move = GOOD_CLIENT.moveItem as object;
    expect(ok("moveItem", { ...move, from: { c: "inv", slot: -1 } })).toBe(false);
    expect(ok("moveItem", { ...move, to: { c: "inv", slot: -2 } })).toBe(false);
    expect(ok("moveItem", { ...move, to: { c: "te", slot: 0 } })).toBe(false);
    expect(ok("moveItem", { ...move, to: { c: "container", slot: 0, x: 1 } })).toBe(false);
  });

  test("an interaction is aimed at a cell, or uses the thing in a slot (v0.2, 7.1)", () => {
    expect(ok("interact", { seq: 1, verb: "use", slot: 3 })).toBe(true);
    expect(ok("interact", { seq: 1, verb: "lift", ...cell })).toBe(true);
    expect(ok("interact", { seq: 1, verb: "use", slot: 53 })).toBe(true);
    expect(ok("interact", { seq: 1, verb: "use", slot: 54 })).toBe(false);
    expect(ok("interact", { seq: 1, verb: "use", ...cell })).toBe(false);
    expect(ok("interact", { seq: 1, verb: "till", slot: 3 })).toBe(false);
    expect(ok("interact", { seq: 1, verb: "use", slot: 3, ...cell })).toBe(false);
  });

  test("a quest is named by a quest id", () => {
    expect(ok("claimQuest", { seq: 1, questId: "first_leaves" })).toBe(false);
    expect(ok("claimQuest", { questId: "quest.sprout.first_leaves" })).toBe(false);
    expect(ok("pinQuest", { questId: "quest.sprout.timber", pinned: "yes" })).toBe(false);
  });

  test("a craft names its station with a whole cell or not at all", () => {
    const craft = GOOD_CLIENT.craft as object;
    expect(ok("craft", { ...craft, ...cell })).toBe(true);
    expect(ok("craft", { ...craft, x: 2 })).toBe(false);
    expect(ok("craft", { ...craft, x: 2, y: 1 })).toBe(false);
    expect(ok("craft", { ...craft, recipeId: "planks" })).toBe(false);
    expect(ok("craft", { ...craft, recipeId: "item.heartwood_planks" })).toBe(false);
  });

  test("a move at a machine names its cell, and its sides are inv, in or out (v0.2, 7.1)", () => {
    const move = GOOD_CLIENT.machineMove as object;
    expect(
      ok("machineMove", { ...move, from: { c: "out", slot: 0 }, to: { c: "inv", slot: 3 } }),
    ).toBe(true);
    expect(ok("machineMove", { ...move, from: { c: "container", slot: 0 } })).toBe(false);
    expect(ok("machineMove", { ...move, from: { c: "in", slot: -1 } })).toBe(false);
    expect(ok("machineMove", { ...move, z: 16 })).toBe(false);
    expect(
      ok("machineMove", { seq: 1, from: { c: "inv", slot: 0 }, to: { c: "in", slot: 0 } }),
    ).toBe(false);
  });

  test("interact only knows its twelve verbs", () => {
    const interact = GOOD_CLIENT.interact as object;
    const verbs = ["open", "till", "fill", "water", "harvest", "deposit", "collect"];
    const later = ["work", "pour", "toggle", "sleep", "wake", "enrich", "convert"];
    for (const verb of [...verbs, ...later, "upgrade", "store", "take"]) {
      expect(ok("interact", { ...interact, verb })).toBe(true);
    }
    expect(ok("interact", { ...interact, verb: "explode" })).toBe(false);
  });

  test("the only answer to the sleep vote is to stay up", () => {
    expect(ok("sleepVote", { stayUp: true })).toBe(true);
    expect(ok("sleepVote", { stayUp: false })).toBe(false);
    expect(ok("sleepVote", {})).toBe(false);
  });

  test("a chunk request asks for 1 to 16 chunks that can exist", () => {
    const coords = (count: number) => Array.from({ length: count }, () => ({ cx: 0, cy: 0 }));
    expect(ok("requestChunks", { zoneId: "home", coords: coords(16) })).toBe(true);
    expect(ok("requestChunks", { zoneId: "home", coords: coords(17) })).toBe(false);
    expect(ok("requestChunks", { zoneId: "home", coords: [] })).toBe(false);
    expect(ok("requestChunks", { zoneId: "home", coords: [{ cx: 15, cy: 0 }] })).toBe(false);
    expect(ok("requestChunks", { zoneId: "home", coords: [{ cx: 0, cy: -3 }] })).toBe(false);
    expect(ok("requestChunks", { zoneId: "", coords: coords(1) })).toBe(false);
  });

  test("appearance has three looks for each part", () => {
    expect(ok("setAppearance", { hair: 3, outfit: 0 })).toBe(false);
    expect(ok("setAppearance", { hair: 0, outfit: -1 })).toBe(false);
  });

  test("a long chat line still parses, so the host can refuse it kindly", () => {
    expect(ok("chat", { seq: 1, text: "a".repeat(balance.chat.maxLength + 1) })).toBe(true);
    expect(ok("chat", { seq: 1, text: "a".repeat(2001) })).toBe(false);
    expect(ok("chat", { seq: 1, text: "" })).toBe(false);
  });

  test("rate classes follow the table in the spec", () => {
    expect(RATE_CLASS.input).toBe("move");
    expect(RATE_CLASS.requestChunks).toBe("chunks");
    expect(RATE_CLASS.chat).toBe("chat");
    // Hooks and reel taps have a bucket of their own, so a fast reel never starves the bag.
    expect(RATE_CLASS.fishInput).toBe("minigame");
    expect(RATE_CLASS.minigameInput).toBe("minigame");
    // Build mode strokes, 2 a second (7.1).
    expect(RATE_CLASS.buildLine).toBe("build");
    const others = Object.entries(RATE_CLASS).filter(
      ([type]) =>
        !["input", "requestChunks", "chat", "fishInput", "minigameInput", "buildLine"].includes(
          type,
        ),
    );
    expect(others.every(([, rate]) => rate === "action")).toBe(true);
    expect(balance.net.rates).toEqual({
      move: { burst: 40, perSec: 30 },
      action: { burst: 20, perSec: 10 },
      chunks: { burst: 16, perSec: 4 },
      chat: { burst: 5, perSec: 0.5 },
      minigame: { burst: 20, perSec: 20 },
      build: { burst: 4, perSec: 2 },
    });
  });
});

const axe = { item: "item.wood_axe", count: 1, inst: { durability: 119 } };
const line = { from: { profileId: "p1", name: "Fern" }, text: "hi", ts: 1_800_000_000_000 };
const welcome = {
  protocolVersion: PROTOCOL_VERSION,
  sessionId: "s1",
  profileId: "p1",
  worldId: "w1",
  zoneId: "home",
  bounds: { minX: -22, minY: -22, maxX: 25, maxY: 25 },
  tick: 1200,
  devTools: null,
  character: {
    inventory: [axe, { item: "item.twig", count: 4 }, ...Array<null>(34).fill(null)],
    weapons: [
      { item: "item.twig_blade", count: 1, inst: { weapon: { stars: 2, temper: 1 } } },
      null,
      null,
    ],
    accessories: [null, null],
    armor: [
      {
        item: "item.iron_hat",
        count: 1,
        inst: { gear: { enchants: [{ id: "enchant.guarded", level: 2 }] } },
      },
      null,
      null,
    ],
    backpackCards: [],
    selected: 0,
    appearance: { hair: 1, outfit: 2 },
    activity: { kind: "craft", recipe: "recipe.wood_hoe", count: 1, endsAtTick: 1240 },
    health: 10,
    maxHearts: 5,
    pels: 0,
    journal: ["item.turnip"],
    cookbook: [],
    backpack: false,
    catches: { "fish.pond_minnow": 14 },
    bindings: {},
    combatMode: "auto",
    friendship: {
      "villager.fern": { points: 270, talkedDay: 3, giftWeek: 0, gifts: 1, scenes: [] },
    },
    chains: { "villager.fern": 1 },
  },
  chat: [line],
  flags: ["bloom.one"],
  quests: {
    done: ["quest.sprout.first_leaves"],
    claimed: ["quest.sprout.first_leaves"],
    pins: ["quest.sprout.timber"],
    progress: { "quest.sprout.timber": [0], "quest.sprout.next_tree": [1] },
  },
  skills: { "skill.foraging": { level: 3, xp: 12 } },
  modifiers: [
    { id: "modifier.woozy", untilTick: 2400 },
    { id: "modifier.spring_growth", untilTick: 3000, from: "meal" },
  ],
  clock: { day: 3, tickOfDay: 16_800 },
  weather: { today: "weather.rain", current: 2 },
  blooms: 1,
  buds: 0,
  assist: false,
  filter: true,
  owner: true,
  plots: [{ px: 1, py: 0, feature: "plot.pond" }],
  requests: [
    { villager: "villager.fern", kind: "bring", ref: { tag: "crop" }, count: 4, doneBy: null },
  ],
  merit: {
    merit: 40,
    earned: 90,
    today: [{ milestone: "milestone.daily.harvest", value: 4, target: 20, done: false }],
    lifetime: ["milestone.lifetime.place_1000"],
    licenses: ["license.cozy_bench"],
  },
  locker: [null, null],
  pet: null,
  callings: { active: null, ranks: [] },
  research: { points: {}, known: [], scanned: [] },
  mastery: { cooks: { "cook.honey_cake": 60 }, signatures: { "cook.honey_cake": "Nana's cake" } },
  districts: [],
  projects: {
    "project.town_hearth": {
      x: 7,
      y: 5,
      z: 9,
      rotation: 0,
      mul: 1.25,
      given: { "item.cobblestone": 40, "fluid.water": 2000 },
      full: false,
      done: false,
    },
  },
  orders: [{ id: 1, item: "item.turnip", count: 12, lastDay: 9, given: { a: 3 } }],
  pins: {
    shared: [{ id: "s1", zone: "zone.home", x: 3, y: -2, icon: 4, label: "Mill", by: "a" }],
    mine: [],
  },
  festival: {
    id: "festival.sprout_day",
    done: [0],
    hunt: { game: 0, endsAtTick: 900, found: { a: 4 } },
  },
  rating: {
    stars: 2.5,
    parts: {
      villagers: 0.5,
      happiness: 0.6,
      decor: 0.2,
      greenery: 0.4,
      tidiness: 1,
      projects: 0.2,
    },
  },
  caravan: { id: "caravan.sky", trades: ["recipe.trade.caravan.dye_red"] },
  sky: {
    region: "region.home_skies",
    islands: [
      {
        id: "island.mushroom_hollow",
        waystone: true,
        bossSoothed: false,
        found: ["landmark:old_cap"],
        completion: {
          landmarks: [1, 3],
          chests: [0, 4],
          secrets: [0, 2],
          camps: [1, 2],
          relics: [0, 4],
          boss: [0, 1],
        },
        treasure: [9, 27],
      },
    ],
    drifting: [{ id: "d3", kind: "drift.grove", region: "region.trade_winds", leavesDay: 9 }],
    voyage: { to: "region.shallows", arriveDay: 12 },
    song: false,
  },
  voyage: null,
  eddy: null,
  jobs: [
    {
      villager: "villager.fern",
      kind: "field",
      site: { x: 5, y: 5, z: 8 },
      chest: { x: 3, y: 5, z: 9 },
      waiting: null,
      level: 3,
      steps: 210,
      asks: null,
    },
  ],
};
const summary = {
  awaySec: 10_800,
  bankedSec: 3600,
  grown: { "species.turnip": 3 },
  trees: 1,
  made: { "item.brick": 4 },
  caught: { "item.twig": 2 },
  rainMb: 1500,
};
const sapling = { def: "te.sapling", ...cell, state: { growable: { stage: 1, thirsty: false } } };
const barrel = {
  def: "te.compost_barrel",
  x: 3,
  y: 1,
  z: 9,
  state: { accumulator: { units: 5, working: false, hasOutput: false } },
};

/** One good payload per server message that survives JSON (all but `chunk`). */
const GOOD_SERVER: Record<Exclude<ServerMessageType, "chunk">, unknown> = {
  welcome,
  zone: { zoneId: "zone.meadow_shelf", bounds: { minX: 0, minY: 0, maxX: 239, maxY: 47 } },
  zoneGrew: {
    zoneId: "home",
    bounds: { minX: -34, minY: -34, maxX: 37, maxY: 37 },
    shift: [1, 1],
  },
  fired: {
    profileId: "p1",
    villager: null,
    weapon: "weapon.twig_blade",
    attack: 0,
    x: 3.5,
    y: 4.5,
    tx: 3.5,
    ty: 5.5,
  },
  hit: {
    target: { kind: "creature", id: 4 },
    amount: 12,
    crit: false,
    heal: false,
    x: 3.5,
    y: 5.5,
  },
  telegraph: { creature: 4, attack: "bounce", x: 3.5, y: 4.5, radius: 1, landsAtTick: 1200 },
  soothed: { creature: 4, def: "creature.puffbun", x: 3.5, y: 5.5 },
  down: { profileId: "p1", seconds: 20 },
  revived: { profileId: "p1", by: null },
  dizzy: { creature: 4, untilTick: 1300 },
  companion: { villager: "villager.bram", worn: false },
  assist: { on: true },
  filter: { on: false },
  appearance: { profileId: "p1", appearance: { hair: 1, outfit: 2, skin: 3, eyes: 0, dye: "red" } },
  dungeon: {
    zoneId: "zone.meadow_shelf",
    dungeon: "dungeon.hollow_burrow",
    keys: { warren: 1 },
    keeperKey: false,
    cleared: ["room.warren_soft_tunnels"],
    solved: ["room.warren_plate_hall"],
    murals: [2],
    soothed: ["creature.old_prickle"],
    visited: ["room.warren_soft_tunnels"],
    mapFound: true,
  },
  docked: { dungeon: "dungeon.hollow_burrow", zoneId: "zone.meadow_shelf" },
  slung: { profileId: "p1", tool: "sling", x: 155.5, y: 24.5, tx: 162.2, ty: 24.5, hit: "bell" },
  dungeonEvent: {
    kind: "chestOpened",
    x: 101,
    y: 19,
    z: 9,
    by: "p1",
    items: [{ item: "item.pebble", count: 3 }],
    key: "small",
  },
  blockDelta: {
    zoneId: "home",
    changes: [
      { ...cell, block: "block.dirt" },
      { x: 3, y: 1, z: 9, block: "block.plank_stairs@n" },
      { x: 2, y: 1, z: 10, block: null },
    ],
  },
  tileEntityDelta: { zoneId: "home", changes: [sapling, barrel, { ...cell, removed: true }] },
  inventoryDelta: { container: "inv", slots: [{ slot: 3, stack: axe }] },
  containerOpen: { ...cell, slots: [null, { item: "item.dirt", count: 99 }] },
  containerClosed: cell,
  machineOpen: { ...cell, in: [null, { item: "item.clay", count: 3 }], out: [null] },
  machineState: {
    ...cell,
    in: [null],
    out: [{ item: "item.brick", count: 1 }],
    tank: { fluid: "fluid.magma", mb: 250 },
    recipe: "recipe.brick",
    doneAtTick: 900,
  },
  machineClosed: cell,
  questDelta: {
    done: ["quest.sprout.timber"],
    progress: { "quest.sprout.workbench": [0] },
    claimed: ["quest.sprout.first_leaves"],
    pins: [],
  },
  flagDelta: { set: ["bloom.one"] },
  talk: {
    villager: "villager.fern",
    line: "villager.fern.morning.1",
    trades: [{ recipeId: "recipe.trade.fern.carrot_seeds", left: 6, pels: 19, hearts: 0 }],
    missing: ["no_light"],
    buysLeft: 40,
    points: 120,
    gave: "loved",
    paid: 0,
    chain: { step: "chain.fern.1", progress: [2], ready: false },
    scene: null,
  },
  friendship: { villager: "villager.fern", points: 500, heartUp: true },
  chain: { villager: "villager.fern", step: 1 },
  scene: { villager: "villager.fern", scene: "scene.fern.4", state: "play" },
  merit: { ...welcome.merit, reached: [{ milestone: "milestone.daily.harvest", merit: 10 }] },
  locker: { slots: [{ item: "item.dirt", count: 3 }, null] },
  callings: {
    active: "calling.engineer",
    ranks: [{ calling: "calling.engineer", rank: 3, xp: 40, next: 697, capstoneReady: false }],
    rankUp: { calling: "calling.engineer", rank: 3 },
  },
  research: {
    points: { "aspect.stone": 4 },
    known: ["research.first_steps"],
    scanned: ["block.grass"],
  },
  mastery: { cooks: { "cook.jam_tart": 10 }, signatures: {} },
  vitality: { stored: 1200, cap: 5000, heartsGiven: 1 },
  charms: { slots: [{ item: "item.charm_water", count: 1 }, null], on: [false, false] },
  spells: {
    aether: 80,
    max: 130,
    glyphs: ["glyph.touch", "glyph.harvest", "glyph.area"],
    kept: [],
  },
  stars: {
    traced: ["constellation.plough"],
    attuned: "constellation.plough",
    xp: 1200,
    perks: ["constellation.plough:0"],
  },
  rites: {
    list: [{ zoneId: "home", x: 3, y: 4, z: 9, rite: "rite.plenty", by: "p1", paused: false }],
  },
  golems: {
    list: [
      {
        id: "golem.1",
        by: "p1",
        body: "clay",
        job: "harvest",
        power: "nectar",
        zoneId: "home",
        bench: { x: 2, y: 2, z: 9 },
        flags: [{ x: 7, y: 3, z: 9 }],
        take: [],
        put: [{ x: 2, y: 6, z: 9 }],
        carry: [{ item: "item.turnip", count: 2 }, null],
        x: 5,
        y: 6,
        h: 18,
        arrive: 40,
        steps: 3,
      },
    ],
  },
  districts: { list: [{ x: 4, y: 5, z: 9, kind: "farm", points: 49, level: 2 }] },
  researchPuzzle: {
    entry: "research.first_steps",
    radius: 3,
    ends: [
      { q: 3, r: 0, aspect: "aspect.stone" },
      { q: -3, r: 0, aspect: "aspect.light" },
    ],
    blocked: [{ q: 0, r: 1 }],
    hint: { q: 1, r: 0, aspect: "aspect.order" },
  },
  pet: {
    pet: { species: "pet.pup", name: "Biscuit", bag: [null, { item: "item.dirt", count: 2 }] },
    open: true,
  },
  projects: { projects: welcome.projects, opened: "project.town_hearth" },
  orders: { list: welcome.orders },
  pins: { mine: [] },
  blueprint: { code: "ABCDEFGH", name: "Mill" },
  blueprints: { list: [{ code: "ABCDEFGH", name: "Mill" }] },
  codex: { entries: ["item.pond_minnow", "mutation.golden"], sets: ["fish.pond"], pels: 120 },
  bug: { bug: "bug.ladybug", caught: true },
  museum: { items: ["item.turnip"], sets: [] },
  brewBook: {
    known: ["recipe.brew_potion_swiftness"],
    hints: [
      {
        recipe: "recipe.brew_potion_lucky",
        base: "item.wood_bucket_water",
        slots: ["item.sugar", "", "item.essence_stellar"],
        marks: ["moved", "none", "right"],
        stirs: "more",
      },
    ],
  },
  ghosts: {
    list: [
      {
        id: 1,
        name: "Mill",
        code: "ABCDEFGH",
        by: "a",
        x: 2,
        y: 3,
        z: 9,
        turn: 0,
        size: [4, 2, 2],
        filled: false,
        missing: [{ x: 2, y: 3, z: 9, what: "block.cobblestone" }],
      },
    ],
  },
  festival: { festival: welcome.festival },
  festivalResult: {
    festival: "festival.sprout_day",
    game: 0,
    places: [
      { profileId: "a", score: 9, prize: 0 },
      { villager: "villager.fern", score: 6, prize: -1 },
    ],
  },
  rating: welcome.rating,
  caravan: { caravan: welcome.caravan },
  sky: welcome.sky,
  voyage: {
    zoneId: "voyage:1",
    to: { kind: "drift", id: "d3" },
    length: 120,
    width: 24,
    riders: ["a", "b"],
    clouds: [{ x: 6, at: 30, w: 4, len: 6 }],
    pockets: [{ x: 12, at: 60 }],
    caught: [],
  },
  aboard: { at: { x: 3, y: 1, z: 9, helm: true } },
  compass: { target: { x: 20.5, y: 3.5 } },
  familiars: {
    bound: ["familiar.owl"],
    active: "familiar.owl",
    trickReady: false,
    found: { trick: "secret", at: { x: 4.5, y: 9.5 } },
  },
  helm: { x: 2, y: 3, z: 9, sails: 16 },
  probed: { pieces: [{ x: 1, y: 2, z: 9, def: "te.lever", value: 15, inputs: [] }] },
  pocket: { zoneId: "voyage:1", index: 0 },
  landed: { to: { kind: "island", id: "island.mushroom_hollow" }, found: true },
  eddy: {
    run: {
      depth: 2,
      wave: 3,
      waves: 10,
      sec: 41,
      tokens: 9,
      offers: [["might", "swift", "mend"]],
      picked: ["reach"],
    },
  },
  islandNews: { kind: "landmark", island: "island.mushroom_hollow", landmark: "old_cap" },
  service: { service: "service.hazel.recipe_of_day", items: ["item.turnip_soup"] },
  jobs: { list: welcome.jobs },
  requests: {
    list: [
      {
        villager: "villager.bram",
        kind: "bring",
        ref: { item: "item.brick" },
        count: 8,
        doneBy: "p1",
      },
    ],
  },
  plotOffer: { px: 1, py: 0, features: ["plot.pond", "plot.grove", "plot.cove"] },
  plotRaised: { px: 1, py: 0, feature: "plot.pond" },
  skillDelta: { skill: "skill.foraging", level: 3, xp: 18, gained: 6 },
  vitalsDelta: { health: 60 },
  modifierDelta: { added: [], removed: ["modifier.woozy"] },
  event: { kind: "pickup", data: { item: "item.twig", count: 2 } },
  chat: line,
  pong: { seq: 3 },
  reject: { seq: 2, reason: "too_far" },
  lectern: {
    ...cell,
    power: 10,
    cap: 3,
    offers: [
      {
        enchant: "enchant.mighty",
        level: 3,
        essence: "item.essence_blaze",
        essences: 6,
        nectar: 3000,
        rune: "item.rune_flame",
      },
    ],
  },
  enchanted: { item: "item.twig_blade", enchant: "enchant.mighty", level: 1 },
  socketed: { item: "item.twig_blade", gem: "item.ruby" },
  rituals: {
    x: 6,
    y: 4,
    z: 9,
    list: [{ ritual: "recipe.ritual_blossoming", lacks: ["item.essence_solar", "nectar"] }],
  },
  kitchen: {
    ...cell,
    can: [
      { recipeId: "cook.turnip_soup", missing: [{ item: "item.water_cup" }, { group: "veg" }] },
    ],
  },
  walletDelta: { pels: 120, gained: -10, reason: "trade" },
  crate: { ...cell, mine: [true, false, false], sold: { "item.turnip": 2 } },
  fishing: {
    state: "reeling",
    startTick: 4000,
    pattern: { periodTicks: 48, zoneFrom: 0.2, zoneTo: 0.6, hits: 1, misses: 0 },
  },
  minigame: {
    state: "play",
    session: 400,
    kind: "wheel",
    startTick: 400,
    pattern: { periodTicks: 28, zoneFrom: 0.5, zoneTo: 0.7, rounds: 3 },
    done: 1,
    good: 1,
    pressTick: 430,
  },
};

describe("server messages (7.2)", () => {
  const parses = (type: string, payload: unknown) => parseServerMessage(type, payload).ok;

  test("there are exactly these 18 messages", () => {
    expect(Object.keys(serverMessages).sort()).toEqual(
      [...Object.keys(GOOD_SERVER), "chunk"].sort(),
    );
  });

  test.each(Object.entries(GOOD_SERVER))("%s survives a JSON round trip", (type, payload) => {
    const wire: unknown = JSON.parse(JSON.stringify(payload));
    expect(parseServerMessage(type, wire)).toEqual({ ok: true, message: { type, payload } });
  });

  test.each(Object.entries(GOOD_SERVER))("%s: an extra field is refused", (type, payload) => {
    expect(parses(type, { ...(payload as object), extra: 1 })).toBe(false);
  });

  test("a chunk carries bytes, and an empty chunk carries none", () => {
    const chunk = {
      zoneId: "home",
      cx: -2,
      cy: 1,
      bytes: new Uint8Array([1, 0, 1]),
      tileEntities: [sapling],
    };
    expect(parses("chunk", chunk)).toBe(true);
    expect(parses("chunk", { ...chunk, bytes: new Uint8Array(0), tileEntities: [] })).toBe(true);
    expect(parses("chunk", { ...chunk, bytes: [1, 0, 1] })).toBe(false);
    expect(parses("chunk", { ...chunk, cx: 15 })).toBe(false);
  });

  test("welcome needs all 36 slots and a held slot on the hotbar", () => {
    const short = { ...welcome.character, inventory: welcome.character.inventory.slice(1) };
    expect(parses("welcome", { ...welcome, character: short })).toBe(false);
    expect(
      parses("welcome", { ...welcome, character: { ...welcome.character, selected: 9 } }),
    ).toBe(false);
    expect(
      parses("welcome", { ...welcome, character: { ...welcome.character, activity: null } }),
    ).toBe(true);
    const tooMuchChat = Array<typeof line>(balance.chat.historyOnJoin + 1).fill(line);
    expect(parses("welcome", { ...welcome, chat: tooMuchChat })).toBe(false);
  });

  test("a chat line says something, unless it is about someone joining or leaving", () => {
    expect(parses("chat", { ...line, text: "" })).toBe(false);
    expect(parses("chat", { ...line, text: "", about: "join" })).toBe(true);
    expect(parses("chat", { ...line, text: "", about: "leave" })).toBe(true);
    expect(parses("chat", { ...line, about: "wave" })).toBe(false);
  });

  test("an item stack is an item id, a count of at least 1, and its instance data", () => {
    const delta = (stack: unknown) =>
      parses("inventoryDelta", { container: "inv", slots: [{ slot: 0, stack }] });
    expect(delta(null)).toBe(true);
    expect(delta({ item: "item.wood_bucket_water", count: 1, inst: { charges: 4 } })).toBe(true);
    expect(delta({ item: "item.twig", count: 0 })).toBe(false);
    expect(delta({ item: "twig", count: 1 })).toBe(false);
    expect(delta({ item: "item.twig", count: 1, inst: { durability: 1, charges: 1 } })).toBe(false);
    // v0.3: quality stars, and a cooked dish's numbers.
    expect(delta({ item: "item.turnip", count: 3, inst: { stars: 2 } })).toBe(true);
    expect(delta({ item: "item.turnip", count: 1, inst: { stars: 4 } })).toBe(false);
    const dish = { stars: 1, heal: 30, buffs: [{ modifier: "modifier.woozy", sec: 60 }] };
    expect(delta({ item: "item.turnip", count: 2, inst: { dish } })).toBe(true);
    expect(delta({ item: "item.turnip", count: 1, inst: { dish: { ...dish, heal: -1 } } })).toBe(
      false,
    );
    // v0.7 (D-262): a machine picked up with the wrench keeps its slots, but never another machine.
    const machine = {
      in: [{ item: "item.cobblestone", count: 4 }, null],
      out: [null],
      sides: ["in", "out", "in", "in"],
      facing: "e",
    };
    expect(delta({ item: "item.pulverizer", count: 1, inst: { machine } })).toBe(true);
    expect(
      delta({
        item: "item.pulverizer",
        count: 1,
        inst: { machine: { in: [{ item: "item.pulverizer", count: 1, inst: { machine } }] } },
      }),
    ).toBe(false);
    expect(parses("inventoryDelta", { container: cell, slots: [{ slot: 17, stack: null }] })).toBe(
      true,
    );
    expect(parses("inventoryDelta", { container: "bag", slots: [{ slot: 0, stack: null }] })).toBe(
      false,
    );
  });

  test("what a container holds never rides along with a public tile entity", () => {
    const chest = { def: "te.wood_chest", ...cell, state: {} };
    expect(parses("tileEntityDelta", { zoneId: "home", changes: [chest] })).toBe(true);
    const leaky = { ...chest, state: { container: { slots: [axe] } } };
    expect(parses("tileEntityDelta", { zoneId: "home", changes: [leaky] })).toBe(false);
    const readyAt = {
      ...barrel,
      state: { accumulator: { units: 8, readyAtTick: 99, output: null } },
    };
    expect(parses("tileEntityDelta", { zoneId: "home", changes: [readyAt] })).toBe(false);
  });

  test("a machine shows everyone that it works, its tank and its door, never its slots (v0.2, 3.1)", () => {
    const kiln = {
      def: "te.kiln",
      ...cell,
      state: { processor: { working: true, hasOutput: false } },
    };
    const crucible = {
      def: "te.crucible",
      ...cell,
      state: {
        processor: { working: false, hasOutput: false },
        tank: { fluid: "fluid.magma", mb: 500 },
      },
    };
    const spring = { def: "te.stone_spring", ...cell, state: { generator: { count: 3 } } };
    const door = { def: "te.plank_door", ...cell, state: { door: { open: true } } };
    const changes = [kiln, crucible, spring, door];
    expect(parses("tileEntityDelta", { zoneId: "home", changes })).toBe(true);
    const leaky = { ...kiln, state: { processor: { in: [axe], out: [], recipe: null } } };
    expect(parses("tileEntityDelta", { zoneId: "home", changes: [leaky] })).toBe(false);
    const timed = { ...spring, state: { generator: { nextAtTick: 40 } } };
    expect(parses("tileEntityDelta", { zoneId: "home", changes: [timed] })).toBe(false);
  });

  test("a block that turns may say which way it faces, and nothing else may follow an id", () => {
    const delta = (block: unknown) =>
      parses("blockDelta", { zoneId: "home", changes: [{ ...cell, block }] });
    for (const facing of ["n", "e", "s", "w"]) expect(delta(`block.ladder@${facing}`)).toBe(true);
    expect(delta("block.ladder@x")).toBe(false);
    expect(delta("block.ladder@n@n")).toBe(false);
    expect(delta("ladder@n")).toBe(false);
  });

  test.each([
    { kind: "toast", data: { text: "refuse.tooFar" } },
    { kind: "pickup", data: { item: "item.dirt", count: 150 } },
    { kind: "activity", data: { activity: { kind: "fill", slot: 2, endsAtTick: 40 } } },
    { kind: "activity", data: { activity: null } },
    { kind: "respawn", data: {} },
    { kind: "saveTrouble", data: { ok: false } },
    { kind: "gift", data: { item: "item.sapling", x: 2, y: 3, z: 9 } },
  ])("event $kind parses", (event) => {
    expect(parses("event", event)).toBe(true);
  });

  test("an event of an unknown kind, or with the wrong data, is refused", () => {
    expect(parses("event", { kind: "explode", data: {} })).toBe(false);
    expect(parses("event", { kind: "pickup", data: { item: "item.dirt" } })).toBe(false);
    expect(parses("event", { kind: "respawn" })).toBe(false);
  });

  test("a chat line the host sends is never over the cap", () => {
    expect(parses("chat", { ...line, text: "a".repeat(balance.chat.maxLength) })).toBe(true);
    expect(parses("chat", { ...line, text: "a".repeat(balance.chat.maxLength + 1) })).toBe(false);
  });

  test("the Almanac messages (v0.2, 7.2) take quest and skill ids only", () => {
    const delta = GOOD_SERVER.questDelta as object;
    expect(parses("questDelta", { done: [], progress: {} })).toBe(true);
    expect(parses("questDelta", { ...delta, done: ["first_leaves"] })).toBe(false);
    expect(parses("questDelta", { ...delta, progress: { "quest.sprout.timber": [] } })).toBe(false);
    expect(parses("questDelta", { ...delta, progress: { timber: [1] } })).toBe(false);
    const eleven = Array.from({ length: 11 }, (_, i) => `quest.a.q${i}`);
    expect(parses("questDelta", { ...delta, pins: eleven })).toBe(false);
    expect(parses("questDelta", { ...delta, pins: eleven.slice(1) })).toBe(true);
    expect(parses("flagDelta", { set: [] })).toBe(false);
    const skill = GOOD_SERVER.skillDelta as object;
    expect(parses("skillDelta", { ...skill, level: 51 })).toBe(false);
    expect(parses("skillDelta", { ...skill, skill: "foraging" })).toBe(false);
    expect(parses("event", { kind: "levelUp", data: { skill: "skill.mining", level: 2 } })).toBe(
      true,
    );
    expect(parses("event", { kind: "questDone", data: { questId: "quest.sprout.timber" } })).toBe(
      true,
    );
    expect(parses("event", { kind: "questDone", data: { questId: "timber" } })).toBe(false);
  });

  test("the days: the clock, the weather, the vote and the away note (stage C)", () => {
    expect(parses("welcome", { ...welcome, away: summary })).toBe(true);
    expect(parses("welcome", { ...welcome, clock: { day: 0, tickOfDay: 0 } })).toBe(false);
    expect(parses("welcome", { ...welcome, clock: { day: 1, tickOfDay: 24_201 } })).toBe(false);
    expect(parses("welcome", { ...welcome, weather: { today: "rain", current: 0 } })).toBe(false);
    expect(parses("welcome", { ...welcome, weather: { today: "weather.rain", current: 4 } })).toBe(
      false,
    );
    expect(parses("event", { kind: "away", data: { summary } })).toBe(true);
    expect(parses("event", { kind: "away", data: { summary: { ...summary, trees: -1 } } })).toBe(
      false,
    );
    const morning = { day: 2, season: "season.spring", weather: "weather.clear" };
    expect(parses("event", { kind: "morning", data: morning })).toBe(true);
    expect(parses("event", { kind: "morning", data: { ...morning, season: "spring" } })).toBe(
      false,
    );
    expect(
      parses("event", { kind: "sleepVote", data: { secondsLeft: 60, sleepers: ["p1"] } }),
    ).toBe(true);
    expect(parses("event", { kind: "sleepVote", data: { secondsLeft: -1, sleepers: [] } })).toBe(
      false,
    );
    expect(parses("event", { kind: "nightSkipped", data: {} })).toBe(true);
    expect(parses("event", { kind: "pod", data: { outcome: "pod.gust", x: 1.5, y: 2 } })).toBe(
      true,
    );
    expect(parses("event", { kind: "pod", data: { outcome: "gust", x: 1.5, y: 2 } })).toBe(false);
    expect(parses("plotOffer", { px: 1, py: 0, features: [] })).toBe(false);
    expect(parses("plotRaised", { px: -1, py: 0, feature: "plot.pond" })).toBe(false);
    expect(parses("event", { kind: "lostAndFound", data: { item: "item.leaves", count: 3 } })).toBe(
      true,
    );
    expect(parses("event", { kind: "lostAndFound", data: { item: "item.leaves", count: 0 } })).toBe(
      false,
    );
  });

  test("reject only accepts known reasons", () => {
    expect(parses("reject", { reason: "protocol_mismatch" })).toBe(true);
    expect(parses("reject", { seq: 2, reason: "rate_limited" })).toBe(true);
    expect(parses("reject", { reason: "because" })).toBe(false);
  });
});

describe("refusal reasons (7.4)", () => {
  test("the six from M0 keep their places, so their close codes do not move", () => {
    expect(RejectReasonSchema.options.slice(0, 6)).toEqual([
      "protocol_mismatch",
      "bad_message",
      "rate_limited",
      "world_full",
      "not_allowed",
      "signed_in_elsewhere",
    ]);
    expect(RejectReasonSchema.options.slice(18, 21)).toEqual([
      "locked",
      "not_done",
      "already_claimed",
    ]);
    expect(RejectReasonSchema.options.slice(21)).toEqual([
      "needs_heat",
      "wrong_fluid",
      "tank_full",
      "tank_empty",
      "bed_taken",
      "helper_cap",
      "needs_open_side",
      "plot_cap",
      "not_adjacent",
      "needs_part",
      "sold_out",
      "not_ready",
      "not_hungry",
      "wrong_part",
      "no_slot",
      "cannot_modify",
      "worn",
      "not_formed",
      "confirm_break",
      "missing",
      "no_rod",
      "no_water",
      "no_session",
      "no_pels",
      "not_yours",
      "cannot_sell",
      "kit_tier",
      "drawer_other",
      "drawer_full",
      "backpack_worn",
      "nothing_to_undo",
      "gift_week",
      "few_hearts",
      "downed",
      "wrong_slot",
      "shut",
      "no_merit",
      "licensed",
      "no_home",
      "project_blocked",
      "seat_taken",
      "cafe_incomplete",
      "wrong_dish",
      "not_owner",
      "no_barn",
      "barn_full",
      "no_torque",
      "too_many_cells",
      "no_track",
      "cart_full",
      "not_coupled",
      "no_line",
      "no_dock",
      "not_discovered",
      "outpost",
      "no_sails",
      "pin_limit",
      "wrong_tier",
      "card_full",
      "wrong_card",
      "no_station",
      "blueprint_too_big",
      "blueprint_limit",
      "unknown_code",
      "same",
      "capstone_used",
      "no_nectar",
      "already_known",
      "no_points",
      "wrong",
      "enchant_full",
      "no_socket",
      "museum_has",
      "no_vitality",
      "min_hearts",
      "rite_incomplete",
      "golem_cap",
      "wrong_body",
      "not_night",
      "not_up",
      "wrong_trace",
      "no_starlight",
      "too_long",
      "no_aether",
    ]);
    expect(RejectReasonSchema.options).toHaveLength(105);
    for (const reason of RejectReasonSchema.options) {
      expect(rejectForCloseCode(closeCodeForReject(reason))).toBe(reason);
    }
  });

  test("every new reason a player can see has a warm line", () => {
    for (const key of [
      "refuse.tooFar",
      "refuse.blocked",
      "refuse.noSupport",
      "refuse.outOfBounds",
      "refuse.notEmpty",
      "refuse.supportsSomething",
      "refuse.missingItems",
      "refuse.inventoryFull",
      "refuse.busy",
      "refuse.wrongTarget",
      "refuse.chatTooLong",
      "refuse.locked",
      "refuse.notDone",
      "refuse.alreadyClaimed",
      "refuse.needsHeat",
      "refuse.wrongFluid",
      "refuse.tankFull",
      "refuse.tankEmpty",
      "refuse.missing",
      "refuse.noMerit",
      "refuse.licensed",
      "refuse.noHome",
    ] as const) {
      expect(en[key].length).toBeGreaterThan(5);
      expect(en[key]).not.toContain("—");
    }
  });
});

test("the protocol is at version 122", () => {
  expect(PROTOCOL_VERSION).toBe(131);
});

test("a bud opened is an event with its count (v0.7, 6.10)", () => {
  expect(parseServerMessage("event", { kind: "bud", data: { count: 1 } }).ok).toBe(true);
  expect(parseServerMessage("event", { kind: "bud", data: { count: 0 } }).ok).toBe(false);
});

describe("bindings (12)", () => {
  const good = (bindings: unknown) => ok("setBindings", { bindings });
  test("known actions with keys, chords, buttons or none are fine", () => {
    expect(good({})).toBe(true);
    expect(good({ "key.moveUp": "KeyI", "key.undo": "Ctrl+KeyZ", "pad.rotate": "b16" })).toBe(true);
    expect(good({ "key.pickBlock": "none" })).toBe(true);
    // v0.7: the capstone is bindable on both (12).
    expect(good({ "key.capstone": "KeyV", "pad.capstone": "b2" })).toBe(true);
  });
  test("an unknown action, the menu's own inputs or odd values are refused", () => {
    expect(good({ "key.menu": "KeyM" })).toBe(false);
    expect(good({ "mouse.primary": "KeyM" })).toBe(false);
    expect(good({ "pad.moveUp": "b12" })).toBe(false);
    expect(good({ "key.openBag": "Escape" })).toBe(false);
    expect(good({ "pad.openBag": "b9" })).toBe(false);
    expect(good({ "pad.openBag": "b17" })).toBe(false);
    expect(good({ "key.openBag": "Key B" })).toBe(false);
  });
  test("saved bindings keep only what is still valid", () => {
    expect(
      keepKnownBindings({ "key.openBag": "KeyB", "key.gone": "KeyG", "pad.leap": "b9" }),
    ).toEqual({ "key.openBag": "KeyB" });
  });
});

test("join options require a world and a protocol version, and nothing else", () => {
  const good = { worldId: "w1", protocolVersion: PROTOCOL_VERSION };
  expect(JoinOptionsSchema.safeParse(good).success).toBe(true);
  expect(JoinOptionsSchema.safeParse({ worldId: "w1" }).success).toBe(false);
  expect(JoinOptionsSchema.safeParse({ protocolVersion: 1 }).success).toBe(false);
  expect(JoinOptionsSchema.safeParse({ ...good, name: "x" }).success).toBe(false);
});

const parses = (type: string, payload: unknown) => parseServerMessage(type, payload).ok;

test("combat messages: a dodge flag, an equip between known slots, a hit on a player", () => {
  expect(ok("input", { seq: 1, dx: 1, dy: 0, leap: false, dodge: true, dtMs: 50 })).toBe(true);
  expect(ok("equip", { seq: 1, from: { c: "inv", slot: 0 }, to: { c: "hotbar", slot: 0 } })).toBe(
    false,
  );
  expect(
    parses("hit", {
      target: { kind: "player", profileId: "p2" },
      amount: 0,
      crit: false,
      heal: false,
      x: 1,
      y: 2,
    }),
  ).toBe(true);
  expect(parses("revived", { profileId: "p1", by: "p2" })).toBe(true);
});

test("companions: asked along or sent home, hit as companions, firing as themselves", () => {
  expect(ok("companionInvite", { seq: 1, villager: null })).toBe(true);
  expect(ok("companionInvite", { seq: 1, villager: "bram" })).toBe(false);
  expect(
    parses("hit", {
      target: { kind: "companion", villager: "villager.bram" },
      amount: 4,
      crit: false,
      heal: false,
      x: 1,
      y: 2,
    }),
  ).toBe(true);
  expect(parses("companion", { villager: null, worn: true })).toBe(true);
});

test("a hit names the weapon and attack that landed it, for its look (D-337)", () => {
  const hit = {
    target: { kind: "creature", id: 3 },
    amount: 4,
    crit: false,
    heal: false,
    x: 1,
    y: 2,
  };
  expect(parses("hit", { ...hit, weapon: "weapon.twig_blade", attack: 0 })).toBe(true);
  expect(parses("hit", { ...hit, weapon: "weapon.twig_blade", attack: 9 })).toBe(false);
});

test("statuses pack with the tick they end, and read back (issue #182)", () => {
  const statuses = [
    { id: "status.slowed", untilTick: 120 },
    { id: "status.poisoned", untilTick: 95 },
  ];
  expect(packStatuses(statuses)).toBe("status.slowed@120,status.poisoned@95");
  expect(unpackStatuses(packStatuses(statuses))).toEqual(statuses);
  expect(unpackStatuses("")).toEqual([]);
  // An older host sent the ids alone.
  expect(unpackStatuses("status.slowed")).toEqual([{ id: "status.slowed", untilTick: 0 }]);
});

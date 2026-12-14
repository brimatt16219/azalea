import { balance, livingEffects, livingLevel, livingSpent, museum } from "@azalea/content";
import { describe, expect, test } from "vitest";
import { BIG_LAWN, HOME, house, stacks, World, type House } from "../testing/game";
import { fishOfDay, seedsInSeason } from "./services";
import { enchantsOf, withEnchants } from "./gear";
import { statOf } from "./skills";
import { Draft } from "./draft";
import type { ItemStack } from "../world/tileEntities";
import type { GameEvent, Villager } from "./state";
import { VILLAGER_MOOD } from "./villagers";
import { livingEarn } from "./living";

/** Villagers' services and Tally (docs/25-milestone-v0.4-spec.md, 5.17, 5.18, 6.4a; acceptance 200 and 203). */

const HEART = balance.villagers.pointsPerHeart;
const PER_HOUR = balance.time.ticksPerHour;
const ODETTE = "villager.odette";
const ROWAN = "villager.rowan";
const TALLY = "villager.tally";
const FLOWER = "item.daisy";
/** Villagers stand at (2, 0), and players join beside them. */
const AT = { x: 2.5, y: 0.5, h: 18 };

const of = <T extends GameEvent["type"]>(world: World, type: T) =>
  world.events.filter((event): event is Extract<GameEvent, { type: T }> => event.type === type);

function settle(world: World, id: string, home: House, at = AT): void {
  const villager: Villager = {
    arrivedOnDay: 1,
    home: { x: home.bed[0], y: home.bed[1], z: home.bed[2] },
    pos: at,
    goal: "home",
    facing: "down",
    path: null,
    asleep: false,
    ...VILLAGER_MOOD,
  };
  world.state = { ...world.state, villagers: { ...world.state.villagers, [id]: villager } };
}

/** A lawn with a home, the villagers given settled in it, and Ada beside them with hearts. */
function townWith(
  villagers: string[],
  hearts = 6,
  items: (ItemStack | null)[] = [],
  extra: { def: string; at: readonly [number, number, number] }[] = [],
): World {
  const home = house();
  const world = World.of([BIG_LAWN, ...home.boxes], [...home.entities, ...extra], { hour: 9 });
  world.state = { ...world.state, blooms: 1, flags: { "bloom.1": true } };
  for (const id of villagers) settle(world, id, home);
  world.join("ada", 1.5, 0.5, items);
  const friendship = Object.fromEntries(
    villagers.map((id) => [
      id,
      { points: hearts * HEART, talkedDay: 0, giftWeek: -1, gifts: 0, scenes: [] },
    ]),
  );
  world.patch("ada", { friendship, pels: 5000 });
  return world;
}

const blade = (temper = 0, stars: 0 | 1 | 2 | 3 = 0): ItemStack => ({
  item: "item.twig_blade",
  count: 1,
  inst: { weapon: { stars, temper } },
});

const serve = (world: World, service: string, use: Record<string, unknown> = {}) =>
  world.act("ada", { type: "service", service, ...use });

describe("tempering (5.17, acceptance 203)", () => {
  test("203: a weapon goes up one level for its ingots and Pels, up to 5", () => {
    const [ingot, count] = balance.temper.ingots[0] ?? [];
    if (!ingot || !count) throw new Error("no first level");
    const world = townWith([ODETTE], 3, [blade(), ...stacks(ingot, count + 1)]);
    expect(serve(world, "service.odette.temper", { slot: 0 })).toBeUndefined();
    const held = world.player("ada").inventory[0]?.inst;
    expect(held && "weapon" in held ? held.weapon.temper : -1).toBe(1);
    expect(world.has("ada", ingot)).toBe(1);
    expect(world.player("ada").pels).toBe(5000 - 250);
    // Not enough ingots for the second level: nothing is taken.
    expect(serve(world, "service.odette.temper", { slot: 0 })).toBe("missing_items");
    expect(world.has("ada", ingot)).toBe(1);
    expect(world.player("ada").pels).toBe(5000 - 250);
    world.patch("ada", { inventory: [blade(balance.temper.maxLevel)] });
    expect(serve(world, "service.odette.temper", { slot: 0 })).toBe("not_allowed");
  });

  test("a weapon in its slot can be tempered, and the plain numbers count as level 0", () => {
    const [ingot, count] = balance.temper.ingots[0] ?? [];
    if (!ingot || !count) throw new Error("no first level");
    const world = townWith([ODETTE], 3, stacks(ingot, count));
    world.patch("ada", { weapons: [{ item: "item.twig_blade", count: 1 }, null, null] });
    expect(serve(world, "service.odette.temper", { weaponSlot: 0 })).toBeUndefined();
    const inst = world.player("ada").weapons[0]?.inst;
    expect(inst && "weapon" in inst ? inst.weapon.temper : -1).toBe(1);
  });

  test("hearts, reach, the day's uses and the purse are checked first", () => {
    const [ingot] = balance.temper.ingots[0] ?? [];
    if (!ingot) throw new Error("no first level");
    expect(serve(townWith([ODETTE], 2, [blade()]), "service.odette.temper", { slot: 0 })).toBe(
      "few_hearts",
    );
    const poor = townWith([ODETTE], 3, [blade(), ...stacks(ingot, 40)]);
    poor.patch("ada", { pels: 10 });
    expect(serve(poor, "service.odette.temper", { slot: 0 })).toBe("no_pels");
    const far = townWith([ODETTE], 3, [blade()]);
    far.patch("ada", { body: { ...far.player("ada").body, x: 20.5, y: 14.5 } });
    expect(serve(far, "service.odette.temper", { slot: 0 })).toBe("too_far");
    const busy = townWith([ODETTE], 6, [blade(), blade(), blade(), blade(), ...stacks(ingot, 40)]);
    for (const slot of [0, 1, 2]) {
      expect(serve(busy, "service.odette.temper", { slot })).toBeUndefined();
    }
    expect(serve(busy, "service.odette.temper", { slot: 3 })).toBe("sold_out");
  });

  test("rework adds a star, up to three", () => {
    const world = townWith([ODETTE], 6, [blade(0, 2)]);
    expect(serve(world, "service.odette.rework", { slot: 0 })).toBeUndefined();
    const inst = world.player("ada").inventory[0]?.inst;
    expect(inst && "weapon" in inst ? inst.weapon.stars : -1).toBe(3);
    expect(serve(world, "service.odette.rework", { slot: 0 })).toBe("not_allowed");
  });
});

describe("other services (5.17)", () => {
  test("Pip fetches a stack from a chest anywhere on the island", () => {
    const home = house();
    const world = World.of(
      [BIG_LAWN, ...home.boxes],
      [...home.entities, { def: "te.wood_chest", at: [20, 14, 9] }],
      { hour: 9 },
    );
    world.state = { ...world.state, blooms: 1, flags: { "bloom.1": true } };
    settle(world, "villager.pip", home);
    world.join("ada", 1.5, 0.5);
    world.patch("ada", {
      pels: 100,
      friendship: {
        "villager.pip": { points: 3 * HEART, talkedDay: 0, giftWeek: -1, gifts: 0, scenes: [] },
      },
    });
    const chest = world.entity(20, 14, 9);
    if (!chest) throw new Error("no chest");
    world.state = {
      ...world.state,
      zones: {
        ...world.state.zones,
        home: (() => {
          const zone = world.state.zones["home"];
          if (!zone) throw new Error("no home");
          const tileEntities = new Map(zone.tileEntities);
          tileEntities.set("20,14,9", {
            ...chest,
            state: { container: { slots: [{ item: "item.dirt", count: 7 }, null] } },
          });
          return { ...zone, tileEntities };
        })(),
      },
    };
    expect(
      serve(world, "service.pip.fetch", { cell: { x: 20, y: 14, z: 9 }, slot: 0 }),
    ).toBeUndefined();
    expect(world.has("ada", "item.dirt")).toBe(7);
    expect(world.player("ada").pels).toBe(80);
    expect(serve(world, "service.pip.fetch", { cell: { x: 20, y: 14, z: 9 }, slot: 0 })).toBe(
      "wrong_target",
    );
  });

  test("Pip looks into a chest for free, then brings the first stack of what was asked (D-126)", () => {
    const home = house();
    const world = World.of(
      [BIG_LAWN, ...home.boxes],
      [...home.entities, { def: "te.wood_chest", at: [20, 14, 9] }],
      { hour: 9 },
    );
    world.state = { ...world.state, blooms: 1, flags: { "bloom.1": true } };
    settle(world, "villager.pip", home);
    world.join("ada", 1.5, 0.5);
    world.patch("ada", {
      pels: 100,
      friendship: {
        "villager.pip": { points: 3 * HEART, talkedDay: 0, giftWeek: -1, gifts: 0, scenes: [] },
      },
    });
    const chest = world.entity(20, 14, 9);
    const zone = world.state.zones["home"];
    if (!chest || !zone) throw new Error("no chest");
    const tileEntities = new Map(zone.tileEntities);
    tileEntities.set("20,14,9", {
      ...chest,
      state: {
        container: {
          slots: [
            { item: "item.dirt", count: 3 },
            null,
            { item: "item.cobblestone", count: 9 },
            { item: "item.dirt", count: 5 },
          ],
        },
      },
    });
    world.state = {
      ...world.state,
      zones: { ...world.state.zones, home: { ...zone, tileEntities } },
    };
    const cell = { x: 20, y: 14, z: 9 };
    expect(serve(world, "service.pip.fetch", { cell })).toBeUndefined();
    expect(of(world, "service")[0]?.items).toEqual(["item.dirt", "item.cobblestone"]);
    expect(world.player("ada").pels).toBe(100);
    expect(world.state.daily["service:service.pip.fetch:ada"]).toBeUndefined();
    expect(serve(world, "service.pip.fetch", { cell, item: "item.cobblestone" })).toBeUndefined();
    expect(world.has("ada", "item.cobblestone")).toBe(9);
    expect(serve(world, "service.pip.fetch", { cell, item: "item.dirt" })).toBeUndefined();
    expect(world.has("ada", "item.dirt")).toBe(3);
    expect(serve(world, "service.pip.fetch", { cell, item: "item.cobblestone" })).toBe(
      "wrong_target",
    );
    expect(world.player("ada").pels).toBe(60);
  });

  test("Hazel teaches a dish not yet known, and Coral names the fish of the day", () => {
    const world = townWith(["villager.hazel", "villager.coral"], 3);
    expect(serve(world, "service.hazel.recipe_of_day")).toBeUndefined();
    const [taught] = of(world, "service");
    expect(taught?.items).toHaveLength(1);
    expect(world.player("ada").cookbook).toContain(taught?.items[0]);
    expect(serve(world, "service.hazel.recipe_of_day")).toBe("sold_out");
    expect(serve(world, "service.coral.fish_of_day")).toBeUndefined();
    const fish = fishOfDay(new Draft(world.state, world.ctx, world.state.tick));
    expect(fish).toBeDefined();
    expect(world.state.daily["fish_of_day:ada"]).toBe(1);
  });

  test("Fern reads a farmland and swaps three seeds for one in season", () => {
    const world = townWith(["villager.fern"], 6, stacks("item.turnip_seeds", 5));
    // The lawn is grass, not farmland.
    expect(serve(world, "service.fern.soil_reading", { cell: { x: 0, y: 3, z: 8 } })).toBe(
      "wrong_target",
    );
    const inSeason = seedsInSeason(new Draft(world.state, world.ctx, world.state.tick));
    const want = inSeason.find((item) => item !== "item.turnip_seeds");
    if (!want) throw new Error("no other seed this season");
    expect(serve(world, "service.fern.seed_swap", { slot: 0, item: "item.turnip_seeds" })).toBe(
      "wrong_target",
    );
    expect(serve(world, "service.fern.seed_swap", { slot: 0, item: want })).toBeUndefined();
    expect(world.has("ada", "item.turnip_seeds")).toBe(5 - balance.services.seedSwap);
    expect(world.has("ada", want)).toBe(1);
  });

  test("Posy dyes an outfit, or a piece picked anywhere, with a dye of her own (D-135)", () => {
    const CHAIR = [14, 3, 9] as const;
    const world = townWith(["villager.posy"], 3, [], [{ def: "te.puff_chair", at: CHAIR }]);
    expect(serve(world, "service.posy.dye", { item: "item.dirt" })).toBe("wrong_target");
    expect(serve(world, "service.posy.dye", { item: "item.dye_blue" })).toBeUndefined();
    expect(of(world, "outfitDye")).toEqual([{ type: "outfitDye", profileId: "ada", dye: "blue" }]);
    // 40 Pels a dye (the service's own price).
    expect(world.player("ada").pels).toBe(5000 - 40);
    const cell = { x: CHAIR[0], y: CHAIR[1], z: CHAIR[2] };
    expect(serve(world, "service.posy.dye", { item: "item.dye_red", cell })).toBeUndefined();
    const chair = world.state.zones["home"]?.tileEntities.get(CHAIR.join(","));
    expect(chair?.state.dye).toBe("red");
    // The same dye again leaves it as it is, and costs nothing.
    const pels = world.player("ada").pels;
    expect(serve(world, "service.posy.dye", { item: "item.dye_red", cell })).toBe("wrong_target");
    expect(world.player("ada").pels).toBe(pels);
    expect(world.has("ada", "item.dye_red")).toBe(0);
  });
});

describe("Tally's thanks (5.18, acceptance 200)", () => {
  const EIGHT = [
    TALLY,
    "villager.fern",
    "villager.bram",
    "villager.pip",
    "villager.wren",
    "villager.odette",
    "villager.hazel",
    "villager.coral",
  ];

  /** Ticks over the next hour's start. */
  function hourPasses(world: World): void {
    const at = world.state.clock.tickOfDay;
    const next = (Math.floor(at / PER_HOUR) + 1) * PER_HOUR - 1;
    world.state = { ...world.state, clock: { ...world.state.clock, tickOfDay: next } };
    world.tick();
  }

  const purse = (world: World, who = "ada") => world.state.villagers[TALLY]?.purse[who] ?? 0;

  test("200: each player's purse fills by housed villagers an hour, scaled by happiness", () => {
    const world = townWith(EIGHT, 0);
    world.join("bea", 2.5, 1.5);
    hourPasses(world);
    const [low, high] = balance.treasurer.happiness;
    const mul = low + ((high - low) * balance.happiness.base) / 100;
    const hour = balance.treasurer.perVillagerHour * 8 * mul;
    expect(purse(world)).toBeCloseTo(hour);
    expect(purse(world, "bea")).toBeCloseTo(hour);
    // A happier Tally fills it faster.
    const tally = world.state.villagers[TALLY];
    if (!tally) throw new Error("no Tally");
    world.state = {
      ...world.state,
      villagers: { ...world.state.villagers, [TALLY]: { ...tally, happiness: 100 } },
    };
    hourPasses(world);
    expect(purse(world)).toBeCloseTo(hour + balance.treasurer.perVillagerHour * 8 * high);
  });

  test("200: the purse stops at the cap, pays all on a talk, and banked time adds nothing", () => {
    const world = townWith(EIGHT, 0);
    for (let i = 0; i < 60; i++) hourPasses(world);
    const [low, high] = balance.treasurer.happiness;
    const happiness = world.state.villagers[TALLY]?.happiness ?? 0;
    const cap = balance.treasurer.cap * (low + ((high - low) * happiness) / 100);
    expect(purse(world)).toBeCloseTo(cap);
    const before = purse(world);
    world.catchUp(5 * PER_HOUR);
    expect(purse(world)).toBe(before);
    // Only Tally stands by Ada now.
    world.state = {
      ...world.state,
      villagers: Object.fromEntries(
        Object.entries(world.state.villagers).map(([id, one]) => [
          id,
          { ...one, pos: id === TALLY ? AT : { x: 16.5, y: 14.5, h: 18 }, path: null },
        ]),
      ),
    };
    world.patch("ada", { body: { ...world.player("ada").body, x: 1.5, y: 0.5 } });
    const pels = world.player("ada").pels;
    expect(world.act("ada", { type: "interact", verb: "talk", x: 2, y: 0, z: 9 })).toBe(undefined);
    expect(world.player("ada").pels).toBe(pels + Math.floor(before));
    expect(purse(world)).toBeLessThan(1);
    expect(of(world, "wallet").slice(-1)[0]).toMatchObject({ reason: "thanks" });
  });

  test("a night skip fills it for the hours it passes", () => {
    const world = townWith(EIGHT, 0);
    world.catchUp(3 * PER_HOUR, { calendar: true });
    const [low, high] = balance.treasurer.happiness;
    const mul = low + ((high - low) * balance.happiness.base) / 100;
    expect(purse(world)).toBeCloseTo(3 * balance.treasurer.perVillagerHour * 8 * mul);
  });

  test("nothing fills before Tally has a home", () => {
    const world = townWith(EIGHT.slice(1), 0);
    hourPasses(world);
    expect(world.state.villagers[TALLY]).toBeUndefined();
  });
});

describe("Fennick appraises relics (5.1)", () => {
  const FENNICK = "villager.fennick";
  const RELIC = "item.relic_clock_hand";
  const price = Math.round(balance.economy.prices.relic * balance.services.appraiseMul);

  test("a relic is bought for half again its price, and its story is told", () => {
    const world = townWith([FENNICK], 3, [{ item: RELIC, count: 2 }]);
    world.events = [];
    expect(serve(world, "service.fennick.appraise", { slot: 0 })).toBeUndefined();
    expect(world.has("ada", RELIC)).toBe(1);
    expect(world.player("ada").pels).toBe(5000 + price);
    expect(of(world, "service")).toMatchObject([{ items: [RELIC] }]);
    expect(world.state.counters["appraised"]).toBe(1);
  });

  test("only a relic, and only with 3 hearts", () => {
    const world = townWith([FENNICK], 3, stacks("item.twig", 3));
    expect(serve(world, "service.fennick.appraise", { slot: 0 })).toBe("wrong_target");
    expect(world.player("ada").pels).toBe(5000);
    const shy = townWith([FENNICK], 2, [{ item: RELIC, count: 1 }]);
    expect(serve(shy, "service.fennick.appraise", { slot: 0 })).toBe("few_hearts");
  });
});

describe("Fennick's dig (D-186)", () => {
  test("he buries something at home for today, and a shovel there digs it up once", () => {
    const world = townWith(["villager.fennick"], 6, [{ item: "item.stone_shovel", count: 1 }]);
    world.events = [];
    expect(serve(world, "service.fennick.dig")).toBeUndefined();
    const told = of(world, "service")[0]?.items[0] ?? "";
    const [x, y] = told.split(",").map(Number);
    if (x === undefined || y === undefined) throw new Error("no spot");
    expect(world.player("ada").pels).toBe(5000 - 50);
    world.patch("ada", {
      selected: 0,
      body: { ...world.player("ada").body, x: x + 1.5, y: y + 0.5 },
    });
    const at = { type: "interact", verb: "dig", x, y, z: 8 } as const;
    expect(world.act("ada", at)).toBeUndefined();
    expect(world.has("ada", "item.satchel_common")).toBe(1);
    expect(world.act("ada", at)).toBe("wrong_target");
    // Once a day.
    world.patch("ada", { body: { ...world.player("ada").body, x: 1.5, y: 0.5 } });
    expect(serve(world, "service.fennick.dig")).toBe("sold_out");
  });
});

describe("Tansy's glass (D-189)", () => {
  const TANSY = "villager.tansy";

  test("she frames up to 4 panes at a visit, colored ones too", () => {
    const world = townWith([TANSY], 3, [{ item: "item.glass_rose", count: 6 }]);
    expect(serve(world, "service.tansy.frame_window", { slot: 0 })).toBeUndefined();
    expect(world.has("ada", "item.glass_rose")).toBe(6 - balance.services.framePanes);
    expect(world.has("ada", "item.glass_window")).toBe(balance.services.framePanes);
    expect(world.player("ada").pels).toBe(5000 - 30);
    expect(world.state.counters["framed"]).toBe(balance.services.framePanes);
  });

  test("a keepsake takes one flower, at 6 hearts, and only a flower", () => {
    const world = townWith([TANSY], 6, [{ item: FLOWER, count: 2 }, ...stacks("item.twig", 1)]);
    expect(serve(world, "service.tansy.keepsake", { slot: 1 })).toBe("wrong_target");
    expect(serve(world, "service.tansy.keepsake", { slot: 0 })).toBeUndefined();
    expect(world.has("ada", FLOWER)).toBe(1);
    expect(world.has("ada", "item.glass_keepsake")).toBe(1);
    expect(world.state.counters["keepsakes"]).toBe(1);
    const shy = townWith([TANSY], 5, [{ item: FLOWER, count: 1 }]);
    expect(serve(shy, "service.tansy.keepsake", { slot: 0 })).toBe("few_hearts");
  });
});

describe("Greta (v0.5, 5.1, D-194)", () => {
  const GRETA = "villager.greta";
  const sabre = (temper = 0): ItemStack => ({
    item: "item.skysilver_sabre",
    count: 1,
    inst: { weapon: { stars: 0, temper } },
  });

  test("a spar pays Combat XP once a day", () => {
    const world = townWith([GRETA], 2);
    expect(serve(world, "service.greta.spar")).toBeUndefined();
    const combat = world.player("ada").skills["skill.combat"];
    const gained = of(world, "skill").find((one) => one.skill === "skill.combat")?.gained;
    expect(gained).toBe(balance.services.sparXp);
    expect(combat).toBeDefined();
    expect(serve(world, "service.greta.spar")).toBe("sold_out");
  });

  test("Greta tempers skysilver only, and Odette leaves it to her", () => {
    const world = townWith([GRETA, ODETTE], 6, [
      sabre(),
      blade(),
      ...stacks("item.skysilver_ingot", 2),
    ]);
    expect(serve(world, "service.greta.temper", { slot: 1 })).toBe("wrong_target");
    expect(serve(world, "service.odette.temper", { slot: 0 })).toBe("wrong_target");
    expect(serve(world, "service.greta.temper", { slot: 0 })).toBeUndefined();
    const inst = world.player("ada").inventory[0]?.inst;
    expect(inst && "weapon" in inst ? inst.weapon.temper : -1).toBe(1);
    expect(world.has("ada", "item.skysilver_ingot")).toBe(0);
  });

  test("the fourth and fifth levels ask ember coal, and nothing is taken when short", () => {
    const [[, ingots] = [], [, coal] = []] = balance.temper.skysilver[3] ?? [];
    if (!ingots || !coal) throw new Error("no fourth level");
    const short = townWith([GRETA], 6, [sabre(3), ...stacks("item.skysilver_ingot", ingots)]);
    expect(serve(short, "service.greta.temper", { slot: 0 })).toBe("missing_items");
    expect(short.has("ada", "item.skysilver_ingot")).toBe(ingots);
    const world = townWith([GRETA], 6, [
      sabre(3),
      ...stacks("item.skysilver_ingot", ingots),
      ...stacks("item.ember_coal", coal),
    ]);
    expect(serve(world, "service.greta.temper", { slot: 0 })).toBeUndefined();
    expect(world.has("ada", "item.ember_coal")).toBe(0);
    world.patch("ada", { inventory: [sabre(5)] });
    expect(serve(world, "service.greta.temper", { slot: 0 })).toBe("not_allowed");
  });
});

describe("Odette's unset and gear kept by her services (v0.7, 5.11, acceptance 325)", () => {
  test("325: unset gives every gem back for her Pels, and tempering keeps a weapon's gear", () => {
    const set: ItemStack = {
      item: "item.twig_blade",
      count: 1,
      inst: {
        weapon: { stars: 0, temper: 0 },
        gear: {
          rarity: "rare",
          sockets: ["item.ruby"],
          enchants: [{ id: "enchant.mighty", level: 1 }],
        },
      },
    };
    const world = townWith([ODETTE], 3, [set]);
    expect(serve(world, "service.odette.unset", { slot: 0 })).toBeUndefined();
    expect(world.has("ada", "item.ruby")).toBe(1);
    expect(world.player("ada").inventory[0]?.inst?.gear?.sockets).toEqual([null]);
    expect(world.player("ada").pels).toBe(5000 - balance.rarity.unsetPels);
    // Nothing left to take out: refused, and nothing is paid.
    expect(serve(world, "service.odette.unset", { slot: 0 })).toBe("missing_items");
    expect(world.player("ada").pels).toBe(5000 - balance.rarity.unsetPels);
    const [ingot, count] = balance.temper.ingots[0] ?? [];
    if (!ingot || !count) throw new Error("no first level");
    world.patch("ada", { inventory: [set, ...stacks(ingot, count)] });
    expect(serve(world, "service.odette.temper", { slot: 0 })).toBeUndefined();
    expect(world.player("ada").inventory[0]?.inst?.gear?.enchants).toEqual([
      { id: "enchant.mighty", level: 1 },
    ]);
  });
});

describe("Wick's services (v0.7, 5.1, D-267, acceptance 322)", () => {
  const WICK = "villager.wick";
  const mighty = { id: "enchant.mighty", level: 2 };
  const keen = { id: "enchant.keen", level: 1 };

  test("322: Wick lifts one enchant of a piece onto a page, for 80 Pels, once a day", () => {
    const world = townWith([WICK], 4, [withEnchants(blade(), [mighty, keen])]);
    expect(serve(world, "service.wick.lift_enchant", { slot: 0 })).toBe("wrong_target");
    expect(serve(world, "service.wick.lift_enchant", { slot: 0, enchant: "enchant.quick" })).toBe(
      "missing_items",
    );
    expect(world.player("ada").pels).toBe(5000);
    expect(
      serve(world, "service.wick.lift_enchant", { slot: 0, enchant: "enchant.mighty" }),
    ).toBeUndefined();
    expect(enchantsOf(world.player("ada").inventory[0])).toEqual([keen]);
    const page = world.player("ada").inventory.find((one) => one?.item === "item.enchanted_page");
    expect(page?.inst).toEqual({ page: mighty });
    expect(world.player("ada").pels).toBe(5000 - 80);
    // A page held counts for nothing: it is not gear.
    const slot = world.player("ada").inventory.indexOf(page ?? null);
    world.patch("ada", { selected: slot });
    const draft = new Draft(world.state, world.ctx, world.state.tick);
    expect(statOf(draft, world.player("ada"), ["attackPower"]).add).toBe(0);
    expect(serve(world, "service.wick.lift_enchant", { slot: 0, enchant: "enchant.keen" })).toBe(
      "sold_out",
    );
  });

  test("Wick binds a Shared Note of an entry we know, with no paper or ink, for 40 Pels", () => {
    const world = townWith([WICK], 3);
    expect(serve(world, "service.wick.copy_note", { entry: "research.first_steps" })).toBe(
      "locked",
    );
    world.patch("ada", {
      research: { points: {}, known: ["research.first_steps"], scanned: [] },
    });
    expect(
      serve(world, "service.wick.copy_note", { entry: "research.first_steps" }),
    ).toBeUndefined();
    const note = world.player("ada").inventory.find((one) => one?.item === "item.shared_note");
    expect(note?.inst).toEqual({ note: "research.first_steps" });
    expect(world.player("ada").pels).toBe(5000 - 40);
    expect(serve(world, "service.wick.lift_enchant", { slot: 0, enchant: "x" })).toBe("few_hearts");
  });
});

describe("the Wandering Archivist (v0.8, 5.14)", () => {
  const ARCHIVIST = "villager.archivist";
  const relicSets = () => museum.sets.filter((set) => set.wing === "relics");

  test("restore a relic turns three fragments into a relic the museum does not show", () => {
    const world = townWith([ARCHIVIST], 6, stacks("item.relic_fragment", 4));
    const [first] = relicSets();
    world.state = { ...world.state, museum: [...(first?.items.slice(0, 1) ?? [])] };
    expect(serve(world, "service.archivist.restore_relic")).toBeUndefined();
    const bag = world.player("ada").inventory;
    expect(world.has("ada", "item.relic_fragment")).toBe(1);
    const relic = bag.find((one) => one && one.item !== "item.relic_fragment");
    expect(relicSets().flatMap((set) => set.items)).toContain(relic?.item);
    expect(relic?.item).not.toBe(first?.items[0]);
    expect(world.player("ada").pels).toBe(5000 - 60);
    // One fragment is not enough, and nothing is taken.
    expect(serve(world, "service.archivist.restore_relic")).toBe("missing");
    expect(world.has("ada", "item.relic_fragment")).toBe(1);
  });

  test("appraise a set names the set nearest whole and what it lacks, and needs 3 hearts", () => {
    const set = relicSets()[0];
    if (!set) throw new Error("no relic set");
    const world = townWith([ARCHIVIST], 3);
    expect(serve(world, "service.archivist.appraise_set")).toBe("wrong_target");
    world.state = { ...world.state, museum: set.items.slice(1) };
    world.events = [];
    expect(serve(world, "service.archivist.appraise_set")).toBeUndefined();
    const told = world.events.find((one) => one.type === "service");
    expect(told?.type === "service" && told.items).toEqual([set.id, set.items[0]]);
    expect(serve(townWith([ARCHIVIST], 2), "service.archivist.appraise_set")).toBe("few_hearts");
  });
});

describe("living armor (v0.9, 5.2, acceptance 377)", () => {
  const top = (living?: Record<string, number>): ItemStack => ({
    item: "item.sapsteel_top",
    count: 1,
    ...(living ? { inst: { living } } : {}),
  });
  const pointsWorn = (world: World) => {
    const inst = world.player("ada").armor[1]?.inst;
    return inst && "living" in inst ? inst.living : {};
  };

  test("377: a worn piece gains points by its verbs, slowly, and levels give their effects", () => {
    const world = townWith([], 0);
    world.patch("ada", { armor: [null, top(), null] });
    const per = balance.living.per;
    const draft = new Draft(world.state, world.ctx, world.state.tick);
    // Not quite a point of crops: nothing lands on the piece yet.
    livingEarn(draft, "ada", "green", per.green - 1);
    expect(draft.player("ada")?.armor[1]?.inst).toBeUndefined();
    livingEarn(draft, "ada", "green", 1);
    livingEarn(draft, "ada", "tough", per.tough * 6);
    world.state = draft.finish();
    expect(pointsWorn(world)).toEqual({ green: 1, tough: 6 });
    // 2 then 4 points: level 2 of tough hide, worth its defense.
    expect(livingLevel(6)).toBe(2);
    expect(livingEffects({ tough: 6 })).toEqual([
      { stat: "defense", op: "add", value: 2 * balance.living.toughDefense },
    ]);
    // Nothing is learned without a living piece on.
    world.patch("ada", { armor: [null, null, null] });
    const bare = new Draft(world.state, world.ctx, world.state.tick);
    livingEarn(bare, "ada", "keen", per.keen * 3);
    expect(bare.player("ada")?.livingToward?.keen).toBeUndefined();
  });

  test("377: a piece holds its budget, and walking teaches quick feet", () => {
    const world = townWith([], 0);
    world.patch("ada", { armor: [null, top({ keen: balance.living.budget - 1 }), null] });
    const draft = new Draft(world.state, world.ctx, world.state.tick);
    livingEarn(draft, "ada", "quick", balance.living.per.quick * 5);
    world.state = draft.finish();
    expect(pointsWorn(world)).toEqual({ keen: balance.living.budget - 1, quick: 1 });
    expect(livingSpent(pointsWorn(world))).toBe(balance.living.budget);
    // Walking counts tiles toward quick feet.
    world.patch("ada", { armor: [null, top(), null], livingToward: {} });
    world.walk("ada", 1, 0, 20);
    expect(world.player("ada").livingToward?.quick ?? 0).toBeGreaterThan(0);
  });

  test("377: Rowan resets a piece for free once a day, worn or in the bag", () => {
    const world = townWith([ROWAN], 3, [top({ tough: 6 })]);
    world.patch("ada", { armor: [null, top({ quick: 2 }), null] });
    expect(serve(world, "service.rowan.reset_living", { armorSlot: 1 })).toBeUndefined();
    expect(world.player("ada").armor[1]).toEqual(top());
    expect(world.player("ada").pels).toBe(5000);
    // Once a day.
    expect(serve(world, "service.rowan.reset_living", { slot: 0 })).not.toBeUndefined();
    expect(world.player("ada").inventory[0]).toEqual(top({ tough: 6 }));
  });

  test("a piece with nothing learned is refused, and the day's use is kept", () => {
    const world = townWith([ROWAN], 3, [top()]);
    expect(serve(world, "service.rowan.reset_living", { slot: 0 })).toBe("missing_items");
  });
});

describe("Astra (v0.9, 5.7, D-357)", () => {
  const ASTRA = "villager.astra";

  test("tonight's sky names what is up and the next star shower", () => {
    const world = townWith([ASTRA], 3);
    expect(serve(world, "service.astra.tonights_sky")).toBeUndefined();
    const told = of(world, "service").at(-1);
    expect(told?.items?.length ?? 0).toBeGreaterThanOrEqual(1);
  });

  test("copies a traced constellation onto a star chart, which teaches it to a friend", () => {
    const world = townWith([ASTRA], 3);
    expect(serve(world, "service.astra.copy_constellation", { line: "constellation.plough" })).toBe(
      "locked",
    );
    world.patch("ada", { stars: { traced: ["constellation.plough"], xp: 0, perks: [] } });
    expect(
      serve(world, "service.astra.copy_constellation", { line: "constellation.plough" }),
    ).toBeUndefined();
    const slot = world.player("ada").inventory.findIndex((one) => one?.item === "item.star_chart");
    const chart = world.player("ada").inventory[slot];
    expect(chart?.inst).toEqual({ chart: "constellation.plough" });
    // A friend reads it and has traced it.
    world.join("bea", 1.5, 1.5, chart ? [chart] : []);
    expect(world.act("bea", { type: "useItem", slot: 0 })).toBeUndefined();
    expect(world.player("bea").stars?.traced).toEqual(["constellation.plough"]);
    expect(world.act("bea", { type: "useItem", slot: 0 })).toBe("already_known");
  });
});

describe("Sable (v0.9, 5.7, D-360)", () => {
  const SABLE = "villager.sable";
  const pick = {
    name: "Pick",
    color: 0,
    form: "glyph.touch",
    effects: [{ glyph: "glyph.harvest", augments: ["glyph.area"] }],
  };

  test("reads a spell's glyphs, and moves a spell to a holder that fits it", () => {
    const world = townWith([SABLE], 3);
    const inventory = [...world.player("ada").inventory];
    inventory[20] = { item: "item.spell_parchment", count: 1, inst: { spell: pick } };
    inventory[21] = { item: "item.spellbook_apprentice", count: 1 };
    world.patch("ada", { inventory });
    const slotOf = (item: string) =>
      world.player("ada").inventory.findIndex((one) => one?.item === item);
    const from = slotOf("item.spell_parchment");
    expect(serve(world, "service.sable.read_spell", { slot: from })).toBeUndefined();
    expect(of(world, "service").at(-1)?.items).toEqual([
      "glyph.touch",
      "glyph.harvest",
      "glyph.area",
    ]);
    const to = slotOf("item.spellbook_apprentice");
    expect(serve(world, "service.sable.reinscribe", { slot: from, to })).toBeUndefined();
    expect(world.player("ada").inventory[to]?.inst).toEqual({ spell: pick });
    expect(world.player("ada").inventory[from]?.inst).toBeUndefined();
  });
});

describe("Otis's services (v0.9, 5.7, D-370)", () => {
  const OTIS = "villager.otis";
  const BENCH = { x: 6, y: 6, z: 9 };

  function workshop(items: (ItemStack | null)[] = []): World {
    const world = townWith([OTIS], 6, items, [
      { def: "te.golem_bench", at: [BENCH.x, BENCH.y, BENCH.z] },
    ]);
    world.state = { ...world.state, flags: { ...world.state.flags, "freed.villager.otis": true } };
    world.state = {
      ...world.state,
      golems: [
        {
          id: "golem.1",
          by: "ada",
          body: "clay",
          job: "harvest",
          power: "nectar",
          zone: HOME,
          bench: BENCH,
          flags: [],
          take: [],
          put: [],
          carry: [{ item: "item.turnip", count: 3 }, null],
          at: { x: BENCH.x + 0.5, y: BENCH.y + 1.5, h: 18 },
          steps: 0,
        },
      ],
    };
    return world;
  }
  const golem = (world: World) => world.state.golems?.[0];

  test("winding a golem makes it work twice as fast for a game hour, once at a time", () => {
    const world = workshop();
    expect(serve(world, "service.otis.wind_golem", { cell: { x: 1, y: 1, z: 9 } })).toBe(
      "wrong_target",
    );
    expect(serve(world, "service.otis.wind_golem", { cell: BENCH })).toBeUndefined();
    const until = golem(world)?.woundUntil ?? 0;
    expect(until - world.state.tick).toBe(PER_HOUR);
    expect(serve(world, "service.otis.wind_golem", { cell: BENCH })).toBe("already_claimed");
  });

  test("tuning moves the core into a body from the bag, and gives the old one back", () => {
    const world = workshop([{ item: "item.golem_body_copper", count: 1 }]);
    expect(serve(world, "service.otis.tune_core", { cell: BENCH, slot: 0 })).toBeUndefined();
    expect(golem(world)?.body).toBe("copper");
    expect(golem(world)?.job).toBe("harvest");
    // Its load stays with it.
    expect(golem(world)?.carry[0]).toEqual({ item: "item.turnip", count: 3 });
    expect(world.has("ada", "item.golem_body_clay")).toBe(1);
    expect(world.has("ada", "item.golem_body_copper")).toBe(0);
  });

  test("a body that cannot take the core's job is refused, and nothing is taken", () => {
    const world = workshop([{ item: "item.golem_body_copper", count: 1 }]);
    world.state = {
      ...world.state,
      golems: (world.state.golems ?? []).map((one) => ({ ...one, job: "build" })),
    };
    expect(serve(world, "service.otis.tune_core", { cell: BENCH, slot: 0 })).toBe("wrong_body");
    expect(world.has("ada", "item.golem_body_copper")).toBe(1);
  });
});

import { balance } from "@azalea/content";
import { describe, expect, test } from "vitest";
import { BIG_LAWN, defs, LAWN, World, stacks } from "../testing/game";
import type { ItemStack } from "../world/tileEntities";
import type { GameEvent, Villager } from "./state";
import { VILLAGER_MOOD } from "./villagers";

/** Pels, the shipping crate and villager trades (docs/24-milestone-v0.3-spec.md, 6.9). */

const DAY = balance.time.hoursPerDay * balance.time.ticksPerHour;
const CRATE = { x: 2, y: 1, z: 9 };
const TURNIP = "item.turnip";

function of<T extends GameEvent["type"]>(world: World, type: T) {
  return world.events.filter((event): event is Extract<GameEvent, { type: T }> => {
    return event.type === type;
  });
}

const price = (item: string) => {
  const found = defs.item(item)?.sellPrice;
  if (found === undefined) throw new Error(`${item} has no price`);
  return found;
};

const starred = (item: string, count: number, stars: 0 | 1 | 2 | 3, mutation?: string) =>
  ({ item, count, inst: { stars, ...(mutation ? { mutation } : {}) } }) as ItemStack;

function crateWorld(): World {
  return World.of([LAWN], [{ def: "te.shipping_crate", at: [2, 1, 9] }], { hour: 12 });
}

/** Runs the clock to the next 6:00 (the morning pass runs). */
function nextMorning(world: World): void {
  const day = world.state.clock.day;
  world.step({ type: "setClock", day, tickOfDay: DAY - 1 });
  world.tick(1);
  expect(world.state.clock.day).toBe(day + 1);
}

const ship = (world: World, who: string, selected = 0) => {
  world.patch(who, { selected });
  return world.act(who, { type: "interact", verb: "ship", ...CRATE });
};

const crateSlots = (world: World) => world.entity(2, 1, 9)?.state.container?.slots ?? [];
const crateOwners = (world: World) => world.entity(2, 1, 9)?.state.container?.owners ?? [];

describe("the shipping crate (test 128)", () => {
  test("pays each stack to whoever put it in, at 6:00, with stars, mutation and the dip", () => {
    const mutation = defs.mutations[0];
    if (!mutation) throw new Error("no mutation");
    const world = crateWorld()
      .join("ada", 1.5, 1.5, [starred(TURNIP, 4, 2)])
      .join("bo", 3.5, 2.5, [starred(TURNIP, 3, 0, mutation.id)]);
    expect(ship(world, "ada")).toBeUndefined();
    expect(ship(world, "bo")).toBeUndefined();
    // Two stacks, one for each.
    expect(crateSlots(world).filter(Boolean)).toHaveLength(2);
    expect(crateOwners(world).slice(0, 2)).toEqual(["ada", "bo"]);
    expect(world.player("ada").pels).toBe(0);

    world.events = [];
    nextMorning(world);
    const unit = price(TURNIP);
    const ada = Math.round(unit * (balance.economy.starPrice[2] ?? 1) * 4);
    // The second stack of turnips today sells 5 percent lower.
    const bo = Math.round(unit * mutation.priceMul * 3 * (1 - balance.economy.dipPerStack));
    expect(world.player("ada").pels).toBe(ada);
    expect(world.player("bo").pels).toBe(bo);
    expect(crateSlots(world).every((slot) => slot === null)).toBe(true);
    expect(world.state.sold[TURNIP]).toBe(2);
    expect(world.state.counters["sold:item.turnip"]).toBe(7);
    expect(world.state.counters["earned:crate"]).toBe(ada + bo);
    expect(of(world, "payout").map((event) => [event.profileId, event.away])).toEqual([
      ["ada", false],
      ["bo", false],
    ]);
    expect(of(world, "wallet").find((e) => e.profileId === "ada")).toMatchObject({
      pels: ada,
      gained: ada,
      reason: "crate",
    });
  });

  test("the dip resets each morning", () => {
    const world = crateWorld().join("ada", 1.5, 1.5, [
      ...stacks(TURNIP, 5),
      ...stacks(TURNIP, 5),
      ...stacks(TURNIP, 5),
    ]);
    // Two stacks in slot 0 and 1: the second is dipped.
    world.act("ada", { type: "interact", verb: "open", ...CRATE });
    world.act("ada", {
      type: "moveItem",
      from: { c: "inv", slot: 0 },
      to: { c: "container", slot: 0 },
      count: 5,
    });
    world.act("ada", {
      type: "moveItem",
      from: { c: "inv", slot: 1 },
      to: { c: "container", slot: 1 },
      count: 5,
    });
    nextMorning(world);
    const full = Math.round(price(TURNIP) * 5);
    const dipped = Math.round(price(TURNIP) * 5 * (1 - balance.economy.dipPerStack));
    expect(world.player("ada").pels).toBe(full + dipped);

    // The next morning the price is whole again.
    world.act("ada", {
      type: "moveItem",
      from: { c: "inv", slot: 2 },
      to: { c: "container", slot: 0 },
      count: 5,
    });
    nextMorning(world);
    expect(world.player("ada").pels).toBe(full * 2 + dipped);
    expect(world.state.sold[TURNIP]).toBe(1);
  });

  test("only priced things go in, and only their owner takes them out", () => {
    const world = crateWorld()
      .join("ada", 1.5, 1.5, [...stacks(TURNIP, 2), ...stacks("item.wood_rod")])
      .join("bo", 3.5, 2.5, [...stacks(TURNIP, 1)]);
    expect(ship(world, "ada", 1)).toBe("cannot_sell");
    expect(ship(world, "ada")).toBeUndefined();
    world.act("bo", { type: "interact", verb: "open", ...CRATE });
    // Not onto ada's stack, and not out of it.
    expect(
      world.act("bo", {
        type: "moveItem",
        from: { c: "inv", slot: 0 },
        to: { c: "container", slot: 0 },
        count: 1,
      }),
    ).toBe("not_yours");
    expect(
      world.act("bo", {
        type: "moveItem",
        from: { c: "container", slot: 0 },
        to: { c: "inv", slot: -1 },
        count: 1,
      }),
    ).toBe("not_yours");
    // Wherever it fits makes a stack of bo's own.
    expect(
      world.act("bo", {
        type: "moveItem",
        from: { c: "inv", slot: 0 },
        to: { c: "container", slot: -1 },
        count: 1,
      }),
    ).toBeUndefined();
    expect(crateOwners(world).slice(0, 2)).toEqual(["ada", "bo"]);
    // Ada changes her mind about one turnip.
    world.act("ada", { type: "interact", verb: "open", ...CRATE });
    expect(
      world.act("ada", {
        type: "moveItem",
        from: { c: "container", slot: 0 },
        to: { c: "inv", slot: -1 },
        count: 1,
      }),
    ).toBeUndefined();
    expect(world.has("ada", TURNIP)).toBe(1);
    expect(crateSlots(world)[0]?.count).toBe(1);
  });
});

describe("payouts while away (test 129, sim side)", () => {
  test("an offline owner is paid when they come back, in an away payout", () => {
    const world = crateWorld().join("ada", 1.5, 1.5, stacks(TURNIP, 3));
    ship(world, "ada");
    const before = world.player("ada");
    world.step({ type: "leave", profileId: "ada" });
    nextMorning(world);
    const pels = Math.round(price(TURNIP) * 3);
    expect(world.state.unpaid["ada"]).toEqual({
      pels,
      lines: [{ item: TURNIP, count: 3, pels }],
    });
    // A second morning adds nothing: the crate is empty.
    nextMorning(world);
    expect(world.state.unpaid["ada"]?.pels).toBe(pels);

    world.events = [];
    world.step({ type: "join", player: before });
    expect(world.player("ada").pels).toBe(pels);
    expect(world.state.unpaid["ada"]).toBeUndefined();
    expect(of(world, "payout")).toEqual([
      {
        type: "payout",
        profileId: "ada",
        payout: { pels, lines: [{ item: TURNIP, count: 3, pels }] },
        away: true,
      },
    ]);
  });
});

/** Puts a villager in the world as if they had arrived on day 1. */
function settle(world: World, id: string, at = { x: 2.5, y: 0.5, h: 18 }): void {
  const villager: Villager = {
    arrivedOnDay: 1,
    home: null,
    pos: at,
    goal: "home",
    facing: "down",
    path: null,
    asleep: false,
    ...VILLAGER_MOOD,
  };
  world.state = {
    ...world.state,
    blooms: 1,
    flags: { ...world.state.flags, "bloom.1": true },
    villagers: { ...world.state.villagers, [id]: villager },
  };
}

describe("villager trades and buying (test 130)", () => {
  const PIP = "villager.pip";
  const BAIT = "recipe.trade.pip.bait";

  test("a trade takes Pels, refuses when there are too few, and the daily limit holds", () => {
    const recipe = defs.recipe(BAIT);
    const cost = recipe?.pels ?? 0;
    const perDay = recipe?.dailyLimit ?? 0;
    expect(cost).toBeGreaterThan(0);
    const world = World.of([BIG_LAWN], [], { hour: 10 }).join("ada", 1.5, 0.5);
    settle(world, PIP);
    world.patch("ada", { pels: cost - 1 });
    expect(world.act("ada", { type: "craft", recipeId: BAIT, count: 1, villager: PIP })).toBe(
      "no_pels",
    );
    expect(world.has("ada", "item.bait")).toBe(0);

    world.patch("ada", { pels: cost * (perDay + 1) });
    expect(
      world.act("ada", { type: "craft", recipeId: BAIT, count: 1, villager: PIP }),
    ).toBeUndefined();
    expect(world.has("ada", "item.bait")).toBe(1);
    expect(world.player("ada").pels).toBe(cost * perDay);
    expect(of(world, "wallet").at(-1)).toMatchObject({ gained: -cost, reason: "trade" });

    expect(
      world.act("ada", { type: "craft", recipeId: BAIT, count: perDay - 1, villager: PIP }),
    ).toBeUndefined();
    expect(world.act("ada", { type: "craft", recipeId: BAIT, count: 1, villager: PIP })).toBe(
      "sold_out",
    );
    expect(world.player("ada").pels).toBe(cost);
  });

  test("a villager buys what they like, at full price, up to their daily count", () => {
    const fish = "item.pond_minnow";
    const perDay = defs.villager(PIP)?.buys?.perDay ?? 0;
    const world = World.of([BIG_LAWN], [], { hour: 10 }).join("ada", 1.5, 0.5, [
      starred(fish, perDay, 1),
      ...stacks(fish, 5),
      ...stacks(TURNIP, 2),
    ]);
    settle(world, PIP);
    const sell = (slot: number, count: number) =>
      world.act("ada", { type: "sellTo", villager: PIP, slot, count });
    expect(sell(2, 1)).toBe("cannot_sell");
    expect(sell(0, perDay + 1)).toBe("missing_items");
    expect(sell(0, 2)).toBeUndefined();
    const two = Math.round(price(fish) * (balance.economy.starPrice[1] ?? 1) * 2);
    expect(world.player("ada").pels).toBe(two);
    expect(of(world, "wallet").at(-1)).toMatchObject({ gained: two, reason: "sale" });
    // Asking for more than is left sells only what is left.
    expect(sell(1, 5)).toBeUndefined();
    expect(sell(0, perDay - 2)).toBeUndefined();
    expect(sell(0, 1)).toBe("sold_out");
    expect(world.state.counters["earned:sale"]).toBe(world.player("ada").pels);
    expect(
      world.act("ada", { type: "sellTo", villager: "villager.nobody", slot: 0, count: 1 }),
    ).toBe("wrong_target");
  });
});

describe("dev tools (D-086)", () => {
  test("a dev gift lands whole or not at all, and dev Pels are credited", () => {
    const world = World.of([LAWN]).join("ada", 1.5, 0.5);
    const give = (count: number) =>
      world.act("ada", { type: "devGive", items: [{ item: TURNIP, count }] });
    expect(give(5)).toBeUndefined();
    expect(world.has("ada", TURNIP)).toBe(5);
    expect(give(99 * 40)).toBe("inventory_full");
    expect(world.has("ada", TURNIP)).toBe(5);

    expect(world.act("ada", { type: "devPels", pels: 0 })).toBe("not_allowed");
    expect(world.act("ada", { type: "devPels", pels: 1000 })).toBeUndefined();
    expect(world.player("ada").pels).toBe(1000);
    expect(of(world, "wallet").at(-1)).toMatchObject({ gained: 1000, reason: "dev" });
  });
});

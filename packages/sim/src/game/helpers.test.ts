import { describe, expect, test } from "vitest";
import { LAWN, World, stacks, tickOfDayAt } from "../testing/game";

const count = (world: World, x: number, y: number) =>
  (world.entity(x, y, 9)?.state.container?.slots ?? []).reduce(
    (sum, stack) => sum + (stack?.count ?? 0),
    0,
  );
const at = (x: number, y: number) => ({ x, y, z: 9 });

describe("sky nets (6.4, acceptance 69)", () => {
  test("a net with no open side is refused, and one at the edge is not", () => {
    const world = World.of([LAWN]).join("a", 4.5, 2.5, stacks("item.twine_net", 2));
    expect(world.act("a", { type: "place", slot: 0, ...at(3, 2) })).toBe("needs_open_side");
    expect(world.has("a", "item.twine_net")).toBe(2);
    expect(world.act("a", { type: "place", slot: 0, ...at(6, 2) })).toBeUndefined();
    expect(world.entity(6, 2, 9)?.def).toBe("te.twine_net");
  });

  test("on a windy day facing the current it catches 2.25 times as fast", () => {
    const calm = World.of([LAWN]).join("a", 4.5, 2.5, stacks("item.twine_net"));
    calm.step({ type: "setWeather", weather: "weather.clear", current: 3 });
    calm.act("a", { type: "place", slot: 0, ...at(6, 2) });
    expect(calm.ticksUntil(() => count(calm, 6, 2) > 0)).toBe(1800);

    // The net's open side is the east one, and the drift comes from the east.
    const windy = World.of([LAWN]).join("a", 4.5, 2.5, stacks("item.twine_net"));
    windy.step({ type: "setWeather", weather: "weather.windy", current: 1 });
    windy.act("a", { type: "place", slot: 0, ...at(6, 2) });
    expect(windy.ticksUntil(() => count(windy, 6, 2) > 0)).toBe(800);

    // Wind alone, with the drift coming from another side.
    const side = World.of([LAWN]).join("a", 4.5, 2.5, stacks("item.twine_net"));
    side.step({ type: "setWeather", weather: "weather.windy", current: 3 });
    side.act("a", { type: "place", slot: 0, ...at(6, 2) });
    expect(side.ticksUntil(() => count(side, 6, 2) > 0)).toBe(1200);
  });

  test("a net that got walled in catches nothing, and what a net caught counts when it is taken", () => {
    const shut = World.of([LAWN], [{ def: "te.twine_net", at: [3, 2, 9] }]).join("a", 4.5, 2.5);
    shut.step({ type: "refresh" });
    shut.tick(6000);
    expect(count(shut, 3, 2)).toBe(0);

    const world = World.of([LAWN], [{ def: "te.twine_net", at: [6, 2, 9] }]).join("a", 4.5, 2.5);
    world.step({ type: "refresh" });
    world.ticksUntil(() => count(world, 6, 2) > 0);
    const caught = count(world, 6, 2);
    expect(world.act("a", { type: "interact", verb: "collect", ...at(6, 2) })).toBeUndefined();
    expect(world.state.counters["caught"]).toBe(caught);
    // Only things from the drift table arrive.
    const got = world.player("a").inventory.flatMap((stack) => stack?.item ?? []);
    expect(got).toHaveLength(1);
  });
});

describe("tiny helpers and upkeep (6.4, acceptance 70)", () => {
  test("a silk moth with no food naps and makes nothing, and works again when fed", () => {
    const world = World.of([LAWN], [{ def: "te.silk_moth", at: [3, 2, 9] }]);
    world.join("a", 4.5, 2.5, stacks("item.leaves", 8));
    const moth = () => world.entity(3, 2, 9)?.state.upkeep;
    world.tick(7000);
    expect(count(world, 3, 2)).toBe(0);
    expect(moth()?.napping).toBe(true);

    const feed = () => world.act("a", { type: "interact", verb: "feed", ...at(3, 2) });
    expect(feed()).toBeUndefined();
    expect(moth()?.napping).toBe(false);
    expect(world.has("a", "item.leaves")).toBe(7);
    expect(world.ticksUntil(() => count(world, 3, 2) === 1)).toBe(6000);

    // One leaf lasts 20 minutes: four silks, then it naps again.
    world.tick(30_000);
    expect(count(world, 3, 2)).toBe(4);
    expect(moth()?.napping).toBe(true);

    // It holds an hour of food at most, and what does not fit is not taken.
    expect(feed()).toBeUndefined();
    expect(feed()).toBeUndefined();
    expect(feed()).toBeUndefined();
    expect(feed()).toBe("not_empty");
    expect(world.has("a", "item.leaves")).toBe(4);
    expect(world.ticksUntil(() => count(world, 3, 2) === 5)).toBe(6000);
  });

  test("something that is not its food is refused", () => {
    const world = World.of([LAWN], [{ def: "te.silk_moth", at: [3, 2, 9] }]);
    world.join("a", 4.5, 2.5, stacks("item.pebble"));
    expect(world.act("a", { type: "interact", verb: "feed", ...at(3, 2) })).toBe("wrong_target");
    expect(world.act("a", { type: "interact", verb: "feed", ...at(2, 2) })).toBe("wrong_target");
  });

  function compost(world: World): number {
    for (let i = 0; i < 8; i++) world.act("a", { type: "interact", verb: "deposit", ...at(3, 1) });
    return world.ticksUntil(() => world.entity(3, 1, 9)?.state.accumulator?.output != null);
  }

  test("a worm halves the barrel's time, and comes out again with an empty hand", () => {
    const barrel = [{ def: "te.compost_barrel", at: [3, 1, 9] }] as const;
    const plain = World.of([LAWN], barrel).join("a", 3.5, 2.5, stacks("item.leaves", 8));
    expect(compost(plain)).toBe(200);

    const world = World.of([LAWN], barrel);
    world.join("a", 3.5, 2.5, [...stacks("item.compost_worm"), ...stacks("item.leaves", 8)]);
    expect(world.act("a", { type: "interact", verb: "helper", ...at(3, 1) })).toBeUndefined();
    expect(world.entity(3, 1, 9)?.state.helper).toEqual({ id: "item.compost_worm" });
    expect(world.has("a", "item.compost_worm")).toBe(0);
    world.act("a", { type: "selectSlot", slot: 1 });
    // Leaves are not a helper.
    expect(world.act("a", { type: "interact", verb: "helper", ...at(3, 1) })).toBe("wrong_target");
    expect(compost(world)).toBe(100);

    // What is ready comes out first, then the worm.
    world.act("a", { type: "selectSlot", slot: 0 });
    expect(world.act("a", { type: "interact", verb: "collect", ...at(3, 1) })).toBeUndefined();
    expect(world.has("a", "item.dirt")).toBe(1);
    world.act("a", { type: "selectSlot", slot: 2 });
    expect(world.act("a", { type: "interact", verb: "collect", ...at(3, 1) })).toBeUndefined();
    expect(world.has("a", "item.compost_worm")).toBe(1);
    expect(world.entity(3, 1, 9)?.state.helper).toBeNull();
  });

  test("a fifth helper is refused in Bloom 1, and a moth counts as one", () => {
    const barrels = [1, 2, 3, 4, 5].map(
      (x) => ({ def: "te.compost_barrel", at: [x, 1, 9] }) as const,
    );
    const leaves = { block: "block.heartwood_leaves", from: [3, 3, 9], to: [3, 3, 9] } as const;
    const world = World.of([LAWN, leaves], barrels);
    world.join("a", 3.5, 2.5, [
      ...stacks("item.compost_worm", 5),
      ...stacks("item.silk_moth_cocoon"),
    ]);
    const put = (x: number) => world.act("a", { type: "interact", verb: "helper", ...at(x, 1) });
    expect([1, 2, 3].map(put)).toEqual([undefined, undefined, undefined]);
    expect(put(3)).toBe("not_empty");
    expect(world.act("a", { type: "place", slot: 1, x: 3, y: 3, z: 10 })).toBeUndefined();
    expect(put(4)).toBe("helper_cap");
    expect(world.has("a", "item.compost_worm")).toBe(2);

    // One comes out, and there is room for another.
    world.act("a", { type: "selectSlot", slot: 2 });
    world.act("a", { type: "interact", verb: "collect", ...at(1, 1) });
    world.act("a", { type: "selectSlot", slot: 0 });
    expect(put(5)).toBeUndefined();
  });

  test("a barrel that is broken leaves its worm on the ground", () => {
    const world = World.of([LAWN], [{ def: "te.compost_barrel", at: [3, 1, 9] }]);
    world.join("a", 3.5, 2.5, stacks("item.compost_worm"));
    world.act("a", { type: "interact", verb: "helper", ...at(3, 1) });
    expect(world.act("a", { type: "breakStart", ...at(3, 1) })).toBeUndefined();
    world.ticksUntil(() => world.entity(3, 1, 9) === undefined);
    world.tick(40);
    const all = [
      ...world.zone.drops.map((drop) => drop.stack.item),
      ...world.player("a").inventory.flatMap((stack) => stack?.item ?? []),
    ];
    expect(all).toContain("item.compost_worm");
  });

  test("a dew bug tops up its rain barrel each morning", () => {
    const world = World.of([LAWN], [{ def: "te.rain_barrel", at: [3, 1, 9] }], { hour: 27.9 });
    world.join("a", 3.5, 2.5, stacks("item.dew_bug"));
    expect(world.act("a", { type: "interact", verb: "helper", ...at(3, 1) })).toBeUndefined();
    expect(world.entity(3, 1, 9)?.state.tank?.mb).toBe(0);
    const before = tickOfDayAt(25.9);
    world.ticksUntil(() => world.state.clock.tickOfDay < before);
    // A rainy morning may already have added a little more.
    const tank = world.entity(3, 1, 9)?.state.tank;
    expect(tank?.fluid).toBe("fluid.water");
    expect(tank?.mb).toBeGreaterThanOrEqual(1000);
    expect(tank?.mb).toBeLessThan(1100);
  });
});

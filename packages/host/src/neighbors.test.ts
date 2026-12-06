import { balance, content } from "@azalea/content";
import { VILLAGER_MOOD, type GameState, type Villager } from "@azalea/sim";
import { BIG_LAWN, house, stacks, World, type House } from "@azalea/sim/testing";
import { describe, expect, test } from "vitest";
import { Rig, type Start } from "./testing/rig";

/**
 * Neighbors over real messages (docs/25-milestone-v0.4-spec.md, 6.1 to 6.4a
 * and section 7): talk and gifts, friendship kept with the character, a
 * story step claimed, a heart scene and the day's requests. The rules are
 * tested in packages/sim.
 */
const FERN = "villager.fern";
const HEART = balance.villagers.pointsPerHeart;
/** Fern stands at (7, 2), in front of her house. */
const FERN_CELL = { x: 7, y: 2, z: 9 };

function living(home: House): Villager {
  return {
    arrivedOnDay: 1,
    home: { x: home.bed[0], y: home.bed[1], z: home.bed[2] },
    pos: { x: 7.5, y: 2.5, h: 18 },
    goal: "home",
    facing: "down",
    path: null,
    asleep: false,
    ...VILLAGER_MOOD,
  };
}

async function withFern(players: Record<string, Start>, game: Partial<GameState> = {}) {
  const home = house({ at: [6, 0] });
  const world = World.of([BIG_LAWN, ...home.boxes], home.entities, { hour: 7 });
  return Rig.ofGame(
    {
      ...world.state,
      blooms: 1,
      flags: { "bloom.1": true },
      villagers: { [FERN]: living(home) },
      ...game,
    },
    players,
  );
}

describe("talk, gifts and friendship over messages", () => {
  test("a gift is taken and its points come back to the giver only, and the character keeps them", async () => {
    const rig = await withFern({
      a: { at: [8.5, 3.5], items: stacks("item.strawberry", 3) },
      b: { at: [6.5, 3.5] },
    });
    const a = await rig.join("a");
    const b = await rig.join("b");
    expect(a.send("interact", { verb: "gift", ...FERN_CELL })).toBeUndefined();
    const [said] = a.got("talk");
    expect(said).toMatchObject({ villager: FERN, gave: "loved", paid: 0, scene: null });
    const points = balance.villagers.talk + balance.villagers.gift.loved;
    expect(said?.points).toBe(points);
    expect(said?.trades.find((t) => t.recipeId === "recipe.trade.fern.speed_feed")).toMatchObject({
      hearts: 1,
    });
    expect(a.got("friendship")).toEqual([{ villager: FERN, points, heartUp: false }]);
    expect(b.got("friendship")).toEqual([]);
    expect(b.got("talk")).toEqual([]);
    expect(a.has("item.strawberry")).toBe(2);

    // Two a week: the third is refused.
    expect(a.send("interact", { verb: "gift", ...FERN_CELL })).toBeUndefined();
    expect(a.send("interact", { verb: "gift", ...FERN_CELL })).toBe("gift_week");

    await rig.restart();
    const again = await rig.join("a");
    const welcome = again.got("welcome")[0];
    expect(welcome?.character.friendship[FERN]?.points).toBe(points + balance.villagers.gift.loved);
    expect(welcome?.character.friendship[FERN]?.gifts).toBe(2);
  });

  test("a trade with hearts is refused below them, and a story step is claimed for one character", async () => {
    const rig = await withFern(
      { a: { at: [8.5, 3.5], more: { pels: 500 } }, b: { at: [6.5, 3.5] } },
      { seen: { harvested: ["species.turnip", "species.carrot", "species.potato"] } },
    );
    const a = await rig.join("a");
    const b = await rig.join("b");
    expect(
      a.send("craft", { recipeId: "recipe.trade.fern.speed_feed", count: 1, villager: FERN }),
    ).toBe("few_hearts");
    expect(a.send("claimChain", { villager: FERN })).toBeUndefined();
    expect(a.got("chain")).toEqual([{ villager: FERN, step: 1 }]);
    expect(a.got("friendship").at(-1)).toEqual({ villager: FERN, points: HEART, heartUp: true });
    expect(b.got("chain")).toEqual([]);
    expect(a.send("claimChain", { villager: FERN })).toBe("few_hearts");
    expect(a.send("claimChain", { villager: "villager.nobody" })).toBe("wrong_target");

    await rig.restart();
    const again = await rig.join("a");
    expect(again.got("welcome")[0]?.character.chains).toEqual({ [FERN]: 1 });
  });

  test("a heart scene plays for its one player, and can be played again", async () => {
    const friendship = {
      [FERN]: { points: 4 * HEART, talkedDay: 0, giftWeek: -1, gifts: 0, scenes: [] },
    };
    const rig = await withFern({
      a: { at: [8.5, 3.5], more: { friendship } },
      b: { at: [6.5, 3.5] },
    });
    const a = await rig.join("a");
    const b = await rig.join("b");
    expect(a.send("playScene", { villager: FERN, scene: "scene.fern.4" })).toBeUndefined();
    expect(a.got("scene")).toEqual([{ villager: FERN, scene: "scene.fern.4", state: "play" }]);
    expect(b.got("scene")).toEqual([]);
    rig.runUntil(() => a.got("scene").length > 1, 4000);
    expect(a.got("scene").at(-1)?.state).toBe("done");
    expect(b.send("playScene", { villager: FERN, scene: "scene.fern.4" })).toBe("few_hearts");
  });

  test("the day's requests reach everyone in the morning and on joining", async () => {
    const rig = await withFern({ a: { at: [8.5, 3.5] } });
    const a = await rig.join("a");
    rig.host.setHour(25.99);
    rig.runUntil(() => a.got("requests").length > 0, 4000);
    const [news] = a.got("requests");
    expect(news?.list).toHaveLength(1);
    expect(news?.list[0]).toMatchObject({ villager: FERN, doneBy: null });
    const late = await rig.join("late");
    expect(late.got("welcome")[0]?.requests).toEqual(news?.list);
    expect(content.villagers.find((one) => one.id === FERN)?.requests.map((r) => r.kind)).toContain(
      news?.list[0]?.kind,
    );
  });
});

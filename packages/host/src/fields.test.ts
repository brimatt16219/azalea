import { LAWN, World } from "@azalea/sim/testing";
import { describe, expect, test } from "vitest";
import { Rig } from "./testing/rig";

/**
 * Stage B of v0.3 through real messages (docs/24-milestone-v0.3-spec.md,
 * section 7): the `enrich` and `convert` verbs, and the stars and mutation a
 * harvest brings. The rules themselves are tested in packages/sim.
 */
const HOME_CHUNK = { zoneId: "home", coords: [{ cx: 0, cy: 0 }] };
const one = (item: string, count = 1) => ({ item, count });

describe("fields (7.1 and 7.2)", () => {
  test("speed feed on a crop and a spore on a log reach the other player", async () => {
    const crop = { x: 2, y: 1, z: 9 };
    const log = { x: 4, y: 1, z: 9 };
    const rig = await Rig.of(
      [
        LAWN,
        { block: "block.farmland_wet", from: [2, 1, 8] },
        { block: "block.heartwood_log", from: [4, 1, 9] },
      ],
      [{ def: "te.crop_turnip", at: [2, 1, 9] }],
      {
        a: { at: [3.5, 2.5], items: [one("item.speed_feed"), one("item.button_cap_spore")] },
        b: { at: [1.5, 3.5] },
      },
    );
    const a = await rig.join("a");
    const b = await rig.join("b");
    a.send("requestChunks", HOME_CHUNK);
    b.send("requestChunks", HOME_CHUNK);

    expect(a.send("interact", { verb: "enrich", ...crop })).toBeUndefined();
    expect(a.has("item.speed_feed")).toBe(0);
    const seen = () => b.got("tileEntityDelta").flatMap((delta) => delta.changes);
    expect(seen().at(-1)).toEqual({
      def: "te.crop_turnip",
      ...crop,
      state: { growable: { stage: 1, thirsty: false, fed: true } },
    });
    expect(a.send("interact", { verb: "enrich", ...crop })).toBe("wrong_target");

    a.send("selectSlot", { slot: 1 });
    expect(a.send("interact", { verb: "convert", ...crop })).toBe("wrong_target");
    expect(a.send("interact", { verb: "convert", ...log })).toBeUndefined();
    expect(rig.block(4, 1, 9)).toBeUndefined();
    expect(
      seen().some((change) => "def" in change && change.def === "te.mushroom_log_button_cap"),
    ).toBe(true);
  });

  test("a harvest's stars and mutation reach the picker, and its produce stacks", async () => {
    // Thirty ripe turnips on a rainy night: a wet or moonlit one is all but sure.
    const world = World.of(
      [LAWN, { block: "block.farmland_wet", from: [0, 0, 8], to: [5, 4, 8] }],
      Array.from({ length: 30 }, (_, i) => ({
        def: "te.crop_turnip",
        at: [i % 6, Math.floor(i / 6), 9] as const,
      })),
      { hour: 21, weather: "weather.rain" },
    );
    const tileEntities = new Map(
      [...world.zone.tileEntities].map(([key, entity]) => [
        key,
        { ...entity, state: { growable: { stage: 4, thirsty: false } } },
      ]),
    );
    const zone = { ...world.zone, tileEntities };
    const rig = await Rig.ofGame(
      { ...world.state, zones: { home: zone } },
      { a: { at: [2.5, 2.5] } },
    );
    const a = await rig.join("a");
    for (let i = 0; i < 30; i++) {
      const at = { x: i % 6, y: Math.floor(i / 6), z: 9 };
      a.walk(0, 0, 1);
      expect(a.send("interact", { verb: "harvest", ...at })).toBeUndefined();
    }
    const mutations = a.events("mutation");
    expect(mutations.length).toBeGreaterThan(0);
    const inventory = a.seen.filter((stack) => stack !== null);
    for (const event of mutations) {
      if (event.kind !== "mutation") continue;
      expect(event.data.item).toBe("item.turnip");
      expect(
        inventory.some(
          (stack) =>
            stack.item === "item.turnip" &&
            stack.inst !== undefined &&
            "mutation" in stack.inst &&
            stack.inst.mutation === event.data.mutation,
        ),
      ).toBe(true);
    }
    // Every turnip of one kind sits in one stack: 30 turnips, a few kinds.
    const turnips = inventory.filter((stack) => stack.item === "item.turnip");
    expect(turnips.reduce((sum, stack) => sum + stack.count, 0)).toBeGreaterThanOrEqual(30);
    const kinds = new Set(turnips.map((stack) => JSON.stringify(stack.inst ?? null)));
    expect(kinds.size).toBe(turnips.length);
  });
});

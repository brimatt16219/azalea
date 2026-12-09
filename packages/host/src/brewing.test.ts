import { LAWN, World, stacks } from "@azalea/sim/testing";
import { describe, expect, test } from "vitest";
import { Rig } from "./testing/rig";
import { publicEntity } from "./WorldHost";

/** Brewing over real messages (docs/28-milestone-v0.7-spec.md, 6.4, tests 311 and 312). */

const Z = 9;
const AT = { x: 2, y: 1, z: Z };
const one = (item: string, count = 1) => ({ item, count });

async function brewRig() {
  const world = World.of(
    [LAWN],
    [
      { def: "te.cauldron", at: [2, 1, Z] },
      { def: "te.campfire", at: [2, 2, Z] },
    ],
    { hour: 12 },
  );
  const home = world.state.zones["home"];
  const cauldron = home?.tileEntities.get(`2,1,${Z}`);
  if (!home || !cauldron) throw new Error("no cauldron");
  // The cauldron holds a base, two reagents in the wrong order and the bottles.
  const slots = [
    stacks("item.wood_bucket_water")[0] ?? null,
    one("item.sugar"),
    one("item.essence_zephyr"),
    null,
    null,
    one("item.bottle", 3),
    null,
  ];
  const tileEntities = new Map(home.tileEntities);
  tileEntities.set(`2,1,${Z}`, { ...cauldron, state: { ...cauldron.state, container: { slots } } });
  return Rig.ofGame(
    { ...world.state, zones: { ...world.state.zones, home: { ...home, tileEntities } } },
    {
      a: { at: [1.5, 1.5] },
      b: { at: [1.5, 3.5], items: stacks("item.elixir_hearty", 2) },
    },
  );
}

describe("the brew book (test 311)", () => {
  test("311: a cloudy try reaches everyone in the brew book, is synced on the cauldron and saved", async () => {
    const rig = await brewRig();
    const a = await rig.join("a");
    const b = await rig.join("b");
    // Joining, everyone is told the book, empty at first.
    expect(b.got("brewBook").at(-1)).toEqual({ known: [], hints: [] });
    expect(a.send("interact", { verb: "work", ...AT })).toBeUndefined();
    rig.run(1);
    expect(publicEntity(rig.entity(2, 1, Z) ?? never()).state.brew?.stirs).toBe(1);
    rig.run(60);
    const book = b.got("brewBook").at(-1);
    expect(book?.hints).toEqual([
      {
        recipe: "recipe.brew_potion_swiftness",
        base: "item.wood_bucket_water",
        slots: ["item.sugar", "item.essence_zephyr"],
        marks: ["moved", "moved"],
        stirs: "more",
      },
    ]);
    expect(publicEntity(rig.entity(2, 1, Z) ?? never()).state.brew?.last).toEqual({
      made: null,
      slots: ["item.sugar", "item.essence_zephyr"],
      marks: ["moved", "moved"],
      stirs: "more",
    });
    await rig.restart();
    const again = await rig.join("b");
    expect(again.got("brewBook").at(-1)?.hints).toHaveLength(1);
  });
});

describe("elixirs (test 312)", () => {
  test("312: an elixir drunk by message is refused the second time, and kept across a restart", async () => {
    const rig = await brewRig();
    const b = await rig.join("b");
    expect(b.send("interact", { verb: "use", slot: 0 })).toBeUndefined();
    expect(b.send("interact", { verb: "use", slot: 0 })).toBe("already_known");
    rig.run(1);
    await rig.restart();
    const again = await rig.join("b");
    expect(again.send("interact", { verb: "use", slot: 0 })).toBe("already_known");
  });
});

function never(): never {
  throw new Error("missing");
}

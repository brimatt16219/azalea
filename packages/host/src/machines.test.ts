import { LAWN, stacks } from "@azalea/sim/testing";
import { describe, expect, test } from "vitest";
import { Rig } from "./testing/rig";

/**
 * Stage B of v0.2 through real messages (docs/23-milestone-v0.2-spec.md,
 * section 7): what players are told about machines, tanks, doors and blocks
 * that turn. The rules themselves are tested in packages/sim.
 */
const HOME_CHUNK = { zoneId: "home", coords: [{ cx: 0, cy: 0 }] };
const KILN = { x: 2, y: 1, z: 9 };
const kiln = { def: "te.kiln", at: [2, 1, 9] } as const;
const one = (item: string, count = 1) => ({ item, count });
const into = { from: { c: "inv", slot: 0 }, to: { c: "in", slot: -1 } };

describe("machines (7.1 and 7.2)", () => {
  test("a machine with anything in it cannot be picked up, emptied it can, and nothing is lost (acceptance test 54)", async () => {
    const rig = await Rig.of([LAWN], [kiln], {
      a: { at: [1.5, 1.5], items: [one("item.clay", 2)] },
    });
    const a = await rig.join("a");
    a.send("requestChunks", HOME_CHUNK);
    expect(a.send("machineMove", { ...KILN, ...into, count: 2 })).toBeUndefined();
    expect(a.has("item.clay")).toBe(0);
    expect(a.send("breakStart", KILN)).toBe("not_empty");
    rig.run(200);
    expect(rig.entity(2, 1, 9)?.def).toBe("te.kiln");

    const back = { from: { c: "in", slot: 0 }, to: { c: "inv", slot: -1 }, count: 2 };
    expect(a.send("machineMove", { ...KILN, ...back })).toBeUndefined();
    expect(a.send("breakStart", KILN)).toBeUndefined();
    rig.runUntil(() => !rig.entity(2, 1, 9));
    rig.run(20);
    expect(a.has("item.clay")).toBe(2);
    expect(a.has("item.kiln") + rig.onGround("item.kiln")).toBe(1);
  });

  test("what a machine holds goes only to whoever has it open, and everyone sees that it works", async () => {
    const rig = await Rig.of([LAWN], [kiln], {
      a: { at: [1.5, 1.5], items: [one("item.clay"), one("item.twig")] },
      b: { at: [1.5, 2.5] },
    });
    const a = await rig.join("a");
    const b = await rig.join("b");
    a.send("requestChunks", HOME_CHUNK);
    b.send("requestChunks", HOME_CHUNK);
    expect(b.got("chunk")[0]?.tileEntities).toEqual([
      { def: "te.kiln", ...KILN, state: { processor: { working: false, hasOutput: false } } },
    ]);

    expect(a.send("interact", { verb: "open", ...KILN })).toBeUndefined();
    expect(a.got("machineOpen")).toEqual([{ ...KILN, in: [null, null], out: [null] }]);
    expect(a.got("containerOpen")).toEqual([]);

    expect(a.send("machineMove", { ...KILN, ...into, count: 1 })).toBeUndefined();
    const fuel = { from: { c: "inv", slot: 1 }, to: { c: "in", slot: -1 }, count: 1 };
    expect(a.send("machineMove", { ...KILN, ...fuel })).toBeUndefined();
    const started = rig.host.tick;
    expect(a.got("machineState").at(-1)).toEqual({
      ...KILN,
      in: [null, null],
      out: [null],
      recipe: "recipe.brick",
      doneAtTick: started + 240,
    });
    rig.run(240);
    expect(a.got("machineState").at(-1)).toEqual({
      ...KILN,
      in: [null, null],
      out: [one("item.brick")],
    });

    // The other player saw it light up and finish, and never what was inside.
    expect(b.got("machineOpen")).toEqual([]);
    expect(b.got("machineState")).toEqual([]);
    const seen = b.got("tileEntityDelta").flatMap((delta) => delta.changes);
    expect(seen).toContainEqual({
      def: "te.kiln",
      ...KILN,
      state: { processor: { working: true, hasOutput: false } },
    });
    expect(seen.at(-1)).toEqual({
      def: "te.kiln",
      ...KILN,
      state: { processor: { working: false, hasOutput: true } },
    });
    expect(JSON.stringify(seen)).not.toContain("item.");

    expect(a.send("interact", { verb: "collect", ...KILN })).toBeUndefined();
    expect(a.seen).toContainEqual(one("item.brick"));
    expect(a.got("skillDelta").at(-1)?.skill).toBe("skill.smithing");
    a.send("containerClose");
    expect(a.got("machineClosed")).toEqual([KILN]);
    expect(a.got("containerClosed")).toEqual([]);
  });

  test("a machine keeps working through a restart, and finishes on time", async () => {
    const rig = await Rig.of([LAWN], [kiln], {
      a: { at: [1.5, 1.5], items: [one("item.clay"), one("item.twig")] },
    });
    const a = await rig.join("a");
    a.send("machineMove", { ...KILN, ...into, count: 1 });
    a.send("machineMove", {
      ...KILN,
      from: { c: "inv", slot: 1 },
      to: { c: "in", slot: -1 },
      count: 1,
    });
    rig.run(100);
    a.leave();
    await rig.restart();
    expect(rig.entity(2, 1, 9)?.state.processor?.recipe).toBe("recipe.brick");

    await rig.join("a");
    rig.run(139);
    expect(rig.entity(2, 1, 9)?.state.processor?.out[0]).toBeNull();
    rig.run(1);
    expect(rig.entity(2, 1, 9)?.state.processor?.out[0]).toEqual(one("item.brick"));
  });

  test("a stone spring from a save starts by itself, and a cold crucible and a wrong tank say why", async () => {
    const rig = await Rig.of(
      [LAWN],
      [
        { def: "te.stone_spring", at: [2, 1, 9] },
        { def: "te.crucible", at: [1, 3, 9] },
        { def: "te.rain_barrel", at: [0, 1, 9] },
      ],
      {
        a: {
          at: [1.5, 1.5],
          items: [one("item.cobblestone"), ...stacks("item.wood_bucket_water", 1)],
        },
      },
    );
    const a = await rig.join("a");
    a.send("requestChunks", HOME_CHUNK);
    rig.run(400);
    expect(a.got("tileEntityDelta").at(-1)?.changes).toEqual([
      { def: "te.stone_spring", x: 2, y: 1, z: 9, state: { generator: { count: 1 } } },
    ]);

    expect(a.send("interact", { verb: "deposit", x: 1, y: 3, z: 9 })).toBe("needs_heat");
    a.send("selectSlot", { slot: 1 });
    expect(a.send("interact", { verb: "pour", x: 1, y: 3, z: 9 })).toBe("wrong_fluid");
    const barrel = { x: 0, y: 1, z: 9 };
    expect(a.send("interact", { verb: "pour", ...barrel })).toBeUndefined();
    expect(a.got("tileEntityDelta").at(-1)?.changes).toEqual([
      {
        def: "te.rain_barrel",
        ...barrel,
        state: {
          processor: { working: false, hasOutput: false },
          tank: { fluid: "fluid.water", mb: 1000 },
          helper: null,
        },
      },
    ]);
    expect(a.seen[1]).toEqual({ item: "item.wood_bucket", count: 1 });
    expect(a.send("interact", { verb: "fill", ...barrel })).toBeUndefined();
    expect(a.seen[1]).toEqual(stacks("item.wood_bucket_water")[0]);
    expect(a.send("interact", { verb: "fill", ...barrel })).toBe("wrong_target");
  });
});

describe("doors, sieves and blocks that turn", () => {
  test("a door opens for everyone", async () => {
    const rig = await Rig.of([LAWN], [{ def: "te.door", at: [2, 1, 9] }], {
      a: { at: [1.5, 1.5] },
      b: { at: [4.5, 1.5] },
    });
    const a = await rig.join("a");
    const b = await rig.join("b");
    b.send("requestChunks", HOME_CHUNK);
    expect(b.got("chunk")[0]?.tileEntities[0]?.state).toEqual({ door: { open: false } });
    expect(a.send("interact", { verb: "toggle", ...KILN })).toBeUndefined();
    expect(b.got("tileEntityDelta").at(-1)?.changes).toEqual([
      { def: "te.door", ...KILN, state: { door: { open: true } } },
    ]);
    a.walk(1, 0, 10);
    expect(a.player.body.x).toBeGreaterThan(3);
  });

  test("a shake of the sieve is an activity the player is told about", async () => {
    const rig = await Rig.of([LAWN], [{ def: "te.sieve", at: [2, 1, 9] }], {
      a: { at: [1.5, 1.5], items: [one("item.dirt", 2), one("item.string_mesh")] },
    });
    const a = await rig.join("a");
    expect(a.send("interact", { verb: "work", ...KILN })).toBeUndefined();
    const began = a.events("activity").at(-1);
    expect(began?.kind === "activity" && began.data.activity).toMatchObject({
      kind: "work",
      recipe: "recipe.sieve_dirt_string",
      ...KILN,
    });
    rig.run(30);
    const ended = a.events("activity").at(-1);
    expect(ended?.kind === "activity" && ended.data.activity).toBeNull();
    expect(a.has("item.pebble")).toBeGreaterThanOrEqual(2);
    expect(a.has("item.dirt")).toBe(1);
  });

  test("dirt in hand and no mesh: the sieve says it needs a part, and the dirt stays", async () => {
    const rig = await Rig.of([LAWN], [{ def: "te.sieve", at: [2, 1, 9] }], {
      a: { at: [1.5, 1.5], items: [one("item.dirt", 2)] },
    });
    const a = await rig.join("a");
    expect(a.send("interact", { verb: "work", ...KILN })).toBe("needs_part");
    expect(a.has("item.dirt")).toBe(2);
    expect(a.player.activity).toBeNull();
  });

  test("stairs face the way the player looked when placing them, and stay that way in a save", async () => {
    const rig = await Rig.of([LAWN], [], {
      a: { at: [1.5, 1.5], items: [one("item.plank_stairs", 2)] },
    });
    let a = await rig.join("a");
    a.send("requestChunks", HOME_CHUNK);
    expect(a.send("place", { slot: 0, ...KILN })).toBeUndefined();
    a.walk(0, -1, 1);
    expect(a.send("place", { slot: 0, x: 2, y: 0, z: 9 })).toBeUndefined();
    expect(a.got("blockDelta").flatMap((delta) => delta.changes)).toEqual([
      { ...KILN, block: "block.plank_stairs@s" },
      { x: 2, y: 0, z: 9, block: "block.plank_stairs@n" },
    ]);
    a.leave();
    await rig.restart();
    expect(rig.block(2, 1, 9)).toBe("block.plank_stairs@s");
    expect(rig.block(2, 0, 9)).toBe("block.plank_stairs@n");
    a = await rig.join("a");
    a.send("requestChunks", HOME_CHUNK);
    expect(a.got("chunk")[0]?.bytes.length).toBeGreaterThan(0);
  });
});

describe("the Foundry (v0.3, 6.2)", () => {
  // A Foundry on its floor of bricks, its controller at (4, 4, 9), one wall left out.
  const C = { x: 4, y: 4, z: 9 };
  const ground = { block: "block.grass", from: [0, 0, 8], to: [8, 8, 8] } as const;
  const floor = { block: "block.foundry_brick", from: [3, 2, 8], to: [5, 4, 8] } as const;
  const wall = (x: number, y: number) =>
    ({ block: "block.foundry_brick", from: [x, y, 9] }) as const;
  const LEFT_OUT = { x: 3, y: 3, z: 9 };
  const DRAIN = { x: 5, y: 3, z: 9 };

  test("breaking it with metal inside asks first, then the metal goes to the lost and found in buckets (acceptance test 99)", async () => {
    const rig = await Rig.of(
      [ground, floor, wall(3, 2), wall(4, 2), wall(5, 2), wall(5, 4), wall(3, 4)],
      [
        { def: "te.foundry", at: [C.x, C.y, C.z] },
        { def: "te.foundry_drain", at: [DRAIN.x, DRAIN.y, DRAIN.z] },
        { def: "te.azalea", at: [7, 7, 9] },
      ],
      {
        a: {
          at: [4.5, 5.5],
          items: [
            ...stacks("item.foundry_brick"),
            { item: "item.clay_bucket_molten_copper", count: 1, inst: { charges: 3 } },
          ],
        },
      },
    );
    const a = await rig.join("a");
    a.send("requestChunks", HOME_CHUNK);
    expect(a.send("place", { slot: 0, ...LEFT_OUT })).toBeUndefined();
    expect(a.events("formed")).toEqual([{ kind: "formed", data: { ...C, formed: true } }]);
    expect(a.send("selectSlot", { slot: 1 })).toBeUndefined();
    expect(a.send("interact", { verb: "pour", ...DRAIN })).toBeUndefined();
    expect(rig.entity(C.x, C.y, C.z)?.state.foundry?.tank).toEqual([
      { fluid: "fluid.molten_copper", mb: 750 },
    ]);

    // Asked first: nothing happens until the player says yes.
    expect(a.send("breakStart", C)).toBe("confirm_break");
    rig.run(200);
    expect(rig.entity(C.x, C.y, C.z)?.def).toBe("te.foundry");
    expect(a.send("breakStart", { ...C, confirm: true })).toBeUndefined();
    rig.runUntil(() => !rig.entity(C.x, C.y, C.z), 2000);
    const basket = rig.entity(7, 7, 9)?.state.container?.slots ?? [];
    expect(basket.filter((stack) => stack !== null)).toEqual([
      { item: "item.clay_bucket_molten_copper", count: 1, inst: { charges: 3 } },
    ]);
    expect(a.events("lostAndFound")).toEqual([
      { kind: "lostAndFound", data: { item: "item.clay_bucket_molten_copper", count: 1 } },
    ]);
  });
});

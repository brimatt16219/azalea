import { describe, expect, test } from "vitest";
import { Rig } from "./testing/rig";

/**
 * v0.6 stage E, blueprints over messages (docs/27-milestone-v0.6-spec.md,
 * 6.7, call 32, D-220): acceptance 288. The rules are tested in packages/sim.
 */

const Z = 9;
const LAWN = { block: "block.grass", from: [0, 0, 8], to: [20, 20, 8] } as const;
/** Lets storage's promises settle. */
const settle = async () => {
  for (let i = 0; i < 5; i++) await Promise.resolve();
};

describe("Blueprints over messages (6.7)", () => {
  test("288: a blueprint saved in one world loads by its code in another, without items or contents", async () => {
    // World one: a cobblestone wall and a chest with things in it.
    const one = await Rig.of(
      [LAWN, { block: "block.cobblestone", from: [2, 2, Z], to: [4, 2, Z] }],
      [{ def: "te.wood_chest", at: [5, 2, Z] }],
      { a: { at: [3.5, 4.5] } },
    );
    one.patchGame((game) => {
      const zone = game.zones["home"];
      const chest = zone?.tileEntities.get(`5,2,${Z}`);
      if (!zone || !chest) return game;
      const tileEntities = new Map(zone.tileEntities);
      tileEntities.set(`5,2,${Z}`, {
        ...chest,
        state: {
          ...chest.state,
          container: { slots: [{ item: "item.turnip", count: 1 }, ...Array<null>(26).fill(null)] },
        },
      });
      return { ...game, zones: { ...game.zones, home: { ...zone, tileEntities } } };
    });
    const a = await one.join("a");
    expect(
      a.send("blueprintSave", {
        from: { x: 2, y: 2, z: Z },
        to: { x: 5, y: 2, z: Z },
        height: 1,
        name: "  Garden wall ",
      }),
    ).toBeUndefined();
    await settle();
    one.run(1);
    const saved = a.got("blueprint").at(-1);
    expect(saved?.name).toBe("Garden wall");
    const code = saved?.code ?? "";
    expect(code).toMatch(/^[A-HJ-NP-Z2-9]{8}$/);
    expect(a.got("blueprints").at(-1)?.list).toEqual([
      { code, name: "Garden wall", size: [4, 1, 1] },
    ]);
    // What is kept is blocks and kinds only: no slots, no contents.
    const kept = one.storage.blueprints.get(code);
    expect(JSON.stringify(kept?.data)).not.toContain("item.");
    // A box too big is refused at once.
    expect(
      a.send("blueprintSave", {
        from: { x: 0, y: 0, z: Z },
        to: { x: 40, y: 0, z: Z },
        height: 1,
        name: "Big",
      }),
    ).toBe("blueprint_too_big");

    // World two: the server's blueprints are shared by every world.
    const two = await Rig.of([LAWN], [], { b: { at: [10.5, 10.5] } });
    for (const [key, value] of one.storage.blueprints) two.storage.blueprints.set(key, value);
    const b = await two.join("b");
    expect(b.got("ghosts").at(-1)?.list).toEqual([]);
    expect(
      b.send("blueprintPlace", { x: 10, y: 8, z: Z, code: "ZZZZZZZZ", rotation: 0 }),
    ).toBeUndefined();
    await settle();
    expect(b.got("reject").at(-1)?.reason).toBe("unknown_code");
    expect(
      b.send("blueprintPlace", { x: 10, y: 8, z: Z, code: code.toLowerCase(), rotation: 0 }),
    ).toBeUndefined();
    await settle();
    two.run(1);
    const ghosts = b.got("ghosts").at(-1)?.list ?? [];
    expect(ghosts).toHaveLength(1);
    expect(ghosts[0]).toMatchObject({ code, name: "Garden wall", x: 8, y: 8, size: [4, 1, 1] });
    expect(ghosts[0]?.missing.map((cell) => cell.what)).toEqual([
      "block.cobblestone",
      "block.cobblestone",
      "block.cobblestone",
      "te.wood_chest",
    ]);
    // Nothing was built, and nothing came with it.
    expect(two.block(8, 8, Z)).toBeUndefined();
    expect(two.entity(11, 8, Z)).toBeUndefined();

    // Ghosts are saved with the world, and the list with the character.
    await two.restart();
    const game = (two.host as unknown as { game: { ghosts?: { code: string }[] } }).game;
    expect(game.ghosts?.[0]?.code).toBe(code);
    expect(b.send("blueprintRemove", { id: ghosts[0]?.id ?? 0 })).toBeUndefined();
  });
});

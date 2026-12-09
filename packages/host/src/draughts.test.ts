import { balance } from "@azalea/content";
import { legalMoves, newBoard, villagerMove } from "@azalea/sim";
import { BIG_LAWN } from "@azalea/sim/testing";
import { describe, expect, test } from "vitest";
import { Rig } from "./testing/rig";

/**
 * Petal Draughts over real messages (docs/25-milestone-v0.4-spec.md, 6.13):
 * a move reaches the other player as the table's view, and a game is never
 * saved. The rules are tested in packages/sim.
 */
const TABLE = { x: 3, y: 3, z: 9 } as const;

describe("Petal Draughts over messages", () => {
  test("both players see the board, and a restart clears the game", async () => {
    const rig = await Rig.of([BIG_LAWN], [{ def: "te.game_table", at: [3, 3, 9] }], {
      a: { at: [2.5, 3.5] },
      b: { at: [4.5, 3.5] },
    });
    const a = await rig.join("a");
    const b = await rig.join("b");
    b.send("requestChunks", { zoneId: "home", coords: [{ cx: 0, cy: 0 }] });
    expect(a.send("draughts", { op: "sit", ...TABLE })).toBeUndefined();
    expect(b.send("draughts", { op: "sit", ...TABLE })).toBeUndefined();
    rig.run();
    const seen = JSON.stringify(b.got("tileEntityDelta"));
    expect(seen).toContain('"draughts"');
    // The first move, sent by seat 0.
    const board = (
      rig.host as unknown as {
        game: {
          zones: Record<
            string,
            { tileEntities: Map<string, { state: { draughts?: { board: number[] } } }> }
          >;
        };
      }
    ).game.zones["home"]?.tileEntities.get("3,3,9")?.state.draughts?.board;
    const move = legalMoves(board ?? [], 0, balance.draughts)[0] ?? [];
    expect(a.send("draughts", { op: "move", path: [...move], ...TABLE })).toBeUndefined();
    rig.run();
    await rig.runSaving(2);
    await rig.restart();
    const again = await rig.join("a");
    again.send("requestChunks", { zoneId: "home", coords: [{ cx: 0, cy: 0 }] });
    rig.run();
    const table = (
      rig.host as unknown as {
        game: { zones: Record<string, { tileEntities: Map<string, { state: object }> }> };
      }
    ).game.zones["home"]?.tileEntities.get("3,3,9");
    expect(table).toBeDefined();
    expect(table?.state).not.toHaveProperty("draughts");
  });

  test("a villager answers in under 5 ms (acceptance 189)", () => {
    const rules = balance.draughts;
    const game = {
      board: newBoard(rules),
      seats: [{ profileId: "a" }, { villager: "villager.mabel" }] as const,
      turn: 1 as const,
      quiet: 0,
      result: null,
      last: null,
    };
    // The mean of 20 answers, after one to warm up, taken at its fastest of three rounds
    // (D-145): a busy machine slows a round, never the work itself.
    villagerMove(game, rules, () => 0);
    const rounds = [0, 1, 2].map(() => {
      const start = Date.now();
      for (let i = 0; i < 20; i++) villagerMove(game, rules, () => 0);
      return (Date.now() - start) / 20;
    });
    expect(Math.min(...rounds)).toBeLessThan(5);
  });
});

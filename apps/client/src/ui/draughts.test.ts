import { balance } from "@azalea/content";
import { legalMoves, newBoard } from "@azalea/sim";
import { describe, expect, test } from "vitest";
import { targetsFrom } from "./draughts";

const rules = balance.draughts;
const N = rules.size;
const at = (x: number, y: number) => y * N + x;

describe("picking a move on the board (6.13)", () => {
  test("a piece's targets are the ends of its legal moves", () => {
    const board = newBoard(rules);
    const moves = legalMoves(board, 0, rules);
    const from = moves[0]?.[0] ?? -1;
    const targets = targetsFrom(moves, from);
    expect(targets.size).toBeGreaterThan(0);
    for (const [end, path] of targets) {
      expect(path[0]).toBe(from);
      expect(path[path.length - 1]).toBe(end);
    }
    // A piece with no move has no targets.
    expect(targetsFrom(moves, at(0, 0)).size).toBe(0);
  });

  test("a double jump is reached by tapping where it ends", () => {
    const board = Array<number>(N * N).fill(0);
    board[at(1, 5)] = 1;
    board[at(2, 4)] = -1;
    board[at(2, 2)] = -1;
    const targets = targetsFrom(legalMoves(board, 0, rules), at(1, 5));
    expect([...targets.keys()]).toEqual([at(1, 1)]);
    expect(targets.get(at(1, 1))).toEqual([at(1, 5), at(3, 3), at(1, 1)]);
  });
});

import { balance } from "@azalea/content";
import { describe, expect, test } from "vitest";
import { BIG_LAWN, World } from "../testing/game";
import {
  legalMoves,
  newBoard,
  playMove,
  villagerMove,
  type DraughtsGame,
  type DraughtsMove,
} from "./draughts";
import type { Villager } from "./state";
import { VILLAGER_MOOD } from "./villagers";

/**
 * Petal Draughts (docs/25-milestone-v0.4-spec.md, 6.13, D-141), acceptance
 * 189. Cells are numbered row by row from the top of a 6 by 6 board: cell
 * 7 is x 1, y 1. Seat 0 starts at the bottom and moves up.
 */

const rules = balance.draughts;
const N = rules.size;
const at = (x: number, y: number) => y * N + x;
const empty = () => Array<number>(N * N).fill(0);
const game = (board: number[], turn: 0 | 1 = 0, quiet = 0): DraughtsGame => ({
  board,
  seats: [{ profileId: "ada" }, { profileId: "bo" }],
  turn,
  quiet,
  result: null,
  last: null,
});
const sorted = (moves: DraughtsMove[]) => moves.map((one) => one.join(">")).sort();

describe("the rules (acceptance 189)", () => {
  test("a new board has 6 pieces a side on the dark squares", () => {
    const board = newBoard(rules);
    expect(board.filter((one) => one === 1)).toHaveLength(rules.pieces);
    expect(board.filter((one) => one === -1)).toHaveLength(rules.pieces);
    board.forEach((value, i) => {
      if (value !== 0) expect((Math.floor(i / N) + (i % N)) % 2).toBe(1);
    });
  });

  test("a piece steps diagonally forward, never back", () => {
    const board = empty();
    board[at(2, 3)] = 1;
    expect(sorted(legalMoves(board, 0, rules))).toEqual(
      sorted([
        [at(2, 3), at(1, 2)],
        [at(2, 3), at(3, 2)],
      ]),
    );
  });

  test("a capture must be taken, and goes on while the same piece can jump", () => {
    const board = empty();
    board[at(1, 5)] = 1;
    board[at(4, 5)] = 1;
    board[at(2, 4)] = -1;
    board[at(2, 2)] = -1;
    const moves = legalMoves(board, 0, rules);
    // Only the double jump: steps are not allowed while a capture exists.
    expect(sorted(moves)).toEqual(sorted([[at(1, 5), at(3, 3), at(1, 1)]]));
    const played = playMove(game(board), [at(1, 5), at(3, 3), at(1, 1)], rules);
    expect(played?.board[at(2, 4)]).toBe(0);
    expect(played?.board[at(2, 2)]).toBe(0);
    expect(played?.board[at(1, 1)]).toBe(1);
    expect(played?.quiet).toBe(0);
    // A step while a capture waits is refused.
    expect(playMove(game(board), [at(4, 5), at(3, 4)], rules)).toBeNull();
  });

  test("a piece reaching the far row blooms and then moves both ways", () => {
    const board = empty();
    board[at(2, 1)] = 1;
    board[at(5, 4)] = -1;
    const played = playMove(game(board), [at(2, 1), at(1, 0)], rules);
    expect(played?.board[at(1, 0)]).toBe(2);
    const bloomed = empty();
    bloomed[at(2, 2)] = 2;
    expect(legalMoves(bloomed, 0, rules)).toHaveLength(4);
  });

  test("ten moves with no capture is a draw, and a side with no move loses", () => {
    const board = empty();
    board[at(0, 5)] = 1;
    board[at(5, 0)] = -1;
    const draw = playMove(game(board, 0, rules.drawMoves - 1), [at(0, 5), at(1, 4)], rules);
    expect(draw?.result).toBe("draw");
    const last = empty();
    last[at(2, 3)] = 1;
    last[at(3, 2)] = -1;
    last[at(5, 5)] = 1;
    const won = playMove(game(last), [at(2, 3), at(4, 1)], rules);
    expect(won?.result).toBe(0);
  });

  test("the villager answers with a legal move and takes a capture", () => {
    const board = newBoard(rules);
    const move = villagerMove(game(board, 1), rules, () => 0);
    expect(legalMoves(board, 1, rules).some((one) => one.join() === move?.join())).toBe(true);
    const capture = empty();
    capture[at(2, 2)] = -1;
    capture[at(3, 3)] = 1;
    capture[at(0, 5)] = 1;
    expect(villagerMove(game(capture, 1), rules, () => 0)).toEqual([at(2, 2), at(4, 4)]);
  });
});

describe("at the table", () => {
  const TABLE = { x: 3, y: 3, z: 9 } as const;
  const mabel: Villager = {
    arrivedOnDay: 1,
    home: { x: 0, y: 0, z: 9 },
    pos: { x: 0.5, y: 0.5, h: 18 },
    goal: "home",
    facing: "down",
    path: null,
    asleep: false,
    ...VILLAGER_MOOD,
  };

  function table(): World {
    const world = World.of([BIG_LAWN], [{ def: "te.game_table", at: [3, 3, 9] }], { hour: 12 });
    world.state = { ...world.state, villagers: { "villager.mabel": mabel } };
    world.join("ada", 2.5, 3.5);
    world.join("bo", 4.5, 3.5);
    return world;
  }

  test("two players sit, take turns and a move out of turn is refused", () => {
    const world = table();
    expect(world.act("ada", { type: "draughts", op: "sit", ...TABLE })).toBeUndefined();
    expect(world.act("bo", { type: "draughts", op: "sit", ...TABLE })).toBeUndefined();
    const board = world.entity(3, 3, 9)?.state.draughts;
    expect(board?.seats).toEqual([{ profileId: "ada" }, { profileId: "bo" }]);
    const first = legalMoves(board?.board ?? [], 0, rules)[0] ?? [];
    expect(world.act("bo", { type: "draughts", op: "move", path: first, ...TABLE })).toBe(
      "not_allowed",
    );
    expect(
      world.act("ada", { type: "draughts", op: "move", path: first, ...TABLE }),
    ).toBeUndefined();
    expect(world.entity(3, 3, 9)?.state.draughts?.turn).toBe(1);
    expect(world.act("ada", { type: "draughts", op: "leave", ...TABLE })).toBeUndefined();
    expect(world.entity(3, 3, 9)?.state.draughts).toBeUndefined();
  });

  test("a villager answers each move at once, and a finished game is counted", () => {
    const world = table();
    expect(
      world.act("ada", { type: "draughts", op: "sit", villager: "villager.mabel", ...TABLE }),
    ).toBeUndefined();
    for (let turn = 0; turn < 60; turn++) {
      const now = world.entity(3, 3, 9)?.state.draughts;
      if (!now || now.result !== null) break;
      expect(now.turn).toBe(0);
      const move = legalMoves(now.board, 0, rules)[0] ?? [];
      expect(
        world.act("ada", { type: "draughts", op: "move", path: move, ...TABLE }),
      ).toBeUndefined();
    }
    expect(world.entity(3, 3, 9)?.state.draughts?.result).not.toBeNull();
    expect(world.state.counters["draughts"]).toBe(1);
  });
});

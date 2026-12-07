import type { Draft, ZoneDraft } from "./draft";
import { componentOf } from "./draft";
import { reaches } from "./skills";
import type { Cell, GameReject, Player } from "./state";

/**
 * Petal Draughts (docs/25-milestone-v0.4-spec.md, 6.13, D-141): a game at a
 * game table for two seats, a player or a villager in each. The board is
 * `size` by `size`, pieces stand on the dark squares (x + y odd) and move
 * one step diagonally forward. A capture jumps an enemy piece to the empty
 * square beyond, goes on while the same piece can jump again, and must be
 * taken when one exists. A piece reaching the far row blooms, which ends its
 * move, and from then on moves both ways. A side with no pieces or no move
 * loses; `drawMoves` moves in a row with no capture is a draw. The game lives
 * on the table and is never saved.
 *
 * The board is a list of numbers, row by row from the top: 0 is empty, 1 a
 * piece of seat 0 and 2 a bloomed one, -1 and -2 the same for seat 1. Seat 0
 * starts at the bottom and moves up.
 */

/** Who sits in a seat: a character or a villager. */
export type DraughtsSeat =
  | { readonly profileId: string; readonly villager?: undefined }
  | { readonly villager: string; readonly profileId?: undefined };

export interface DraughtsGame {
  readonly board: readonly number[];
  readonly seats: readonly [DraughtsSeat | null, DraughtsSeat | null];
  readonly turn: 0 | 1;
  /** Moves in a row with no capture. */
  readonly quiet: number;
  /** The seat that won, `draw`, or null while it goes on. */
  readonly result: 0 | 1 | "draw" | null;
  /** The last move, for the board to show. */
  readonly last: readonly number[] | null;
}

/** A move: the cell a piece starts on, then every cell it lands on. */
export type DraughtsMove = readonly number[];

interface Rules {
  readonly size: number;
  readonly pieces: number;
  readonly drawMoves: number;
  readonly depth: number;
}

const sideOf = (value: number): 0 | 1 | null => (value > 0 ? 0 : value < 0 ? 1 : null);

/** A new board: each side's pieces on the dark squares of its nearest rows. */
export function newBoard(rules: Rules): number[] {
  const { size, pieces } = rules;
  const board = Array<number>(size * size).fill(0);
  const dark: number[] = [];
  for (let i = 0; i < size * size; i++) {
    if ((Math.floor(i / size) + (i % size)) % 2 === 1) dark.push(i);
  }
  dark.slice(0, pieces).forEach((i) => (board[i] = -1));
  dark.slice(-pieces).forEach((i) => (board[i] = 1));
  return board;
}

/** The ways a piece may step: forward only, or both ways once bloomed. */
function directions(value: number): [number, number][] {
  const forward = value > 0 ? -1 : 1;
  const dys = Math.abs(value) === 2 ? [-1, 1] : [forward];
  return dys.flatMap((dy) => [
    [-1, dy],
    [1, dy],
  ]);
}

function farRow(value: number, rules: Rules): number {
  return value > 0 ? 0 : rules.size - 1;
}

/** Every capture sequence from one cell, each as long as it can go. */
function jumpsFrom(board: readonly number[], from: number, rules: Rules): number[][] {
  const { size } = rules;
  const value = board[from] ?? 0;
  const side = sideOf(value);
  const paths: number[][] = [];
  const x = from % size;
  const y = Math.floor(from / size);
  for (const [dx, dy] of directions(value)) {
    const mx = x + dx;
    const my = y + dy;
    const lx = x + 2 * dx;
    const ly = y + 2 * dy;
    if (lx < 0 || ly < 0 || lx >= size || ly >= size) continue;
    const mid = board[my * size + mx] ?? 0;
    const land = ly * size + lx;
    if (mid === 0 || sideOf(mid) === side || board[land] !== 0) continue;
    const next = board.slice();
    next[from] = 0;
    next[my * size + mx] = 0;
    const blooms = Math.abs(value) === 1 && ly === farRow(value, rules);
    next[land] = blooms ? value * 2 : value;
    const more = blooms ? [] : jumpsFrom(next, land, rules);
    if (more.length === 0) paths.push([from, land]);
    else for (const rest of more) paths.push([from, ...rest]);
  }
  return paths;
}

/** Every legal move for a side. A capture must be taken when there is one. */
export function legalMoves(board: readonly number[], side: 0 | 1, rules: Rules): DraughtsMove[] {
  const { size } = rules;
  const captures: number[][] = [];
  const steps: number[][] = [];
  board.forEach((value, from) => {
    if (sideOf(value) !== side) return;
    captures.push(...jumpsFrom(board, from, rules));
    const x = from % size;
    const y = Math.floor(from / size);
    for (const [dx, dy] of directions(value)) {
      const nx = x + dx;
      const ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= size || ny >= size) continue;
      if (board[ny * size + nx] === 0) steps.push([from, ny * size + nx]);
    }
  });
  return captures.length > 0 ? captures : steps;
}

/** The board after a move, and whether it captured. The move must be legal. */
function applyMove(
  board: readonly number[],
  move: DraughtsMove,
  rules: Rules,
): { board: number[]; captured: boolean } {
  const { size } = rules;
  const next = board.slice();
  const from = move[0] ?? 0;
  const value = next[from] ?? 0;
  next[from] = 0;
  let captured = false;
  for (let i = 1; i < move.length; i++) {
    const a = move[i - 1] ?? 0;
    const b = move[i] ?? 0;
    if (Math.abs((b % size) - (a % size)) === 2) {
      next[(a + b) / 2] = 0;
      captured = true;
    }
  }
  const to = move[move.length - 1] ?? from;
  const blooms = Math.abs(value) === 1 && Math.floor(to / size) === farRow(value, rules);
  next[to] = blooms ? value * 2 : value;
  return { board: next, captured };
}

const sameMove = (a: DraughtsMove, b: DraughtsMove) =>
  a.length === b.length && a.every((cell, i) => cell === b[i]);

/** Plays a move for the side whose turn it is. Returns null when it is not legal. */
export function playMove(
  game: DraughtsGame,
  move: DraughtsMove,
  rules: Rules,
): DraughtsGame | null {
  if (game.result !== null) return null;
  const legal = legalMoves(game.board, game.turn, rules);
  if (!legal.some((one) => sameMove(one, move))) return null;
  const { board, captured } = applyMove(game.board, move, rules);
  const quiet = captured ? 0 : game.quiet + 1;
  const other: 0 | 1 = game.turn === 0 ? 1 : 0;
  let result: DraughtsGame["result"] = null;
  if (legalMoves(board, other, rules).length === 0) result = game.turn;
  else if (quiet >= rules.drawMoves) result = "draw";
  return { ...game, board, turn: other, quiet, result, last: [...move] };
}

/** Material for a side: a piece is 1, a bloomed one 2. */
function material(board: readonly number[], side: 0 | 1): number {
  let score = 0;
  for (const value of board) {
    if (value === 0) continue;
    score += (sideOf(value) === side ? 1 : -1) * Math.abs(value);
  }
  return score;
}

const WIN = 100;

/** How good a board is for the side to move, looking `depth` moves ahead. */
function search(
  board: readonly number[],
  side: 0 | 1,
  depth: number,
  quiet: number,
  rules: Rules,
): number {
  const moves = legalMoves(board, side, rules);
  if (moves.length === 0) return -WIN;
  if (quiet >= rules.drawMoves) return 0;
  if (depth === 0) return material(board, side);
  const other: 0 | 1 = side === 0 ? 1 : 0;
  let best = -Infinity;
  for (const move of moves) {
    const { board: next, captured } = applyMove(board, move, rules);
    const score = -search(next, other, depth - 1, captured ? 0 : quiet + 1, rules);
    if (score > best) best = score;
  }
  return best;
}

/**
 * A villager's move (6.13): the best by a search `depth` moves ahead, and
 * among moves as good, the one `pick` chooses (a seeded roll).
 */
export function villagerMove(
  game: DraughtsGame,
  rules: Rules,
  pick: (count: number) => number,
): DraughtsMove | null {
  const moves = legalMoves(game.board, game.turn, rules);
  if (moves.length === 0) return null;
  const other: 0 | 1 = game.turn === 0 ? 1 : 0;
  let best = -Infinity;
  let tied: DraughtsMove[] = [];
  for (const move of moves) {
    const { board, captured } = applyMove(game.board, move, rules);
    const score = -search(board, other, rules.depth - 1, captured ? 0 : game.quiet + 1, rules);
    if (score > best) {
      best = score;
      tied = [move];
    } else if (score === best) tied.push(move);
  }
  return tied[Math.min(tied.length - 1, Math.max(0, pick(tied.length)))] ?? null;
}

// The table (actions)

export interface DraughtsAction extends Cell {
  readonly op: "sit" | "move" | "leave";
  readonly path?: readonly number[];
  /** With `sit`: the villager asked to play, who takes the other seat. */
  readonly villager?: string;
}

function tableAt(zone: ZoneDraft, cell: Cell) {
  const entity = zone.entity(cell.x, cell.y, cell.z);
  if (!entity) return undefined;
  const def = zone.entityDef(entity);
  const game = componentOf(def, "gameTable");
  return game ? entity : undefined;
}

function setGame(zone: ZoneDraft, cell: Cell, game: DraughtsGame | null): void {
  const entity = zone.entity(cell.x, cell.y, cell.z);
  if (!entity) return;
  const { draughts: gone, ...rest } = entity.state;
  void gone;
  // Put back as itself, so everyone in the zone sees the board change.
  zone.putEntity({ ...entity, state: game ? { ...rest, draughts: game } : rest });
}

const seatOf = (game: DraughtsGame, profileId: string): 0 | 1 | null =>
  game.seats[0]?.profileId === profileId ? 0 : game.seats[1]?.profileId === profileId ? 1 : null;

/** Whether a seat holds someone who is still here: a character online, or a villager at home. */
function present(draft: Draft, seat: DraughtsSeat | null): boolean {
  if (!seat) return false;
  if (seat.profileId) return draft.player(seat.profileId) !== undefined;
  return draft.villagers[seat.villager ?? ""]?.home != null;
}

/** Ends a game: the world counts it, and a character who won counts a win. */
function finish(draft: Draft, game: DraughtsGame): void {
  if (game.result === null) return;
  draft.tally("draughts");
  const winner = game.result === "draw" ? null : game.seats[game.result];
  if (winner?.profileId) draft.tally("draughts_won");
}

/** While it is a villager's turn, they answer at once. */
function villagerTurns(draft: Draft, game: DraughtsGame): DraughtsGame {
  const rules = draft.balance.draughts;
  let now = game;
  while (now.result === null && now.seats[now.turn]?.villager) {
    const move = villagerMove(now, rules, (count) => draft.rng.int(0, count - 1));
    const next = move ? playMove(now, move, rules) : null;
    if (!next) break;
    now = next;
  }
  return now;
}

/** `draughts`: sit at a table, play a move or get up (6.13, acceptance 189). */
export function draughts(
  draft: Draft,
  player: Player,
  zone: ZoneDraft,
  action: DraughtsAction,
): GameReject | undefined {
  const table = tableAt(zone, action);
  if (!table) return "wrong_target";
  if (!reaches(draft, player, action)) return "too_far";
  const rules = draft.balance.draughts;
  const was = table.state.draughts;
  // A game whose seats were left (a character gone, a villager moved out) is cleared.
  const game =
    was && was.seats.every((seat) => seat === null || present(draft, seat)) ? was : undefined;

  if (action.op === "leave") {
    if (!game || seatOf(game, player.profileId) === null) return "not_allowed";
    setGame(zone, action, null);
    return undefined;
  }

  if (action.op === "sit") {
    if (game && game.result === null && seatOf(game, player.profileId) !== null) {
      return "not_allowed";
    }
    let next: DraughtsGame;
    if (action.villager !== undefined) {
      const villager = draft.villagers[action.villager];
      if (!villager?.home || !draft.lookups.villager(action.villager)) return "wrong_target";
      if (game && game.result === null) return "seat_taken";
      next = {
        board: newBoard(rules),
        seats: [{ profileId: player.profileId }, { villager: action.villager }],
        turn: 0,
        quiet: 0,
        result: null,
        last: null,
      };
    } else if (game && game.result === null && game.seats[1] === null) {
      // The second seat: the game begins.
      next = { ...game, seats: [game.seats[0], { profileId: player.profileId }] };
    } else if (game && game.result === null) {
      return "seat_taken";
    } else {
      next = {
        board: newBoard(rules),
        seats: [{ profileId: player.profileId }, null],
        turn: 0,
        quiet: 0,
        result: null,
        last: null,
      };
    }
    setGame(zone, action, next);
    return undefined;
  }

  // A move.
  if (!game || game.result !== null) return "not_allowed";
  const seat = seatOf(game, player.profileId);
  if (seat === null || seat !== game.turn || game.seats[1] === null) return "not_allowed";
  const path = action.path ?? [];
  if (
    path.length < 2 ||
    path.length > rules.size * rules.size ||
    !path.every((cell) => Number.isInteger(cell) && cell >= 0 && cell < rules.size * rules.size)
  ) {
    return "not_allowed";
  }
  const played = playMove(game, path, rules);
  if (!played) return "not_allowed";
  const next = villagerTurns(draft, played);
  setGame(zone, action, next);
  finish(draft, next);
  return undefined;
}

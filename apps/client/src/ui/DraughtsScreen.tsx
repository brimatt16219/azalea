import { balance, type StringKey } from "@azalea/content";
import { legalMoves } from "@azalea/sim";
import { useState } from "react";
import { t } from "../i18n";
import { lookups } from "../net/WorldMirror";
import { usePlay } from "../services";
import { Button } from "./controls";
import { Sheet } from "./Sheet";
import { targetsFrom } from "./draughts";

const rules = balance.draughts;
const N = rules.size;

/**
 * A game table (6.13): Petal Draughts on a 6 by 6 board. Sit alone to wait
 * for a friend, or with a villager who answers at once. Tap one of your
 * pieces, then where it goes: a capture that can go on jumps all the way,
 * as the rules ask. Our own pieces are always at the bottom.
 */
export function DraughtsScreen() {
  const close = usePlay((state) => state.close);
  const at = usePlay((state) => state.draughts);
  const friendship = usePlay((state) => state.friendship);
  const play = usePlay((state) => state.playDraughts);
  const [picked, setPicked] = useState<number | null>(null);
  const game = at?.game ?? null;
  const seat = at?.seat ?? null;
  const flip = seat === 1;
  const myTurn = game !== null && seat !== null && game.result === null && game.turn === seat;
  const moves = myTurn ? legalMoves(game.board, seat, rules) : [];
  const targets = picked !== null ? targetsFrom(moves, picked) : new Map<number, number[]>();
  const open = game !== null && game.seats.some((one) => one === null);

  return (
    <Sheet title={t("ui.draughts.title")} onClose={close}>
      <p className="mt-2 text-sm text-ink-2">{t("ui.draughts.text")}</p>
      {game === null ? (
        <div className="mt-3 flex flex-col gap-2">
          <Button onClick={() => play("sit")}>{t("ui.draughts.wait")}</Button>
          {Object.keys(friendship).map((villager) => {
            const name = lookups.villager(villager)?.name as StringKey | undefined;
            return name ? (
              <Button key={villager} quiet onClick={() => play("sit", { villager })}>
                {t("ui.draughts.with", { name: t(name) })}
              </Button>
            ) : null;
          })}
        </div>
      ) : (
        <>
          <p className="mt-2 font-bold" role="status" data-testid="draughts-status">
            {statusLine(game.result, game.turn, seat, open)}
          </p>
          <div
            role="grid"
            aria-label={t("ui.draughts.board")}
            className="mt-2 grid w-fit gap-0 bg-wood-1 p-1"
            style={{ gridTemplateColumns: `repeat(${N}, 2.75rem)` }}
          >
            {Array.from({ length: N * N }, (_, shown) => {
              const cell = flip ? N * N - 1 - shown : shown;
              const value = game.board[cell] ?? 0;
              const dark = (Math.floor(cell / N) + (cell % N)) % 2 === 1;
              const mine = seat !== null && (seat === 0 ? value > 0 : value < 0);
              const canPick = mine && moves.some((one) => one[0] === cell);
              const path = targets.get(cell);
              const last = game.last?.includes(cell) ?? false;
              return (
                <button
                  key={cell}
                  type="button"
                  role="gridcell"
                  aria-label={cellLabel(value, path !== undefined)}
                  disabled={!canPick && !path}
                  onClick={() => {
                    if (path) {
                      play("move", { path });
                      setPicked(null);
                    } else setPicked(cell === picked ? null : cell);
                  }}
                  className={`flex h-11 w-11 items-center justify-center ${
                    path ? "bg-grass-4" : last ? "bg-wood-4" : dark ? "bg-wood-3" : "bg-wood-5"
                  } ${cell === picked ? "outline outline-[3px] outline-petal-3" : ""}`}
                >
                  {value !== 0 && <Piece value={value} />}
                </button>
              );
            })}
          </div>
          <div className="mt-3 flex flex-wrap gap-2">
            {seat === null && open && (
              <Button onClick={() => play("sit")}>{t("ui.draughts.sit")}</Button>
            )}
            {seat !== null && (
              <Button quiet onClick={() => play("leave")}>
                {t("ui.draughts.leave")}
              </Button>
            )}
          </div>
        </>
      )}
    </Sheet>
  );
}

/** A piece: the first seat's petals and the second's leaves; a bloomed one has a heart. */
function Piece({ value }: { value: number }) {
  const first = value > 0;
  return (
    <span
      aria-hidden="true"
      className={`flex h-7 w-7 items-center justify-center border-[3px] ${
        first ? "border-petal-1 bg-petal-3" : "border-ink-1 bg-glow-3"
      }`}
    >
      {Math.abs(value) === 2 && <span className={`h-3 w-3 ${first ? "bg-petal-5" : "bg-ink-2"}`} />}
    </span>
  );
}

function cellLabel(value: number, target: boolean): string {
  if (target) return t("ui.draughts.cell.target");
  if (value === 0) return t("ui.draughts.cell.empty");
  const bloomed = Math.abs(value) === 2;
  if (value > 0) return t(bloomed ? "ui.draughts.cell.petalBloomed" : "ui.draughts.cell.petal");
  return t(bloomed ? "ui.draughts.cell.leafBloomed" : "ui.draughts.cell.leaf");
}

function statusLine(
  result: 0 | 1 | "draw" | null,
  turn: 0 | 1,
  seat: 0 | 1 | null,
  open: boolean,
): string {
  if (result === "draw") return t("ui.draughts.draw");
  if (result !== null) {
    if (seat === null) return t(result === 0 ? "ui.draughts.won.petal" : "ui.draughts.won.leaf");
    return t(result === seat ? "ui.draughts.won.you" : "ui.draughts.won.them");
  }
  if (open) return t("ui.draughts.waiting");
  if (seat === null) return t(turn === 0 ? "ui.draughts.turn.petal" : "ui.draughts.turn.leaf");
  return t(turn === seat ? "ui.draughts.turn.you" : "ui.draughts.turn.them");
}

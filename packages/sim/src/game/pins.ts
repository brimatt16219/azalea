import type { Draft } from "./draft";
import { filterText } from "./home";
import type { GameReject, MapPin, PinOp, Player } from "./state";

/**
 * Pins on the minimap and atlas (docs/27-milestone-v0.6-spec.md, call 44, D-208).
 * A character keeps their own, and the world keeps pins that anyone may add,
 * rename or take off.
 */

/** A label as it is kept: trimmed, cut to length and through the world's filter. */
function cleanLabel(draft: Draft, label: string): string {
  const cut = [...label.trim()].slice(0, draft.balance.pins.label).join("");
  return draft.filter ? filterText(cut) : cut;
}

/** The next id for a list: a letter and one past the highest number used. */
function nextId(list: readonly MapPin[], prefix: string): string {
  let most = 0;
  for (const one of list) {
    const n = Number(one.id.slice(prefix.length));
    if (one.id.startsWith(prefix) && Number.isInteger(n)) most = Math.max(most, n);
  }
  return `${prefix}${most + 1}`;
}

export function pin(draft: Draft, player: Player, op: PinOp): GameReject | undefined {
  const { pins } = draft.balance;
  if (op.kind === "add") {
    if (!Number.isInteger(op.icon) || op.icon < 0 || op.icon >= pins.icons) return "wrong_target";
    const zone = draft.zone(op.zone);
    if (!zone) return "wrong_target";
    const { bounds } = zone;
    if (op.x < bounds.minX || op.x > bounds.maxX || op.y < bounds.minY || op.y > bounds.maxY) {
      return "out_of_bounds";
    }
    const list = op.shared ? draft.pins : player.mapPins;
    if (list.length >= (op.shared ? pins.shared : pins.mine)) return "pin_limit";
    const made: MapPin = {
      id: nextId(list, op.shared ? "s" : "m"),
      zone: op.zone,
      x: Math.floor(op.x),
      y: Math.floor(op.y),
      icon: op.icon,
      label: cleanLabel(draft, op.label),
      by: player.profileId,
    };
    return put(draft, player, op.shared, [...list, made]);
  }
  // A pin is found by its id, in the world's list first (ids never clash: "s" and "m").
  const shared = draft.pins.some((one) => one.id === op.id);
  const list = shared ? draft.pins : player.mapPins;
  const found = list.find((one) => one.id === op.id);
  if (!found) return "wrong_target";
  if (op.kind === "remove") {
    return put(
      draft,
      player,
      shared,
      list.filter((one) => one !== found),
    );
  }
  if (!Number.isInteger(op.icon) || op.icon < 0 || op.icon >= pins.icons) return "wrong_target";
  const edited = { ...found, icon: op.icon, label: cleanLabel(draft, op.label) };
  return put(
    draft,
    player,
    shared,
    list.map((one) => (one === found ? edited : one)),
  );
}

function put(
  draft: Draft,
  player: Player,
  shared: boolean,
  list: readonly MapPin[],
): GameReject | undefined {
  if (shared) {
    draft.pins = list;
    draft.out.push({ type: "pins" });
  } else {
    draft.setPlayer({ ...player, mapPins: list });
    draft.out.push({ type: "mapPins", profileId: player.profileId });
  }
  return undefined;
}

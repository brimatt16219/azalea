import type { TileEntityDef } from "@azalea/content";
import { isCostume } from "@azalea/content";
import { FILTER_WORDS } from "@azalea/content";
import { componentOf, type Draft, type ZoneDraft } from "./draft";
import { takeFromSlot } from "./inventory";
import { fillRoom } from "./rooms";
import { reaches } from "./skills";
import type { Cell, GameReject, Player, Wardrobe } from "./state";

/**
 * Home rules of v0.4 stage E (docs/25-milestone-v0.4-spec.md, 5.10, calls 26
 * and 27): room comfort, signs and the profanity filter, dyeing furniture and
 * the wardrobe at a mirror.
 */

type Outcome = GameReject | undefined;

const furnitureOf = (def: TileEntityDef | undefined) => componentOf(def, "furniture");

/**
 * The comfort of the room around a cell (5.10, acceptance 182): each piece's
 * own, plus one per distinct piece, plus two per set with four distinct pieces
 * in the room, capped at 20. An open room has none. A seat or a resting piece
 * that is not furniture counts one, as it did before furniture.
 */
export function roomComfort(draft: Draft, zone: ZoneDraft, from: Cell): number {
  const rules = draft.balance.home;
  const { open, tiles } = fillRoom(draft, zone, from);
  if (open) return 0;
  let comfort = 0;
  const distinct = new Set<string>();
  const sets = new Map<string, Set<string>>();
  for (const tile of tiles) {
    const entity = zone.entity(tile.x, tile.y, tile.z);
    // A piece counts once, at its own cell.
    if (!entity || entity.x !== tile.x || entity.y !== tile.y || entity.z !== tile.z) continue;
    const def = zone.entityDef(entity);
    const furniture = furnitureOf(def);
    if (!furniture) {
      if (def?.components.some((one) => one.kind === "seat" || one.kind === "comfort")) {
        comfort += 1;
      }
      continue;
    }
    comfort += furniture.comfort;
    distinct.add(entity.def);
    if (furniture.set) {
      const set = sets.get(furniture.set) ?? new Set<string>();
      set.add(entity.def);
      sets.set(furniture.set, set);
    }
  }
  comfort += distinct.size * rules.comfortPerDistinct;
  for (const set of sets.values()) {
    if (set.size >= rules.setPieces) comfort += rules.comfortPerSet;
  }
  return Math.min(rules.comfortCap, comfort);
}

// The profanity filter (call 26)

/** What a stand-in character reads as. */
const STAND_INS: Readonly<Record<string, string>> = {
  "0": "o",
  "1": "i",
  "!": "i",
  "3": "e",
  "4": "a",
  "@": "a",
  "5": "s",
  $: "s",
  "7": "t",
};

/** A word squeezed to compare: lower case, stand-ins read, letters repeated once. */
function squeeze(word: string): string {
  let out = "";
  for (const raw of word.toLowerCase()) {
    const letter = STAND_INS[raw] ?? raw;
    if (!/[a-z]/.test(letter)) continue;
    if (out.endsWith(letter)) continue;
    out += letter;
  }
  return out;
}

const SQUEEZED = new Set(FILTER_WORDS.map(squeeze));

/**
 * Text with every listed word masked by asterisks, letter for letter. A word
 * is a run of letters, digits and stand-ins; a word split by single spaces
 * ("s h i t") is caught too.
 */
export function filterText(text: string): string {
  const chars = [...text];
  const mask = (from: number, to: number) => {
    for (let i = from; i < to; i++) if (chars[i] !== " ") chars[i] = "*";
  };
  const isPart = (c: string | undefined) => c !== undefined && /[\p{L}\p{N}$@!]/u.test(c);
  // Whole words.
  let i = 0;
  while (i < chars.length) {
    if (!isPart(chars[i])) {
      i++;
      continue;
    }
    let j = i;
    while (isPart(chars[j])) j++;
    if (SQUEEZED.has(squeeze(chars.slice(i, j).join("")))) mask(i, j);
    i = j;
  }
  // Single letters split by spaces.
  i = 0;
  while (i < chars.length) {
    let j = i;
    while (
      isPart(chars[j]) &&
      !isPart(chars[j + 1]) &&
      chars[j + 1] === " " &&
      isPart(chars[j + 2])
    ) {
      j += 2;
    }
    if (j > i && !isPart(chars[i - 1]) && !isPart(chars[j + 1])) {
      if (SQUEEZED.has(squeeze(chars.slice(i, j + 1).join("")))) mask(i, j + 1);
    }
    i = j + 1;
  }
  return chars.join("");
}

/** `setFilter`: the world's owner turns the filter on or off (the host checks who). */
export function setFilter(draft: Draft, on: boolean): void {
  if (draft.filter === on) return;
  draft.filter = on;
  draft.out.push({ type: "filter", on });
}

// Signs (call 26, acceptance 183)

/** Cleans one line: no control characters, trimmed, at most `signChars` long. */
export function cleanLine(line: string, max: number): string {
  // eslint-disable-next-line no-control-regex
  const plain = line.replace(/[\u0000-\u001f\u007f]/g, "").trim();
  return [...plain].slice(0, max).join("");
}

function signAt(zone: ZoneDraft, cell: Cell) {
  const entity = zone.entity(cell.x, cell.y, cell.z);
  const def = entity ? zone.entityDef(entity) : undefined;
  return entity && def?.components.some((one) => one.kind === "sign") ? entity : undefined;
}

/** `signWrite`: a member writes a sign in reach, filtered while the filter is on. */
export function writeSign(
  draft: Draft,
  player: Player,
  zone: ZoneDraft,
  cell: Cell,
  lines: readonly string[],
): Outcome {
  const rules = draft.balance.home;
  const entity = signAt(zone, cell);
  if (!entity) return "wrong_target";
  if (!reaches(draft, player, cell)) return "too_far";
  if (lines.length > rules.signLines) return "not_allowed";
  const written = Array.from({ length: rules.signLines }, (_, i) => {
    const line = cleanLine(lines[i] ?? "", rules.signChars);
    return draft.filter ? filterText(line) : line;
  });
  zone.putEntity({
    ...entity,
    state: { ...entity.state, sign: { lines: written, by: player.profileId } },
  });
  draft.out.push({
    type: "sign",
    zoneId: zone.id,
    x: cell.x,
    y: cell.y,
    z: cell.z,
    lines: written,
  });
  return undefined;
}

/** `signClear`: the world's owner blanks any sign, from anywhere (the host checks who). */
export function clearSign(draft: Draft, zone: ZoneDraft, cell: Cell): Outcome {
  const entity = signAt(zone, cell);
  if (!entity) return "wrong_target";
  const lines = Array.from({ length: draft.balance.home.signLines }, () => "");
  zone.putEntity({ ...entity, state: { ...entity.state, sign: { lines, by: null } } });
  draft.out.push({ type: "sign", zoneId: zone.id, x: cell.x, y: cell.y, z: cell.z, lines });
  return undefined;
}

// Dyes (5.10)

/** `dye`: the dye in hand goes onto a dye-able piece, which wears its look until dyed again. */
export function dyePiece(
  draft: Draft,
  player: Player,
  zone: ZoneDraft,
  cell: Cell,
  setInventory: (inventory: Player["inventory"]) => void,
): Outcome {
  const entity = zone.entity(cell.x, cell.y, cell.z);
  if (!entity || !furnitureOf(zone.entityDef(entity))?.dye) return "wrong_target";
  const held = player.inventory[player.selected];
  const look = held ? draft.lookups.item(held.item)?.dye : undefined;
  if (!held || !look) return "missing_items";
  if (entity.state.dye === look) return undefined;
  const taken = takeFromSlot(player.inventory, player.selected, 1);
  if (!taken) return "missing_items";
  setInventory(taken.slots);
  zone.putEntity({ ...entity, state: { ...entity.state, dye: look } });
  draft.tally("dyed");
  return undefined;
}

// The wardrobe (call 27, acceptance 184)

/** `wardrobe`: a new look, only at a mirror in reach. The host keeps it. */
export function changeWardrobe(
  draft: Draft,
  player: Player,
  zone: ZoneDraft,
  cell: Cell,
  look: Wardrobe,
): Outcome {
  const base = draft.balance.wardrobe;
  // Thimble the tailor brings more hairs and outfits to every mirror (5.1).
  const tailor = draft.villagers["villager.thimble"]?.home ? base.tailor : undefined;
  const rules = { ...base, ...tailor };
  const entity = zone.entity(cell.x, cell.y, cell.z);
  const def = entity ? zone.entityDef(entity) : undefined;
  if (!def?.components.some((one) => one.kind === "mirror")) return "wrong_target";
  if (!reaches(draft, player, cell)) return "too_far";
  const whole = (n: number, count: number) => Number.isInteger(n) && n >= 0 && n < count;
  if (!whole(look.skin, rules.skins) || !whole(look.eyes, rules.eyes)) return "not_allowed";
  if (!whole(look.hair, rules.hairs) || !whole(look.outfit, rules.outfits)) return "not_allowed";
  if (look.dye !== undefined && !draft.lookups.items.some((item) => item.dye === look.dye)) {
    return "not_allowed";
  }
  draft.out.push({ type: "wardrobe", profileId: player.profileId, look });
  // A costume for Hollow Eve's treats (v0.9, 5.10).
  draft.setPlayer({ ...player, costume: isCostume(look) });
  draft.tally("wardrobe");
  return undefined;
}

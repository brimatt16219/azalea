import type { Draft } from "./draft";
import { filterText } from "./home";
import { addStacks, takeFromSlot } from "./inventory";
import { statOf } from "./skills";
import type { GameReject, Player } from "./state";

/**
 * Pets (docs/25-milestone-v0.4-spec.md, 5.9 and 6.11, call 24, acceptance
 * 181). One pet a character, chosen once from a pet basket. It follows its
 * character within a few tiles and hops up and down with them; it waits at
 * the gangplank of a dungeon unless it is the firefly. It belongs to the
 * character, so it leaves the world when they do. The pup carries a bag of
 * its own, saved with the character; the kitten brings one small thing each
 * morning; the firefly lights the dark of a dungeon (drawing only).
 */

type Outcome = GameReject | undefined;

/** `petAdopt`: the pet basket in a slot gives the pet chosen from it, once. */
export function adoptPet(draft: Draft, player: Player, slot: number, species: string): Outcome {
  const held = player.inventory[slot];
  const use = held ? draft.lookups.item(held.item)?.use : undefined;
  if (use?.kind !== "pet" || !use.pets.includes(species)) return "wrong_target";
  const def = draft.lookups.pet(species);
  if (!def) return "wrong_target";
  if (player.pet) return "already_claimed";
  const taken = takeFromSlot(player.inventory, slot, 1);
  if (!taken) return "missing_items";
  const bag = def.perk === "carry" ? Array<null>(def.slots ?? 0).fill(null) : [];
  draft.setPlayer({
    ...player,
    inventory: taken.slots,
    pet: { species: def.id, name: "", bag },
    petAt: { x: player.body.x, y: player.body.y, h: player.body.h },
  });
  draft.out.push({ type: "inventory", profileId: player.profileId });
  draft.out.push({ type: "pet", profileId: player.profileId });
  return undefined;
}

/** `petName`: a name for the pet, cleaned, cut to its length and filtered while the filter is on. */
export function namePet(draft: Draft, player: Player, name: string): Outcome {
  if (!player.pet) return "wrong_target";
  // eslint-disable-next-line no-control-regex
  const plain = name.replace(/[\u0000-\u001f\u007f]/g, "").trim();
  const cut = [...plain].slice(0, draft.balance.animals.petNameChars).join("");
  const named = draft.filter ? filterText(cut) : cut;
  draft.setPlayer({ ...player, pet: { ...player.pet, name: named } });
  draft.out.push({ type: "pet", profileId: player.profileId });
  return undefined;
}

/** `petOpen`: the pup's bag opens like a chest. Whatever else was open closes. */
export function openPetBag(draft: Draft, player: Player): Outcome {
  const def = player.pet ? draft.lookups.pet(player.pet.species) : undefined;
  if (def?.perk !== "carry" || !player.petAt) return "wrong_target";
  if (player.open) {
    draft.out.push({ type: "containerClosed", profileId: player.profileId, ...player.open });
  }
  draft.setPlayer({ ...player, open: null, petOpen: true });
  draft.out.push({ type: "pet", profileId: player.profileId });
  return undefined;
}

/** True when a pet comes along into the zone its character is in. */
function comesAlong(draft: Draft, player: Player): boolean {
  const zone = draft.zone(player.zoneId);
  const def = player.pet ? draft.lookups.pet(player.pet.species) : undefined;
  if (!zone || !def) return false;
  return !zone.fights || def.intoDungeon;
}

/**
 * Every tick: each pet follows its character (acceptance 181). Beyond
 * `follow` tiles it walks toward them; far away (a zone change, a fall) it
 * appears beside them. In a dungeon it waits at the gangplank, the firefly
 * excepted, and comes back when its character does.
 */
export function petsTick(draft: Draft): void {
  const { petFollow: follow, petSnapTiles: snapTiles, petSpeed: speed } = draft.balance.animals;
  for (const player of draft.sortedPlayers()) {
    if (!player.pet) continue;
    if (!comesAlong(draft, player)) {
      if (player.petAt) draft.setPlayer({ ...player, petAt: null, petOpen: false });
      continue;
    }
    const { x, y, h } = player.body;
    const at = player.petAt;
    const far = at ? Math.hypot(x - at.x, y - at.y) : Infinity;
    if (far > snapTiles) {
      draft.setPlayer({ ...player, petAt: { x, y: y + 0.5, h } });
      continue;
    }
    if (!at || far <= follow) {
      // Close enough: it only hops to the character's height.
      if (at && at.h !== h) draft.setPlayer({ ...player, petAt: { ...at, h } });
      continue;
    }
    const step = Math.min(speed, far - follow);
    draft.setPlayer({
      ...player,
      petAt: { x: at.x + ((x - at.x) / far) * step, y: at.y + ((y - at.y) / far) * step, h },
    });
  }
}

/** 6:00: a kitten brings its character one small thing from the island's forage table. */
export function petsMorning(draft: Draft): void {
  for (const player of draft.sortedPlayers()) {
    const def = player.pet ? draft.lookups.pet(player.pet.species) : undefined;
    const table = def?.perk === "find" ? def.finds : undefined;
    if (!table || table.entries.length === 0) continue;
    const total = table.entries.reduce((sum, entry) => sum + entry.weight, 0);
    let roll = draft.rng.next() * total;
    let found = table.entries[table.entries.length - 1];
    for (const entry of table.entries) {
      roll -= entry.weight;
      if (roll < 0) {
        found = entry;
        break;
      }
    }
    if (!found) continue;
    // The Rancher's keen noses: a little more of what was found, with no roll of its own.
    const count =
      draft.rng.int(found.min, found.max) + Math.floor(statOf(draft, player, ["petFinds"]).add);
    const stacks = draft.stacksOf(found.item, count);
    const added = addStacks(player.inventory, stacks, draft.lookups.item);
    draft.setPlayer({ ...player, inventory: added.slots });
    draft.out.push({ type: "inventory", profileId: player.profileId });
    // What does not fit is left at their feet: nothing is lost.
    const zone = draft.zone(player.zoneId);
    if (added.left.length > 0 && zone) {
      zone.spawnDrops(added.left, player.body.x, player.body.y, player.body.h);
    }
    draft.out.push({ type: "petFound", profileId: player.profileId, item: found.item, count });
  }
}

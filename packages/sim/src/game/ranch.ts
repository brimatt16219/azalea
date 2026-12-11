import { nightRitualAt } from "./starlight";
import type { AnimalDef } from "@azalea/content";
import type { CarriedAnimal, ItemStack, Stars, TileEntity } from "../world/tileEntities";
import type { Draft, ZoneDraft } from "./draft";
import { componentOf } from "./draft";
import { hourNow, rollStars } from "./fields";
import { addStacks, takeFromSlot } from "./inventory";
import { fillRoom } from "./rooms";
import { addXp, chanceOf, reaches, statOf } from "./skills";
import type { Animal, AnimalGenes, Cell, GameReject, Player } from "./state";

/**
 * Barn animals (docs/25-milestone-v0.4-spec.md, 5.9 and 6.11, acceptance 179
 * and 180). An animal is an entity of its zone, like a villager, kept in the
 * world's `animals`. It lives in a barn: a closed room with no bed, a trough
 * and a feeder, named by its feeder's cell. At 6:00 an animal fed the day
 * before has its product, with stars that follow its affection; one petted
 * the day before grows fonder; and it eats from its feeder for the new day.
 */

type Outcome = GameReject | undefined;

const SIDES = [
  [0, -1],
  [1, 0],
  [0, 1],
  [-1, 0],
] as const;

const key = (cell: Cell) => `${cell.x},${cell.y},${cell.z}`;

const PLAIN_GENES: AnimalGenes = { yield: 1, speed: 1, temperament: 1, coat: 0 };
/** An animal's genes, all 1 and the plain coat when it has none (v0.8, call 29). */
export const genesOf = (animal: Pick<Animal, "genes">): AnimalGenes => animal.genes ?? PLAIN_GENES;

/** Young until the morning its `youngUntil` comes (5.4). */
export const isYoung = (animal: Pick<Animal, "youngUntil">, day: number): boolean =>
  animal.youngUntil !== undefined && animal.youngUntil > day;

/** The barn around a cell: its feeder and trough, or undefined when the room is not one. */
export function barnAt(
  draft: Draft,
  zone: ZoneDraft,
  from: Cell,
): { feeder: Cell; trough: Cell } | undefined {
  const { open, tiles } = fillRoom(draft, zone, from);
  if (open) return undefined;
  let feeder: Cell | undefined;
  let trough: Cell | undefined;
  for (const tile of tiles) {
    const entity = zone.entity(tile.x, tile.y, tile.z);
    if (!entity) continue;
    const def = zone.entityDef(entity);
    // A bed makes it a home, not a barn (5.9).
    if (componentOf(def, "bed")) return undefined;
    const at = { x: entity.x, y: entity.y, z: entity.z };
    if (!feeder && def?.tags.includes("feeder")) feeder = at;
    if (!trough && def?.tags.includes("trough")) trough = at;
  }
  return feeder && trough ? { feeder, trough } : undefined;
}

/** The animals that live in a barn, by its feeder's cell. */
function animalsOf(draft: Draft, zoneId: string, feeder: Cell): Animal[] {
  const named = key(feeder);
  return Object.values(draft.animals).filter(
    (animal) => animal.zoneId === zoneId && key(animal.barn) === named,
  );
}

/** Where an animal stands, as a cell. */
export function animalCell(animal: Pick<Animal, "pos">): Cell {
  return {
    x: Math.floor(animal.pos.x),
    y: Math.floor(animal.pos.y),
    z: Math.floor(animal.pos.h / 2),
  };
}

/** True while the animals sleep (5.9): from 20:00 until the morning. */
export function animalsAsleep(draft: Draft): boolean {
  const hour = hourNow(draft);
  return hour >= draft.balance.animals.sleepHour || hour < draft.balance.time.dayStartHour;
}

/** A basket set down in a barn (5.9): the animal moves in, up to `barnMax` a barn. */
export function placeAnimal(
  draft: Draft,
  player: Player,
  zone: ZoneDraft,
  slot: number,
  def: AnimalDef,
  cell: Cell,
): Outcome {
  if (!reaches(draft, player, cell)) return "too_far";
  if (!zone.isEmpty(cell.x, cell.y, cell.z)) return "blocked";
  const barn = barnAt(draft, zone, cell);
  if (!barn) return "no_barn";
  if (animalsOf(draft, zone.id, barn.feeder).length >= draft.balance.animals.barnMax) {
    return "barn_full";
  }
  const carried = player.inventory[slot]?.inst;
  const kept = carried && "animal" in carried ? carried.animal : undefined;
  const taken = takeFromSlot(player.inventory, slot, 1);
  if (!taken) return "missing_items";
  draft.setPlayer({ ...player, inventory: taken.slots });
  draft.out.push({ type: "inventory", profileId: player.profileId });
  const id = `animal.${draft.tick}.${Object.keys(draft.animals).length}`;
  draft.animals = {
    ...draft.animals,
    [id]: {
      id,
      def: def.id,
      zoneId: zone.id,
      barn: barn.feeder,
      pos: { x: cell.x + 0.5, y: cell.y + 0.5, h: 2 * cell.z },
      affection: kept?.affection ?? 0,
      fedDay: 0,
      pettedDay: 0,
      madeDay: draft.clock.day,
      ready: null,
      moveAt: draft.tick + draft.balance.animals.stepTicks[0],
      out: null,
      // A new animal from a basket: stats of 1 to 2 and the plain coat (5.4).
      // One lifted back into its basket keeps its own (D-313).
      genes: kept
        ? { yield: kept.yield, speed: kept.speed, temperament: kept.temperament, coat: kept.coat }
        : {
            yield: draft.rng.int(1, draft.balance.animals.startMax),
            speed: draft.rng.int(1, draft.balance.animals.startMax),
            temperament: draft.rng.int(1, draft.balance.animals.startMax),
            coat: 0,
          },
    },
  };
  draft.out.push({ type: "animals", zoneId: zone.id });
  draft.tally("animals");
  return undefined;
}

/**
 * An animal lifted back into its basket with an empty hand (D-313): its genes
 * and affection go with it, and set down in a barn it moves in as it was. A
 * barn is never left full of animals that cannot be moved.
 */
export function liftAnimal(draft: Draft, player: Player, zone: ZoneDraft, cell: Cell): Outcome {
  const animal = animalNear(draft, zone.id, cell);
  if (!animal) return "wrong_target";
  if (!reaches(draft, player, animalCell(animal))) return "too_far";
  const basket = draft.lookups.item(`item.${animal.def.slice("animal.".length)}_basket`);
  if (basket?.use?.kind !== "animal" || basket.use.animal !== animal.def) return "not_allowed";
  const genes = genesOf(animal);
  const carried: CarriedAnimal = {
    yield: genes.yield,
    speed: genes.speed,
    temperament: genes.temperament,
    coat: genes.coat,
    affection: animal.affection,
  };
  const added = addStacks(
    player.inventory,
    [{ item: basket.id, count: 1, inst: { animal: carried } }],
    draft.lookups.item,
  );
  if (added.left.length > 0) return "inventory_full";
  draft.setPlayer({ ...player, inventory: added.slots });
  draft.out.push({ type: "inventory", profileId: player.profileId });
  draft.animals = Object.fromEntries(
    Object.entries(draft.animals).filter(([id]) => id !== animal.id),
  );
  draft.out.push({ type: "animals", zoneId: zone.id });
  return undefined;
}

/** Whether an animal stands at a cell (D-313). */
export function animalAt(draft: Draft, zoneId: string, cell: Cell): boolean {
  return animalNear(draft, zoneId, cell) !== undefined;
}

/** The animal standing at a cell, or the nearest one within a tile of its middle. */
function animalNear(draft: Draft, zoneId: string, cell: Cell): Animal | undefined {
  let best: Animal | undefined;
  let bestDistance = Infinity;
  for (const animal of Object.values(draft.animals)) {
    if (animal.zoneId !== zoneId || Math.floor(animal.pos.h / 2) !== cell.z) continue;
    const d = Math.hypot(animal.pos.x - (cell.x + 0.5), animal.pos.y - (cell.y + 0.5));
    if (d <= 1 && d < bestDistance) {
      best = animal;
      bestDistance = d;
    }
  }
  return best;
}

function setAnimal(draft: Draft, animal: Animal): void {
  draft.animals = { ...draft.animals, [animal.id]: animal };
  draft.out.push({ type: "animals", zoneId: animal.zoneId });
}

/**
 * The Rancher's shepherd's bell (v0.7, 5.1, D-245): rung in a barn, every
 * product waiting there comes into the bag, as a pick up each. What does not
 * fit stays on its animal.
 */
export function ringBell(draft: Draft, player: Player, zone: ZoneDraft): Outcome {
  const feet = {
    x: Math.floor(player.body.x),
    y: Math.floor(player.body.y),
    z: Math.floor(player.body.h / 2),
  };
  const barn = barnAt(draft, zone, feet);
  if (!barn) return "wrong_target";
  const herd = animalsOf(draft, zone.id, barn.feeder)
    .filter((one) => one.ready)
    .sort((a, b) => (a.id < b.id ? -1 : 1));
  if (herd.length === 0) return "wrong_target";
  let now = player;
  let taken = 0;
  for (const animal of herd) {
    if (!animal.ready) continue;
    const product = finerProduct(draft, now, animal.ready);
    const added = addStacks(now.inventory, [product], draft.lookups.item);
    if (added.left.length > 0) continue;
    now = { ...now, inventory: added.slots };
    draft.setPlayer(now);
    draft.out.push({ type: "pickup", profileId: player.profileId, item: product.item, count: 1 });
    draft.tally("animal_products");
    husbandry(draft, now, draft.balance.skillXp.product);
    now = draft.player(player.profileId) ?? now;
    setAnimal(draft, { ...animal, ready: null });
    taken++;
  }
  if (taken === 0) return "inventory_full";
  draft.out.push({ type: "inventory", profileId: player.profileId });
  return undefined;
}

/**
 * The Rancher's fine products (v0.7, 5.1): a product picked up now and then
 * gains a star, up to three. The dice are rolled only for a character with the perk.
 */
function finerProduct(draft: Draft, player: Player, stack: ItemStack): ItemStack {
  const chance = chanceOf(draft, player, "productStar");
  const stars = stack.inst && "stars" in stack.inst ? (stack.inst.stars ?? 0) : 0;
  if (chance <= 0 || stars >= 3 || !draft.rng.chance(chance)) return stack;
  return { ...stack, inst: { stars: (stars + 1) as Stars } };
}

/**
 * `pet`: once a day, an animal is petted; affection grows the next morning
 * (acceptance 179). A product waiting on it comes into the bag at the same time.
 */
export function petAnimal(draft: Draft, player: Player, zone: ZoneDraft, cell: Cell): Outcome {
  const animal = animalNear(draft, zone.id, cell);
  if (!animal) return "wrong_target";
  if (!reaches(draft, player, animalCell(animal))) return "too_far";
  const today = draft.clock.day;
  if (animal.pettedDay === today && !animal.ready) return "already_claimed";
  let next = animal;
  if (animal.ready) {
    const product = finerProduct(draft, player, animal.ready);
    const added = addStacks(player.inventory, [product], draft.lookups.item);
    if (added.left.length > 0) return "inventory_full";
    draft.setPlayer({ ...player, inventory: added.slots });
    draft.out.push({ type: "inventory", profileId: player.profileId });
    draft.out.push({
      type: "pickup",
      profileId: player.profileId,
      item: animal.ready.item,
      count: animal.ready.count,
    });
    draft.tally("animal_products");
    husbandry(draft, player, draft.balance.skillXp.product);
    next = { ...next, ready: null };
  }
  if (animal.pettedDay !== today) {
    // Husbandry makes a pat count for more affection the next morning (6.10).
    const { add, mul } = statOf(draft, player, ["affection"]);
    // The Rancher's soft hands add affection on top (v0.7, 5.1).
    const extra =
      statOf(draft, player, ["petAffection"]).add / draft.balance.animals.affectionPerPet;
    next = { ...next, pettedDay: today, pettedMul: (1 + add) * mul + extra };
    husbandry(draft, player, draft.balance.skillXp.pet);
    draft.tally("petted");
    draft.out.push({ type: "petted", profileId: player.profileId, animal: animal.id });
  }
  setAnimal(draft, next);
  return undefined;
}

const feeds = (draft: Draft, def: AnimalDef, item: string) =>
  def.feed.some((ref) =>
    "item" in ref ? ref.item === item : draft.lookups.item(item)?.tags.includes(ref.tag) === true,
  );

/** `feed`: the feed in hand, one of it, fills an animal for today. */
export function feedAnimal(draft: Draft, player: Player, zone: ZoneDraft, cell: Cell): Outcome {
  const animal = animalNear(draft, zone.id, cell);
  const def = animal ? draft.lookups.animal(animal.def) : undefined;
  if (!animal || !def) return "wrong_target";
  if (!reaches(draft, player, animalCell(animal))) return "too_far";
  const held = player.inventory[player.selected];
  // Its love item marks it loved today (v0.8, 5.4).
  const loves =
    held !== null &&
    held !== undefined &&
    ("item" in def.love
      ? def.love.item === held.item
      : draft.lookups.item(held.item)?.tags.includes(def.love.tag) === true);
  if (loves && animal.lovedDay !== draft.clock.day) {
    const taken = takeFromSlot(player.inventory, player.selected, 1);
    if (!taken) return "missing_items";
    draft.setPlayer({ ...player, inventory: taken.slots });
    draft.out.push({ type: "inventory", profileId: player.profileId });
    setAnimal(draft, { ...animal, lovedDay: draft.clock.day });
    draft.tally("loved");
    return undefined;
  }
  if (!held || !feeds(draft, def, held.item)) return loves ? "already_claimed" : "missing_items";
  if (animal.fedDay === draft.clock.day) return "not_hungry";
  const taken = takeFromSlot(player.inventory, player.selected, 1);
  if (!taken) return "missing_items";
  draft.setPlayer({ ...player, inventory: taken.slots });
  draft.out.push({ type: "inventory", profileId: player.profileId });
  setAnimal(draft, { ...animal, fedDay: draft.clock.day });
  husbandry(draft, player, draft.balance.skillXp.feed);
  return undefined;
}

const husbandry = (draft: Draft, player: Player, amount: number) =>
  addXp(draft, player.profileId, { skill: "skill.husbandry", amount });

/** Stars for a product (5.9): the odds at 0 affection, turned toward the top as affection grows. */
function productStars(draft: Draft, affection: number): Stars {
  const odds = draft.balance.animals.quality;
  const a = Math.max(0, Math.min(100, affection)) / 100;
  const turned = odds.map((one, i) => one * (1 - a) + (odds[odds.length - 1 - i] ?? 0) * a);
  return rollStars(draft, turned);
}

/** Eats one feed from the barn's feeder, with water from its trough. True when it did. */
function eatFromFeeder(draft: Draft, zone: ZoneDraft, animal: Animal, def: AnimalDef): boolean {
  const at = animal.barn;
  const barn = barnAt(draft, zone, animalCell(animal));
  if (!barn || key(barn.feeder) !== key(at)) return false;
  const feeder = zone.entity(at.x, at.y, at.z);
  const trough = zone.entity(barn.trough.x, barn.trough.y, barn.trough.z);
  const slots = feeder?.state.container?.slots;
  const tank = trough?.state.tank;
  const water = draft.balance.animals.waterPerDay;
  if (!feeder || !trough || !slots || !tank || tank.fluid !== "fluid.water" || tank.mb < water) {
    return false;
  }
  const slot = slots.findIndex((stack) => stack !== null && feeds(draft, def, stack.item));
  const taken = slot < 0 ? undefined : takeFromSlot(slots, slot, 1);
  if (!taken) return false;
  zone.putEntity(
    { ...feeder, state: { ...feeder.state, container: { slots: taken.slots } } },
    "container",
  );
  const mb = tank.mb - water;
  zone.putEntity({
    ...trough,
    state: { ...trough.state, tank: { fluid: mb > 0 ? tank.fluid : null, mb } },
  });
  return true;
}

function withoutGolden(animal: Animal): Animal {
  const next: { -readonly [K in keyof Animal]: Animal[K] } = { ...animal };
  delete next.golden;
  return next;
}

/** 6:00 for every animal (acceptance 179): products, affection, then breakfast. */
export function animalsMorning(draft: Draft): void {
  const day = draft.clock.day;
  const rules = draft.balance.animals;
  for (const listed of Object.values(draft.animals).sort((a, b) => (a.id < b.id ? -1 : 1))) {
    const def = draft.lookups.animal(listed.def);
    const zone = draft.zone(listed.zoneId);
    if (!def || !zone) continue;
    let animal = listed;
    const genes = genesOf(animal);
    const fedYesterday = animal.fedDay === day - 1;
    // Speed takes a day off a product of two days or more at its top (call 29).
    const every =
      def.everyDays >= 2 && genes.speed >= rules.fastSpeed ? def.everyDays - 1 : def.everyDays;
    const young = isYoung(animal, day);
    if (fedYesterday && !young && !animal.ready && day - animal.madeDay >= every) {
      const stars = productStars(draft, animal.affection);
      // Yield gives a chance of a second one.
      const second =
        genes.yield > 1 && draft.rng.chance(((genes.yield - 1) * rules.yieldPer) / 100);
      // The Herd's night ritual: a chance of a star more (v0.9, D-357).
      const herd =
        stars < 3 &&
        nightRitualAt(
          draft,
          zone,
          { x: Math.floor(animal.pos.x), y: Math.floor(animal.pos.y), z: animal.barn.z },
          "herd",
          true,
        ) &&
        draft.rng.chance(draft.balance.nightRituals.herdStar);
      const finalStars = (herd ? stars + 1 : stars) as Stars;
      const product: ItemStack = {
        item: def.product,
        count: second ? 2 : 1,
        inst: { stars: finalStars },
      };
      animal = { ...animal, ready: product, madeDay: day };
    }
    // The Rancher's Golden morning (v0.7, 6.1): a product with three stars,
    // fed or not, or the one waiting made golden.
    if (animal.golden) {
      const stars = draft.balance.callings.capstone.goldenStars as Stars;
      const ready = animal.ready ?? { item: def.product, count: 1 };
      animal = {
        ...withoutGolden(animal),
        ready: { ...ready, inst: { stars } },
        madeDay: day,
        // And its next baby gets one more on every stat (v0.8, call 44).
        sureTrait: true,
      };
    }
    if (animal.pettedDay === day - 1) {
      // Temperament makes each pat count for more (call 29).
      const temper = 1 + (genes.temperament - 1) * rules.temperamentPer;
      const gain = Math.round(rules.affectionPerPet * (animal.pettedMul ?? 1) * temper);
      animal = { ...animal, affection: Math.min(100, animal.affection + gain) };
    }
    if (eatFromFeeder(draft, zone, animal, def)) animal = { ...animal, fedDay: day };
    if (animal !== listed) setAnimal(draft, animal);
  }
  breedLoved(draft);
}

/**
 * Babies at 6:00 (5.4, 6.3, acceptance 347): two animals of a kind in one
 * barn, both given their love item yesterday, grown, and neither a parent
 * within `breedDays`, have a baby while the barn has room. Pairs go in the
 * order of their ids.
 */
function breedLoved(draft: Draft): void {
  const day = draft.clock.day;
  const rules = draft.balance.animals;
  const barns = new Map<string, Animal[]>();
  for (const animal of Object.values(draft.animals).sort((a, b) => (a.id < b.id ? -1 : 1))) {
    const at = `${animal.zoneId}|${key(animal.barn)}`;
    barns.set(at, [...(barns.get(at) ?? []), animal]);
  }
  for (const living of barns.values()) {
    let room = rules.barnMax - living.length;
    const ready = living.filter(
      (one) =>
        one.lovedDay === day - 1 &&
        !isYoung(one, day) &&
        (one.bredDay === undefined || day - one.bredDay >= rules.breedDays),
    );
    const byKind = new Map<string, Animal[]>();
    for (const one of ready) byKind.set(one.def, [...(byKind.get(one.def) ?? []), one]);
    for (const [kind, parents] of byKind) {
      const def = draft.lookups.animal(kind);
      if (!def) continue;
      for (let i = 0; i + 1 < parents.length && room > 0; i += 2) {
        const a = parents[i];
        const b = parents[i + 1];
        if (!a || !b) break;
        const baby = babyOf(draft, def, a, b);
        draft.animals = {
          ...draft.animals,
          [baby.id]: baby,
          [a.id]: { ...withoutSure(a), bredDay: day },
          [b.id]: { ...withoutSure(b), bredDay: day },
        };
        draft.out.push({ type: "animals", zoneId: baby.zoneId });
        draft.count("animals_bred", def.id);
        const coat = def.coats[genesOf(baby).coat]?.sprite ?? def.sprite;
        draft.count("coats", coat);
        // The last two coats are the rare ones (5.4).
        if (genesOf(baby).coat >= def.coats.length - 2) draft.count("rare_coats", def.id);
        // A baby with every stat at the top (v0.8, the Husbandry capstone).
        const genes = genesOf(baby);
        const top = draft.balance.animals.maxStat;
        if (genes.yield >= top && genes.speed >= top && genes.temperament >= top) {
          draft.count("perfect_animals", def.id);
        }
        room--;
      }
    }
  }
}

function withoutSure(animal: Animal): Animal {
  const next: { -readonly [K in keyof Animal]: Animal[K] } = { ...animal };
  delete next.sureTrait;
  return next;
}

/** A baby's genes (call 29): each stat from one parent or the other, one up at `geneUp`. */
function babyOf(draft: Draft, def: AnimalDef, a: Animal, b: Animal): Animal {
  const rules = draft.balance.animals;
  const ga = genesOf(a);
  const gb = genesOf(b);
  const sure = a.sureTrait || b.sureTrait ? 1 : 0;
  const stat = (name: "yield" | "speed" | "temperament") => {
    const from = draft.rng.chance(0.5) ? ga[name] : gb[name];
    const up = draft.rng.chance(rules.geneUp / 100) ? 1 : 0;
    return Math.min(draft.balance.animals.maxStat, from + up + sure);
  };
  const genes: AnimalGenes = {
    yield: stat("yield"),
    speed: stat("speed"),
    temperament: stat("temperament"),
    // A coat from a parent, or one of the two rare coats. The first rare coat of a
    // kind is sure by its `rareCoatPity`th baby, so bad luck never holds it back (D-313).
    coat:
      draft.rng.chance(rules.rareCoat / 100) ||
      (!draft.counters[`rare_coats:${def.id}`] &&
        (draft.counters[`animals_bred:${def.id}`] ?? 0) + 1 >= rules.rareCoatPity)
        ? def.coats.length - 2 + (draft.rng.chance(0.5) ? 1 : 0)
        : draft.rng.chance(0.5)
          ? ga.coat
          : gb.coat,
  };
  const day = draft.clock.day;
  const id = `animal.${draft.tick}.${Object.keys(draft.animals).length}`;
  return {
    id,
    def: def.id,
    zoneId: a.zoneId,
    barn: a.barn,
    pos: a.pos,
    affection: 0,
    fedDay: 0,
    pettedDay: 0,
    madeDay: day,
    ready: null,
    moveAt: draft.tick + rules.stepTicks[0],
    out: null,
    genes,
    youngUntil: day + rules.youngDays,
  };
}

/**
 * The Feeding Fern at 6:00 (v0.7, 5.3): every animal of the barn the fern
 * stands in that has not eaten today is fed, as `feed` does, while `pay`
 * (its Nectar for one animal) holds. How many were fed.
 */
export function feedBarnFrom(
  draft: Draft,
  zone: ZoneDraft,
  from: Cell,
  pay: () => boolean,
): number {
  const barn = barnAt(draft, zone, from);
  if (!barn) return 0;
  const day = draft.clock.day;
  let fed = 0;
  const animals = animalsOf(draft, zone.id, barn.feeder).sort((a, b) => (a.id < b.id ? -1 : 1));
  for (const animal of animals) {
    if (animal.fedDay === day) continue;
    if (!pay()) break;
    setAnimal(draft, { ...animal, fedDay: day });
    fed++;
  }
  return fed;
}

/** True on a clear day in the pen hours, when animals may go out to a fenced pen (5.9). */
function penTime(draft: Draft): boolean {
  const [from, to] = draft.balance.animals.penHours;
  const hour = hourNow(draft);
  return draft.weather.today === draft.balance.animals.penWeather && hour >= from && hour < to;
}

/** True for a floor cell an animal may stand in. */
function standable(zone: ZoneDraft, cell: Cell): boolean {
  return (
    zone.isEmpty(cell.x, cell.y, cell.z) &&
    zone.blockDef(cell.x, cell.y, cell.z - 1)?.walkableTop === true
  );
}

/**
 * True when the floor an animal can walk to from a cell is a small closed
 * place: a pen, kept in by fences, walls or anything standing. A fence is
 * one layer high, so this is its own fill, not a room's.
 */
function penAround(draft: Draft, zone: ZoneDraft, from: Cell): boolean {
  const most = draft.balance.animals.penMaxTiles;
  const seen = new Set<string>([key(from)]);
  const queue: Cell[] = [from];
  for (let at = 0; at < queue.length; at++) {
    const cell = queue[at];
    if (!cell) break;
    for (const [dx, dy] of SIDES) {
      const next = { x: cell.x + dx, y: cell.y + dy, z: cell.z };
      if (seen.has(key(next)) || !standable(zone, next)) continue;
      seen.add(key(next));
      if (seen.size > most) return false;
      queue.push(next);
    }
  }
  return true;
}

/**
 * A cell beside an animal that it may step to. Walls and fences keep it in.
 * A door lets it hop through only on a clear day in the pen hours, and only
 * into a closed place beyond (a fenced pen touching the barn door, 5.9), so
 * it can never wander off.
 */
function stepTo(draft: Draft, zone: ZoneDraft, from: Cell, side: number): Cell | undefined {
  const [dx, dy] = SIDES[side % SIDES.length] ?? [0, 0];
  const to = { x: from.x + dx, y: from.y + dy, z: from.z };
  const entity = zone.entity(to.x, to.y, to.z);
  if (entity && componentOf(zone.entityDef(entity), "door")) {
    const beyond = { x: to.x + dx, y: to.y + dy, z: to.z };
    if (!penTime(draft) || !standable(zone, beyond)) return undefined;
    return penAround(draft, zone, beyond) ? beyond : undefined;
  }
  return standable(zone, to) ? to : undefined;
}

/**
 * Animals wander their barn a tile at a time, now and then, and sleep at
 * night. An animal whose barn is gone stays where it is: nothing is lost.
 */
export function animalsTick(draft: Draft): void {
  const asleep = animalsAsleep(draft);
  const [least, most] = draft.balance.animals.stepTicks;
  const outing = penTime(draft);
  for (const animal of Object.values(draft.animals)) {
    if (draft.tick < animal.moveAt) continue;
    const zone = draft.zone(animal.zoneId);
    if (!zone || zone.pausedAt !== undefined) continue;
    const moveAt = draft.tick + draft.rng.int(least, most);
    // Out in the pen when the outing ends: back in through the door it came by.
    if (!outing && animal.out) {
      const home = animal.out;
      if (standable(zone, home)) {
        const pos = { x: home.x + 0.5, y: home.y + 0.5, h: animal.pos.h };
        draft.animals = { ...draft.animals, [animal.id]: { ...animal, pos, out: null, moveAt } };
        continue;
      }
    }
    if (asleep) continue;
    const at = animalCell(animal);
    const to = stepTo(draft, zone, at, draft.rng.int(0, 3));
    const pos = to ? { x: to.x + 0.5, y: to.y + 0.5, h: animal.pos.h } : animal.pos;
    // Two tiles at once is a hop through the barn door, out or back in.
    const hopped = to !== undefined && Math.abs(to.x - at.x) + Math.abs(to.y - at.y) > 1;
    const out = hopped ? (animal.out ? null : at) : animal.out;
    draft.animals = { ...draft.animals, [animal.id]: { ...animal, pos, out, moveAt } };
  }
}

/**
 * A villager's chores in a barn (6.7), for the animals job: products into
 * the chest, a stack of feed from the chest into the feeder, and one animal
 * petted. Returns what the job waits on, or null when it could work.
 */
export function barnChores(
  draft: Draft,
  zone: ZoneDraft,
  feederCell: Cell,
  chest: TileEntity,
  store: (stacks: ItemStack[]) => boolean,
): "full" | "empty" | null {
  const today = draft.clock.day;
  const herd = animalsOf(draft, zone.id, feederCell).sort((a, b) => (a.id < b.id ? -1 : 1));
  let full = false;
  for (const animal of herd) {
    if (!animal.ready) continue;
    if (!store([animal.ready])) {
      full = true;
      continue;
    }
    draft.tally("animal_products");
    setAnimal(draft, { ...animal, ready: null });
  }
  // Top up the feeder with one stack from the chest that any of the herd eats.
  const feeder = zone.entity(feederCell.x, feederCell.y, feederCell.z);
  const box = zone.entity(chest.x, chest.y, chest.z);
  const feederSlots = feeder?.state.container?.slots;
  const chestSlots = box?.state.container?.slots;
  let fed = false;
  if (feeder && box && feederSlots && chestSlots) {
    const eats = (item: string) =>
      herd.some((animal) => {
        const def = draft.lookups.animal(animal.def);
        return def !== undefined && feeds(draft, def, item);
      });
    const slot = chestSlots.findIndex((stack) => stack !== null && eats(stack.item));
    const stack = chestSlots[slot];
    if (stack) {
      const added = addStacks(feederSlots, [stack], draft.lookups.item);
      const moved = stack.count - added.left.reduce((sum, one) => sum + one.count, 0);
      const taken = moved > 0 ? takeFromSlot(chestSlots, slot, moved) : undefined;
      if (taken) {
        zone.putEntity(
          { ...feeder, state: { ...feeder.state, container: { slots: added.slots } } },
          "container",
        );
        zone.putEntity({ ...box, state: { ...box.state, container: { slots: taken.slots } } });
        fed = true;
      }
    }
  }
  const unpetted = herd.find((animal) => animal.pettedDay !== today);
  const current = unpetted ? draft.animals[unpetted.id] : undefined;
  if (current) setAnimal(draft, { ...current, pettedDay: today });
  if (full) return "full";
  return fed || current || herd.length > 0 ? null : "empty";
}

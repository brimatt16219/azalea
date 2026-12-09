import { HOME_ZONE, type RecipeDef, type SceneDef, type VillagerDef } from "@azalea/content";
import { chainProgress } from "./almanac";
import { ticks, type Draft, type ZoneDraft } from "./draft";
import { unitPrice } from "./economy";
import { findRoom } from "./rooms";
import { addXp, factorOf, itemMatcher, reaches, seasonOf, statOf } from "./skills";
import type {
  Cell,
  Friendship,
  GameEvent,
  GameReject,
  Player,
  TradeOffer,
  Villager,
} from "./state";
import { addMerit, tradeHearts } from "./town";
import { buysLeft, villagerAt, villagerCell } from "./villagers";

/**
 * Neighbors (docs/25-milestone-v0.4-spec.md, 5.2 to 5.4 and 6.1 to 6.4a):
 * talking, gifts and hearts, the day's requests, each villager's story and
 * their heart scenes. Friendship is per character and never goes down.
 */

type Outcome = GameReject | undefined;

/** How a gift is taken. */
export type Like = "loved" | "liked" | "neutral" | "disliked";

/** A character who has never talked to a villager. */
export const NO_FRIENDSHIP: Friendship = {
  points: 0,
  talkedDay: 0,
  giftWeek: -1,
  gifts: 0,
  scenes: [],
};

export function friendshipOf(player: Pick<Player, "friendship">, villager: string): Friendship {
  return player.friendship[villager] ?? NO_FRIENDSHIP;
}

/** Whole hearts for a number of points, up to the most there are. */
export function heartsFrom(draft: Draft, points: number): number {
  const rules = draft.balance.villagers;
  return Math.min(rules.hearts, Math.floor(points / rules.pointsPerHeart));
}

/** A character's hearts with a villager. */
export function heartsOf(
  draft: Draft,
  player: Pick<Player, "friendship">,
  villager: string,
): number {
  return heartsFrom(draft, friendshipOf(player, villager).points);
}

/** The most hearts any member here has with a villager (a world quest, 5.13). */
export function bestHearts(draft: Draft, villager: string): number {
  let best = 0;
  for (const player of draft.players.values())
    best = Math.max(best, heartsOf(draft, player, villager));
  return best;
}

/** The week of a calendar day: a week is 7 days, counted from day 1 (5.2). */
export function weekOf(day: number): number {
  return Math.floor((day - 1) / 7);
}

/** True on a villager's birthday. */
export function isBirthday(draft: Draft, def: VillagerDef): boolean {
  const { daysPerSeason } = draft.balance.time;
  const day = ((draft.clock.day - 1) % daysPerSeason) + 1;
  return seasonOf(draft)?.id === def.birthday.season && day === def.birthday.day;
}

/** How a villager takes a gift of an item. A favorite dish is loved. */
export function likeOf(draft: Draft, def: VillagerDef, item: string): Like {
  if (def.favoriteDishes.includes(item)) return "loved";
  const matches = (refs: VillagerDef["likes"]["loved"]) =>
    refs.some((ref) => itemMatcher(draft, ref)(item));
  if (matches(def.likes.loved)) return "loved";
  if (matches(def.likes.liked)) return "liked";
  if (matches(def.likes.disliked)) return "disliked";
  return "neutral";
}

function setFriendship(draft: Draft, profileId: string, villager: string, next: Friendship): void {
  const player = draft.player(profileId);
  if (!player) return;
  draft.setPlayer({ ...player, friendship: { ...player.friendship, [villager]: next } });
}

/**
 * Adds friendship points (5.2). A heart reached is news, and an Almanac
 * objective may have moved. Nothing ever takes points away.
 */
export function befriend(draft: Draft, profileId: string, villager: string, by: number): void {
  const player = draft.player(profileId);
  if (!player) return;
  const was = friendshipOf(player, villager);
  // Friendship (the skill) makes every bit of it go further (v0.5, 6.10).
  const { add, mul } = statOf(draft, player, ["friendship"]);
  const earned = Math.max(0, Math.floor(by * (1 + add) * mul));
  const points = was.points + earned;
  setFriendship(draft, profileId, villager, { ...was, points });
  const hearts = heartsFrom(draft, points);
  addXp(draft, profileId, {
    skill: "skill.friendship",
    amount: Math.floor(earned / draft.balance.skillXp.friendshipPoints),
  });
  draft.out.push({
    type: "friendship",
    profileId,
    villager,
    points,
    hearts,
    heartUp: hearts > heartsFrom(draft, was.points),
  });
  draft.almanacDirty = true;
}

// Prices and stock tiers (6.2 and 6.4a)

/**
 * What a villager's mood and a friend's discount do to their prices: up to
 * `priceRange` either side of a happiness of 50, and 5 percent off from 2 hearts.
 */
export function priceMul(
  draft: Draft,
  player: Pick<Player, "friendship">,
  villager: string,
): number {
  const rules = draft.balance;
  const happiness = draft.villagers[villager]?.happiness ?? rules.happiness.base;
  const mood = 1 + (rules.happiness.priceRange * (rules.happiness.base - happiness)) / 50;
  const friend =
    heartsOf(draft, player, villager) >= rules.villagers.discountHearts
      ? 1 - rules.villagers.discount
      : 1;
  return mood * friend;
}

/** The villager whose station a trade is at, if any. */
export function villagerOfTrade(draft: Draft, recipe: RecipeDef): VillagerDef | undefined {
  return draft.lookups.villagers.find((def) => def.station === recipe.station);
}

/** What one of a trade costs this character, in Pels. */
export function tradePrice(
  draft: Draft,
  player: Pick<Player, "friendship">,
  recipe: RecipeDef,
): number {
  const pels = recipe.pels ?? 0;
  if (pels <= 0) return 0;
  const def = villagerOfTrade(draft, recipe);
  const mul = def ? priceMul(draft, player, def.id) : 1;
  return Math.max(1, Math.round(pels * mul));
}

const tradeKey = (recipe: RecipeDef) => `trade:${recipe.id}`;

/** A villager's trades as this character sees them: what is left today, the price, the hearts. */
export function tradeOffers(draft: Draft, player: Player, def: VillagerDef): TradeOffer[] {
  return draft.lookups.recipesAt(def.station).map((recipe) => ({
    recipeId: recipe.id,
    left: Math.max(0, (recipe.dailyLimit ?? 0) - (draft.daily[tradeKey(recipe)] ?? 0)),
    pels: tradePrice(draft, player, recipe),
    hearts: tradeHearts(draft, player, recipe.hearts ?? 0),
  }));
}

/** A Blooming (and later a boss beaten) restocks every shop at once (D-102). */
export function restockShops(draft: Draft): void {
  const kept = Object.entries(draft.daily).filter(([key]) => !key.startsWith("trade:"));
  if (kept.length !== Object.keys(draft.daily).length) draft.daily = Object.fromEntries(kept);
}

// Talking (6.1)

/** Which band of heart lines a number of hearts is in: 0 to 2, 3 to 5, 6 to 8, 9 to 10. */
function bandOf(hearts: number): 0 | 1 | 2 | 3 {
  return hearts >= 9 ? 3 : hearts >= 6 ? 2 : hearts >= 3 ? 1 : 0;
}

function pick(draft: Draft, lines: readonly string[]): string {
  return lines[draft.rng.int(0, lines.length - 1)] ?? lines[0] ?? "";
}

/** The hour on the clock, 6 to 25 (1:00 is 25). */
export function hourOf(draft: Draft): number {
  const { time } = draft.balance;
  return time.dayStartHour + Math.floor(draft.clock.tickOfDay / time.ticksPerHour);
}

/** A stack that is a tool or holds charges is never given away by talking with it in hand. */
function givable(stack: Player["inventory"][number]): boolean {
  if (!stack) return false;
  const inst = stack.inst;
  return !inst || "stars" in inst || "dish" in inst;
}

/**
 * `interact talk` (6.1): the first talk of a day gives friendship. A heart
 * scene that is offered and not yet seen plays. `interact gift` is a talk
 * that hands over what is in hand (D-104): an open request of theirs that it
 * fills, and otherwise one of it as a gift, two a week. A plain talk never
 * gives anything away. The answer carries their line, trades and story.
 */
export function talk(
  draft: Draft,
  player: Player,
  zone: ZoneDraft,
  cell: Cell,
  give: boolean,
): Outcome {
  const found = villagerAt(draft, cell);
  if (!found) return "wrong_target";
  const [def, villager] = found;
  const rules = draft.balance.villagers;
  const day = draft.clock.day;
  const week = weekOf(day);
  const first = !player.friendship[def.id];
  const was = friendshipOf(player, def.id);
  const held = player.inventory[player.selected] ?? null;
  const birthday = isBirthday(draft, def);

  let gave: Like | "request" | null = null;
  let paid = 0;
  let line: string | null = null;
  let gift = was;

  if (give && !held) return "missing_items";
  if (give && !givable(held)) return "not_allowed";
  if (give && held) {
    const request = draft.requests.list.findIndex(
      (one) =>
        one.villager === def.id &&
        one.doneBy === null &&
        held.count >= one.count &&
        itemMatcher(draft, one.ref)(held.item),
    );
    const open = draft.requests.list[request];
    if (open) {
      // A request filled (5.4): Pels for what it is worth, and friendship.
      const unit = unitPrice(draft, held) ?? 0;
      paid = Math.round(unit * open.count * draft.balance.requests.priceMul);
      setInventory(draft, player, takeHeld(player, open.count));
      draft.requests = {
        ...draft.requests,
        list: draft.requests.list.map((one, at) =>
          at === request ? { ...one, doneBy: player.profileId } : one,
        ),
      };
      draft.out.push({ type: "requests" });
      draft.tally("requests");
      addMerit(draft, player.profileId, draft.balance.requests.merit);
      gave = "request";
      line = pick(draft, def.talk.gift.loved);
    } else {
      if (was.giftWeek === week && was.gifts >= rules.giftsPerWeek) return "gift_week";
      const like = likeOf(draft, def, held.item);
      setInventory(draft, player, takeHeld(player, 1));
      gift = {
        ...was,
        giftWeek: week,
        gifts: was.giftWeek === week ? was.gifts + 1 : 1,
      };
      const fed = def.favoriteDishes.includes(held.item);
      draft.villagers = {
        ...draft.villagers,
        [def.id]: { ...villager, giftedWeek: week, fedDay: fed ? day : villager.fedDay },
      };
      if (like === "loved") draft.tally("loved_gift");
      // A three star dish given as a favorite (5.13).
      const stars = held.inst && "dish" in held.inst ? held.inst.dish.stars : 0;
      if (fed && stars === 3) draft.tally("favorite_dish");
      gave = like;
      line = pick(draft, def.talk.gift[like]);
    }
  }

  // The bag may have changed above: build on the player as they are now.
  const now = draft.player(player.profileId) ?? player;
  setFriendship(draft, player.profileId, def.id, {
    ...gift,
    talkedDay: day,
  });
  if (first && !(draft.seen["met"] ?? []).includes(def.id)) {
    draft.see("met", def.id);
    draft.count("met", def.id);
  }
  let points = 0;
  if (was.talkedDay !== day) {
    points += rules.talk;
    // What Merit's milestones count (5.5): a first talk of the day, and a gift.
    draft.count("talked", def.id);
  }
  if (gave !== null && gave !== "request") draft.count("gifted", def.id);
  if (gave === "request") points += rules.request;
  else if (gave) {
    // The Heartwright's kind gifts (v0.7, 5.1).
    const kind = factorOf(draft, now, "giftFriendship");
    points += Math.floor(rules.gift[gave] * (birthday ? rules.birthdayMul : 1) * kind);
  }
  if (points > 0 || first) befriend(draft, player.profileId, def.id, points);

  // A heart scene that is offered and not yet seen plays now (6.3).
  const talker = draft.player(player.profileId) ?? now;
  let scene: string | null = null;
  if (gave === null && !villager.asleep && !villager.scene) {
    const offered = offeredScene(draft, talker, def);
    if (offered) {
      startScene(draft, talker, def, offered);
      scene = offered.id;
    }
  }

  const room = villager.home ? findRoom(draft, zone, villager.home) : null;
  const hearts = heartsOf(draft, talker, def.id);
  if (line === null) {
    if (birthday && was.talkedDay !== day) line = pick(draft, def.talk.birthday);
    else if (room && !room.valid) line = pick(draft, def.lines.home_broken);
    else line = pick(draft, [...def.lines[moodOf(draft)], ...def.talk.hearts[bandOf(hearts)]]);
  }

  const step = draft.lookups.chainStep(def.id, (talker.chains[def.id] ?? 0) + 1);
  const chain =
    step && hearts >= step.hearts ? { step: step.id, ...chainProgress(draft, talker, step) } : null;
  draft.out.push({
    type: "talk",
    profileId: player.profileId,
    villager: def.id,
    line,
    trades: tradeOffers(draft, talker, def),
    missing: room && !room.valid ? room.missing : [],
    buysLeft: buysLeft(draft, def.id),
    points: friendshipOf(talker, def.id).points,
    gave,
    paid,
    chain,
    scene,
  });
  if (paid > 0) payTo(draft, player.profileId, paid);
  return undefined;
}

/** The time of day a villager's lines are for. */
function moodOf(draft: Draft): "morning" | "day" | "evening" | "rain" {
  if (draft.raining) return "rain";
  const hour = hourOf(draft);
  if (hour < 12) return "morning";
  return hour < draft.balance.villagers.homeHour ? "day" : "evening";
}

function setInventory(draft: Draft, player: Player, inventory: Player["inventory"]): void {
  draft.setPlayer({ ...player, inventory });
  draft.out.push({ type: "inventory", profileId: player.profileId });
}

/** The bag with some of the held stack taken. */
function takeHeld(player: Player, count: number): Player["inventory"] {
  const held = player.inventory[player.selected];
  if (!held) return player.inventory;
  const left = held.count - count;
  return player.inventory.map((stack, slot) =>
    slot === player.selected ? (left > 0 ? { ...held, count: left } : null) : stack,
  );
}

function payTo(draft: Draft, profileId: string, pels: number): void {
  const player = draft.player(profileId);
  if (!player || pels <= 0) return;
  const total = player.pels + pels;
  draft.setPlayer({ ...player, pels: total });
  draft.out.push({ type: "wallet", profileId, pels: total, gained: pels, reason: "trade" });
}

// The day's requests (5.4, 6.4)

/**
 * At 6:00: one request for every `perVillagers` villagers on the island,
 * rounded up, at most `max`, each from a different villager. Yesterday's go,
 * done or not, and nothing is lost for one left undone.
 */
export function drawRequests(draft: Draft): void {
  const rules = draft.balance.requests;
  const here = draft.lookups.villagers.filter((def) => draft.villagers[def.id]);
  const wanted = Math.min(rules.max, Math.ceil(here.length / rules.perVillagers));
  const pool = [...here];
  const list: (typeof draft.requests.list)[number][] = [];
  while (list.length < wanted && pool.length > 0) {
    const [def] = pool.splice(draft.rng.int(0, pool.length - 1), 1);
    const kind = def?.requests[draft.rng.int(0, def.requests.length - 1)];
    const ref = kind?.refs[draft.rng.int(0, kind.refs.length - 1)];
    if (!def || !kind || !ref) continue;
    const count = draft.rng.int(kind.count[0], kind.count[1]);
    list.push({ villager: def.id, kind: kind.kind, ref, count, doneBy: null });
  }
  draft.requests = { day: draft.clock.day, list };
  draft.out.push({ type: "requests" });
}

// A villager's story (5.3, 6.4)

/**
 * Claims the open step of a villager's story: its hearts reached, its
 * objectives holding for this character. It gives its items and a full heart.
 */
export function claimChain(draft: Draft, player: Player, villager: string): Outcome {
  const def = draft.lookups.villager(villager);
  if (!def || !draft.villagers[def.id]) return "wrong_target";
  const done = player.chains[def.id] ?? 0;
  const step = draft.lookups.chainStep(def.id, done + 1);
  if (!step) return "already_claimed";
  if (heartsOf(draft, player, def.id) < step.hearts) return "few_hearts";
  if (!chainProgress(draft, player, step).ready) return "not_done";
  draft.setPlayer({ ...player, chains: { ...player.chains, [def.id]: done + 1 } });
  for (const reward of step.rewards.items ?? []) {
    draft.give(player.profileId, draft.stacksOf(reward.item, reward.count));
  }
  draft.out.push({ type: "chain", profileId: player.profileId, villager: def.id, step: done + 1 });
  draft.tally("chain_steps");
  befriend(draft, player.profileId, def.id, draft.balance.villagers.chainStep);
  return undefined;
}

// Heart scenes (6.3)

/** The first heart scene this character has the hearts for and has not seen. */
export function offeredScene(draft: Draft, player: Player, def: VillagerDef): SceneDef | undefined {
  const hearts = heartsOf(draft, player, def.id);
  const seen = friendshipOf(player, def.id).scenes;
  return def.scenes.find((scene) => hearts >= scene.hearts && !seen.includes(scene.id));
}

function stepEnds(draft: Draft, scene: SceneDef, step: number): number {
  const rules = draft.balance.scenes;
  const at = scene.steps[step];
  if (!at) return draft.tick;
  if ("say" in at) return draft.tick + ticks(rules.saySec);
  if ("wait" in at) return draft.tick + ticks(at.wait);
  return draft.tick + ticks(rules.walkMaxSec);
}

function startScene(draft: Draft, player: Player, def: VillagerDef, scene: SceneDef): void {
  const villager = draft.villagers[def.id];
  if (!villager) return;
  draft.villagers = {
    ...draft.villagers,
    [def.id]: {
      ...villager,
      path: [],
      scene: {
        profileId: player.profileId,
        scene: scene.id,
        step: 0,
        untilTick: stepEnds(draft, scene, 0),
        from: { x: player.body.x, y: player.body.y },
      },
    },
  };
  draft.out.push(sceneNews(player.profileId, def.id, scene.id, "play"));
}

function sceneNews(
  profileId: string,
  villager: string,
  scene: string,
  state: "play" | "done" | "left",
): GameEvent {
  return { type: "scene", profileId, villager, scene, state };
}

/** Plays a heart scene again from its start, or for the first time (6.3). */
export function playScene(draft: Draft, player: Player, villager: string, scene: string): Outcome {
  const def = draft.lookups.villager(villager);
  const here = def ? draft.villagers[def.id] : undefined;
  const found = def?.scenes.find((one) => one.id === scene);
  if (!def || !here || !found) return "wrong_target";
  if (heartsOf(draft, player, def.id) < found.hearts) return "few_hearts";
  if (player.zoneId !== HOME_ZONE || !reaches(draft, player, villagerCell(here))) return "too_far";
  if (here.scene || here.asleep) return "busy";
  startScene(draft, player, def, found);
  return undefined;
}

/** The scene step a villager is on, if they are in a scene. */
export function sceneStepOf(draft: Draft, def: VillagerDef, villager: Villager) {
  const play = villager.scene;
  if (!play) return undefined;
  return def.scenes.find((scene) => scene.id === play.scene)?.steps[play.step];
}

/**
 * One villager step of a scene: it ends when its player leaves or walks
 * away, and moves on when its step is over (a walk is over on arrival).
 * Returns the villager as they are after.
 */
export function advanceScene(
  draft: Draft,
  def: VillagerDef,
  villager: Villager,
  arrived: boolean,
): Villager {
  const play = villager.scene;
  if (!play) return villager;
  const scene = def.scenes.find((one) => one.id === play.scene);
  const player = draft.player(play.profileId);
  // Walking away is going far from both where it began and the villager, who may walk too.
  const leave = draft.balance.scenes.leaveTiles;
  const far =
    !player ||
    player.zoneId !== HOME_ZONE ||
    (Math.hypot(player.body.x - villager.pos.x, player.body.y - villager.pos.y) > leave &&
      Math.hypot(player.body.x - play.from.x, player.body.y - play.from.y) > leave);
  if (!scene || far) {
    draft.out.push(sceneNews(play.profileId, def.id, play.scene, "left"));
    return { ...villager, scene: null, path: null };
  }
  const at = scene.steps[play.step];
  const over = draft.tick >= play.untilTick || (at !== undefined && "walk" in at && arrived);
  if (!over) return villager;
  const next = play.step + 1;
  if (next < scene.steps.length) {
    const nextStep = scene.steps[next];
    return {
      ...villager,
      path: nextStep && "walk" in nextStep ? null : [],
      scene: { ...play, step: next, untilTick: stepEnds(draft, scene, next) },
    };
  }
  // Seen to the end: kept on the character, and counted the first time.
  const was = friendshipOf(player, def.id);
  if (!was.scenes.includes(scene.id)) {
    setFriendship(draft, player.profileId, def.id, { ...was, scenes: [...was.scenes, scene.id] });
    draft.tally("scenes");
  }
  draft.out.push(sceneNews(play.profileId, def.id, play.scene, "done"));
  return { ...villager, scene: null, path: null };
}

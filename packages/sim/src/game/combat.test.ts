import { balance, content, type CreatureDef, type ItemDef, type WeaponDef } from "@azalea/content";
import { describe, expect, test } from "vitest";
import { stepMovement, type Body, type MoveInput } from "../movement";
import type { Rng } from "../rng";
import { config, makeView, type Box } from "../testing/zones";
import { HOME, World, stacks, type WorldOptions } from "../testing/game";
import { ticks } from "./draft";
import type { GameContent } from "./lookups";
import { skillOf } from "./skills";
import { pelsFor } from "./combat";
import type { AttackDef } from "@azalea/content";
import type { Creature, GameEvent } from "./state";
import type { ItemStack } from "../world/tileEntities";

/** Combat (docs/25-milestone-v0.4-spec.md, 5.11 and 6.8, tests 153 to 158 and 202). */

const FIELD: Box = { block: "block.grass", from: [-10, -10, 8], to: [10, 10, 8] };
const DUMMY = "creature.t_dummy";
const CHARM = "item.t_sword_charm";

/** Luck that never crits, so a hit is exactly the formula. */
const steady: Rng = {
  next: () => 0.5,
  int: (min) => min,
  chance: () => false,
  pick: (items) => {
    const [first] = items;
    if (first === undefined) throw new Error("empty pick");
    return first;
  },
  state: 1,
};

const twig = content.items.find((item) => item.id === "item.twig_blade");
if (!twig) throw new Error("no twig blade");
const TWIG: ItemDef = twig;

/** A weapon of the test's own with one attack, and the item that is it. */
function testWeapon(name: string, cls: WeaponDef["class"], attacks: AttackDef[]) {
  const weapon: WeaponDef = {
    id: `weapon.t_${name}`,
    name: TWIG.name,
    description: TWIG.description,
    class: cls,
    attacks,
  };
  const item: ItemDef = { ...TWIG, id: `item.t_${name}`, weapon: weapon.id };
  return { weapon, item };
}

const PATTERNS = {
  slash: testWeapon("slash", "sword", [{ pattern: "slash", power: 1, range: 2 }]),
  thrust: testWeapon("thrust", "dagger", [{ pattern: "thrust", power: 1, range: 3 }]),
  pierce: testWeapon("pierce", "dagger", [{ pattern: "thrust", power: 1, range: 3, pierce: true }]),
  shot: testWeapon("shot", "bow", [{ pattern: "shot", power: 1, count: 2, target: "nearest" }]),
  strike: testWeapon("strike", "bow", [{ pattern: "strike", power: 1, target: "farthest" }]),
  volley: testWeapon("volley", "bow", [{ pattern: "volley", power: 1, count: 3 }]),
  line: testWeapon("line", "bow", [{ pattern: "line", power: 1, pierce: true }]),
  boomerang: testWeapon("boomerang", "dagger", [{ pattern: "boomerang", power: 1, range: 4 }]),
  aura: testWeapon("aura", "staff", [{ pattern: "aura", power: 1, radius: 1.5 }]),
  lob: testWeapon("lob", "staff", [{ pattern: "lob", power: 1, radius: 1 }]),
  bounce: testWeapon("bounce", "bow", [{ pattern: "bounce", power: 1, count: 3, range: 3 }]),
  heal: testWeapon("heal", "staff", [{ pattern: "heal", power: 1, radius: 3 }]),
  zone: testWeapon("zone", "staff", [
    { pattern: "zone", power: 1, radius: 1, sec: 3, cooldownSec: 10 },
  ]),
  orbit: testWeapon("orbit", "sword", [
    { pattern: "orbit", power: 1, radius: 1.5, sec: 3, cooldownSec: 10 },
  ]),
  summon: testWeapon("summon", "staff", [
    { pattern: "summon", power: 1, sec: 3, cooldownSec: 10, count: 1 },
  ]),
  shield: testWeapon("shield", "sword", [{ pattern: "shield", power: 1, sec: 5, cooldownSec: 10 }]),
  bow: testWeapon("bow", "bow", [{ pattern: "shot", power: 1 }]),
  chain: testWeapon("chain", "staff", [{ pattern: "chain", power: 1, count: 3, radius: 3 }]),
  chain1: testWeapon("chain1", "staff", [{ pattern: "chain", power: 1, count: 2, radius: 3 }]),
  trail: testWeapon("trail", "dagger", [
    { pattern: "trail", power: 1, range: 5, sec: 2, radius: 0.75, count: 3, cooldownSec: 0.5 },
  ]),
  gust: testWeapon("gust", "staff", [{ pattern: "gust", power: 1, range: 3.5 }]),
} as const;

const dummy: CreatureDef = {
  id: DUMMY,
  name: "creature.puffbun.name",
  health: 1000,
  defense: 0,
  speed: 0,
  size: [1, 1],
  behavior: "rooted",
  attacks: [],
  drops: { rolls: [] },
  xp: { skill: "skill.combat", amount: 1 },
  sprite: "creature.puffbun",
  tags: [],
};

const charm: ItemDef = {
  ...TWIG,
  id: CHARM,
  weapon: undefined,
  instanceSchema: undefined,
  accessory: { effects: [{ stat: "attackPower.sword", op: "add", value: 1 }] },
};

const TEST_CONTENT: GameContent = {
  ...content,
  items: [...content.items, charm, ...Object.values(PATTERNS).map((one) => one.item)],
  weapons: [...content.weapons, ...Object.values(PATTERNS).map((one) => one.weapon)],
  creatures: [...content.creatures, dummy],
};

/** A grass field in a zone that fights (its template is a dungeon's). */
function arena(options: WorldOptions = {}): World {
  const world = World.of([FIELD], [], { content: TEST_CONTENT, rng: steady, ...options });
  const home = world.state.zones[HOME];
  if (!home) throw new Error("no home");
  world.state = {
    ...world.state,
    zones: { ...world.state.zones, [HOME]: { ...home, template: "zone.meadow_shelf" } },
  };
  return world;
}

/** One of an item, which may be one of the test's own. */
const own = (item: string): ItemStack => ({ item, count: 1 });

function armed(world: World, profileId: string, item: string, x = 0.5, y = 0.5): World {
  world.join(profileId, x, y);
  return world.patch(profileId, { weapons: [own(item), null, null] });
}

function spawn(world: World, creature: string, x: number, y: number): number {
  const before = creaturesOf(world).length;
  const reject = world.step({ type: "spawnCreature", zoneId: HOME, creature, x, y, h: 18 });
  if (reject) throw new Error(`spawn refused: ${reject}`);
  const made = creaturesOf(world)[before];
  if (!made) throw new Error("no creature");
  return made.id;
}

function creaturesOf(world: World): readonly Creature[] {
  return world.state.zones[HOME]?.combat?.creatures ?? [];
}

function healthOf(world: World, id: number): number {
  return creaturesOf(world).find((one) => one.id === id)?.health ?? 0;
}

const hitsOn = (events: readonly GameEvent[], id: number) =>
  events.filter(
    (event) => event.type === "hit" && event.target.kind === "creature" && event.target.id === id,
  );

/** Spawns dummies, fires one weapon for a number of ticks, and returns how often each was hit. */
function firing(item: string, spots: readonly [number, number][], count = 1): number[] {
  const world = armed(arena(), "a", item);
  const ids = spots.map(([x, y]) => spawn(world, DUMMY, x, y));
  world.events = [];
  world.tick(count);
  return ids.map((id) => hitsOn(world.events, id).length);
}

describe("where combat happens (153)", () => {
  test("weapons never fire and nothing loses health in the home zone", () => {
    const world = World.of([FIELD], [], { content: TEST_CONTENT, rng: steady });
    armed(world, "a", "item.twig_blade");
    const puffbun = spawn(world, "creature.puffbun", 0.5, 1.5);
    world.events = [];
    world.tick(200);
    expect(world.events.some((event) => ["fired", "hit", "telegraph"].includes(event.type))).toBe(
      false,
    );
    expect(healthOf(world, puffbun)).toBe(20);
    expect(world.player("a").health).toBe(100);
  });
});

describe("weapons (154)", () => {
  test("a weapon fires when its cooldown is ready and a target is in its pattern", () => {
    const world = armed(arena(), "a", "item.twig_blade");
    const id = spawn(world, DUMMY, 0.5, 1.5);
    world.events = [];
    world.tick(1);
    // Twig blade: 1 x the sword's 12, no defense, no crit.
    expect(hitsOn(world.events, id)).toEqual([
      expect.objectContaining({
        amount: 12,
        crit: false,
        heal: false,
        // The weapon and attack that landed it, for its look (D-337).
        weapon: "weapon.twig_blade",
        attack: 0,
      }),
    ]);
    expect(world.events).toContainEqual(
      expect.objectContaining({ type: "fired", profileId: "a", weapon: "weapon.twig_blade" }),
    );
    // A sword waits 0.9 s between swings.
    const wait = ticks(balance.weaponClass.sword.cooldownSec);
    world.tick(wait - 1);
    expect(hitsOn(world.events, id)).toHaveLength(1);
    world.tick(1);
    expect(hitsOn(world.events, id)).toHaveLength(2);
    expect(healthOf(world, id)).toBe(1000 - 24);
  });

  test("with nothing in reach it does not fire, and fires at once when something comes", () => {
    const world = armed(arena(), "a", "item.twig_blade");
    world.tick(50);
    expect(world.events.some((event) => event.type === "fired")).toBe(false);
    const id = spawn(world, DUMMY, 0.5, 1.5);
    world.tick(1);
    expect(hitsOn(world.events, id)).toHaveLength(1);
  });

  test("defense softens a hit by half its value, never below 1", () => {
    const tough: CreatureDef = { ...dummy, id: "creature.t_tough", defense: 30 };
    const world = arena({
      content: { ...TEST_CONTENT, creatures: [...(TEST_CONTENT.creatures ?? []), tough] },
    });
    armed(world, "a", "item.twig_blade");
    const id = spawn(world, tough.id, 0.5, 1.5);
    world.tick(1);
    expect(hitsOn(world.events, id)).toEqual([expect.objectContaining({ amount: 1 })]);
  });

  test("a creature at 0 health is soothed: it goes, and everyone near gets the XP", () => {
    const world = armed(arena(), "a", "item.twig_blade").join("b", 3.5, 0.5);
    const id = spawn(world, "creature.puffbun_kit", 0.5, 1.5);
    world.tick(1);
    expect(creaturesOf(world).some((one) => one.id === id)).toBe(false);
    expect(world.events).toContainEqual(
      expect.objectContaining({ type: "soothed", creature: id, def: "creature.puffbun_kit" }),
    );
    expect(skillOf(world.player("a"), "skill.combat").xp).toBeGreaterThan(0);
    expect(skillOf(world.player("b"), "skill.combat").xp).toBeGreaterThan(0);
  });
});

describe("equipping", () => {
  test("a weapon goes from the bag into an open weapon slot, and nothing else does", () => {
    const world = arena();
    world.join("a", 0.5, 0.5, [...stacks("item.twig_blade"), ...stacks("item.dirt")]);
    expect(
      world.act("a", { type: "equip", from: { c: "inv", slot: 1 }, to: { c: "weapon", slot: 0 } }),
    ).toBe("wrong_slot");
    // One slot is open before the second Blooming.
    expect(
      world.act("a", { type: "equip", from: { c: "inv", slot: 0 }, to: { c: "weapon", slot: 1 } }),
    ).toBe("wrong_slot");
    expect(
      world.act("a", { type: "equip", from: { c: "inv", slot: 0 }, to: { c: "weapon", slot: 0 } }),
    ).toBeUndefined();
    expect(world.player("a").weapons[0]?.item).toBe("item.twig_blade");
    expect(world.player("a").inventory[0]).toBeNull();
    // And back.
    expect(
      world.act("a", { type: "equip", from: { c: "weapon", slot: 0 }, to: { c: "inv", slot: 5 } }),
    ).toBeUndefined();
    expect(world.player("a").inventory[5]?.item).toBe("item.twig_blade");
  });
});

describe("the dodge (155)", () => {
  const dodge = { dx: 1, dy: 0, leap: false, dodge: true, dtMs: 50 } as const;

  test("moves the player, lasts its window, then waits for its cooldown; prediction and the host agree", () => {
    const world = arena().join("a", 0.5, 0.5);
    const start = world.player("a").body;
    const inputs: MoveInput[] = [
      dodge,
      ...Array.from({ length: 5 }, () => ({ ...dodge, dodge: false })),
    ];
    for (const input of inputs) world.act("a", { type: "move", input });
    const host = world.player("a").body;
    expect(host.x - start.x).toBeCloseTo(balance.combat.dodge.distance, 1);
    expect(host.dodge).toBeUndefined();
    // The cooldown starts with the roll and counts down from the next input.
    expect(host.dodgeCooldownMs).toBe(balance.combat.dodge.cooldownSec * 1000 - 250);
    // Pressed again while it cools, it is a plain step.
    world.act("a", { type: "move", input: dodge });
    expect(world.player("a").body.dodge).toBeUndefined();
    expect(predicted(start, inputs)).toEqual(host);
  });

  test("nothing lands on a player mid-roll", () => {
    const world = arena().join("a", 0.5, 0.5);
    const snap = spawn(world, "creature.snapdragon", 0.5, 1.5);
    world.ticksUntil(() => world.events.some((event) => event.type === "telegraph"));
    // A short start of a roll: still beside it, but rolling.
    world.act("a", { type: "move", input: { ...dodge, dtMs: 20 } });
    const windup = creaturesOf(world).find((one) => one.id === snap)?.windup;
    if (!windup) throw new Error("no windup");
    world.tick(windup.landsAtTick - world.state.tick + 1);
    expect(world.player("a").health).toBe(100);
  });

  /** What the client predicts: the same function, over the same ground. */
  function predicted(start: Body, inputs: readonly MoveInput[]): Body {
    const view = makeView([FIELD]);
    return inputs.reduce((body, input) => stepMovement(body, input, view, config), start);
  }
});

describe("creature attacks (156)", () => {
  test("every creature attack winds up for at least 0.5 s", () => {
    for (const creature of content.creatures as readonly CreatureDef[]) {
      const phases = [creature.attacks, ...(creature.phases ?? []).map((phase) => phase.attacks)];
      for (const attack of phases.flat()) {
        expect(attack.windupSec, `${creature.id} ${attack.kind}`).toBeGreaterThanOrEqual(
          balance.combat.telegraphMinSec,
        );
      }
    }
  });

  test("the telegraph is sent before the attack lands, and the hit waits for it", () => {
    const quick: CreatureDef = {
      ...dummy,
      id: "creature.t_quick",
      attacks: [{ kind: "bump", windupSec: 0.1, cooldownSec: 2, range: 1, damage: 10 }],
    };
    const world = arena({
      content: { ...TEST_CONTENT, creatures: [...(TEST_CONTENT.creatures ?? []), quick] },
    });
    world.join("a", 0.5, 0.5);
    spawn(world, quick.id, 0.5, 1.5);
    world.ticksUntil(() => world.events.some((event) => event.type === "telegraph"));
    const telegraph = world.events.find((event) => event.type === "telegraph");
    if (telegraph?.type !== "telegraph") throw new Error("no telegraph");
    expect(telegraph.landsAtTick - world.state.tick).toBeGreaterThanOrEqual(ticks(0.5) - 1);
    world.tick(telegraph.landsAtTick - world.state.tick - 1);
    expect(world.player("a").health).toBe(100);
    world.tick(2);
    expect(world.player("a").health).toBe(90);
  });
});

/** One snapdragon bite away from down: rooted, so it never follows. */
function nearlyDown(world: World, profileId: string, pels = 1000): number {
  world.patch(profileId, { health: 1, pels });
  const { x, y } = world.player(profileId).body;
  return spawn(world, "creature.snapdragon", x, y + 1);
}

const downs = (world: World) => world.events.filter((event) => event.type === "down");

describe("down and revive (157)", () => {
  test("alone, a downed player wakes after a breath with every item, a few Pels less and woozy", () => {
    const world = arena();
    world.join("a", 0.5, 0.5, stacks("item.dirt", 7));
    nearlyDown(world, "a", 1000);
    world.ticksUntil(() => downs(world).length > 0);
    expect(downs(world)).toContainEqual(
      expect.objectContaining({ seconds: balance.combat.downSecAlone }),
    );
    const waited = world.ticksUntil(() => world.events.some((event) => event.type === "revived"));
    expect(waited).toBe(ticks(balance.combat.downSecAlone));
    const woke = world.player("a");
    expect(woke.combat.down).toBeNull();
    expect(woke.health).toBe(100);
    expect(woke.pels).toBe(950);
    expect(world.has("a", "item.dirt")).toBe(7);
    expect(woke.modifiers.map((one) => one.id)).toContain(balance.time.woozy);
    expect(world.events).toContainEqual({
      type: "revived",
      zoneId: HOME,
      profileId: "a",
      by: null,
    });
    expect(world.events).toContainEqual(
      expect.objectContaining({ type: "wallet", profileId: "a", gained: -50, reason: "down" }),
    );
  });

  test("no more than 500 Pels are ever lost", () => {
    const world = arena().join("a", 0.5, 0.5);
    nearlyDown(world, "a", 20_000);
    world.ticksUntil(() => world.events.some((event) => event.type === "revived"));
    expect(world.player("a").pels).toBe(19_500);
  });

  test("a friend standing by brings a downed player back at 1 heart", () => {
    const world = arena().join("a", 0.5, 0.5).join("b", 0.5, -0.5);
    nearlyDown(world, "a");
    world.ticksUntil(() => downs(world).length > 0);
    expect(world.player("a").combat.down).not.toBeNull();
    // While down, nothing but waiting.
    expect(world.act("a", { type: "selectSlot", slot: 2 })).toBe("downed");
    world.ticksUntil(() => world.events.some((event) => event.type === "revived"));
    expect(world.events).toContainEqual({ type: "revived", zoneId: HOME, profileId: "a", by: "b" });
    expect(world.player("a")).toMatchObject({ health: balance.character.hpPerHeart, pels: 1000 });
  });

  test("with nobody close enough, the player wakes when the time is up", () => {
    const world = arena().join("a", 0.5, 0.5).join("b", 4.5, -3.5);
    nearlyDown(world, "a");
    world.ticksUntil(() => downs(world).length > 0);
    const waited = world.ticksUntil(() => world.events.some((event) => event.type === "revived"));
    expect(waited).toBe(ticks(balance.combat.downSec));
    expect(world.player("a").pels).toBe(950);
  });
});

describe("the wait while down (#184)", () => {
  /** Seconds told for a's down, with a friend far off and maybe a boss standing 11 tiles away. */
  const waitNear = (boss: string | null, assist = false): number => {
    const world = arena().join("a", 0.5, 0.5).join("b", 4.5, -3.5);
    if (assist) expect(world.act("a", { type: "setAssist", on: true })).toBeUndefined();
    if (boss) spawn(world, boss, 8.5, 8.5);
    nearlyDown(world, "a");
    world.ticksUntil(() => downs(world).length > 0);
    const event = downs(world)[0];
    return event?.type === "down" ? event.seconds : 0;
  };

  test("ordinary creatures, a mini-boss and a boss nearby wait longer each", () => {
    expect(waitNear(null)).toBe(balance.combat.downSec);
    expect(waitNear("creature.old_prickle")).toBe(balance.combat.downSecMiniBoss);
    expect(waitNear("creature.great_puffbun")).toBe(balance.combat.downSecBoss);
    expect(balance.combat.downSecMiniBoss).toBeGreaterThan(balance.combat.downSec);
    expect(balance.combat.downSecBoss).toBeGreaterThan(balance.combat.downSecMiniBoss);
  });

  test("Assist keeps the plain wait even beside a boss", () => {
    expect(waitNear("creature.great_puffbun", true)).toBe(balance.combat.downSec);
  });

  test("when the last friend standing goes down too, the long wait shrinks to a breath", () => {
    const world = arena().join("a", 0.5, 0.5).join("b", 4.5, -3.5);
    nearlyDown(world, "a");
    world.ticksUntil(() => downs(world).length > 0);
    expect(world.player("a").combat.down).not.toBeNull();
    world.events = [];
    world.patch("b", { health: 1 });
    spawn(world, "creature.snapdragon", 4.5, -2.5);
    world.ticksUntil(() =>
      downs(world).some((one) => one.type === "down" && one.profileId === "b"),
    );
    world.tick(1);
    expect(downs(world)).toContainEqual(
      expect.objectContaining({ profileId: "a", seconds: balance.combat.downSecAlone }),
    );
    const left = (world.player("a").combat.down?.untilTick ?? 0) - world.state.tick;
    expect(left).toBeLessThanOrEqual(ticks(balance.combat.downSecAlone));
  });
});

describe("Pels from soothed creatures (#169)", () => {
  const pelsOf = (world: World, id: string) => world.player(id).pels;

  test("solo and co-op: the hitter and everyone near each get the creature's Pels", () => {
    const world = armed(arena(), "a", "item.twig_blade").join("b", 3.5, 0.5);
    world.patch("a", { pels: 0 }).patch("b", { pels: 0 });
    spawn(world, "creature.puffbun_kit", 0.5, 1.5);
    world.tick(1);
    const kit = content.creatures.find((one) => one.id === "creature.puffbun_kit");
    if (!kit) throw new Error("no kit");
    const each = pelsFor(kit, balance.combat.pels);
    expect(each).toBeGreaterThanOrEqual(balance.combat.pels.min);
    expect(pelsOf(world, "a")).toBe(each);
    expect(pelsOf(world, "b")).toBe(each);
    expect(world.events).toContainEqual(
      expect.objectContaining({ type: "wallet", profileId: "a", gained: each, reason: "creature" }),
    );
  });

  test("a player far off gets nothing", () => {
    const world = armed(arena(), "a", "item.twig_blade").join("b", 0.5, -9.5);
    world.patch("b", { pels: 0 });
    spawn(world, "creature.puffbun_kit", 0.5, 1.5);
    world.tick(1);
    expect(pelsOf(world, "b")).toBe(0);
  });

  test("ordinary creatures stop paying at the day's cap", () => {
    const world = armed(arena(), "a", "item.twig_blade");
    const cap = balance.combat.pels.dailyCap;
    world.patch("a", { pels: 0 });
    world.state = { ...world.state, daily: { ...world.state.daily, "pels:a": cap } };
    spawn(world, "creature.puffbun_kit", 0.5, 1.5);
    world.tick(1);
    expect(pelsOf(world, "a")).toBe(0);
  });

  test("by health, at least the minimum; a mini-boss and a boss a set sum", () => {
    const rules = balance.combat.pels;
    const of = (id: string) => {
      const def = content.creatures.find((one) => one.id === id);
      if (!def) throw new Error(id);
      return pelsFor(def, rules);
    };
    expect(of("creature.puffbun")).toBe(Math.round(20 * rules.perHealth));
    expect(of("creature.bramble")).toBe(0);
    expect(of("creature.old_prickle")).toBe(rules.miniBoss);
    expect(of("creature.great_puffbun")).toBe(rules.boss);
  });
});

describe("drops (158)", () => {
  const lucky: Rng = { ...steady, chance: () => true };

  test("drops are rolled for each player, and only that player can pick theirs up", () => {
    const world = armed(arena({ rng: lucky }), "a", "item.reed_bow", 0.5, -4.5).join("b", 0.5, 0.5);
    world.patch("b", { health: 1000 });
    spawn(world, "creature.puffbun", 0.5, 1.5);
    world.ticksUntil(() => world.events.some((event) => event.type === "soothed"));
    // b stood by and took theirs at once; a's waits for a alone.
    expect(world.state.zones[HOME]?.drops.map((drop) => drop.for)).toEqual(["a"]);
    world.tick(40);
    // b took theirs; a's waits for a, though b stands closer.
    expect(world.has("b", "item.puff_fluff")).toBe(1);
    expect(world.has("a", "item.puff_fluff")).toBe(0);
    expect(world.state.zones[HOME]?.drops.map((drop) => drop.for)).toEqual(["a"]);
  });
});

describe("the fifteen patterns (202)", () => {
  test("slash: an arc in front", () => {
    expect(
      firing("item.t_slash", [
        [0.5, 1.5],
        [1.5, 1.5],
        [0.5, -0.5],
      ]),
    ).toEqual([1, 1, 0]);
  });

  test("thrust: the first in a line ahead, or all of them with pierce", () => {
    const spots: [number, number][] = [
      [0.5, 1.5],
      [0.5, 2.5],
      [1.5, 1.5],
    ];
    expect(firing("item.t_thrust", spots)).toEqual([1, 0, 0]);
    expect(firing("item.t_pierce", spots)).toEqual([1, 1, 0]);
  });

  test("shot: its count of shots at its target", () => {
    expect(
      firing("item.t_shot", [
        [0.5, 2.5],
        [0.5, 4.5],
      ]),
    ).toEqual([2, 0]);
  });

  test("strike: one target anywhere in reach, here the farthest", () => {
    expect(
      firing("item.t_strike", [
        [0.5, 2.5],
        [0.5, 4.5],
        [0.5, 9.5],
      ]),
    ).toEqual([0, 1, 0]);
  });

  test("volley: shots fanned out around the nearest", () => {
    const side = (degrees: number): [number, number] => {
      const r = (degrees * Math.PI) / 180;
      return [0.5 + 3 * Math.sin(r), 0.5 + 3 * Math.cos(r)];
    };
    expect(firing("item.t_volley", [[0.5, 3.5], side(20), side(-20), [0.5, -2.5]])).toEqual([
      1, 1, 1, 0,
    ]);
  });

  test("line: through everything toward the nearest", () => {
    expect(
      firing("item.t_line", [
        [0.5, 1.5],
        [0.5, 3.5],
        [3.5, 0.5],
      ]),
    ).toEqual([1, 1, 0]);
  });

  test("boomerang: everything on its way, out and back", () => {
    expect(
      firing("item.t_boomerang", [
        [0.5, 1.5],
        [0.5, 3.5],
        [3.5, 0.5],
      ]),
    ).toEqual([2, 2, 0]);
  });

  test("aura: everything around its holder", () => {
    expect(
      firing("item.t_aura", [
        [1.5, 0.5],
        [0.5, -0.5],
        [3.5, 0.5],
      ]),
    ).toEqual([1, 1, 0]);
  });

  test("lob: an area where the target stands", () => {
    expect(
      firing("item.t_lob", [
        [0.5, 1.5],
        [1.3, 1.5],
        [0.5, -2.5],
      ]),
    ).toEqual([1, 1, 0]);
  });

  test("bounce: hop to hop, its count of times", () => {
    expect(
      firing("item.t_bounce", [
        [0.5, 1.5],
        [0.5, 3.5],
        [0.5, 5.5],
        [0.5, 7.5],
      ]),
    ).toEqual([1, 1, 1, 0]);
  });

  test("zone: a patch that keeps hitting what is in it", () => {
    const every = ticks(balance.combat.lastingHitSec);
    const hits = firing(
      "item.t_zone",
      [
        [0.5, 2.5],
        [1.2, 2.5],
        [0.5, 5.5],
      ],
      every * 2 + 1,
    );
    expect(hits[0]).toBeGreaterThanOrEqual(3);
    expect(hits[1]).toBe(hits[0]);
    expect(hits[2]).toBe(0);
  });

  test("orbit: a ring around its holder", () => {
    const every = ticks(balance.combat.lastingHitSec);
    const hits = firing(
      "item.t_orbit",
      [
        [1.5, 0.5],
        [4.5, 0.5],
      ],
      every * 2 + 1,
    );
    expect(hits[0]).toBeGreaterThanOrEqual(3);
    expect(hits[1]).toBe(0);
  });

  test("summon: a helper that hits one creature at a time", () => {
    const every = ticks(balance.combat.lastingHitSec);
    const hits = firing(
      "item.t_summon",
      [
        [0.5, 1.5],
        [0.5, 2.5],
      ],
      every * 2 + 1,
    );
    expect(hits).toEqual([3, 0]);
  });

  test("a summon's hit says where the summon stands, and other hits do not (issue #242)", () => {
    const world = armed(arena(), "a", "item.t_summon");
    spawn(world, DUMMY, 0.5, 1.5);
    world.events = [];
    world.tick(ticks(balance.combat.lastingHitSec) * 2 + 1);
    const hits = world.events.filter((event) => event.type === "hit");
    expect(hits.length).toBeGreaterThan(0);
    for (const hit of hits) {
      expect(hit).toHaveProperty("from");
      if (hit.type === "hit" && hit.from) {
        expect(Number.isFinite(hit.from.x) && Number.isFinite(hit.from.y)).toBe(true);
      }
    }
    const blade = armed(arena(), "a", "item.twig_blade");
    spawn(blade, DUMMY, 0.5, 1.5);
    blade.events = [];
    blade.tick(1);
    const swing = blade.events.find((event) => event.type === "hit");
    expect(swing).toBeDefined();
    expect(swing).not.toHaveProperty("from");
  });

  test("heal: friends near who are hurt", () => {
    const world = armed(arena(), "a", "item.t_heal").join("b", 1.5, 0.5).join("c", 8.5, 0.5);
    world.patch("b", { health: 50 }).patch("c", { health: 50 });
    world.tick(1);
    // A staff's 6.
    expect(world.player("b").health).toBe(56);
    expect(world.player("c").health).toBe(50);
    expect(world.events).toContainEqual(
      expect.objectContaining({
        type: "hit",
        target: { kind: "player", profileId: "b" },
        heal: true,
      }),
    );
  });

  test("shield: a guard that takes a hit and pricks back", () => {
    const world = armed(arena(), "a", "item.t_shield");
    const snap = spawn(world, "creature.snapdragon", 0.5, 1.5);
    world.ticksUntil(() => world.events.some((event) => event.type === "telegraph"));
    world.tick(ticks(1));
    expect(world.player("a").health).toBe(100);
    expect(healthOf(world, snap)).toBeLessThan(30);
  });

  test("a class bonus from an accessory applies only to that class", () => {
    const hitWith = (item: string) => {
      const world = arena();
      world.join("a", 0.5, 0.5, [own(item), own(CHARM)]);
      world.act("a", { type: "equip", from: { c: "inv", slot: 0 }, to: { c: "weapon", slot: 0 } });
      world.act("a", {
        type: "equip",
        from: { c: "inv", slot: 1 },
        to: { c: "accessory", slot: 0 },
      });
      const id = spawn(world, DUMMY, 0.5, 1.5);
      world.tick(1);
      return hitsOn(world.events, id)[0];
    };
    // Twig blade, a sword: 12, doubled by the charm.
    expect(hitWith("item.twig_blade")).toMatchObject({ amount: 24 });
    // The bow is not a sword: its 8 stays.
    expect(hitWith("item.t_bow")).toMatchObject({ amount: 8 });
  });
});

describe("the three patterns of v0.5 (238)", () => {
  test("chain: from the nearest, jump by jump, each a little softer", () => {
    const world = armed(arena(), "a", "item.t_chain");
    const ids = (
      [
        [0.5, 2.5],
        [0.5, 4.5],
        [0.5, 6.5],
        [0.5, 12.5],
      ] as const
    ).map(([x, y]) => spawn(world, DUMMY, x, y));
    world.events = [];
    world.tick(1);
    const hits = ids.map((id) => hitsOn(world.events, id));
    expect(hits.map((one) => one.length)).toEqual([1, 1, 1, 0]);
    const amounts = hits.map((one) => (one[0]?.type === "hit" ? one[0].amount : 0));
    expect(amounts[1]).toBeLessThan(amounts[0] ?? 0);
    expect(amounts[2]).toBeLessThan(amounts[1] ?? 0);
  });

  test("chain: the storm feather jumps to one more", () => {
    const world = arena();
    world.join("a", 0.5, 0.5, [own("item.t_chain1"), own("item.storm_feather")]);
    world.act("a", { type: "equip", from: { c: "inv", slot: 0 }, to: { c: "weapon", slot: 0 } });
    world.act("a", { type: "equip", from: { c: "inv", slot: 1 }, to: { c: "accessory", slot: 0 } });
    const ids = (
      [
        [0.5, 2.5],
        [0.5, 4.5],
        [0.5, 6.5],
      ] as const
    ).map(([x, y]) => spawn(world, DUMMY, x, y));
    world.events = [];
    world.tick(1);
    expect(ids.map((id) => hitsOn(world.events, id).length)).toEqual([1, 1, 1]);
  });

  test("trail: patches where its holder stands hurt what is in them, and only that", () => {
    expect(
      firing(
        "item.t_trail",
        [
          [1, 0.5],
          [3.5, 0.5],
        ],
        ticks(1),
      ),
    ).toEqual([expect.any(Number), 0]);
    const near = firing("item.t_trail", [[1, 0.5]], ticks(1))[0] ?? 0;
    expect(near).toBeGreaterThan(1);
  });

  test("trail: a few patches at once, the oldest goes first", () => {
    const world = armed(arena(), "a", "item.t_trail");
    spawn(world, DUMMY, 3.5, 0.5);
    for (let step = 0; step < 6; step++) {
      world.patch("a", { body: { ...world.player("a").body, x: 0.5 + step * 0.1 } });
      world.tick(ticks(0.5));
    }
    const patches = (world.state.zones[HOME]?.combat?.lasting ?? []).filter(
      (one) => one.pattern === "trail",
    );
    expect(patches).toHaveLength(3);
  });

  test("gust: everything in the cone ahead is hit and pushed away", () => {
    const world = armed(arena(), "a", "item.t_gust");
    const ahead = spawn(world, DUMMY, 0.5, 2.5);
    const behind = spawn(world, DUMMY, 0.5, -2);
    world.events = [];
    world.tick(1);
    expect(hitsOn(world.events, ahead)).toHaveLength(1);
    expect(hitsOn(world.events, behind)).toHaveLength(0);
    const moved = creaturesOf(world).find((one) => one.id === ahead);
    expect(moved?.y ?? 0).toBeGreaterThan(2.5);
  });

  test("every Gale weapon and accessory is in content, with its art and a way to get it", () => {
    for (const name of [
      "gale_cutlass",
      "gale_longbow",
      "ivy_stiletto",
      "book_of_breezes",
      "healing_parasol",
      "wind_kunai",
      "stormcaller",
    ]) {
      const item: ItemDef | undefined = content.items.find((one) => one.id === `item.${name}`);
      expect(item?.weapon).toBe(`weapon.${name}`);
      expect(item?.tags).toContain("gale_weapon");
    }
    const patterns = new Set(content.weapons.flatMap((one) => one.attacks.map((a) => a.pattern)));
    for (const pattern of ["chain", "trail", "gust"])
      expect(patterns.has(pattern as never)).toBe(true);
  });
});

describe("the combat mode (D-151, 209 and 210)", () => {
  const still = (attack: boolean, aim?: { dx: number; dy: number }): MoveInput => ({
    dx: 0,
    dy: 0,
    leap: false,
    dtMs: 50,
    attack,
    ...(aim ? { aim } : {}),
  });
  const manual = (item: string) => {
    const world = armed(arena(), "a", item);
    expect(world.act("a", { type: "setCombatMode", mode: "manual" })).toBeUndefined();
    return world;
  };

  test("209: in manual an aimed weapon waits for a held attack with weapons drawn, then fires toward the aim", () => {
    const world = manual("item.twig_blade");
    const id = spawn(world, DUMMY, 0.5, 1.5);
    world.events = [];
    world.tick(40);
    expect(hitsOn(world.events, id)).toHaveLength(0);
    // Held without drawing: still nothing.
    world.act("a", { type: "move", input: still(true, { dx: 0, dy: 1 }) });
    world.tick(1);
    expect(hitsOn(world.events, id)).toHaveLength(0);
    expect(world.act("a", { type: "draw", on: true })).toBeUndefined();
    world.act("a", { type: "move", input: still(true, { dx: 0, dy: 1 }) });
    world.tick(1);
    expect(hitsOn(world.events, id)).toHaveLength(1);
    // Holding attack keeps swinging; let go while the cooldown runs.
    world.act("a", { type: "move", input: still(false) });
    world.tick(ticks(balance.weaponClass.sword.cooldownSec));
    // Aimed away from it: the swing goes to the air and the cooldown is spent.
    world.events = [];
    world.act("a", { type: "move", input: still(true, { dx: 0, dy: -1 }) });
    world.tick(1);
    expect(hitsOn(world.events, id)).toHaveLength(0);
    expect(world.events).toContainEqual(expect.objectContaining({ type: "fired", profileId: "a" }));
    // Picking a hotbar slot puts the weapons away.
    world.act("a", { type: "selectSlot", slot: 1 });
    expect(world.player("a").drawn).toBe(false);
  });

  test("209: a bow in manual shoots the creature inside the aim's cone, not the nearest", () => {
    const world = manual(PATTERNS.bow.item.id);
    const near = spawn(world, DUMMY, 2.5, 0.5);
    const ahead = spawn(world, DUMMY, 0.5, 4.5);
    world.act("a", { type: "draw", on: true });
    world.events = [];
    world.act("a", { type: "move", input: still(true, { dx: 0, dy: 1 }) });
    world.tick(1);
    expect(hitsOn(world.events, near)).toHaveLength(0);
    expect(hitsOn(world.events, ahead)).toHaveLength(1);
  });

  test("209: self-centered patterns keep their own timers in manual, drawn or not", () => {
    const world = manual(PATTERNS.aura.item.id);
    const id = spawn(world, DUMMY, 0.5, 1.5);
    world.events = [];
    world.tick(1);
    expect(hitsOn(world.events, id)).toHaveLength(1);
  });

  test("210: the same weapon hits as hard in both modes, and a switch mid-fight keeps the cooldown", () => {
    const auto = armed(arena(), "a", "item.twig_blade");
    const a = spawn(auto, DUMMY, 0.5, 1.5);
    auto.events = [];
    auto.tick(1);
    const byHand = manual("item.twig_blade");
    const b = spawn(byHand, DUMMY, 0.5, 1.5);
    byHand.act("a", { type: "draw", on: true });
    byHand.events = [];
    byHand.act("a", { type: "move", input: still(true, { dx: 0, dy: 1 }) });
    byHand.tick(1);
    expect(hitsOn(byHand.events, b).map((hit) => hit.type === "hit" && hit.amount)).toEqual(
      hitsOn(auto.events, a).map((hit) => hit.type === "hit" && hit.amount),
    );
    // Back to auto right after the swing: the sword still waits out its cooldown.
    byHand.act("a", { type: "setCombatMode", mode: "auto" });
    byHand.events = [];
    byHand.tick(ticks(balance.weaponClass.sword.cooldownSec) - 2);
    expect(hitsOn(byHand.events, b)).toHaveLength(0);
    byHand.tick(2);
    expect(hitsOn(byHand.events, b)).toHaveLength(1);
  });

  test("draw is refused in auto mode", () => {
    const world = armed(arena(), "a", "item.twig_blade");
    expect(world.act("a", { type: "draw", on: true })).toBe("not_allowed");
  });
});

describe("Spark gear and shocks (5.9)", () => {
  const lucky: Rng = { ...steady, chance: () => true };
  const shockedOf = (world: World, id: number) =>
    creaturesOf(world)
      .find((one) => one.id === id)
      ?.statuses.some((held) => held.id === "status.shocked") ?? false;

  test("the copper coil ring leaves a creature it hits shocked, when its chance comes up", () => {
    const ringed = armed(arena({ rng: lucky }), "a", "item.t_slash");
    ringed.patch("a", { accessories: [own("item.copper_coil_ring"), null, null] });
    const id = spawn(ringed, DUMMY, 0.5, 1.5);
    ringed.tick(2);
    expect(shockedOf(ringed, id)).toBe(true);

    // Without the ring, the same lucky hit shocks nothing.
    const bare = armed(arena({ rng: lucky }), "a", "item.t_slash");
    const other = spawn(bare, DUMMY, 0.5, 1.5);
    bare.tick(2);
    expect(shockedOf(bare, other)).toBe(false);
  });

  test("a shocked creature waits half as long again before its next attack", () => {
    const readyAfter = (shocked: boolean): number => {
      const world = arena();
      world.join("a", 0.5, 0.5).patch("a", { health: 1000 });
      const id = spawn(world, "creature.puffbun", 0.5, 2.5);
      if (shocked) {
        const zone = world.state.zones[HOME];
        const combat = zone?.combat;
        if (!zone || !combat) throw new Error("no fight");
        const held = { id: "status.shocked", sinceTick: 0, untilTick: 100_000 };
        world.state = {
          ...world.state,
          zones: {
            ...world.state.zones,
            [HOME]: {
              ...zone,
              combat: {
                ...combat,
                creatures: combat.creatures.map((one) =>
                  one.id === id ? { ...one, statuses: [held] } : one,
                ),
              },
            },
          },
        };
      }
      world.events = [];
      world.ticksUntil(() => world.events.some((event) => event.type === "telegraph"));
      const creature = creaturesOf(world).find((one) => one.id === id);
      return Math.max(...Object.values(creature?.ready ?? {}).map(Number)) - world.state.tick;
    };
    const plain = readyAfter(false);
    const slower = readyAfter(true);
    expect(slower).toBeGreaterThan(plain);
  });
  test("a creature near a player holding the calming draught waits longer to attack again (v0.7, 5.4)", () => {
    const readyAfter = (calm: boolean): number => {
      const world = arena();
      world.join("a", 0.5, 0.5).patch("a", { health: 1000 });
      if (calm) {
        world.patch("a", {
          modifiers: [{ id: "modifier.potion_calm", untilTick: 1_000_000, from: "potion" }],
        });
      }
      const id = spawn(world, "creature.puffbun", 0.5, 2.5);
      world.events = [];
      world.ticksUntil(() => world.events.some((event) => event.type === "telegraph"));
      const creature = creaturesOf(world).find((one) => one.id === id);
      return Math.max(...Object.values(creature?.ready ?? {}).map(Number)) - world.state.tick;
    };
    expect(readyAfter(true)).toBeGreaterThan(readyAfter(false));
  });
});

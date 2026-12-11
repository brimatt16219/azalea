import {
  balance,
  content,
  spellAttack,
  spellCost,
  spellLength,
  spellProblem,
  type CreatureDef,
  type Spell,
} from "@azalea/content";
import { describe, expect, test } from "vitest";
import { HOME, World, stacks } from "../testing/game";
import type { GameContent } from "./lookups";
import type { ItemStack } from "../world/tileEntities";
import { ticks } from "./draft";

/**
 * Spellweaving, its first part (docs/30-milestone-v0.9-spec.md 5.4 and 6.4,
 * acceptance 385, 386 and 389, D-359).
 */

const Z = 9;
const FIELD = { block: "block.grass", from: [-10, -10, 8], to: [10, 10, 8] } as const;
const TABLE = { x: 2, y: 2, z: Z };

const spell = (form: string, ...effects: [string, ...string[]][]): Spell => ({
  name: "Test",
  color: 0,
  form: `glyph.${form}`,
  effects: effects.map(([glyph, ...augments]) => ({
    glyph: `glyph.${glyph}`,
    augments: augments.map((one) => `glyph.${one}`),
  })),
});

describe("a spell's cost and length (test 385)", () => {
  test("the cost is the sum of its glyphs and every glyph counts in its length", () => {
    const pick = spell("touch", ["harvest", "area"]);
    expect(spellCost(pick)).toBe(5 + 10 + 35);
    expect(spellLength(pick)).toBe(3);
    const big = spell("projectile", ["harm", "amplify", "amplify"], ["ignite"]);
    expect(spellCost(big)).toBe(10 + 15 + 20 + 20 + 15);
    expect(spellLength(big)).toBe(5);
  });

  test("a focus caps its length, and an augment only goes under an effect", () => {
    const pick = spell("touch", ["harvest", "area"]);
    expect(spellProblem(pick, 3)).toBeUndefined();
    expect(spellProblem(spell("touch", ["harvest", "area", "extend"]), 3)).toBe("long");
    expect(spellProblem(spell("harvest", ["touch"]), 6)).toBe("form");
    expect(spellProblem(spell("touch", ["area"]), 6)).toBe("effect");
    expect(spellProblem(spell("touch", ["harm", "touch"]), 6)).toBe("augment");
    expect(spellProblem(pick, 6, ["glyph.touch", "glyph.harvest"])).toBe("unknown");
  });

  test("an augment changes only the effect it is listed under", () => {
    const once = spellAttack(spell("projectile", ["harm", "amplify"], ["push"]));
    const twice = spellAttack(spell("projectile", ["harm"], ["push", "amplify"]));
    // Harm 1 x 1.5 + push 0.3, against harm 1 + push 0.3 x 1.5.
    expect(once?.power).toBeCloseTo(1.8);
    expect(twice?.power).toBeCloseTo(1.45);
  });
});

describe("spellAttack (test 386)", () => {
  test("each form gives the pattern 5.4 lists, and the cooldown is 1 s plus the cost over 20", () => {
    expect(spellAttack(spell("projectile", ["harm"]))).toMatchObject({
      pattern: "shot",
      cooldownSec: 1 + 25 / 20,
    });
    expect(spellAttack(spell("projectile", ["harm", "split"]))).toMatchObject({
      pattern: "volley",
      count: 3,
    });
    expect(spellAttack(spell("touch", ["harm"]))?.pattern).toBe("thrust");
    expect(spellAttack(spell("self", ["heal"]))?.pattern).toBe("heal");
    expect(spellAttack(spell("self", ["harm"]))?.pattern).toBe("shield");
    expect(spellAttack(spell("underfoot", ["harm"]))?.pattern).toBe("aura");
    expect(spellAttack(spell("orbit", ["harm"]))?.pattern).toBe("orbit");
    expect(spellAttack(spell("rune_trap", ["harm"]))?.pattern).toBe("zone");
    expect(spellAttack(spell("projectile", ["ignite"]))?.effect).toBe("status.singed");
    expect(spellAttack(spell("projectile", ["push"]))?.effect).toBe("knockback");
    // A spell with nothing that fights gives no attack.
    expect(spellAttack(spell("touch", ["harvest"]))).toBeUndefined();
  });
});

// A zone that fights: a grass field with a dungeon's template, and a creature that only stands.
const dummy: CreatureDef = {
  ...(content.creatures[0] as CreatureDef),
  id: "creature.t_spell_dummy",
  health: 1000,
  defense: 0,
  speed: 0,
  behavior: "rooted",
  attacks: [],
  drops: { rolls: [] },
};
const TEST_CONTENT: GameContent = { ...content, creatures: [...content.creatures, dummy] };

function arena(): World {
  const world = World.of([FIELD], [], { content: TEST_CONTENT });
  const home = world.state.zones[HOME];
  if (!home) throw new Error("no home");
  world.state = {
    ...world.state,
    zones: { ...world.state.zones, [HOME]: { ...home, template: "zone.meadow_shelf" } },
  };
  return world;
}

const focus = (inscribed: Spell): ItemStack => ({
  item: "item.focus_apprentice",
  count: 1,
  inst: { spell: inscribed },
});

describe("a focus in a weapon slot (test 386)", () => {
  function fighting(aether: number) {
    const w = arena();
    w.join("a", 0.5, 0.5);
    const zap = spell("projectile", ["harm"]);
    w.patch("a", {
      weapons: [focus(zap), null, null],
      spells: { aether, max: 200, glyphs: [], kept: [] },
    });
    expect(
      w.step({ type: "spawnCreature", zoneId: HOME, creature: dummy.id, x: 3, y: 0.5, h: 18 }),
    ).toBeUndefined();
    return w;
  }
  const hits = (w: World) => w.events.filter((event) => event.type === "hit").length;

  test("it casts while its holder has the Aether, and takes the spell's cost", () => {
    const w = fighting(100);
    w.tick(20);
    expect(hits(w)).toBeGreaterThan(0);
    expect(w.player("a").spells?.aether).toBeLessThan(100);
  });

  test("with no Aether it rests", () => {
    const w = fighting(0);
    // Aether comes back each second; a cast costs 25, so nothing is cast in the first second.
    w.tick(18);
    expect(hits(w)).toBe(0);
  });
});

describe("learning glyphs and composing (test 389)", () => {
  function table(items = [...stacks("item.glyph_touch"), ...stacks("item.glyph_harvest")]) {
    const w = World.of([FIELD], [{ def: "te.scribes_table", at: [TABLE.x, TABLE.y, Z] }]);
    w.join("a", 3.5, 3.5, items);
    return w;
  }
  const learn = (w: World, item: string) => {
    const slot = w.player("a").inventory.findIndex((one) => one?.item === item);
    w.patch("a", { selected: slot });
    return w.act("a", { type: "useItem", slot });
  };

  test("a scroll is read once and each glyph raises the reserve by 10", () => {
    const w = table();
    expect(learn(w, "item.glyph_touch")).toBeUndefined();
    const first = w.player("a").spells;
    expect(first?.glyphs).toEqual(["glyph.touch"]);
    expect(first?.max).toBe(balance.spells.aetherBase + balance.spells.perGlyph);
    expect(first?.aether).toBe(first?.max);
    expect(learn(w, "item.glyph_harvest")).toBeUndefined();
    expect(w.player("a").spells?.max).toBe(balance.spells.aetherBase + 2 * balance.spells.perGlyph);
    expect(w.state.counters["glyphs"]).toBe(2);
  });

  test("at the table a spell of known glyphs is kept and inscribed on a holder that fits it", () => {
    const w = table([
      ...stacks("item.glyph_touch"),
      ...stacks("item.glyph_harvest"),
      ...stacks("item.spellbook_apprentice"),
    ]);
    learn(w, "item.glyph_touch");
    learn(w, "item.glyph_harvest");
    const pick = spell("touch", ["harvest"]);
    expect(
      w.act("a", { type: "spell", ...TABLE, op: "keep", index: 0, spell: pick }),
    ).toBeUndefined();
    // A spell with a glyph not learned is refused.
    expect(
      w.act("a", { type: "spell", ...TABLE, op: "keep", index: 1, spell: spell("self", ["heal"]) }),
    ).toBe("locked");
    const slot = w
      .player("a")
      .inventory.findIndex((one) => one?.item === "item.spellbook_apprentice");
    expect(w.act("a", { type: "spell", ...TABLE, op: "inscribe", index: 0, slot })).toBeUndefined();
    expect(w.player("a").inventory[slot]?.inst).toEqual({ spell: pick });
  });
});

const book = (inscribed: Spell, tier = "apprentice"): ItemStack => ({
  item: `item.spellbook_${tier}`,
  count: 1,
  inst: { spell: inscribed },
});

describe("a spellbook cast as a tool (test 387)", () => {
  const box = (block: string, x: number, y: number, z = 8) =>
    ({ block, from: [x, y, z], to: [x, y, z] }) as const;
  function caster(inscribed: Spell, more: ItemStack[] = [], boxes: ReturnType<typeof box>[] = []) {
    const w = World.of([FIELD, ...boxes]);
    w.join("a", 0.5, 0.5, [book(inscribed), ...more]);
    w.patch("a", { selected: 0, spells: { aether: 200, max: 200, glyphs: [], kept: [] } });
    return w;
  }
  const cast = (w: World, x: number, y: number, z = 8) =>
    w.act("a", { type: "interact", verb: "cast", x, y, z });

  test("Break breaks as a pickaxe of its tier, in reach, and never what a tool could not", () => {
    const w = caster(
      spell("touch", ["break"]),
      [],
      [
        box("block.iron_ore", 1, 0),
        box("block.skysilver_ore", 0, 1),
        box("block.bedrock_root", 1, 1),
      ],
    );
    expect(cast(w, 1, 0)).toBeUndefined();
    expect(w.block(1, 0, 8)).toBeUndefined();
    expect(w.zone.drops.some((drop) => drop.stack.item.includes("iron"))).toBe(true);
    // Skysilver wants an iron pickaxe: it breaks, and gives nothing, as a weaker pickaxe would.
    const drops = w.zone.drops.length;
    expect(cast(w, 0, 1)).toBeUndefined();
    expect(w.zone.drops.length).toBe(drops);
    // Bedrock is broken by nothing.
    expect(cast(w, 1, 1)).toBe("wrong_target");
    expect(w.block(1, 1, 8)).toBe("block.bedrock_root");
    // Out of reach, refused, and the Aether is not taken.
    const aether = w.player("a").spells?.aether;
    expect(cast(w, 9, 9)).toBe("too_far");
    expect(w.player("a").spells?.aether).toBe(aether);
  });

  test("Place lays the first block of the bag in an empty cell and replaces nothing", () => {
    const w = caster(spell("touch", ["place"]), stacks("item.cobblestone", 4), [
      box("block.heartwood_planks", 2, 0, 9),
      box("block.heartwood_planks", 2, 0, 10),
    ]);
    expect(cast(w, 1, 0)).toBeUndefined();
    expect(w.block(1, 0, 9)).toBe("block.cobblestone");
    // The cell over a block that has one is full: nothing is replaced.
    expect(cast(w, 2, 0, 9)).toBe("wrong_target");
    expect(w.block(2, 0, 10)).toBe("block.heartwood_planks");
  });

  test("Exchange swaps a block as the trowel does, and a book with too little Aether rests", () => {
    const w = caster(spell("touch", ["exchange"]), stacks("item.cobblestone", 2), [
      box("block.dirt", 1, 0),
    ]);
    expect(cast(w, 1, 0)).toBeUndefined();
    expect(w.block(1, 0, 8)).toBe("block.cobblestone");
    expect(w.has("a", "item.dirt")).toBeGreaterThan(0);
    w.patch("a", { spells: { aether: 0, max: 200, glyphs: [], kept: [] } });
    expect(cast(w, 0, 1)).toBe("no_aether");
  });
});

describe("a spell turret (test 388)", () => {
  const TURRET = { x: 2, y: 2, z: Z };
  const parchment = (inscribed: Spell): ItemStack => ({
    item: "item.spell_parchment",
    count: 1,
    inst: { spell: inscribed },
  });
  function turret() {
    const w = World.of(
      [FIELD],
      [
        { def: "te.spell_turret", at: [TURRET.x, TURRET.y, Z] },
        { def: "te.lever", at: [1, 2, Z] },
        { def: "te.stone_pool", at: [5, 2, Z] },
      ],
    );
    // The turret faces east, onto the cell (3, 2), where a ripe-free row of ground waits for a lamp.
    w.setState(TURRET.x, TURRET.y, Z, {
      facing: "e",
      container: { slots: [parchment(spell("touch", ["light"]))] },
    });
    w.setState(5, 2, Z, { store: { stored: 1000, rate: 0 } });
    w.step({ type: "refresh" });
    w.join("a", 1.5, 3.5);
    return w;
  }
  const lamp = (w: World) => w.entity(3, 2, Z)?.def === "te.phial_lamp";

  test("it casts on a rising signal, paying 2 Nectar an Aether from the pool", () => {
    const w = turret();
    w.tick(ticks(2));
    expect(lamp(w)).toBe(false);
    expect(w.act("a", { type: "interact", verb: "toggle", x: 1, y: 2, z: Z })).toBeUndefined();
    w.tick(ticks(2));
    expect(lamp(w)).toBe(true);
    const cost = (5 + 20) * balance.spells.turretNectar;
    expect(w.state.counters["spells_cast:turret"]).toBe(1);
    expect(w.entity(5, 2, Z)?.state.store?.stored ?? 0).toBeLessThanOrEqual(1000 - cost + 1e-6);
  });

  test("and on its timer, with nothing cast when the pool is dry", () => {
    const w = turret();
    expect(w.act("a", { type: "turretSet", ...TURRET, every: 5 })).toBeUndefined();
    w.tick(ticks(6));
    expect(lamp(w)).toBe(true);
    w.setState(5, 2, Z, { store: { stored: 0, rate: 0 } });
    w.step({ type: "refresh" });
    w.setState(3, 2, Z, {});
    const cast = w.state.counters["spells_cast:turret"];
    w.tick(ticks(6));
    expect(w.state.counters["spells_cast:turret"]).toBe(cast);
  });
});

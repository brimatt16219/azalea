import { balance } from "@azalea/content";
import { describe, expect, test } from "vitest";
import { HOME, World, stacks } from "../testing/game";
import type { TileEntity } from "../world/tileEntities";

/**
 * Heartcraft's Vitality (docs/30-milestone-v0.9-spec.md, 5.2 and 6.2,
 * acceptance 372 to 374).
 */

const Z = 9;
const FONT = { x: 5, y: 4, z: Z };
const GROUND = { block: "block.grass", from: [0, 0, 8], to: [10, 8, 8] } as const;
const v = balance.vitality;

/** The ring of eight runes one layer under the Font (tier 2), as boxes of one cell. */
function ring(kinds: readonly string[], skip?: readonly [number, number]) {
  const cells = [
    [-1, -1],
    [0, -1],
    [1, -1],
    [-1, 0],
    [1, 0],
    [-1, 1],
    [0, 1],
    [1, 1],
  ] as const;
  return cells
    .filter(([dx, dy]) => !(skip && skip[0] === dx && skip[1] === dy))
    .map(([dx, dy], i) => {
      const at = [FONT.x + dx, FONT.y + dy, 8] as const;
      return { block: `block.heart_rune_${kinds[i] ?? "blank"}`, from: at, to: at };
    });
}

function world(
  boxes: ReturnType<typeof ring> = [],
  extra: { def: string; at: [number, number, number] }[] = [],
) {
  const w = World.of(
    [GROUND, ...boxes],
    [{ def: "te.vitality_font", at: [FONT.x, FONT.y, FONT.z] }, ...extra],
    { hour: 8 },
  );
  w.state = { ...w.state, blooms: 3, flags: { ...w.state.flags, "bloom.3": true } };
  w.join("a", FONT.x - 1.5, FONT.y + 0.5, [
    ...stacks("item.thorn_charm"),
    ...stacks("item.cobblestone", 16),
  ]);
  w.step({ type: "refresh" });
  return w;
}

/** Hands items to a player, in the first empty slots. */
function give(w: World, who: string, items: ReturnType<typeof stacks>): void {
  const inventory = [...w.player(who).inventory];
  for (const stack of items) inventory[inventory.indexOf(null)] = stack;
  w.patch(who, { inventory });
}

const font = (w: World) => w.entity(FONT.x, FONT.y, FONT.z)?.state.font;

function setFont(w: World, change: Partial<NonNullable<TileEntity["state"]["font"]>>): void {
  const entity = w.entity(FONT.x, FONT.y, FONT.z);
  if (!entity) throw new Error("no font");
  const tileEntities = new Map(w.zone.tileEntities);
  tileEntities.set(`${FONT.x},${FONT.y},${FONT.z}`, {
    ...entity,
    state: { ...entity.state, font: { vt: 0, tier: 1, ...entity.state.font, ...change } },
  });
  w.state = { ...w.state, zones: { ...w.state.zones, [HOME]: { ...w.zone, tileEntities } } };
}

const giveHeart = (w: World) => w.act("a", { type: "thorn", ...FONT });

describe("hearts (5.2, acceptance 372)", () => {
  test("a heart given gives its Vitality and costs a heart", () => {
    const w = world();
    const before = w.player("a").health;
    expect(giveHeart(w)).toBeUndefined();
    expect(font(w)?.vt).toBe(v.heart);
    expect(w.player("a").health).toBe(before - v.heartHealth);
    expect(w.player("a").heartsGiven).toBe(1);
    expect(w.state.counters["vitality_given"]).toBe(v.heart);
  });

  test("never below two hearts", () => {
    const w = world();
    w.patch("a", { health: v.minHearts * v.heartHealth + v.heartHealth - 1 });
    expect(giveHeart(w)).toBe("min_hearts");
    w.patch("a", { health: (v.minHearts + 1) * v.heartHealth });
    expect(giveHeart(w)).toBeUndefined();
    expect(w.player("a").health).toBe(v.minHearts * v.heartHealth);
    expect(giveHeart(w)).toBe("min_hearts");
  });

  test("only with the charm carried and within its reach", () => {
    const w = world();
    const bag = w.player("a").inventory;
    w.patch("a", {
      inventory: bag.map((stack) => (stack?.item === "item.thorn_charm" ? null : stack)),
    });
    expect(giveHeart(w)).toBe("missing");
    w.patch("a", { inventory: bag, selected: 1 });
    expect(giveHeart(w)).not.toBe("missing");
    w.patch("a", { selected: 0, body: { ...w.player("a").body, x: FONT.x - 6 } });
    expect(giveHeart(w)).toBe("too_far");
  });

  test("a given heart grows back one a minute, all of them in time", () => {
    const w = world();
    const full = w.player("a").health;
    giveHeart(w);
    giveHeart(w);
    expect(w.player("a").health).toBe(full - 2 * v.heartHealth);
    w.tick(v.heartBackSec * 20 - 1);
    expect(w.player("a").heartsGiven).toBe(2);
    w.tick(1);
    expect(w.player("a").heartsGiven).toBe(1);
    expect(w.player("a").health).toBe(full - v.heartHealth);
    w.tick(v.heartBackSec * 20);
    expect(w.player("a").heartsGiven).toBe(0);
    expect(w.player("a").health).toBe(full);
  });
});

describe("the Font (5.2, acceptance 373)", () => {
  test("its tier follows its rings: alone 1, a whole ring of runes 2", () => {
    expect(font(world())?.tier).toBe(1);
    expect(font(world(ring([])))?.tier).toBe(2);
    // A ring with a gap is no ring.
    expect(font(world(ring([], [1, 1])))?.tier).toBe(1);
  });

  test("a rune set in the gap raises the tier, and the tier is counted", () => {
    // The ground has a hole where the last rune goes.
    const gap = [FONT.x + 1, FONT.y + 1] as const;
    const w = World.of(
      [
        { block: "block.grass", from: [0, 0, 7], to: [10, 8, 7] },
        { block: "block.grass", from: [0, 0, 8], to: [10, gap[1] - 1, 8] },
        { block: "block.grass", from: [0, gap[1], 8], to: [gap[0] - 1, gap[1], 8] },
        { block: "block.grass", from: [gap[0] + 1, gap[1], 8], to: [10, gap[1], 8] },
        { block: "block.grass", from: [0, gap[1] + 1, 8], to: [10, 8, 8] },
        ...ring([], [1, 1]),
      ],
      [{ def: "te.vitality_font", at: [FONT.x, FONT.y, FONT.z] }],
      { hour: 8 },
    );
    w.step({ type: "refresh" });
    expect(font(w)?.tier).toBe(1);
    w.join("b", FONT.x + 2.5, FONT.y + 1.5, stacks("item.heart_rune_blank"));
    w.patch("b", { selected: 0 });
    expect(
      w.act("b", { type: "place", x: FONT.x + 1, y: FONT.y + 1, z: 8, slot: 0 }),
    ).toBeUndefined();
    expect(font(w)?.tier).toBe(2);
    expect(w.state.counters["font_tier"]).toBe(2);
  });

  test("capacity runes grow the tank, and a heart stops at its brim", () => {
    const w = world(ring(["capacity", "capacity"]));
    setFont(w, { vt: balance.font.tanks[1] ?? 0 });
    // Two capacity runes: 40 percent more than tier 2's tank.
    expect(giveHeart(w)).toBeUndefined();
    setFont(w, { vt: Math.round((balance.font.tanks[1] ?? 0) * 1.4) });
    expect(giveHeart(w)).toBe("tank_full");
  });

  test("efficiency runes lower a craft's cost, and speed runes shorten it", () => {
    const plain = world();
    setFont(plain, { vt: 1000 });
    expect(
      plain.act("a", { type: "craft", recipeId: "recipe.tablet_blank", count: 1, station: FONT }),
    ).toBeUndefined();
    expect(font(plain)?.vt).toBe(0);
    const plainEnd = plain.player("a").activity?.endsAtTick ?? 0;

    const runed = world(ring(["efficiency", "efficiency", "speed", "speed"]));
    setFont(runed, { vt: 1000 });
    expect(
      runed.act("a", { type: "craft", recipeId: "recipe.tablet_blank", count: 1, station: FONT }),
    ).toBeUndefined();
    // Two efficiency runes take a fifth off.
    expect(font(runed)?.vt).toBe(200);
    const runedEnd = runed.player("a").activity?.endsAtTick ?? 0;
    expect(runedEnd - runed.state.tick).toBeLessThan(plainEnd - plain.state.tick);
  });

  test("a craft is refused short of Vitality or below the recipe's tier", () => {
    const w = world();
    setFont(w, { vt: 999 });
    expect(
      w.act("a", { type: "craft", recipeId: "recipe.tablet_blank", count: 1, station: FONT }),
    ).toBe("no_vitality");
    setFont(w, { vt: 100_000 });
    give(w, "a", stacks("item.tablet_blank"));
    give(w, "a", stacks("item.iron_ingot", 2));
    expect(
      w.act("a", { type: "craft", recipeId: "recipe.tablet_reinforced", count: 1, station: FONT }),
    ).toBe("locked");
  });

  test("Vitality poured from a bucket of sap goes in a charge at a time", () => {
    const w = world();
    give(w, "a", stacks("item.wood_bucket_sap"));
    const slot = w.player("a").inventory.findIndex((s) => s?.item === "item.wood_bucket_sap");
    w.patch("a", { selected: slot });
    expect(w.act("a", { type: "interact", verb: "pour", ...FONT })).toBeUndefined();
    expect(font(w)?.vt).toBe(4 * balance.fluids.chargeMb);
    expect(w.player("a").inventory[slot]?.item).toBe("item.wood_bucket");
  });
});

describe("orbs (5.2, acceptance 374)", () => {
  function withOrb() {
    const w = world();
    setFont(w, { vt: 10_000 });
    give(w, "a", stacks("item.glass"));
    give(w, "a", stacks("item.tablet_blank"));
    setFont(w, { vt: 10_000 });
    expect(
      w.act("a", { type: "craft", recipeId: "recipe.orb_weak", count: 1, station: FONT }),
    ).toBeUndefined();
    w.tick(20 * 10);
    const slot = w.player("a").inventory.findIndex((s) => s?.item === "item.orb_weak");
    expect(w.player("a").inventory[slot]?.inst).toEqual({ orb: "a" });
    return { w, slot };
  }

  test("an orb made at the Font is bound to its maker", () => {
    withOrb();
  });

  test("an orb in the Font fills its binder's Wellspring a second at a time, up to its cap", () => {
    const { w, slot } = withOrb();
    setFont(w, { vt: 10_000 });
    w.act("a", { type: "interact", verb: "open", ...FONT });
    expect(
      w.act("a", {
        type: "moveItem",
        from: { c: "inv", slot },
        to: { c: "container", slot: 0 },
        count: 1,
      }),
    ).toBeUndefined();
    w.act("a", { type: "containerClose" });
    w.tick(20);
    expect(w.player("a").vitality).toEqual({ stored: v.pourRate, orb: 1 });
    // The weak orb's cap is 5,000: more time fills it to the brim and no further.
    w.tick(20 * 120);
    expect(w.player("a").vitality?.stored).toBe(balance.orbs[0]);
    expect(font(w)?.vt).toBe(10_000 - (balance.orbs[0] ?? 0));
  });
});

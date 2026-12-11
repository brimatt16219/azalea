import { describe, expect, test } from "vitest";
import { EFFECTS } from "@azalea/content";
import { SPRITES } from "@azalea/art";
import {
  castSprite,
  effectCap,
  effectMode,
  hitSprite,
  hookSprite,
  overCap,
  statusSprite,
  stillFrame,
  type WeaponSeen,
} from "./effectPlayer";

describe("the effect player (D-316)", () => {
  test("at most 48 effects alive, 24 on low lighting", () => {
    expect(effectCap("full")).toBe(48);
    expect(effectCap("low")).toBe(24);
  });

  test("the setting and less motion choose how an effect plays", () => {
    expect(effectMode("full", false)).toBe("full");
    expect(effectMode("full", true)).toBe("still");
    expect(effectMode("reduced", false)).toBe("still");
    expect(effectMode("off", false)).toBe("none");
    expect(effectMode("off", true)).toBe("none");
  });

  test("when full, the oldest that may go makes way, never one kept", () => {
    const alive = [
      { startMs: 0, keep: true },
      { startMs: 10, keep: false },
      { startMs: 5, keep: false },
      { startMs: 20, keep: false },
    ];
    expect(overCap(alive, 10)).toEqual([]);
    expect(overCap(alive, 4)).toEqual([2]);
    expect(overCap(alive, 3)).toEqual([2, 1]);
  });

  test("a hook finds its effect, in an element's look when it has one", () => {
    expect(hookSprite("hit:sword")).toBe("fx.hit.slash");
    expect(hookSprite("hit:creature")).toBe("fx.hit.spark");
    expect(hookSprite("hit:sword", "ember")).toBe("fx.hit.slash@ember");
    expect(hookSprite("hit:sword", "plain")).toBe("fx.hit.slash");
    expect(hookSprite("nothing:at_all")).toBeNull();
  });

  test("every effect and each of its looks is in the atlas", () => {
    for (const effect of EFFECTS) {
      expect(effect.sprite in SPRITES, effect.id).toBe(true);
      for (const look of effect.looks ?? []) {
        expect(`${effect.sprite}@${look}` in SPRITES, `${effect.id}@${look}`).toBe(true);
      }
    }
  });

  test("a hit takes its weapon's class and its attack's element (D-337)", () => {
    const weapons: Record<string, WeaponSeen> = {
      blade: { class: "sword", attacks: [{ pattern: "slash" }] },
      ember: { class: "dagger", attacks: [{ pattern: "thrust", effect: "status.singed" }] },
      staff: { class: "staff", attacks: [{ pattern: "shot" }, { pattern: "heal" }] },
      bow: { class: "bow", attacks: [{ pattern: "shot", effect: "status.chilled" }] },
    };
    const of = (id: string) => weapons[id];
    const hit = { crit: false, heal: false, amount: 3, target: { kind: "creature" } };
    expect(hitSprite({ ...hit, weapon: "blade", attack: 0 }, of)).toBe("fx.hit.slash");
    expect(hitSprite({ ...hit, weapon: "ember", attack: 0 }, of)).toBe("fx.hit.pierce@ember");
    expect(hitSprite({ ...hit, weapon: "staff", attack: 0 }, of)).toBe("fx.hit.magic@arcane");
    expect(hitSprite({ ...hit, weapon: "bow", attack: 0 }, of)).toBe("fx.hit.thunk@frost");
    expect(hitSprite({ ...hit, crit: true, weapon: "blade", attack: 0 }, of)).toBe(
      "fx.hit.crit@storm",
    );
    expect(hitSprite({ ...hit, amount: 0, weapon: "blade", attack: 0 }, of)).toBe("fx.hit.block");
    expect(hitSprite({ ...hit, target: { kind: "player" } }, of)).toBe("fx.hit.spark@ember");
    expect(hitSprite({ ...hit, heal: true }, of)).toBe("fx.hit.heal");
  });

  test("an attack's cast is its pattern's group, in its element", () => {
    const staff: WeaponSeen = {
      class: "staff",
      attacks: [
        { pattern: "zone", effect: "status.poisoned" },
        { pattern: "heal" },
        { pattern: "slash" },
      ],
    };
    expect(castSprite(staff, 0)).toBe("fx.cast.ring@nature");
    expect(castSprite(staff, 1)).toBe("fx.cast.sprout@heart");
    expect(castSprite(staff, 2)).toBeNull();
    expect(castSprite(staff, 5)).toBeNull();
  });

  test("every status loops on whoever holds it", () => {
    for (const status of [
      "singed",
      "poisoned",
      "chilled",
      "shocked",
      "slowed",
      "rooted",
      "soaked",
      "dazzled",
      "updraft",
    ]) {
      expect(statusSprite(`status.${status}`)).toBe(`fx.status.${status}`);
    }
  });

  test("a still effect stands on a frame a third of the way in", () => {
    expect(stillFrame("fx.hit.spark")).toBe("fx.hit.spark#1");
    expect(stillFrame("no.such.sprite")).toBe("no.such.sprite");
  });
});

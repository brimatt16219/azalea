import { describe, expect, test } from "vitest";
import { EFFECTS } from "@azalea/content";
import { SPRITES } from "@azalea/art";
import { effectCap, effectMode, hitElement, hookSprite, overCap, stillFrame } from "./effectPlayer";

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
    expect(hookSprite("hit:sword")).toBe("fx.hit.spark");
    expect(hookSprite("hit:sword", "ember")).toBe("fx.hit.spark@ember");
    expect(hookSprite("hit:sword", "plain")).toBe("fx.hit.spark");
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

  test("a hit's look: a crit storm gold, a hit on a player ember, the rest plain", () => {
    expect(hitElement({ crit: true, target: { kind: "creature" } })).toBe("storm");
    expect(hitElement({ crit: false, target: { kind: "player" } })).toBe("ember");
    expect(hitElement({ crit: false, target: { kind: "creature" } })).toBe("plain");
  });

  test("a still effect stands on a frame a third of the way in", () => {
    expect(stillFrame("fx.hit.spark")).toBe("fx.hit.spark#1");
    expect(stillFrame("no.such.sprite")).toBe("no.such.sprite");
  });
});

import { en, type StringKey } from "@azalea/content";
import { describe, expect, test } from "vitest";
import { bubbleDue, dueEvery, moteArc, pieceMoments, wobbleLook } from "./brewFx";

const last = (made: string | null) => ({ made, slots: [], marks: [], stirs: "right" as const });

describe("the moments of a cauldron and an altar (10.4, D-254)", () => {
  test("a piece seen for the first time replays nothing", () => {
    expect(
      pieceMoments(undefined, {
        brew: { stirs: 3 },
        ritual: { recipe: "r", left: 5, paused: false },
      }),
    ).toEqual([]);
  });

  test("a stir, then a brew that settles into a recipe or comes out cloudy", () => {
    expect(pieceMoments({ brew: { stirs: 0 } }, { brew: { stirs: 1 } })).toEqual([
      { kind: "stir", stirs: 1 },
    ]);
    expect(
      pieceMoments({ brew: { stirs: 3 } }, { brew: { stirs: 0, last: last("recipe.x") } }),
    ).toEqual([{ kind: "brewed" }]);
    expect(pieceMoments({ brew: { stirs: 3 } }, { brew: { stirs: 0, last: last(null) } })).toEqual([
      { kind: "cloudy" },
    ]);
  });

  test("the same brew made twice is seen both times, and one emptied mid-stir is not a brew", () => {
    const made = { brew: { stirs: 0, last: last("recipe.x") } };
    expect(pieceMoments({ brew: { stirs: 2, last: last("recipe.x") } }, made)).toEqual([
      { kind: "brewed" },
    ]);
    expect(pieceMoments({ brew: { stirs: 2 } }, { brew: { stirs: 0 } })).toEqual([]);
  });

  test("a ritual begins and ends", () => {
    const ritual = { recipe: "recipe.ritual_blossoming", left: 10, paused: false };
    expect(pieceMoments({}, { ritual })).toEqual([{ kind: "ritualBegun", recipe: ritual.recipe }]);
    expect(pieceMoments({ ritual }, { ritual: { ...ritual, left: 9 } })).toEqual([]);
    expect(pieceMoments({ ritual }, {})).toEqual([{ kind: "ritualDone", recipe: ritual.recipe }]);
  });

  test("particles come due on their own beat, faster with more stirs", () => {
    const count = (stirs: number) => {
      let n = 0;
      for (let t = 0; t < 6000; t += 50) if (bubbleDue(7, stirs, t, t + 50)) n++;
      return n;
    };
    expect(count(0)).toBe(0);
    expect(count(4)).toBeGreaterThan(count(1));
    let due = 0;
    for (let t = 0; t < 7000; t += 100) if (dueEvery(3, 700, t, t + 100)) due++;
    expect(due).toBe(10);
  });

  test("a mote leaves its pedestal and lands on the altar", () => {
    expect(moteArc(0).along).toBe(0);
    expect(moteArc(1).along).toBe(1);
    expect(moteArc(0.5).lift).toBeGreaterThan(0);
  });
});

describe("the wobbles of an infusion on screen (D-258)", () => {
  test("every wobble has a look, and all but sparks say what happened", () => {
    for (const kind of ["sparks", "swap", "hat", "flower", "longer"] as const) {
      const look = wobbleLook(kind);
      expect(look.speed).toBeGreaterThan(0);
      if (kind === "sparks") expect(look.toast).toBeNull();
      else expect(en[look.toast as StringKey]).toBeTruthy();
    }
  });
});

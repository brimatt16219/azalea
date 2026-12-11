import { describe, expect, test } from "vitest";
import { BLANK, addGlyph, draftNumbers, holdersFor, removeGlyph, spellOf } from "./spells";

describe("the Scribe's Table composer (v0.9, 11.1, D-361)", () => {
  test("a form, then effects, with augments under the effect they change", () => {
    let draft = addGlyph(BLANK, "glyph.touch");
    draft = addGlyph(draft, "glyph.harvest");
    draft = addGlyph(draft, "glyph.break");
    // An augment with no effect picked goes nowhere.
    expect(addGlyph(draft, "glyph.area")).toBe(draft);
    draft = addGlyph(draft, "glyph.area", 1);
    expect(draft.effects).toEqual([
      { glyph: "glyph.harvest", augments: [] },
      { glyph: "glyph.break", augments: ["glyph.area"] },
    ]);
    expect(draftNumbers(draft).length).toBe(4);
    // A second form takes the first one's place.
    expect(addGlyph(draft, "glyph.projectile").form).toBe("glyph.projectile");
    expect(removeGlyph(draft, 1, 0).effects[1]?.augments).toEqual([]);
    expect(removeGlyph(draft, 0).effects).toHaveLength(1);
  });

  test("a spell needs a name, and fits only the holders that hold its length", () => {
    let draft = addGlyph(addGlyph(BLANK, "glyph.touch"), "glyph.harvest");
    draft = addGlyph(draft, "glyph.area", 0);
    draft = addGlyph(draft, "glyph.area", 0);
    expect(spellOf(draft)).toBeUndefined();
    const spell = spellOf({ ...draft, name: "  Pick  " });
    expect(spell?.name).toBe("Pick");
    if (!spell) return;
    const bag = [
      { item: "item.spellbook_apprentice", count: 1 },
      { item: "item.spellbook_adept", count: 1 },
      null,
      { item: "item.cobblestone", count: 4 },
    ];
    expect(holdersFor(bag, spell).map((one) => one.slot)).toEqual([1]);
  });
});

import { SPRITES } from "@azalea/art";
import { describe, expect, test } from "vitest";

/**
 * Test 369 (v0.9, 5.1): no sprite listed as owed in the v0.7 and v0.8 specs
 * is still a ramp swap of a stand-in. These are the stand-ins of section 17
 * of the v0.7 spec; v0.8's owed list is the set pieces, which test 368 covers.
 */
const STAND_INS = [
  "item.stone_hammer@wrench",
  "item.wood_shovel@pollen_brush",
  "item.glass_lens@scrying",
  "item.lantern@font_key",
  "item.lantern@bell",
  "item.stone_sickle@knife",
  "item.glass_lens@compass",
  "item.stone_shovel@trowel",
  "ui.skill.engineering@calling",
  "ui.skill.farming@calling",
  "ui.skill.exploration@arcanist",
  "ui.skill.friendship@heartwright",
  "ui.skill.husbandry@calling",
  "ui.skill.cooking@calling",
  "ui.skill.exploration@wayfarer",
  "ui.skill.mining@calling",
  "ui.skill.friendship@arcana",
  "te.waystone.idle@calling",
  "te.waystone.awake@calling",
  "item.gale_cutlass@spanner",
  "item.stone_hammer@arc",
  "item.gale_cutlass@saber",
  "item.gale_longbow@compass",
  "item.bloom_staff@crook",
  "item.reed_bow@herding",
  "item.stone_hammer@mallet",
  "crop.buttercup.bloom@dayblossom",
  "crop.bluebell.bloom@nightshadelily",
  "crop.bluebell.bloom@raindrinker",
  "crop.clover.bloom@windchimeiris",
  "crop.poppy.bloom@emberpetal",
  "crop.clover.bloom@sweettooth",
  "crop.marigold.bloom@thunderbell",
  "crop.poppy.bloom@tillertulip",
  "crop.bluebell.bloom@wateringlotus",
  "crop.clover.bloom@growthhyacinth",
  "crop.daisy.bloom@harvestdaisy",
  "crop.marigold.bloom@magnetmarigold",
  "crop.clover.bloom@feedingfern",
  "crop.bluebell.bloom@lanternlily",
  "crop.daisy.bloom@purifyingdaisy",
];

describe("the drawings v0.7 owed (test 369)", () => {
  test("no stand-in of v0.7's section 17 is still in the atlas", () => {
    const left = STAND_INS.filter((id) => Object.hasOwn(SPRITES, id));
    expect(left).toEqual([]);
  });

  test("the 15 magic flowers are drawn, with a working look of two frames", () => {
    const flowers = Object.keys(SPRITES).filter((id) => id.startsWith("te.magic_flower."));
    expect(flowers).toHaveLength(15);
    for (const id of flowers) expect(SPRITES[id as keyof typeof SPRITES].frames, id).toBe(2);
  });
});

import { CHAR_GUIDE } from "@azalea/art";
import { content } from "@azalea/content";
import { describe, expect, test } from "vitest";
import { worldToPixel } from "./strips";
import { villagerAt, villagerCell, villagerLook } from "./villagers";

const at = (id: string, x: number, y: number, h = 18) => ({ id, x, y, h, facing: 0, action: 0 });

describe("villagers on screen", () => {
  test("every villager's look is a hair style and an outfit of the character guide", () => {
    for (const def of content.villagers) {
      const look = villagerLook(def.id);
      expect(CHAR_GUIDE.hairStyles[look.hair]).toBe(def.look.hair);
      expect(CHAR_GUIDE.outfits[look.outfit]).toBe(def.look.outfit);
    }
  });

  test("the cell to talk to is where the host looks for them", () => {
    expect(villagerCell({ x: 5.7, y: 6.2, h: 19 })).toEqual({ x: 5, y: 6, z: 9 });
  });

  test("a point on the sprite finds the villager, the one in front when two overlap", () => {
    const back = at("villager.fern", 5.5, 6.5);
    const front = at("villager.bram", 5.6, 6.9);
    const feet = worldToPixel(5.5, 6.5, 18);
    expect(villagerAt([back], feet.px, feet.py - 10)?.id).toBe("villager.fern");
    expect(villagerAt([back, front], feet.px, feet.py - 4)?.id).toBe("villager.bram");
    expect(villagerAt([back], feet.px + 20, feet.py - 10)).toBeNull();
    expect(villagerAt([back], feet.px, feet.py - 30)).toBeNull();
  });
});

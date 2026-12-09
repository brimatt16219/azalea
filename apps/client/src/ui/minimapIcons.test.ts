import { CHAR_GUIDE } from "@azalea/art";
import { content, type CreatureDef } from "@azalea/content";
import { FACINGS, codeOf } from "@azalea/protocol";
import { describe, expect, it } from "vitest";
import {
  FACE_CROP,
  MINIMAP_SIZES,
  bossRoles,
  creatureMark,
  defaultMinimapSize,
  faceFrames,
  facingStep,
  markFrame,
  minimapPx,
  placeIcon,
} from "./minimapIcons";

describe("minimap sizes (issue #249)", () => {
  it("draws 2, 3 or 4 pixels a cell, and nothing when hidden", () => {
    expect(MINIMAP_SIZES.map(minimapPx)).toEqual([2, 3, 4, 0]);
  });

  it("starts small on a narrow phone and medium elsewhere", () => {
    expect(defaultMinimapSize(360)).toBe("small");
    expect(defaultMinimapSize(1920)).toBe("medium");
  });

  it("fits a 360 wide screen at every size", () => {
    for (const size of MINIMAP_SIZES) expect((2 * 24 + 1) * minimapPx(size)).toBeLessThan(360);
  });
});

describe("faces", () => {
  it("cut the head out of a character frame", () => {
    expect(FACE_CROP.x + FACE_CROP.w).toBeLessThanOrEqual(16);
    expect(FACE_CROP.y + FACE_CROP.h).toBeLessThanOrEqual(24);
  });

  it("stack the body with its skin and eyes, the outfit and the hair, facing us", () => {
    const frames = faceFrames({ hair: 1, outfit: 2, skin: 3, eyes: 1 });
    expect(frames).toEqual([
      `${CHAR_GUIDE.body}.idle_down@s3e1#0`,
      `${CHAR_GUIDE.outfit}.idle_down@${CHAR_GUIDE.outfits[2]}#0`,
      `${CHAR_GUIDE.hair}.${CHAR_GUIDE.hairStyles[1]}.idle_down#0`,
    ]);
  });

  it("use the drawn body when no skin or eyes are chosen", () => {
    expect(faceFrames({ hair: 0, outfit: 0 })[0]).toBe(`${CHAR_GUIDE.body}.idle_down#0`);
  });
});

describe("creature marks", () => {
  const creatures: readonly CreatureDef[] = content.creatures;
  const roles = bossRoles(content.dungeons);
  const markOf = (id: string) =>
    creatureMark(
      creatures.find((def) => def.id === id),
      roles,
    );

  it("give each dungeon's mini-boss a crest and its Keeper a star", () => {
    expect(markOf("creature.great_puffbun")).toBe("keeper");
    expect(markOf("creature.old_prickle")).toBe("miniBoss");
    for (const dungeon of content.dungeons) {
      expect(markOf(dungeon.keeper)).toBe("keeper");
      expect(markOf(dungeon.miniBoss)).toBe("miniBoss");
    }
  });

  it("read a boss outside any dungeon by its def, and leave ordinary creatures off", () => {
    const gustling = creatures.find(
      (def) => def.behavior === "boss" && !roles.has(def.id) && def.tags.includes("mini_boss"),
    );
    if (gustling) expect(creatureMark(gustling, roles)).toBe("miniBoss");
    const plain = creatures.filter(
      (def) => def.behavior !== "boss" && !def.phases && !def.soothed && !roles.has(def.id),
    );
    expect(plain.length).toBeGreaterThan(0);
    for (const def of plain) expect(creatureMark(def, roles)).toBeNull();
    expect(creatureMark(undefined, roles)).toBeNull();
  });

  it("name a frame of the mark sprite, a soothed Keeper as a friend", () => {
    expect(markFrame("miniBoss")).toBe("ui.minimap_mark#0");
    expect(markFrame("keeper")).toBe("ui.minimap_mark#1");
    expect(markFrame("friend")).toBe("ui.minimap_mark#2");
  });
});

describe("placing icons", () => {
  it("leaves an icon inside the round where it is", () => {
    expect(placeIcon(3, -4, 24, 3, true)).toEqual({ x: 3, y: -4, clamped: false });
  });

  it("pulls one past the edge in to the rim along the same line", () => {
    const spot = placeIcon(60, 0, 24, 3, true);
    expect(spot).toEqual({ x: 21, y: 0, clamped: true });
    const far = placeIcon(-30, -40, 24, 4, true);
    expect(far?.clamped).toBe(true);
    expect(Math.hypot(far?.x ?? 0, far?.y ?? 0)).toBeCloseTo(20);
    expect((far?.x ?? 0) / (far?.y ?? 1)).toBeCloseTo(30 / 40);
  });

  it("leaves off what does not clamp once it is past the edge", () => {
    expect(placeIcon(30, 0, 24, 3, false)).toBeNull();
    // Inside the round but in the rim band, it stays where it is.
    expect(placeIcon(23, 0, 24, 3, false)).toEqual({ x: 23, y: 0, clamped: false });
  });
});

describe("facing", () => {
  it("points north up", () => {
    expect(facingStep(codeOf(FACINGS, "up"))).toEqual([0, -1]);
    expect(facingStep(codeOf(FACINGS, "down"))).toEqual([0, 1]);
    expect(facingStep(codeOf(FACINGS, "left"))).toEqual([-1, 0]);
    expect(facingStep(codeOf(FACINGS, "right"))).toEqual([1, 0]);
  });
});

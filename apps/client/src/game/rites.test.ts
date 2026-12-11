import { riteDef } from "@azalea/content";
import { describe, expect, test } from "vitest";
import { riteStatus, stoneOf } from "./rites";

const AT = { x: 10, y: 10, z: 9 };

/** A world of the stones of one rite, less the first `less`. */
function laidOf(id: string, less = 0) {
  const rite = riteDef(id);
  if (!rite) throw new Error(id);
  const cells = new Map(
    rite.stones.slice(less).map((one) => [`${AT.x + one.dx},${AT.y + one.dy}`, one.stone]),
  );
  return (x: number, y: number) => cells.get(`${x},${y}`) ?? null;
}

describe("a Master Stone's rite (D-354)", () => {
  test("the largest rite that stands is found, with nothing missing", () => {
    const status = riteStatus(AT, laidOf("rite.mending"));
    expect(status.standing?.id).toBe("rite.mending");
    expect(status.missing).toEqual([]);
  });

  test("short a stone, the rite most nearly laid shows what it lacks", () => {
    const status = riteStatus(AT, laidOf("rite.kiln_heart", 1));
    expect(status.standing).toBeNull();
    expect(status.near.id).toBe("rite.kiln_heart");
    expect(status.missing).toHaveLength(1);
  });

  test("with no stones, the smallest rite is the first step", () => {
    const status = riteStatus(AT, () => null);
    expect(status.standing).toBeNull();
    expect(status.near.stones.length).toBe(4);
  });

  test("a block's tags say which stone it is", () => {
    expect(stoneOf(["stone", "ritual_stone", "ritual_stone_fire"])).toBe("fire");
    expect(stoneOf(["stone"])).toBeNull();
  });
});

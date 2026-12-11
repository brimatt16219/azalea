import { describe, expect, test } from "vitest";
import { phaseOf } from "./creatures";
import { leaveSprite, phaseSprite, sootheSprite, spawnSprite, windupSprite } from "./creatureFx";

describe("creature moments (row 2, D-338)", () => {
  test("a wind-up shows the loop of its kind of attack", () => {
    expect(windupSprite("ring")).toBe("fx.creature.gather");
    expect(windupSprite("fan")).toBe("fx.creature.aim");
    expect(windupSprite("slam")).toBe("fx.creature.stomp");
    expect(windupSprite("wingbeat")).toBe("fx.creature.flap");
  });

  test("a boss soothed shows its own set piece, any other creature the soft burst", () => {
    expect(sootheSprite("creature.old_prickle")).toBe("fx.boss.calm_old_prickle");
    expect(sootheSprite("creature.squall_matron")).toBe("fx.boss.calm_squall_matron");
    expect(sootheSprite("creature.puffbun")).toBe("fx.creature.soothe");
  });

  test("arriving, going and a change of phase", () => {
    expect(spawnSprite("creature.puffbun")).toBe("fx.creature.spawn");
    expect(leaveSprite("creature.puffbun")).toBe("fx.creature.spawn");
    expect(phaseSprite("creature.old_prickle")).toBe("fx.boss.phase");
  });
});

test("a boss's phase only grows as its health falls past each start", () => {
  const phases = [{ below: 1 }, { below: 0.6 }, { below: 0.3 }];
  expect(phaseOf(phases, 255)).toBe(0);
  expect(phaseOf(phases, 254)).toBe(1);
  expect(phaseOf(phases, 150)).toBe(2);
  expect(phaseOf(phases, 70)).toBe(3);
});

import { describe, expect, test } from "vitest";
import { GolemWalks, crittersOf } from "./critters";

/** Golems and familiars drawn with the critters (v0.9, 11.1, D-365). */
describe("golems and familiars on screen", () => {
  const golem = {
    id: "golem.1",
    by: "a",
    body: "clay",
    job: "harvest",
    power: "nectar",
    zoneId: "home",
    bench: { x: 1, y: 1, z: 9 },
    flags: [],
    take: [],
    put: [],
    carry: [null, null],
    x: 4.5,
    y: 1.5,
    h: 18,
    steps: 0,
  };

  test("a golem walks from where it was drawn to where it goes, over the ticks it was told", () => {
    const walks = new GolemWalks();
    const first = walks.critters([golem], "home", 0, 0);
    expect(first[0]).toMatchObject({ id: "golem:golem.1", x: 4.5, y: 1.5 });
    const told = [{ ...golem, x: 8.5, arrive: 20 }];
    expect(walks.critters(told, "home", 100, 100)[0]?.x).toBeCloseTo(4.5);
    expect(walks.critters(told, "home", 100, 600)[0]?.x).toBeCloseTo(6.5);
    expect(walks.critters(told, "home", 100, 2000)[0]?.x).toBeCloseTo(8.5);
    // Another zone's golem is not drawn here.
    expect(walks.critters(told, "zone.other", 100, 2000)).toEqual([]);
  });

  test("a familiar floats at its character's shoulder", () => {
    const player = { profileId: "a", x: 5, y: 5, h: 18, familiar: "familiar.owl" } as never;
    const out = crittersOf([], [player]);
    expect(out.find((one) => one.id === "familiar:a")?.sprite).toBe("creature.mirror_owl@spirit");
  });
});

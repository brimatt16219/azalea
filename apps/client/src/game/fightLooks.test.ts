import { ATTACK_PATTERNS, content } from "@azalea/content";
import { CREATURE_ACTIONS, codeOf } from "@azalea/protocol";
import { describe, expect, test } from "vitest";
import {
  WEAPON_SHOW_MS,
  barFill,
  lastingLook,
  orbitSpots,
  turretRecoil,
  weaponPose,
  burstScale,
  calmSpots,
  creaturePose,
  hitColor,
  hitText,
  lungeReach,
  numberRise,
  rollPuffs,
  shotFlightMs,
  slashLook,
  swingKind,
  telegraphShare,
} from "./fightLooks";

const action = (name: (typeof CREATURE_ACTIONS)[number]) => codeOf(CREATURE_ACTIONS, name);

/** How a fight looks (docs/25-milestone-v0.4-spec.md, 11.1, D-116). */
describe("fight looks", () => {
  test("a walk hops off the ground and never sinks into it", () => {
    const lifts = Array.from(
      { length: 32 },
      (_, i) => creaturePose(action("walk"), i * 10, 0).lift,
    );
    expect(Math.min(...lifts)).toBe(0);
    expect(Math.max(...lifts)).toBe(2);
  });

  test("a wind-up squashes, a dizzy creature wobbles, a resting one stands", () => {
    const squashes = Array.from({ length: 14 }, (_, i) =>
      creaturePose(action("windup"), i * 10, 0),
    );
    expect(squashes.some((pose) => pose.scaleY < 1 && pose.scaleX > 1)).toBe(true);
    const wobble = creaturePose(action("dizzy"), 150, 0);
    expect(Math.abs(wobble.angle)).toBeGreaterThan(0);
    expect(creaturePose(action("idle"), 0, 0)).toMatchObject({ lift: 0, angle: 0, scaleX: 1 });
  });

  test("a hit's number rises, fades, and is gone after 800 ms", () => {
    expect(numberRise(0)).toEqual({ rise: 0, alpha: 1 });
    const late = numberRise(700);
    expect(late?.rise).toBeGreaterThan(0);
    expect(late?.alpha).toBeLessThan(1);
    expect(numberRise(800)).toBeNull();
    expect(hitText(7, false)).toBe("7");
    expect(hitText(20, true)).toBe("+20");
  });

  test("heals are green, hits on a friend are warm, a crit is the brightest glow", () => {
    expect(hitColor(true, false, true)).toBe("grass_4");
    expect(hitColor(false, false, true)).toBe("warm_3");
    expect(hitColor(false, true, false)).toBe("glow_1");
    expect(hitColor(false, false, false)).toBe("glow_2");
  });

  test("a wind-up's ring fills in as the attack comes, and a bar is never empty while alive", () => {
    expect(telegraphShare(0, 0, 1000)).toBe(0);
    expect(telegraphShare(500, 0, 1000)).toBe(0.5);
    expect(telegraphShare(2000, 0, 1000)).toBe(1);
    expect(telegraphShare(10, 10, 10)).toBe(1);
    expect(barFill(255, 12)).toBe(12);
    expect(barFill(1, 12)).toBe(1);
    expect(barFill(0, 12)).toBe(0);
  });

  test("a soothed Keeper stands calm at her spawn, and nothing else does", () => {
    const view = {
      zoneId: "zone.meadow_shelf",
      dungeon: "dungeon.hollow_burrow",
      keys: {},
      keeperKey: false,
      cleared: [],
      solved: [],
      murals: [],
      soothed: [] as string[],
      visited: [],
      mapFound: false,
    };
    expect(calmSpots(null)).toEqual([]);
    expect(calmSpots(view)).toEqual([]);
    const spots = calmSpots({ ...view, soothed: ["creature.great_puffbun"] });
    expect(spots).toHaveLength(1);
    expect(spots[0]?.def).toBe("creature.great_puffbun");
    // She lives on the last floor, the vault (floors are 60 tiles wide, D-109).
    expect(spots[0]?.x).toBeGreaterThanOrEqual(180);
  });

  test("a swing turns toward its target in eight ways with quarter turns only", () => {
    expect(slashLook(1, 0)).toEqual({ sprite: "fx.slash", turns: 0 });
    expect(slashLook(1, 1)).toEqual({ sprite: "fx.slash_diag", turns: 0 });
    expect(slashLook(0, 1)).toEqual({ sprite: "fx.slash", turns: 1 });
    expect(slashLook(-1, 1)).toEqual({ sprite: "fx.slash_diag", turns: 1 });
    expect(slashLook(-1, 0)).toEqual({ sprite: "fx.slash", turns: 2 });
    expect(slashLook(0, -1)).toEqual({ sprite: "fx.slash", turns: 3 });
    expect(slashLook(1, -1)).toEqual({ sprite: "fx.slash_diag", turns: 3 });
    expect(slashLook(0, 0)).toEqual({ sprite: "fx.slash", turns: 0 });
  });

  test("each attack pattern has the look that fits it", () => {
    expect(swingKind("slash")).toBe("slash");
    expect(swingKind("thrust")).toBe("slash");
    expect(swingKind("shot")).toBe("shot");
    expect(swingKind("boomerang")).toBe("shot");
    expect(swingKind("zone")).toBe("burst");
    expect(swingKind("orbit")).toBeNull();
    expect(swingKind("heal")).toBeNull();
  });

  test("shots fly quickly, a roll leaves a trail of puffs, a burst grows by whole steps", () => {
    expect(shotFlightMs(0)).toBe(60);
    expect(shotFlightMs(8)).toBe(500);
    expect(rollPuffs(250)).toEqual([0, 70, 140, 210]);
    expect(burstScale(0.4)).toBe(1);
    expect(burstScale(2.6)).toBe(3);
  });

  test("a creature lunges out toward its attack and comes back", () => {
    expect(lungeReach(-1)).toBe(0);
    expect(lungeReach(90)).toBe(5);
    expect(lungeReach(180)).toBe(0);
  });
});

describe("weapons in hand and what stays (issues #170 and #181)", () => {
  test("every attack pattern, and so every weapon, has something to draw", () => {
    for (const pattern of ATTACK_PATTERNS) {
      const drawn =
        swingKind(pattern) !== null || lastingLook(pattern) !== null || pattern === "heal";
      expect(drawn, pattern).toBe(true);
    }
    // And every weapon shows itself in hand when it fires.
    for (const weapon of content.weapons) {
      expect(["sword", "dagger", "bow", "staff"]).toContain(weapon.class);
    }
  });

  test("a weapon is moved, not turned, for its class, and put away after its moment", () => {
    const mid = WEAPON_SHOW_MS / 2;
    // A sword sweeps across the way it faces: start and end are on either side.
    const start = weaponPose("sword", 1, 0, 0);
    const end = weaponPose("sword", 1, 0, WEAPON_SHOW_MS - 1);
    expect(start && end && Math.sign(start.y) !== Math.sign(end.y)).toBe(true);
    // A dagger jabs out and back.
    expect(weaponPose("dagger", 0, 1, mid)?.y).toBeGreaterThan(
      weaponPose("dagger", 0, 1, 0)?.y ?? 0,
    );
    // A staff lifts as it casts.
    expect(weaponPose("staff", 1, 0, mid)?.y).toBeLessThan(0);
    // A bow faces where it aims, flipped to the left.
    expect(weaponPose("bow", -1, 0, 0)).toMatchObject({ x: -8, flip: true });
    expect(weaponPose("sword", 1, 0, WEAPON_SHOW_MS)).toBeNull();
    // Less motion: held still in front.
    expect(weaponPose("sword", 1, 0, 0, true)).toEqual(weaponPose("sword", 1, 0, mid, true));
  });

  test("leaves of an orbit spread evenly and turn, unless motion is cut", () => {
    const spots = orbitSpots(4, 16, 0);
    expect(spots).toEqual([
      { x: 16, y: 0 },
      { x: 0, y: 16 },
      { x: -16, y: 0 },
      { x: 0, y: -16 },
    ]);
    expect(orbitSpots(4, 16, 300)).not.toEqual(spots);
    expect(orbitSpots(4, 16, 300, true)).toEqual(spots);
  });

  test("a summoned flower opens up as it shoots, sinks back, then settles (issue #242)", () => {
    expect(turretRecoil(10)).toBeGreaterThan(1);
    expect(turretRecoil(120)).toBeLessThan(1);
    expect(turretRecoil(400)).toBe(1);
    // Never shot yet, and still for less motion.
    expect(turretRecoil(-5)).toBe(1);
    expect(turretRecoil(10, true)).toBe(1);
  });
});

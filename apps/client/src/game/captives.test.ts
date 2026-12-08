import { describe, expect, test } from "vitest";
import { captiveSpots } from "./captives";

describe("trapped villagers on screen (D-152)", () => {
  const view = { dungeon: "dungeon.sealed_vault" } as Parameters<typeof captiveSpots>[0];

  test("Fennick dozes in the Sealed Vault until freed", () => {
    const spots = captiveSpots(view, []);
    expect(spots.map((one) => one.villager)).toEqual(["villager.fennick"]);
    expect(captiveSpots(view, ["freed.villager.fennick"])).toEqual([]);
  });

  test("no dungeon, nobody to draw", () => {
    expect(captiveSpots(null, [])).toEqual([]);
  });
});

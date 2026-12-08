import { HOME_ZONE } from "@azalea/content";
import { describe, expect, test } from "vitest";
import { buriedSpots, digCell } from "./treasure";

describe("buried chests on screen (D-186)", () => {
  const sky = (treasure: [number, number] | null) =>
    ({
      region: "region.trade_winds",
      drifting: [],
      islands: [{ id: "island.ancient_ruins", treasure }],
    }) as unknown as Parameters<typeof buriedSpots>[0];

  test("an island's mark shows on its own zone only", () => {
    expect(buriedSpots(sky([9, 27]), "zone.ancient_ruins", null)).toEqual([[9, 27]]);
    expect(buriedSpots(sky(null), "zone.ancient_ruins", null)).toEqual([]);
    expect(buriedSpots(sky([9, 27]), "zone.dune_atoll", null)).toEqual([]);
  });

  test("Fennick's mark shows at home", () => {
    expect(buriedSpots(sky(null), HOME_ZONE, [3, -4])).toEqual([[3, -4]]);
    expect(digCell("3,-4")).toEqual([3, -4]);
    expect(digCell("nope")).toBe(null);
  });
});

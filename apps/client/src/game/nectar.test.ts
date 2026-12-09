import { balance } from "@azalea/content";
import type { PublicTileEntity } from "@azalea/protocol";
import { describe, expect, test } from "vitest";
import { lookups } from "../net/WorldMirror";
import { lightOf } from "./lighting";
import {
  BREATH_MS,
  SPARK_EVERY_MS,
  bindReject,
  breathAt,
  clearLine,
  crowdOf,
  flowerSparkDue,
  flowerSparkOf,
  moteAlong,
  motesOf,
  nectarLinks,
  nectarPieces,
  nectarSourceOf,
  nectarWorking,
  networkHeld,
  storedAt,
} from "./nectar";
import { networkOf, pieceShare } from "./wires";

const defOf = (id: string) => lookups.tileEntityDef(id);
const at = (
  def: string,
  x: number,
  y: number,
  state: PublicTileEntity["state"] = {},
): PublicTileEntity => ({ def, x, y, z: 9, state });
const nothingSolid = () => false;

describe("the bindings on screen (v0.7, row 4, D-234)", () => {
  test("a flower binds to the nearest spreader or pool within 6, and Nectar flows by what it gives", () => {
    const pieces = nectarPieces(
      [
        at("te.dayblossom", 0, 0, { nectar: { share: 1, gives: 2 } }),
        at("te.stone_pool", 3, 0, { nectar: { share: 1 } }),
        at("te.copper_spreader", 5, 0, { nectar: { share: 1 }, bound: { x: 3, y: 0, z: 9 } }),
        // Too far from anything: no binding.
        at("te.dayblossom", 30, 0, { nectar: { share: 1, gives: 2 } }),
        // A flower that uses Nectar draws from the pool, waiting.
        at("te.watering_lotus", 3, 2, { nectar: { share: 0 } }),
      ],
      defOf,
    );
    const links = nectarLinks(pieces);
    expect(links).toHaveLength(3);
    expect(links).toContainEqual({
      from: { x: 0, y: 0, z: 9 },
      to: { x: 3, y: 0, z: 9 },
      kind: "flower",
      flow: 0.5,
    });
    expect(links).toContainEqual({
      from: { x: 5, y: 0, z: 9 },
      to: { x: 3, y: 0, z: 9 },
      kind: "spreader",
      flow: 1,
    });
    // Into the lotus, from the pool, with nothing flowing.
    expect(links).toContainEqual({
      from: { x: 3, y: 0, z: 9 },
      to: { x: 3, y: 2, z: 9 },
      kind: "flower",
      flow: 0,
    });
  });

  test("motes: more and faster with the flow, a few slow grey ones with none", () => {
    expect(motesOf(0)).toEqual({ count: 1, speed: 0.5, grey: true });
    expect(motesOf(1).count).toBe(4);
    expect(motesOf(1).speed).toBeGreaterThan(motesOf(0.25).speed);
    const link = { from: { x: 0, y: 0, z: 9 }, to: { x: 4, y: 0, z: 9 } };
    const one = moteAlong(link, 0, 2, 3, 0);
    const two = moteAlong(link, 1, 2, 3, 0);
    expect(Math.abs(two - one)).toBeCloseTo(0.5, 5);
    // A second later it has moved on 3 tiles of 4.
    const later = moteAlong(link, 0, 2, 3, 1000);
    expect((later - one + 1) % 1).toBeCloseTo(0.75, 5);
  });
});

describe("a pool's fill and the network's Nectar (D-251)", () => {
  test("a store fills on from the tick it was read at, never past full", () => {
    const store = { stored: 100, rate: 2, at: 1000 };
    expect(storedAt(store, 10_000, 1000, 20)).toBe(100);
    expect(storedAt(store, 10_000, 1200, 20)).toBe(120);
    expect(storedAt(store, 110, 2000, 20)).toBe(110);
    expect(storedAt({ stored: 50, rate: -5, at: 0 }, 100, 400, 20)).toBe(0);
    expect(storedAt({ stored: 50, rate: 0 }, 100, 400, 20)).toBe(50);
  });

  test("what a network holds counts its pools and generating flowers, and the Runic Table finds its pool", () => {
    const pieces = nectarPieces(
      [
        at("te.dayblossom", 0, 0, { store: { stored: 500, rate: 0 } }),
        at("te.stone_pool", 3, 0, { store: { stored: 2000, rate: 0 } }),
        at("te.stone_pool", 40, 0, { store: { stored: 9, rate: 0 } }),
      ],
      defOf,
    );
    expect(networkHeld(pieces, { x: 3, y: 0, z: 9 }, 0, 20)).toEqual({
      held: 2500,
      capacity: balance.nectar.pool.stone + balance.nectar.flowerStore,
    });
    expect(nectarSourceOf(pieces, { x: 5, y: 1, z: 9 })).toEqual({ x: 3, y: 0, z: 9 });
    expect(nectarSourceOf(pieces, { x: 40, y: 0, z: 9 })).toEqual({ x: 40, y: 0, z: 9 });
    expect(nectarSourceOf(pieces, { x: 20, y: 0, z: 9 })).toBeNull();
  });
});

describe("crowding, binding and working (D-234)", () => {
  test("crowding counts flowers of the same kind within 2 tiles, itself included", () => {
    const pieces = nectarPieces(
      [
        at("te.dayblossom", 0, 0),
        at("te.dayblossom", 2, 2),
        at("te.dayblossom", 3, 0),
        at("te.nightshade_lily", 1, 0),
      ],
      defOf,
    );
    const first = pieces.find((one) => one.cell.x === 0);
    expect(first && crowdOf(pieces, first)).toBe(2);
  });

  test("the wand's checks are the host's: a spreader, a target that is not a generator, its span, a clear line", () => {
    const [spreader, flower, pool] = nectarPieces(
      [at("te.copper_spreader", 0, 0), at("te.stone_pool", 5, 0), at("te.dayblossom", 0, 3)],
      defOf,
    ).sort((a, b) => a.cell.x - b.cell.x || a.cell.y - b.cell.y);
    expect(bindReject(spreader, flower, nothingSolid)).toBe("wrong_target");
    expect(bindReject(pool, spreader, nothingSolid)).toBe("wrong_target");
    expect(bindReject(spreader, pool, nothingSolid)).toBeNull();
    expect(bindReject(spreader, pool, (x) => x === 2)).toBe("no_line");
    const far = nectarPieces([at("te.stone_pool", 13, 0)], defOf)[0];
    expect(bindReject(spreader, far, nothingSolid)).toBe("too_far");
    expect(clearLine({ x: 0, y: 0, z: 9 }, { x: 1, y: 0, z: 9 }, () => true)).toBe(true);
  });

  test("a magic piece lights only while it works, and the overlay counts Nectar", () => {
    const blossom = defOf("te.dayblossom");
    const pool = defOf("te.stone_pool");
    expect(nectarWorking(blossom, { nectar: { share: 0, gives: 0 } })).toBe(false);
    expect(nectarWorking(blossom, { nectar: { share: 1, gives: 2 } })).toBe(true);
    expect(nectarWorking(pool, { nectar: { share: 0 }, store: { stored: 5, rate: 0 } })).toBe(true);
    expect(blossom && lightOf(blossom, { nectar: { share: 0, gives: 0 } })).toBeNull();
    expect(blossom && lightOf(blossom, { nectar: { share: 1, gives: 2 } })?.color).toBe("glow");
    // The apothecary is not on the network: always lit.
    const apothecary = defOf("te.petal_apothecary");
    expect(apothecary && lightOf(apothecary, {})?.color).toBe("petal");
    expect(networkOf(pool)).toBe("nectar");
    expect(pieceShare({ nectar: { share: 0, gives: 0 }, store: { stored: 9, rate: 0 } })).toBe(0);
    expect(pieceShare({ nectar: { share: 0 }, store: { stored: 9, rate: 0 } })).toBe(1);
    expect(pieceShare({ nectar: { share: 0.5 } })).toBe(0.5);
  });

  test("light breathes over 3 s out of step with its neighbors; sparks are spread out", () => {
    const cell = { x: 4, y: 7, z: 9 };
    const values = [0, 750, 1500, 2250].map((t) => breathAt(t, cell));
    expect(Math.max(...values) - Math.min(...values)).toBeGreaterThan(0.5);
    expect(breathAt(123, cell)).toBeCloseTo(breathAt(123 + BREATH_MS, cell), 5);
    expect(breathAt(0, cell)).not.toBeCloseTo(breathAt(0, { x: 5, y: 7, z: 9 }), 3);
    let fires = 0;
    for (let t = 0; t < SPARK_EVERY_MS * 10; t += 100) if (flowerSparkDue(7, t, t + 100)) fires++;
    expect(fires).toBe(10);
    expect(flowerSparkOf(defOf("te.dayblossom"))?.motion).toBe("rise");
    expect(flowerSparkOf(defOf("te.watering_lotus"))?.motion).toBe("arc");
    expect(flowerSparkOf(defOf("te.stone_pool"))).toBeNull();
  });
});

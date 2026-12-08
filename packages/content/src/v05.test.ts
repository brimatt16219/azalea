import { describe, expect, test } from "vitest";
import { balance } from "./balance";
import { content } from "./index";
import { checkReachability } from "./reachability";
import {
  CART_KINDS,
  TRACK_SHAPES,
  type QuestDef,
  type SkyRegionDef,
  type TileEntityDef,
} from "./schema";

const te = (id: string): TileEntityDef | undefined =>
  (content.tileEntities as readonly TileEntityDef[]).find((one) => one.id === id);
const node = (id: string) => te(id)?.components.find((c) => c.kind === "networkNode");

describe("v0.5 stage A content, Torque (docs/26-milestone-v0.5-spec.md, 5.2, D-154)", () => {
  test("sources, conduits, the flywheel and machines are nodes of one network", () => {
    expect(node("te.hand_crank")).toMatchObject({
      network: "network.torque",
      role: "producer",
      rate: balance.torque.source.crank,
      drive: "crank",
    });
    expect(node("te.windmill_bearing")).toMatchObject({ role: "producer", drive: "sails" });
    expect(node("te.waterwheel")).toMatchObject({ role: "producer", drive: "water" });
    expect(node("te.shaft")).toMatchObject({ role: "conduit" });
    expect(node("te.gearbox")).toMatchObject({ role: "conduit" });
    expect(node("te.flywheel")).toMatchObject({ role: "storage", capacity: 2400 });
    for (const [id, tu] of [
      ["te.auto_sieve", 8],
      ["te.auto_hammer", 8],
      ["te.press", 16],
      ["te.crusher", 16],
      ["te.saw", 8],
      ["te.fan", 4],
    ] as const) {
      expect(node(id), id).toMatchObject({ role: "consumer", rate: tu });
      expect(te(id)?.components[0], id).toMatchObject({ kind: "processor", auto: {} });
    }
  });

  test("belts, funnels and splitters face the way they were placed", () => {
    for (const id of ["te.belt", "te.funnel", "te.splitter"]) {
      expect(te(id)?.faces, id).toBe(true);
      expect(Object.keys(te(id)?.looks ?? {}).sort(), id).toEqual(["e", "n", "s", "w"]);
    }
  });

  test("the auto-sieve uses the sieve's own tables, and every Torque piece can be made", () => {
    expect(te("te.auto_sieve")?.components[0]).toMatchObject({ station: "station.sieve" });
    const found = checkReachability(content);
    const torque = content.items.filter((item) => item.tags.includes("torque"));
    expect(torque.length).toBe(17);
    for (const item of torque) expect(found.unreachableItems, item.id).not.toContain(item.id);
  });

  test("Ember arrives once a machine on Torque has run, with a four step chapter", () => {
    const ember = content.villagers.find((one) => one.id === "villager.ember");
    expect(ember?.arrival).toEqual([{ flag: "bloom.2" }, { count: "torque_runs", atLeast: 1 }]);
    const steps = content.chainSteps.filter((step) => step.villager === "villager.ember");
    expect(steps).toHaveLength(4);
    expect(content.weapons.find((one) => one.id === "weapon.spanner")?.villager).toBe(
      "villager.ember",
    );
  });

  test("the Wind chapter opens with the second Blooming", () => {
    const wind = (content.quests as readonly QuestDef[]).filter(
      (quest) => quest.tab === "gale" && quest.chapter === "wind",
    );
    expect(wind.map((quest) => quest.chapter)).toEqual(Array(6).fill("wind"));
    for (const quest of wind) expect(quest.opensWith).toBe("bloom.2");
  });
});

describe("v0.5 stage B content, Works and Rails (5.3, 5.4, 5.8, D-157)", () => {
  const items = content.items as readonly { id: string; use?: { kind: string } }[];

  test("every shape of track is a piece laid with a facing, walked over", () => {
    for (const shape of TRACK_SHAPES) {
      const piece = te(`te.track_${shape}`);
      expect(piece?.components).toContainEqual({ kind: "track", shape });
      expect(piece?.faces).toBe(true);
      expect(piece?.blocksMovement).toBe(false);
      expect(items.some((item) => item.id === `item.track_${shape}`)).toBe(true);
    }
  });

  test("the three bases draw Torque while they move, and a winder winds from it", () => {
    for (const base of ["bearing", "piston", "pulley"] as const) {
      expect(te(`te.${base}`)?.components).toContainEqual({ kind: "contraption", base });
      expect(node(`te.${base}`)).toMatchObject({ role: "consumer", rate: balance.contraptions.tu });
    }
    expect(node("te.winder")).toMatchObject({ role: "consumer", rate: balance.carts.winderTu });
  });

  test("each cart is an item that sets one on track, and all of it is reachable", () => {
    for (const cart of CART_KINDS) {
      expect(items.find((item) => item.id === `item.${cart}_cart`)?.use?.kind).toBe("cart");
    }
    const reach = checkReachability(content);
    const works = items.filter((item) => item.id.match(/track_|_cart$|glue|piston|pulley|winder/));
    for (const item of works) expect(reach.unreachableItems).not.toContain(item.id);
  });

  test("the Works chapter opens with the second Blooming", () => {
    const works = (content.quests as readonly QuestDef[]).filter(
      (quest) => quest.chapter === "works",
    );
    expect(works).toHaveLength(7);
    for (const quest of works) expect(quest.opensWith).toBe("bloom.2");
  });
});

describe("v0.5 stage C content, Skyward (5.5, 5.7, 5.8, D-162)", () => {
  const regions: readonly SkyRegionDef[] = content.regions;
  const items = content.items as readonly { id: string; use?: { kind: string } }[];
  const region = (id: string) => regions.find((one) => one.id === id);

  test("home skies and three regions around it, each next to the other two", () => {
    expect(regions.map((one) => one.id)).toEqual([
      "region.home_skies",
      "region.trade_winds",
      "region.shallows",
      "region.storm_belt",
    ]);
    for (const one of regions) {
      expect(one.neighbors).toHaveLength(3);
      expect(one.neighbors).not.toContain(one.id);
    }
    // Only a sailing island breaks through the Storm Belt (call 11).
    expect(regions.filter((one) => one.storms).map((one) => one.id)).toEqual(["region.storm_belt"]);
  });

  test("a voyage from home to any region is 20 to 60 seconds long", () => {
    const home = region("region.home_skies");
    const [least, most] = balance.sky.voyageSec;
    for (const one of regions) {
      if (!home || one === home) continue;
      const distance = Math.hypot(one.chart[0] - home.chart[0], one.chart[1] - home.chart[1]);
      const sec = distance * balance.sky.voyageSecPerChart;
      expect(sec).toBeGreaterThanOrEqual(least);
      expect(sec).toBeLessThanOrEqual(most);
    }
  });

  test("four kinds of drifting island, and a chance by wind that is nothing when calm", () => {
    expect(content.driftKinds.map((one) => one.id)).toEqual([
      "drift.grove",
      "drift.outcrop",
      "drift.greenhouse",
      "drift.caravan",
    ]);
    expect(balance.sky.driftChance).toEqual({ calm: 0, breeze: 0.1, windy: 0.3, gale: 0.4 });
    expect(balance.sky.driftDays).toEqual([2, 4]);
  });

  test("the dock carries four, and the dock, boat and hook are reachable", () => {
    expect(te("te.sky_dock")?.components).toContainEqual({ kind: "dock", riders: 4 });
    expect(items.find((item) => item.id === "item.sky_boat")?.use).toEqual({ kind: "boat" });
    expect(items.find((item) => item.id === "item.grappling_hook")?.use).toEqual({
      kind: "grapple",
      range: 8,
    });
    const reach = checkReachability(content);
    for (const id of ["item.sky_dock", "item.sky_boat", "item.grappling_hook"]) {
      expect(reach.unreachableItems).not.toContain(id);
    }
  });

  test("Atlas comes once an island is found, and the Skyward chapter opens with the second Blooming", () => {
    const atlas = content.villagers.find((one) => one.id === "villager.atlas");
    expect(atlas?.arrival).toContainEqual({ count: "islands_found", atLeast: 1 });
    const skyward = (content.quests as readonly QuestDef[]).filter(
      (quest) => quest.chapter === "skyward",
    );
    expect(skyward).toHaveLength(6);
    for (const quest of skyward) expect(quest.opensWith).toBe("bloom.2");
  });
});

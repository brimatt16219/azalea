import { describe, expect, test } from "vitest";
import { balance } from "./balance";
import { content } from "./index";
import { checkReachability } from "./reachability";
import type { QuestDef, TileEntityDef } from "./schema";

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
    const wind = (content.quests as readonly QuestDef[]).filter((quest) => quest.tab === "gale");
    expect(wind.map((quest) => quest.chapter)).toEqual(Array(6).fill("wind"));
    for (const quest of wind) expect(quest.opensWith).toBe("bloom.2");
  });
});

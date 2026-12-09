import { describe, expect, test } from "vitest";
import { balance } from "./balance";
import { content } from "./index";
import type { ItemDef, QuestDef, TileEntityDef, VillagerDef } from "./schema";

const te = (id: string): TileEntityDef | undefined =>
  (content.tileEntities as readonly TileEntityDef[]).find((one) => one.id === id);
const nodes = (id: string) => te(id)?.components.filter((c) => c.kind === "networkNode") ?? [];
const spark = (id: string) => nodes(id).find((one) => one.network === "network.spark");
const item = (id: string): ItemDef | undefined =>
  (content.items as readonly ItemDef[]).find((one) => one.id === id);

describe("v0.6 stage A content, Spark (docs/27-milestone-v0.6-spec.md, 5.2, D-205)", () => {
  test("generators give the spec's Spark, and a dynamo is a Torque sink too", () => {
    expect(spark("te.dynamo")).toMatchObject({ role: "producer", rate: 32, drive: "torque" });
    expect(nodes("te.dynamo")[0]).toMatchObject({
      network: "network.torque",
      role: "consumer",
      rate: 16,
    });
    expect(spark("te.stirling")).toMatchObject({ role: "producer", rate: 40, drive: "fuel" });
    expect(spark("te.solar_panel")).toMatchObject({ role: "producer", rate: 16, drive: "sun" });
  });

  test("cables and connectors carry their tier, and connectors reach their span", () => {
    const tiers = [
      ["copper", 1, 12],
      ["iron", 2, 16],
      ["skysilver", 3, 24],
    ] as const;
    for (const [metal, tier, span] of tiers) {
      expect(spark(`te.${metal}_cable`)).toMatchObject({ role: "conduit", tier });
      expect(te(`te.${metal}_cable`)?.blocksMovement).toBe(false);
      expect(spark(`te.${metal}_connector`)).toMatchObject({ role: "conduit", tier, span });
      expect(item(`item.${metal}_spool`)?.use).toEqual({ kind: "spool", tier });
    }
    expect(balance.spark.tierCap).toEqual([256, 1024, 4096]);
  });

  test("transformers join two tiers and capacitors hold the spec's sizes", () => {
    expect(spark("te.transformer_low")).toMatchObject({ joins: [1, 2] });
    expect(spark("te.transformer_high")).toMatchObject({ joins: [2, 3] });
    expect(spark("te.copper_capacitor")).toMatchObject({ role: "storage", capacity: 20_000 });
    expect(spark("te.iron_capacitor")).toMatchObject({ capacity: 80_000 });
    expect(spark("te.skysilver_capacitor")).toMatchObject({ capacity: 320_000 });
  });

  test("steel and conductive alloy can be folded by hand before any machine (D-210)", () => {
    const byHand = content.recipes.filter(
      (one) =>
        one.station === "station.anvil" &&
        one.outputs.some(
          (out) => out.item === "item.steel_ingot" || out.item === "item.conductive_alloy",
        ),
    );
    expect(byHand).toHaveLength(2);
  });

  test("Volt arrives after the third Blooming once a Spark generator has run", () => {
    const volt = (content.villagers as readonly VillagerDef[]).find(
      (v) => v.id === "villager.volt",
    );
    expect(volt?.arrival).toEqual([{ flag: "bloom.3" }, { count: "spark_runs", atLeast: 1 }]);
    expect(volt?.weapon).toBe("weapon.arc_rod");
    const steps = content.chainSteps.filter((one) => one.villager === "villager.volt");
    expect(steps.map((one) => one.step)).toEqual([1, 2, 3, 4]);
    expect(steps[3]?.rewards.items).toEqual([{ item: "item.tender_schematic", count: 1 }]);
  });

  test("the Canopy tab's Spark chapter opens with the third Blooming", () => {
    const canopy = (content.quests as readonly QuestDef[]).filter((one) => one.tab === "canopy");
    expect(canopy.length).toBeGreaterThanOrEqual(7);
    for (const quest of canopy) {
      expect(quest.opensWith, quest.id).toBe("bloom.3");
      expect(quest.chapter, quest.id).toBe("spark");
    }
  });
});

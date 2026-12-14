import { describe, expect, test } from "vitest";
import { balance } from "./balance";
import { content } from "./index";
import type {
  CreatureDef,
  ItemDef,
  QuestDef,
  RecipeDef,
  RoomDef,
  TileEntityDef,
  VillagerDef,
} from "./schema";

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

  test("the Canopy tab's Spark, Logistics and Silent Foundry chapters open with the third Blooming", () => {
    const canopy = (content.quests as readonly QuestDef[]).filter((one) => one.tab === "canopy");
    expect(canopy.length).toBeGreaterThanOrEqual(7);
    for (const quest of canopy) {
      expect(quest.opensWith, quest.id).toBe("bloom.3");
      expect(
        [
          "spark",
          "logistics",
          "foundry",
          "callings",
          "florabinding",
          "aspectry",
          "wisteria",
          "bud",
          // v0.8's Life chapters and the Overgrown Ark (5.17).
          "husbandry",
          "agronomy",
          "culinary",
          "collections",
          "ark",
          // v0.9's chapters (5.11).
          "heartcraft",
          "stargazing",
          // Starwatch (v0.9, 5.8).
          "starwatch",
        ],
        quest.id,
      ).toContain(quest.chapter);
    }
  });
});

describe("v0.6 stage D content, signals (5.5, test 282)", () => {
  type Signal = Extract<TileEntityDef["components"][number], { kind: "signal" }>;
  const pieces = (content.tileEntities as readonly TileEntityDef[]).flatMap((def) => {
    const signal = def.components.find((one): one is Signal => one.kind === "signal");
    return signal ? [{ def, signal }] : [];
  });

  test("every signal piece has the inputs and outputs its kind needs", () => {
    expect(pieces.length).toBeGreaterThanOrEqual(27);
    for (const { def, signal } of pieces) {
      if (signal.role === "sensor") expect(signal.reads, def.id).toBeDefined();
      if (signal.role === "gate") {
        expect(signal.gate, def.id).toBeDefined();
        // A gate's output goes the way it faces, so it must be placed facing.
        expect(def.faces, def.id).toBe(true);
        for (const way of ["n", "e", "s", "w"]) expect(def.looks?.[way], def.id).toBeDefined();
      }
      if (signal.role === "actuator") expect(signal.acts, def.id).toBeDefined();
      if (signal.role === "wire") expect(def.blocksMovement, def.id).toBe(false);
      // Nothing but its own role's field.
      if (signal.role !== "sensor") expect(signal.reads, def.id).toBeUndefined();
      if (signal.role !== "gate") expect(signal.gate, def.id).toBeUndefined();
      if (signal.role !== "actuator") expect(signal.acts, def.id).toBeUndefined();
    }
  });

  test("every sensor, gate and actuator kind of 5.5 is made by a piece, and the valve listens", () => {
    const has = (field: "reads" | "gate" | "acts", kind: string) =>
      pieces.some(({ signal }) => signal[field] === kind);
    for (const kind of ["lever", "button", "container", "items", "clock", "weather", "player"]) {
      expect(has("reads", kind), kind).toBe(true);
    }
    for (const kind of ["network", "crop", "cart"]) expect(has("reads", kind), kind).toBe(true);
    for (const kind of ["and", "or", "not", "compare", "latch", "timer", "counter", "pulse"]) {
      expect(has("gate", kind), kind).toBe(true);
    }
    for (const kind of [
      "machine",
      "reverse",
      "door",
      "lamp",
      "note",
      "handle",
      "switch",
      "valve",
    ]) {
      expect(has("acts", kind), kind).toBe(true);
    }
    expect(pieces.find(({ def }) => def.id === "te.valve")?.signal.acts).toBe("valve");
  });
});

describe("v0.6 stage G content, the Silent Foundry (5.8, D-206, test 295)", () => {
  const creatures: readonly CreatureDef[] = content.creatures;
  const recipes: readonly RecipeDef[] = content.recipes;
  const island = content.islands.find((one) => one.id === "island.silent_foundry");
  const dungeon = content.dungeons.find((one) => one.id === island?.dungeon);
  const rooms = new Map<string, RoomDef>(
    (content.rooms as readonly RoomDef[]).map((room) => [room.id, room]),
  );
  const of = (floor: number) =>
    (dungeon?.floors[floor]?.rooms ?? []).flatMap(({ room }) => rooms.get(room) ?? []);

  test("its surface has 20 areas or more, 4 landmarks, 3 camps and 6 puzzles, and 3 floors lie under it", () => {
    expect(island?.region).toBe("region.home_skies");
    expect(island?.opens).toBe("villager.volt");
    expect(dungeon?.floors).toHaveLength(4);
    const surface = of(0);
    expect(surface.length).toBeGreaterThanOrEqual(20);
    expect(island?.landmarks).toHaveLength(4);
    const champions = new Set<string>(
      creatures.filter((one) => one.champion !== undefined).map((one) => one.id),
    );
    const camps = surface.filter((room) =>
      (room.spawns ?? []).some((spawn) => champions.has(spawn.creature)),
    );
    expect(camps).toHaveLength(3);
    const puzzles = [0, 1, 2, 3].flatMap((floor) => of(floor)).filter((room) => room.puzzle);
    expect(puzzles.length).toBeGreaterThanOrEqual(6);
    // Power and logic teach Spark and signals, and Nell sleeps in a power room.
    const kinds = new Set(puzzles.map((room) => room.puzzle?.kind));
    expect(kinds.has("power")).toBe(true);
    expect(kinds.has("logic")).toBe(true);
    const nell = puzzles.find((room) => room.captive?.villager === "villager.nell");
    expect(nell?.puzzle?.kind).toBe("power");
    expect(island?.relics).toHaveLength(4);
  });

  test("the Overseer is shielded by its pylons, and gives the Cog the Storm Heart needs", () => {
    const overseer = creatures.find((one) => one.id === "creature.overseer");
    expect(overseer?.shield).toEqual({ role: "pylon", down: 2 });
    expect(overseer?.soothed?.gives.map((one) => one.item)).toContain("item.overseers_cog");
    const heart = recipes.find((one) => one.id === "recipe.storm_heart");
    expect(heart?.inputs.map((one) => ("item" in one.ref ? one.ref.item : ""))).toContain(
      "item.overseers_cog",
    );
    expect(dungeon?.item).toBe("item.charge_glove");
    const items: readonly ItemDef[] = content.items;
    expect(items.find((one) => one.id === "item.charge_glove")?.use).toMatchObject({
      kind: "sling",
      charge: true,
    });
  });
});

describe("the Canopy capstones and the Spark weapons (5.9, 5.11, test 296)", () => {
  const quest = (id: string) =>
    (content.quests as readonly QuestDef[]).find((one) => one.id === id);
  const recipe = (id: string) =>
    (content.recipes as readonly RecipeDef[]).find((one) => one.id === id);

  test("the Spark chapter ends on the Storm Engine, Logistics on 100 chunks laddered by logic", () => {
    expect(quest("quest.canopy.heart_of_the_storm")?.objectives).toEqual([
      { count: "formed:pattern.storm_engine", atLeast: 1 },
    ]);
    expect(quest("quest.canopy.the_ore_line")?.objectives).toEqual([
      { count: "laddered", atLeast: 100 },
    ]);
    expect(balance.signals.capstoneTiles).toBe(16);
    const logistics = (content.quests as readonly QuestDef[]).filter(
      (one) => one.chapter === "logistics",
    );
    expect(logistics.length).toBeGreaterThanOrEqual(15);
  });

  test("two Spark weapons at the Tool Bench once a charger stands, each taking a capacitor", () => {
    for (const name of ["arc_caster", "tesla_coil"]) {
      const made = recipe(`recipe.${name}`);
      expect(made?.station).toBe("station.tool_bench");
      expect(made?.requires).toEqual({ placed: "te.charger", count: 1 });
      expect(made?.inputs).toContainEqual({ ref: { item: "item.copper_capacitor" }, count: 1 });
    }
    const weapon = (id: string) => content.weapons.find((one) => one.id === id);
    expect(weapon("weapon.arc_caster")).toMatchObject({ class: "bow" });
    expect(weapon("weapon.arc_caster")?.attacks[0]).toMatchObject({
      pattern: "line",
      effect: "status.shocked",
    });
    expect(weapon("weapon.tesla_coil")).toMatchObject({ class: "staff" });
    expect(weapon("weapon.tesla_coil")?.attacks[0]).toMatchObject({
      pattern: "zone",
      effect: "status.shocked",
    });
  });

  test("the battery belt throws the glove once more, the coil ring shocks one hit in ten", () => {
    expect(item("item.battery_belt")?.accessory?.effects).toEqual([
      { stat: "gloveThrows", op: "add", value: 1 },
    ]);
    expect(item("item.copper_coil_ring")?.accessory?.effects).toEqual([
      { stat: "shockOnHit", op: "add", value: 0.1 },
    ]);
    expect(recipe("recipe.battery_belt")?.station).toBe("station.workbench");
    expect(recipe("recipe.copper_coil_ring")?.station).toBe("station.workbench");
  });
});

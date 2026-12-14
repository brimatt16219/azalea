import { describe, expect, test } from "vitest";
import { DISTRICTS, WORKSHOPS, codex, content, en, museum, type StringKey } from "./index";
import { checkReachability } from "./reachability";
import { geneticsSpecies } from "./defs/genetics";
import { RESOURCE_NAMES, VIAL_TYPES } from "./defs/resourceCrops";
import { balance } from "./balance";
import { BEE_SPECIES } from "./bees";
import type { SpeciesDef } from "./schema";

const allSpecies: readonly SpeciesDef[] = content.species;

/** v0.8 Living Things content (docs/29-milestone-v0.8-spec.md). */

describe("v0.8 stage A content, genetics and resource crops (5.1, 5.2)", () => {
  const reach = checkReachability(content);

  test("341: every cross and every resource seed can be reached from the starter island", () => {
    const crossed = allSpecies.filter((one) => one.kind !== "tree" && one.crosses);
    // Six bred at home and four of the islands' plants (D-290), and Starwatch's starflower (v0.9, 5.8).
    expect(crossed).toHaveLength(11);
    for (const one of crossed) {
      const seed =
        one.kind === "crop"
          ? one.unripeDrops.rolls[0]?.item
          : one.kind === "tree"
            ? undefined
            : one.harvest.rolls[1]?.item;
      expect(reach.unreachableItems, seed).not.toContain(seed);
    }
    for (const name of RESOURCE_NAMES) {
      expect(reach.unreachableItems).not.toContain(`item.${name}_seeds`);
      expect(reach.unreachableItems).not.toContain(`item.${name}_essence`);
    }
    // Every bee species' comb, the skysilver bee's included (5.3).
    for (const species of BEE_SPECIES) {
      expect(reach.unreachableItems).not.toContain(`item.comb_${species.id.slice(4)}`);
    }
    expect(reach.unreachableItems).toEqual([]);
  });

  test("the crossed crops only come from a cross: nobody sells their seeds", () => {
    for (const one of geneticsSpecies) {
      const seed = one.kind === "crop" ? one.unripeDrops.rolls[0]?.item : undefined;
      const sold = content.recipes.filter((recipe) =>
        recipe.outputs.some((out) => out.item === seed),
      );
      expect(sold, one.id).toEqual([]);
    }
  });

  test("a resource crop grows in every season and regrows, slower by tier", () => {
    const days = (id: string) => {
      const one = allSpecies.find((s) => s.id === id);
      return one?.kind === "crop" ? (one.stages * one.stageSec) / balance.farming.growthDaySec : 0;
    };
    expect(days("species.res_dirt")).toBe(3);
    expect(days("species.res_copper")).toBe(5);
    expect(days("species.res_iron")).toBe(7);
    expect(days("species.res_skysilver")).toBe(10);
    for (const name of RESOURCE_NAMES) {
      const one = allSpecies.find((s) => s.id === `species.res_${name}`);
      expect(one?.kind === "crop" && one.seasons.length).toBe(4);
      expect(one?.kind === "crop" && one.regrowSec).toBeGreaterThan(0);
    }
  });

  test("a vial for each mutation, made from an essence of its type", () => {
    expect(Object.keys(VIAL_TYPES).sort()).toEqual(content.mutations.map((one) => one.id).sort());
    for (const [mutation, type] of Object.entries(VIAL_TYPES)) {
      const name = mutation.slice("mutation.".length);
      const recipe = content.recipes.find((one) => one.id === `recipe.vial_${name}`);
      expect(
        recipe?.inputs.some((one) => "item" in one.ref && one.ref.item === `item.essence_${type}`),
      ).toBe(true);
    }
  });

  test("Sorrel comes with the first bud and eight kinds harvested, under Canopy's cap of 32", () => {
    const sorrel = content.villagers.find((one) => one.id === "villager.sorrel");
    expect(sorrel?.arrival).toContainEqual({ count: "buds", atLeast: 1 });
    expect(sorrel?.arrival).toContainEqual({ distinct: "harvested", atLeast: 8 });
    expect(balance.villagers.cap).toEqual([4, 12, 20, 32, 32]);
    expect(
      content.services.filter((one) => one.villager === "villager.sorrel").map((one) => one.kind),
    ).toEqual(["read_crop", "cross_hint"]);
  });
});

describe("workshops and districts (5.7, 5.8)", () => {
  test("every workshop's stations, lines and outputs are real", () => {
    const items = new Set(content.items.map((one) => one.id));
    const pieces = new Set(content.tileEntities.map((one) => one.id));
    for (const shop of Object.values(WORKSHOPS)) {
      for (const station of shop.stations)
        for (const id of station.ids) expect(pieces).toContain(id);
      for (const line of shop.lines) {
        expect(items).toContain(line.output.item);
        for (const input of line.inputs) {
          if ("item" in input.ref) expect(items).toContain(input.ref.item);
          else {
            const tag = input.ref.tag;
            expect(content.items.some((one) => one.tags.includes(tag))).toBe(true);
          }
        }
      }
    }
  });

  test("every piece a district counts by id is real", () => {
    const pieces = new Set(content.tileEntities.map((one) => one.id));
    for (const district of Object.values(DISTRICTS)) {
      for (const count of district.counts) if ("id" in count) expect(pieces).toContain(count.id);
    }
  });
});

describe("the codex and the museum (v0.8, 5.10)", () => {
  test("about 40 codex sets and 20 museum sets, every entry a thing that exists", () => {
    expect(codex.sets.length).toBeGreaterThanOrEqual(40);
    expect(museum.sets.length).toBeGreaterThanOrEqual(20);
    const items = new Set<string>(content.items.map((one) => one.id));
    const creatures = new Set<string>(content.creatures.map((one) => one.id));
    const mutations = new Set<string>(content.mutations.map((one) => one.id));
    const bees = new Set<string>(BEE_SPECIES.map((one) => one.id));
    for (const set of codex.sets) {
      expect(en[set.name as StringKey], set.id).toBeDefined();
      for (const entry of set.entries) {
        const known =
          items.has(entry) || creatures.has(entry) || mutations.has(entry) || bees.has(entry);
        expect(known, entry).toBe(true);
      }
    }
    for (const set of museum.sets) {
      for (const item of set.items) expect(museum.wingOf.get(item)).toBe(set.wing);
      expect(set.modifier !== undefined || set.reward !== undefined, set.id).toBe(true);
    }
  });

  test("the museum and its wings are projects, each wing after a quarter of its codex section", () => {
    const ids = content.projects.map((one) => one.id);
    expect(ids).toEqual(expect.arrayContaining(["project.museum", "project.museum_fish"]));
    const fish = content.projects.find((one) => one.id === "project.museum_fish");
    expect(fish?.requires).toContainEqual({ count: "codex25:fish", atLeast: 1 });
  });
});

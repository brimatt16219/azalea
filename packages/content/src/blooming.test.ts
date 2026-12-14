import { artisanRecipes } from "./defs/artisan";
import { beeRecipes } from "./defs/bees";
import { RESOURCE_NAMES } from "./defs/resourceCrops";
import { roostRecipes } from "./defs/galeRoost";
import { describe, expect, test } from "vitest";
import { balance } from "./balance";
import { checkReachability } from "./reachability";
import * as shipped from "./registry";
import {
  VILLAGER_MOODS,
  type QuestDef,
  type RecipeDef,
  type SpeciesDef,
  type TileEntityDef,
} from "./schema";
import { en } from "./strings/en";
import { validateContent, type RawContent } from "./validate";

const { blooms, content, villagers } = shipped;
/** The Sprout tab. The Hearth tab opens after the Blooming and has its own tests. */
const quests = shipped.quests.filter((quest) => quest.tab === "sprout");
const sprout = (ids: readonly string[]) => ids.filter((id) => id.startsWith("quest.sprout."));
// Widened, so a test can look for fields some definitions leave out.
const recipes: readonly RecipeDef[] = shipped.recipes;
const tileEntities: readonly TileEntityDef[] = shipped.tileEntities;
const species: readonly SpeciesDef[] = shipped.species;

const issuesOf = (raw: RawContent) =>
  validateContent(raw).issues.map((issue) => `${issue.code} ${issue.path}`);

const questOf = (key: string): QuestDef => {
  const found = quests.find((quest) => quest.id === `quest.sprout.${key}`);
  if (!found) throw new Error(`no quest ${key}`);
  return found;
};

const tradesOf = (who: string): RecipeDef[] =>
  recipes.filter((recipe) => recipe.station === `station.villager.${who}`);

/** What a trade costs and gives, short: "1500 Pels > 1 item.land_seed (1 a day)". */
const deal = (recipe: RecipeDef) =>
  `${[
    ...(recipe.pels ? [`${recipe.pels} Pels`] : []),
    ...recipe.inputs.map(
      (input) => `${input.count} ${"item" in input.ref ? input.ref.item : input.ref.tag}`,
    ),
  ].join(" + ")} > ${recipe.outputs
    .map((output) => `${output.count} ${output.item}`)
    .join(" + ")} (${recipe.dailyLimit ?? "no limit"} a day)`;

describe("v0.2 stage E content, the Blooming and the villagers (5.2, 5.9, 5.10)", () => {
  test("four villagers, each with lines for every hour, the rain and a home to fix", () => {
    // The first four of the list; v0.4 adds the neighbors of Hearth after them.
    const first = villagers.slice(0, 4);
    expect(first.map((villager) => villager.id)).toEqual([
      "villager.fern",
      "villager.bram",
      "villager.pip",
      "villager.wren",
    ]);
    for (const villager of first) {
      for (const mood of VILLAGER_MOODS) {
        const lines = villager.lines[mood];
        expect(lines.length, `${villager.id} ${mood}`).toBe(mood === "home_broken" ? 2 : 3);
        for (const key of lines) expect(en, key).toHaveProperty([key]);
      }
      expect(villager.station).toBe(`station.villager.${villager.id.slice("villager.".length)}`);
    }
    // Four different looks, none of them a player's own.
    expect(new Set(first.map((v) => v.look.hair)).size).toBe(4);
    expect(new Set(first.map((v) => v.look.outfit)).size).toBe(4);
  });

  test("Fern, Bram and Pip come with the first petal, Wren also waits for a resource tree", () => {
    const arrival = Object.fromEntries(villagers.map((v) => [v.id, v.arrival]));
    for (const id of ["villager.fern", "villager.bram", "villager.pip"]) {
      expect(arrival[id]).toEqual([{ flag: "bloom.1" }]);
    }
    expect(arrival["villager.wren"]).toEqual([
      { flag: "bloom.1" },
      { count: "grown:resource_tree", atLeast: 1 },
    ]);
    // Chapter 10's caps by Bloom, read as "during this Bloom" (D-094): 4 in Sprout, whose
    // villagers wait for its petal, then 12 during Hearth, with room for its five.
    expect(balance.villagers.cap[0]).toBe(4);
    expect(balance.villagers.cap[1]).toBe(12);
  });

  test("the trades take Pels at each villager's station, with a limit a day (5.10, v0.3 6.9)", () => {
    const seeds = tradesOf("fern").slice(0, 12);
    // Fern sells every crop's seeds in its seasons, at 0.8 of what the crop sells for.
    expect(seeds.map(deal)).toEqual([
      "20 Pels > 1 item.turnip_seeds (12 a day)",
      "24 Pels > 1 item.carrot_seeds (12 a day)",
      "29 Pels > 1 item.potato (12 a day)",
      "20 Pels > 1 item.bean_seeds (12 a day)",
      "20 Pels > 1 item.flax_seeds (12 a day)",
      "20 Pels > 1 item.wheat_seeds (12 a day)",
      "29 Pels > 1 item.tomato_seeds (12 a day)",
      "24 Pels > 1 item.onion_seeds (12 a day)",
      "24 Pels > 1 item.pepper_seeds (12 a day)",
      "43 Pels > 1 item.pumpkin_seeds (12 a day)",
      "29 Pels > 1 item.strawberry_seeds (12 a day)",
      "29 Pels > 1 item.sugar_beet_seeds (12 a day)",
    ]);
    expect(seeds.every((recipe) => recipe.requires !== undefined)).toBe(true);
    expect(tradesOf("fern").slice(12).map(deal)).toEqual([
      "30 Pels > 1 item.daisy_seeds (6 a day)",
      "30 Pels > 1 item.clover_seeds (6 a day)",
      "30 Pels > 1 item.bluebell_seeds (6 a day)",
      "30 Pels > 1 item.poppy_seeds (6 a day)",
      "30 Pels > 1 item.marigold_seeds (6 a day)",
      "30 Pels > 1 item.buttercup_seeds (6 a day)",
      "10 Pels > 1 item.bone_meal (10 a day)",
      "80 Pels > 1 item.speed_feed (4 a day)",
      // Sprout Day's stalls (5.14): offered only on the festival.
      "60 Pels > 1 item.tomato_seeds (4 a day)",
      "200 Pels > 1 item.flower_crown (1 a day)",
    ]);
    expect(tradesOf("bram").map(deal)).toEqual([
      "8 Pels > 1 item.brick (32 a day)",
      "6 Pels > 1 item.clay (32 a day)",
      "12 Pels > 1 item.glass (16 a day)",
      "15 Pels > 1 item.seared_clay (16 a day)",
      "1500 Pels > 1 item.land_seed (1 a day)",
    ]);
    expect(tradesOf("pip").map(deal)).toEqual([
      "120 Pels > 1 item.satchel_common (2 a day)",
      "400 Pels > 1 item.satchel_fine (1 a day)",
      "300 Pels > 1 item.seedshot (1 a day)",
      "10 Pels > 1 item.bait (20 a day)",
      "300 Pels > 1 item.satchel_fine (1 a day)",
    ]);
    expect(tradesOf("wren").map(deal)).toEqual([
      "250 Pels > 1 item.sapling_claybark (1 a day)",
      "250 Pels > 1 item.sapling_flintthorn (1 a day)",
      "250 Pels > 1 item.sapling_sandwillow (1 a day)",
      "400 Pels > 1 item.sapling_apple (1 a day)",
      "400 Pels > 1 item.sapling_pear (1 a day)",
      "400 Pels > 1 item.sapling_cherry (1 a day)",
      "200 Pels > 1 item.bonsai_pot (2 a day)",
    ]);
    // A trade is made on the spot, and only a trade has a limit.
    // The sky caravan's station trades too (5.4).
    const trades = recipes.filter(
      (recipe) =>
        recipe.station.startsWith("station.villager.") || recipe.station === "station.caravan",
    );
    expect(trades.every((recipe) => recipe.timeSec === 0)).toBe(true);
    expect(recipes.filter((recipe) => recipe.dailyLimit !== undefined)).toEqual(trades);
    // Every villager buys something, and every flower has a buyer.
    expect(content.villagers.every((villager) => villager.buys !== undefined)).toBe(true);
    // Six wildflowers, five of the islands (v0.5, D-191, D-193) and the Silent Foundry's (v0.6, 5.8),
    // the four wildflowers of the types no flower had (v0.7, D-248) and Wisteria Reach's three (D-233).
    // And the two flowers crossed on crop sticks (v0.8, 5.1), and Starwatch's starflower (v0.9, 5.8).
    expect(content.items.filter((item) => item.tags.includes("flower"))).toHaveLength(22);
  });

  test("the first Bloom opens with the capstone, and the Azalea has a look for every petal", () => {
    expect(blooms).toEqual([
      {
        id: "bloom.sprout",
        index: 1,
        name: "bloom.sprout.name",
        capstone: "quest.sprout.ready_to_bloom",
        flags: ["bloom.1"],
      },
      // The second, at the end of Hearth (v0.4, 5.13).
      {
        id: "bloom.hearth",
        index: 2,
        name: "bloom.hearth.name",
        capstone: "quest.hearth.ready_to_bloom",
        flags: ["bloom.2"],
        // Home grows from 48 by 48 to 72 by 72 (call 35, D-143).
        home: { minX: -34, minY: -34, maxX: 37, maxY: 37 },
      },
      // The third, at the end of Gale (v0.5, call 33): 96 by 96 and the Calling Stones.
      {
        id: "bloom.gale",
        index: 3,
        name: "bloom.gale.name",
        capstone: "quest.gale.ready_to_bloom",
        flags: ["bloom.3"],
        home: { minX: -46, minY: -46, maxX: 49, maxY: 49 },
        stands: [
          { te: "te.calling_stone", at: [-1, 6] },
          { te: "te.calling_stone", at: [2, 7] },
          { te: "te.calling_stone", at: [5, 6] },
        ],
      },
    ]);
    const azalea = tileEntities.find((te) => te.id === "te.azalea");
    expect(azalea?.sprite).toBe("te.azalea.bud");
    expect(Object.keys(azalea?.looks ?? {}).sort()).toEqual([
      "bud1",
      "petal1",
      "petal2",
      "petal3",
      "petal4",
      "petal5",
      "ready",
    ]);
    // It is still the lost and found basket (D-058).
    expect(azalea?.components).toEqual([{ kind: "container", slots: 27, lostAndFound: true }]);
    expect(tileEntities.some((te) => te.id === "te.azalea_bud")).toBe(false);
    expect(content.zoneTemplates[0]?.tileEntities).toEqual([{ def: "te.azalea", at: [2, 3, 9] }]);
  });

  test("the last quests: the island, the Hollow Burrow, the capstone, the petal and the neighbors (5.9, v0.4 5.13)", () => {
    expect(questOf("island_drifts").needs).toEqual([
      "quest.sprout.stone_spring",
      "quest.sprout.proper_garden",
      "quest.sprout.three_corners",
      "quest.sprout.resource_tree",
    ]);
    // The island the Bloom asks for docks the Meadow Shelf, and the Blooming waits for its Keeper (D-070).
    expect(questOf("island_drifts").objectives).toEqual(questOf("ready_to_bloom").objectives);
    expect(questOf("ready_to_bloom").needs).toEqual(["quest.sprout.great_puffbun"]);
    expect(questOf("great_puffbun").objectives).toEqual([
      { count: "soothed:creature.great_puffbun", atLeast: 1 },
    ]);
    expect(questOf("ready_to_bloom").objectives).toEqual([
      { tiles: 150 },
      { plots: 3 },
      { standing: "te.stone_spring", atLeast: 1 },
      { standing: "te.kiln", atLeast: 1 },
      { count: "grown:resource_tree", atLeast: 3 },
      { distinct: "harvested", atLeast: 8 },
      { standing: "te.bed", atLeast: 1, perPlayer: true },
    ]);
    expect(questOf("first_petal").objectives).toEqual([{ flag: "bloom.1" }]);
    expect(questOf("home_for_a_friend").objectives).toEqual([
      { any: [{ freeHomes: 1 }, { villagers: 1 }] },
    ]);
    expect(questOf("full_house").objectives).toEqual([{ villagers: 4 }]);
    expect(questOf("full_house").rewards.items).toEqual([{ item: "item.satchel_fine", count: 2 }]);
    // Acceptance test 45, in full: 51 quests, no loop, and every one can be done.
    expect(quests).toHaveLength(51);
    expect(checkReachability(content).unreachableQuests).toEqual([]);
  });

  test("trades and the neighbors' quests can only be reached through the Blooming", () => {
    const noBloom = checkReachability({ ...content, blooms: [] });
    const noBloomBees = new Set(noBloom.unreachableRecipes);
    // Butter is churned from milk, which only a shop sells until there are animals,
    // and the Ivy stiletto's vine and moss come from the Rootcellar (v0.5, 5.9).
    expect(noBloom.unreachableRecipes).toEqual(
      recipes
        .filter(
          (r) =>
            // Fennick and Tansy are freed on an island, not by a Blooming (D-152).
            (r.dailyLimit !== undefined &&
              r.station !== "station.villager.fennick" &&
              r.station !== "station.villager.tansy" &&
              // The Archivist comes with the museum, after Fennick appraises a relic (v0.8, 5.14).
              r.station !== "station.villager.archivist") ||
            // The Overgrown Ark's wood, glass and crops wait for Sorrel, after the third (D-312).
            r.inputs.some(
              (one) =>
                "item" in one.ref &&
                [
                  "item.arkwood",
                  "item.arkwood_planks",
                  "item.green_glass",
                  "item.sky_rice",
                  "item.tea_leaf",
                  "item.cocoa",
                  "item.vanilla",
                  "item.olive",
                ].includes(one.ref.item),
            ) ||
            r.station === "station.eddy_shrine" ||
            // Spellweaving waits for the Scribe's Table of the third Blooming (v0.9, 5.4).
            r.station === "station.scribes_table" ||
            r.id === "recipe.scribes_table" ||
            r.id === "recipe.butter" ||
            // Resource crops wait for Sorrel's base seeds, after the third Blooming (v0.8, 5.2).
            r.id.startsWith("recipe.infuse_") ||
            // Bees come from wild hives once a scoop is made after the first bud (v0.8, 5.3).
            ([...beeRecipes, ...artisanRecipes].some((one) => one.id === r.id) &&
              noBloomBees.has(r.id)) ||
            RESOURCE_NAMES.some((name) => r.id === `recipe.essence_${name}`) ||
            r.id === "recipe.ivy_stiletto" ||
            // The Rancher's weapons are made of wool, which animals give after the second (D-245).
            r.id === "recipe.ranchers_crook" ||
            r.id === "recipe.herding_sling" ||
            // Storm Reef docks after Gale's voyages, which wait for the second Blooming (D-197).
            roostRecipes.some((one) => one.id === r.id) ||
            // So does stormglass, which the Storm Engine's coils, heart and rod are made of (D-223).
            r.inputs.some((one) => "item" in one.ref && one.ref.item === "item.stormglass") ||
            // Brews that ask for Juniper's reagents or her wildflowers' essences, or for
            // the Silent Foundry's soldering lily or milk (v0.7, 5.4, D-252).
            r.inputs.some(
              (one) =>
                "item" in one.ref &&
                [
                  "item.ash",
                  "item.glow_moss",
                  "item.essence_frost",
                  "item.essence_storm",
                  "item.essence_shadow",
                  "item.essence_zephyr",
                  "item.soldering_lily",
                  // Milk is a shop's until there are animals, after the second.
                  "item.milk",
                ].includes(one.ref.item),
            ) ||
            // Rituals whose runes or blend ask for Juniper's wildflowers' essences (D-253).
            r.id === "recipe.ritual_seasons" ||
            // So do the Nectar bow's air rune and the ink dagger's ink (v0.7, D-261).
            r.id === "recipe.nectar_bow" ||
            r.id === "recipe.ink_dagger" ||
            r.id === "recipe.warded_door" ||
            r.id === "recipe.ritual_verdant_conclave" ||
            // The Thaum Core takes a verdant ingot and the Tender's ink (v0.7, D-270).
            r.id === "recipe.ritual_thaum_core" ||
            // Wool armor is woven at the loom after the third (v0.7, D-259).
            r.id.startsWith("recipe.wool_") ||
            // The four wildflowers of v0.7 come from Juniper, after the third (D-248).
            r.inputs.some((one) =>
              "item" in one.ref
                ? ["item.rimebell", "item.windwisp"].includes(one.ref.item)
                : ["flower_frost", "flower_storm", "flower_shadow", "flower_zephyr"].includes(
                    one.ref.tag,
                  ),
            ),
        )
        .map((r) => r.id),
    );
    expect(sprout(noBloom.unreachableQuests)).toEqual([
      "quest.sprout.first_petal",
      "quest.sprout.home_for_a_friend",
      "quest.sprout.full_house",
    ]);
    // With nobody to move in, a full house can never happen.
    const nobody = checkReachability({ ...content, villagers: [] });
    expect(sprout(nobody.unreachableQuests)).toEqual(["quest.sprout.full_house"]);
    // Wren comes only once a resource tree can grow.
    const noOrchard = checkReachability({
      ...content,
      species: species.filter((s) => s.kind !== "tree" || !s.tags?.includes("resource_tree")),
    });
    expect(noOrchard.unreachableRecipes.some((id) => id.startsWith("recipe.trade.wren."))).toBe(
      true,
    );
  });

  test("the validator checks villagers, their trades and the Blooms", () => {
    const [fern, bram] = villagers;
    const [sprout] = blooms;
    if (!fern || !bram || !sprout) throw new Error("no content");
    expect(issuesOf(content)).toEqual([]);

    // Two villagers cannot share a station, and a villager with no trades is a mistake.
    expect(
      issuesOf({
        ...content,
        villagers: [fern, { ...bram, station: fern.station }],
      }).filter((issue) => issue.startsWith("schema villagers")),
    ).toEqual(["schema villagers[villager.bram].station"]);
    expect(
      issuesOf({
        ...content,
        villagers: [
          ...villagers,
          { ...fern, id: "villager.moss", station: "station.villager.moss" },
        ],
      }),
    ).toContain("dangling_ref villagers[villager.moss].station");

    // A line that is not in the strings table.
    const quiet = { ...fern, lines: { ...fern.lines, rain: ["villager.fern.rain.9"] } };
    expect(issuesOf({ ...content, villagers: [quiet, ...villagers.slice(1)] })).toContain(
      "missing_string villagers[villager.fern].lines.rain[0]",
    );

    // Only a trade has a daily limit.
    expect(
      issuesOf({
        ...content,
        recipes: recipes.map((r) => (r.id === "recipe.planks" ? { ...r, dailyLimit: 3 } : r)),
      }),
    ).toContain("schema recipes[recipe.planks].dailyLimit");

    // A Bloom names its capstone, has a petal of its own, and the Azalea can show it.
    expect(
      issuesOf({ ...content, blooms: [{ ...sprout, capstone: "quest.sprout.nothing" }] }),
    ).toContain("dangling_ref blooms[bloom.sprout].capstone");
    expect(issuesOf({ ...content, blooms: [sprout, { ...sprout, id: "bloom.again" }] })).toContain(
      "schema blooms[bloom.again].index",
    );
    const bare = tileEntities.map((te) =>
      te.id === "te.azalea" ? { ...te, looks: { ready: "te.azalea.ready" } } : te,
    );
    expect(issuesOf({ ...content, tileEntities: bare })).toContain(
      "dangling_ref blooms[bloom.sprout].index",
    );
  });
});

import { defineItem, defineModifier, defineRecipe, defineTileEntity } from "../define";
import type { MuseumWing } from "../collections";

/**
 * v0.8 stage E, the museum (docs/29-milestone-v0.8-spec.md, 5.10, call 40,
 * D-280, D-308): the display pieces each wing's things stand in, the
 * modifiers its sets give the world, and the recipes for more pieces once a
 * wing is open. The museum and its wings are community projects in town.ts.
 * The rules are in packages/sim (museum.ts).
 */

const tagged = (...tags: string[]): string[] => tags;
const one = (id: string) => ({ rolls: [{ item: id, min: 1, max: 1, chance: 1 }] });

/** Each wing's display piece, the flag that opens the wing and the look it is drawn with. */
export const DISPLAYS: {
  readonly [wing in MuseumWing]: { readonly piece: string; readonly flag: string };
} = {
  garden: { piece: "museum_pedestal", flag: "project.museum" },
  fish: { piece: "museum_tank", flag: "project.museum_fish" },
  bugs: { piece: "museum_case", flag: "project.museum_bugs" },
  relics: { piece: "museum_relic_case", flag: "project.museum_relics" },
  crafts: { piece: "museum_frame", flag: "project.museum_crafts" },
};

const WINGS = Object.keys(DISPLAYS) as MuseumWing[];

export const museumTileEntities = [
  // The museum's front desk: the project's piece, standing for the whole museum.
  defineTileEntity({
    id: "te.museum_desk",
    name: "te.museum_desk.name",
    footprint: [1, 1],
    blocksMovement: true,
    breakable: { hardness: 1.5, tool: "any", minTier: 0, drops: one("item.museum_desk") },
    components: [],
    sprite: "te.counter.idle@museum",
    tags: tagged("museum"),
  }),
  // A display piece takes one thing of its wing and shows it (6.7).
  ...WINGS.map((wing) =>
    defineTileEntity({
      id: `te.${DISPLAYS[wing].piece}`,
      name: `te.${DISPLAYS[wing].piece}.name`,
      footprint: [1, 1],
      blocksMovement: true,
      breakable: {
        hardness: 1,
        tool: "any",
        minTier: 0,
        drops: one(`item.${DISPLAYS[wing].piece}`),
        requiresEmpty: true,
      },
      components: [],
      sprite: `te.display_box.idle@${DISPLAYS[wing].piece}`,
      tags: tagged("museum", "display", `display_${wing}`),
    }),
  ),
] as const;

export const museumItems = [
  defineItem({
    id: "item.museum_desk",
    name: "te.museum_desk.name",
    description: "item.museum_desk.desc",
    sprite: "te.counter.idle@museum",
    maxStack: 1,
    tags: tagged("furniture", "museum"),
    places: "te.museum_desk",
  }),
  ...WINGS.map((wing) =>
    defineItem({
      id: `item.${DISPLAYS[wing].piece}`,
      name: `te.${DISPLAYS[wing].piece}.name`,
      description: `item.${DISPLAYS[wing].piece}.desc`,
      sprite: `te.display_box.idle@${DISPLAYS[wing].piece}`,
      maxStack: 16,
      tags: tagged("museum", "display"),
      places: `te.${DISPLAYS[wing].piece}`,
    }),
  ),
] as const;

/** More display pieces at the workbench, once their wing is open. */
export const museumRecipes = WINGS.map((wing) =>
  defineRecipe({
    id: `recipe.${DISPLAYS[wing].piece}`,
    station: "station.workbench",
    inputs: [
      { ref: { item: "item.heartwood_planks" }, count: 4 },
      { ref: { item: "item.glass" }, count: 2 },
    ],
    outputs: [{ item: `item.${DISPLAYS[wing].piece}`, count: 1 }],
    timeSec: 2,
    requires: { flag: DISPLAYS[wing].flag },
  }),
);

/** What a finished museum set lays on the world (5.10): one modifier a set, held for good. */
export const museumModifiers = [
  defineModifier({
    id: "modifier.museum_garden",
    name: "modifier.museum_garden.name",
    effects: [{ stat: "cropGrowth", op: "add", value: 0.02 }],
  }),
  defineModifier({
    id: "modifier.museum_fish",
    name: "modifier.museum_fish.name",
    effects: [{ stat: "fishingBite", op: "mul", value: 0.95 }],
  }),
  defineModifier({
    id: "modifier.museum_bugs",
    name: "modifier.museum_bugs.name",
    effects: [{ stat: "bugSkittish", op: "mul", value: 0.9 }],
  }),
];

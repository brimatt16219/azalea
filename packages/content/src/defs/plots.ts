import { definePlotFeature } from "../define";

/** The layer of a plot's grass, the same as the starter island's. */
const GROUND = 8;
const ON = GROUND + 1;

const FLOWERS = ["daisy", "poppy", "bluebell"] as const;

/**
 * What a land plot can rise with (docs/23-milestone-v0.2-spec.md, 5.7). Every
 * feature keeps to columns 3 to 8, the middle of the plot, which the grass
 * patch always covers. Three different ones are offered for a plot, by weight.
 */
export const plotFeatures = [
  definePlotFeature({
    id: "plot.pond",
    name: "plot.pond.name",
    text: "plot.pond.text",
    icon: "ui.plot.pond",
    weight: 3,
    minBloom: 0,
    // Still water in the grass, with earth under it.
    fills: [
      { block: "block.dirt", from: [4, 4, GROUND - 1], to: [6, 6, GROUND - 1] },
      { block: "block.water", from: [4, 4, GROUND], to: [6, 6, GROUND] },
    ],
    structures: [],
    tileEntities: [],
  }),
  definePlotFeature({
    id: "plot.grove",
    name: "plot.grove.name",
    text: "plot.grove.text",
    icon: "ui.plot.grove",
    weight: 3,
    minBloom: 0,
    fills: [],
    structures: [
      { structure: "structure.heartwood_tree", at: [4, 4, ON] },
      { structure: "structure.heartwood_tree", at: [7, 4, ON] },
      { structure: "structure.heartwood_tree", at: [5, 7, ON] },
    ],
    tileEntities: [],
  }),
  definePlotFeature({
    id: "plot.clay_bank",
    name: "plot.clay_bank.name",
    text: "plot.clay_bank.text",
    icon: "ui.plot.clay_bank",
    weight: 2,
    minBloom: 0,
    // 8 blocks of clay.
    fills: [{ block: "block.clay", from: [4, 5, ON], to: [7, 6, ON] }],
    structures: [],
    tileEntities: [],
  }),
  definePlotFeature({
    id: "plot.flower_meadow",
    name: "plot.flower_meadow.name",
    text: "plot.flower_meadow.text",
    icon: "ui.plot.flower_meadow",
    weight: 3,
    minBloom: 0,
    fills: [],
    structures: [],
    // 6 wildflowers of 3 kinds.
    tileEntities: FLOWERS.flatMap((name, i) => [
      { def: `te.flower_${name}`, at: [3 + 2 * i, 4, ON] as [number, number, number] },
      { def: `te.flower_${name}`, at: [4 + 2 * i, 7, ON] as [number, number, number] },
    ]),
  }),
  definePlotFeature({
    id: "plot.hilltop",
    name: "plot.hilltop.name",
    text: "plot.hilltop.text",
    icon: "ui.plot.hilltop",
    weight: 2,
    minBloom: 0,
    // The middle one layer higher, with two slabs to step up on.
    fills: [
      { block: "block.dirt", from: [4, 4, GROUND], to: [7, 7, GROUND] },
      { block: "block.grass", from: [4, 4, ON], to: [7, 7, ON] },
      { block: "block.cobble_slab", from: [5, 8, ON], to: [6, 8, ON] },
    ],
    structures: [],
    tileEntities: [],
  }),
  definePlotFeature({
    id: "plot.cove",
    name: "plot.cove.name",
    text: "plot.cove.text",
    icon: "ui.plot.cove",
    weight: 2,
    minBloom: 0,
    // A notch in the north edge of the patch, one layer lower: a sheltered floor
    // with open sky beside it, good for nets.
    fills: [{ block: "block.grass", from: [4, 3, GROUND - 1], to: [7, 4, GROUND - 1] }],
    structures: [],
    tileEntities: [],
    open: [{ from: [4, 0], to: [7, 4] }],
  }),
  definePlotFeature({
    id: "plot.stone_arch",
    name: "plot.stone_arch.name",
    text: "plot.stone_arch.text",
    icon: "ui.plot.stone_arch",
    weight: 2,
    minBloom: 0,
    // 9 cobblestone: two pillars and a lintel.
    fills: [
      { block: "block.cobblestone", from: [4, 5, ON], to: [4, 5, ON + 1] },
      { block: "block.cobblestone", from: [8, 5, ON], to: [8, 5, ON + 1] },
      { block: "block.cobblestone", from: [4, 5, ON + 2], to: [8, 5, ON + 2] },
    ],
    structures: [],
    tileEntities: [],
  }),
] as const;

import { defineZoneTemplate } from "../define";
import { meadowShelfZone } from "./meadowShelf";
import { mosswoodZone } from "./mosswood";

/** v0.1 zone templates (docs/20-milestone-v0.1-spec.md, 3.1 and 3.5). */
export const zoneTemplates = [
  defineZoneTemplate({
    id: "zone.home_start",
    // 48x48 columns centered on the starter island (Bloom 1 size, docs/04-world.md).
    bounds: { minX: -22, minY: -22, maxX: 25, maxY: 25 },
    // On the grass in the middle of the south row. The top of layer 8 is h = 18.
    spawn: { x: 2.5, y: 4.5, h: 18 },
    fills: [
      { block: "block.bedrock_root", from: [2, 2, 5], to: [2, 2, 5] },
      { block: "block.dirt", from: [1, 1, 6], to: [3, 3, 6] },
      { block: "block.dirt", from: [0, 0, 7], to: [4, 4, 7] },
      { block: "block.grass", from: [0, 0, 8], to: [4, 4, 8] },
    ],
    structures: [{ structure: "structure.heartwood_tree", at: [2, 1, 9] }],
    tileEntities: [{ def: "te.azalea", at: [2, 3, 9] }],
    // A world can never run out of trees or dirt (D-045).
    giftsBeside: "te.azalea",
    gifts: [
      {
        item: "item.sapling",
        whenNone: {
          blocks: ["block.heartwood_leaves"],
          tileEntities: ["te.sapling"],
          items: ["item.sapling"],
        },
      },
      {
        item: "item.dirt",
        whenNone: { blockTags: ["soil", "farmland"], items: ["item.dirt"] },
      },
    ],
  }),
  meadowShelfZone,
  mosswoodZone,
] as const;

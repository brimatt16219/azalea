import { defineZoneTemplate } from "../define";
import { meadowShelfZone } from "./meadowShelf";
import { mosswoodZone } from "./mosswood";
import { ruinsZone } from "./ancientRuins";
import { emberZone } from "./emberCrag";
import { silentZone } from "./silentFoundry";
import { reachZone } from "./wisteriaReach";
import { arkZone } from "./overgrownArk";
import { starwatchZone } from "./starwatch";
import { stormReefZone } from "./galeRoost";
import { frostZone } from "./frostSpire";
import { duneZone } from "./duneAtoll";
import { hollowZone } from "./mushroomHollow";
import { eddyZoneTemplates } from "./eddy";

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
  hollowZone,
  duneZone,
  ruinsZone,
  frostZone,
  emberZone,
  stormReefZone,
  silentZone,
  reachZone,
  arkZone,
  starwatchZone,
  // v0.5 (3.2): a voyage's strip of sky and a drifting island are made by the
  // rules with bounds of their own; these only name their kind.
  defineZoneTemplate({
    id: "zone.voyage",
    kind: "voyage",
    bounds: { minX: 0, minY: 0, maxX: 23, maxY: 23 },
    spawn: { x: 12, y: 0.5, h: 18 },
    fills: [],
    structures: [],
    tileEntities: [],
    gifts: [],
  }),
  defineZoneTemplate({
    id: "zone.drift",
    kind: "drift",
    bounds: { minX: 0, minY: 0, maxX: 15, maxY: 15 },
    spawn: { x: 2.5, y: 8.5, h: 18 },
    fills: [],
    structures: [],
    tileEntities: [],
    gifts: [],
  }),
  ...eddyZoneTemplates,
] as const;

import { definePodOutcome } from "../define";
import { fieldsPods } from "./fields";

const seeds = (name: string, min: number, max: number) => ({
  item: `item.${name}_seeds`,
  min,
  max,
  chance: 1,
});

/**
 * What a mystery pod can do (docs/23-milestone-v0.2-spec.md, 5.7). One is
 * picked by weight. Never destructive: no outcome changes a block or a tile entity.
 */
export const podOutcomes = [
  definePodOutcome({
    id: "pod.seed_shower",
    name: "pod.seed_shower.name",
    weight: 4,
    minBloom: 0,
    // 6 to 10 mixed seeds.
    effect: {
      kind: "items",
      loot: {
        rolls: [
          seeds("turnip", 2, 3),
          seeds("carrot", 2, 3),
          seeds("flax", 1, 2),
          seeds("daisy", 1, 2),
        ],
      },
    },
  }),
  definePodOutcome({
    id: "pod.rainbow",
    name: "pod.rainbow.name",
    weight: 2,
    minBloom: 0,
    effect: { kind: "show", fx: "fx.rainbow", sec: 60 },
  }),
  definePodOutcome({
    id: "pod.butterflies",
    name: "pod.butterflies.name",
    weight: 3,
    minBloom: 0,
    effect: { kind: "grow", radius: 4 },
  }),
  definePodOutcome({
    id: "pod.gust",
    name: "pod.gust.name",
    weight: 1,
    minBloom: 0,
    effect: { kind: "gust", radius: 6, slide: 2 },
  }),
  // v0.3 stage B: a fruit sapling, once the world has bloomed.
  ...fieldsPods,
] as const;

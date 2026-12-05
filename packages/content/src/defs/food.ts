import type { Food } from "../schema";

/**
 * Every ingredient as food (docs/24-milestone-v0.3-spec.md, 5.6): its group,
 * its flavors and the energy it gives raw. Raw produce gives 6 to 12, flour
 * and sugar 4 and water nothing. The turnip, carrot, potato and bean have
 * theirs beside them in `items.ts`, from v0.3 stage A.
 */
export const FOOD = {
  wheat: { group: "grain", flavors: { earthy: 1 }, energy: 6 },
  tomato: { group: "veg", flavors: { fresh: 2, sweet: 1 }, energy: 8 },
  onion: { group: "veg", flavors: { savory: 2, spicy: 1 }, energy: 6 },
  pepper: { group: "veg", flavors: { spicy: 3 }, energy: 8 },
  pumpkin: { group: "veg", flavors: { sweet: 2, earthy: 1 }, energy: 12 },
  strawberry: { group: "fruit", flavors: { sweet: 2, fresh: 1 }, energy: 8 },
  sugar_beet: { group: "veg", flavors: { sweet: 2, earthy: 1 }, energy: 8 },
  apple: { group: "fruit", flavors: { sweet: 1, fresh: 2 }, energy: 10 },
  pear: { group: "fruit", flavors: { sweet: 2, fresh: 1 }, energy: 10 },
  cherry: { group: "fruit", flavors: { sweet: 2 }, energy: 8 },
  button_cap: { group: "fungus", flavors: { savory: 1, earthy: 1 }, energy: 8 },
  chanterelle: { group: "fungus", flavors: { savory: 2, earthy: 1 }, energy: 10 },
  glowcap: { group: "fungus", flavors: { earthy: 2, fresh: 1 }, energy: 10 },
  puffball: { group: "fungus", flavors: { savory: 1, earthy: 2 }, energy: 12 },
  flower: { group: "flower", flavors: { fresh: 1, sweet: 1 }, energy: 6 },
  flour: { group: "grain", flavors: { earthy: 1 }, energy: 4 },
  sugar: { group: "sweet", flavors: { sweet: 3 }, energy: 4 },
  water_cup: { group: "water", flavors: {}, energy: 0 },
} as const satisfies Record<string, Food>;

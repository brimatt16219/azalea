import type { Food } from "../schema";

/**
 * Every ingredient as food (docs/24-milestone-v0.3-spec.md, 5.6): its group,
 * its flavors and the health it heals raw (D-087). Raw produce gives 6 to 12, flour
 * and sugar 4 and water nothing. The turnip, carrot, potato and bean have
 * theirs beside them in `items.ts`, from v0.3 stage A.
 */
export const FOOD = {
  wheat: { group: "grain", flavors: { earthy: 1 }, heal: 6 },
  tomato: { group: "veg", flavors: { fresh: 2, sweet: 1 }, heal: 8 },
  onion: { group: "veg", flavors: { savory: 2, spicy: 1 }, heal: 6 },
  pepper: { group: "veg", flavors: { spicy: 3 }, heal: 8 },
  pumpkin: { group: "veg", flavors: { sweet: 2, earthy: 1 }, heal: 12 },
  strawberry: { group: "fruit", flavors: { sweet: 2, fresh: 1 }, heal: 8 },
  sugar_beet: { group: "veg", flavors: { sweet: 2, earthy: 1 }, heal: 8 },
  apple: { group: "fruit", flavors: { sweet: 1, fresh: 2 }, heal: 10 },
  pear: { group: "fruit", flavors: { sweet: 2, fresh: 1 }, heal: 10 },
  cherry: { group: "fruit", flavors: { sweet: 2 }, heal: 8 },
  button_cap: { group: "fungus", flavors: { savory: 1, earthy: 1 }, heal: 8 },
  chanterelle: { group: "fungus", flavors: { savory: 2, earthy: 1 }, heal: 10 },
  glowcap: { group: "fungus", flavors: { earthy: 2, fresh: 1 }, heal: 10 },
  puffball: { group: "fungus", flavors: { savory: 1, earthy: 2 }, heal: 12 },
  flower: { group: "flower", flavors: { fresh: 1, sweet: 1 }, heal: 6 },
  flour: { group: "grain", flavors: { earthy: 1 }, heal: 4 },
  sugar: { group: "sweet", flavors: { sweet: 3 }, heal: 4 },
  water_cup: { group: "water", flavors: {}, heal: 0 },
  // v0.4 stage D (docs/25-milestone-v0.4-spec.md, 5.8): from animals and the churn.
  egg: { group: "protein", flavors: { savory: 1 }, heal: 8 },
  milk: { group: "dairy", flavors: { sweet: 1, fresh: 1 }, heal: 6 },
  butter: { group: "dairy", flavors: { savory: 1, sweet: 1 }, heal: 6 },
} as const satisfies Record<string, Food>;

import { balance } from "../balance";
import type { StatId } from "../schema";

/**
 * Living armor (docs/30-milestone-v0.9-spec.md, 5.2, D-353): a sapsteel
 * hat, top or boots gains points in six traits from what its wearer does,
 * up to a budget a piece. Pure, so the sim and the client's movement
 * prediction read a piece the same way.
 */

export const LIVING_TRAITS = ["quick", "green", "steady", "deep", "tough", "keen"] as const;
export type LivingTrait = (typeof LIVING_TRAITS)[number];
/** The points a piece has earned toward each trait. */
export type LivingPoints = { readonly [Trait in LivingTrait]?: number | undefined };

type Effect = { stat: StatId; op: "add" | "mul"; value: number };

/** A trait's level, 0 to 5, from the points earned toward it. */
export function livingLevel(points: number): number {
  let level = 0;
  let spent = 0;
  for (const cost of balance.living.costs) {
    spent += cost;
    if (points < spent) break;
    level += 1;
  }
  return level;
}

/** Every point a piece has earned, across its traits. */
export const livingSpent = (points: LivingPoints): number =>
  LIVING_TRAITS.reduce((sum, trait) => sum + (points[trait] ?? 0), 0);

/** What a piece's traits give its wearer. */
export function livingEffects(points: LivingPoints): Effect[] {
  const rules = balance.living;
  const out: Effect[] = [];
  const level = (trait: LivingTrait) => livingLevel(points[trait] ?? 0);
  const quick = level("quick");
  if (quick > 0) out.push({ stat: "moveSpeed", op: "mul", value: 1 + rules.quickMove * quick });
  const green = level("green");
  if (green > 0) out.push({ stat: "cropYield", op: "add", value: rules.greenYield * green });
  const steady = level("steady");
  if (steady > 0) out.push({ stat: "workSpeed", op: "mul", value: 1 + rules.steadyCraft * steady });
  const deep = rules.deepAt.filter((at) => level("deep") >= at).length;
  if (deep > 0) {
    out.push({ stat: "magnetTiles", op: "add", value: balance.drops.magnetRadius + deep });
  }
  const tough = level("tough");
  if (tough > 0) out.push({ stat: "defense", op: "add", value: rules.toughDefense * tough });
  const keen = level("keen");
  if (keen > 0) out.push({ stat: "attackPower", op: "mul", value: 1 + rules.keenAttack * keen });
  return out;
}

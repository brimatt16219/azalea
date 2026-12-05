import { defineFluid } from "../define";
import { foundryFluids } from "./foundry";

/**
 * Fluids (docs/23-milestone-v0.2-spec.md, section 4, D-054). They live in
 * tanks and buckets and are counted in millibuckets. Nothing flows.
 */
export const fluids = [
  defineFluid({ id: "fluid.water", name: "fluid.water.name", sprite: "ui.fluid.water" }),
  defineFluid({ id: "fluid.magma", name: "fluid.magma.name", sprite: "ui.fluid.magma" }),
  ...foundryFluids,
] as const;

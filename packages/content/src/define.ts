import type {
  AspectDef,
  CallingDef,
  EnchantDef,
  QuirkDef,
  ResearchDef,
  BloomDef,
  CookRecipeDef,
  BlockDef,
  FishDef,
  FluidDef,
  ItemDef,
  MaterialDef,
  ModifierDef,
  MutationDef,
  PatternDef,
  QuestDef,
  RecipeDef,
  SeasonDef,
  SkillDef,
  SpeciesDef,
  StructureDef,
  TileEntityDef,
  ToolModifierDef,
  VillagerDef,
  ChainStepDef,
  PlotFeatureDef,
  PodOutcomeDef,
  StatusDef,
  CreatureDef,
  DungeonDef,
  MuralDef,
  MilestoneDef,
  LicenseDef,
  ProjectDef,
  ServiceDef,
  FestivalDef,
  CaravanDef,
  SkyRegionDef,
  DriftKindDef,
  EddyDef,
  IslandDef,
  RoomDef,
  WeaponDef,
  WeatherDef,
  ZoneTemplateDef,
} from "./schema";

/**
 * Definition helpers. They return the definition unchanged but keep the literal
 * type of `id`, which is what the generated id unions (BlockId, ItemId, ...)
 * are built from.
 */
export function defineBlock<const T extends BlockDef>(def: T): T {
  return def;
}
export function defineFluid<const T extends FluidDef>(def: T): T {
  return def;
}
export function defineItem<const T extends ItemDef>(def: T): T {
  return def;
}
export function defineRecipe<const T extends RecipeDef>(def: T): T {
  return def;
}
export function defineTileEntity<const T extends TileEntityDef>(def: T): T {
  return def;
}
export function defineSpecies<const T extends SpeciesDef>(def: T): T {
  return def;
}
export function defineStructure<const T extends StructureDef>(def: T): T {
  return def;
}
export function defineSkill<const T extends SkillDef>(def: T): T {
  return def;
}
export function defineModifier<const T extends ModifierDef>(def: T): T {
  return def;
}
export function defineWeather<const T extends WeatherDef>(def: T): T {
  return def;
}
export function defineSeason<const T extends SeasonDef>(def: T): T {
  return def;
}
export function defineQuest<const T extends QuestDef>(def: T): T {
  return def;
}
export function defineZoneTemplate<const T extends ZoneTemplateDef>(def: T): T {
  return def;
}
export function definePlotFeature<const T extends PlotFeatureDef>(def: T): T {
  return def;
}
export function definePodOutcome<const T extends PodOutcomeDef>(def: T): T {
  return def;
}
export function defineVillager<const T extends VillagerDef>(def: T): T {
  return def;
}
export function defineChainStep<const T extends ChainStepDef>(def: T): T {
  return def;
}
export function defineBloom<const T extends BloomDef>(def: T): T {
  return def;
}
export function defineMaterial<const T extends MaterialDef>(def: T): T {
  return def;
}
export function definePattern<const T extends PatternDef>(def: T): T {
  return def;
}
export function defineToolModifier<const T extends ToolModifierDef>(def: T): T {
  return def;
}
export function defineMutation<const T extends MutationDef>(def: T): T {
  return def;
}
export function defineCookRecipe<const T extends CookRecipeDef>(def: T): T {
  return def;
}

export function defineFish<const T extends FishDef>(def: T): T {
  return def;
}
export function defineWeapon<const T extends WeaponDef>(def: T): T {
  return def;
}
export function defineStatus<const T extends StatusDef>(def: T): T {
  return def;
}
export function defineCreature<const T extends CreatureDef>(def: T): T {
  return def;
}
export function defineRoom<const T extends RoomDef>(def: T): T {
  return def;
}
export function defineDungeon<const T extends DungeonDef>(def: T): T {
  return def;
}
export function defineMural<const T extends MuralDef>(def: T): T {
  return def;
}
export function defineMilestone<const T extends MilestoneDef>(def: T): T {
  return def;
}
export function defineLicense<const T extends LicenseDef>(def: T): T {
  return def;
}
export function defineProject<const T extends ProjectDef>(def: T): T {
  return def;
}
export function defineService<const T extends ServiceDef>(def: T): T {
  return def;
}
export function defineFestival<const T extends FestivalDef>(def: T): T {
  return def;
}
export function defineCaravan<const T extends CaravanDef>(def: T): T {
  return def;
}
export function defineSkyRegion<const T extends SkyRegionDef>(def: T): T {
  return def;
}
export function defineIsland<const T extends IslandDef>(def: T): T {
  return def;
}
export function defineDriftKind<const T extends DriftKindDef>(def: T): T {
  return def;
}
export function defineEddy<const T extends EddyDef>(def: T): T {
  return def;
}
export function defineCalling<const T extends CallingDef>(def: T): T {
  return def;
}
export function defineAspect<const T extends AspectDef>(def: T): T {
  return def;
}
export function defineResearch<const T extends ResearchDef>(def: T): T {
  return def;
}
export function defineEnchant<const T extends EnchantDef>(def: T): T {
  return def;
}
export function defineQuirk<const T extends QuirkDef>(def: T): T {
  return def;
}

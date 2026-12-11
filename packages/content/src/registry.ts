import { codexOf, museumOf } from "./collections";
import { blocks } from "./defs/blocks";
import { chainSteps } from "./defs/chains";
import { modifiers, seasons, weathers } from "./defs/calendar";
import { mutations } from "./defs/fields";
import { fluids } from "./defs/fluids";
import { species, structures } from "./defs/growth";
import { materials, toolModifiers } from "./defs/forge";
import { patterns } from "./defs/foundry";
import { items } from "./defs/items";
import { cookRecipes } from "./defs/kitchen";
import { plotFeatures } from "./defs/plots";
import { podOutcomes } from "./defs/pods";
import { quests } from "./defs/quests";
import { recipes as recipeDefs } from "./defs/recipes";
import { skills } from "./defs/skills";
import { tileEntities } from "./defs/tileEntities";
import { blooms, villagers } from "./defs/villagers";
import { statuses, weapons } from "./defs/combat";
import { EFFECTS } from "./defs/effects";
import { creatures, dungeons, murals, rooms } from "./defs/dungeons";
import { fish } from "./defs/waters";
import { zoneTemplates } from "./defs/zones";
import { licenses, milestones, projects, services } from "./defs/town";
import { ANIMALS as animals, PETS as pets } from "./defs/ranch";
import { caravans, festivals } from "./defs/festivals";
import { driftKinds, islands, regions } from "./defs/sky";
import { eddies } from "./defs/eddy";
import { callings } from "./defs/callings";
import { enchants, quirks } from "./defs/gear";
import { aspects, aspectsById, aspectsByTag, researchEntries } from "./defs/aspectry";
import { deriveAspects } from "./aspects";
import type {
  AspectDef,
  ResearchDef,
  BlockDef,
  CallingDef,
  EnchantDef,
  QuirkDef,
  BloomDef,
  CaravanDef,
  DriftKindDef,
  EddyDef,
  IslandDef,
  SkyRegionDef,
  ChainStepDef,
  CookRecipeDef,
  FestivalDef,
  FishDef,
  FluidDef,
  ItemDef,
  MaterialDef,
  ModifierDef,
  MutationDef,
  PatternDef,
  PlotFeatureDef,
  PodOutcomeDef,
  QuestDef,
  RecipeDef,
  SeasonDef,
  SkillDef,
  SpeciesDef,
  StatusDef,
  CreatureDef,
  DungeonDef,
  MuralDef,
  MilestoneDef,
  LicenseDef,
  ProjectDef,
  ServiceDef,
  AnimalDef,
  PetDef,
  RoomDef,
  StructureDef,
  TileEntityDef,
  ToolModifierDef,
  VillagerDef,
  WeaponDef,
  WeatherDef,
  ZoneTemplateDef,
} from "./schema";
import { en } from "./strings/en";

/**
 * Every recipe, as the shape they share: with some 700 of them, their literal
 * types are too many for TypeScript to read a field that only some carry.
 */
export const recipes: readonly RecipeDef[] = recipeDefs;

/**
 * Every shipped definition, by family. Add definitions with the defineX
 * helpers in `defs/` so the id unions below pick them up.
 */
export {
  blocks,
  blooms,
  chainSteps,
  cookRecipes,
  fish,
  fluids,
  items,
  materials,
  modifiers,
  mutations,
  patterns,
  plotFeatures,
  podOutcomes,
  quests,
  seasons,
  skills,
  species,
  structures,
  tileEntities,
  toolModifiers,
  villagers,
  weathers,
  zoneTemplates,
  weapons,
  statuses,
  creatures,
  rooms,
  dungeons,
  murals,
  milestones,
  licenses,
  projects,
  services,
  animals,
  pets,
  festivals,
  caravans,
  regions,
  driftKinds,
  islands,
  eddies,
  callings,
  enchants,
  quirks,
  aspects,
  researchEntries,
  aspectsByTag,
  aspectsById,
};

// Checked here, once, so that a definition with a wrong shape fails typecheck.
blocks satisfies readonly BlockDef[];
items satisfies readonly ItemDef[];
recipeDefs satisfies readonly RecipeDef[];
tileEntities satisfies readonly TileEntityDef[];
species satisfies readonly SpeciesDef[];
structures satisfies readonly StructureDef[];
zoneTemplates satisfies readonly ZoneTemplateDef[];
skills satisfies readonly SkillDef[];
quests satisfies readonly QuestDef[];
fluids satisfies readonly FluidDef[];
modifiers satisfies readonly ModifierDef[];
weathers satisfies readonly WeatherDef[];
seasons satisfies readonly SeasonDef[];
plotFeatures satisfies readonly PlotFeatureDef[];
podOutcomes satisfies readonly PodOutcomeDef[];
villagers satisfies readonly VillagerDef[];
blooms satisfies readonly BloomDef[];
materials satisfies readonly MaterialDef[];
patterns satisfies readonly PatternDef[];
toolModifiers satisfies readonly ToolModifierDef[];
mutations satisfies readonly MutationDef[];
cookRecipes satisfies readonly CookRecipeDef[];
fish satisfies readonly FishDef[];
chainSteps satisfies readonly ChainStepDef[];
weapons satisfies readonly WeaponDef[];
statuses satisfies readonly StatusDef[];
creatures satisfies readonly CreatureDef[];
rooms satisfies readonly RoomDef[];
dungeons satisfies readonly DungeonDef[];
murals satisfies readonly MuralDef[];
milestones satisfies readonly MilestoneDef[];
licenses satisfies readonly LicenseDef[];
projects satisfies readonly ProjectDef[];
services satisfies readonly ServiceDef[];
animals satisfies readonly AnimalDef[];
pets satisfies readonly PetDef[];
festivals satisfies readonly FestivalDef[];
caravans satisfies readonly CaravanDef[];
regions satisfies readonly SkyRegionDef[];
driftKinds satisfies readonly DriftKindDef[];
islands satisfies readonly IslandDef[];
eddies satisfies readonly EddyDef[];
callings satisfies readonly CallingDef[];
enchants satisfies readonly EnchantDef[];
quirks satisfies readonly QuirkDef[];
aspects satisfies readonly AspectDef[];
researchEntries satisfies readonly ResearchDef[];

/** String literal unions of every shipped id. */
export type BlockId = (typeof blocks)[number]["id"];
export type ItemId = (typeof items)[number]["id"];
export type RecipeId = (typeof recipeDefs)[number]["id"];
export type TileEntityId = (typeof tileEntities)[number]["id"];
export type SpeciesId = (typeof species)[number]["id"];
export type StructureId = (typeof structures)[number]["id"];
export type ZoneTemplateId = (typeof zoneTemplates)[number]["id"];
export type SkillId = (typeof skills)[number]["id"];
export type QuestId = (typeof quests)[number]["id"];
export type FluidId = (typeof fluids)[number]["id"];
export type ModifierId = (typeof modifiers)[number]["id"];
export type WeatherId = (typeof weathers)[number]["id"];
export type SeasonId = (typeof seasons)[number]["id"];
export type PlotFeatureId = (typeof plotFeatures)[number]["id"];
export type PodOutcomeId = (typeof podOutcomes)[number]["id"];
export type VillagerId = (typeof villagers)[number]["id"];
export type BloomId = (typeof blooms)[number]["id"];
export type ChainStepId = (typeof chainSteps)[number]["id"];
export type MaterialId = (typeof materials)[number]["id"];
export type ToolModifierId = (typeof toolModifiers)[number]["id"];
export type MutationId = (typeof mutations)[number]["id"];
export type CookRecipeId = (typeof cookRecipes)[number]["id"];
export type FishId = (typeof fish)[number]["id"];
export type WeaponId = (typeof weapons)[number]["id"];
export type StatusId = (typeof statuses)[number]["id"];
export type CreatureId = (typeof creatures)[number]["id"];
export type DungeonId = (typeof dungeons)[number]["id"];
export type MilestoneId = (typeof milestones)[number]["id"];
export type LicenseId = (typeof licenses)[number]["id"];
export type ProjectId = (typeof projects)[number]["id"];
export type ServiceId = (typeof services)[number]["id"];
export type AnimalId = (typeof animals)[number]["id"];
export type PetId = (typeof pets)[number]["id"];
export type FestivalId = (typeof festivals)[number]["id"];
export type CaravanId = (typeof caravans)[number]["id"];
export type SkyRegionId = (typeof regions)[number]["id"];
export type DriftKindId = (typeof driftKinds)[number]["id"];
export type EddyId = (typeof eddies)[number]["id"];
/** Callings (v0.7, 5.1). */
export type CallingId = (typeof callings)[number]["id"];
/** Enchants (v0.7, 5.7). */
export type EnchantId = (typeof enchants)[number]["id"];
export type QuirkId = (typeof quirks)[number]["id"];
/** Aspects and the Field Journal (v0.7, 5.6). */
export type AspectId = (typeof aspects)[number]["id"];
export type ResearchId = (typeof researchEntries)[number]["id"];
/** Biome islands (v0.5, 5.6). */
export type IslandId = (typeof islands)[number]["id"];

/** The id of the zone every world starts with: the shared home island. */
export const HOME_ZONE = "home";

/** The template every new world's home island is made from. */
export const HOME_TEMPLATE: ZoneTemplateId = "zone.home_start";

export interface Starter {
  blocks: readonly string[];
  tileEntities: readonly string[];
  items: readonly string[];
}

/** What a zone made from this template contains before anyone touches it. */
export function starterOf(
  template: ZoneTemplateDef | undefined,
  allStructures: readonly StructureDef[],
): Starter {
  if (!template) return { blocks: [], tileEntities: [], items: [] };
  const blockIds = new Set(template.fills.map((fill) => fill.block));
  for (const placed of template.structures) {
    const structure = allStructures.find((s) => s.id === placed.structure);
    for (const cell of structure?.cells ?? []) blockIds.add(cell.block);
  }
  return {
    blocks: [...blockIds],
    tileEntities: [...new Set(template.tileEntities.map((te) => te.def))],
    items: [],
  };
}

/** What a brand new world contains. Seeds the reachability check. */
export const starter = starterOf(
  zoneTemplates.find((zone) => zone.id === HOME_TEMPLATE),
  structures,
);

export const content = {
  effects: EFFECTS,
  blocks,
  items,
  recipes,
  tileEntities,
  species,
  structures,
  zoneTemplates,
  skills,
  modifiers,
  quests,
  fluids,
  weathers,
  seasons,
  plotFeatures,
  podOutcomes,
  villagers,
  blooms,
  materials,
  patterns,
  toolModifiers,
  mutations,
  cookRecipes,
  fish,
  chainSteps,
  weapons,
  statuses,
  creatures,
  rooms,
  dungeons,
  murals,
  milestones,
  licenses,
  projects,
  services,
  animals,
  pets,
  festivals,
  caravans,
  regions,
  driftKinds,
  islands,
  eddies,
  callings,
  enchants,
  quirks,
  aspects,
  research: researchEntries,
  aspectsByTag,
  aspectsById,
  strings: en,
  starter,
};

/** The codex and the museum, worked out from the rest of the content (v0.8, 5.10, D-308). */
export const codex = codexOf({ items, species, fish, creatures, cookRecipes, islands, mutations });
export const museum = museumOf(
  { items, species, fish, creatures, cookRecipes, islands, mutations },
  codex,
);

/** The aspects of every item, block, piece and creature that carries any (v0.7, 4, D-236). */
export const thingAspects = deriveAspects({
  items,
  recipes,
  blocks,
  tileEntities,
  creatures,
  byTag: aspectsByTag,
  byId: aspectsById,
});

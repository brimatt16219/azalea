import type {
  CaravanDef,
  DriftKindDef,
  IslandDef,
  EddyDef,
  SkyRegionDef,
  FestivalDef,
  AnimalDef,
  PetDef,
  CallingDef,
  EnchantDef,
  QuirkDef,
  FishDef,
  LicenseDef,
  ServiceDef,
  MilestoneDef,
  ProjectDef,
  BlockDef,
  ChainStepDef,
  BloomDef,
  CookRecipeDef,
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
  StructureDef,
  TileEntityDef,
  ToolModifierDef,
  VillagerDef,
  WeatherDef,
  ZoneTemplateDef,
  WeaponDef,
  StatusDef,
  CreatureDef,
  DungeonDef,
  RoomDef,
  AspectDef,
  AspectAmount,
  ResearchDef,
} from "@azalea/content";
import { deriveAspects, type AspectTable } from "@azalea/content";
import { createZoneLookups, type ZoneLookups } from "../world/zone";

/** The content families the rules read. `typeof content` fits this. */
export interface GameContent {
  readonly blocks: readonly BlockDef[];
  readonly items: readonly ItemDef[];
  readonly recipes: readonly RecipeDef[];
  readonly tileEntities: readonly TileEntityDef[];
  readonly species: readonly SpeciesDef[];
  readonly structures: readonly StructureDef[];
  readonly zoneTemplates: readonly ZoneTemplateDef[];
  readonly skills?: readonly SkillDef[];
  readonly quests?: readonly QuestDef[];
  readonly modifiers?: readonly ModifierDef[];
  readonly weathers?: readonly WeatherDef[];
  readonly seasons?: readonly SeasonDef[];
  readonly plotFeatures?: readonly PlotFeatureDef[];
  readonly podOutcomes?: readonly PodOutcomeDef[];
  readonly villagers?: readonly VillagerDef[];
  readonly projects?: readonly ProjectDef[];
  readonly milestones?: readonly MilestoneDef[];
  readonly licenses?: readonly LicenseDef[];
  readonly services?: readonly ServiceDef[];
  readonly animals?: readonly AnimalDef[];
  readonly pets?: readonly PetDef[];
  readonly callings?: readonly CallingDef[];
  /** Enchants (v0.7, 5.7). */
  readonly enchants?: readonly EnchantDef[];
  readonly quirks?: readonly QuirkDef[];
  readonly festivals?: readonly FestivalDef[];
  readonly caravans?: readonly CaravanDef[];
  readonly regions?: readonly SkyRegionDef[];
  readonly driftKinds?: readonly DriftKindDef[];
  readonly islands?: readonly IslandDef[];
  readonly eddies?: readonly EddyDef[];
  readonly blooms?: readonly BloomDef[];
  readonly rooms?: readonly RoomDef[];
  readonly dungeons?: readonly DungeonDef[];
  readonly materials?: readonly MaterialDef[];
  readonly toolModifiers?: readonly ToolModifierDef[];
  readonly fluids?: readonly FluidDef[];
  readonly patterns?: readonly PatternDef[];
  readonly mutations?: readonly MutationDef[];
  readonly cookRecipes?: readonly CookRecipeDef[];
  readonly fish?: readonly FishDef[];
  readonly chainSteps?: readonly ChainStepDef[];
  readonly weapons?: readonly WeaponDef[];
  readonly statuses?: readonly StatusDef[];
  readonly creatures?: readonly CreatureDef[];
  /** Aspectry (v0.7, 5.6): the twelve aspects, the Field Journal and the tables aspects come from. */
  readonly aspects?: readonly AspectDef[];
  readonly research?: readonly ResearchDef[];
  readonly aspectsByTag?: AspectTable;
  readonly aspectsById?: AspectTable;
}

/** Id lookups for every family, built once per content set. */
export interface GameLookups extends ZoneLookups {
  item(id: string): ItemDef | undefined;
  recipe(id: string): RecipeDef | undefined;
  species(id: string): SpeciesDef | undefined;
  zoneTemplate(id: string): ZoneTemplateDef | undefined;
  blockDef(id: string): BlockDef | undefined;
  skill(id: string): SkillDef | undefined;
  quest(id: string): QuestDef | undefined;
  modifier(id: string): ModifierDef | undefined;
  weather(id: string): WeatherDef | undefined;
  plotFeature(id: string): PlotFeatureDef | undefined;
  readonly plotFeatures: readonly PlotFeatureDef[];
  readonly podOutcomes: readonly PodOutcomeDef[];
  /** In the order they follow each other. */
  readonly seasons: readonly SeasonDef[];
  /** Every species, in the order they are defined (crosses, v0.8, 5.1). */
  readonly allSpecies: readonly SpeciesDef[];
  readonly blocks: readonly BlockDef[];
  readonly items: readonly ItemDef[];
  /** What makes a block ripen faster: what the tree it grows on likes (6.6). */
  likesOf(block: string): { near: string; within: number; factor: number } | undefined;
  /** The recipes of one station, in the order they are defined. */
  recipesAt(station: string): readonly RecipeDef[];
  readonly skills: readonly SkillDef[];
  /** In the order they are defined, which is the order they are checked in. */
  readonly quests: readonly QuestDef[];
  /** In the order they are defined, which is the order they move in. */
  readonly villagers: readonly VillagerDef[];
  /** The community projects (5.6), in the order they are defined. */
  readonly projects: readonly ProjectDef[];
  project(id: string): ProjectDef | undefined;
  /** Merit's milestones (5.5), daily and lifetime, in the order they are defined. */
  readonly milestones: readonly MilestoneDef[];
  milestone(id: string): MilestoneDef | undefined;
  license(id: string): LicenseDef | undefined;
  /** The villagers' services (5.17). */
  service(id: string): ServiceDef | undefined;
  /** Barn animals and pets (5.9). */
  animal(id: string): AnimalDef | undefined;
  pet(id: string): PetDef | undefined;
  /** The callings (v0.7, 5.1), in the order they are defined. */
  readonly callings: readonly CallingDef[];
  calling(id: string): CallingDef | undefined;
  /** The enchants (v0.7, 5.7), in the order they are defined. */
  readonly enchants: readonly EnchantDef[];
  enchant(id: string): EnchantDef | undefined;
  /** The quirks of found gear (v0.7, 5.11). */
  readonly quirks: readonly QuirkDef[];
  quirk(id: string): QuirkDef | undefined;
  /** Festivals and the sky caravan (5.4, 5.14). */
  readonly festivals: readonly FestivalDef[];
  readonly caravans: readonly CaravanDef[];
  /** The sky chart and its drifting islands (v0.5, 5.5 and 5.7). */
  readonly regions: readonly SkyRegionDef[];
  region(id: string): SkyRegionDef | undefined;
  driftKind(id: string): DriftKindDef | undefined;
  readonly islands: readonly IslandDef[];
  island(id: string): IslandDef | undefined;
  /** The Eddy (5.10). */
  readonly eddies: readonly EddyDef[];
  /** Every named and plain cooking recipe (6.7). */
  readonly cookRecipes: readonly CookRecipeDef[];
  fishDef(id: string): FishDef | undefined;
  villager(id: string): VillagerDef | undefined;
  /** The Bloom that opens a petal, by its index (1 to 5). */
  bloom(index: number): BloomDef | undefined;
  material(id: string): MaterialDef | undefined;
  toolModifier(id: string): ToolModifierDef | undefined;
  /** The tool modifier an item adds at the Tool Bench. */
  toolModifierOf(item: string): ToolModifierDef | undefined;
  /** The tool item of a kind with a head of a material: what the Tool Bench makes. */
  toolItem(kind: string, head: string): ItemDef | undefined;
  fluid(id: string): FluidDef | undefined;
  /** Fluids that are alloys, in the order they are defined. */
  readonly alloys: readonly FluidDef[];
  pattern(id: string): PatternDef | undefined;
  /** In the order they are defined, which is the order a harvest rolls them in (6.5). */
  readonly mutations: readonly MutationDef[];
  mutation(id: string): MutationDef | undefined;
  cookRecipe(id: string): CookRecipeDef | undefined;
  /** The named recipes of one cooking station, in the order they are tried (6.7). */
  cookRecipesAt(station: string): readonly CookRecipeDef[];
  /** Every fish, in the order they are defined (6.8). */
  readonly fish: readonly FishDef[];
  /** A villager's story step by its number (1 on), v0.4 (5.3). */
  chainStep(villager: string, step: number): ChainStepDef | undefined;
  /** Combat (v0.4, 5.11). */
  weapon(id: string): WeaponDef | undefined;
  status(id: string): StatusDef | undefined;
  creature(id: string): CreatureDef | undefined;
  /** Dungeon maps (v0.4, 5.12). */
  room(id: string): RoomDef | undefined;
  dungeon(id: string): DungeonDef | undefined;
  /** The dungeon whose island a zone template is. */
  dungeonOf(template: string): DungeonDef | undefined;
  /** Aspectry (v0.7, 5.6). */
  readonly aspects: readonly AspectDef[];
  aspect(id: string): AspectDef | undefined;
  research(id: string): ResearchDef | undefined;
  /** What a thing (an item, block, tile entity or creature) is made of, from tags and recipes. */
  aspectsOf(id: string): readonly AspectAmount[];
}

const cache = new WeakMap<GameContent, GameLookups>();

export function gameLookups(content: GameContent): GameLookups {
  const cached = cache.get(content);
  if (cached) return cached;

  const byId = <T extends { id: string }>(defs: readonly T[]) =>
    new Map(defs.map((def) => [def.id, def]));
  const items = byId(content.items);
  const recipes = byId(content.recipes);
  const species = byId(content.species);
  const zoneTemplates = byId(content.zoneTemplates);
  const blocks = byId(content.blocks);
  const skills = byId(content.skills ?? []);
  const quests = byId(content.quests ?? []);
  const modifiers = byId(content.modifiers ?? []);
  const weathers = byId(content.weathers ?? []);
  const plotFeatures = byId(content.plotFeatures ?? []);
  const villagers = byId(content.villagers ?? []);
  const blooms = new Map((content.blooms ?? []).map((def) => [def.index, def]));
  const materials = byId(content.materials ?? []);
  const toolModifiers = byId(content.toolModifiers ?? []);
  const fluids = byId(content.fluids ?? []);
  const patterns = byId(content.patterns ?? []);
  const mutations = byId(content.mutations ?? []);
  const weapons = byId(content.weapons ?? []);
  const statuses = byId(content.statuses ?? []);
  const creatures = byId(content.creatures ?? []);
  const rooms = byId(content.rooms ?? []);
  const dungeons = byId(content.dungeons ?? []);
  const dungeonByTemplate = new Map((content.dungeons ?? []).map((one) => [one.template, one]));
  const modifierByItem = new Map((content.toolModifiers ?? []).map((def) => [def.item, def]));
  const toolItems = new Map<string, ItemDef>();
  for (const item of content.items) {
    if (item.tool) toolItems.set(`${item.tool.kind} ${item.tool.parts.head}`, item);
  }
  const byStation = new Map<string, RecipeDef[]>();
  for (const recipe of content.recipes) {
    const list = byStation.get(recipe.station) ?? [];
    list.push(recipe);
    byStation.set(recipe.station, list);
  }

  const cookRecipes = byId(content.cookRecipes ?? []);
  const cookByStation = new Map<string, CookRecipeDef[]>();
  for (const recipe of content.cookRecipes ?? []) {
    const list = cookByStation.get(recipe.station) ?? [];
    list.push(recipe);
    cookByStation.set(recipe.station, list);
  }

  const structures = byId(content.structures);
  const milestoneById = byId(content.milestones ?? []);
  const likes = new Map<string, { near: string; within: number; factor: number }>();
  for (const grown of content.species) {
    if (grown.kind !== "tree" || !grown.likes) continue;
    for (const cell of structures.get(grown.structure)?.cells ?? []) {
      if (blocks.get(cell.block)?.becomes?.ripe) likes.set(cell.block, grown.likes);
    }
  }

  let things: ReadonlyMap<string, readonly AspectAmount[]> | undefined;
  const thingAspects = (): ReadonlyMap<string, readonly AspectAmount[]> => {
    things ??= deriveAspects({
      items: content.items,
      recipes: content.recipes,
      blocks: content.blocks,
      tileEntities: content.tileEntities,
      creatures: content.creatures ?? [],
      byTag: content.aspectsByTag ?? {},
      byId: content.aspectsById ?? {},
    });
    return things;
  };

  const lookups: GameLookups = {
    ...createZoneLookups(content),
    item: (id) => items.get(id),
    recipe: (id) => recipes.get(id),
    species: (id) => species.get(id),
    zoneTemplate: (id) => zoneTemplates.get(id),
    blockDef: (id) => blocks.get(id),
    skill: (id) => skills.get(id),
    quest: (id) => quests.get(id),
    modifier: (id) => modifiers.get(id),
    weather: (id) => weathers.get(id),
    plotFeature: (id) => plotFeatures.get(id),
    plotFeatures: content.plotFeatures ?? [],
    podOutcomes: content.podOutcomes ?? [],
    seasons: content.seasons ?? [],
    allSpecies: content.species,
    blocks: content.blocks,
    items: content.items,
    likesOf: (block) => likes.get(block),
    recipesAt: (station) => byStation.get(station) ?? [],
    skills: content.skills ?? [],
    quests: content.quests ?? [],
    villagers: content.villagers ?? [],
    projects: content.projects ?? [],
    project: (id) => (content.projects ?? []).find((def) => def.id === id),
    milestones: content.milestones ?? [],
    milestone: (id) => milestoneById.get(id),
    license: (id) => (content.licenses ?? []).find((def) => def.id === id),
    service: (id) => (content.services ?? []).find((def) => def.id === id),
    animal: (id) => (content.animals ?? []).find((def) => def.id === id),
    pet: (id) => (content.pets ?? []).find((def) => def.id === id),
    callings: content.callings ?? [],
    calling: (id) => (content.callings ?? []).find((def) => def.id === id),
    enchants: content.enchants ?? [],
    enchant: (id) => (content.enchants ?? []).find((def) => def.id === id),
    quirks: content.quirks ?? [],
    quirk: (id) => (content.quirks ?? []).find((def) => def.id === id),
    festivals: content.festivals ?? [],
    caravans: content.caravans ?? [],
    regions: content.regions ?? [],
    region: (id) => (content.regions ?? []).find((def) => def.id === id),
    driftKind: (id) => (content.driftKinds ?? []).find((def) => def.id === id),
    islands: content.islands ?? [],
    island: (id) => (content.islands ?? []).find((def) => def.id === id),
    eddies: content.eddies ?? [],
    cookRecipes: content.cookRecipes ?? [],
    fishDef: (id) => (content.fish ?? []).find((def) => def.id === id),
    villager: (id) => villagers.get(id),
    chainStep: (villager, step) =>
      (content.chainSteps ?? []).find((one) => one.villager === villager && one.step === step),
    bloom: (index) => blooms.get(index),
    material: (id) => materials.get(id),
    toolModifier: (id) => toolModifiers.get(id),
    toolModifierOf: (item) => modifierByItem.get(item),
    toolItem: (kind, head) => toolItems.get(`${kind} ${head}`),
    fluid: (id) => fluids.get(id),
    alloys: (content.fluids ?? []).filter((fluid) => fluid.alloy !== undefined),
    pattern: (id) => patterns.get(id),
    mutations: content.mutations ?? [],
    mutation: (id) => mutations.get(id),
    cookRecipe: (id) => cookRecipes.get(id),
    cookRecipesAt: (station) => cookByStation.get(station) ?? [],
    aspects: content.aspects ?? [],
    aspect: (id) => (content.aspects ?? []).find((def) => def.id === id),
    research: (id) => (content.research ?? []).find((def) => def.id === id),
    aspectsOf: (id) => thingAspects().get(id) ?? [],
    fish: content.fish ?? [],
    weapon: (id) => weapons.get(id),
    status: (id) => statuses.get(id),
    creature: (id) => creatures.get(id),
    room: (id) => rooms.get(id),
    dungeon: (id) => dungeons.get(id),
    dungeonOf: (template) => dungeonByTemplate.get(template),
  };
  cache.set(content, lookups);
  return lookups;
}

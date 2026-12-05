import type {
  BlockDef,
  BloomDef,
  ItemDef,
  ModifierDef,
  PlotFeatureDef,
  PodOutcomeDef,
  QuestDef,
  RecipeDef,
  SeasonDef,
  SkillDef,
  SpeciesDef,
  StructureDef,
  TileEntityDef,
  VillagerDef,
  WeatherDef,
  ZoneTemplateDef,
} from "@azalea/content";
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
  readonly blooms?: readonly BloomDef[];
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
  villager(id: string): VillagerDef | undefined;
  /** The Bloom that opens a petal, by its index (1 to 5). */
  bloom(index: number): BloomDef | undefined;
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
  const byStation = new Map<string, RecipeDef[]>();
  for (const recipe of content.recipes) {
    const list = byStation.get(recipe.station) ?? [];
    list.push(recipe);
    byStation.set(recipe.station, list);
  }

  const structures = byId(content.structures);
  const likes = new Map<string, { near: string; within: number; factor: number }>();
  for (const grown of content.species) {
    if (grown.kind !== "tree" || !grown.likes) continue;
    for (const cell of structures.get(grown.structure)?.cells ?? []) {
      if (blocks.get(cell.block)?.becomes?.ripe) likes.set(cell.block, grown.likes);
    }
  }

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
    blocks: content.blocks,
    items: content.items,
    likesOf: (block) => likes.get(block),
    recipesAt: (station) => byStation.get(station) ?? [],
    skills: content.skills ?? [],
    quests: content.quests ?? [],
    villagers: content.villagers ?? [],
    villager: (id) => villagers.get(id),
    bloom: (index) => blooms.get(index),
  };
  cache.set(content, lookups);
  return lookups;
}

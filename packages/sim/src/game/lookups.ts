import type {
  BlockDef,
  ItemDef,
  RecipeDef,
  SpeciesDef,
  StructureDef,
  TileEntityDef,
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
}

/** Id lookups for every family, built once per content set. */
export interface GameLookups extends ZoneLookups {
  item(id: string): ItemDef | undefined;
  recipe(id: string): RecipeDef | undefined;
  species(id: string): SpeciesDef | undefined;
  zoneTemplate(id: string): ZoneTemplateDef | undefined;
  blockDef(id: string): BlockDef | undefined;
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

  const lookups: GameLookups = {
    ...createZoneLookups(content),
    item: (id) => items.get(id),
    recipe: (id) => recipes.get(id),
    species: (id) => species.get(id),
    zoneTemplate: (id) => zoneTemplates.get(id),
    blockDef: (id) => blocks.get(id),
  };
  cache.set(content, lookups);
  return lookups;
}

import type { z } from "zod";
import { checkReachability } from "./reachability";
import {
  BlockDefSchema,
  ItemDefSchema,
  RecipeDefSchema,
  TileEntityDefSchema,
  type BlockDef,
  type Condition,
  type ItemDef,
  type ItemRef,
  type RecipeDef,
  type TileEntityDef,
} from "./schema";

export type ContentIssueCode =
  "schema" | "duplicate_id" | "dangling_ref" | "missing_string" | "missing_sprite" | "unreachable";

export interface ContentIssue {
  code: ContentIssueCode;
  /** Where the problem is, for example "recipes[recipe.planks].inputs[0]". */
  path: string;
  message: string;
}

/** Unvalidated definitions, as authored. */
export interface RawContent {
  blocks: readonly unknown[];
  items: readonly unknown[];
  recipes: readonly unknown[];
  tileEntities: readonly unknown[];
  strings: Readonly<Record<string, string>>;
  starter?: {
    blocks: readonly string[];
    tileEntities: readonly string[];
    items: readonly string[];
  };
}

export interface ValidateOptions {
  /** Sprite ids produced by the art pipeline. Sprite references are not checked when absent. */
  spriteIds?: ReadonlySet<string>;
}

export interface ValidationResult {
  ok: boolean;
  issues: ContentIssue[];
  counts: { blocks: number; items: number; recipes: number; tileEntities: number; strings: number };
}

/**
 * Validates a whole content set: shape of every definition, unique ids,
 * every referenced id, string key and sprite exists, and every item and
 * recipe is reachable from the starter island.
 */
export function validateContent(raw: RawContent, options: ValidateOptions = {}): ValidationResult {
  const issues: ContentIssue[] = [];
  const report = (code: ContentIssueCode, path: string, message: string) =>
    issues.push({ code, path, message });

  function parseFamily<T extends { id: string }>(
    family: string,
    schema: z.ZodType<T>,
    defs: readonly unknown[],
  ): T[] {
    const parsed: T[] = [];
    const seen = new Set<string>();
    defs.forEach((def, index) => {
      const result = schema.safeParse(def);
      if (!result.success) {
        const label = labelOf(def) ?? String(index);
        for (const issue of result.error.issues) {
          const field = issue.path.length > 0 ? `.${issue.path.join(".")}` : "";
          report("schema", `${family}[${label}]${field}`, issue.message);
        }
        return;
      }
      if (seen.has(result.data.id)) {
        report("duplicate_id", `${family}[${result.data.id}]`, "this id is defined more than once");
        return;
      }
      seen.add(result.data.id);
      parsed.push(result.data);
    });
    return parsed;
  }

  const blocks = parseFamily<BlockDef>("blocks", BlockDefSchema, raw.blocks);
  const items = parseFamily<ItemDef>("items", ItemDefSchema, raw.items);
  const recipes = parseFamily<RecipeDef>("recipes", RecipeDefSchema, raw.recipes);
  const tileEntities = parseFamily<TileEntityDef>(
    "tileEntities",
    TileEntityDefSchema,
    raw.tileEntities,
  );

  const blockIds = new Set(blocks.map((b) => b.id));
  const itemIds = new Set(items.map((i) => i.id));
  const tileEntityIds = new Set(tileEntities.map((t) => t.id));
  const itemTags = new Set(items.flatMap((i) => i.tags));
  const stations = new Set(
    tileEntities.flatMap((te) =>
      te.components.flatMap((c) => (c.kind === "processor" ? [c.station] : [])),
    ),
  );

  const checkItem = (path: string, id: string) => {
    if (!itemIds.has(id)) report("dangling_ref", path, `item "${id}" is not defined`);
  };
  const checkPlaceable = (path: string, id: string) => {
    const known = id.startsWith("block.") ? blockIds.has(id) : tileEntityIds.has(id);
    if (!known) report("dangling_ref", path, `"${id}" is not defined`);
  };
  const checkItemRef = (path: string, ref: ItemRef) => {
    if ("item" in ref) checkItem(path, ref.item);
    else if (!itemTags.has(ref.tag)) {
      report("dangling_ref", path, `no item has the tag "${ref.tag}"`);
    }
  };
  const checkCondition = (path: string, condition: Condition | undefined) => {
    if (condition === undefined) return;
    if ("all" in condition) condition.all.forEach((c, i) => checkCondition(`${path}.all[${i}]`, c));
    else if ("any" in condition) {
      condition.any.forEach((c, i) => checkCondition(`${path}.any[${i}]`, c));
    } else if ("not" in condition) checkCondition(`${path}.not`, condition.not);
    else if ("hasItem" in condition) checkItemRef(`${path}.hasItem`, condition.hasItem);
    else if ("crafted" in condition) checkItem(`${path}.crafted`, condition.crafted);
    else if ("placed" in condition) checkPlaceable(`${path}.placed`, condition.placed);
    // Flags, skills, seasons, weather, villagers, codex sets and creatures are
    // checked here once those definition families exist.
  };
  const checkString = (path: string, key: string) => {
    if (!(key in raw.strings)) {
      report("missing_string", path, `string "${key}" is not in the strings table`);
    }
  };
  const checkSprite = (path: string, sprite: string) => {
    if (options.spriteIds && !options.spriteIds.has(sprite)) {
      report("missing_sprite", path, `sprite "${sprite}" does not exist`);
    }
  };

  for (const block of blocks) {
    const path = `blocks[${block.id}]`;
    checkString(`${path}.name`, block.name);
    checkSprite(`${path}.sprite`, block.sprite);
    block.drops.rolls.forEach((roll, i) => {
      checkItem(`${path}.drops.rolls[${i}].item`, roll.item);
      checkCondition(`${path}.drops.rolls[${i}].requires`, roll.requires);
    });
  }

  for (const item of items) {
    const path = `items[${item.id}]`;
    checkString(`${path}.name`, item.name);
    checkString(`${path}.description`, item.description);
    checkSprite(`${path}.sprite`, item.sprite);
    if (item.places !== undefined) checkPlaceable(`${path}.places`, item.places);
  }

  for (const recipe of recipes) {
    const path = `recipes[${recipe.id}]`;
    if (recipe.station !== "hand" && !stations.has(recipe.station)) {
      report(
        "dangling_ref",
        `${path}.station`,
        `no tile entity provides the station "${recipe.station}"`,
      );
    }
    recipe.inputs.forEach((input, i) => checkItemRef(`${path}.inputs[${i}]`, input.ref));
    recipe.outputs.forEach((output, i) => checkItem(`${path}.outputs[${i}].item`, output.item));
    checkCondition(`${path}.requires`, recipe.requires);
  }

  for (const te of tileEntities) {
    const path = `tileEntities[${te.id}]`;
    checkString(`${path}.name`, te.name);
    checkSprite(`${path}.sprite`, te.sprite);
  }

  const starter = raw.starter ?? { blocks: [], tileEntities: [], items: [] };
  starter.blocks.forEach((id, i) => checkPlaceable(`starter.blocks[${i}]`, id));
  starter.tileEntities.forEach((id, i) => checkPlaceable(`starter.tileEntities[${i}]`, id));
  starter.items.forEach((id, i) => checkItem(`starter.items[${i}]`, id));

  // Reachability is only meaningful once references resolve.
  if (issues.length === 0) {
    const reach = checkReachability({ blocks, items, recipes, tileEntities, starter });
    for (const id of reach.unreachableItems) {
      report("unreachable", `items[${id}]`, "cannot be obtained from the starter island");
    }
    for (const id of reach.unreachableRecipes) {
      report("unreachable", `recipes[${id}]`, "can never be crafted from the starter island");
    }
  }

  return {
    ok: issues.length === 0,
    issues,
    counts: {
      blocks: blocks.length,
      items: items.length,
      recipes: recipes.length,
      tileEntities: tileEntities.length,
      strings: Object.keys(raw.strings).length,
    },
  };
}

function labelOf(def: unknown): string | undefined {
  if (typeof def === "object" && def !== null && "id" in def && typeof def.id === "string") {
    return def.id;
  }
  return undefined;
}

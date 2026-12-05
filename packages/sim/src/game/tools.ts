import type { ItemDef, MaterialDef, ToolModifierDef } from "@azalea/content";
import type { Balance } from "../context";
import type { ToolInstance } from "../world/tileEntities";

/**
 * Modular tools (docs/24-milestone-v0.3-spec.md, 6.3, D-076). A tool's
 * numbers are never stored: they are worked out here from its parts,
 * quality, level and modifiers. Pure, so the client shows the same numbers
 * the host plays by.
 */

export type ToolRules = Balance["tools"];

/** What these functions read of the content. `GameLookups` fits this. */
export interface ToolLookups {
  item(id: string): ItemDef | undefined;
  material(id: string): MaterialDef | undefined;
  toolModifier(id: string): ToolModifierDef | undefined;
}

export interface ToolStats {
  readonly kind: string;
  /** The `minTier` of the blocks it can break: its head's material. */
  readonly tier: number;
  /** Takes the place of the bare hand's power in the break time. */
  readonly speed: number;
  readonly maxDurability: number;
  /** Every distinct material in it, once each, in head, handle, binding order. */
  readonly materials: readonly MaterialDef[];
  readonly modifiers: readonly { readonly def: ToolModifierDef; readonly level: number }[];
  readonly silken: boolean;
  /** Modifier slots its level has opened, and how many are taken. */
  readonly slots: number;
  readonly usedSlots: number;
}

/** The level a tool is at with this much XP. */
export function toolLevelFor(rules: ToolRules, xp: number): number {
  const passed = rules.xpToLevel.filter((needed) => xp >= needed).length;
  return Math.min(rules.maxLevel, 1 + passed);
}

/** Modifier slots a tool of this level has. */
export function modifierSlots(rules: ToolRules, level: number): number {
  return rules.modifierLevels.filter((at) => level >= at).length;
}

export function toolStats(lookups: ToolLookups, rules: ToolRules, tool: ToolInstance): ToolStats {
  const head = lookups.material(tool.parts.head);
  const handle = lookups.material(tool.parts.handle);
  const binding = lookups.material(tool.parts.binding);
  const modifiers = tool.modifiers.flatMap((held) => {
    const def = lookups.toolModifier(held.id);
    return def ? [{ def, level: held.level }] : [];
  });
  const haste = modifiers.reduce((sum, held) => sum + (held.def.speed ?? 0) * held.level, 0);
  const quality = tool.quality - 1;
  const speed =
    (head?.head.speed ?? rules.handPower) *
    (1 + rules.qualitySpeed * quality) *
    (1 + rules.speedPerLevel * (tool.level - 1)) *
    (1 + haste);
  const maxDurability = Math.max(
    1,
    Math.round(
      ((head?.head.durability ?? 0) + (binding?.binding.durability ?? 0)) *
        (handle?.handle.durabilityMul ?? 1) *
        (1 + rules.qualityDurability * quality),
    ),
  );
  const materials: MaterialDef[] = [];
  for (const material of [head, handle, binding]) {
    if (material && !materials.includes(material)) materials.push(material);
  }
  return {
    kind: tool.kind,
    tier: head?.tier ?? 0,
    speed,
    maxDurability,
    materials,
    modifiers,
    silken: modifiers.some((held) => held.def.silken === true),
    slots: modifierSlots(rules, tool.level),
    usedSlots: tool.modifiers.reduce((sum, held) => sum + held.level, 0),
  };
}

/** A brand new tool of an item: its own parts, level 1, full durability (and a full can). */
export function freshTool(
  lookups: ToolLookups,
  rules: ToolRules,
  tool: NonNullable<ItemDef["tool"]>,
  quality = 1,
): ToolInstance {
  const base: ToolInstance = {
    kind: tool.kind,
    parts: { ...tool.parts },
    quality,
    durability: 0,
    xp: 0,
    level: 1,
    modifiers: [],
    ...(tool.kind === "can" ? { water: rules.canUses } : {}),
  };
  return { ...base, durability: toolStats(lookups, rules, base).maxDurability };
}

/**
 * The tool on a stack, or undefined when it holds no tool. A stack from
 * before modular tools (plain `durability`) reads as a fresh tool with that
 * much wear left, so nothing older ever breaks.
 */
export function toolOf(
  lookups: ToolLookups,
  rules: ToolRules,
  // Any stack shape, so the client's wire stacks fit as well as the host's.
  stack: { readonly item: string; readonly inst?: object | undefined } | null | undefined,
): ToolInstance | undefined {
  if (!stack) return undefined;
  const def = lookups.item(stack.item)?.tool;
  if (!def) return undefined;
  const inst: { tool?: ToolInstance; durability?: number } | undefined = stack.inst;
  if (inst?.tool) return inst.tool;
  const fresh = freshTool(lookups, rules, def);
  if (inst?.durability !== undefined) {
    return { ...fresh, durability: Math.min(fresh.durability, Math.max(0, inst.durability)) };
  }
  return fresh;
}

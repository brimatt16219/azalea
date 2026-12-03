import type { StringKey } from "@azalea/content";
import type { ItemStack } from "@azalea/protocol";
import { t } from "../i18n";
import { lookups } from "../net/WorldMirror";
import { Sprite } from "./sprites";

/** The name of an item, for labels and the line under the bag. */
export function itemName(itemId: string): string {
  const key = lookups.item(itemId)?.name;
  return key ? t(key as StringKey) : itemId;
}

/** How worn a tool is, from 0 (worn out) to 1 (new), or null for things that do not wear. */
function condition(stack: ItemStack): number | null {
  const tool = lookups.item(stack.item)?.tool;
  if (!tool || !stack.inst || !("durability" in stack.inst)) return null;
  return stack.inst.durability / tool.durability;
}

interface ItemSlotProps {
  stack: ItemStack | null;
  /** Position among its neighbors, from 1, for the label. */
  index: number;
  scale: 2 | 3;
  /** In hand (the hotbar), or picked up to be moved (a screen). */
  chosen?: boolean;
  onPick?: () => void;
}

/**
 * One inventory slot. A real button, so touch, mouse, keyboard focus and the
 * gamepad all press it the same way. Never smaller than 44 by 44 (12).
 */
export function ItemSlot({ stack, index, scale, chosen = false, onPick }: ItemSlotProps) {
  const size = Math.max(44, 20 * scale);
  const worn = stack ? condition(stack) : null;
  const charges = stack?.inst && "charges" in stack.inst ? stack.inst.charges : null;
  const label = stack
    ? t("ui.hud.slotHolding", { slot: index, count: stack.count, name: itemName(stack.item) })
    : t("ui.hud.slot", { slot: index });
  return (
    <button
      type="button"
      aria-label={label}
      aria-pressed={chosen}
      title={stack ? itemName(stack.item) : undefined}
      onClick={onPick}
      className="px-focus relative flex shrink-0 items-center justify-center"
      style={{ width: size, height: size }}
    >
      <Sprite id="ui.slot" scale={scale} className="absolute" />
      {stack && <Sprite id={stack.item} scale={scale} className="absolute" />}
      {worn === 0 && <Sprite id="ui.tool_worn" scale={scale} className="absolute" />}
      {chosen && <Sprite id="ui.hotbar_highlight" scale={scale} className="absolute" />}
      {worn !== null && worn > 0 && worn < 1 && (
        <span className="absolute inset-x-2 bottom-1.5 h-[3px] bg-ink-1">
          <span
            className={`block h-full ${worn < 0.25 ? "bg-petal-2" : "bg-leaf-3"}`}
            style={{ width: `${Math.max(8, Math.round(worn * 100))}%` }}
          />
        </span>
      )}
      {stack && (stack.count > 1 || charges !== null) && (
        <span className="absolute right-1.5 bottom-0.5 text-sm leading-none font-bold text-ink-1 [text-shadow:1px_1px_0_var(--color-glow-3)]">
          {charges ?? stack.count}
        </span>
      )}
    </button>
  );
}

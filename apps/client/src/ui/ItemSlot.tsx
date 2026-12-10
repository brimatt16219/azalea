import { balance, type StringKey } from "@azalea/content";
import type { ItemStack } from "@azalea/protocol";
import { toolOf, toolStats } from "@azalea/sim";
import { useRef } from "react";
import { t } from "../i18n";
import { lookups } from "../net/WorldMirror";
import { gearLines, isEnchanted, rarityFrame, shimmers } from "./gear";
import { isGiant, qualityOf, stackLabel, stackSprite, twinkles } from "./quality";
import { aspectName, aspectSprite } from "./research";
import { Sprite, useAtlas } from "./sprites";

/** The name of an item, for labels and the line under the bag. */
export function itemName(itemId: string): string {
  const key = lookups.item(itemId)?.name;
  return key ? t(key as StringKey) : itemId;
}

/** How worn a tool is, from 0 (worn out) to 1 (new), or null for things that do not wear. */
function condition(stack: ItemStack): number | null {
  const tool = toolOf(lookups, balance.tools, stack);
  if (!tool) return null;
  return tool.durability / toolStats(lookups, balance.tools, tool).maxDurability;
}

interface ItemSlotProps {
  stack: ItemStack | null;
  /** Position among its neighbors, from 1, for the label. */
  index: number;
  scale: 2 | 3;
  /** In hand (the hotbar), or picked up to be moved (a screen). */
  chosen?: boolean;
  onPick?: () => void;
  /** Asked for by a long press (a finger has no R key). */
  onLookUp?: (item: string) => void;
  /** A small sprite in the corner: a crate marks our own stacks with a coin (6.9). */
  badge?: string;
}

/** How long a finger rests on a slot before it means "tell me about this". */
const LONG_PRESS_MS = 500;

/**
 * One inventory slot. A real button, so touch, mouse, keyboard focus and the
 * gamepad all press it the same way. Never smaller than 44 by 44 (12).
 */
export function ItemSlot({
  stack,
  index,
  scale,
  chosen = false,
  onPick,
  onLookUp,
  badge,
}: ItemSlotProps) {
  const press = useRef<{ timer: ReturnType<typeof setTimeout> | null; long: boolean }>({
    timer: null,
    long: false,
  });
  const rest = () => {
    if (press.current.timer) clearTimeout(press.current.timer);
    press.current.timer = null;
  };
  const size = Math.max(44, 20 * scale);
  const atlas = useAtlas();
  const quality = stack ? qualityOf(stack) : { stars: 0 as const };
  // A look the atlas does not have yet falls back to the item as drawn.
  const look = stack ? stackSprite(stack, quality) : "";
  const picture = stack && atlas && !(look in atlas.frames) ? stack.item : look;
  const worn = stack ? condition(stack) : null;
  const charges = stack?.inst && "charges" in stack.inst ? stack.inst.charges : null;
  // Found gear says its rarity, enchants, quirks and sockets (11.1, D-263).
  // The Phial Sling shows the aspect it is loaded with (v0.7, 5.10, D-268).
  const loaded = stack?.inst && "loaded" in stack.inst ? stack.inst.loaded : null;
  const lines = [
    ...(stack ? gearLines(stack) : []),
    ...(loaded ? [t("ui.phial.loaded", { aspect: aspectName(loaded) })] : []),
  ];
  const named = stack ? [stackLabel(stack, quality), ...lines].join(", ") : "";
  const label = stack
    ? t("ui.hud.slotHolding", { slot: index, count: stack.count, name: named })
    : t("ui.hud.slot", { slot: index });
  const frame = rarityFrame(stack);
  return (
    <button
      type="button"
      aria-label={label}
      aria-pressed={chosen}
      title={stack ? [stackLabel(stack, quality), ...lines].join("\n") : undefined}
      data-item={stack?.item}
      onPointerDown={() => {
        rest();
        press.current.long = false;
        if (!stack || !onLookUp) return;
        press.current.timer = setTimeout(() => {
          press.current.long = true;
          onLookUp(stack.item);
        }, LONG_PRESS_MS);
      }}
      onPointerUp={rest}
      onPointerLeave={rest}
      onPointerCancel={rest}
      onContextMenu={(event) => event.preventDefault()}
      onClick={() => {
        // The press that asked about the thing does not also pick it.
        if (press.current.long) press.current.long = false;
        else onPick?.();
      }}
      className="px-focus relative flex shrink-0 touch-manipulation items-center justify-center"
      style={{ width: size, height: size }}
    >
      <Sprite id="ui.slot" scale={scale} className="absolute" />
      {stack && (
        <Sprite id={picture} scale={isGiant(quality) ? scale + 1 : scale} className="absolute" />
      )}
      {quality.stars > 0 && (
        <Sprite id={`ui.quality.${quality.stars}`} scale={scale} className="absolute" />
      )}
      {frame && (
        <Sprite
          id={frame}
          scale={scale}
          className={`absolute ${shimmers(stack) ? "twinkle" : ""}`}
        />
      )}
      {/* An enchanted thing carries a slow glint across its icon (10.4). */}
      {isEnchanted(stack) && (
        <Sprite
          id="fx.glint"
          scale={scale}
          className="glint-slow absolute"
          style={{ bottom: 4 * scale, left: 4 * scale }}
        />
      )}
      {twinkles(quality) && (
        <Sprite
          id="fx.glint"
          scale={scale}
          className="twinkle absolute"
          style={{ top: 3 * scale, right: 4 * scale }}
        />
      )}
      {worn === 0 && <Sprite id="ui.tool_worn" scale={scale} className="absolute" />}
      {chosen && <Sprite id="ui.hotbar_highlight" scale={scale} className="absolute" />}
      {badge && <Sprite id={badge} scale={1} className="absolute top-1 left-1" />}
      {loaded && (
        <Sprite id={aspectSprite(loaded)} scale={1} className="absolute top-0.5 right-0.5" />
      )}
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

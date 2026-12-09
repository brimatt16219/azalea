import type { ItemStack } from "@azalea/protocol";
import { t } from "../i18n";
import { lookups } from "../net/WorldMirror";
import type { Facing, SideMode } from "../stores/play";
import { Button } from "./controls";
import { ItemSlot } from "./ItemSlot";

/** The first bag slot holding a card that goes in this kind of thing, or -1. */
export function firstCard(
  inventory: readonly (ItemStack | null)[],
  fits: "machine" | "chest" | "backpack",
): number {
  return inventory.findIndex(
    (stack) => stack !== null && lookups.item(stack.item)?.card?.fits.includes(fits) === true,
  );
}

/** True when a bag stack is a card that goes in this kind of thing. */
export function isCardFor(
  stack: ItemStack | null,
  fits: "machine" | "chest" | "backpack",
): boolean {
  return stack !== null && lookups.item(stack.item)?.card?.fits.includes(fits) === true;
}

/**
 * Upgrade cards (v0.6, 6.3 and call 45): an empty slot puts in the first card
 * from the bag that fits, a card is taken back out. One tap on every device.
 */
export function CardRow({
  title = "ui.cards.title",
  cards,
  canPut,
  onPut,
  onTake,
}: {
  title?: "ui.cards.title" | "ui.bag.backpackCards";
  cards: readonly (ItemStack | null)[];
  canPut: boolean;
  onPut: () => void;
  onTake: (slot: number) => void;
}) {
  if (cards.length === 0) return null;
  return (
    <section aria-label={t(title)} className="mt-3">
      <h2 className="text-sm text-ink-2">{t(title)}</h2>
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex gap-1">
          {cards.map((stack, slot) => (
            <ItemSlot
              key={slot}
              index={slot + 1}
              scale={2}
              stack={stack}
              onPick={() => (stack ? onTake(slot) : canPut && onPut())}
            />
          ))}
        </div>
        <p className="min-w-0 flex-1 text-sm text-ink-2">
          {t(canPut ? "ui.cards.hint" : "ui.cards.none")}
        </p>
      </div>
    </section>
  );
}

const SIDES = ["n", "e", "s", "w"] as const;
const NEXT: Record<SideMode, SideMode> = { in: "out", out: "both", both: "off", off: "in" };

/** A machine's sides as set, or the default from the way it was placed (D-213). */
export function sidesOf(sides: readonly SideMode[] | null, facing: Facing | null): SideMode[] {
  if (sides?.length === 4) return [...sides];
  const front = facing ?? "s";
  return SIDES.map((side) => (side === front ? "out" : "in"));
}

/**
 * A machine's four sides (call 21): each button turns its side on to the
 * next of in, out, both and off. The line under them says which way the
 * machine faces.
 */
export function SidesRow({
  sides,
  facing,
  onSet,
}: {
  sides: readonly SideMode[] | null;
  facing: Facing | null;
  onSet: (sides: readonly SideMode[]) => void;
}) {
  const now = sidesOf(sides, facing);
  const front = facing ?? "s";
  return (
    <section aria-label={t("ui.sides.title")} className="mt-3">
      <h2 className="text-sm text-ink-2">{t("ui.sides.title")}</h2>
      <div className="flex flex-wrap gap-2">
        {SIDES.map((side, at) => (
          <Button
            key={side}
            onClick={() => onSet(now.map((mode, index) => (index === at ? NEXT[mode] : mode)))}
          >
            {t("ui.sides.side", {
              side: t(`ui.sides.${side}`),
              mode: t(`ui.sides.${now[at] ?? "in"}`),
            })}
          </Button>
        ))}
      </div>
      <p className="mt-1 text-sm text-ink-2">
        {t("ui.sides.hint", { side: t(`ui.sides.${front}`) })}
      </p>
    </section>
  );
}

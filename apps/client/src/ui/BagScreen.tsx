import { CHAR_GUIDE } from "@azalea/art";
import type { StringKey } from "@azalea/content";
import { useState } from "react";
import { t } from "../i18n";
import { usePlay } from "../services";
import { bagOrder } from "./bagOrder";
import { Button } from "./controls";
import { CraftList, itemDescription } from "./CraftList";
import { ItemSlot, itemName } from "./ItemSlot";
import { Sheet } from "./Sheet";

/**
 * The bag (11.4): every slot, the things made by hand, and the look picker.
 * Pick a thing, then pick where it goes. No dragging needed, so it works the
 * same with a finger, a mouse, a keyboard and a gamepad.
 */
export function BagScreen() {
  const inventory = usePlay((state) => state.inventory);
  const appearance = usePlay((state) => state.appearance);
  const move = usePlay((state) => state.move);
  const drop = usePlay((state) => state.drop);
  const setLook = usePlay((state) => state.setLook);
  const close = usePlay((state) => state.close);
  const [picked, setPicked] = useState<number | null>(null);
  const pickedStack = picked === null ? null : (inventory[picked] ?? null);

  const pick = (slot: number) => {
    if (picked === null) {
      if (inventory[slot]) setPicked(slot);
      return;
    }
    if (picked !== slot) move({ c: "inv", slot: picked }, { c: "inv", slot });
    setPicked(null);
  };

  return (
    <Sheet title={t("ui.bag.title")} onClose={close}>
      <div className="mt-3 grid grid-cols-6 justify-items-center gap-y-1 sm:grid-cols-9">
        {bagOrder(inventory.length).map((slot) => (
          <ItemSlot
            key={slot}
            index={slot + 1}
            scale={2}
            stack={inventory[slot] ?? null}
            chosen={picked === slot}
            onPick={() => pick(slot)}
          />
        ))}
      </div>
      <div className="mt-2 flex min-h-11 flex-wrap items-center gap-3">
        {pickedStack && picked !== null ? (
          <>
            <p className="min-w-0 flex-1 break-words">
              <span className="font-bold">{itemName(pickedStack.item)}</span>{" "}
              <span className="text-ink-2">{itemDescription(pickedStack.item)}</span>
            </p>
            <Button
              quiet
              onClick={() => {
                drop(picked);
                setPicked(null);
              }}
            >
              {t("ui.bag.drop")}
            </Button>
          </>
        ) : (
          <p className="text-ink-2">{t("ui.bag.pickHint")}</p>
        )}
      </div>

      <h2 className="mt-4 text-lg font-bold">{t("ui.bag.recipes")}</h2>
      <CraftList station="hand" />

      <h2 className="mt-4 text-lg font-bold">{t("ui.bag.look")}</h2>
      {appearance &&
        (
          [
            ["hair", CHAR_GUIDE.hairStyles, "ui.bag.hair"],
            ["outfit", CHAR_GUIDE.outfits, "ui.bag.outfit"],
          ] as const
        ).map(([part, names, heading]) => (
          <div key={part} className="mt-2 flex flex-wrap items-center gap-2">
            <span className="w-16 text-ink-2">{t(heading)}</span>
            {names.map((name, index) => (
              <Button
                key={name}
                quiet
                active={appearance[part] === index}
                onClick={() => setLook({ ...appearance, [part]: index })}
              >
                {t(`ui.look.${part}.${name}` as StringKey)}
              </Button>
            ))}
          </div>
        ))}
    </Sheet>
  );
}

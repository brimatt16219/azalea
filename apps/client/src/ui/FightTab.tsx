import { balance, content, type StringKey } from "@azalea/content";
import { useState } from "react";
import { heartsFrom } from "../game/friends";
import { t } from "../i18n";
import { usePlay } from "../services";
import type { EquipSlot } from "../stores/play";
import { Button } from "./controls";
import { ItemSlot } from "./ItemSlot";
import { lookups } from "../net/WorldMirror";
import { Portrait } from "./TalkScreen";
import {
  bloomOpening,
  companionChoices,
  freeBagSlot,
  isAccessory,
  isWeapon,
  slotFor,
  weaponSlotsOpen,
} from "./weapons";

/** A weapon's own name, for a signature weapon that no item names (D-105). */
function weaponName(id: string): string {
  const name = lookups.weapon(id)?.name as StringKey | undefined;
  return name ? t(name) : "";
}

const frame = "px-frame bg-glow-3 [--frame:var(--color-wood-4)]";

/**
 * Weapons, accessories, friends to bring along and Assist (7.1, 11.1, D-071,
 * D-099, D-112). Pick a weapon in the bag to put it in a slot, pick a slot to
 * put it back: no dragging, so it works the same on every device.
 */
export function FightTab() {
  const inventory = usePlay((state) => state.inventory);
  const weapons = usePlay((state) => state.weapons);
  const accessories = usePlay((state) => state.accessories);
  const blooms = usePlay((state) => state.blooms);
  const friendship = usePlay((state) => state.friendship);
  const companion = usePlay((state) => state.companion);
  const assist = usePlay((state) => state.assist);
  const equip = usePlay((state) => state.equip);
  const invite = usePlay((state) => state.invite);
  const setAssist = usePlay((state) => state.setAssist);
  const lookUp = usePlay((state) => state.lookUp);
  const [picked, setPicked] = useState<EquipSlot | null>(null);

  const openWeapons = weaponSlotsOpen(blooms);
  const openAccessories = balance.combat.accessorySlots;
  const bagWeapons = inventory.flatMap((stack, slot) =>
    isWeapon(stack) || isAccessory(stack) ? [slot] : [],
  );
  const friends = companionChoices(friendship);

  /** A slot of our own picked: back to the bag. A bag thing picked: into its slot. */
  const takeOff = (c: "weapon" | "accessory", slot: number) => {
    const to = freeBagSlot(inventory);
    if (to < 0) return;
    equip({ c, slot }, { c: "inv", slot: to });
  };
  const putOn = (slot: number) => {
    const stack = inventory[slot];
    if (isWeapon(stack)) {
      const to = picked?.c === "weapon" ? picked.slot : slotFor(weapons, openWeapons);
      equip({ c: "inv", slot }, { c: "weapon", slot: to });
    } else if (isAccessory(stack)) {
      const to = picked?.c === "accessory" ? picked.slot : slotFor(accessories, openAccessories);
      equip({ c: "inv", slot }, { c: "accessory", slot: to });
    }
    setPicked(null);
  };

  const slotRow = (
    c: "weapon" | "accessory",
    slots: readonly (typeof weapons)[number][],
    count: number,
    open: number,
  ) => (
    <div className="mt-2 flex flex-wrap items-end gap-2">
      {Array.from({ length: count }, (_, slot) => {
        if (slot >= open) {
          const bloom = bloomOpening(slot);
          return (
            <p key={slot} className={`${frame} px-2 py-1 text-sm text-ink-2`}>
              {bloom === null ? t("ui.fight.locked") : t("ui.fight.opensAt", { n: bloom })}
            </p>
          );
        }
        const stack = slots[slot] ?? null;
        return (
          <ItemSlot
            key={slot}
            index={slot + 1}
            scale={2}
            stack={stack}
            chosen={picked?.c === c && picked.slot === slot}
            onPick={() => {
              if (stack) takeOff(c, slot);
              else setPicked(picked?.c === c && picked.slot === slot ? null : { c, slot });
            }}
            onLookUp={lookUp}
          />
        );
      })}
    </div>
  );

  return (
    <div className="mt-3 flex flex-col gap-1">
      <h2 className="text-lg font-bold">{t("ui.fight.weapons")}</h2>
      <p className="text-sm text-ink-2">{t("ui.fight.weaponsHint")}</p>
      {slotRow("weapon", weapons, balance.combat.weaponSlots.at(-1) ?? 3, openWeapons)}

      <h2 className="mt-3 text-lg font-bold">{t("ui.fight.accessories")}</h2>
      {slotRow("accessory", accessories, openAccessories, openAccessories)}

      <h2 className="mt-3 text-lg font-bold">{t("ui.fight.inBag")}</h2>
      {bagWeapons.length === 0 ? (
        <p className="text-ink-2">{t("ui.fight.noneInBag")}</p>
      ) : (
        <div className="mt-1 flex flex-wrap gap-1">
          {bagWeapons.map((slot) => (
            <ItemSlot
              key={slot}
              index={slot + 1}
              scale={2}
              stack={inventory[slot] ?? null}
              chosen={false}
              onPick={() => putOn(slot)}
              onLookUp={lookUp}
            />
          ))}
        </div>
      )}

      <h2 className="mt-3 text-lg font-bold">{t("ui.fight.friends")}</h2>
      <p className="text-sm text-ink-2">
        {t("ui.fight.friendsHint", { hearts: balance.villagers.companionHearts })}
      </p>
      {friends.length === 0 ? (
        <p className="text-ink-2">{t("ui.fight.noFriends")}</p>
      ) : (
        <ul className="mt-1 flex flex-col gap-2">
          {friends.map((id) => {
            const villager = content.villagers.find((one) => one.id === id);
            if (!villager) return null;
            const along = companion === id;
            const points = friendship[id]?.points ?? 0;
            return (
              <li key={id} className={`${frame} flex items-center gap-3 px-2 py-1`}>
                <Portrait villager={id} scale={1} />
                <div className="min-w-0 flex-1">
                  <p className="font-bold break-words">{t(villager.name as StringKey)}</p>
                  <p className="text-sm">
                    {t("ui.fight.hearts", { n: heartsFrom(points) })}
                    {" · "}
                    {weaponName(villager.weapon)}
                  </p>
                </div>
                <Button active={along} onClick={() => invite(along ? null : id)}>
                  {t(along ? "ui.fight.sendHome" : "ui.fight.askAlong")}
                </Button>
              </li>
            );
          })}
        </ul>
      )}

      <h2 className="mt-3 text-lg font-bold">{t("ui.fight.assist")}</h2>
      <p className="text-sm text-ink-2">{t("ui.fight.assistHint")}</p>
      <div className="mt-1 flex gap-2">
        <Button quiet active={assist} onClick={() => setAssist(true)}>
          {t("ui.menu.haptics.on")}
        </Button>
        <Button quiet active={!assist} onClick={() => setAssist(false)}>
          {t("ui.menu.haptics.off")}
        </Button>
      </div>
    </div>
  );
}

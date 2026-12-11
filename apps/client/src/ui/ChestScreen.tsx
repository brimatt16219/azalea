import { balance, type StringKey } from "@azalea/content";
import { TurretPanel } from "./SpellScreens";
import type { ItemStack } from "@azalea/protocol";
import { componentOf } from "@azalea/sim";
import { useState } from "react";
import { t } from "../i18n";
import { lookups } from "../net/WorldMirror";
import { usePlay } from "../services";
import type { SlotRef } from "../stores/play";
import { bagOrder } from "./bagOrder";
import { CardRow, firstCard } from "./CardRow";
import { crateEstimate } from "./crate";
import { CrafterRecipe } from "./DuctScreen";
import { Button } from "./controls";
import { ItemSlot } from "./ItemSlot";
import { Sheet } from "./Sheet";

/**
 * A chest (11.4): its slots above the bag. Picking a thing sends the whole
 * stack across. With "Place by hand" on, pick a thing and then the exact
 * slot it should go to, on either side.
 */
export function ChestScreen({
  bag,
}: {
  bag?: { title: string; slots: readonly (ItemStack | null)[] };
}) {
  const inventory = usePlay((state) => state.inventory);
  const open = usePlay((state) => state.container);
  const def = usePlay((state) => (bag ? null : state.containerDef));
  // The pup's bag opens here too, in place of a chest (5.9).
  const container = bag ? { slots: bag.slots } : open;
  const move = usePlay((state) => state.move);
  const stash = usePlay((state) => state.stash);
  const close = usePlay((state) => state.close);
  const crate = usePlay((state) => state.crate);
  const [byHand, setByHand] = useState(false);
  const [picked, setPicked] = useState<SlotRef | null>(null);
  const cards = usePlay((state) => state.containerCards);
  const filter = usePlay((state) => state.containerFilter);
  const selected = usePlay((state) => state.selected);
  const putCard = usePlay((state) => state.card);
  const setFilter = usePlay((state) => state.chestFilter);
  if (!container) return null;

  const entityDef = def ? lookups.tileEntityDef(def) : undefined;
  // The lost and found basket only gives (D-058).
  const takeOnly = componentOf(entityDef, "container")?.lostAndFound === true;

  const pick = (ref: SlotRef, filled: boolean) => {
    if (takeOnly) {
      if (filled && ref.c === "container") move(ref, { c: "inv", slot: -1 });
      return;
    }
    if (!byHand) {
      if (filled) move(ref, { c: ref.c === "inv" ? "container" : "inv", slot: -1 });
      return;
    }
    if (!picked) {
      if (filled) setPicked(ref);
      return;
    }
    if (picked.c !== ref.c || picked.slot !== ref.slot) move(picked, ref);
    setPicked(null);
  };
  const isPicked = (ref: SlotRef) => picked?.c === ref.c && picked.slot === ref.slot;
  // Whatever holds things opens here: a chest, and the sieve with its mesh.
  const name = entityDef?.name as StringKey | undefined;
  const grid = "mt-2 grid grid-cols-6 justify-items-center gap-y-1 sm:grid-cols-9";
  // A shipping crate (6.9): our own stacks have a coin, and tomorrow's pay is guessed below.
  const sells = componentOf(entityDef, "container")?.sells === true;
  const estimate = sells && crate ? crateEstimate(container.slots, crate.mine, crate.sold) : null;
  const dippedToday = crate ? Object.values(crate.sold).some((count) => count > 0) : false;

  return (
    <Sheet title={bag?.title ?? t(name ?? "ui.chest.title")} onClose={close}>
      <div className={grid}>
        {container.slots.map((stack, slot) => (
          <ItemSlot
            key={slot}
            index={slot + 1}
            scale={2}
            stack={stack}
            chosen={isPicked({ c: "container", slot })}
            onPick={() => pick({ c: "container", slot }, stack !== null)}
            {...(stack && crate?.mine[slot] ? { badge: "ui.pels" } : {})}
          />
        ))}
      </div>
      {estimate && (
        <div className="mt-2 text-ink-2" role="status">
          <p>{t("ui.crate.hint")}</p>
          <p className="font-bold text-ink-1">{t("ui.crate.estimate", { pels: estimate.pels })}</p>
          {(estimate.dipped || dippedToday) && <p>{t("ui.crate.dip")}</p>}
        </div>
      )}
      {!bag && componentOf(entityDef, "cardSlots")?.fits === "chest" && (
        <CardRow
          cards={cards}
          canPut={firstCard(inventory, "chest") >= 0}
          onPut={() => putCard("chest", true, firstCard(inventory, "chest"))}
          onTake={(slot) => putCard("chest", false, slot)}
        />
      )}
      {!bag && componentOf(entityDef, "arm")?.does === "craft" && <CrafterRecipe />}
      {!bag && entityDef?.tags.includes("apiary") && <HiveStatus />}
      {!bag && cards.some((card) => card && lookups.item(card.item)?.card?.kind === "filter") && (
        <FilterEditor filter={filter} held={inventory[selected]?.item ?? null} onSet={setFilter} />
      )}
      <h2 className="mt-4 text-lg font-bold">{t("ui.chest.yours")}</h2>
      <div className={grid}>
        {bagOrder(inventory.length).map((slot) => (
          <ItemSlot
            key={slot}
            index={slot + 1}
            scale={2}
            stack={inventory[slot] ?? null}
            chosen={isPicked({ c: "inv", slot })}
            onPick={() => pick({ c: "inv", slot }, inventory[slot] != null)}
          />
        ))}
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-3">
        {/* Quick stack (issue 179): never into a crate, where it would sell. */}
        {!takeOnly && !sells && <Button onClick={stash}>{t("ui.chest.stash")}</Button>}
        {!takeOnly && (
          <Button
            quiet
            active={byHand}
            onClick={() => {
              setByHand(!byHand);
              setPicked(null);
            }}
          >
            {t("ui.chest.byHand")}
          </Button>
        )}
        <p className="min-w-0 flex-1 text-ink-2">
          {t(
            takeOnly ? "ui.chest.lostAndFound" : byHand ? "ui.bag.pickHint" : "ui.chest.quickHint",
          )}
        </p>
      </div>
      {/* A spell turret's timer (v0.9, 11.1). */}
      {def === "te.spell_turret" && open && (
        <TurretPanel cell={{ x: open.x, y: open.y, z: open.z }} />
      )}
    </Sheet>
  );
}

/** A filter card's list (call 45): what the chest allows from funnels and ducts, or refuses. */
export function FilterEditor({
  filter,
  held,
  onSet,
}: {
  filter: { readonly items: readonly string[]; readonly allow: boolean } | null;
  held: string | null;
  onSet: (items: readonly string[], allow: boolean) => void;
}) {
  const items = filter?.items ?? [];
  const allow = filter?.allow ?? true;
  const full = items.length >= balance.cards.filterItems;
  return (
    <section aria-label={t("ui.filter.title")} className="mt-3">
      <h2 className="text-sm text-ink-2">{t("ui.filter.title")}</h2>
      <div className="flex flex-wrap items-center gap-2">
        <Button active={allow} onClick={() => onSet(items, true)}>
          {t("ui.filter.allow")}
        </Button>
        <Button active={!allow} onClick={() => onSet(items, false)}>
          {t("ui.filter.refuse")}
        </Button>
        {held && !items.includes(held) && !full && (
          <Button quiet onClick={() => onSet([...items, held], allow)}>
            {t("ui.filter.addHeld")}
          </Button>
        )}
      </div>
      <div className="mt-1 flex flex-wrap gap-1">
        {items.map((item, at) => (
          <ItemSlot
            key={item}
            index={at + 1}
            scale={2}
            stack={{ item, count: 1 }}
            onPick={() =>
              onSet(
                items.filter((one) => one !== item),
                allow,
              )
            }
          />
        ))}
      </div>
      <p className="mt-1 text-sm text-ink-2">
        {t(items.length === 0 ? "ui.filter.empty" : "ui.filter.hint")}
      </p>
    </section>
  );
}

/**
 * An apiary's slots and its queen (v0.8, 5.3, 11.1): the first slot is the
 * princess or queen, the second the drone, then the frames and the combs.
 */
function HiveStatus() {
  const hive = usePlay((state) => state.containerHive);
  const frames = usePlay((state) => (state.containerDef === "te.bee_house" ? 0 : 3));
  const species = hive ? t(`${hive.species}.name` as StringKey) : "";
  return (
    <div className="mt-2 text-ink-2" role="status">
      <p>{t(frames > 0 ? "ui.hive.slots" : "ui.hive.slotsHouse")}</p>
      {hive && (
        <p className="font-bold text-ink-1">
          {hive.working
            ? t("ui.hive.working", { species, n: hive.cycles })
            : t("ui.hive.waiting", {
                species,
                why: t(`ui.hive.why.${hive.why ?? "no_flower"}` as StringKey),
              })}
        </p>
      )}
    </div>
  );
}

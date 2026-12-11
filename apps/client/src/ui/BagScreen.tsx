import { CHAR_GUIDE } from "@azalea/art";
import type { StringKey } from "@azalea/content";
import { PLAYER_LOOKS } from "@azalea/protocol";
import { useState } from "react";
import { t } from "../i18n";
import { lookups } from "../net/WorldMirror";
import { usePlay } from "../services";
import { bagOrder } from "./bagOrder";
import { FONT_KEY, isSplash } from "./brewing";
import { LOOKING_GLASS } from "./stars";
import { Button } from "./controls";
import { CardRow, firstCard } from "./CardRow";
import { CatchesTab } from "./CatchesTab";
import { CodexTab } from "./CodexTab";
import { CookbookTab } from "./CookbookTab";
import { FightTab } from "./FightTab";
import { CraftList, itemDescription } from "./CraftList";
import { ItemSlot, itemName } from "./ItemSlot";
import { PetSection } from "./PetScreens";
import { MeritTab } from "./MeritTab";
import { stackLabel } from "./quality";
import { gearLines, isGem, socketables, type Socketable } from "./gear";
import type { EquipSlot } from "../stores/play";
import { Sheet } from "./Sheet";
import { SkillsTab } from "./SkillsTab";
import { VillagersTab } from "./VillagersTab";

/** What the button says for a thing used from the bag. */
function useLabel(kind: string | undefined) {
  if (kind === "plot") return "ui.bag.chooseLand";
  if (kind === "backpack") return "ui.bag.wear";
  if (kind === "pet") return "ui.bag.choosePet";
  if (kind === "sling") return "ui.prompt.sling";
  if (kind === "lantern") return "ui.prompt.lantern";
  if (kind === "treasure_map") return "ui.bag.readMap";
  if (kind === "note") return "ui.bag.readNote";
  if (kind === "pouch") return "ui.bag.openPouch";
  return "ui.bag.open";
}

/**
 * The bag (11.4): every slot, the things made by hand, and the look picker,
 * with the skills on a tab of their own (11.1).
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
  const useItem = usePlay((state) => state.useItem);
  const openAltars = usePlay((state) => state.openAltars);
  const open = usePlay((state) => state.open);
  const lookUp = usePlay((state) => state.lookUp);
  const backpackCards = usePlay((state) => state.backpackCards);
  const card = usePlay((state) => state.card);
  const weapons = usePlay((state) => state.weapons);
  const accessories = usePlay((state) => state.accessories);
  const armor = usePlay((state) => state.armor);
  const socket = usePlay((state) => state.socket);
  const charms = usePlay((state) => state.charms);
  const charm = usePlay((state) => state.charm);
  const [tab, setTab] = useState<
    "things" | "fight" | "cookbook" | "catches" | "codex" | "skills" | "villagers" | "merit"
  >("things");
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

  const things = (
    <>
      <div className="mt-3 grid grid-cols-6 justify-items-center gap-y-1 sm:grid-cols-9">
        {bagOrder(inventory.length).map((slot) => (
          <ItemSlot
            key={slot}
            index={slot + 1}
            scale={2}
            stack={inventory[slot] ?? null}
            chosen={picked === slot}
            onPick={() => pick(slot)}
            onLookUp={lookUp}
          />
        ))}
      </div>
      <div className="mt-2 flex min-h-11 flex-wrap items-center gap-3">
        {pickedStack && picked !== null ? (
          <>
            <p className="min-w-0 flex-1 break-words">
              <span className="font-bold">{stackLabel(pickedStack)}</span>{" "}
              <span className="text-ink-2">{itemDescription(pickedStack.item)}</span>
              {/* Found gear: its rarity, enchants, quirks and sockets (11.1, D-263). */}
              {gearLines(pickedStack).map((line) => (
                <span key={line} className="block text-sm">
                  {line}
                </span>
              ))}
            </p>
            {[
              "open",
              "pod",
              "plot",
              "backpack",
              "pet",
              "sling",
              "lantern",
              "treasure_map",
              "note",
              "pouch",
            ].includes(lookups.item(pickedStack.item)?.use?.kind ?? "") && (
              <Button
                onClick={() => {
                  useItem(picked);
                  setPicked(null);
                }}
              >
                {t(useLabel(lookups.item(pickedStack.item)?.use?.kind))}
              </Button>
            )}
            {/* A brew is drunk, or a splash tonic thrown where we stand (v0.7, 5.4). */}
            {lookups.item(pickedStack.item)?.use?.kind === "brew" && (
              <Button
                onClick={() => {
                  useItem(picked);
                  if (pickedStack.count <= 1) setPicked(null);
                }}
              >
                {t(isSplash(pickedStack.item) ? "ui.bag.throw" : "ui.bag.drink")}
              </Button>
            )}
            {/* A charm goes into the pouch's first free slot (v0.9, 11.1). */}
            {lookups.item(pickedStack.item)?.charm !== undefined && charmRoom(charms) >= 0 && (
              <Button
                onClick={() => {
                  charm("put", charmRoom(charms), picked);
                  setPicked(null);
                }}
              >
                {t("ui.bag.intoPouch")}
              </Button>
            )}
            {/* The Looking Glass looks up at tonight's sky (v0.9, 11.1). */}
            {pickedStack.item === LOOKING_GLASS && (
              <Button onClick={() => open({ kind: "stargaze", cell: null })}>
                {t("ui.bag.stargaze")}
              </Button>
            )}
            {/* A star chart is read to learn its constellation (v0.9, 5.7). */}
            {pickedStack.item === "item.star_chart" && (
              <Button
                onClick={() => {
                  useItem(picked);
                  setPicked(null);
                }}
              >
                {t("ui.bag.readChart")}
              </Button>
            )}
            {/* A glyph scroll is read to learn its glyph (v0.9, 5.4). */}
            {pickedStack.item.startsWith("item.glyph_") && (
              <Button
                onClick={() => {
                  useItem(picked);
                  setPicked(null);
                }}
              >
                {t("ui.bag.learnGlyph")}
              </Button>
            )}
            {/* The Font key asks a circle from anywhere in the zone (D-254). */}
            {pickedStack.item === FONT_KEY && (
              <Button onClick={openAltars}>{t("ui.bag.rituals")}</Button>
            )}
            {(lookups.item(pickedStack.item)?.food !== undefined ||
              (pickedStack.inst !== undefined && "dish" in pickedStack.inst)) && (
              <Button
                onClick={() => {
                  useItem(picked);
                  if (pickedStack.count <= 1) setPicked(null);
                }}
              >
                {t("ui.bag.eat")}
              </Button>
            )}
            <Button quiet onClick={() => lookUp(pickedStack.item)}>
              {t("ui.bag.lookUp")}
            </Button>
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

      {/* A gem picked goes into a free socket of a piece worn or carried (5.11, 11.1). */}
      {pickedStack && picked !== null && isGem(pickedStack) && (
        <GemSockets
          found={socketables({ weapons, accessories, armor, inventory }, picked)}
          onSet={(at) => {
            socket(picked, at);
            if (pickedStack.count <= 1) setPicked(null);
          }}
        />
      )}

      <CardRow
        title="ui.bag.backpackCards"
        cards={backpackCards}
        canPut={firstCard(inventory, "backpack") >= 0}
        onPut={() => card("backpack", true, firstCard(inventory, "backpack"))}
        onTake={(slot) => card("backpack", false, slot)}
      />

      <CharmPouch />

      <h2 className="mt-4 text-lg font-bold">{t("ui.bag.recipes")}</h2>
      <CraftList station="hand" />

      <PetSection />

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
            {names.slice(0, PLAYER_LOOKS).map((name, index) => (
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
    </>
  );

  return (
    <Sheet title={t("ui.bag.title")} onClose={close} wallet>
      <div className="mt-3 flex flex-wrap gap-2">
        {(
          [
            "things",
            "fight",
            "cookbook",
            "catches",
            "codex",
            "skills",
            "villagers",
            "merit",
          ] as const
        ).map((id) => (
          <Button key={id} quiet active={tab === id} onClick={() => setTab(id)}>
            {t(`ui.bag.tab.${id}`)}
          </Button>
        ))}
      </div>
      {tab === "fight" ? (
        <FightTab />
      ) : tab === "merit" ? (
        <MeritTab />
      ) : tab === "villagers" ? (
        <VillagersTab />
      ) : tab === "skills" ? (
        <SkillsTab />
      ) : tab === "cookbook" ? (
        <CookbookTab />
      ) : tab === "codex" ? (
        <CodexTab />
      ) : tab === "catches" ? (
        <CatchesTab />
      ) : (
        things
      )}
    </Sheet>
  );
}

/** The pouch's first free slot, or -1 when it is full or there is no pouch. */
function charmRoom(charms: { slots: readonly unknown[] }): number {
  return charms.slots.findIndex((stack) => stack === null);
}

/**
 * The charm pouch (v0.9, 11.1): each slot with its charm, on or off (a used
 * charm has Use instead), and a way back to the bag. A charm that is on
 * drains the Wellspring; at an empty one every charm turns off.
 */
function CharmPouch() {
  const charms = usePlay((state) => state.charms);
  const charm = usePlay((state) => state.charm);
  if (charms.slots.length === 0) return null;
  return (
    <section aria-label={t("ui.bag.pouch")} className="mt-4" data-testid="pouch">
      <h2 className="text-lg font-bold">{t("ui.bag.pouch")}</h2>
      <ul className="mt-1 flex flex-col gap-1">
        {charms.slots.map((stack, slot) => {
          const def = stack ? lookups.item(stack.item)?.charm : undefined;
          const on = charms.on[slot] === true;
          return (
            <li key={slot} className="flex flex-wrap items-center gap-2">
              <ItemSlot index={slot + 1} scale={2} stack={stack} />
              {!stack || !def ? (
                <span className="text-sm text-ink-2">{t("ui.bag.pouchEmpty")}</span>
              ) : (
                <>
                  <span className="min-w-0 flex-1 text-sm">{itemName(stack.item)}</span>
                  {def.use !== undefined ? (
                    <Button quiet onClick={() => charm("use", slot)}>
                      {t("ui.bag.useCharm")}
                    </Button>
                  ) : (
                    <Button quiet active={on} onClick={() => charm(on ? "off" : "on", slot)}>
                      {t(on ? "ui.bag.charmOn" : "ui.bag.charmOff")}
                    </Button>
                  )}
                  <Button quiet onClick={() => charm("take", slot)}>
                    {t("ui.bag.takeOut")}
                  </Button>
                </>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/** The pieces a picked gem can go into, each a button that sets it (5.11, D-263). */
function GemSockets({
  found,
  onSet,
}: {
  found: readonly Socketable[];
  onSet: (at: EquipSlot) => void;
}) {
  if (found.length === 0) return <p className="mt-1 text-sm text-ink-2">{t("ui.bag.noSocket")}</p>;
  return (
    <div className="mt-1">
      <p className="text-sm">{t("ui.bag.setGem")}</p>
      <div className="mt-1 flex flex-wrap gap-1">
        {found.map(({ at, stack }, index) => (
          <ItemSlot
            key={`${at.c}:${at.slot}`}
            index={index + 1}
            scale={2}
            stack={stack}
            onPick={() => onSet(at)}
          />
        ))}
      </div>
    </div>
  );
}

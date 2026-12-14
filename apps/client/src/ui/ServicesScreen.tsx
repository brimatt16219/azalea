import { WORKSHOPS, balance, type ServiceDef, type StringKey } from "@azalea/content";
import { lineText } from "./workshop";
import { holdersFor, spelledIn } from "./spells";
import type { ItemStack } from "@azalea/protocol";
import { useState } from "react";
import { heartsFrom } from "../game/friends";
import { t } from "../i18n";
import { lookups } from "../net/WorldMirror";
import { usePlay } from "../services";
import { Button } from "./controls";
import { DYE_LOOKS } from "./HomeScreens";
import { itemName } from "./ItemSlot";
import { stackLabel } from "./quality";
import {
  graftable,
  movableSites,
  taggedSlots,
  brewBases,
  enchantedGear,
  seedsInSeason,
  serviceAsk,
  servicesOf,
  swapSlots,
  workables,
} from "./services";
import { Sheet } from "./Sheet";
import { Sprite } from "./sprites";
import { enchantLabel, hasLearned } from "./gear";
import { nameOf } from "./TalkScreen";
import { ASPECT_ORDER, aspectName, journalRows, phialOf } from "./research";
import { bodiesFor } from "./golems";
import { useGolems } from "./GolemScreens";

/** A thing to pick: its sprite and its name, as one button. */
function Pick({
  item,
  label,
  active = false,
  onPick,
}: {
  item: string;
  label: string;
  active?: boolean;
  onPick: () => void;
}) {
  return (
    <Button quiet active={active} className="flex items-center gap-2 text-left" onClick={onPick}>
      <Sprite id={item} scale={2} />
      <span>{label}</span>
    </Button>
  );
}

/**
 * A villager's services (5.17, 11.1): each with its hearts, its Pels and how
 * often a day, and what it needs picked. Services above our hearts show,
 * locked, so there is something to look forward to (as trades do).
 */
export function ServicesScreen() {
  const panel = usePlay((state) => state.panel);
  const friendship = usePlay((state) => state.friendship);
  const close = usePlay((state) => state.close);
  if (panel?.kind !== "services") return null;
  const { villager } = panel;
  const hearts = heartsFrom(friendship[villager]?.points ?? 0);
  const services = servicesOf(villager);

  return (
    <Sheet title={t("ui.services.title", { name: nameOf(villager).name })} onClose={close} wallet>
      {services.length === 0 ? (
        <p className="mt-2 text-ink-2">{t("ui.services.none")}</p>
      ) : (
        <ul className="mt-2 flex flex-col gap-3">
          {services.map((def) => (
            <li key={def.id} className="px-frame bg-glow-3 px-3 py-2 [--frame:var(--color-wood-4)]">
              <p className="font-bold">{t(def.name as StringKey)}</p>
              <p className="text-sm">{t(def.text as StringKey)}</p>
              <p className="text-sm text-ink-2">{costText(def)}</p>
              {hearts < def.hearts ? (
                <p className="mt-1 text-sm text-ink-2">
                  {t("ui.services.atHearts", { hearts: def.hearts })}
                </p>
              ) : (
                <ServiceControls def={def} />
              )}
            </li>
          ))}
        </ul>
      )}
    </Sheet>
  );
}

/** "250 Pels, 3 a day", or "Free, 3 a day". */
function costText(def: ServiceDef): string {
  const price = def.pels > 0 ? t("ui.services.pels", { pels: def.pels }) : t("ui.services.free");
  return t("ui.services.cost", { price, uses: def.perDay });
}

/** The question and the "none with you" line of a service that takes a stack from the bag. */
const BAG_ASKS: Record<"relic" | "glass" | "flower", readonly [StringKey, StringKey]> = {
  relic: ["ui.services.relic", "ui.services.noRelics"],
  glass: ["ui.services.glass", "ui.services.noGlass"],
  flower: ["ui.services.flower", "ui.services.noFlowers"],
};

/** What a service needs picked, then the button that asks for it. */
function ServiceControls({ def }: { def: ServiceDef }) {
  const useService = usePlay((state) => state.useService);
  const pickForService = usePlay((state) => state.pickForService);
  const raiseForService = usePlay((state) => state.raiseForService);
  const moveSite = usePlay((state) => state.moveSite);
  const inventory = usePlay((state) => state.inventory);
  const weapons = usePlay((state) => state.weapons);
  const armor = usePlay((state) => state.armor);
  const projects = usePlay((state) => state.projects);
  const day = usePlay((state) => state.sky.day);
  const [swapFrom, setSwapFrom] = useState<number | null>(null);
  const [dye, setDye] = useState<string | null>(null);
  const [spellFrom, setSpellFrom] = useState<number | null>(null);
  const research = usePlay((state) => state.research);
  const workshopSigns = usePlay((state) => state.workshopSigns);
  const [tradeFrom, setTradeFrom] = useState<string | null>(null);
  const golems = useGolems();
  const [tuneFor, setTuneFor] = useState<string | null>(null);
  const row = "mt-2 flex flex-wrap items-center gap-2";
  const ask = serviceAsk(def);

  switch (ask) {
    case "ask":
      return (
        <div className={row}>
          <Button onClick={() => useService(def.id)}>{t("ui.services.ask")}</Button>
        </div>
      );
    case "field":
    case "chest":
      return (
        <div className={row}>
          <Button
            onClick={() =>
              pickForService({
                service: def.id,
                villager: def.villager,
                kind: ask === "field" ? "soil" : "fetch",
              })
            }
          >
            {t(ask === "field" ? "ui.services.chooseField" : "ui.services.chooseChest")}
          </Button>
        </div>
      );
    case "plot":
      return (
        <div className={row}>
          <Button onClick={() => raiseForService(def.id)}>{t("ui.services.choosePlot")}</Button>
        </div>
      );
    case "site": {
      const sites = movableSites(projects);
      if (sites.length === 0)
        return <p className="mt-1 text-sm text-ink-2">{t("ui.services.noSites")}</p>;
      return (
        <div className={row}>
          {sites.map((project) => {
            const name = lookups.project(project)?.name;
            return (
              <Button key={project} quiet onClick={() => moveSite(def.id, project)}>
                {t("ui.services.move", { name: name ? t(name as StringKey) : project })}
              </Button>
            );
          })}
        </div>
      );
    }
    case "relic":
    case "glass":
    case "flower": {
      const slots = taggedSlots(inventory, ask);
      const [question, none] = BAG_ASKS[ask];
      if (slots.length === 0) {
        return <p className="mt-1 text-sm text-ink-2">{t(none)}</p>;
      }
      return (
        <>
          <p className="mt-2 text-sm">{t(question)}</p>
          <div className={row}>
            {slots.map((slot) => {
              const stack = inventory[slot];
              return stack ? (
                <Pick
                  key={slot}
                  item={stack.item}
                  label={stackLabel(stack)}
                  onPick={() => useService(def.id, { slot })}
                />
              ) : null;
            })}
          </div>
        </>
      );
    }
    case "base": {
      const bases = brewBases(inventory);
      if (bases.length === 0)
        return <p className="mt-1 text-sm text-ink-2">{t("ui.services.noBases")}</p>;
      return (
        <>
          <p className="mt-2 text-sm">{t("ui.services.base")}</p>
          <div className={row}>
            {bases.map((item) => (
              <Pick
                key={item}
                item={item}
                label={itemName(item)}
                onPick={() => useService(def.id, { item })}
              />
            ))}
          </div>
        </>
      );
    }
    case "entry": {
      // Quill's hint (v0.7, 5.1): one hex of an entry we could study now.
      const open = journalRows(research).filter((row) => row.state === "open");
      if (open.length === 0)
        return <p className="mt-1 text-sm text-ink-2">{t("ui.services.noEntries")}</p>;
      return (
        <>
          <p className="mt-2 text-sm">{t("ui.services.entry")}</p>
          <div className={row}>
            {open.map(({ def: entry }) => (
              <Button key={entry.id} quiet onClick={() => useService(def.id, { entry: entry.id })}>
                {t(entry.name as StringKey)}
              </Button>
            ))}
          </div>
        </>
      );
    }
    case "ledger": {
      // Brie sets the line a workshop works first (v0.8, 5.7).
      const signs = workshopSigns();
      if (signs.length === 0)
        return <p className="mt-1 text-sm text-ink-2">{t("ui.services.noWorkshops")}</p>;
      return (
        <>
          <p className="mt-2 text-sm">{t("ui.service.setLedger")}</p>
          {signs.map(({ cell, shop }) => (
            <div key={`${cell.x},${cell.y},${cell.z}`} className={row}>
              <span className="font-bold">{t(`workshop.${shop.kind}.name` as StringKey)}</span>
              {WORKSHOPS[shop.kind].lines.map((line) => (
                <Button
                  key={line.id}
                  quiet
                  active={shop.first === line.id}
                  onClick={() => useService(def.id, { cell, line: line.id })}
                >
                  {lineText(line)}
                </Button>
              ))}
            </div>
          ))}
        </>
      );
    }
    case "known": {
      // Wick binds a Shared Note of an entry we know (D-267).
      const known = journalRows(research).filter((row) => row.state === "known");
      if (known.length === 0)
        return <p className="mt-1 text-sm text-ink-2">{t("ui.services.noKnown")}</p>;
      return (
        <>
          <p className="mt-2 text-sm">{t("ui.services.known")}</p>
          <div className={row}>
            {known.map(({ def: entry }) => (
              <Button key={entry.id} quiet onClick={() => useService(def.id, { entry: entry.id })}>
                {t(entry.name as StringKey)}
              </Button>
            ))}
          </div>
        </>
      );
    }
    case "enchanted": {
      // Wick lifts one enchant of a piece onto a page (D-267).
      const found = enchantedGear(weapons, inventory);
      if (found.length === 0)
        return <p className="mt-1 text-sm text-ink-2">{t("ui.services.noEnchants")}</p>;
      return (
        <>
          <p className="mt-2 text-sm">{t("ui.services.lift")}</p>
          {found.map(({ at, stack, enchants }) => (
            <div key={"weaponSlot" in at ? `w${at.weaponSlot}` : `b${at.slot}`} className={row}>
              <Sprite id={stack.item} scale={2} />
              {enchants.map((one) => (
                <Button
                  key={one.id}
                  quiet
                  onClick={() => useService(def.id, { ...at, enchant: one.id })}
                >
                  {enchantLabel(one.id, one.level)}
                </Button>
              ))}
            </div>
          ))}
        </>
      );
    }
    case "trade": {
      // Quill's trade (v0.7, 5.1): points of one aspect for one of another.
      const price = balance.research.tradeFrom;
      const can = ASPECT_ORDER.filter((id) => (research.points[id] ?? 0) >= price);
      if (can.length === 0)
        return <p className="mt-1 text-sm text-ink-2">{t("ui.services.noTrade", { price })}</p>;
      const from = tradeFrom && can.includes(tradeFrom) ? tradeFrom : null;
      const aspectPick = (aspect: string, onPick: () => void, active = false) => (
        <Pick
          key={aspect}
          item={phialOf(aspect) ?? aspect}
          label={`${aspectName(aspect)} ${research.points[aspect] ?? 0}`}
          active={active}
          onPick={onPick}
        />
      );
      return (
        <>
          <p className="mt-2 text-sm">{t("ui.services.tradeGive", { price })}</p>
          <div className={row}>
            {can.map((aspect) => aspectPick(aspect, () => setTradeFrom(aspect), from === aspect))}
          </div>
          {from && (
            <>
              <p className="mt-2 text-sm">{t("ui.services.tradeWant")}</p>
              <div className={row}>
                {ASPECT_ORDER.filter((aspect) => aspect !== from).map((aspect) =>
                  aspectPick(aspect, () => useService(def.id, { trade: { from, to: aspect } })),
                )}
              </div>
            </>
          )}
        </>
      );
    }
    case "sapling":
      return (
        <div className={row}>
          {graftable().map((item) => (
            <Pick
              key={item}
              item={item}
              label={itemName(item)}
              onPick={() => useService(def.id, { item })}
            />
          ))}
        </div>
      );
    case "seeds": {
      const slots = swapSlots(inventory);
      if (slots.length === 0) {
        return <p className="mt-1 text-sm text-ink-2">{t("ui.services.noSeeds")}</p>;
      }
      const from = swapFrom !== null && slots.includes(swapFrom) ? swapFrom : null;
      const giving = from === null ? undefined : inventory[from]?.item;
      return (
        <>
          <p className="mt-2 text-sm">{t("ui.services.swapGive")}</p>
          <div className={row}>
            {slots.map((slot) => {
              const stack = inventory[slot];
              return stack ? (
                <Pick
                  key={slot}
                  item={stack.item}
                  label={stackLabel(stack)}
                  active={from === slot}
                  onPick={() => setSwapFrom(slot)}
                />
              ) : null;
            })}
          </div>
          {from !== null && (
            <>
              <p className="mt-2 text-sm">{t("ui.services.swapWant")}</p>
              <div className={row}>
                {seedsInSeason(day)
                  .filter((item) => item !== giving)
                  .map((item) => (
                    <Pick
                      key={item}
                      item={item}
                      label={itemName(item)}
                      onPick={() => {
                        useService(def.id, { slot: from, item });
                        setSwapFrom(null);
                      }}
                    />
                  ))}
              </div>
            </>
          )}
        </>
      );
    }
    case "weapon":
    case "head":
    case "gemmed": {
      const kind = ask === "weapon" ? "temper" : ask === "head" ? "rework" : "unset";
      const found = workables(kind, weapons, inventory, def);
      if (found.length === 0) {
        const none =
          ask === "weapon"
            ? "ui.services.noWeapons"
            : ask === "head"
              ? "ui.services.noHeads"
              : "ui.services.noGems";
        return <p className="mt-1 text-sm text-ink-2">{t(none)}</p>;
      }
      return (
        <div className={row}>
          {found.map(({ at, stack, ingots }) => (
            <Pick
              key={"weaponSlot" in at ? `w${at.weaponSlot}` : `b${at.slot}`}
              item={stack.item}
              label={ask === "gemmed" ? unsetLabel(stack) : workLabel(stack, ingots)}
              onPick={() => useService(def.id, at)}
            />
          ))}
        </div>
      );
    }
    case "spell": {
      // Sable reads the spell on a holder, or moves it to one that holds its length (D-360).
      const found = spelledIn(inventory);
      if (found.length === 0)
        return <p className="mt-1 text-sm text-ink-2">{t("ui.services.noSpell")}</p>;
      if (def.kind === "read_spell" || spellFrom === null) {
        return (
          <div className={row}>
            {found.map(({ slot, spell }) => (
              <Pick
                key={slot}
                item={inventory[slot]?.item ?? ""}
                label={spell.name}
                onPick={() =>
                  def.kind === "read_spell" ? useService(def.id, { slot }) : setSpellFrom(slot)
                }
              />
            ))}
          </div>
        );
      }
      const moving = found.find((one) => one.slot === spellFrom);
      const holders = moving
        ? holdersFor(inventory, moving.spell).filter((one) => one.slot !== spellFrom)
        : [];
      if (holders.length === 0)
        return <p className="mt-1 text-sm text-ink-2">{t("ui.services.noHolder")}</p>;
      return (
        <div className={row}>
          {holders.map(({ slot, item }) => (
            <Pick
              key={slot}
              item={item}
              label={itemName(item)}
              onPick={() => {
                useService(def.id, { slot: spellFrom, to: slot });
                setSpellFrom(null);
              }}
            />
          ))}
        </div>
      );
    }
    case "golem": {
      // Otis winds a golem, or moves its core into another body (D-370).
      if (golems.length === 0)
        return <p className="mt-1 text-sm text-ink-2">{t("ui.services.noGolems")}</p>;
      const label = (golem: (typeof golems)[number]) =>
        t("ui.services.golem", {
          body: itemName(`item.golem_body_${golem.body}`),
          job: t(`ui.golem.job.${golem.job}` as StringKey),
        });
      const tuning =
        def.kind === "tune_core" ? golems.find((one) => one.id === tuneFor) : undefined;
      if (tuning) {
        const bodies = bodiesFor(tuning, inventory);
        return (
          <div className={row}>
            <span className="text-sm">{label(tuning)}</span>
            {bodies.length === 0 ? (
              <span className="text-sm text-ink-2">{t("ui.services.noBodies")}</span>
            ) : (
              bodies.map(({ slot, item }) => (
                <Pick
                  key={slot}
                  item={item}
                  label={itemName(item)}
                  onPick={() => {
                    useService(def.id, { cell: tuning.bench, slot });
                    setTuneFor(null);
                  }}
                />
              ))
            )}
            <Button quiet onClick={() => setTuneFor(null)}>
              {t("ui.common.back")}
            </Button>
          </div>
        );
      }
      return (
        <div className={row}>
          {golems.map((golem) => (
            <Button
              key={golem.id}
              quiet
              onClick={() =>
                def.kind === "tune_core"
                  ? setTuneFor(golem.id)
                  : useService(def.id, { cell: golem.bench })
              }
            >
              {label(golem)}
            </Button>
          ))}
        </div>
      );
    }
    case "living": {
      // Rowan resets a living piece, worn or in the bag (v0.9, 5.2).
      const found = [
        ...armor.flatMap((stack, armorSlot) =>
          stack && hasLearned(stack) ? [{ at: { armorSlot }, stack }] : [],
        ),
        ...inventory.flatMap((stack, slot) =>
          stack && hasLearned(stack) ? [{ at: { slot }, stack }] : [],
        ),
      ];
      if (found.length === 0)
        return <p className="mt-1 text-sm text-ink-2">{t("ui.services.noLiving")}</p>;
      return (
        <div className={row}>
          {found.map(({ at, stack }) => (
            <Pick
              key={"armorSlot" in at ? `a${at.armorSlot}` : `b${at.slot}`}
              item={stack.item}
              label={itemName(stack.item)}
              onPick={() => useService(def.id, at)}
            />
          ))}
        </div>
      );
    }
    case "dye":
      return (
        <>
          <div className={row}>
            {DYE_LOOKS.map((look) => {
              const item = `item.dye_${look}`;
              return (
                <Pick
                  key={item}
                  item={item}
                  label={itemName(item)}
                  active={dye === item}
                  onPick={() => setDye(item)}
                />
              );
            })}
          </div>
          {dye && (
            <div className={row}>
              <Button onClick={() => useService(def.id, { item: dye })}>
                {t("ui.services.dyeOutfit")}
              </Button>
              <Button
                quiet
                onClick={() =>
                  pickForService({
                    service: def.id,
                    villager: def.villager,
                    kind: "dye",
                    item: dye,
                  })
                }
              >
                {t("ui.services.dyePiece")}
              </Button>
            </div>
          )}
        </>
      );
  }
}

/** A thing for Odette, with what the next temper asks: "Twig blade (3 Copper ingot)". */
/** A piece Odette can unset, with the gems that come out of it (D-260, D-263). */
function unsetLabel(stack: ItemStack): string {
  const inst = stack.inst;
  const sockets = inst && "gear" in inst ? (inst.gear?.sockets ?? []) : [];
  const gems = sockets.filter((gem): gem is string => gem !== null).map(itemName);
  return t("ui.services.unsetLabel", { name: stackLabel(stack), gems: gems.join(", ") });
}

function workLabel(stack: ItemStack, ingots?: readonly (readonly [string, number])[]): string {
  const name = stackLabel(stack);
  const [first, ...more] = ingots ?? [];
  if (!first) return name;
  const label = t("ui.services.ingots", { name, count: first[1], ingot: itemName(first[0]) });
  // A level that asks more than ingots (Greta's ember coal, D-194) names the rest after.
  return more.reduce(
    (text, [item, count]) => t("ui.services.andMore", { text, count, item: itemName(item) }),
    label,
  );
}

/** What is in the chest Pip looked into (D-126): pick one and Pip brings its first stack. */
export function FetchScreen() {
  const panel = usePlay((state) => state.panel);
  const close = usePlay((state) => state.close);
  const useService = usePlay((state) => state.useService);
  if (panel?.kind !== "fetch") return null;
  const { service, cell, items } = panel;

  return (
    <Sheet
      title={t("ui.services.fetchTitle", { name: nameOf(panel.villager).name })}
      onClose={close}
      wallet
    >
      {items.length === 0 ? (
        <p className="mt-2 text-ink-2">{t("ui.services.fetchEmpty")}</p>
      ) : (
        <>
          <p className="mt-2 text-ink-2">{t("ui.services.fetchHint")}</p>
          <div className="mt-2 flex flex-wrap gap-2">
            {items.map((item) => (
              <Pick
                key={item}
                item={item}
                label={itemName(item)}
                onPick={() => {
                  useService(service, { cell, item });
                  close();
                }}
              />
            ))}
          </div>
        </>
      )}
    </Sheet>
  );
}

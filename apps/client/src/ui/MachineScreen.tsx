import { balance, type StringKey } from "@azalea/content";
import { componentOf, ticks } from "@azalea/sim";
import { t } from "../i18n";
import { lookups } from "../net/WorldMirror";
import { usePlay } from "../services";
import { bagOrder } from "./bagOrder";
import { CardRow, SidesRow, firstCard, isCardFor } from "./CardRow";
import { ItemSlot, itemName } from "./ItemSlot";
import { Sheet } from "./Sheet";
import { Sprite } from "./sprites";

const bar = "h-[8px] bg-wood-2";

/** A fluid's band in a gauge, from its definition: a step of a palette ramp. */
function gaugeColor(fluid: string): string {
  return `var(--color-${lookups.fluid(fluid)?.gauge ?? "sky-3"})`;
}

/**
 * A machine (v0.2 spec, 7.2 and 11): what goes in, how far along it is, what
 * came out, its tank and whether it is warm, above the bag. Picking a thing
 * sends the whole stack across, the same way as at a chest. Every machine
 * shows this one screen: what it has is read from its definition.
 */
export function MachineScreen() {
  const inventory = usePlay((state) => state.inventory);
  const machine = usePlay((state) => state.machine);
  const defId = usePlay((state) => state.machineDef);
  const warm = usePlay((state) => state.machineWarm);
  const torqueShare = usePlay((state) => state.machineShare);
  const sparkShare = usePlay((state) => state.machineSpark);
  const tick = usePlay((state) => state.tick);
  const move = usePlay((state) => state.machineMove);
  const close = usePlay((state) => state.close);
  const cards = usePlay((state) => state.machineCards);
  const sides = usePlay((state) => state.machineSides);
  const facing = usePlay((state) => state.machineFacing);
  const setSides = usePlay((state) => state.setMachineSides);
  if (!machine) return null;

  const def = defId ? lookups.tileEntityDef(defId) : undefined;
  const tankDef = componentOf(def, "tank");
  const needsHeat = componentOf(def, "processor")?.needsHeat !== undefined;
  const hasSides = componentOf(def, "processor")?.sides === true;
  const takesCards = componentOf(def, "cardSlots")?.fits === "machine";
  const cardSlot = takesCards ? firstCard(inventory, "machine") : -1;

  const recipe = machine.recipe ? lookups.recipe(machine.recipe) : undefined;
  // A Foundry melts on its own clock (6.2).
  const foundry = machine.foundry;
  const melting = foundry !== undefined && foundry.melting.length > 0;
  const timeSec = recipe?.timeSec ?? (melting ? balance.foundry.meltSec : 0);
  const left = timeSec > 0 && machine.doneAtTick !== undefined ? machine.doneAtTick - tick : 0;
  const done = timeSec > 0 ? Math.min(1, Math.max(0, 1 - left / Math.max(1, ticks(timeSec)))) : 0;
  const makes = recipe?.outputs[0]?.item;
  const status = foundry
    ? !foundry.formed
      ? t("ui.foundry.notFormed")
      : melting
        ? t("ui.foundry.melting")
        : t("ui.machine.resting")
    : !recipe
      ? t("ui.machine.resting")
      : makes
        ? t("ui.hud.making", { name: itemName(makes) })
        : t("ui.hud.working");
  const fluidSprite = (id: string) => lookups.fluid(id)?.sprite ?? `ui.${id}`;

  const tank = machine.tank;
  const fluid = tank?.fluid ?? null;
  const share = tankDef && tank ? Math.min(1, tank.mb / tankDef.capacityMb) : 0;
  const grid = "mt-2 grid grid-cols-6 justify-items-center gap-y-1 sm:grid-cols-9";

  return (
    <Sheet title={def ? t(def.name as StringKey) : ""} onClose={close}>
      <div className="mt-2 flex flex-wrap items-end gap-x-4 gap-y-2">
        <section aria-label={t("ui.machine.in")}>
          <h2 className="text-sm text-ink-2">{t("ui.machine.in")}</h2>
          <div className="flex gap-1">
            {machine.in.map((stack, slot) => (
              <ItemSlot
                key={slot}
                index={slot + 1}
                scale={2}
                stack={stack}
                onPick={() => move({ c: "in", slot }, { c: "inv", slot: -1 })}
              />
            ))}
          </div>
        </section>
        <div role="status" className="min-w-24 flex-1 pb-3">
          <p className="text-sm">{status}</p>
          <div className={`mt-1 ${bar}`}>
            <div className="h-full bg-leaf-3" style={{ width: `${Math.round(done * 100)}%` }} />
          </div>
        </div>
        {machine.out.length > 0 && (
          <section aria-label={t("ui.machine.out")}>
            <h2 className="text-sm text-ink-2">{t("ui.machine.out")}</h2>
            <div className="flex gap-1">
              {machine.out.map((stack, slot) => (
                <ItemSlot
                  key={slot}
                  index={slot + 1}
                  scale={2}
                  stack={stack}
                  onPick={() => move({ c: "out", slot }, { c: "inv", slot: -1 })}
                />
              ))}
            </div>
          </section>
        )}
      </div>

      {tankDef && tank && (
        <div className="mt-3 flex items-center gap-2">
          {fluid && <Sprite id={fluidSprite(fluid)} scale={2} />}
          <div className="min-w-0 flex-1">
            <p className="text-sm">
              {fluid
                ? t("ui.machine.tank", {
                    name: t(`${fluid}.name` as StringKey),
                    mb: tank.mb,
                    capacity: tankDef.capacityMb,
                  })
                : t("ui.machine.tankEmpty", { capacity: tankDef.capacityMb })}
            </p>
            <div className={`mt-1 ${bar}`}>
              <div
                className="h-full"
                style={{
                  width: `${Math.round(share * 100)}%`,
                  background: fluid ? gaugeColor(fluid) : undefined,
                }}
              />
            </div>
          </div>
        </div>
      )}
      {foundry && (
        <div className="mt-3 flex flex-col gap-2">
          {foundry.tank.length === 0 && (
            <p className="text-sm">{t("ui.foundry.noMetal", { capacity: foundry.capacityMb })}</p>
          )}
          {foundry.tank.length > 0 && (
            <div>
              <div
                className={`flex ${bar}`}
                data-testid="foundry-tank"
                role="img"
                aria-label={foundry.tank
                  .map((metal) =>
                    t("ui.foundry.band", {
                      name: t(`${metal.fluid}.name` as StringKey),
                      mb: metal.mb,
                    }),
                  )
                  .join(", ")}
              >
                {foundry.tank.map((metal) => (
                  <div
                    key={metal.fluid}
                    className="h-full"
                    style={{
                      width: `${(Math.min(1, metal.mb / foundry.capacityMb) * 100).toFixed(2)}%`,
                      background: gaugeColor(metal.fluid),
                    }}
                  />
                ))}
              </div>
              <ul className="mt-1 flex flex-wrap gap-x-3 gap-y-1">
                {foundry.tank.map((metal) => (
                  <li key={metal.fluid} className="flex items-center gap-1 text-sm">
                    <Sprite id={fluidSprite(metal.fluid)} scale={1} />
                    {t("ui.foundry.band", {
                      name: t(`${metal.fluid}.name` as StringKey),
                      mb: metal.mb,
                    })}
                  </li>
                ))}
              </ul>
              <p className="text-sm text-ink-2">
                {t("ui.foundry.room", {
                  mb: foundry.tank.reduce((sum, metal) => sum + metal.mb, 0),
                  capacity: foundry.capacityMb,
                })}
              </p>
            </div>
          )}
          <div className="flex items-center gap-2">
            <Sprite id={fluidSprite("fluid.magma")} scale={2} />
            <div className="min-w-0 flex-1">
              <p className="text-sm">
                {t("ui.foundry.magma", { mb: foundry.magmaMb, capacity: foundry.magmaCapacityMb })}
              </p>
              <div className={`mt-1 ${bar}`}>
                <div
                  className="h-full"
                  style={{
                    width: `${Math.round(Math.min(1, foundry.magmaMb / foundry.magmaCapacityMb) * 100)}%`,
                    background: gaugeColor("fluid.magma"),
                  }}
                />
              </div>
            </div>
          </div>
        </div>
      )}
      {needsHeat && (
        <p className={`mt-3 text-sm ${warm ? "text-ink-2" : "text-warm-1"}`}>
          {t(warm ? "ui.machine.warm" : "ui.machine.cold")}
        </p>
      )}

      {sparkShare !== null && (
        <p className={`mt-3 text-sm ${sparkShare > 0 ? "text-ink-2" : "text-warm-1"}`}>
          {sparkShare > 0
            ? t("ui.machine.spark", { percent: Math.round(sparkShare * 100) })
            : t("ui.machine.noSpark")}
        </p>
      )}

      {torqueShare !== null && sparkShare === null && (
        <p className={`mt-3 text-sm ${torqueShare > 0 ? "text-ink-2" : "text-warm-1"}`}>
          {torqueShare > 0
            ? t("ui.machine.torque", { percent: Math.round(torqueShare * 100) })
            : t("ui.machine.noTorque")}
        </p>
      )}

      {takesCards && (
        <CardRow
          cards={cards}
          canPut={cardSlot >= 0}
          onPut={() => move({ c: "inv", slot: cardSlot }, { c: "cards", slot: -1 })}
          onTake={(slot) => move({ c: "cards", slot }, { c: "inv", slot: -1 })}
        />
      )}
      {hasSides && <SidesRow sides={sides} facing={facing} onSet={setSides} />}

      <h2 className="mt-4 text-lg font-bold">{t("ui.chest.yours")}</h2>
      <div className={grid}>
        {bagOrder(inventory.length).map((slot) => (
          <ItemSlot
            key={slot}
            index={slot + 1}
            scale={2}
            stack={inventory[slot] ?? null}
            onPick={() =>
              // A card goes to the card slots, anything else in.
              move(
                { c: "inv", slot },
                {
                  c: takesCards && isCardFor(inventory[slot] ?? null, "machine") ? "cards" : "in",
                  slot: -1,
                },
              )
            }
          />
        ))}
      </div>
      <p className="mt-3 text-ink-2">{t("ui.chest.quickHint")}</p>
    </Sheet>
  );
}

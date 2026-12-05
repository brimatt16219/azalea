import { balance, type StringKey } from "@azalea/content";
import type { ItemStack } from "@azalea/protocol";
import { freshTool, toolOf, toolStats, type ToolInstance } from "@azalea/sim";
import { useState } from "react";
import { t } from "../i18n";
import { lookups } from "../net/WorldMirror";
import { usePlay } from "../services";
import { Button } from "./controls";
import { ItemSlot, itemName } from "./ItemSlot";

const rules = balance.tools;
const PARTS = ["head", "handle", "binding"] as const;
type PartSlot = (typeof PARTS)[number];

const PART_LABEL: Record<PartSlot, StringKey> = {
  head: "ui.bench.head",
  handle: "ui.bench.handle",
  binding: "ui.bench.binding",
};

interface Held {
  slot: number;
  stack: ItemStack;
}

/** Bag slots holding something that passes the test, in bag order. */
function held(
  inventory: readonly (ItemStack | null)[],
  test: (stack: ItemStack) => boolean,
): Held[] {
  return inventory.flatMap((stack, slot) => (stack && test(stack) ? [{ slot, stack }] : []));
}

/** The picked slot while it still holds a choice, otherwise the first choice. */
function picked(choices: readonly Held[], want: number | undefined): Held | undefined {
  return choices.find((one) => one.slot === want) ?? choices[0];
}

/**
 * A row of choices from the bag. Each is a real button, so a tap, a click,
 * Enter and the gamepad's A all pick it, and the picked one shows pressed.
 */
function Choices({
  label,
  choices,
  chosen,
  onPick,
  empty,
}: {
  label: string;
  choices: readonly Held[];
  chosen: number | undefined;
  onPick: (slot: number) => void;
  empty: StringKey;
}) {
  return (
    <div className="flex flex-col gap-1">
      <h3 className="text-sm font-bold">{label}</h3>
      {choices.length === 0 ? (
        <p className="text-sm text-ink-2">{t(empty)}</p>
      ) : (
        <div role="group" aria-label={label} className="flex flex-wrap gap-1">
          {choices.map(({ slot, stack }) => (
            <ItemSlot
              key={slot}
              index={slot + 1}
              scale={2}
              stack={stack}
              chosen={slot === chosen}
              onPick={() => onPick(slot)}
            />
          ))}
        </div>
      )}
    </div>
  );
}

/** Speed, durability, tier, quality and traits, as the host will work them out. */
function StatLines({ tool }: { tool: ToolInstance }) {
  const stats = toolStats(lookups, rules, tool);
  const traits = stats.materials.map((material) => t(material.trait.name as StringKey));
  return (
    <>
      <p className="text-sm" data-testid="tool-stats">
        {t("ui.bench.stats", {
          tier: stats.tier,
          speed: Math.round(stats.speed * 10) / 10,
          durability: stats.maxDurability,
        })}
        {tool.quality > 1 && ` ${t("ui.bench.quality", { quality: tool.quality })}`}
      </p>
      {traits.length > 0 && (
        <p className="text-sm">{t("ui.bench.traits", { names: traits.join(", ") })}</p>
      )}
    </>
  );
}

/** Three part slots, what they would make, and a button to build it (11.1). */
function BuildTool() {
  const inventory = usePlay((state) => state.inventory);
  const buildTool = usePlay((state) => state.buildTool);
  const [want, setWant] = useState<Partial<Record<PartSlot, number>>>({});

  const choices = Object.fromEntries(
    PARTS.map((part) => [
      part,
      held(inventory, (stack) => lookups.item(stack.item)?.part?.slot === part),
    ]),
  ) as Record<PartSlot, Held[]>;
  const head = picked(choices.head, want.head);
  const handle = picked(choices.handle, want.handle);
  const binding = picked(choices.binding, want.binding);

  const headPart = head ? lookups.item(head.stack.item)?.part : undefined;
  const handlePart = handle ? lookups.item(handle.stack.item)?.part : undefined;
  const bindingPart = binding ? lookups.item(binding.stack.item)?.part : undefined;
  const result =
    headPart?.kind !== undefined ? lookups.toolItem(headPart.kind, headPart.material) : undefined;
  const inst = head?.stack.inst;
  const quality = inst && "stars" in inst ? Math.max(1, inst.stars) : 1;
  const tool =
    result && headPart?.kind && handlePart && bindingPart
      ? freshTool(
          lookups,
          rules,
          {
            kind: headPart.kind,
            parts: {
              head: headPart.material,
              handle: handlePart.material,
              binding: bindingPart.material,
            },
          },
          quality,
        )
      : undefined;

  return (
    <section aria-labelledby="bench-build">
      <h2 id="bench-build" className="text-lg font-bold">
        {t("ui.bench.build")}
      </h2>
      <div className="mt-2 flex flex-col gap-2">
        {PARTS.map((part) => (
          <Choices
            key={part}
            label={t(PART_LABEL[part])}
            choices={choices[part]}
            chosen={picked(choices[part], want[part])?.slot}
            onPick={(slot) => setWant((now) => ({ ...now, [part]: slot }))}
            empty="ui.bench.noPart"
          />
        ))}
      </div>
      {result && tool && head && handle && binding && (
        <div className="px-frame mt-3 flex flex-col gap-1 bg-sky-4 px-3 py-2 [--frame:var(--color-wood-4)]">
          <StatLines tool={tool} />
          <Button
            className="mt-1 self-start"
            onClick={() => buildTool(head.slot, handle.slot, binding.slot)}
          >
            {t("ui.bench.make", { name: itemName(result.id) })}
          </Button>
        </div>
      )}
    </section>
  );
}

/** A tool's level, XP and modifiers, and a modifier item to add (11.1). */
function ModifyTool() {
  const inventory = usePlay((state) => state.inventory);
  const modifyTool = usePlay((state) => state.modifyTool);
  const [want, setWant] = useState<{ tool?: number; item?: number }>({});

  const tools = held(inventory, (stack) => toolOf(lookups, rules, stack) !== undefined);
  const extras = held(inventory, (stack) => lookups.toolModifierOf(stack.item) !== undefined);
  const chosenTool = picked(tools, want.tool);
  const chosenItem = picked(extras, want.item);
  const tool = chosenTool ? toolOf(lookups, rules, chosenTool.stack) : undefined;
  const stats = tool ? toolStats(lookups, rules, tool) : undefined;
  const next = tool ? rules.xpToLevel[tool.level - 1] : undefined;

  return (
    <section aria-labelledby="bench-modify" className="mt-4">
      <h2 id="bench-modify" className="text-lg font-bold">
        {t("ui.bench.modify")}
      </h2>
      <div className="mt-2 flex flex-col gap-2">
        <Choices
          label={t("ui.bench.tool")}
          choices={tools}
          chosen={chosenTool?.slot}
          onPick={(slot) => setWant((now) => ({ ...now, tool: slot }))}
          empty="ui.bench.noTool"
        />
        {tool && stats && (
          <div className="px-frame flex flex-col gap-1 bg-sky-4 px-3 py-2 [--frame:var(--color-wood-4)]">
            <p className="text-sm font-bold">
              {next !== undefined
                ? t("ui.bench.levelNext", { level: tool.level, xp: tool.xp, next })
                : t("ui.bench.level", { level: tool.level, xp: tool.xp })}
            </p>
            <StatLines tool={tool} />
            <p className="text-sm">
              {t("ui.bench.slots", { used: stats.usedSlots, slots: stats.slots })}
            </p>
            {stats.modifiers.length > 0 && (
              <p className="text-sm">
                {t("ui.bench.modifiers", {
                  names: stats.modifiers
                    .map((one) => `${t(one.def.name as StringKey)} ${one.level}`)
                    .join(", "),
                })}
              </p>
            )}
          </div>
        )}
        {tool && (
          <Choices
            label={t("ui.bench.modifier")}
            choices={extras}
            chosen={chosenItem?.slot}
            onPick={(slot) => setWant((now) => ({ ...now, item: slot }))}
            empty="ui.bench.noModifier"
          />
        )}
        {chosenTool && chosenItem && (
          <Button
            className="self-start"
            onClick={() => modifyTool(chosenTool.slot, chosenItem.slot)}
          >
            {t("ui.bench.apply", { name: itemName(chosenItem.stack.item) })}
          </Button>
        )}
      </div>
    </section>
  );
}

/** The Tool Bench's own part of its screen: building and modifying tools. */
export function ToolBench() {
  return (
    <>
      <BuildTool />
      <ModifyTool />
      <h2 className="mt-4 text-lg font-bold">{t("ui.bench.parts")}</h2>
    </>
  );
}

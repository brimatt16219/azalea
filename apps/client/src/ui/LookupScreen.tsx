import { content, type FluidDef, type RecipeDef, type StringKey } from "@azalea/content";
import { t } from "../i18n";
import { usePlay } from "../services";
import { thingName } from "./almanac";
import { Button } from "./controls";
import { itemDescription } from "./CraftList";
import { itemName } from "./ItemSlot";
import {
  lockOf,
  stationEntity,
  stationNeedsHeat,
  usesOf,
  waysToGet,
  type Use,
  type Way,
} from "./lookup";
import { tagName } from "./recipes";
import { Sheet } from "./Sheet";
import { Sprite } from "./sprites";

const row =
  "px-frame flex flex-wrap items-center gap-2 bg-sky-4 px-3 py-2 [--frame:var(--color-wood-4)]";

/** A thing with its picture and name. Pressing it looks that thing up. */
export function ThingButton({
  item,
  count,
  label,
}: {
  item: string;
  count?: number;
  /** Said in place of the count and name. */
  label?: string;
}) {
  const lookUp = usePlay((state) => state.lookUp);
  const name = itemName(item);
  return (
    <Button
      quiet
      data-item={item}
      className="flex items-center gap-2 px-2 text-left"
      onClick={() => lookUp(item)}
    >
      <Sprite id={item} scale={2} />
      <span>{label ?? (count === undefined ? name : t("ui.lookup.stack", { count, name }))}</span>
    </Button>
  );
}

/** A loot roll in words: how many, and whether it is sure. */
export function rollText(roll: { item: string; min: number; max: number; chance: number }): string {
  const name = itemName(roll.item);
  const text =
    roll.min === roll.max
      ? t("ui.lookup.stack", { count: roll.max, name })
      : t("ui.lookup.range", { min: roll.min, max: roll.max, name });
  return roll.chance >= 1 ? text : t("ui.lookup.sometimes", { text });
}

const fluids: readonly FluidDef[] = content.fluids;
const fluidOf = (id: string) => fluids.find((fluid) => fluid.id === id);
const fluidName = (id: string): string => {
  const key = fluidOf(id)?.name;
  return key ? t(key as StringKey) : id;
};

/** An amount of a fluid, with its picture. It is not a thing to look up. */
function FluidAmount({ fluid, mb }: { fluid: string; mb: number }) {
  const sprite = fluidOf(fluid)?.sprite;
  return (
    <span className="flex items-center gap-2 px-2" data-fluid={fluid}>
      {sprite && <Sprite id={sprite} scale={2} />}
      <span>{t("ui.lookup.fluid", { mb, name: fluidName(fluid) })}</span>
    </span>
  );
}

function stationLabel(station: string): string {
  if (station === "hand") return t("ui.lookup.byHand");
  return t("ui.lookup.at", { name: thingName(stationEntity(station) ?? station) });
}

function StationName({ station }: { station: string }) {
  return (
    <>
      {stationLabel(station)}
      {stationNeedsHeat(station) && ` (${t("ui.lookup.heat")})`}
    </>
  );
}

/** One recipe: where it is made, what goes in and what comes out, and what locks it. */
export function RecipeLine({ recipe, bare = false }: { recipe: RecipeDef; bare?: boolean }) {
  const flags = usePlay((state) => state.flags);
  const skills = usePlay((state) => state.skills);
  const open = usePlay((state) => state.open);
  const lock = lockOf(recipe, { flags, skills });
  return (
    <div className={`${row} ${lock ? "text-ink-3" : ""}`}>
      {!bare && (
        <span className="w-full text-sm font-bold">
          <StationName station={recipe.station} />
        </span>
      )}
      {recipe.inputs.map((input) => {
        const plain = "item" in input.ref ? itemName(input.ref.item) : tagName(input.ref.tag);
        const label =
          input.consumed === false
            ? t("ui.lookup.keeps", { name: plain })
            : input.emptied
              ? t("ui.lookup.emptied", { name: plain })
              : undefined;
        return "item" in input.ref ? (
          <ThingButton
            key={input.ref.item}
            item={input.ref.item}
            count={input.count}
            {...(label ? { label } : {})}
          />
        ) : (
          <span key={input.ref.tag} className="px-2">
            {label ?? t("ui.lookup.stack", { count: input.count, name: plain })}
          </span>
        );
      })}
      {recipe.fluidIn && <FluidAmount {...recipe.fluidIn} />}
      <span className="text-ink-2">{t("ui.lookup.gives")}</span>
      {recipe.fluidOut && <FluidAmount {...recipe.fluidOut} />}
      {recipe.outputs.map((output) => (
        <ThingButton key={output.item} item={output.item} count={output.count} />
      ))}
      {recipe.loot?.rolls.map((roll) => (
        <ThingButton key={roll.item} item={roll.item} label={rollText(roll)} />
      ))}
      {lock &&
        (lock.quest ? (
          <Button
            quiet
            className="w-full text-left"
            onClick={() => open({ kind: "almanac", questId: lock.quest?.id ?? "" })}
          >
            {t("ui.lookup.locked", { name: t(lock.quest.name as StringKey) })}
          </Button>
        ) : (
          <span className="w-full">{t("ui.lookup.lockedPlain")}</span>
        ))}
    </div>
  );
}

function wayText(way: Exclude<Way, { kind: "recipe" }>): string {
  switch (way.kind) {
    case "drop":
      if (way.tool) {
        return t("ui.lookup.dropWith", {
          name: thingName(way.from),
          tool: t(`ui.tool.${way.tool}` as StringKey),
        });
      }
      return t(way.sure ? "ui.lookup.drop" : "ui.lookup.dropSometimes", {
        name: thingName(way.from),
      });
    case "harvest":
      return t(way.ripe ? "ui.lookup.harvest" : "ui.lookup.unripe", {
        name: thingName(way.species),
      });
    case "accumulator":
      return t("ui.lookup.accumulator", { name: thingName(way.entity) });
    case "generator":
      return t("ui.lookup.generator", { name: thingName(way.entity) });
    case "fill":
      return t("ui.lookup.fill", { name: thingName(way.from), fluid: fluidName(way.fluid) });
    case "satchel":
      return t("ui.lookup.satchel", { name: thingName(way.item) });
    case "reward":
      return t("ui.lookup.reward", { name: thingName(way.quest) });
  }
}

/**
 * The ways and uses of a thing. Recipes are grouped by where they are made,
 * each group under its station's name, so a thing made in several places is
 * easy to compare (issue #177). The other ways follow.
 */
function Lines({ lines }: { lines: readonly (Way | Use)[] }) {
  if (lines.length === 0) return <p className="text-ink-2">{t("ui.lookup.none")}</p>;
  const stations = new Map<string, RecipeDef[]>();
  const rest: Exclude<Way | Use, { kind: "recipe" }>[] = [];
  for (const line of lines) {
    if (line.kind !== "recipe") {
      rest.push(line);
      continue;
    }
    const list = stations.get(line.recipe.station);
    if (list) list.push(line.recipe);
    else stations.set(line.recipe.station, [line.recipe]);
  }
  return (
    <div className="flex flex-col gap-3">
      {[...stations].map(([station, recipes]) => (
        <section key={station}>
          <h3 className="mb-1 text-sm font-bold">
            <StationName station={station} />
          </h3>
          <ul className="flex flex-col gap-2">
            {recipes.map((recipe) => (
              <li key={recipe.id}>
                <RecipeLine recipe={recipe} bare />
              </li>
            ))}
          </ul>
        </section>
      ))}
      {rest.length > 0 && (
        <ul className="flex flex-col gap-2">
          {rest.map((line, index) => (
            <li key={index}>
              <p className={row}>
                {line.kind === "feeds"
                  ? t("ui.lookup.feeds", { name: thingName(line.entity) })
                  : line.kind === "pours"
                    ? t("ui.lookup.pours", { name: thingName(line.entity) })
                    : wayText(line)}
              </p>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/**
 * The recipe lookup (11.1): how a thing is come by and what it goes into.
 * Every thing named on it can be pressed to look that up in turn. Closing it
 * goes back to the screen it was asked from.
 */
export function LookupScreen({ item }: { item: string }) {
  const close = usePlay((state) => state.close);
  return (
    <Sheet title={t("ui.lookup.title", { name: itemName(item) })} onClose={close}>
      <div className="mt-3 flex items-center gap-3">
        <Sprite id={item} scale={3} />
        <p className="min-w-0 break-words text-ink-2">{itemDescription(item)}</p>
      </div>
      <h2 className="mt-3 text-lg font-bold">{t("ui.lookup.madeBy")}</h2>
      <Lines lines={waysToGet(item)} />
      <h2 className="mt-3 text-lg font-bold">{t("ui.lookup.usedIn")}</h2>
      <Lines lines={usesOf(item)} />
    </Sheet>
  );
}

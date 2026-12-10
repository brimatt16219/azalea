import {
  CODEX_SECTIONS,
  codex,
  content,
  en,
  museum,
  type CodexSection,
  type StringKey,
} from "@azalea/content";
import { useState } from "react";
import { t } from "../i18n";
import { usePlay } from "../services";
import { Button } from "./controls";
import { itemName } from "./ItemSlot";
import { Sprite } from "./sprites";

const frame = "px-frame bg-glow-3 [--frame:var(--color-wood-4)]";

const creatures = new Map<string, { name: string; sprite: string }>(
  content.creatures.map((one) => [one.id, one]),
);
const mutations = new Map<string, { name: string }>(content.mutations.map((one) => [one.id, one]));

/** An entry's name: an item's, a creature's, a mutation's or a bee's. */
function entryName(entry: string): string {
  if (entry.startsWith("item.")) return itemName(entry);
  const key =
    creatures.get(entry)?.name ?? mutations.get(entry)?.name ?? (`${entry}.name` as StringKey);
  return key in en ? en[key as StringKey] : entry;
}

/** An entry's picture, where it has one. */
function entrySprite(entry: string): string | undefined {
  if (entry.startsWith("item.")) return content.items.find((one) => one.id === entry)?.sprite;
  return creatures.get(entry)?.sprite;
}

/** One entry: its picture and name once found, a silhouette and a question mark before. */
function Entry({ entry, found, shown }: { entry: string; found: boolean; shown: boolean }) {
  const sprite = entrySprite(entry);
  return (
    <li className="flex items-center gap-1 text-sm" data-found={found}>
      {sprite ? (
        <Sprite id={sprite} scale={1} className={found ? "" : "brightness-0 opacity-40"} />
      ) : null}
      <span className="break-words">{found ? entryName(entry) : t("ui.codex.unknown")}</span>
      {shown && <span className="text-ink-2">({t("ui.codex.inMuseum")})</span>}
    </li>
  );
}

/**
 * The codex (v0.8, 5.10, 11): a book with a tab for each section, its sets
 * with how much of each we have found, and what the museum shows.
 */
export function CodexTab() {
  const found = usePlay((state) => state.codex);
  const shown = usePlay((state) => state.museum);
  const [section, setSection] = useState<CodexSection>("crops");
  const known = new Set(found);
  const inMuseum = new Set(shown);
  const all = codex.sections[section];
  const have = all.filter((entry) => known.has(entry)).length;
  const sets = codex.sets.filter((one) => one.section === section);
  return (
    <>
      <div className="mt-2 flex flex-wrap gap-1" role="tablist">
        {CODEX_SECTIONS.map((id) => (
          <Button
            key={id}
            quiet
            active={section === id}
            role="tab"
            aria-selected={section === id}
            onClick={() => setSection(id)}
          >
            {t(`ui.codex.section.${id}`)}
          </Button>
        ))}
      </div>
      <p className="mt-2 font-bold">{t("ui.codex.found", { n: have, of: all.length })}</p>
      <h2 className="mt-2 text-lg font-bold">{t("ui.codex.sets")}</h2>
      <ul className="mt-1 grid gap-2 sm:grid-cols-2">
        {sets.map((set) => {
          const n = set.entries.filter((entry) => known.has(entry)).length;
          const whole = n === set.entries.length;
          return (
            <li key={set.id} className={`${frame} px-2 py-1`} data-whole={whole}>
              <p className="font-bold">
                {en[set.name as StringKey] ?? set.id}{" "}
                <span className="font-normal text-ink-2">
                  {whole
                    ? t("ui.codex.setDone")
                    : t("ui.codex.found", { n, of: set.entries.length })}
                </span>
              </p>
              <ul className="mt-1 grid gap-0.5">
                {set.entries.map((entry) => (
                  <Entry
                    key={entry}
                    entry={entry}
                    found={known.has(entry)}
                    shown={inMuseum.has(entry)}
                  />
                ))}
              </ul>
            </li>
          );
        })}
      </ul>
      <MuseumSets />
    </>
  );
}

/** The museum's sets, with how much of each the world shows (5.10). */
function MuseumSets() {
  const shown = usePlay((state) => state.museum);
  if (shown.length === 0) return null;
  const inMuseum = new Set(shown);
  return (
    <section className="mt-3">
      <h2 className="text-lg font-bold">{t("ui.codex.museumSets")}</h2>
      <ul className="mt-1 grid gap-1 sm:grid-cols-2">
        {museum.sets.map((set) => {
          const n = set.items.filter((item) => inMuseum.has(item)).length;
          return (
            <li key={set.id} className={`${frame} px-2 py-1 text-sm`}>
              <span className="font-bold">{t(`ui.museum.wing.${set.wing}`)}</span>{" "}
              {en[set.name as StringKey] ?? set.id}:{" "}
              {n === set.items.length
                ? t("ui.codex.setDone")
                : t("ui.codex.found", { n, of: set.items.length })}
            </li>
          );
        })}
      </ul>
    </section>
  );
}

import { en, type StringKey, type WorkshopLine } from "@azalea/content";
import { t } from "../i18n";
import { itemName } from "./ItemSlot";

/**
 * Workshops on screen (docs/29-milestone-v0.8-spec.md, 5.7). Pure text, so
 * it is tested without a screen.
 */

/** What goes in by name: an item's name or its tag's. */
function refName(ref: WorkshopLine["inputs"][number]["ref"]): string {
  if ("item" in ref) return itemName(ref.item);
  const key = `ui.tag.${ref.tag}` as StringKey;
  return key in en ? t(key) : ref.tag;
}

/** "2 Wheat -> 1 Flour", with the level a line asks for past the first. */
export function lineText(line: WorkshopLine): string {
  const ins = line.inputs.map((one) => `${one.count} ${refName(one.ref)}`).join(" + ");
  const out = `${line.output.count} ${itemName(line.output.item)}`;
  const level = line.level > 3 ? ` ${t("ui.workshop.lineLevel", { level: line.level })}` : "";
  return `${ins} -> ${out}${level}`;
}

/** "3 Bread, 2 Flour" from a ledger's counts. */
export function countsText(counts: Readonly<Record<string, number>>): string {
  return Object.entries(counts)
    .map(([item, count]) => `${count} ${itemName(item)}`)
    .join(", ");
}

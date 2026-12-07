import type { Objective, QuestDef, StringKey } from "@azalea/content";
import { t } from "../i18n";
import { lookups, type QuestBook } from "../net/WorldMirror";
import { tagName } from "./recipes";

/**
 * What the Almanac screens work out from the quest definitions and the
 * mirror's quest book (docs/23-milestone-v0.2-spec.md, 11.1). Nothing here
 * decides anything: the host says what is done and what was claimed.
 */

export type QuestState = "locked" | "open" | "done" | "claimed";

export function questState(book: QuestBook, quest: QuestDef): QuestState {
  if (book.claimed.includes(quest.id)) return "claimed";
  if (book.done.includes(quest.id)) return "done";
  // A quest that waits for a flag is open once the host tracks its progress.
  if (quest.opensWith !== undefined && !(quest.id in book.progress)) return "locked";
  return quest.needs.every((need) => book.done.includes(need)) ? "open" : "locked";
}

/** The name of anything a quest or a recipe can point at. */
export function thingName(id: string): string {
  const species = lookups.species(id);
  const main = species?.kind === "crop" ? species.harvest.rolls[0]?.item : undefined;
  const key =
    lookups.item(main ?? id)?.name ??
    lookups.tileEntityDef(id)?.name ??
    lookups.blockDef(id)?.name ??
    lookups.quest(id)?.name ??
    lookups.skill(id)?.name;
  // What is left is a kind of thing, named by its tag ("resource tree").
  return key ? t(key as StringKey) : tagName(id);
}

const COUNT_KEYS: Record<string, StringKey> = {
  harvested: "ui.almanac.obj.harvested",
  crafted: "ui.almanac.obj.crafted",
  grown: "ui.almanac.obj.grown",
  picked: "ui.almanac.obj.picked",
  potted: "ui.almanac.obj.potted",
  caught: "ui.almanac.obj.caught",
  met: "ui.almanac.obj.met",
  loved_gift: "ui.almanac.obj.loved_gift",
  requests: "ui.almanac.obj.requests",
  chain_steps: "ui.almanac.obj.chain_steps",
  scenes: "ui.almanac.obj.scenes",
  kits: "ui.almanac.obj.kits",
};

/** How much an objective asks for, as the host counts it. */
export function objectiveTarget(objective: Objective): number {
  if ("any" in objective || "flag" in objective || "project" in objective) return 1;
  if ("merit" in objective) return objective.merit;
  if ("licensed" in objective) return objective.licensed;
  if ("projects" in objective) return objective.projects;
  if ("have" in objective) return objective.count;
  if ("tiles" in objective) return objective.tiles;
  if ("plots" in objective) return objective.plots;
  if ("helpers" in objective) return objective.helpers;
  if ("freeHomes" in objective) return objective.freeHomes;
  if ("villagers" in objective) return objective.villagers;
  if ("friendship" in objective) return objective.hearts;
  if ("befriended" in objective) return objective.befriended;
  return objective.atLeast;
}

export function objectiveText(objective: Objective): string {
  if ("any" in objective) return objective.any.map(objectiveText).join(t("ui.almanac.obj.or"));
  if ("have" in objective) {
    const name =
      "item" in objective.have ? thingName(objective.have.item) : tagName(objective.have.tag);
    return t("ui.almanac.obj.have", { count: objective.count, name });
  }
  if ("count" in objective) {
    const [kind = "", ...rest] = objective.count.split(":");
    const name = rest.length > 0 ? thingName(rest.join(":")) : kind;
    return t(COUNT_KEYS[kind] ?? "ui.almanac.obj.count", { count: objective.atLeast, name });
  }
  if ("distinct" in objective) return t("ui.almanac.obj.distinct", { count: objective.atLeast });
  if ("standing" in objective) {
    return t("ui.almanac.obj.standing", {
      count: objective.atLeast,
      name: thingName(objective.standing),
    });
  }
  if ("tiles" in objective) return t("ui.almanac.obj.tiles", { count: objective.tiles });
  if ("plots" in objective) return t("ui.almanac.obj.plots", { count: objective.plots });
  if ("helpers" in objective) return t("ui.almanac.obj.helpers", { count: objective.helpers });
  if ("freeHomes" in objective) {
    return t("ui.almanac.obj.freeHomes", { count: objective.freeHomes });
  }
  if ("villagers" in objective) {
    return t("ui.almanac.obj.villagers", { count: objective.villagers });
  }
  if ("friendship" in objective) {
    const name = t(`${objective.friendship}.name` as StringKey);
    return t("ui.almanac.obj.friendship", { count: objective.hearts, name });
  }
  if ("befriended" in objective) {
    return t("ui.almanac.obj.befriended", {
      count: objective.befriended,
      hearts: objective.hearts,
    });
  }
  if ("merit" in objective) return t("ui.almanac.obj.merit", { count: objective.merit });
  if ("licensed" in objective) return t("ui.almanac.obj.licensed", { count: objective.licensed });
  if ("projects" in objective) return t("ui.almanac.obj.projects", { count: objective.projects });
  if ("project" in objective) {
    return t("ui.almanac.obj.project", { name: t(`${objective.project}.name` as StringKey) });
  }
  return t("ui.almanac.obj.flag");
}

export interface ObjectiveLine {
  text: string;
  value: number;
  target: number;
  /**
   * False while the quest is locked: the host counts a quest only once it
   * opens (D-060), so a locked quest has no numbers to show, only zeros.
   */
  counted: boolean;
}

/** A quest's objectives with how far along each is. A finished quest shows them all full. */
export function objectiveLines(book: QuestBook, quest: QuestDef): ObjectiveLine[] {
  const finished = book.done.includes(quest.id);
  const progress = book.progress[quest.id];
  const counted = questState(book, quest) !== "locked";
  return quest.objectives.map((objective, index) => {
    const target = objectiveTarget(objective);
    const value = finished ? target : Math.min(progress?.[index] ?? 0, target);
    return { text: objectiveText(objective), value, target, counted };
  });
}

/** How far along a quest is, from 0 to 1. */
export function questProgress(book: QuestBook, quest: QuestDef): number {
  const lines = objectiveLines(book, quest);
  const total = lines.reduce((sum, line) => sum + line.target, 0);
  return total === 0 ? 0 : lines.reduce((sum, line) => sum + line.value, 0) / total;
}

/** "What now?": up to three open quests, the ones with the most progress first. */
export function whatNow(book: QuestBook, quests: readonly QuestDef[] = lookups.quests): QuestDef[] {
  return quests
    .filter((quest) => questState(book, quest) === "open")
    .map((quest, order) => ({ quest, order, progress: questProgress(book, quest) }))
    .sort((a, b) => b.progress - a.progress || a.order - b.order)
    .slice(0, 3)
    .map(({ quest }) => quest);
}

/** How many completed quests still hold a reward for this character. */
export function waitingClaims(book: QuestBook): number {
  return book.done.filter((id) => !book.claimed.includes(id)).length;
}

/** The quests of one tab, in the order they are defined. */
export function questsOfTab(tab: string): QuestDef[] {
  return lookups.quests.filter((quest) => quest.tab === tab);
}

/**
 * Every tab that has a quest, in the order they first appear. A tab whose
 * quests all wait for a flag the world has not set (the Hearth tab before the
 * first Blooming) is not shown yet.
 */
export function almanacTabs(flags: readonly string[] = []): string[] {
  const opened = lookups.quests.filter(
    (quest) => quest.opensWith === undefined || flags.includes(quest.opensWith),
  );
  return [...new Set(opened.map((quest) => quest.tab))];
}

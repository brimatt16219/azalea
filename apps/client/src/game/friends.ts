import { balance, content, type ChainStepDef, type VillagerDef } from "@azalea/content";
import type { DailyRequest } from "@azalea/protocol";
import { lookups } from "../net/WorldMirror";

type ItemRef = VillagerDef["likes"]["loved"][number];

/** Whole hearts for friendship points, as the host counts them (sim `heartsFrom`). */
export function heartsFrom(points: number): number {
  const { hearts, pointsPerHeart } = balance.villagers;
  return Math.min(hearts, Math.floor(points / pointsPerHeart));
}

/** The lines of a heart scene, in order: what the dialogue box shows with Next (6.3). */
export function sceneLines(villager: string, scene: string): readonly string[] {
  const def = lookups.villager(villager)?.scenes.find((one) => one.id === scene);
  if (!def) return [];
  return def.steps.flatMap((step) => ("say" in step ? [step.say] : []));
}

/**
 * The loved things a villager has told this character about: one more for
 * each heart, so a new friend's favorites are found out by getting to know them.
 */
export function lovedKnown(villager: string, hearts: number): readonly ItemRef[] {
  const def = lookups.villager(villager);
  if (!def) return [];
  const loved: ItemRef[] = [
    ...def.favoriteDishes.map((item) => ({ item })),
    ...def.likes.loved.filter((ref) => !("item" in ref) || !def.favoriteDishes.includes(ref.item)),
  ];
  return loved.slice(0, hearts);
}

/** A villager's open requests of the day. */
export function openRequests(
  requests: readonly DailyRequest[],
  villager: string,
): readonly DailyRequest[] {
  return requests.filter((one) => one.villager === villager && one.doneBy === null);
}

/** The step of a villager's story this character has open, if their hearts reach it. */
export function openStep(villager: string, claimed: number, hearts: number): ChainStepDef | null {
  const step = lookups.chainStep(villager, claimed + 1);
  return step && hearts >= step.hearts ? step : null;
}

/** Every step of a villager's story, in order. */
export function storySteps(villager: string): readonly ChainStepDef[] {
  return (content.chainSteps ?? [])
    .filter((one) => one.villager === villager)
    .sort((a, b) => a.step - b.step);
}

import { balance } from "@azalea/content";
import { describe, expect, test } from "vitest";
import { lookups } from "../net/WorldMirror";
import { heartsFrom, lovedKnown, openStep, sceneLines, storySteps } from "./friends";

const FERN = "villager.fern";
const HEART = balance.villagers.pointsPerHeart;

describe("friendship as the client shows it (11.1)", () => {
  test("hearts are whole and stop at the most there are", () => {
    expect(heartsFrom(HEART - 1)).toBe(0);
    expect(heartsFrom(HEART * 3 + 10)).toBe(3);
    expect(heartsFrom(HEART * 99)).toBe(balance.villagers.hearts);
  });

  test("loved things are found out one per heart, favorite dishes first", () => {
    const fern = lookups.villager(FERN);
    expect(lovedKnown(FERN, 0)).toEqual([]);
    expect(lovedKnown(FERN, 1)).toEqual([{ item: fern?.favoriteDishes[0] }]);
    expect(lovedKnown(FERN, 10).length).toBeLessThanOrEqual(10);
  });

  test("a story's steps are in order, and the next opens with its hearts", () => {
    const steps = storySteps(FERN);
    expect(steps.map((step) => step.step)).toEqual([1, 2, 3]);
    expect(openStep(FERN, 0, 0)?.id).toBe(steps[0]?.id);
    const second = steps[1];
    if (!second) throw new Error("Fern has a second step");
    expect(openStep(FERN, 1, second.hearts - 1)).toBeNull();
    expect(openStep(FERN, 1, second.hearts)?.id).toBe(second.id);
    expect(openStep(FERN, 3, 10)).toBeNull();
  });

  test("a scene's lines are its says, in order", () => {
    const lines = sceneLines(FERN, "scene.fern.4");
    expect(lines.length).toBeGreaterThan(0);
    const steps = lookups.villager(FERN)?.scenes.find((one) => one.id === "scene.fern.4")?.steps;
    expect(lines).toEqual(steps?.flatMap((step) => ("say" in step ? [step.say] : [])));
    expect(lines.length).toBeLessThan(steps?.length ?? 0);
    expect(sceneLines(FERN, "scene.nobody")).toEqual([]);
  });
});

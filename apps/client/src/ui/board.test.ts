import { content } from "@azalea/content";
import { describe, expect, test } from "vitest";
import { looksProposed, orderGiven, projectNeeds } from "./board";

const def = (id: string) => {
  const found = content.projects.find((one) => one.id === id);
  if (!found) throw new Error(id);
  return found;
};

describe("the notice board (11.1)", () => {
  test("the Town Hearth is proposed once Linden is met, the rest after it opens", () => {
    expect(looksProposed(def("project.town_hearth"), [], [])).toBe(false);
    expect(looksProposed(def("project.town_hearth"), [], ["villager.linden"])).toBe(true);
    expect(looksProposed(def("project.bakery"), [], ["villager.linden"])).toBe(false);
    expect(looksProposed(def("project.bakery"), ["project.town_hearth"], [])).toBe(true);
  });

  test("a placed project asks its amounts times its multiplier, fluids in millibuckets", () => {
    const bath = def("project.bathhouse");
    const state = { x: 0, y: 0, z: 9, rotation: 0, mul: 1.5, given: {}, full: false, done: false };
    const lines = projectNeeds(bath, { ...state, given: { "item.brick": 30 } });
    expect(lines.find((line) => line.id === "item.brick")).toEqual({
      id: "item.brick",
      given: 30,
      need: 150,
      fluid: false,
    });
    expect(lines.some((line) => line.fluid && line.need === 3000)).toBe(true);
    // Not yet placed: the plain amounts for one player.
    expect(projectNeeds(bath, undefined).find((line) => line.id === "item.brick")?.need).toBe(100);
  });

  test("an order counts what everyone gave", () => {
    const order = { id: 1, item: "item.brick", count: 20, lastDay: 4, given: { a: 3, b: 5 } };
    expect(orderGiven(order)).toBe(8);
  });
});

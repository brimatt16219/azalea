import {
  BLOCK_AMBIENTS,
  BLOCK_FAMILIES,
  EVENT_SPRITES,
  MACHINE_FAMILIES,
  GROUND_FAMILIES,
  content,
  effectFor,
} from "@azalea/content";
import { SPRITES } from "@azalea/art";
import { expect, test } from "vitest";
import {
  STEP_TILES,
  StepTracker,
  ambientOf,
  ambientPicks,
  breakSprite,
  eventSprite,
  frosty,
  isWorking,
  machineDoneSprite,
  machineWorkSprite,
  hashCell,
  placeSprite,
  snowing,
  stepSprite,
  weatherCells,
  weatherSprite,
  WEATHER_EVERY,
} from "./worldFx";

test("368: every block family, ground and ambient has its effect in the atlas", () => {
  const hooks = [
    ...BLOCK_FAMILIES.map((one) => `break:${one}`),
    ...GROUND_FAMILIES.map((one) => `step:${one}`),
    ...BLOCK_AMBIENTS.map((one) => `ambient:${one}`),
    "place:*",
    ...["splash", "settle", "frost", "puddle", "flake"].map((one) => `weather:${one}`),
  ];
  for (const hook of hooks) {
    const sprite = effectFor(hook)?.sprite;
    expect(sprite, hook).toBeDefined();
    expect(SPRITES[sprite as keyof typeof SPRITES], hook).toBeDefined();
  }
});

test("every breakable block bursts in a family, and every top gives a footstep", () => {
  for (const block of content.blocks) {
    if (block.shape === "liquid") {
      expect(breakSprite(block.id)).toBeNull();
      continue;
    }
    expect(breakSprite(block.id), block.id).toMatch(/^fx\.block\.break_/);
    expect(stepSprite(block.id), block.id).toMatch(/^fx\.step\./);
  }
  expect(breakSprite("block.cobblestone")).toBe("fx.block.break_stone");
  expect(breakSprite("block.heartwood_leaves")).toBe("fx.block.break_leaves");
  expect(breakSprite("block.iron_ore")).toBe("fx.block.break_ore");
  expect(stepSprite("block.grass")).toBe("fx.step.grass");
  expect(stepSprite("block.sand")).toBe("fx.step.sand");
  expect(stepSprite("block.water")).toBe("fx.step.water");
  expect(stepSprite("block.hearth_floor")).toBe("fx.step.stone");
  expect(placeSprite()).toBe("fx.block.place");
});

test("ore glints, water ripples, leaves drift and plain stone does nothing", () => {
  expect(ambientOf("block.copper_ore")?.ambient).toBe("glint");
  expect(ambientOf("block.water")?.ambient).toBe("ripple");
  expect(ambientOf("block.heartwood_leaves")?.ambient).toBe("leaf");
  expect(ambientOf("block.cherry_leaves")?.ambient).toBe("petal");
  expect(ambientOf("block.glow_moss_patch")?.ambient).toBe("moss");
  expect(ambientOf("block.cobblestone")).toBeNull();
});

test("a footstep falls every so many tiles walked, and a jump starts the count again", () => {
  const steps = new StepTracker();
  expect(steps.walked("a", 0, 0)).toBe(false);
  let count = 0;
  for (let i = 1; i <= 100; i++) if (steps.walked("a", i * 0.05, 0)) count++;
  expect(count).toBe(Math.floor(5 / STEP_TILES));
  expect(steps.walked("a", 20, 0)).toBe(false);
  expect(steps.walked("a", 20 + STEP_TILES * 0.9, 0)).toBe(false);
  steps.keep(new Set());
  expect(steps.walked("a", 0, 0)).toBe(false);
});

test("ambient picks stay in the view and change with the slot", () => {
  const view = { x0: -5, y0: 10, x1: 14, y1: 21 };
  const a = ambientPicks(view, 3, 6);
  expect(a).toHaveLength(6);
  for (const pick of a) {
    expect(pick.x).toBeGreaterThanOrEqual(view.x0);
    expect(pick.x).toBeLessThanOrEqual(view.x1);
    expect(pick.y).toBeGreaterThanOrEqual(view.y0);
    expect(pick.y).toBeLessThanOrEqual(view.y1);
  }
  expect(ambientPicks(view, 3, 6)).toEqual(a);
  expect(ambientPicks(view, 4, 6)).not.toEqual(a);
});

test("weather settles on the same cells every time, about one in so many", () => {
  const view = { x0: 0, y0: 0, x1: 99, y1: 99 };
  const cells = weatherCells(view, 1);
  expect(weatherCells(view, 1)).toEqual(cells);
  expect(cells.length).toBeGreaterThan(10_000 / WEATHER_EVERY / 1.5);
  expect(cells.length).toBeLessThan((10_000 / WEATHER_EVERY) * 1.5);
  expect(hashCell(3, 4)).toBe(hashCell(3, 4));
  expect(weatherSprite("puddle")).toBe("fx.weather.puddle");
});

test("frost lies on clear autumn and winter nights, and winter rain is snow", () => {
  expect(frosty("season.winter", false, true)).toBe(true);
  expect(frosty("season.autumn", false, true)).toBe(true);
  expect(frosty("season.winter", true, true)).toBe(false);
  expect(frosty("season.winter", false, false)).toBe(false);
  expect(frosty("season.summer", false, true)).toBe(false);
  expect(snowing("season.winter", true)).toBe(true);
  expect(snowing("season.spring", true)).toBe(false);
});

test("368: every machine family and moment of play has its effect in the atlas", () => {
  for (const family of MACHINE_FAMILIES) {
    const sprite = effectFor(`machine:done_${family}`)?.sprite;
    expect(SPRITES[sprite as keyof typeof SPRITES], family).toBeDefined();
  }
  for (const event of Object.keys(EVENT_SPRITES) as (keyof typeof EVENT_SPRITES)[]) {
    const sprite = eventSprite(event);
    expect(sprite, event).not.toBeNull();
    expect(SPRITES[sprite as keyof typeof SPRITES], event).toBeDefined();
  }
});

test("a machine finishes and works in its family's look", () => {
  expect(machineDoneSprite("te.furnace")).toBe("fx.machine.done_heat");
  expect(machineDoneSprite("te.crusher")).toBe("fx.machine.done_torque");
  expect(machineDoneSprite("te.pulverizer")).toBe("fx.machine.done_spark");
  expect(machineDoneSprite("te.keg")).toBe("fx.machine.done_liquid");
  expect(machineDoneSprite("te.alembic")).toBe("fx.machine.done_magic");
  expect(machineDoneSprite("te.workbench")).toBe("fx.machine.done_plain");
  expect(machineWorkSprite("te.crusher")).toBe("fx.machine.spin");
  expect(machineWorkSprite("te.workbench")).toBeNull();
  const cooking = content.tileEntities.find((one) =>
    one.components?.some((component) => component.kind === "cooking"),
  );
  expect(cooking && machineDoneSprite(cooking.id)).toBe("fx.machine.done_cook");
});

test("a piece is at work while its processor, Foundry or pot says so", () => {
  expect(isWorking(undefined)).toBe(false);
  expect(isWorking({ processor: { working: true } })).toBe(true);
  expect(isWorking({ processor: { working: false } })).toBe(false);
  expect(isWorking({ foundry: { working: true } })).toBe(true);
  expect(isWorking({ cooking: { doneAtTick: 400 } })).toBe(true);
  expect(isWorking({ cooking: { doneAtTick: null } })).toBe(false);
});

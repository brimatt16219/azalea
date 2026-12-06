import { HOME_ZONE, balance } from "@azalea/content";
import { Draft, inGreenhouse, kitchenAt, type ItemStack } from "@azalea/sim";
import { World } from "@azalea/sim/testing";

type Box = Parameters<typeof World.of>[0][number];

/**
 * The timed checks of the v0.3 spec (14) beside the load run: the 6:00 pass
 * on a busy farm, and finding a big kitchen and a greenhouse. Each is the
 * median of a few runs on a fresh world, so one slow moment does not decide it.
 */
export interface PassReport {
  /** The tick that crosses 6:00 with 4 full crates, 30 sprinklers and 200 crops. */
  morningMs: number;
  /** Finding a kitchen of 40 pieces the first time, and whether the next ask was kept. */
  kitchenMs: number;
  kitchenKept: boolean;
  /** Finding a greenhouse 12 tiles on a side (walls included) the first time, and whether it was kept. */
  greenhouseMs: number;
  greenhouseKept: boolean;
}

export const PASS_BUDGET = { morningMs: 5, findMs: 1 } as const;

const RUNS = 5;
const GROUND = 8;
const ON = GROUND + 1;
const DAY = balance.time.hoursPerDay * balance.time.ticksPerHour;

const median = (values: number[]) => {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)] ?? 0;
};

const lawn = (size: number): Box => ({
  block: "block.grass",
  from: [0, 0, GROUND],
  to: [size - 1, size - 1, GROUND],
});

/** 200 crops on wet farmland, 30 sprinklers among them and 4 crates, each filled by its shipper. */
export function farm(): World {
  const boxes: Box[] = [lawn(40)];
  const entities: { def: string; at: [number, number, number] }[] = [];
  const crops = ["turnip", "carrot", "potato", "bean", "flax", "onion", "strawberry"];
  for (let i = 0; i < 200; i++) {
    const x = 2 + (i % 20);
    const y = 2 + Math.floor(i / 20) * 2;
    boxes.push({ block: "block.farmland_wet", from: [x, y, GROUND] });
    entities.push({ def: `te.crop_${crops[i % crops.length] ?? "turnip"}`, at: [x, y, ON] });
  }
  // Rows of sprinklers between the rows of crops.
  for (let i = 0; i < 30; i++) {
    entities.push({
      def: "te.sprinkler_copper",
      at: [2 + (i % 10) * 2, 3 + Math.floor(i / 10) * 2, ON],
    });
  }
  const crates = [0, 1, 2, 3].map((i) => [26 + i * 3, 30] as const);
  for (const [x, y] of crates) entities.push({ def: "te.shipping_crate", at: [x, y, ON] });

  const world = World.of(boxes, entities, { hour: 12, seed: 3 });
  const full: ItemStack[] = Array.from({ length: balance.economy.shippingCrateSlots }, () => ({
    item: "item.turnip",
    count: 64,
  }));
  crates.forEach(([x, y], i) => {
    const who = `shipper${i}`;
    world.join(who, x + 0.5, y + 1.5, full);
    for (let slot = 0; slot < full.length; slot++) {
      world.patch(who, { selected: slot < balance.inventory.hotbarSlots ? slot : 0 });
      if (slot >= balance.inventory.hotbarSlots) {
        // The bag's stacks come to hand one at a time, as a player would bring them.
        const player = world.player(who);
        const stack = player.inventory[slot] ?? null;
        const inventory = [...player.inventory];
        inventory[0] = stack;
        inventory[slot] = null;
        world.patch(who, { inventory });
      }
      const refused = world.act(who, { type: "interact", verb: "ship", x, y, z: ON });
      if (refused) throw new Error(`crate ${i} refused stack ${slot}: ${refused}`);
    }
  });
  return world;
}

function timeMorning(clock: () => number): number {
  const world = farm();
  const day = world.state.clock.day;
  world.step({ type: "setClock", day, tickOfDay: DAY - 1 });
  const from = clock();
  world.tick(1);
  const ms = clock() - from;
  if (world.state.clock.day !== day + 1) throw new Error("the morning did not come");
  if (world.events.every((event) => event.type !== "payout")) throw new Error("no crate paid");
  return ms;
}

function zoneOf(world: World) {
  const zone = new Draft(world.state, world.ctx, world.state.tick).zone(HOME_ZONE);
  if (!zone) throw new Error("no home zone");
  return zone;
}

function timeKitchen(clock: () => number): { ms: number; kept: boolean } {
  const pieces = Array.from({ length: 40 }, (_, i) => ({
    def: "te.counter",
    at: [i % 8, Math.floor(i / 8), ON] as [number, number, number],
  }));
  const zone = zoneOf(World.of([lawn(10)], pieces));
  const from = clock();
  const kitchen = kitchenAt(zone, { x: 0, y: 0, z: ON });
  const ms = clock() - from;
  if (kitchen.length !== 40) throw new Error(`a kitchen of ${kitchen.length}, not 40`);
  return { ms, kept: kitchenAt(zone, { x: 7, y: 4, z: ON }) === kitchen };
}

/** Glass walls two high around a 10x10 floor, under a glass roof: 12 tiles on a side. */
function timeGreenhouse(clock: () => number): { ms: number; kept: boolean } {
  const side = 12;
  const top = GROUND + balance.rooms.wallHeight;
  const boxes: Box[] = [
    lawn(side + 2),
    { block: "block.glass", from: [0, 0, ON], to: [side - 1, 0, top] },
    { block: "block.glass", from: [0, side - 1, ON], to: [side - 1, side - 1, top] },
    { block: "block.glass", from: [0, 1, ON], to: [0, side - 2, top] },
    { block: "block.glass", from: [side - 1, 1, ON], to: [side - 1, side - 2, top] },
    { block: "block.glass", from: [0, 0, top + 1], to: [side - 1, side - 1, top + 1] },
  ];
  const world = World.of(boxes, []);
  const draft = new Draft(world.state, world.ctx, world.state.tick);
  const zone = draft.zone(HOME_ZONE);
  if (!zone) throw new Error("no home zone");
  const from = clock();
  const found = inGreenhouse(draft, zone, { x: 1, y: 1, z: ON });
  const ms = clock() - from;
  if (!found) throw new Error("the greenhouse was not found");
  // The far corner is answered from what the first ask kept.
  const again = clock();
  const kept = inGreenhouse(draft, zone, { x: side - 2, y: side - 2, z: ON });
  return { ms, kept: kept && clock() - again <= ms };
}

export function runPassChecks(clock: () => number): PassReport {
  const mornings: number[] = [];
  const kitchens: number[] = [];
  const greenhouses: number[] = [];
  let kitchenKept = true;
  let greenhouseKept = true;
  for (let run = 0; run < RUNS; run++) {
    mornings.push(timeMorning(clock));
    const kitchen = timeKitchen(clock);
    kitchens.push(kitchen.ms);
    kitchenKept &&= kitchen.kept;
    const greenhouse = timeGreenhouse(clock);
    greenhouses.push(greenhouse.ms);
    greenhouseKept &&= greenhouse.kept;
  }
  return {
    morningMs: median(mornings),
    kitchenMs: median(kitchens),
    kitchenKept,
    greenhouseMs: median(greenhouses),
    greenhouseKept,
  };
}

/** What is over the budget of section 14, or an empty list. */
export function passOverBudget(report: PassReport): string[] {
  const problems: string[] = [];
  if (report.morningMs > PASS_BUDGET.morningMs) {
    problems.push(
      `the 6:00 pass took ${report.morningMs.toFixed(2)} ms, over ${PASS_BUDGET.morningMs} ms`,
    );
  }
  if (report.kitchenMs > PASS_BUDGET.findMs) {
    problems.push(
      `a kitchen of 40 took ${report.kitchenMs.toFixed(2)} ms to find, over ${PASS_BUDGET.findMs} ms`,
    );
  }
  if (report.greenhouseMs > PASS_BUDGET.findMs) {
    problems.push(
      `a greenhouse took ${report.greenhouseMs.toFixed(2)} ms to find, over ${PASS_BUDGET.findMs} ms`,
    );
  }
  if (!report.kitchenKept) problems.push("a kitchen was searched again for a second piece");
  if (!report.greenhouseKept) problems.push("a greenhouse was searched again for a second tile");
  return problems;
}

import { balance } from "@azalea/content";
import { describe, expect, test } from "vitest";
import { BIG_LAWN, house, stacks, World } from "../testing/game";
import type { ItemStack, TileEntity } from "../world/tileEntities";
import type { Villager } from "./state";
import { VILLAGER_MOOD } from "./villagers";
import { Draft } from "./draft";
import { workshopRoom } from "./workshops";

/** Workshops (docs/29-milestone-v0.8-spec.md, 5.7, call 36; acceptance 353). */

const FERN = "villager.fern";
const Z = 9;
const SIGN = { x: 3, y: 7, z: Z };
const CHEST = { x: 1, y: 9, z: Z };
const STORE = { x: 9, y: 12, z: Z };
const PER_HOUR = balance.time.ticksPerHour;

function setState(
  world: World,
  cell: { x: number; y: number; z: number },
  state: TileEntity["state"],
) {
  const zone = world.state.zones["home"];
  const entity = world.entity(cell.x, cell.y, cell.z);
  if (!zone || !entity) throw new Error("nothing there");
  const tileEntities = new Map(zone.tileEntities);
  tileEntities.set(`${cell.x},${cell.y},${cell.z}`, {
    ...entity,
    state: { ...entity.state, ...state },
  });
  world.state = {
    ...world.state,
    zones: { ...world.state.zones, home: { ...zone, tileEntities } },
  };
}

const padded = (slots: (ItemStack | null)[], size: number) => [
  ...slots,
  ...Array<null>(Math.max(0, size - slots.length)).fill(null),
];

/** A cannery: a closed room with two preserves jars, a cutting board, a sign and a chest. */
function cannery(opts: { steps?: number; jars?: number; crops?: number; stored?: number } = {}) {
  const shop = house({ at: [0, 6], width: 6, without: ["torch"] });
  const home = house({ at: [10, 0] });
  const jars = opts.jars ?? 2;
  const world = World.of(
    [BIG_LAWN, ...shop.boxes, ...home.boxes],
    [
      ...shop.entities,
      ...home.entities,
      { def: "te.workshop_sign", at: [SIGN.x, SIGN.y, SIGN.z] },
      ...(jars > 0 ? [{ def: "te.preserves_jar", at: [4, 7, Z] as const }] : []),
      ...(jars > 1 ? [{ def: "te.preserves_jar", at: [5, 7, Z] as const }] : []),
      { def: "te.cutting_board", at: [6, 7, Z] },
      { def: "te.wood_chest", at: [CHEST.x, CHEST.y, CHEST.z] },
      { def: "te.storehouse", at: [STORE.x, STORE.y, STORE.z] },
    ],
    { hour: 9 },
  );
  const fern: Villager = {
    arrivedOnDay: 1,
    home: { x: home.bed[0], y: home.bed[1], z: home.bed[2] },
    pos: { x: 3.5, y: 8.5, h: 18 },
    goal: "work",
    facing: "down",
    path: null,
    asleep: false,
    ...VILLAGER_MOOD,
    work: { steps: opts.steps ?? balance.jobs.levels[1] ?? 200 },
  };
  world.state = {
    ...world.state,
    blooms: 1,
    flags: { "bloom.1": true },
    villagers: { [FERN]: fern },
  };
  world.join("ada", 3.5, 8.5);
  setState(world, CHEST, {
    container: { slots: padded(stacks("item.turnip", opts.crops ?? 1), 27) },
  });
  setState(world, STORE, {
    container: {
      slots: padded(stacks("item.turnip", opts.stored ?? 0), balance.workshops.storehouseSlots),
    },
  });
  return world;
}

const count = (world: World, cell: { x: number; y: number; z: number }, item: string) =>
  (world.entity(cell.x, cell.y, cell.z)?.state.container?.slots ?? []).reduce(
    (sum, stack) => sum + (stack?.item === item ? stack.count : 0),
    0,
  );

const assign = (world: World) =>
  world.act("ada", {
    type: "jobAssign",
    villager: FERN,
    kind: "workshop",
    site: SIGN,
    chest: CHEST,
  });

describe("workshops (acceptance 353)", () => {
  test("353: a sign names its kind, and the room is read for its stations", () => {
    const world = cannery({ jars: 1 });
    expect(world.act("ada", { type: "workshopSign", ...SIGN, kind: "forge" })).toBe("wrong_target");
    expect(world.act("ada", { type: "workshopSign", ...SIGN, kind: "cannery" })).toBeUndefined();
    const draft = new Draft(world.state, world.ctx, world.state.tick);
    const home = draft.zone("home");
    const sign = home?.entity(SIGN.x, SIGN.y, SIGN.z);
    if (!home || !sign) throw new Error("no sign");
    const room = workshopRoom(draft, home, sign);
    expect(room?.open).toBe(false);
    expect(room?.missing).toEqual(["te.preserves_jar"]);
  });

  test("353: a villager below level 3 cannot work one", () => {
    const world = cannery({ steps: 0 });
    world.act("ada", { type: "workshopSign", ...SIGN, kind: "cannery" });
    expect(assign(world)).toBe("locked");
  });

  test("353: lines are worked from the room's chests and the storehouse, and a ledger is written at 6:00", () => {
    const world = cannery({ crops: 1, stored: 2 });
    world.act("ada", { type: "workshopSign", ...SIGN, kind: "cannery" });
    expect(assign(world)).toBeUndefined();
    // Three turnips, one in the room and two in the storehouse, become three jars of pickles.
    world.ticksUntil(() => count(world, CHEST, "item.pickles") >= 3, 20 * PER_HOUR);
    expect(count(world, CHEST, "item.turnip")).toBe(0);
    expect(count(world, STORE, "item.turnip")).toBe(0);
    expect(world.state.villagers[FERN]?.job?.waiting).toBe(null);
    world.ticksUntil(() => world.state.villagers[FERN]?.job?.waiting === "empty", 4 * PER_HOUR);
    expect(world.entity(SIGN.x, SIGN.y, SIGN.z)?.state.workshop?.tally).toEqual({
      made: { "item.pickles": 3 },
      used: { "item.turnip": 3 },
    });
    world.step({ type: "setClock", day: 1, tickOfDay: balance.time.hoursPerDay * PER_HOUR - 1 });
    world.tick();
    const shop = world.entity(SIGN.x, SIGN.y, SIGN.z)?.state.workshop;
    expect(shop?.tally).toBeUndefined();
    expect(shop?.ledger).toMatchObject({ made: { "item.pickles": 3 }, used: { "item.turnip": 3 } });
  });

  test("353: a room short of a station does nothing", () => {
    const world = cannery({ jars: 1 });
    world.act("ada", { type: "workshopSign", ...SIGN, kind: "cannery" });
    expect(assign(world)).toBeUndefined();
    world.tick(2 * PER_HOUR);
    expect(count(world, CHEST, "item.pickles")).toBe(0);
    expect(world.state.villagers[FERN]?.job?.waiting).toBe("empty");
  });

  test("353: the line set first is tried first (Brie's set a ledger)", () => {
    const world = cannery({ crops: 1 });
    world.act("ada", { type: "workshopSign", ...SIGN, kind: "cannery" });
    setState(world, CHEST, {
      container: { slots: padded([...stacks("item.turnip", 1), ...stacks("item.apple", 1)], 27) },
    });
    setState(world, SIGN, { workshop: { kind: "cannery", first: "cannery.jam" } });
    assign(world);
    world.ticksUntil(
      () => count(world, CHEST, "item.jam") + count(world, CHEST, "item.pickles") > 0,
      4 * PER_HOUR,
    );
    expect(count(world, CHEST, "item.jam")).toBe(1);
    expect(count(world, CHEST, "item.pickles")).toBe(0);
  });
});

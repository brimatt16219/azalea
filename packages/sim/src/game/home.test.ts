import { balance, content, type TileEntityDef } from "@azalea/content";
import { describe, expect, test } from "vitest";
import { BIG_LAWN, festivalDay, house, World } from "../testing/game";
import type { ItemStack } from "../world/tileEntities";
import { Draft } from "./draft";
import { filterText, roomComfort } from "./home";
import { festivalOn } from "./skills";
import type { GameEvent, Villager } from "./state";
import { VILLAGER_MOOD } from "./villagers";

/**
 * Home rules (docs/25-milestone-v0.4-spec.md, 5.10, calls 26 and 27),
 * acceptance 182 to 184. The default test house: inside x 7 to 10, y 1 to
 * 3 on layer 9, with a bed at (7, 1), a stool at (8, 1) and a torch.
 */

const Z = 9;
const BED = { x: 7, y: 1, z: Z } as const;
const at = (x: number, y: number) => [x, y, Z] as const;
const { home } = balance;
type Entity = { def: string; at: readonly [number, number, number] };

const of = <T extends GameEvent["type"]>(world: World, type: T) =>
  world.events.filter((event): event is Extract<GameEvent, { type: T }> => event.type === type);

const defs = content.tileEntities as readonly TileEntityDef[];
const comfortOf = (id: string) => {
  const furniture = defs
    .find((def) => def.id === id)
    ?.components.find((c) => c.kind === "furniture");
  return furniture?.kind === "furniture" ? furniture.comfort : 0;
};

function homeWith(pieces: readonly Entity[], held: ItemStack[] = []): World {
  const built = house();
  const world = World.of([BIG_LAWN, ...built.boxes], [...built.entities, ...pieces], { hour: 12 });
  world.state = { ...world.state, blooms: 1, flags: { "bloom.1": true } };
  world.join("ada", 9.5, 2.5, held);
  return world;
}

const comfortIn = (world: World) => {
  const draft = new Draft(world.state, world.ctx, world.state.tick);
  const zone = draft.zone("home");
  if (!zone) throw new Error("no home zone");
  return roomComfort(draft, zone, BED);
};

describe("room comfort (5.10, acceptance 182)", () => {
  test("182: each piece's comfort, one per distinct piece, two per set of four", () => {
    // The bed and the stool are rustic: their comfort and two distinct pieces.
    const bare = comfortIn(homeWith([]));
    expect(bare).toBe(comfortOf("te.bed") + comfortOf("te.stool") + 2);
    // Two more rustic pieces make a set of four in the room.
    const set = homeWith([
      { def: "te.rustic_chair", at: at(9, 1) },
      { def: "te.rustic_lamp", at: at(10, 1) },
    ]);
    const pieces = ["te.bed", "te.stool", "te.rustic_chair", "te.rustic_lamp"];
    const sum = pieces.reduce((total, id) => total + comfortOf(id), 0);
    expect(comfortIn(set)).toBe(sum + pieces.length * home.comfortPerDistinct + home.comfortPerSet);
    // A second piece of a kind adds its comfort but not another distinct one.
    const twice = homeWith([
      { def: "te.rustic_chair", at: at(9, 1) },
      { def: "te.rustic_chair", at: at(9, 3) },
    ]);
    expect(comfortIn(twice)).toBe(bare + 2 * comfortOf("te.rustic_chair") + 1);
  });

  test("182: comfort is capped at 20, and an open room has none", () => {
    const many = [
      "te.rustic_chair",
      "te.rustic_lamp",
      "te.rustic_table",
      "te.garden_chair",
      "te.garden_table",
      "te.gnome",
      "te.fountain",
      "te.cloud_lamp",
    ];
    const cells = [at(9, 1), at(10, 1), at(7, 2), at(8, 2), at(9, 2), at(7, 3), at(8, 3), at(9, 3)];
    const full = homeWith(many.map((def, i) => ({ def, at: cells[i] ?? at(10, 3) })));
    expect(comfortIn(full)).toBe(home.comfortCap);
    const built = house({ without: ["wall"] });
    const open = World.of([BIG_LAWN, ...built.boxes], built.entities, { hour: 12 });
    expect(comfortIn(open)).toBe(0);
  });
});

describe("signs and the filter (call 26, acceptance 183)", () => {
  const SIGN = { x: 9, y: 1, z: Z } as const;
  const write = (lines: string[]) => ({ type: "signWrite", ...SIGN, lines }) as const;

  test("183: a member writes a sign in reach, cut to its lines and length", () => {
    const world = homeWith([{ def: "te.sign", at: at(SIGN.x, SIGN.y) }]);
    const long = "a".repeat(home.signChars + 10);
    expect(world.act("ada", write(["Welcome home!", long]))).toBeUndefined();
    expect(world.entity(SIGN.x, SIGN.y, Z)?.state.sign?.lines).toEqual([
      "Welcome home!",
      "a".repeat(home.signChars),
    ]);
    expect(of(world, "sign").at(-1)).toMatchObject({ x: SIGN.x, y: SIGN.y, z: Z });
    expect(world.act("ada", write(["one", "two", "three"]))).toBe("not_allowed");
    world.patch("ada", { body: { ...world.player("ada").body, x: 2.5, y: 9.5 } });
    expect(world.act("ada", write(["far away"]))).toBe("too_far");
    expect(world.act("ada", { type: "signWrite", ...BED, lines: ["a bed"] })).toBe("wrong_target");
  });

  test("183: filtered while the filter is on, as written when it is off, blanked by the owner", () => {
    const world = homeWith([{ def: "te.sign", at: at(SIGN.x, SIGN.y) }]);
    expect(world.state.filter).toBe(true);
    world.act("ada", write(["oh shit", "nice"]));
    expect(world.entity(SIGN.x, SIGN.y, Z)?.state.sign?.lines).toEqual(["oh ****", "nice"]);
    world.act("ada", { type: "setFilter", on: false });
    expect(of(world, "filter")).toEqual([{ type: "filter", on: false }]);
    world.act("ada", write(["oh shit", "nice"]));
    expect(world.entity(SIGN.x, SIGN.y, Z)?.state.sign?.lines).toEqual(["oh shit", "nice"]);
    world.patch("ada", { body: { ...world.player("ada").body, x: 2.5, y: 9.5 } });
    expect(world.act("ada", { type: "signClear", ...SIGN })).toBeUndefined();
    expect(world.entity(SIGN.x, SIGN.y, Z)?.state.sign?.lines).toEqual(["", ""]);
  });

  test("the filter masks whole words, stand-ins, repeats and spaced letters", () => {
    expect(filterText("Shiiit happens")).toBe("****** happens");
    expect(filterText("what the $h1t")).toBe("what the ****");
    expect(filterText("s h i t")).toBe("* * * *");
    // Words that merely contain one are left alone.
    expect(filterText("a classic class assessment")).toBe("a classic class assessment");
    expect(filterText("Scunthorpe")).toBe("Scunthorpe");
  });
});

describe("dyes and the wardrobe (5.10, call 27, acceptance 184)", () => {
  const RUG = { x: 9, y: 2, z: Z } as const;
  const red = { item: "item.dye_red", count: 2 };

  test("a dye in hand goes onto a dye-able piece, one dye a time", () => {
    const world = homeWith([{ def: "te.rag_rug", at: at(RUG.x, RUG.y) }], [red]);
    expect(world.act("ada", { type: "interact", verb: "dye", ...RUG })).toBeUndefined();
    expect(world.entity(RUG.x, RUG.y, Z)?.state.dye).toBe("red");
    expect(world.has("ada", "item.dye_red")).toBe(1);
    // The same dye again costs nothing, and is not counted twice.
    world.act("ada", { type: "interact", verb: "dye", ...RUG });
    expect(world.has("ada", "item.dye_red")).toBe(1);
    expect(world.state.counters["dyed"]).toBe(1);
    // A stool takes no dye.
    expect(world.act("ada", { type: "interact", verb: "dye", x: 8, y: 1, z: Z })).toBe(
      "wrong_target",
    );
  });

  test("184: the wardrobe changes only at a mirror in reach", () => {
    const MIRROR = { x: 10, y: 1, z: Z } as const;
    const look = { skin: 2, eyes: 1, hair: 1, outfit: 2, dye: "blue" };
    const world = homeWith([{ def: "te.mirror", at: at(MIRROR.x, MIRROR.y) }]);
    expect(world.act("ada", { type: "wardrobe", ...BED, look })).toBe("wrong_target");
    expect(world.act("ada", { type: "wardrobe", ...MIRROR, look: { ...look, skin: 9 } })).toBe(
      "not_allowed",
    );
    expect(world.act("ada", { type: "wardrobe", ...MIRROR, look: { ...look, dye: "plaid" } })).toBe(
      "not_allowed",
    );
    expect(world.act("ada", { type: "wardrobe", ...MIRROR, look })).toBeUndefined();
    expect(of(world, "wardrobe")).toEqual([{ type: "wardrobe", profileId: "ada", look }]);
    world.patch("ada", { body: { ...world.player("ada").body, x: 2.5, y: 9.5 } });
    expect(world.act("ada", { type: "wardrobe", ...MIRROR, look })).toBe("too_far");
  });

  test("Thimble at home brings four more hairs and outfits, and each change is counted", () => {
    const MIRROR = { x: 10, y: 1, z: Z } as const;
    const look = { skin: 0, eyes: 0, hair: 5, outfit: 6 };
    const world = homeWith([{ def: "te.mirror", at: at(MIRROR.x, MIRROR.y) }]);
    expect(world.act("ada", { type: "wardrobe", ...MIRROR, look })).toBe("not_allowed");
    const thimble: Villager = {
      arrivedOnDay: 1,
      home: { x: 1, y: 1, z: Z },
      pos: { x: 1.5, y: 1.5, h: 18 },
      goal: "home",
      facing: "down",
      path: null,
      asleep: false,
      ...VILLAGER_MOOD,
    };
    world.state = {
      ...world.state,
      villagers: { ...world.state.villagers, "villager.thimble": thimble },
    };
    expect(world.act("ada", { type: "wardrobe", ...MIRROR, look })).toBeUndefined();
    expect(world.act("ada", { type: "wardrobe", ...MIRROR, look: { ...look, hair: 7 } })).toBe(
      "not_allowed",
    );
    expect(world.state.counters["wardrobe"]).toBe(1);
  });
});

describe("crafts as decor (D-132)", () => {
  test("a rug set down keeps its stars and gives them back when broken", () => {
    const rug: ItemStack = { item: "item.rug_poppy", count: 1, inst: { stars: 3 } };
    const world = homeWith([], [rug]);
    expect(world.act("ada", { type: "place", slot: 0, x: 9, y: 2, z: Z })).toBeUndefined();
    const placed = world.entity(9, 2, Z);
    expect(placed?.def).toBe("te.rug_poppy");
    expect(placed?.state.kept).toEqual({ stars: 3 });
    const draft = new Draft(world.state, world.ctx, world.state.tick);
    const zone = draft.zone("home");
    if (!zone || !placed) throw new Error("no rug");
    expect(zone.entityDrops(placed, zone.entityLoot(placed))).toEqual([rug]);
  });
});

describe("festivals (5.14)", () => {
  const ticksPerHour = balance.time.ticksPerHour;
  const at = (world: World, day: number, hour: number, flags: Record<string, true>) => {
    const tickOfDay = (hour - balance.time.dayStartHour) * ticksPerHour;
    world.state = { ...world.state, clock: { day, tickOfDay }, flags };
    return festivalOn(new Draft(world.state, world.ctx, world.state.tick), "festival.sprout_day");
  };

  test("a festival is on its day of its season, inside its hours, once it has opened", () => {
    const world = homeWith([]);
    const open = { "bloom.1": true } as const;
    const day = festivalDay("festival.sprout_day");
    expect(at(world, day, 12, open)).toBe(true);
    expect(at(world, day, 8, open)).toBe(false);
    expect(at(world, day, 18, open)).toBe(false);
    expect(at(world, day + 1, 12, open)).toBe(false);
    expect(at(world, day, 12, {})).toBe(false);
    // The same day of summer is not Sprout Day.
    expect(at(world, day + balance.time.daysPerSeason, 12, open)).toBe(false);
  });
});

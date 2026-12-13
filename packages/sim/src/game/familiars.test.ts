import { balance, bindRecipe, content, type TileEntityDef } from "@azalea/content";
import { describe, expect, test } from "vitest";
import { HOME, World, defs } from "../testing/game";
import type { Box } from "../testing/zones";
import { createTileEntity, type ItemStack, type TileEntity } from "../world/tileEntities";
import { Draft } from "./draft";
import { nectarHeld } from "./nectar";
import { statOf } from "./skills";
import type { GameContent } from "./lookups";

/**
 * Familiars and the Nectar Dynamo (docs/30-milestone-v0.9-spec.md 5.5 and
 * 5.6, D-364): acceptance 394 and 395. Pieces stand on grass at layer 9.
 */

const Z = 9;
const SEC = 20;
const GROUND: Box = { block: "block.grass", from: [0, 0, 8], to: [16, 10, 8] };
const ALTAR = { x: 6, y: 4, z: Z } as const;
const POOL = { x: 6, y: 7, z: Z } as const;
const STONE = { x: 2, y: 4, z: Z } as const;
const OWL = "familiar.owl";
const one = (item: string, count = 1): ItemStack => ({ item, count });

type At = { readonly x: number; readonly y: number; readonly z: number };

function put(world: World, at: At, entity: TileEntity): void {
  const tileEntities = new Map(world.zone.tileEntities);
  tileEntities.set(`${at.x},${at.y},${at.z}`, entity);
  world.state = {
    ...world.state,
    zones: { ...world.state.zones, [HOME]: { ...world.zone, tileEntities } },
  };
}

function change(world: World, at: At, state: Partial<TileEntity["state"]>): void {
  const entity = world.entity(at.x, at.y, at.z);
  if (!entity) throw new Error(`nothing at ${at.x},${at.y}`);
  put(world, at, { ...entity, state: { ...entity.state, ...state } });
}

function held(world: World, at: At): number {
  const draft = new Draft(world.state, world.ctx, world.state.tick);
  const zone = draft.zone(HOME);
  if (!zone) throw new Error("no home");
  return nectarHeld(draft, zone, at);
}

function stat(world: World, name: string): { add: number; mul: number } {
  const draft = new Draft(world.state, world.ctx, world.state.tick);
  const player = draft.players.get("a");
  if (!player) throw new Error("no player");
  return statOf(draft, player, [name]);
}

function circle(soothed: number): World {
  const world = World.of(
    [GROUND],
    [
      { def: "te.ritual_altar", at: [ALTAR.x, ALTAR.y, Z] as const },
      { def: "te.living_pool", at: [POOL.x, POOL.y, Z] as const },
      { def: "te.calling_stone", at: [STONE.x, STONE.y, Z] as const },
    ],
    { hour: 10 },
  );
  world.state = {
    ...world.state,
    blooms: 3,
    flags: { "bloom.1": true, "bloom.2": true, "bloom.3": true },
    counters: { ...world.state.counters, "soothed:creature.mirror_owl": soothed },
  };
  world.join("a", 4.5, 4.5);
  change(world, POOL, { store: { stored: balance.nectar.pool.living, rate: 0 } });
  change(world, ALTAR, { container: { slots: [one("item.familiar_charm")] } });
  return world;
}

const bind = (world: World) =>
  world.act("a", { type: "ritual", ...ALTAR, ritual: bindRecipe(OWL, "nectar") });

describe("familiars (acceptance 394)", () => {
  test("a familiar binds only after 25 of its kind are soothed", () => {
    expect(bind(circle(24))).toBe("locked");
    const world = circle(25);
    expect(bind(world)).toBeUndefined();
    world.tick(SEC * 11);
    expect(world.player("a").familiars).toEqual({ bound: [OWL], active: OWL });
    // The creature is never used up: the world's count is as it was.
    expect(world.state.counters["soothed:creature.mirror_owl"]).toBe(25);
    // It takes 2,000 Nectar from the pool, and its charm.
    expect(held(world, POOL)).toBeCloseTo(balance.nectar.pool.living - 2000, 0);
    // Once bound, it cannot be bound again.
    change(world, ALTAR, { container: { slots: [one("item.familiar_charm")] } });
    expect(bind(world)).toBe("already_known");
  });

  test("its passive counts while it is beside its character, and is put away at a stone", () => {
    const world = circle(25);
    bind(world);
    world.tick(SEC * 11);
    expect(stat(world, "mapSight").add).toBe(1);
    expect(
      world.act("a", { type: "familiar", op: "set", familiar: null, ...STONE }),
    ).toBeUndefined();
    expect(stat(world, "mapSight").add).toBe(0);
    expect(
      world.act("a", { type: "familiar", op: "set", familiar: OWL, ...STONE }),
    ).toBeUndefined();
    expect(stat(world, "mapSight").add).toBe(1);
    // A familiar not bound cannot be set; a stone is needed.
    expect(
      world.act("a", { type: "familiar", op: "set", familiar: "familiar.puffbun", ...STONE }),
    ).toBe("locked");
    expect(world.act("a", { type: "familiar", op: "set", familiar: OWL, ...ALTAR })).toBe(
      "wrong_target",
    );
  });

  test("a trick works once a day", () => {
    const world = circle(25);
    world.state = {
      ...world.state,
      counters: { ...world.state.counters, "soothed:creature.sporeling": 25 },
    };
    change(world, ALTAR, { container: { slots: [one("item.familiar_charm")] } });
    world.act("a", {
      type: "ritual",
      ...ALTAR,
      ritual: bindRecipe("familiar.sporeling", "nectar"),
    });
    world.tick(SEC * 11);
    const trick = () => world.act("a", { type: "familiar", op: "trick", ...STONE });
    expect(trick()).toBeUndefined();
    expect(world.has("a", balance.familiars.mushroom)).toBe(1);
    expect(trick()).toBe("not_ready");
    world.tick(balance.time.ticksPerHour * balance.time.hoursPerDay);
    expect(trick()).toBeUndefined();
  });
});

const SPARK = "network.spark";
const crusher = defs.tileEntityDef("te.crusher") as TileEntityDef;

/** A machine asking `rate` SP while it works, and a source always giving `rate`. */
const mill = (id: string, rate: number): TileEntityDef => ({
  ...crusher,
  id,
  components: [
    ...crusher.components.filter((one) => one.kind !== "networkNode"),
    { kind: "networkNode", network: SPARK, role: "consumer", rate },
  ],
  tags: ["spark"],
});
const engine = (id: string, rate: number): TileEntityDef => ({
  ...crusher,
  id,
  components: [{ kind: "networkNode", network: SPARK, role: "producer", rate }],
  tags: [],
});
const TEST_CONTENT: GameContent = {
  ...content,
  tileEntities: [...content.tileEntities, mill("te.t_mill", 50), engine("te.t_spark100", 100)],
};

const DYNAMO = { x: 2, y: 2, z: Z } as const;
const STRIP_POOL = { x: 2, y: 4, z: Z } as const;

/** A dynamo between Spark pieces west and east of it and a stone pool south. */
function strip(pieces: [string, number][], toNectar: boolean, pool: number): World {
  const known = pieces.filter(([def]) => defs.tileEntityDef(def));
  const world = World.of(
    [GROUND],
    [
      { def: "te.nectar_dynamo", at: [DYNAMO.x, DYNAMO.y, Z] as const },
      { def: "te.stone_pool", at: [STRIP_POOL.x, STRIP_POOL.y, Z] as const },
      ...known.map(([def, x]) => ({ def, at: [x, DYNAMO.y, Z] as const })),
    ],
    { hour: 12, content: TEST_CONTENT },
  );
  const tileEntities = new Map(world.zone.tileEntities);
  for (const [id, x] of pieces) {
    if (defs.tileEntityDef(id)) continue;
    const def = TEST_CONTENT.tileEntities.find((one) => one.id === id) as TileEntityDef;
    tileEntities.set(`${x},${DYNAMO.y},${Z}`, createTileEntity(def, x, DYNAMO.y, Z));
  }
  world.state = {
    ...world.state,
    zones: { ...world.state.zones, [HOME]: { ...world.zone, tileEntities } },
    blooms: 3,
    flags: { "bloom.1": true, "bloom.2": true, "bloom.3": true },
  };
  change(world, STRIP_POOL, { store: { stored: pool, rate: 0 } });
  change(world, DYNAMO, { dynamo: { toNectar, flow: 0 } });
  world.step({ type: "refresh" });
  return world;
}

function load(world: World, x: number): void {
  const at = { x, y: DYNAMO.y, z: Z };
  const proc = world.entity(x, DYNAMO.y, Z)?.state.processor;
  if (!proc) throw new Error("no machine");
  change(world, at, { processor: { ...proc, in: [{ item: "item.copper_chunk", count: 64 }] } });
  world.step({ type: "refresh" });
}

describe("the Nectar Dynamo (acceptance 395)", () => {
  const { ratio, rate } = balance.dynamo;

  test("Spark to Nectar takes only what its network has to spare, up to its rate", () => {
    const idle = strip([["te.t_spark100", 1]], true, 0);
    expect(idle.entity(DYNAMO.x, DYNAMO.y, Z)?.state.dynamo?.flow).toBe(rate);
    idle.tick(SEC * 10);
    expect(held(idle, STRIP_POOL)).toBeCloseTo(rate * ratio * 10, 0);

    // A machine asking 50 of the 100 leaves 50 to spare.
    const busy = strip(
      [
        ["te.t_spark100", 1],
        ["te.t_mill", 3],
      ],
      true,
      0,
    );
    load(busy, 3);
    expect(busy.entity(DYNAMO.x, DYNAMO.y, Z)?.state.dynamo?.flow).toBe(50);
    expect(busy.entity(3, DYNAMO.y, Z)?.state.spark?.share).toBe(1);
  });

  test("Nectar to Spark gives a network short of it, taking Nectar at the loss", () => {
    const world = strip([["te.copper_capacitor", 3]], false, 5000);
    const give = rate * ratio;
    expect(world.entity(DYNAMO.x, DYNAMO.y, Z)?.state.dynamo?.flow).toBeCloseTo(give);
    expect(world.entity(3, DYNAMO.y, Z)?.state.store?.rate).toBeCloseTo(give);
    world.tick(SEC * 10);
    expect(held(world, STRIP_POOL)).toBeCloseTo(5000 - (give / ratio) * 10, 0);

    // A network wanting nothing takes nothing.
    const none = strip([], false, 5000);
    none.tick(SEC * 5);
    expect(held(none, STRIP_POOL)).toBe(5000);
  });

  test("the wrench turns it the other way", () => {
    const world = strip([["te.t_spark100", 1]], false, 0);
    world.join("a", 2.5, 3.5);
    const inventory = [...world.player("a").inventory];
    inventory[0] = one("item.wrench");
    world.patch("a", { inventory, selected: 0 });
    expect(world.act("a", { type: "interact", verb: "turn", ...DYNAMO })).toBeUndefined();
    expect(world.entity(DYNAMO.x, DYNAMO.y, Z)?.state.dynamo?.toNectar).toBe(true);
  });
});

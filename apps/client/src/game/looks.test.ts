import { CHAR_GUIDE, SPRITES } from "@azalea/art";
import { balance, tileEntities, type TileEntityDef } from "@azalea/content";
import { FACINGS, PLAYER_ACTIONS } from "@azalea/protocol";
import { describe, expect, test } from "vitest";
import {
  bodyVariant,
  characterPose,
  DYE_OUTFITS,
  effectFrame,
  firstFrame,
  loopFrame,
  frameAt,
  heldItemCenter,
  lastFrame,
  spriteOrigin,
  tileEntityLook,
} from "./looks";

const spriteOf = (frame: string) => frame.replace(/#\d+$/, "");
const def = (id: string): TileEntityDef => {
  const found = tileEntities.find((entry) => entry.id === id);
  if (!found) throw new Error(`no ${id}`);
  return found;
};

describe("baked effects (D-049)", () => {
  const burst = SPRITES["fx.bloom_burst"];

  test("an effect plays its frames once, then it is over", () => {
    expect(effectFrame("fx.bloom_burst", 0)).toBe("fx.bloom_burst#0");
    expect(effectFrame("fx.bloom_burst", burst.frameMs * 3 + 1)).toBe("fx.bloom_burst#3");
    expect(effectFrame("fx.bloom_burst", burst.frameMs * burst.frames)).toBeNull();
    expect(effectFrame("fx.nothing", 0)).toBeNull();
    expect(effectFrame("fx.bloom_burst", -1)).toBeNull();
  });

  test("it stands on its anchor: the ground under the flower", () => {
    const origin = spriteOrigin("fx.bloom_burst");
    expect(origin.x).toBeCloseTo(burst.anchor[0] / burst.size[0]);
    expect(origin.y).toBeGreaterThan(0.9);
    expect(spriteOrigin("fx.nothing")).toEqual({ x: 0.5, y: 1 });
  });
});

describe("looks", () => {
  test("every skin, eyes and dye at the mirror has its frames in the atlas (D-135)", () => {
    for (let skin = 0; skin < balance.wardrobe.skins; skin++) {
      for (let eyes = 0; eyes < balance.wardrobe.eyes; eyes++) {
        for (const dye of [undefined, ...Object.keys(DYE_OUTFITS)]) {
          const pose = characterPose({ hair: 0, outfit: 0, skin, eyes, dye }, 0, 0, 0);
          for (const frame of [pose.body, pose.outfit]) {
            expect(Object.hasOwn(SPRITES, spriteOf(frame)), frame).toBe(true);
          }
        }
      }
    }
    expect(bodyVariant({ hair: 0, outfit: 0 })).toBe("");
    expect(bodyVariant({ hair: 0, outfit: 0, skin: 2, eyes: 1 })).toBe("@s2e1");
    // A dye shows in place of the outfit's own colors.
    expect(characterPose({ hair: 0, outfit: 2, dye: "blue" }, 0, 0, 0).outfit).toContain("@tide");
  });

  test("a dyed piece wears its dye's look", () => {
    expect(tileEntityLook(def("te.puff_chair"), { dye: "red" }).sprite).toBe(
      "te.puff_chair.idle@red",
    );
  });

  test("every pose a player can be in has its frames in the atlas", () => {
    for (let facing = 0; facing < FACINGS.length; facing++) {
      for (let action = 0; action < PLAYER_ACTIONS.length; action++) {
        for (let look = 0; look < 3; look++) {
          for (const timeMs of [0, 200, 400, 600]) {
            const pose = characterPose({ hair: look, outfit: look }, facing, action, timeMs);
            for (const frame of [pose.body, pose.outfit, pose.hair]) {
              expect(Object.hasOwn(SPRITES, spriteOf(frame)), frame).toBe(true);
            }
          }
        }
      }
    }
  });

  test("right is left, mirrored", () => {
    const left = characterPose({ hair: 0, outfit: 0 }, FACINGS.indexOf("left"), 0, 0);
    const right = characterPose({ hair: 0, outfit: 0 }, FACINGS.indexOf("right"), 0, 0);
    expect(right).toEqual({ ...left, mirrored: true });
    expect(left.mirrored).toBe(false);
  });

  test("the other outfits are recolors of the first", () => {
    const base = characterPose({ hair: 0, outfit: 0 }, 0, 0, 0).outfit;
    const other = characterPose({ hair: 0, outfit: 1 }, 0, 0, 0).outfit;
    expect(other).toBe(base.replace("#", `@${CHAR_GUIDE.outfits[1]}#`));
  });

  test("a look the client does not know falls back to the first", () => {
    // Past the end of both lists, however many looks the guide has.
    const pose = characterPose({ hair: 200, outfit: 200 }, 0, 0, 0);
    expect(pose).toEqual(characterPose({ hair: 0, outfit: 0 }, 0, 0, 0));
  });

  test("a held item's grip lands on the hand", () => {
    const { hold } = characterPose({ hair: 0, outfit: 0 }, 0, 0, 0);
    // Standing still and facing us, the item is neither flipped nor turned.
    expect([hold.flip, hold.turn]).toEqual([false, 0]);
    expect(heldItemCenter(hold)).toEqual({
      x: hold.hand[0] - hold.grip[0] + 8,
      y: hold.hand[1] - hold.grip[1] + 8,
    });
  });

  test("still sprites have one frame, moving ones follow the clock", () => {
    expect(frameAt("block.grass.top", 5000)).toBe("block.grass.top");
    expect(frameAt("char.body.walk_down", 0)).toBe("char.body.walk_down#0");
    const { frames, frameMs } = SPRITES["char.body.walk_down"];
    expect(frameAt("char.body.walk_down", frameMs * frames + 1)).toBe("char.body.walk_down#0");
    expect(frameAt("not.a.sprite", 0)).toBe("not.a.sprite");
  });

  test("a barrel shows what it is doing", () => {
    const barrel = def("te.compost_barrel");
    const look = (units: number, working: boolean, hasOutput: boolean) =>
      tileEntityLook(barrel, { accumulator: { units, working, hasOutput } }).sprite;
    expect(look(0, false, false)).toBe(barrel.sprite);
    expect(look(3, false, false)).toBe(barrel.looks?.["filling"]);
    expect(look(8, true, false)).toBe(barrel.looks?.["working"]);
    expect(look(0, false, true)).toBe(barrel.looks?.["ready"]);
  });

  test("a cauldron shows its stirring look while stirred, an altar its working look while a ritual runs", () => {
    const cauldron = def("te.cauldron");
    expect(tileEntityLook(cauldron, { brew: { stirs: 0 } }).sprite).toBe(cauldron.sprite);
    expect(tileEntityLook(cauldron, { brew: { stirs: 2 } }).sprite).toBe("te.cauldron.working");
    const altar = def("te.ritual_altar");
    const ritual = (paused: boolean) =>
      tileEntityLook(altar, { ritual: { recipe: "recipe.ritual_blossoming", left: 9, paused } })
        .sprite;
    expect(ritual(false)).toBe("te.ritual_altar.working");
    expect(ritual(true)).toBe(altar.sprite);
  });

  test("a machine shows that it works and that it is done, a tank how full it is, a door that it is open", () => {
    const kiln = def("te.kiln");
    const at = (working: boolean, hasOutput: boolean) =>
      tileEntityLook(kiln, { processor: { working, hasOutput } }).sprite;
    expect(at(false, false)).toBe(kiln.sprite);
    expect(at(true, false)).toBe(kiln.looks?.["working"]);
    expect(at(false, true)).toBe(kiln.looks?.["ready"]);

    const barrel = def("te.rain_barrel");
    const filled = (mb: number) =>
      tileEntityLook(barrel, {
        processor: { working: false, hasOutput: false },
        tank: { fluid: mb > 0 ? "fluid.water" : null, mb },
      }).sprite;
    expect(filled(0)).toBe(barrel.sprite);
    expect(filled(250)).toBe(barrel.looks?.["low"]);
    expect(filled(2000)).toBe(barrel.looks?.["half"]);
    expect(filled(4000)).toBe(barrel.looks?.["full"]);

    const door = def("te.door");
    expect(tileEntityLook(door, { door: { open: false } }).sprite).toBe(door.sprite);
    expect(tileEntityLook(door, { door: { open: true } }).sprite).toBe(door.looks?.["open"]);

    // A dungeon piece shows the look it names (6.9).
    const chest = def("te.burrow_chest");
    expect(tileEntityLook(chest, { fixture: { look: null } }).sprite).toBe(chest.sprite);
    expect(tileEntityLook(chest, { fixture: { look: "open" } }).sprite).toBe(chest.looks?.["open"]);
    const stone = def("te.mural_stone");
    expect(tileEntityLook(stone, { fixture: { look: "found" } }).sprite).toBe(
      stone.looks?.["found"],
    );

    // A sieve has no state everyone sees: it shakes for whoever is shaking it.
    const sieve = def("te.sieve");
    expect(tileEntityLook(sieve, {}).sprite).toBe(sieve.sprite);
    expect(tileEntityLook(sieve, {}, true).sprite).toBe(sieve.looks?.["working"]);
  });

  test("a crop shows its stage, and asks for water when thirsty", () => {
    const turnip = def("te.crop_turnip");
    expect(tileEntityLook(turnip, { growable: { stage: 1, thirsty: false } })).toEqual({
      sprite: turnip.sprite,
      mark: null,
    });
    const thirsty = tileEntityLook(turnip, { growable: { stage: 3, thirsty: true } });
    expect(thirsty.sprite).toBe(turnip.looks?.["stage3"]);
    expect(thirsty.mark).toBe(turnip.looks?.["thirsty"]);
  });

  test("every look of every tile entity is in the atlas", () => {
    const all: readonly TileEntityDef[] = tileEntities;
    for (const entry of all) {
      for (const sprite of [entry.sprite, ...Object.values(entry.looks ?? {})]) {
        expect(Object.hasOwn(SPRITES, sprite), sprite).toBe(true);
      }
    }
  });
});

describe("the garden and the sky (11.4)", () => {
  test("a flower shows its bloom, a pot what grows in it, a net its catch, a moth its nap", () => {
    const daisy = def("te.flower_daisy");
    expect(tileEntityLook(daisy, { growable: { stage: 1, thirsty: false } }).sprite).toBe(
      daisy.sprite,
    );
    expect(tileEntityLook(daisy, { growable: { stage: 2, thirsty: false } }).sprite).toBe(
      "crop.daisy.bloom",
    );
    const pot = def("te.bonsai_pot");
    expect(tileEntityLook(pot, { planter: null }).sprite).toBe("te.bonsai_pot.empty");
    const growing = { species: "species.claybark" as const, ready: false };
    expect(tileEntityLook(pot, { planter: growing }).sprite).toBe("te.bonsai_pot.growing");
    expect(tileEntityLook(pot, { planter: { ...growing, ready: true } }).sprite).toBe(
      "te.bonsai_pot.ready",
    );
    const net = def("te.twine_net");
    expect(tileEntityLook(net, { generator: { count: 0 } }).sprite).toBe("te.twine_net.empty");
    expect(tileEntityLook(net, { generator: { count: 2 } }).sprite).toBe("te.twine_net.full");
    const moth = def("te.silk_moth");
    const napping = tileEntityLook(moth, { generator: { count: 0 }, upkeep: { napping: true } });
    expect(napping).toEqual({ sprite: "te.silk_moth.napping", mark: "ui.mark.zzz" });
    const awake = tileEntityLook(moth, { generator: { count: 0 }, upkeep: { napping: false } });
    expect(awake).toEqual({ sprite: moth.sprite, mark: null });
    expect(SPRITES).toHaveProperty("ui.mark.zzz");
  });

  test("a show rests on its last frame", () => {
    expect(lastFrame("fx.rainbow")).toBe("fx.rainbow");
    expect(lastFrame("fx.bloom_burst")).toBe(
      `fx.bloom_burst#${SPRITES["fx.bloom_burst"].frames - 1}`,
    );
  });
});

describe("Torque looks (D-154)", () => {
  test("a belt looks the way it faces", () => {
    const belt = def("te.belt");
    expect(tileEntityLook(belt, { facing: "e" }).sprite).toBe(belt.looks?.["e"]);
    expect(tileEntityLook(belt, { facing: "n" }).sprite).toBe(belt.looks?.["n"]);
  });

  test("a shaft turns only while its network has a share", () => {
    const shaft = def("te.shaft");
    expect(tileEntityLook(shaft, { torque: { share: 0 } }).sprite).toBe(shaft.sprite);
    expect(tileEntityLook(shaft, { torque: { share: 0.5 } }).sprite).toBe(shaft.looks?.["working"]);
  });

  test("a machine with work and no Torque waits", () => {
    const press = def("te.press");
    const working = { working: true, hasOutput: false };
    expect(tileEntityLook(press, { processor: working, torque: { share: 0 } }).sprite).toBe(
      press.sprite,
    );
    expect(tileEntityLook(press, { processor: working, torque: { share: 1 } }).sprite).toBe(
      press.looks?.["working"],
    );
  });
});

describe("thrown shots (issues #242 and #245)", () => {
  test("the sling's seed and the turret's pollen are animated sprites in the atlas", () => {
    expect(SPRITES["fx.sling_seed"].frames).toBeGreaterThan(1);
    expect(SPRITES["fx.pollen"].frames).toBeGreaterThan(1);
  });

  test("a shot goes round its frames for as long as it flies", () => {
    const { frames, frameMs } = SPRITES["fx.sling_seed"];
    expect(firstFrame("fx.sling_seed")).toBe("fx.sling_seed#0");
    expect(loopFrame("fx.sling_seed", 0)).toBe("fx.sling_seed#0");
    expect(loopFrame("fx.sling_seed", frameMs)).toBe("fx.sling_seed#1");
    expect(loopFrame("fx.sling_seed", frameMs * frames)).toBe("fx.sling_seed#0");
    // A still sprite is its own first frame.
    expect(firstFrame("fx.hit_spark")).toBe(
      SPRITES["fx.hit_spark"].frames > 1 ? "fx.hit_spark#0" : "fx.hit_spark",
    );
  });
});

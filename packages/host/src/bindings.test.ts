import { MAX_BINDINGS } from "@azalea/protocol";
import { describe, expect, test } from "vitest";
import { Rig, WORLD } from "./testing/rig";

/** Remapped controls through real messages (docs/24-milestone-v0.3-spec.md, 7 and 12). */
describe("setBindings (test 139)", () => {
  test("bindings are kept with the character and come back in the welcome", async () => {
    const rig = await Rig.fresh();
    const a = await rig.join("a");
    expect(a.got("welcome")[0]?.character.bindings).toEqual({});
    const bindings = { "key.openBag": "KeyB", "key.undo": "Ctrl+KeyY", "pad.leap": "b1" };
    expect(a.send("setBindings", { bindings })).toBeUndefined();
    await rig.restart();
    const back = await rig.join("a");
    expect(back.got("welcome").at(-1)?.character.bindings).toEqual(bindings);
  });

  test("an unknown action, an input that cannot be bound and more than 64 entries are refused", async () => {
    const rig = await Rig.fresh();
    const a = await rig.join("a");
    a.send("setBindings", { bindings: { "key.openBag": "KeyB" } });

    expect(a.send("setBindings", { bindings: { "key.fly": "KeyF" } })).toBe("bad_message");
    expect(a.send("setBindings", { bindings: { "key.menu": "KeyM" } })).toBe("bad_message");
    // Escape and Start always open the menu.
    expect(a.send("setBindings", { bindings: { "key.openBag": "Escape" } })).toBe("bad_message");
    expect(a.send("setBindings", { bindings: { "pad.openBag": "b9" } })).toBe("bad_message");
    const many = Object.fromEntries(
      Array.from({ length: MAX_BINDINGS + 1 }, (_, i) => [`key.extra${i}`, "KeyA"]),
    );
    expect(a.send("setBindings", { bindings: many })).toBe("bad_message");

    // Nothing refused changed what was kept.
    await rig.restart();
    const back = await rig.join("a");
    expect(back.got("welcome").at(-1)?.character.bindings).toEqual({ "key.openBag": "KeyB" });
  });

  test("a saved binding for an action that is gone is forgotten on load", async () => {
    const rig = await Rig.fresh();
    const a = await rig.join("a");
    a.send("setBindings", { bindings: { "pad.openChat": "b2" } });
    await rig.restart();
    const characters = rig.storage.worlds.get(WORLD)?.characters;
    const saved = characters?.get("a");
    if (!characters || !saved) throw new Error("not saved");
    characters.set("a", {
      ...saved,
      bindings: { ...saved.bindings, "key.sneeze": "KeyS" },
    });
    await rig.restart();
    const back = await rig.join("a");
    expect(back.got("welcome").at(-1)?.character.bindings).toEqual({ "pad.openChat": "b2" });
  });
});

describe("the combat mode (D-151, test 211)", () => {
  test("is kept with the character, starts as auto, and draw needs manual", async () => {
    const rig = await Rig.fresh();
    const a = await rig.join("a");
    expect(a.got("welcome")[0]?.character.combatMode).toBe("auto");
    expect(a.send("draw", { on: true })).toBe("not_allowed");
    expect(a.send("setCombatMode", { mode: "manual" })).toBeUndefined();
    expect(a.send("draw", { on: true })).toBeUndefined();
    expect(a.send("setCombatMode", { mode: "aimbot" })).toBe("bad_message");
    await rig.restart();
    const back = await rig.join("a");
    expect(back.got("welcome").at(-1)?.character.combatMode).toBe("manual");
  });
});

import { HOME_ZONE } from "@azalea/content";
import { LAWN } from "@azalea/sim/testing";
import { describe, expect, test } from "vitest";
import { Rig, type Client } from "./testing/rig";

/** Pins over real messages (docs/27-milestone-v0.6-spec.md, call 44, test 257). */

const welcome = (client: Client) => {
  const message = client.got("welcome")[0];
  if (!message) throw new Error("no welcome");
  return message;
};
const add = (shared: boolean, label: string) =>
  ({ kind: "add", shared, zone: HOME_ZONE, x: 1, y: 1, icon: 2, label }) as const;

describe("pins (test 257)", () => {
  test("a shared pin goes to every member, a personal pin only to its owner, and both are saved", async () => {
    const rig = await Rig.of([LAWN], [], { a: { at: [1.5, 1.5] }, b: { at: [3.5, 1.5] } });
    const a = await rig.join("a");
    const b = await rig.join("b");
    expect(welcome(a).pins).toEqual({ shared: [], mine: [] });

    expect(a.send("pin", { op: add(true, "Mill") })).toBeUndefined();
    expect(a.send("pin", { op: add(false, "Stash") })).toBeUndefined();
    rig.run(1);
    const mill = { id: "s1", zone: HOME_ZONE, x: 1, y: 1, icon: 2, label: "Mill", by: "a" };
    expect(b.got("pins")).toEqual([{ shared: [mill] }]);
    expect(a.got("pins")).toContainEqual({ mine: [{ ...mill, id: "m1", label: "Stash" }] });

    await rig.restart();
    const again = await rig.join("a");
    expect(welcome(again).pins).toEqual({
      shared: [mill],
      mine: [{ ...mill, id: "m1", label: "Stash" }],
    });
    const other = await rig.join("b");
    expect(welcome(other).pins).toEqual({ shared: [mill], mine: [] });
  });
});

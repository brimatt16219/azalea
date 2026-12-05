import { en } from "@azalea/content";
import { expect, test, type Page } from "@playwright/test";
import { blockAt, guest, inviteLink, self, signInAndName, startWorld } from "./helpers";

const LEAVES = en["quest.sprout.first_leaves.name"];
const NEXT = en["quest.sprout.next_tree.name"];
/** World pixels in a tile and in a layer (D-066), and the zoom a 1920 by 1080 window gets (11.2). */
const TILE = 16;
const LAYER = 12;
const ZOOM = 6;

const button = (page: Page, name: string | RegExp) =>
  page.getByRole("button", { name, exact: true });
const node = (page: Page, quest: string, state: string) => button(page, `${quest}, ${state}`);

/** Holds a key until our own position passes a line. */
async function walk(
  page: Page,
  key: string,
  axis: "x" | "y",
  side: "under" | "over",
  limit: number,
) {
  await page.keyboard.down(key);
  await page.evaluate(
    ([name, way, line]) =>
      new Promise<void>((resolve, reject) => {
        const from = Date.now();
        const look = () => {
          const me = globalThis.__azalea.self();
          if (Date.now() - from > 15_000) {
            reject(new Error(`still at ${JSON.stringify(me)}, wanted ${name} ${way} ${line}`));
            return;
          }
          if (me && (way === "under" ? me[name] < line : me[name] > line)) resolve();
          else setTimeout(look, 8);
        };
        look();
      }),
    [axis, side, limit] as const,
  );
  await page.keyboard.up(key);
}

test("86: the Almanac on a phone and on a desktop: claim, pin, and the other claims too", async ({
  browser,
}) => {
  const ada = await guest(browser, "Ada", { width: 360, height: 640 }, { hasTouch: true });
  const ben = await guest(browser, "Ben", { width: 1920, height: 1080 });
  await startWorld(ada.page, ada.name, "Leaf Rock");
  await expect
    .poll(() => blockAt(ada.page, 2, 1, 9), { timeout: 20_000 })
    .toBe("block.heartwood_log");
  await ben.page.goto(await inviteLink(ada.page));
  await signInAndName(ben.page, ben.name);
  await expect
    .poll(() => blockAt(ben.page, 2, 1, 9), { timeout: 20_000 })
    .toBe("block.heartwood_log");

  // Nothing is done yet, and nothing waits.
  await expect(button(ben.page, en["ui.hud.almanac"])).toBeVisible();

  // Ben plucks leaves with the mouse: the ones with nothing under them, so they fall to the grass.
  const me = await self(ben.page);
  if (!me) throw new Error("not in a world yet");
  for (const [x, y, z] of [
    [2, 2, 11],
    [2, 2, 12],
    [1, 2, 11],
    [3, 2, 11],
    [1, 1, 11],
    [3, 1, 11],
    [1, 1, 12],
    [3, 1, 12],
  ] as const) {
    // The middle of the front that looks at us. The camera is a tile above our feet, which stand
    // on the floor of layer 9, and a front of layer 9 is centered half a layer above that floor.
    await ben.page.mouse.move(
      960 + ZOOM * TILE * (x + 0.5 - me.x),
      540 + ZOOM * (TILE * (y - me.y + 2) - LAYER / 2 - LAYER * (z - 9)),
    );
    await ben.page.mouse.down();
    await expect.poll(() => blockAt(ben.page, x, y, z), { timeout: 15_000 }).toBe("air");
    await ben.page.mouse.up();
  }

  // Ada stands close enough that the two from the middle may fly to her: the rest are his.
  // Around the bud to where they fell. Four in one bag complete the first quest for the world.
  await walk(ben.page, "KeyA", "x", "under", 1.6);
  await walk(ben.page, "KeyW", "y", "under", 2.2);
  // Back down and up the other side: the way between the trunk and the bud is a tight one.
  await walk(ben.page, "KeyS", "y", "over", 4.3);
  await walk(ben.page, "KeyD", "x", "over", 3.4);
  await walk(ben.page, "KeyW", "y", "under", 2.2);
  await expect(
    button(ben.page, new RegExp(`^${en["ui.hud.almanac"]}, [0-9] to claim`)),
  ).toBeVisible({
    timeout: 20_000,
  });

  // Ada did nothing for it, and her book button shows a reward all the same.
  const book = button(ada.page, new RegExp(`^${en["ui.hud.almanac"]}, [0-9] to claim`));
  await expect(book).toBeVisible();
  await book.tap();
  await expect(ada.page.getByRole("heading", { name: en["ui.almanac.title"] })).toBeVisible();
  await ada.page.screenshot({ path: "test-results/almanac-phone-graph.png" });
  await node(ada.page, LEAVES, en["ui.almanac.state.done"]).tap();
  await ada.page.screenshot({ path: "test-results/almanac-phone-quest.png" });
  await button(ada.page, en["ui.almanac.claim"]).tap();
  await expect(button(ada.page, en["ui.almanac.claim"])).toHaveCount(0);
  await button(ada.page, en["ui.almanac.back"]).tap();
  await expect(node(ada.page, LEAVES, en["ui.almanac.state.claimed"])).toBeVisible();

  // She pins the next one, and it shows on her HUD with how far along it is.
  await button(ada.page, new RegExp(`^${NEXT}, `)).tap();
  await button(ada.page, en["ui.almanac.pin"]).tap();
  await expect(button(ada.page, en["ui.almanac.unpin"])).toBeVisible();
  await button(ada.page, en["ui.almanac.back"]).tap();
  await button(ada.page, en["ui.hud.close"]).tap();
  await expect(button(ada.page, new RegExp(`^${NEXT}`))).toBeVisible();
  // The reward is in her bag: two twigs, with any that fell from the leaves near her.
  await expect(
    ada.page
      .getByRole("group", { name: en["ui.hud.hotbar"] })
      .getByRole("button", { name: new RegExp(`[0-9]+ ${en["item.twig.name"]}`) }),
  ).toBeVisible();
  await ada.page.screenshot({ path: "test-results/almanac-phone-hud.png" });

  // Ben sees the same quest done, and his reward is still his to take.
  await ben.page.keyboard.press("KeyJ");
  await ben.page.screenshot({ path: "test-results/almanac-desktop-graph.png" });
  await node(ben.page, LEAVES, en["ui.almanac.state.done"]).click();
  await button(ben.page, en["ui.almanac.claim"]).click();
  await expect(button(ben.page, en["ui.almanac.claim"])).toHaveCount(0);
  await ben.page.screenshot({ path: "test-results/almanac-desktop-quest.png" });
  await ben.page.keyboard.press("Escape");
  await expect(node(ben.page, LEAVES, en["ui.almanac.state.claimed"])).toBeVisible();
  // Pins are each member's own: Ben has none.
  await ben.page.keyboard.press("Escape");
  await expect(button(ben.page, new RegExp(`^${NEXT}`))).toHaveCount(0);

  // The bag has a tab for skills: plucking leaves taught Ben some foraging.
  await ben.page.keyboard.press("Tab");
  await button(ben.page, en["ui.bag.tab.skills"]).click();
  await expect(ben.page.getByText(en["skill.foraging.name"], { exact: true })).toBeVisible();
  await expect(ben.page.getByText(/^[1-9][0-9]*[/]60 XP/)).toBeVisible();
  await ben.page.screenshot({ path: "test-results/almanac-desktop-skills.png" });

  // R on a slot tells what the thing in it is for, and Esc goes back to the bag.
  await button(ben.page, en["ui.bag.tab.things"]).click();
  await ben.page
    .getByRole("button", { name: new RegExp(`: [0-9]+ ${en["item.leaves.name"]}$`) })
    .focus();
  await ben.page.keyboard.press("KeyR");
  const about = en["ui.lookup.title"].replace("{name}", en["item.leaves.name"]);
  await expect(ben.page.getByRole("heading", { name: about })).toBeVisible();
  await expect(ben.page.getByText(/Compost barrel/)).toBeVisible();
  await ben.page.screenshot({ path: "test-results/almanac-desktop-lookup.png" });
  await ben.page.keyboard.press("Escape");
  await expect(ben.page.getByRole("heading", { name: en["ui.bag.title"] })).toBeVisible();
  await ben.page.keyboard.press("Escape");

  // A finger has no R: it rests on the slot instead.
  const held = ada.page
    .getByRole("group", { name: en["ui.hud.hotbar"] })
    .getByRole("button", { name: new RegExp(`[0-9]+ ${en["item.twig.name"]}`) });
  await held.dispatchEvent("pointerdown");
  await expect(
    ada.page.getByRole("heading", {
      name: en["ui.lookup.title"].replace("{name}", en["item.twig.name"]),
    }),
  ).toBeVisible();
  await ada.page.screenshot({ path: "test-results/almanac-phone-lookup.png" });

  await ada.context.close();
  await ben.context.close();
});

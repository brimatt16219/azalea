import { en } from "@azalea/content";
import { expect, test, type Page } from "@playwright/test";
import { blockAt, guest, self, startWorld, topFaceOnScreen } from "./helpers";

const hotbar = (page: Page, text: string | RegExp) =>
  page.getByRole("group", { name: en["ui.hud.hotbar"] }).getByRole("button", { name: text });
const make = (page: Page, count: number, name: string) =>
  page.getByRole("button", { name: `Make ${count} ${name}`, exact: true });

/**
 * Walks with a key until our own position passes a line, in short taps. One
 * long hold overshoots by more than a tile when the browser draws only a dozen
 * frames a second (a busy machine without a graphics card), because the key
 * comes up a few frames after the line is crossed. A tap moves a few pixels.
 */
async function walk(
  page: Page,
  key: string,
  axis: "x" | "y",
  side: "under" | "over",
  limit: number,
) {
  const passed = async () => {
    const me = await self(page);
    return me !== null && (side === "under" ? me[axis] < limit : me[axis] > limit);
  };
  await expect(async () => {
    if (await passed()) return;
    await page.keyboard.down(key);
    await page.waitForTimeout(40);
    await page.keyboard.up(key);
    expect(await passed()).toBe(true);
  }).toPass({ timeout: 30_000, intervals: [0] });
}

test("solo: one tree becomes a workbench and a chest, with mouse and keyboard", async ({
  browser,
}) => {
  const sol = await guest(browser, "Sol", { width: 1920, height: 1080 });
  const { page } = sol;
  await startWorld(page, sol.name, "Solo Rock");
  await expect.poll(() => blockAt(page, 2, 1, 9), { timeout: 20_000 }).toBe("block.heartwood_log");

  // The whole trunk, from where we stand. Leaves hang in front of the upper logs and go first.
  for (const z of [9, 10, 11]) {
    await page.mouse.move(960, 540 - 6 * (32 + 16 * (z - 9)));
    await expect(async () => {
      await page.mouse.down();
      try {
        await expect.poll(() => blockAt(page, 2, 1, z), { timeout: 8_000 }).toBe("air");
      } finally {
        await page.mouse.up();
      }
    }).toPass({ timeout: 90_000 });
  }

  // Around the bud to where the logs fell.
  await walk(page, "KeyA", "x", "under", 1.6);
  await walk(page, "KeyW", "y", "under", 2.2);
  await expect(hotbar(page, `3 ${en["item.heartwood_log.name"]}`)).toBeVisible();

  // Planks, then a workbench, by hand.
  await page.keyboard.press("Tab");
  await make(page, 3, en["item.heartwood_planks.name"]).click();
  await make(page, 1, en["item.workbench.name"]).click();
  await expect(make(page, 2, en["item.workbench.name"])).toBeVisible();
  await page.keyboard.press("Escape");

  // Down it goes, with the right mouse button, and the same button opens it.
  await hotbar(page, en["item.workbench.name"]).click();
  const bench = await topFaceOnScreen(page, 6, 0, 4);
  await page.mouse.click(bench.x, bench.y, { button: "right" });
  await expect(hotbar(page, en["item.workbench.name"])).toHaveCount(0);
  await page.mouse.click(bench.x, bench.y, { button: "right" });
  await expect(page.getByRole("heading", { name: en["ui.craft.title"] })).toBeVisible();
  await page.screenshot({ path: "test-results/solo-workbench.png" });

  // Eight planks make a chest. It takes a moment.
  await make(page, 1, en["item.wood_chest.name"]).click();
  await expect(page.getByRole("status")).toContainText(en["item.wood_chest.name"]);
  await page.keyboard.press("Escape");
  await expect(hotbar(page, en["item.wood_chest.name"])).toBeVisible();

  // The chest goes beside the workbench and opens.
  await hotbar(page, en["item.wood_chest.name"]).click();
  const chest = await topFaceOnScreen(page, 6, 0, 3);
  await page.mouse.click(chest.x, chest.y, { button: "right" });
  await expect(hotbar(page, en["item.wood_chest.name"])).toHaveCount(0);
  await page.mouse.click(chest.x, chest.y, { button: "right" });
  await expect(page.getByRole("heading", { name: en["ui.chest.title"] })).toBeVisible();

  // Whatever the leaves left us goes in with one click, and comes back with another.
  const filled = page.getByRole("button", { name: /^Slot \d+: / });
  const slots = page.getByRole("button", { name: /^Slot \d+/ });
  await expect(slots.first()).toHaveAccessibleName("Slot 1");
  await filled.first().click();
  await expect(slots.first()).toHaveAccessibleName(/^Slot 1: /);
  await page.screenshot({ path: "test-results/solo-chest.png" });

  // A chest with something in it stays put.
  await page.keyboard.press("Escape");
  await expect(page.getByRole("heading", { name: en["ui.chest.title"] })).toHaveCount(0);
  await page.screenshot({ path: "test-results/solo-island.png" });

  await sol.context.close();
});

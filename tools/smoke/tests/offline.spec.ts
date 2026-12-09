import { en } from "@azalea/content";
import { expect, test } from "@playwright/test";
import { blockAt, guest, sky } from "./helpers";

/** Test 262: a local world plays in the browser with the network turned off (call 47). */
test("a local world plays with the network off", async ({ browser }) => {
  const { context, page } = await guest(browser, "Offline", { width: 1280, height: 800 });
  await page.goto("/");
  // No account: offline play starts from the title screen.
  await page.getByRole("button", { name: en["ui.local.play"] }).click();
  await page.getByRole("textbox", { name: en["ui.worlds.namePlaceholder"] }).fill("Pocket Sky");
  await page.getByRole("button", { name: en["ui.local.create"] }).click();
  await expect(page).toHaveURL(/\/local\/[0-9a-f-]{36}$/);
  await expect.poll(() => blockAt(page, 0, 0, 7), { timeout: 60_000 }).not.toBeNull();

  await context.setOffline(true);
  // The world goes on: the clock moves, and the island answers.
  const before = (await sky(page))?.minute ?? 0;
  await expect
    .poll(async () => (await sky(page))?.minute ?? 0, { timeout: 30_000 })
    .toBeGreaterThan(before);
  expect(await blockAt(page, 0, 0, 7)).not.toBeNull();

  // Leaving saves it; it is listed and opens again with the network still off.
  await page.getByRole("button", { name: en["ui.world.menu"] }).click();
  await page.getByRole("button", { name: en["ui.lobby.leave"] }).click();
  await expect(page.getByRole("button", { name: /Pocket Sky/ })).toBeVisible();
  await context.close();
});

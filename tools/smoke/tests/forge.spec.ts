import { en } from "@azalea/content";
import { expect, test, type Page } from "@playwright/test";
import { blockAt, entityAt, freeTop, guest, startWorld, topFaceOnScreen } from "./helpers";

/**
 * Acceptance test 141 (docs/24-milestone-v0.3-spec.md): a guest on a phone,
 * by touch only, sieves, smelts and builds a copper pickaxe. The local test
 * server wakes a "Kit: Smith" world after the first Blooming and hands a
 * newcomer the stations, a chunk of ore, two ingots and a handle and binding.
 */
const name = (key: keyof typeof en) => en[key];
const slot = (page: Page, text: string | RegExp) =>
  page.getByRole("group", { name: en["ui.hud.hotbar"] }).getByRole("button", { name: text });
const button = (page: Page, text: string | RegExp) => page.getByRole("button", { name: text });
/** The phone's zoom (zoomFor(360, 640) is 2). */
const ZOOM = 2;

/** Puts down the thing in a hotbar slot by tapping a cell, and waits for it to stand. */
async function place(
  page: Page,
  item: keyof typeof en,
  def: string,
  at: readonly [number, number],
) {
  await slot(page, name(item)).tap();
  const cell = await topFaceOnScreen(page, ZOOM, at[0], at[1]);
  await page.touchscreen.tap(cell.x, cell.y);
  await expect.poll(async () => (await entityAt(page, at[0], at[1], 9))?.def).toBe(def);
  return cell;
}

test("141: on a phone, by touch only, sieve, smelt and build a copper pickaxe", async ({
  browser,
}) => {
  const size = { width: 360, height: 640 };
  const { page, context } = await guest(browser, "Smith", size, { hasTouch: true });
  await startWorld(page, "Smith", "Kit: Smith");
  await expect.poll(() => blockAt(page, 2, 4, 8), { timeout: 20_000 }).toBe("block.grass");

  // Hearts sit under the clock.
  await expect(page.getByTestId("vitals")).toBeVisible();

  // Sieve: down to the east, and a tap with gravel in hand gives it a shake.
  const east = await freeTop(page, [
    [3, 4],
    [3, 3],
  ]);
  const sieve = await place(page, "item.sieve.name", "te.sieve", east);
  await slot(page, name("item.gravel.name")).tap();
  await page.touchscreen.tap(sieve.x, sieve.y);
  await expect(slot(page, `3 ${name("item.gravel.name")}`)).toBeVisible({ timeout: 15_000 });

  // Smelt: the furnace to the west, the chunk and the charcoal go straight in.
  const west = await freeTop(page, [
    [1, 4],
    [1, 3],
  ]);
  const furnace = await place(page, "item.furnace.name", "te.furnace", west);
  for (const item of ["item.copper_chunk.name", "item.charcoal.name"] as const) {
    await slot(page, name(item)).tap();
    await page.touchscreen.tap(furnace.x, furnace.y);
    await expect(slot(page, name(item))).toHaveCount(0);
  }
  await expect
    .poll(async () => (await entityAt(page, west[0], west[1], 9))?.state, { timeout: 30_000 })
    .toEqual({ processor: { working: false, hasOutput: true } });
  // With the ingots in hand a tap takes the new one out, onto the other two.
  await slot(page, `2 ${name("item.copper_ingot.name")}`).tap();
  await page.touchscreen.tap(furnace.x, furnace.y);
  await expect(slot(page, `3 ${name("item.copper_ingot.name")}`)).toBeVisible();

  // Forge: the anvil makes the head from three ingots.
  const far = await freeTop(page, [
    [4, 4],
    [4, 3],
  ]);
  const anvil = await place(page, "item.anvil.name", "te.anvil", far);
  await slot(page, `3 ${name("item.copper_ingot.name")}`).tap();
  await page.touchscreen.tap(anvil.x, anvil.y);
  await expect(page.getByRole("heading", { name: name("te.anvil.name") })).toBeVisible();
  await page.screenshot({ path: "test-results/forge-anvil.png" });
  await button(
    page,
    `${en["ui.craft.make"].replace("{count}", "1")} ${name("item.copper_pickaxe_head.name")}`,
  ).tap();
  await expect(slot(page, name("item.copper_ingot.name"))).toHaveCount(0);
  // The head is hammered (D-089): skip the game, and the head still comes, at the base stars.
  await button(page, en["ui.minigame.skip"]).tap();
  await expect(slot(page, name("item.copper_pickaxe_head.name"))).toBeVisible();
  const close = button(page, en["ui.hud.close"]);
  if (await close.isVisible()) await close.tap();

  // Build: the Tool Bench picks the head, handle and binding and shows what they make.
  const bench = await freeTop(page, [
    [0, 4],
    [0, 3],
  ]);
  const benchAt = await place(page, "item.tool_bench.name", "te.tool_bench", bench);
  await slot(page, name("item.gravel.name")).tap();
  await page.touchscreen.tap(benchAt.x, benchAt.y);
  await expect(page.getByRole("heading", { name: name("te.tool_bench.name") })).toBeVisible();
  await expect(page.getByTestId("tool-stats")).toBeVisible();
  await page.screenshot({ path: "test-results/forge-bench.png" });
  await button(page, en["ui.bench.make"].replace("{name}", name("item.copper_pickaxe.name"))).tap();
  await expect(
    button(page, en["ui.bench.make"].replace("{name}", name("item.copper_pickaxe.name"))),
  ).toHaveCount(0);
  await button(page, en["ui.hud.close"]).tap();
  await expect(slot(page, name("item.copper_pickaxe.name"))).toBeVisible();
  await page.screenshot({ path: "test-results/forge-hud-phone.png" });
  await page.setViewportSize({ width: 1920, height: 1080 });
  await expect(page.getByTestId("vitals")).toBeVisible();
  await page.screenshot({ path: "test-results/forge-hud-desktop.png" });

  await context.close();
});

import { balance, en } from "@azalea/content";
import { expect, test, type Page } from "@playwright/test";
import { blockAt, entityAt, guest, light, sky, startWorld, topFaceOnScreen } from "./helpers";

/**
 * Acceptance test 88 (docs/23-milestone-v0.2-spec.md): a solo player lies
 * down in a bed at night and sees the morning, and the clock and the night
 * tint are on screen on a phone and on a desktop. The local test server wakes
 * a "Kit: Night" world at 20:00 and hands a newcomer a bed and two torches.
 */
const name = (key: keyof typeof en) => en[key];
const slot = (page: Page, text: string) =>
  page.getByRole("group", { name: en["ui.hud.hotbar"] }).getByRole("button", { name: text });

/** Beside where a newcomer stands (2.5, 4.5): the bed to the east, a torch to the west. */
const BED = [3, 4, 9] as const;
const TORCH = [1, 4, 9] as const;
const NIGHT_MINUTE = (balance.sleep.fromHour - balance.time.dayStartHour) * 60;

const red = (color: number) => color >> 16;
const blue = (color: number) => color & 0xff;

/** The clock is on screen, it is night, and the night is blue. */
async function seesTheNight(page: Page) {
  await expect.poll(() => blockAt(page, 2, 4, 8), { timeout: 20_000 }).toBe("block.grass");
  const clock = page.getByRole("status", { name: /, day 1, / });
  await expect(clock).toBeInViewport({ ratio: 1 });
  await expect(clock).toContainText("20:");
  expect((await sky(page))?.minute).toBeGreaterThanOrEqual(NIGHT_MINUTE);
  await expect
    .poll(async () => {
      const now = await light(page);
      return now !== null && blue(now.ambient) > red(now.ambient);
    })
    .toBe(true);
}

test("88: a night slept through, the clock and the night on a desktop", async ({ browser }) => {
  const { page } = await guest(browser, "Nell", { width: 1920, height: 1080 });
  await startWorld(page, "Nell", "Kit: Night Owl");
  await seesTheNight(page);

  // A torch to the west: one light glows in the dark.
  await slot(page, `2 ${name("item.torch.name")}`).click();
  const west = await topFaceOnScreen(page, 6, TORCH[0], TORCH[1]);
  await page.mouse.move(west.x, west.y);
  // The layer aimed at is written beside the prompt: one above the grass underfoot (11.2).
  await expect(page.getByTestId("aim-layer")).toHaveText("Layer 10, 1 up");
  await page.mouse.click(west.x, west.y, { button: "right" });
  await expect.poll(async () => (await entityAt(page, ...TORCH))?.def).toBe("te.torch");
  await expect.poll(async () => (await light(page))?.lights).toBeGreaterThanOrEqual(1);

  // The bed to the east, and into it.
  await slot(page, name("item.bed.name")).click();
  const east = await topFaceOnScreen(page, 6, BED[0], BED[1]);
  await page.mouse.move(east.x, east.y);
  await page.mouse.click(east.x, east.y, { button: "right" });
  await expect.poll(async () => (await entityAt(page, ...BED))?.def).toBe("te.bed");
  await page.screenshot({ path: "test-results/days-night-desktop.png" });
  await expect(page.getByText(en["ui.prompt.sleep"])).toBeVisible();
  await page.mouse.click(east.x, east.y, { button: "right" });
  await expect(page.getByText(en["ui.sleep.settling"])).toBeVisible();
  await page.screenshot({ path: "test-results/days-tucked-in.png" });

  // Alone, the night is over a few seconds later.
  await expect(page.getByText("Day 2, Spring")).toBeVisible({ timeout: 20_000 });
  expect((await sky(page))?.day).toBe(2);
  await expect(page.getByText(en["ui.sleep.settling"])).toHaveCount(0);
});

// Its own test: three worlds drawn without a graphics card do not fit one time limit.
test("88: the clock and the night on a small phone", async ({ browser }) => {
  const phone = await guest(browser, "Pip", { width: 360, height: 640 }, { hasTouch: true });
  await startWorld(phone.page, "Pip", "Kit: Night Light");
  await seesTheNight(phone.page);
  await phone.page.screenshot({ path: "test-results/days-night-phone.png" });
});

test("88: a rainy morning, and the world keeps running under the rain", async ({ browser }) => {
  const wet = await guest(browser, "Wren", { width: 1920, height: 1080 });
  const errors: string[] = [];
  wet.page.on("pageerror", (error) => errors.push(error.message));
  await startWorld(wet.page, "Wren", "Kit: Rain Day");
  await expect.poll(() => blockAt(wet.page, 2, 4, 8), { timeout: 20_000 }).toBe("block.grass");
  await expect.poll(async () => (await sky(wet.page))?.weather).toBe("weather.rain");
  await wet.page.waitForTimeout(2000);
  await wet.page.screenshot({ path: "test-results/days-rain.png" });
  expect(errors).toEqual([]);
});

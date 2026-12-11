import { expect, test } from "@playwright/test";

/**
 * v0.9 test 371: a busy fight with every effect kind on screen (creatures and a
 * Keeper with statuses, weapons of every class firing, hits, heals, crits and
 * wind-ups) stays under 60 draw calls at 1920 x 1080. The /dev/fight page draws
 * it with nobody behind it, and ?debug prints the renderer's numbers.
 */
test("a busy fight stays under 60 draw calls at 1920 x 1080", async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 1920, height: 1080 } });
  const page = await context.newPage();
  await page.goto("/dev/fight?debug");
  const stats = page.getByRole("status").filter({ hasText: /draws/ });
  await expect(stats).toBeVisible({ timeout: 60_000 });
  // Let the fight run long enough for every weapon, wind-up and status to have played.
  await page.waitForTimeout(6_000);
  let worst = 0;
  for (let i = 0; i < 8; i++) {
    const text = (await stats.textContent()) ?? "";
    const draws = Number(/(\d+) draws/.exec(text)?.[1] ?? Number.NaN);
    expect(draws).not.toBeNaN();
    worst = Math.max(worst, draws);
    await page.waitForTimeout(600);
  }
  expect(worst).toBeGreaterThan(0);
  expect(worst).toBeLessThan(60);
  await context.close();
});

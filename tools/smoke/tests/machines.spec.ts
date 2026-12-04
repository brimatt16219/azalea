import { en } from "@azalea/content";
import { expect, test, type Page } from "@playwright/test";
import { blockAt, entityAt, guest, startWorld, topFaceOnScreen } from "./helpers";

/**
 * Acceptance test 87 (docs/23-milestone-v0.2-spec.md): one player works a
 * sieve with touch, puts clay and a twig in a kiln with a mouse, and takes
 * the brick out with a gamepad. The local test server hands a newcomer to a
 * "Kit: " world the machines and what goes in them.
 */
const name = (key: keyof typeof en) => en[key];
const slot = (page: Page, text: string) =>
  page.getByRole("group", { name: en["ui.hud.hotbar"] }).getByRole("button", { name: text });

/** Beside where a newcomer stands (2.5, 4.5): the sieve to the east, the kiln to the west. */
const SIEVE = [3, 4, 9] as const;
const KILN = [1, 4, 9] as const;
const ZOOM = 4;

declare global {
  var __pad: { axes: number[]; buttons: { pressed: boolean; value: number }[] };
}

test("87: a sieve by touch, a kiln by mouse, the brick by gamepad", async ({ browser }) => {
  const size = { width: 1280, height: 720 };
  const { page, context } = await guest(browser, "Mason", size, { hasTouch: true });
  await page.addInitScript(() => {
    globalThis.__pad = {
      axes: [0, 0, 0, 0],
      buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })),
    };
    const pad = { id: "test pad", index: 0, connected: true, mapping: "standard" };
    Object.defineProperty(pad, "axes", { get: () => globalThis.__pad.axes });
    Object.defineProperty(pad, "buttons", { get: () => globalThis.__pad.buttons });
    Object.defineProperty(navigator, "getGamepads", { value: () => [pad] });
  });
  await startWorld(page, "Mason", "Kit: Kiln Yard");
  await expect.poll(() => blockAt(page, 2, 4, 8), { timeout: 20_000 }).toBe("block.grass");

  // Touch: a tap puts the sieve down, and a tap with dirt in hand gives it a shake.
  await slot(page, name("item.sieve.name")).tap();
  const east = await topFaceOnScreen(page, ZOOM, SIEVE[0], SIEVE[1]);
  await page.touchscreen.tap(east.x, east.y);
  await expect.poll(async () => (await entityAt(page, ...SIEVE))?.def).toBe("te.sieve");
  await slot(page, name("item.dirt.name")).tap();
  await page.touchscreen.tap(east.x, east.y);
  await expect(page.getByText(en["ui.hud.working"])).toBeVisible();
  await expect(slot(page, `3 ${name("item.dirt.name")}`)).toBeVisible({ timeout: 15_000 });
  await expect(slot(page, name("item.pebble.name"))).toBeVisible();

  // Mouse: the kiln goes down, then clay and a twig go straight in from the hand.
  await slot(page, name("item.kiln.name")).click();
  const west = await topFaceOnScreen(page, ZOOM, KILN[0], KILN[1]);
  await page.mouse.move(west.x, west.y);
  await page.mouse.click(west.x, west.y, { button: "right" });
  await expect.poll(async () => (await entityAt(page, ...KILN))?.def).toBe("te.kiln");
  for (const item of ["item.clay.name", "item.twig.name"] as const) {
    await slot(page, name(item)).click();
    await page.mouse.move(west.x, west.y);
    await expect(page.getByText(en["ui.prompt.putIn"])).toBeVisible();
    await page.mouse.click(west.x, west.y, { button: "right" });
    await expect(slot(page, name(item))).toHaveCount(0);
  }
  const working = { processor: { working: true, hasOutput: false } };
  await expect.poll(async () => (await entityAt(page, ...KILN))?.state).toEqual(working);

  // With an empty hand the same click opens it: every machine has this one screen.
  await page.mouse.click(west.x, west.y, { button: "right" });
  await expect(page.getByRole("heading", { name: name("te.kiln.name") })).toBeVisible();
  const making = en["ui.hud.making"].replace("{name}", name("item.brick.name"));
  await expect(page.getByText(making)).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("heading", { name: name("te.kiln.name") })).toHaveCount(0);

  // Gamepad: turn to the kiln, wait for the brick, and A takes it out.
  await page.evaluate(() => void (globalThis.__pad.axes = [-1, 0, 0, 0]));
  await page.waitForTimeout(300);
  await page.evaluate(() => void (globalThis.__pad.axes = [0, 0, 0, 0]));
  const ready = { processor: { working: false, hasOutput: true } };
  await expect
    .poll(async () => (await entityAt(page, ...KILN))?.state, { timeout: 30_000 })
    .toEqual(ready);
  await expect(page.getByText(en["ui.prompt.takeOut"])).toBeVisible();
  await page.evaluate(() => void (globalThis.__pad.buttons[0] = { pressed: true, value: 1 }));
  await page.waitForTimeout(100);
  await page.evaluate(() => void (globalThis.__pad.buttons[0] = { pressed: false, value: 0 }));
  await expect(slot(page, name("item.brick.name"))).toBeVisible();
  const idle = { processor: { working: false, hasOutput: false } };
  await expect.poll(async () => (await entityAt(page, ...KILN))?.state).toEqual(idle);

  await context.close();
});

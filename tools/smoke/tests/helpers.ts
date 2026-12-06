import { en } from "@azalea/content";
import { expect, type Browser, type BrowserContextOptions, type Page } from "@playwright/test";

/** A separate browser context is a separate person: own storage, own sign-in. */
export async function guest(
  browser: Browser,
  name: string,
  size: { width: number; height: number },
  options: BrowserContextOptions = {},
) {
  const context = await browser.newContext({ viewport: size, ...options });
  const page = await context.newPage();
  return { context, page, name };
}

export async function signInAndName(page: Page, name: string): Promise<void> {
  await page.getByRole("button", { name: en["ui.welcome.playAsGuest"] }).click();
  await page.getByRole("textbox", { name: en["ui.name.placeholder"] }).fill(name);
  await page.getByRole("button", { name: en["ui.name.save"] }).click();
}

export async function startWorld(page: Page, name: string, world: string): Promise<void> {
  await page.goto("/");
  await signInAndName(page, name);
  await page.getByRole("textbox", { name: en["ui.worlds.namePlaceholder"] }).fill(world);
  await page.getByRole("button", { name: en["ui.worlds.create"] }).click();
}

/** The invite link of the world the page is in, made through the menu. */
export async function inviteLink(page: Page): Promise<string> {
  await page.getByRole("button", { name: en["ui.world.menu"] }).click();
  await page.getByRole("button", { name: en["ui.lobby.invite"] }).click();
  const link = page.getByText(/\/join\/[A-Z2-9]{8}$/);
  const url = new URL((await link.textContent()) ?? "");
  await page.getByRole("button", { name: en["ui.world.backToIsland"] }).click();
  return url.pathname;
}

interface Hook {
  blockAt(x: number, y: number, z: number): string | null;
  self(): { x: number; y: number } | null;
  entityAt(x: number, y: number, z: number): { def: string; state: object } | null;
  sky(): { day: number; minute: number; weather: string } | null;
  blooms(): number | null;
  drops(): { item: string; count: number; x: number; y: number }[];
  light(): { ambient: number; lights: number } | null;
}
declare global {
  var __azalea: Hook;
}

/** The canvas is opaque to the test, so a dev build answers questions about the mirror. */
export const blockAt = (page: Page, x: number, y: number, z: number) =>
  page.evaluate(([bx, by, bz]) => globalThis.__azalea.blockAt(bx, by, bz), [x, y, z] as const);

/** The tile entity in a cell as everyone sees it, or null. */
export const entityAt = (page: Page, x: number, y: number, z: number) =>
  page.evaluate(([ex, ey, ez]) => globalThis.__azalea.entityAt(ex, ey, ez), [x, y, z] as const);

export const self = (page: Page) => page.evaluate(() => globalThis.__azalea.self());

/** What lies on the ground, as this client sees it. */
export const drops = (page: Page) => page.evaluate(() => globalThis.__azalea.drops());

/** Petals the Azalea has opened, as this client knows it. */
export const blooms = (page: Page) => page.evaluate(() => globalThis.__azalea.blooms());

/** The calendar as the host last told it. */
export const sky = (page: Page) => page.evaluate(() => globalThis.__azalea.sky());

/** The color of the hour over the world (0xffffff by day) and the lights glowing in view. */
export const light = (page: Page) => page.evaluate(() => globalThis.__azalea.light());

/**
 * Walks in short pulses until our own position passes a line. One long hold
 * overshoots by more than a tile when the browser draws only a dozen frames a
 * second (a busy machine without a graphics card), because the key or the
 * finger comes up a few frames after the line is crossed. A pulse moves a few
 * pixels. `pulse` presses and lets go again.
 */
export async function walkUntil(
  page: Page,
  axis: "x" | "y",
  side: "under" | "over",
  limit: number,
  pulse: () => Promise<void>,
): Promise<void> {
  const passed = async () => {
    const me = await self(page);
    return me !== null && (side === "under" ? me[axis] < limit : me[axis] > limit);
  };
  await expect(async () => {
    if (await passed()) return;
    await pulse();
    expect(await passed()).toBe(true);
  }).toPass({ timeout: 30_000, intervals: [0] });
}

/**
 * The first of these cells whose grass is free to build on: no block and no
 * tile entity on top. Tall grass sprouts on its own (6.4), so a fixed cell is
 * sometimes taken.
 */
export async function freeTop(
  page: Page,
  cells: readonly (readonly [number, number])[],
  z = 9,
): Promise<readonly [number, number]> {
  for (const cell of cells) {
    const [x, y] = cell;
    if ((await blockAt(page, x, y, z)) === "air" && (await entityAt(page, x, y, z)) === null) {
      return cell;
    }
  }
  throw new Error("no free cell to build on");
}

/** World pixels per screen pixel, as the client picks it (11.2). */
const TILE = 16;

/**
 * Where the middle of a block's top face is on screen. The camera keeps the
 * player's feet one tile under the middle of the window.
 */
export async function topFaceOnScreen(page: Page, zoom: number, x: number, y: number) {
  const me = await self(page);
  const size = page.viewportSize();
  if (!me || !size) throw new Error("not in a world yet");
  return {
    x: size.width / 2 + zoom * TILE * (x + 0.5 - me.x),
    y: size.height / 2 + zoom * TILE * (y + 0.5 - me.y + 1),
  };
}

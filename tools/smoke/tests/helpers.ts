import { en } from "@azalea/content";
import type { Browser, BrowserContextOptions, Page } from "@playwright/test";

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

/** The calendar as the host last told it. */
export const sky = (page: Page) => page.evaluate(() => globalThis.__azalea.sky());

/** The color of the hour over the world (0xffffff by day) and the lights glowing in view. */
export const light = (page: Page) => page.evaluate(() => globalThis.__azalea.light());

/**
 * Resolves once our own position, as the host tells it, is under a limit on
 * one axis. It waits inside the page, so the test can let go of the stick
 * with little delay.
 */
export const walkedPast = (page: Page, axis: "x" | "y", limit: number) =>
  page.evaluate(
    ([key, under]) =>
      new Promise<void>((resolve) => {
        const look = () => {
          const me = globalThis.__azalea.self();
          if (me && me[key] < under) resolve();
          else setTimeout(look, 16);
        };
        look();
      }),
    [axis, limit] as const,
  );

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

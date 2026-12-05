import { en } from "@azalea/content";
import { expect, test } from "@playwright/test";
import {
  blockAt,
  blooms,
  guest,
  inviteLink,
  signInAndName,
  startWorld,
  topFaceOnScreen,
} from "./helpers";

/**
 * Acceptance test 89 (docs/23-milestone-v0.2-spec.md): a scripted Blooming on
 * a prepared island. The local test server wakes a "Kit: Bloom" world with the
 * Sprout capstone done (the dev hook), so the Azalea is ready at once. One
 * player opens the petal, both see it, and after a reload it is still open.
 */
const AZALEA = [2, 3] as const;
const ZOOM = 6;

test("89: a scripted Blooming: the petal opens for both browsers and stays open", async ({
  browser,
}) => {
  const ada = await guest(browser, "Ada", { width: 1920, height: 1080 });
  const ben = await guest(browser, "Ben", { width: 1920, height: 1080 });
  await startWorld(ada.page, ada.name, "Kit: Bloom Hill");
  await expect.poll(() => blockAt(ada.page, 2, 4, 8), { timeout: 20_000 }).toBe("block.grass");
  await ben.page.goto(await inviteLink(ada.page));
  await signInAndName(ben.page, ben.name);
  await expect.poll(() => blockAt(ben.page, 2, 4, 8), { timeout: 20_000 }).toBe("block.grass");
  expect(await blooms(ada.page)).toBe(0);
  expect(await blooms(ben.page)).toBe(0);

  // The Azalea is ready: aiming at it offers the petal.
  const azalea = await topFaceOnScreen(ada.page, ZOOM, ...AZALEA);
  await ada.page.mouse.move(azalea.x, azalea.y);
  await expect(ada.page.getByText(en["ui.prompt.bloom"])).toBeVisible();
  await ada.page.screenshot({ path: "test-results/blooming-ready.png" });
  await ada.page.mouse.click(azalea.x, azalea.y, { button: "right" });

  // Both see the ritual begin, then the petal open (the ritual lasts 10 seconds).
  for (const { page } of [ada, ben]) {
    await expect(page.getByText(en["ui.toast.ritual"])).toBeVisible();
  }
  for (const { page } of [ada, ben]) {
    await expect.poll(() => blooms(page), { timeout: 20_000 }).toBe(1);
    await expect(page.getByText(en["ui.toast.bloom"])).toBeVisible();
  }
  await ben.page.screenshot({ path: "test-results/blooming-open.png" });

  // A reload asks the host again: the petal is still open, and nothing more is ready.
  await ada.page.reload();
  await expect.poll(() => blooms(ada.page), { timeout: 20_000 }).toBe(1);
  await ada.page.mouse.move(azalea.x, azalea.y);
  await expect(ada.page.getByText(en["ui.prompt.open"])).toBeVisible();
});

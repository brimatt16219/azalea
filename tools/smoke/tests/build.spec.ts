import { en } from "@azalea/content";
import { expect, test, type Page } from "@playwright/test";
import { blockAt, entityAt, guest, startWorld, topFaceOnScreen } from "./helpers";

/**
 * Acceptance test 140 (docs/24-milestone-v0.3-spec.md): on a 360x640 touch
 * screen, build mode lays a line of 5 planks with one drag, and undo takes
 * the last one back. "Kit: Build" hands a newcomer stacks of blocks, planks
 * first.
 */
const PLANKS = "block.heartwood_planks";
/** The phone's zoom (zoomFor(360, 640) is 2). */
const ZOOM = 2;
const button = (page: Page, text: string) => page.getByRole("button", { name: text });

/** A row of five grass cells with nothing on them, off the row the player stands on. */
async function freeRow(page: Page): Promise<number> {
  for (const y of [3, 5, 2, 6]) {
    let free = true;
    for (let x = 0; x <= 4 && free; x++) {
      free = (await blockAt(page, x, y, 8)) === "block.grass";
      free &&= (await blockAt(page, x, y, 9)) === "air";
      // The Azalea bud and anything else standing there is a tile entity, not a block.
      free &&= (await entityAt(page, x, y, 9)) === null;
    }
    if (free) return y;
  }
  throw new Error("no free row of five to build on");
}

test("140: build mode lays a line of 5 planks by drag on a phone, and undo takes one back", async ({
  browser,
}) => {
  const size = { width: 360, height: 640 };
  const { page, context } = await guest(browser, "Mason", size, { hasTouch: true });
  await startWorld(page, "Mason", "Kit: Build");
  await expect.poll(() => blockAt(page, 2, 4, 8), { timeout: 20_000 }).toBe("block.grass");
  const y = await freeRow(page);

  // Build mode, and the line tool.
  await page.getByTestId("build-toggle").tap();
  await expect(page.getByTestId("build-bar")).toBeVisible();
  await button(page, en["ui.build.line"]).tap();

  // A drag from the east end to the west end, starting on the right half so it is not the stick.
  const start = await topFaceOnScreen(page, ZOOM, 4, y);
  const end = await topFaceOnScreen(page, ZOOM, 0, y);
  expect(start.x).toBeGreaterThan(size.width / 2);
  const cdp = await context.newCDPSession(page);
  const touch = (
    type: "touchStart" | "touchMove" | "touchEnd",
    points: { x: number; y: number }[],
  ) =>
    cdp.send("Input.dispatchTouchEvent", {
      type,
      touchPoints: points.map((point) => ({ x: point.x, y: point.y })),
    });
  await touch("touchStart", [start]);
  const steps = 12;
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    await touch("touchMove", [{ x: start.x + (end.x - start.x) * t, y: start.y }]);
    await page.waitForTimeout(40);
  }
  await page.waitForTimeout(100);
  await touch("touchEnd", []);

  // The stroke waits for its tick, then every cell gets a plank.
  const confirm = page.getByTestId("stroke-confirm");
  await expect(confirm).toHaveText(en["ui.build.confirm"].replace("{count}", "5"));
  await page.screenshot({ path: "test-results/build-stroke.png" });
  await confirm.tap();
  for (let x = 0; x <= 4; x++) {
    await expect.poll(() => blockAt(page, x, y, 9)).toBe(PLANKS);
  }

  // Undo takes back the last one laid, at the west end, and nothing else.
  await button(page, en["ui.build.undo"]).tap();
  await expect.poll(() => blockAt(page, 0, y, 9)).toBe("air");
  for (let x = 1; x <= 4; x++) expect(await blockAt(page, x, y, 9)).toBe(PLANKS);
  await page.screenshot({ path: "test-results/build-undo.png" });

  await context.close();
});
